import { createHmac, randomBytes, randomUUID } from "node:crypto";
import {
  AUTOMATION_COMMAND_CACHE_LIMIT,
  AUTOMATION_PROTOCOL_VERSION,
  type AutomationCommand,
  type AutomationErrorCode,
  type AutomationErrorResponse,
  type AutomationResponse,
  type AutomationSuccessResponse,
  validateAutomationCommand,
} from "@ascent/shared";
import { PlaywrightChromeAdapter, type BrowserAdapter } from "./browser";
import { isControlledAutomationError } from "./errors";

interface CachedCommand {
  fingerprint: string;
  response: Promise<AutomationResponse>;
}

export interface AutomationWorkerRuntimeOptions {
  commandCacheLimit?: number;
  browser?: BrowserAdapter;
}

function commandFingerprint(command: AutomationCommand, key: Buffer) {
  const hash = createHmac("sha256", key);
  hash.update(String(command.protocolVersion));
  hash.update("\0");
  hash.update(command.commandType);
  hash.update("\0");
  hash.update(String(command.expectedRevision));
  hash.update("\0");
  hash.update(command.issuedAt);
  hash.update("\0");
  hash.update(JSON.stringify(command.payload));
  return hash.digest("hex");
}

export class AutomationWorkerRuntime {
  private readonly commandCache = new Map<string, CachedCommand>();
  private readonly fingerprintKey = randomBytes(32);
  private readonly commandCacheLimit: number;
  private readonly browser: BrowserAdapter;
  private revision = 0;
  private activeSessionId: string | undefined;
  private executionQueue: Promise<void> = Promise.resolve();
  private shutdownPromise: Promise<void> | undefined;

  constructor(options: AutomationWorkerRuntimeOptions = {}) {
    const commandCacheLimit =
      options.commandCacheLimit ?? AUTOMATION_COMMAND_CACHE_LIMIT;
    if (!Number.isSafeInteger(commandCacheLimit) || commandCacheLimit < 1) {
      throw new Error("Command cache limit must be a positive integer.");
    }
    this.commandCacheLimit = commandCacheLimit;
    this.browser = options.browser ?? new PlaywrightChromeAdapter();
  }

  getRevision() {
    return this.revision;
  }

  shutdown() {
    this.shutdownPromise ??= this.browser.close().catch(() => undefined);
    return this.shutdownPromise;
  }

  handle(input: unknown): Promise<AutomationResponse> {
    const validation = validateAutomationCommand(input);
    if (!validation.ok) {
      return Promise.resolve(
        this.errorResponse(
          validation.commandId,
          validation.error.code,
          validation.error.message,
        ),
      );
    }

    const { command } = validation;
    const fingerprint = commandFingerprint(command, this.fingerprintKey);
    const cached = this.commandCache.get(command.commandId);
    if (cached) {
      return cached.fingerprint === fingerprint
        ? cached.response
        : Promise.resolve(
            this.errorResponse(
              command.commandId,
              "COMMAND_ID_CONFLICT",
              "The command identifier has already been used for different content.",
            ),
          );
    }

    const response = this.enqueueExecution(command);
    this.cache(command.commandId, fingerprint, response);
    return response;
  }

  private enqueueExecution(command: AutomationCommand) {
    const response = this.executionQueue.then(() =>
      this.executeSafely(command),
    );
    this.executionQueue = response.then(
      () => undefined,
      () => undefined,
    );
    return response;
  }

  private async executeSafely(command: AutomationCommand) {
    try {
      return await this.execute(command);
    } catch (error) {
      if (isControlledAutomationError(error)) {
        return this.errorResponse(command.commandId, error.code, error.message);
      }
      return this.errorResponse(
        command.commandId,
        "INTERNAL_WORKER_ERROR",
        "The worker could not complete the command.",
      );
    }
  }

  private async execute(
    command: AutomationCommand,
  ): Promise<AutomationResponse> {
    if (command.commandType === "worker:ping") {
      return this.successResponse(command.commandId, {
        available: true,
        protocolVersion: AUTOMATION_PROTOCOL_VERSION,
        revision: this.revision,
        lifecycleState: "ready",
      });
    }
    if (command.commandType === "session:get-status") {
      return this.successResponse(command.commandId, {
        active: this.activeSessionId !== undefined,
        ...(this.activeSessionId ? { sessionId: this.activeSessionId } : {}),
        lifecycleState: "ready",
        revision: this.revision,
      });
    }
    if (command.commandType === "browser:get-status") {
      await this.browser.refreshCapturedApplicationViewStatus?.();
      return this.successResponse(
        command.commandId,
        this.browser.getStatus(this.revision),
      );
    }
    if (command.commandType === "page:get-application-model") {
      if (!this.activeSessionId) {
        return this.errorResponse(
          command.commandId,
          "NO_ACTIVE_SESSION",
          "Initialize an automation session first.",
        );
      }
      const status = this.browser.getStatus(this.revision);
      if (
        status.lifecycleState !== "ready" ||
        !status.contextActive ||
        !status.pageAvailable
      ) {
        return this.errorResponse(
          command.commandId,
          "NO_LOADED_PAGE",
          "Load an application page before capturing its model.",
        );
      }
      const model = await this.browser.getApplicationModel(
        randomUUID(),
        this.revision,
        this.activeSessionId,
      );
      return this.successResponse(command.commandId, model);
    }
    if (command.commandType === "page:create-fill-plan") {
      if (!this.activeSessionId) {
        return this.errorResponse(
          command.commandId,
          "NO_ACTIVE_SESSION",
          "Initialize an automation session first.",
        );
      }
      const status = this.browser.getStatus(this.revision);
      if (
        status.lifecycleState !== "ready" ||
        !status.contextActive ||
        !status.pageAvailable
      ) {
        return this.errorResponse(
          command.commandId,
          "NO_LOADED_PAGE",
          "Load an application page before generating a fill plan.",
        );
      }
      const plan = await this.browser.createFillPlan(
        randomUUID(),
        new Date().toISOString(),
        command.payload.pageInstanceId,
        command.payload.applicationViewId,
        command.payload.snapshotId,
        command.payload.proposedAnswers,
        this.revision,
        this.activeSessionId,
      );
      return this.successResponse(command.commandId, plan);
    }

    if (command.expectedRevision !== this.revision) {
      return this.errorResponse(
        command.commandId,
        "REVISION_CONFLICT",
        `Expected worker revision ${this.revision}.`,
      );
    }

    if (command.commandType === "session:initialize") {
      if (this.activeSessionId) {
        return this.errorResponse(
          command.commandId,
          "SESSION_ALREADY_ACTIVE",
          "An automation session is already active.",
        );
      }
      this.activeSessionId = command.payload.sessionId;
      this.revision += 1;
      return this.successResponse(command.commandId, {
        sessionId: this.activeSessionId,
        lifecycleState: "ready",
      });
    }

    if (!this.activeSessionId) {
      return this.errorResponse(
        command.commandId,
        "NO_ACTIVE_SESSION",
        "Initialize an automation session first.",
      );
    }

    if (command.commandType === "browser:launch") {
      const status = this.browser.getStatus(this.revision);
      if (
        status.contextActive ||
        status.lifecycleState === "launching" ||
        status.lifecycleState === "navigating" ||
        status.lifecycleState === "closing"
      ) {
        return this.errorResponse(
          command.commandId,
          "BROWSER_ALREADY_ACTIVE",
          "Google Chrome is already active.",
        );
      }
      await this.browser.launch(command.payload);
      this.revision += 1;
      return this.successResponse(command.commandId, {
        lifecycleState: "ready",
        contextActive: true,
        pageAvailable: true,
      });
    }

    if (command.commandType === "page:inspect-url") {
      const status = this.browser.getStatus(this.revision);
      if (
        status.lifecycleState !== "ready" ||
        !status.contextActive ||
        !status.pageAvailable
      ) {
        return this.errorResponse(
          command.commandId,
          status.lifecycleState === "failed"
            ? "BROWSER_UNEXPECTEDLY_CLOSED"
            : "BROWSER_UNAVAILABLE",
          status.lifecycleState === "failed"
            ? "Google Chrome closed unexpectedly. Launch it again to continue."
            : "Launch Google Chrome before inspecting a URL.",
        );
      }
      const nextRevision = this.revision + 1;
      const snapshot = await this.browser.inspect(
        command.payload.url,
        nextRevision,
      );
      this.revision = nextRevision;
      return this.successResponse(command.commandId, snapshot);
    }

    if (command.commandType === "browser:close") {
      const status = this.browser.getStatus(this.revision);
      const alreadyClosed =
        !status.contextActive && status.lifecycleState === "closed";
      await this.browser.close();
      if (!alreadyClosed) this.revision += 1;
      return this.successResponse(command.commandId, {
        lifecycleState: "closed",
        contextActive: false,
        pageAvailable: false,
        alreadyClosed,
      });
    }

    await this.browser.close();
    const closedSessionId = this.activeSessionId;
    this.activeSessionId = undefined;
    this.revision += 1;
    return this.successResponse(command.commandId, {
      closedSessionId,
      lifecycleState: "ready",
    });
  }

  private successResponse(
    commandId: string,
    result: AutomationSuccessResponse["result"],
  ): AutomationSuccessResponse {
    return {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId,
      status: "success",
      revision: this.revision,
      result,
    };
  }

  private errorResponse(
    commandId: string,
    code: AutomationErrorCode,
    message: string,
  ): AutomationErrorResponse {
    return {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId,
      status: "error",
      revision: this.revision,
      error: { code, message },
    };
  }

  private cache(
    commandId: string,
    fingerprint: string,
    response: Promise<AutomationResponse>,
  ) {
    if (this.commandCache.size >= this.commandCacheLimit) {
      const oldestCommandId = this.commandCache.keys().next().value;
      if (oldestCommandId) this.commandCache.delete(oldestCommandId);
    }
    this.commandCache.set(commandId, { fingerprint, response });
  }
}
