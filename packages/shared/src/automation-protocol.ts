export const AUTOMATION_PROTOCOL_VERSION = 1 as const;
export const AUTOMATION_COMMAND_TYPES = [
  "worker:ping",
  "session:initialize",
  "session:get-status",
  "session:close",
] as const;
export const AUTOMATION_COMMAND_CACHE_LIMIT = 100;

export type AutomationCommandType = (typeof AUTOMATION_COMMAND_TYPES)[number];
export type AutomationWorkerLifecycleState =
  "stopped" | "starting" | "ready" | "stopping" | "failed";
export type WorkerRuntimeLifecycleState = "ready";

export type AutomationErrorCode =
  | "UNSUPPORTED_PROTOCOL_VERSION"
  | "UNKNOWN_COMMAND_TYPE"
  | "INVALID_COMMAND_PAYLOAD"
  | "REVISION_CONFLICT"
  | "COMMAND_ID_CONFLICT"
  | "SESSION_ALREADY_ACTIVE"
  | "NO_ACTIVE_SESSION"
  | "WORKER_UNAVAILABLE"
  | "WORKER_STARTUP_FAILURE"
  | "WORKER_SHUTDOWN_TIMEOUT"
  | "COMMAND_TIMEOUT"
  | "INTERNAL_WORKER_ERROR";

export interface AutomationProtocolError {
  code: AutomationErrorCode;
  message: string;
}

interface AutomationCommandBase<TType extends string, TPayload> {
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  commandId: string;
  commandType: TType;
  expectedRevision: number | null;
  issuedAt: string;
  payload: TPayload;
}

export type WorkerPingCommand = AutomationCommandBase<
  "worker:ping",
  Readonly<Record<string, never>>
>;
export type SessionInitializeCommand = AutomationCommandBase<
  "session:initialize",
  { sessionId: string }
> & { expectedRevision: number };
export type SessionGetStatusCommand = AutomationCommandBase<
  "session:get-status",
  Readonly<Record<string, never>>
>;
export type SessionCloseCommand = AutomationCommandBase<
  "session:close",
  Readonly<Record<string, never>>
> & { expectedRevision: number };

export type AutomationCommand =
  | WorkerPingCommand
  | SessionInitializeCommand
  | SessionGetStatusCommand
  | SessionCloseCommand;

export interface WorkerPingResult {
  available: true;
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  revision: number;
  lifecycleState: WorkerRuntimeLifecycleState;
}

export interface AutomationSessionStatus {
  active: boolean;
  sessionId?: string;
  lifecycleState: WorkerRuntimeLifecycleState;
  revision: number;
}

export interface SessionInitializeResult {
  sessionId: string;
  lifecycleState: WorkerRuntimeLifecycleState;
}

export interface SessionCloseResult {
  closedSessionId: string;
  lifecycleState: WorkerRuntimeLifecycleState;
}

export type AutomationCommandResult =
  | WorkerPingResult
  | AutomationSessionStatus
  | SessionInitializeResult
  | SessionCloseResult;

export interface AutomationSuccessResponse {
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  commandId: string;
  status: "success";
  revision: number;
  result: AutomationCommandResult;
}

export interface AutomationErrorResponse {
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  commandId: string;
  status: "error";
  revision: number;
  error: AutomationProtocolError;
}

export type AutomationResponse =
  AutomationSuccessResponse | AutomationErrorResponse;

export interface AutomationWorkerReadyMessage {
  messageType: "worker:ready";
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  revision: number;
  lifecycleState: WorkerRuntimeLifecycleState;
}

export interface AutomationWorkerShutdownMessage {
  messageType: "worker:shutdown";
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
}

export interface AutomationWorkerShutdownAcknowledgement {
  messageType: "worker:shutdown-acknowledged";
  protocolVersion: typeof AUTOMATION_PROTOCOL_VERSION;
  revision: number;
}

export type AutomationWorkerInboundMessage =
  AutomationCommand | AutomationWorkerShutdownMessage;
export type AutomationWorkerOutboundMessage =
  | AutomationResponse
  | AutomationWorkerReadyMessage
  | AutomationWorkerShutdownAcknowledgement;

export interface AutomationWorkerStatus {
  lifecycleState: AutomationWorkerLifecycleState;
  revision: number;
  error?: AutomationProtocolError;
}

export type AutomationOperationResult<T> =
  { ok: true; value: T } | { ok: false; error: AutomationProtocolError };

interface UnknownRecord {
  [key: string]: unknown;
}

export type CommandValidationResult =
  | { ok: true; command: AutomationCommand }
  | { ok: false; commandId: string; error: AutomationProtocolError };

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmptyRecord(
  value: unknown,
): value is Readonly<Record<string, never>> {
  return isRecord(value) && Object.keys(value).length === 0;
}

function isCommandId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isIssuedAt(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    Number.isFinite(Date.parse(value))
  );
}

function validationError(
  commandId: string,
  code: AutomationErrorCode,
  message: string,
): CommandValidationResult {
  return { ok: false, commandId, error: { code, message } };
}

export function validateAutomationCommand(
  value: unknown,
): CommandValidationResult {
  if (!isRecord(value)) {
    return validationError(
      "unknown",
      "INVALID_COMMAND_PAYLOAD",
      "The worker command must be an object.",
    );
  }

  const commandId = isCommandId(value.commandId) ? value.commandId : "unknown";

  if (value.protocolVersion !== AUTOMATION_PROTOCOL_VERSION) {
    return validationError(
      commandId,
      "UNSUPPORTED_PROTOCOL_VERSION",
      `Automation protocol version ${AUTOMATION_PROTOCOL_VERSION} is required.`,
    );
  }

  if (
    typeof value.commandType !== "string" ||
    !AUTOMATION_COMMAND_TYPES.includes(
      value.commandType as AutomationCommandType,
    )
  ) {
    return validationError(
      commandId,
      "UNKNOWN_COMMAND_TYPE",
      "The automation command type is not supported.",
    );
  }

  if (!isCommandId(value.commandId) || !isIssuedAt(value.issuedAt)) {
    return validationError(
      commandId,
      "INVALID_COMMAND_PAYLOAD",
      "The worker command envelope is invalid.",
    );
  }

  if (
    value.commandType === "worker:ping" ||
    value.commandType === "session:get-status"
  ) {
    if (value.expectedRevision !== null || !isEmptyRecord(value.payload)) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Read-only commands require a null expected revision and empty payload.",
      );
    }

    return { ok: true, command: value as unknown as AutomationCommand };
  }

  if (!isRevision(value.expectedRevision)) {
    return validationError(
      commandId,
      "INVALID_COMMAND_PAYLOAD",
      "State-mutating commands require a non-negative expected revision.",
    );
  }

  if (value.commandType === "session:initialize") {
    if (
      !isRecord(value.payload) ||
      Object.keys(value.payload).length !== 1 ||
      !isCommandId(value.payload.sessionId)
    ) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Session initialization requires only a non-empty session identifier.",
      );
    }

    return { ok: true, command: value as unknown as AutomationCommand };
  }

  if (!isEmptyRecord(value.payload)) {
    return validationError(
      commandId,
      "INVALID_COMMAND_PAYLOAD",
      "Session close requires an empty payload.",
    );
  }

  return { ok: true, command: value as unknown as AutomationCommand };
}

const AUTOMATION_ERROR_CODES: readonly AutomationErrorCode[] = [
  "UNSUPPORTED_PROTOCOL_VERSION",
  "UNKNOWN_COMMAND_TYPE",
  "INVALID_COMMAND_PAYLOAD",
  "REVISION_CONFLICT",
  "COMMAND_ID_CONFLICT",
  "SESSION_ALREADY_ACTIVE",
  "NO_ACTIVE_SESSION",
  "WORKER_UNAVAILABLE",
  "WORKER_STARTUP_FAILURE",
  "WORKER_SHUTDOWN_TIMEOUT",
  "COMMAND_TIMEOUT",
  "INTERNAL_WORKER_ERROR",
];

function isWorkerLifecycleState(value: unknown) {
  return value === "ready";
}

function isAutomationCommandResult(value: unknown) {
  if (!isRecord(value) || !isWorkerLifecycleState(value.lifecycleState)) {
    return false;
  }

  if (value.available === true) {
    return (
      value.protocolVersion === AUTOMATION_PROTOCOL_VERSION &&
      isRevision(value.revision)
    );
  }

  if (typeof value.active === "boolean") {
    return (
      isRevision(value.revision) &&
      (value.sessionId === undefined || isCommandId(value.sessionId))
    );
  }

  return isCommandId(value.sessionId) || isCommandId(value.closedSessionId);
}

export function isAutomationResponse(
  value: unknown,
): value is AutomationResponse {
  if (
    !isRecord(value) ||
    value.protocolVersion !== AUTOMATION_PROTOCOL_VERSION ||
    !isCommandId(value.commandId) ||
    !isRevision(value.revision)
  ) {
    return false;
  }

  if (value.status === "success") {
    return isAutomationCommandResult(value.result);
  }

  return (
    value.status === "error" &&
    isRecord(value.error) &&
    typeof value.error.code === "string" &&
    AUTOMATION_ERROR_CODES.includes(value.error.code as AutomationErrorCode) &&
    typeof value.error.message === "string"
  );
}

export function isAutomationResponseForCommand(
  value: unknown,
  commandType: AutomationCommandType,
): value is AutomationResponse {
  if (!isAutomationResponse(value) || value.status === "error") {
    return isAutomationResponse(value);
  }

  const result = value.result;
  switch (commandType) {
    case "worker:ping":
      return "available" in result && result.available === true;
    case "session:get-status":
      return "active" in result && typeof result.active === "boolean";
    case "session:initialize":
      return "sessionId" in result && isCommandId(result.sessionId);
    case "session:close":
      return "closedSessionId" in result && isCommandId(result.closedSessionId);
  }
}

export function isAutomationWorkerReadyMessage(
  value: unknown,
): value is AutomationWorkerReadyMessage {
  return (
    isRecord(value) &&
    value.messageType === "worker:ready" &&
    value.protocolVersion === AUTOMATION_PROTOCOL_VERSION &&
    value.lifecycleState === "ready" &&
    isRevision(value.revision)
  );
}

export function isAutomationWorkerShutdownAcknowledgement(
  value: unknown,
): value is AutomationWorkerShutdownAcknowledgement {
  return (
    isRecord(value) &&
    value.messageType === "worker:shutdown-acknowledged" &&
    value.protocolVersion === AUTOMATION_PROTOCOL_VERSION &&
    isRevision(value.revision)
  );
}

export function isAutomationWorkerShutdownMessage(
  value: unknown,
): value is AutomationWorkerShutdownMessage {
  return (
    isRecord(value) &&
    value.messageType === "worker:shutdown" &&
    value.protocolVersion === AUTOMATION_PROTOCOL_VERSION
  );
}
