import { fork, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponseForCommand,
  isAutomationWorkerReadyMessage,
  isAutomationWorkerShutdownAcknowledgement,
  type ApplicationPageModelV2,
  type AutomationCommand,
  type AutomationErrorCode,
  type AutomationOperationResult,
  type AutomationProtocolError,
  type AutomationResponse,
  type AutomationSessionStatus,
  type AutomationWorkerStatus,
  type BrowserCloseResult,
  type BrowserLaunchResult,
  type BrowserStatusResult,
  type CreateFillPlanRequestV2,
  type FillPlanV2,
  type PageInspectionSnapshot,
  type SessionCloseResult,
  type SessionInitializeResult,
  type WorkerPingResult,
} from "@ascent/shared";

interface PendingCommand {
  commandType: AutomationCommand["commandType"];
  timer: ReturnType<typeof setTimeout>;
  resolve: (response: AutomationResponse) => void;
  reject: (error: AutomationProtocolError) => void;
}

interface LifecycleWaiter {
  generation: number;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: AutomationOperationResult<AutomationWorkerStatus>) => void;
}

interface ShutdownWaiter extends LifecycleWaiter {
  acknowledged: boolean;
}

export interface AutomationWorkerChild {
  connected: boolean;
  pid?: number;
  send(message: unknown, callback?: (error: Error | null) => void): boolean;
  kill(signal?: NodeJS.Signals): boolean;
  on(event: "message", listener: (message: unknown) => void): this;
  on(event: "error", listener: (error: Error) => void): this;
  on(
    event: "exit",
    listener: (code: number | null, signal: NodeJS.Signals | null) => void,
  ): this;
  removeAllListeners(): this;
}

export interface AutomationWorkerControllerOptions {
  workerPath: string;
  commandTimeoutMs?: number;
  startupTimeoutMs?: number;
  shutdownTimeoutMs?: number;
  forkWorker?: (workerPath: string) => AutomationWorkerChild;
  createId?: () => string;
  now?: () => string;
  browserProfilePath?: string;
  chromeExecutablePath?: string;
}

const DEFAULT_STARTUP_TIMEOUT_MS = 5_000;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 3_000;
const DEFAULT_COMMAND_TIMEOUT_MS = 5_000;
const APPLICATION_MODEL_COMMAND_TIMEOUT_MS = 15_000;
const BROWSER_COMMAND_TIMEOUT_MS = 45_000;
const WORKER_ERROR_MESSAGES: Record<AutomationErrorCode, string> = {
  UNSUPPORTED_PROTOCOL_VERSION:
    "The automation protocol version is unsupported.",
  UNKNOWN_COMMAND_TYPE: "The automation command type is unsupported.",
  INVALID_COMMAND_PAYLOAD: "The automation command payload is invalid.",
  REVISION_CONFLICT: "The automation state changed. Refresh and try again.",
  COMMAND_ID_CONFLICT: "The automation command identifier was reused.",
  SESSION_ALREADY_ACTIVE: "An automation session is already active.",
  NO_ACTIVE_SESSION: "Initialize an automation session first.",
  WORKER_UNAVAILABLE: "The automation worker is unavailable.",
  WORKER_STARTUP_FAILURE: "The automation worker could not be started.",
  WORKER_SHUTDOWN_TIMEOUT: "The automation worker did not stop in time.",
  COMMAND_TIMEOUT: "The automation worker command timed out.",
  INTERNAL_WORKER_ERROR:
    "The automation worker could not complete the command.",
  INVALID_URL: "Enter a valid application URL.",
  DISALLOWED_URL_SCHEME: "Only approved application URL schemes are supported.",
  NON_PUBLIC_NETWORK_DESTINATION:
    "This URL does not resolve to a public internet destination.",
  CHROME_NOT_INSTALLED:
    "Google Chrome is not installed in the expected location.",
  BROWSER_ALREADY_ACTIVE: "Google Chrome is already active.",
  BROWSER_UNAVAILABLE: "Launch Google Chrome before continuing.",
  BROWSER_LAUNCH_FAILED: "Google Chrome could not be launched.",
  BROWSER_LAUNCH_TIMEOUT: "Google Chrome did not launch in time.",
  BROWSER_UNEXPECTEDLY_CLOSED: "Google Chrome closed unexpectedly.",
  NAVIGATION_FAILED: "The application URL could not be loaded.",
  NAVIGATION_TIMEOUT: "The page did not finish initial loading in time.",
  INSPECTION_FAILED: "The page inspection could not be completed.",
  NO_LOADED_PAGE: "Load an application page before capturing its model.",
  PAGE_INSPECTION_TIMEOUT:
    "The application page inspection exceeded its deadline.",
  PAGE_MODEL_INVALID: "The captured application page model was invalid.",
  PAGE_CHANGED_DURING_INSPECTION:
    "The page changed while its application model was being captured.",
  FRAME_INSPECTION_FAILED: "The main application frame could not be inspected.",
  MODEL_LIMIT_EXCEEDED: "The application page model exceeded its safe limit.",
  UNSUPPORTED_MODEL_VERSION:
    "The application page model version is unsupported.",
  STALE_PAGE_INSTANCE:
    "The application page changed. Capture a new model and try again.",
  STALE_APPLICATION_VIEW:
    "The application view changed. Capture a new model and try again.",
  STALE_SNAPSHOT:
    "The application model snapshot is stale. Refresh and try again.",
  TARGET_NOT_FOUND: "A proposed answer target is unavailable.",
  TARGET_ASSOCIATION_INVALID:
    "A proposed answer does not match the current question.",
  ANSWER_TYPE_INCOMPATIBLE:
    "A proposed answer is incompatible with its control.",
  OPTION_NOT_FOUND: "A proposed option is unavailable.",
  PROTECTED_FIELD: "Ascent does not accept answers for protected fields.",
  FILL_PLAN_INVALID: "The fill plan is invalid or exceeds its safe limits.",
  UNSUPPORTED_FILL_PLAN_VERSION: "The fill-plan version is unsupported.",
  POPUP_BLOCKED: "An unexpected browser window was blocked.",
  DOWNLOAD_BLOCKED: "An unexpected download was blocked.",
};

function protocolError(
  code: AutomationErrorCode,
  message: string,
): AutomationProtocolError {
  return { code, message };
}

function defaultForkWorker(workerPath: string): AutomationWorkerChild {
  return fork(workerPath, [], {
    env: {
      ELECTRON_RUN_AS_NODE: "1",
      PATH: process.env.PATH ?? "",
    },
    execPath: process.execPath,
    serialization: "json",
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  }) as ChildProcess as AutomationWorkerChild;
}

export class AutomationWorkerController {
  private readonly commandTimeoutMs: number;
  private readonly startupTimeoutMs: number;
  private readonly shutdownTimeoutMs: number;
  private readonly forkWorker: (workerPath: string) => AutomationWorkerChild;
  private readonly createId: () => string;
  private readonly now: () => string;
  private readonly pendingCommands = new Map<string, PendingCommand>();
  private child: AutomationWorkerChild | undefined;
  private generation = 0;
  private expectedForcedExitGeneration: number | undefined;
  private workerRevision = 0;
  private status: AutomationWorkerStatus = {
    lifecycleState: "stopped",
    revision: 0,
  };
  private readyWaiter: LifecycleWaiter | undefined;
  private shutdownWaiter: ShutdownWaiter | undefined;
  private startPromise: Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  > | null = null;
  private stopPromise: Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  > | null = null;

  constructor(private readonly options: AutomationWorkerControllerOptions) {
    this.commandTimeoutMs =
      options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
    this.startupTimeoutMs =
      options.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS;
    this.shutdownTimeoutMs =
      options.shutdownTimeoutMs ?? DEFAULT_SHUTDOWN_TIMEOUT_MS;
    this.forkWorker = options.forkWorker ?? defaultForkWorker;
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  getStatus() {
    return { ...this.status };
  }

  start(): Promise<AutomationOperationResult<AutomationWorkerStatus>> {
    if (this.status.lifecycleState === "ready") {
      return Promise.resolve({ ok: true, value: this.getStatus() });
    }
    if (this.startPromise) return this.startPromise;
    if (this.child) {
      return Promise.resolve({
        ok: false,
        error: protocolError(
          "WORKER_UNAVAILABLE",
          "The previous automation worker is still terminating.",
        ),
      });
    }

    this.startPromise = this.startWorker().finally(() => {
      this.startPromise = null;
    });
    return this.startPromise;
  }

  stop(): Promise<AutomationOperationResult<AutomationWorkerStatus>> {
    if (this.status.lifecycleState === "stopped" && !this.child) {
      return Promise.resolve({ ok: true, value: this.getStatus() });
    }
    if (this.stopPromise) return this.stopPromise;

    this.stopPromise = this.stopWorker().finally(() => {
      this.stopPromise = null;
    });
    return this.stopPromise;
  }

  ping(): Promise<AutomationOperationResult<WorkerPingResult>> {
    return this.sendCommand("worker:ping", null, {});
  }

  getSessionStatus(): Promise<
    AutomationOperationResult<AutomationSessionStatus>
  > {
    return this.sendCommand("session:get-status", null, {});
  }

  initializeSession(
    sessionId: string,
  ): Promise<AutomationOperationResult<SessionInitializeResult>> {
    return this.sendCommand("session:initialize", this.workerRevision, {
      sessionId,
    });
  }

  closeSession(): Promise<AutomationOperationResult<SessionCloseResult>> {
    return this.sendCommand("session:close", this.workerRevision, {});
  }

  launchBrowser(): Promise<AutomationOperationResult<BrowserLaunchResult>> {
    if (
      !this.options.browserProfilePath ||
      !this.options.chromeExecutablePath
    ) {
      return Promise.resolve({
        ok: false,
        error: protocolError(
          "CHROME_NOT_INSTALLED",
          "Google Chrome configuration is unavailable.",
        ),
      });
    }
    return this.sendCommand("browser:launch", this.workerRevision, {
      profilePath: this.options.browserProfilePath,
      chromeExecutablePath: this.options.chromeExecutablePath,
    });
  }

  getBrowserStatus(): Promise<AutomationOperationResult<BrowserStatusResult>> {
    return this.sendCommand("browser:get-status", null, {});
  }

  inspectUrl(
    url: string,
  ): Promise<AutomationOperationResult<PageInspectionSnapshot>> {
    return this.sendCommand("page:inspect-url", this.workerRevision, { url });
  }

  getApplicationPageModel(): Promise<
    AutomationOperationResult<ApplicationPageModelV2>
  > {
    return this.sendCommand("page:get-application-model", null, {});
  }

  createFillPlan(
    request: CreateFillPlanRequestV2,
  ): Promise<AutomationOperationResult<FillPlanV2>> {
    return this.sendCommand("page:create-fill-plan", null, request);
  }

  closeBrowser(): Promise<AutomationOperationResult<BrowserCloseResult>> {
    return this.sendCommand("browser:close", this.workerRevision, {});
  }

  private async startWorker(): Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  > {
    if (this.stopPromise) await this.stopPromise;

    this.transition("starting");
    this.generation += 1;
    const generation = this.generation;

    try {
      this.child = this.forkWorker(this.options.workerPath);
    } catch {
      return this.fail(
        "WORKER_STARTUP_FAILURE",
        "The automation worker could not be started.",
      );
    }

    const child = this.child;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.readyWaiter?.generation !== generation) return;
        this.readyWaiter = undefined;
        this.expectedForcedExitGeneration = generation;
        child.kill("SIGKILL");
        resolve(
          this.fail(
            "WORKER_STARTUP_FAILURE",
            "The automation worker did not become ready in time.",
          ),
        );
      }, this.startupTimeoutMs);
      this.readyWaiter = { generation, timer, resolve };
      this.bindChild(child, generation);
    });
  }

  private async stopWorker(): Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  > {
    if (this.startPromise) await this.startPromise;

    const child = this.child;
    if (!child) {
      this.transition("stopped");
      return { ok: true, value: this.getStatus() };
    }

    this.transition("stopping");
    const generation = this.generation;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.shutdownWaiter?.generation !== generation) return;
        this.shutdownWaiter = undefined;
        this.expectedForcedExitGeneration = generation;
        child.kill("SIGKILL");
        this.rejectPending(
          protocolError(
            "WORKER_UNAVAILABLE",
            "The automation worker was force terminated.",
          ),
        );
        resolve(
          this.fail(
            "WORKER_SHUTDOWN_TIMEOUT",
            "The automation worker did not stop in time.",
          ),
        );
      }, this.shutdownTimeoutMs);
      this.shutdownWaiter = {
        acknowledged: false,
        generation,
        timer,
        resolve,
      };

      try {
        child.send(
          {
            messageType: "worker:shutdown",
            protocolVersion: AUTOMATION_PROTOCOL_VERSION,
          },
          (error) => {
            if (!error || this.shutdownWaiter?.generation !== generation) {
              return;
            }
            this.rejectShutdownSend(child, generation);
          },
        );
      } catch {
        this.rejectShutdownSend(child, generation);
      }
    });
  }

  private rejectShutdownSend(child: AutomationWorkerChild, generation: number) {
    const waiter = this.shutdownWaiter;
    if (!waiter || waiter.generation !== generation) return;
    clearTimeout(waiter.timer);
    this.shutdownWaiter = undefined;
    this.expectedForcedExitGeneration = generation;
    child.kill("SIGKILL");
    this.rejectPending(
      protocolError(
        "WORKER_UNAVAILABLE",
        "The automation worker was force terminated.",
      ),
    );
    waiter.resolve(
      this.fail(
        "INTERNAL_WORKER_ERROR",
        "The automation worker shutdown request failed.",
      ),
    );
  }

  private bindChild(child: AutomationWorkerChild, generation: number) {
    child.on("message", (message) =>
      this.handleMessage(child, generation, message),
    );
    child.on("error", () => this.handleChildError(child, generation));
    child.on("exit", () => this.handleExit(child, generation));
  }

  private handleMessage(
    child: AutomationWorkerChild,
    generation: number,
    message: unknown,
  ) {
    if (child !== this.child || generation !== this.generation) return;

    if (isAutomationWorkerReadyMessage(message)) {
      const waiter = this.readyWaiter;
      if (!waiter || waiter.generation !== generation) return;
      clearTimeout(waiter.timer);
      this.readyWaiter = undefined;
      this.workerRevision = message.revision;
      this.transition("ready");
      waiter.resolve({ ok: true, value: this.getStatus() });
      return;
    }

    if (isAutomationWorkerShutdownAcknowledgement(message)) {
      if (this.shutdownWaiter?.generation === generation) {
        this.shutdownWaiter.acknowledged = true;
      }
      return;
    }

    if (
      typeof message !== "object" ||
      message === null ||
      !("commandId" in message) ||
      typeof message.commandId !== "string"
    ) {
      return;
    }
    const pending = this.pendingCommands.get(message.commandId);
    if (
      !pending ||
      !isAutomationResponseForCommand(message, pending.commandType)
    ) {
      return;
    }
    clearTimeout(pending.timer);
    this.pendingCommands.delete(message.commandId);
    pending.resolve(message);
  }

  private handleChildError(child: AutomationWorkerChild, generation: number) {
    if (child !== this.child || generation !== this.generation) return;
    this.expectedForcedExitGeneration = generation;
    child.kill("SIGKILL");
    this.rejectPending(
      protocolError(
        "WORKER_UNAVAILABLE",
        "The automation worker reported an unexpected error.",
      ),
    );
    const readyWaiter = this.readyWaiter;
    if (readyWaiter?.generation === generation) {
      clearTimeout(readyWaiter.timer);
      this.readyWaiter = undefined;
      readyWaiter.resolve(
        this.fail(
          "WORKER_STARTUP_FAILURE",
          "The automation worker reported a startup failure.",
        ),
      );
      return;
    }
    const shutdownWaiter = this.shutdownWaiter;
    if (shutdownWaiter?.generation === generation) {
      clearTimeout(shutdownWaiter.timer);
      this.shutdownWaiter = undefined;
      shutdownWaiter.resolve(
        this.fail(
          "INTERNAL_WORKER_ERROR",
          "The automation worker reported an error during shutdown.",
        ),
      );
      return;
    }
    this.fail(
      "WORKER_UNAVAILABLE",
      "The automation worker reported an unexpected error.",
    );
  }

  private handleExit(child: AutomationWorkerChild, generation: number) {
    if (child !== this.child || generation !== this.generation) return;
    this.clearChild(child);
    if (this.expectedForcedExitGeneration === generation) {
      this.expectedForcedExitGeneration = undefined;
      return;
    }
    this.rejectPending(
      protocolError(
        "WORKER_UNAVAILABLE",
        "The automation worker exited unexpectedly.",
      ),
    );

    const readyWaiter = this.readyWaiter;
    if (readyWaiter?.generation === generation) {
      clearTimeout(readyWaiter.timer);
      this.readyWaiter = undefined;
      const result = this.fail(
        "WORKER_STARTUP_FAILURE",
        "The automation worker exited before becoming ready.",
      );
      readyWaiter.resolve(result);
      return;
    }

    const shutdownWaiter = this.shutdownWaiter;
    if (shutdownWaiter?.generation === generation) {
      clearTimeout(shutdownWaiter.timer);
      this.shutdownWaiter = undefined;
      if (shutdownWaiter.acknowledged) {
        this.transition("stopped");
        shutdownWaiter.resolve({ ok: true, value: this.getStatus() });
      } else {
        shutdownWaiter.resolve(
          this.fail(
            "INTERNAL_WORKER_ERROR",
            "The automation worker exited before acknowledging shutdown.",
          ),
        );
      }
      return;
    }

    this.fail(
      "WORKER_UNAVAILABLE",
      "The automation worker exited unexpectedly.",
    );
  }

  private async sendCommand<T>(
    commandType: AutomationCommand["commandType"],
    expectedRevision: number | null,
    payload: AutomationCommand["payload"],
  ): Promise<AutomationOperationResult<T>> {
    const child = this.child;
    if (this.status.lifecycleState !== "ready" || !child?.connected) {
      return {
        ok: false,
        error: protocolError(
          "WORKER_UNAVAILABLE",
          "The automation worker is not ready.",
        ),
      };
    }

    const commandId = this.createId();
    const command = {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId,
      commandType,
      expectedRevision,
      issuedAt: this.now(),
      payload,
    } as AutomationCommand;

    try {
      const response = await new Promise<AutomationResponse>(
        (resolve, reject) => {
          const timer = setTimeout(
            () => {
              this.pendingCommands.delete(commandId);
              reject(
                protocolError(
                  "COMMAND_TIMEOUT",
                  "The automation worker command timed out.",
                ),
              );
            },
            commandType === "worker:ping" || commandType.endsWith("get-status")
              ? this.commandTimeoutMs
              : commandType === "page:get-application-model"
                ? Math.max(
                    this.commandTimeoutMs,
                    APPLICATION_MODEL_COMMAND_TIMEOUT_MS,
                  )
                : Math.max(this.commandTimeoutMs, BROWSER_COMMAND_TIMEOUT_MS),
          );

          this.pendingCommands.set(commandId, {
            commandType,
            timer,
            resolve,
            reject,
          });
          child.send(command, (error) => {
            if (!error) return;
            const pending = this.pendingCommands.get(commandId);
            if (!pending) return;
            clearTimeout(pending.timer);
            this.pendingCommands.delete(commandId);
            pending.reject(
              protocolError(
                "INTERNAL_WORKER_ERROR",
                "The automation worker command could not be sent.",
              ),
            );
          });
        },
      );

      this.workerRevision = response.revision;
      this.status = { ...this.status, revision: this.workerRevision };
      if (response.status === "error") {
        return {
          ok: false,
          error: protocolError(
            response.error.code,
            WORKER_ERROR_MESSAGES[response.error.code],
          ),
        };
      }
      return { ok: true, value: response.result as T };
    } catch (error) {
      return { ok: false, error: error as AutomationProtocolError };
    }
  }

  private clearChild(child: AutomationWorkerChild) {
    if (this.child === child) {
      this.child = undefined;
      child.removeAllListeners();
    }
  }

  private rejectPending(error: AutomationProtocolError) {
    for (const [commandId, pending] of this.pendingCommands) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pendingCommands.delete(commandId);
    }
  }

  private transition(lifecycleState: AutomationWorkerStatus["lifecycleState"]) {
    this.status = { lifecycleState, revision: this.workerRevision };
    console.info(`[automation-worker] ${lifecycleState}`);
  }

  private fail(
    code: AutomationErrorCode,
    message: string,
  ): AutomationOperationResult<AutomationWorkerStatus> {
    this.status = {
      lifecycleState: "failed",
      revision: this.workerRevision,
      error: { code, message },
    };
    console.error(`[automation-worker] ${code}`);
    return { ok: false, error: { code, message } };
  }
}
