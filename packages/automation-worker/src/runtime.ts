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

interface CachedCommand {
  fingerprint: string;
  response: AutomationResponse;
}

export interface AutomationWorkerRuntimeOptions {
  commandCacheLimit?: number;
}

function commandFingerprint(command: AutomationCommand) {
  return JSON.stringify({
    protocolVersion: command.protocolVersion,
    commandType: command.commandType,
    expectedRevision: command.expectedRevision,
    issuedAt: command.issuedAt,
    payload: command.payload,
  });
}

export class AutomationWorkerRuntime {
  private readonly commandCache = new Map<string, CachedCommand>();
  private readonly commandCacheLimit: number;
  private revision = 0;
  private activeSessionId: string | undefined;

  constructor(options: AutomationWorkerRuntimeOptions = {}) {
    const commandCacheLimit =
      options.commandCacheLimit ?? AUTOMATION_COMMAND_CACHE_LIMIT;
    if (!Number.isSafeInteger(commandCacheLimit) || commandCacheLimit < 1) {
      throw new Error("Command cache limit must be a positive integer.");
    }
    this.commandCacheLimit = commandCacheLimit;
  }

  getRevision() {
    return this.revision;
  }

  handle(input: unknown): AutomationResponse {
    const validation = validateAutomationCommand(input);
    if (!validation.ok) {
      return this.errorResponse(
        validation.commandId,
        validation.error.code,
        validation.error.message,
      );
    }

    const { command } = validation;
    const fingerprint = commandFingerprint(command);
    const cached = this.commandCache.get(command.commandId);

    if (cached) {
      if (cached.fingerprint === fingerprint) {
        return cached.response;
      }

      return this.errorResponse(
        command.commandId,
        "COMMAND_ID_CONFLICT",
        "The command identifier has already been used for different content.",
      );
    }

    const response = this.execute(command);
    this.cache(command.commandId, fingerprint, response);
    return response;
  }

  private execute(command: AutomationCommand): AutomationResponse {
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
        ...(this.activeSessionId
          ? { sessionId: this.activeSessionId }
          : undefined),
        lifecycleState: "ready",
        revision: this.revision,
      });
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
        "No automation session is active.",
      );
    }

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
    response: AutomationResponse,
  ) {
    if (this.commandCache.size >= this.commandCacheLimit) {
      const oldestCommandId = this.commandCache.keys().next().value;
      if (oldestCommandId) {
        this.commandCache.delete(oldestCommandId);
      }
    }

    this.commandCache.set(commandId, { fingerprint, response });
  }
}
