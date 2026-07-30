import {
  isApplicationPageModelV2,
  type ApplicationPageModelV2,
} from "./application-page-model";
import {
  isCreateFillPlanRequestV2,
  isFillPlanV2,
  type CreateFillPlanRequestV2,
  type FillPlanV2,
} from "./fill-plan";

export const AUTOMATION_PROTOCOL_VERSION = 1 as const;
export const AUTOMATION_COMMAND_TYPES = [
  "worker:ping",
  "session:initialize",
  "session:get-status",
  "session:close",
  "browser:launch",
  "browser:get-status",
  "page:inspect-url",
  "page:get-application-model",
  "page:create-fill-plan",
  "browser:close",
] as const;
export const AUTOMATION_COMMAND_CACHE_LIMIT = 100;
const AUTOMATION_ERROR_MESSAGE_LIMIT = 300;

export type AutomationCommandType = (typeof AUTOMATION_COMMAND_TYPES)[number];
export type AutomationWorkerLifecycleState =
  "stopped" | "starting" | "ready" | "stopping" | "failed";
export type WorkerRuntimeLifecycleState = "ready";
export type BrowserLifecycleState =
  "closed" | "launching" | "ready" | "navigating" | "closing" | "failed";
export type AtsClassification = "workday" | "greenhouse" | "unknown";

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
  | "INTERNAL_WORKER_ERROR"
  | "INVALID_URL"
  | "DISALLOWED_URL_SCHEME"
  | "NON_PUBLIC_NETWORK_DESTINATION"
  | "CHROME_NOT_INSTALLED"
  | "BROWSER_ALREADY_ACTIVE"
  | "BROWSER_UNAVAILABLE"
  | "BROWSER_LAUNCH_FAILED"
  | "BROWSER_LAUNCH_TIMEOUT"
  | "BROWSER_UNEXPECTEDLY_CLOSED"
  | "NAVIGATION_FAILED"
  | "NAVIGATION_TIMEOUT"
  | "INSPECTION_FAILED"
  | "NO_LOADED_PAGE"
  | "PAGE_INSPECTION_TIMEOUT"
  | "PAGE_MODEL_INVALID"
  | "PAGE_CHANGED_DURING_INSPECTION"
  | "FRAME_INSPECTION_FAILED"
  | "MODEL_LIMIT_EXCEEDED"
  | "UNSUPPORTED_MODEL_VERSION"
  | "STALE_PAGE_INSTANCE"
  | "STALE_APPLICATION_VIEW"
  | "STALE_SNAPSHOT"
  | "TARGET_NOT_FOUND"
  | "TARGET_ASSOCIATION_INVALID"
  | "ANSWER_TYPE_INCOMPATIBLE"
  | "OPTION_NOT_FOUND"
  | "PROTECTED_FIELD"
  | "FILL_PLAN_INVALID"
  | "UNSUPPORTED_FILL_PLAN_VERSION"
  | "POPUP_BLOCKED"
  | "DOWNLOAD_BLOCKED";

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
export type BrowserLaunchCommand = AutomationCommandBase<
  "browser:launch",
  { profilePath: string; chromeExecutablePath: string }
> & { expectedRevision: number };
export type BrowserGetStatusCommand = AutomationCommandBase<
  "browser:get-status",
  Readonly<Record<string, never>>
>;
export type PageInspectUrlCommand = AutomationCommandBase<
  "page:inspect-url",
  { url: string }
> & { expectedRevision: number };
export type PageGetApplicationModelCommand = AutomationCommandBase<
  "page:get-application-model",
  Readonly<Record<string, never>>
> & { expectedRevision: null };
export type PageCreateFillPlanCommand = AutomationCommandBase<
  "page:create-fill-plan",
  CreateFillPlanRequestV2
> & { expectedRevision: null };
export type BrowserCloseCommand = AutomationCommandBase<
  "browser:close",
  Readonly<Record<string, never>>
> & { expectedRevision: number };

export type AutomationCommand =
  | WorkerPingCommand
  | SessionInitializeCommand
  | SessionGetStatusCommand
  | SessionCloseCommand
  | BrowserLaunchCommand
  | BrowserGetStatusCommand
  | PageInspectUrlCommand
  | PageGetApplicationModelCommand
  | PageCreateFillPlanCommand
  | BrowserCloseCommand;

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

export interface BrowserStatusResult {
  lifecycleState: BrowserLifecycleState;
  contextActive: boolean;
  pageAvailable: boolean;
  revision: number;
  capturedApplicationViewStatus: "none" | "current" | "stale" | "uncertain";
  capturedApplicationViewId: string | null;
}

export interface BrowserLaunchResult {
  lifecycleState: "ready";
  contextActive: true;
  pageAvailable: true;
}

export interface BrowserCloseResult {
  lifecycleState: "closed";
  contextActive: false;
  pageAvailable: false;
  alreadyClosed: boolean;
}

export type InspectionFieldCategory =
  "input" | "textarea" | "select" | "button";

export interface InspectionFieldDescriptor {
  inspectionId: string;
  category: InspectionFieldCategory;
  inputType?: string;
  accessibleName: string;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
  autocomplete?: string;
}

export interface PageInspectionSnapshot {
  requestedUrl: string;
  finalUrl: string;
  title: string;
  inspectedAt: string;
  navigationOutcome: "loaded";
  httpStatus?: number;
  secure: boolean;
  formCount: number;
  visibleFieldCount: number;
  visibleButtonCount: number;
  visibleLinkCount: number;
  headings: string[];
  fields: InspectionFieldDescriptor[];
  probableAts: AtsClassification;
  atsEvidence: string[];
  revision: number;
}

export type AutomationCommandResult =
  | WorkerPingResult
  | AutomationSessionStatus
  | SessionInitializeResult
  | SessionCloseResult
  | BrowserStatusResult
  | BrowserLaunchResult
  | BrowserCloseResult
  | PageInspectionSnapshot
  | ApplicationPageModelV2
  | FillPlanV2;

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
  "INVALID_URL",
  "DISALLOWED_URL_SCHEME",
  "NON_PUBLIC_NETWORK_DESTINATION",
  "CHROME_NOT_INSTALLED",
  "BROWSER_ALREADY_ACTIVE",
  "BROWSER_UNAVAILABLE",
  "BROWSER_LAUNCH_FAILED",
  "BROWSER_LAUNCH_TIMEOUT",
  "BROWSER_UNEXPECTEDLY_CLOSED",
  "NAVIGATION_FAILED",
  "NAVIGATION_TIMEOUT",
  "INSPECTION_FAILED",
  "NO_LOADED_PAGE",
  "PAGE_INSPECTION_TIMEOUT",
  "PAGE_MODEL_INVALID",
  "PAGE_CHANGED_DURING_INSPECTION",
  "FRAME_INSPECTION_FAILED",
  "MODEL_LIMIT_EXCEEDED",
  "UNSUPPORTED_MODEL_VERSION",
  "STALE_PAGE_INSTANCE",
  "STALE_APPLICATION_VIEW",
  "STALE_SNAPSHOT",
  "TARGET_NOT_FOUND",
  "TARGET_ASSOCIATION_INVALID",
  "ANSWER_TYPE_INCOMPATIBLE",
  "OPTION_NOT_FOUND",
  "PROTECTED_FIELD",
  "FILL_PLAN_INVALID",
  "UNSUPPORTED_FILL_PLAN_VERSION",
  "POPUP_BLOCKED",
  "DOWNLOAD_BLOCKED",
];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isEmptyRecord(value: unknown) {
  return isRecord(value) && Object.keys(value).length === 0;
}
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function isBoundedNonEmptyString(
  value: unknown,
  maximumLength: number,
): value is string {
  return isNonEmptyString(value) && value.length <= maximumLength;
}
function isRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
function isIssuedAt(value: unknown) {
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
  const commandId = isNonEmptyString(value.commandId)
    ? value.commandId
    : "unknown";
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
  if (!isNonEmptyString(value.commandId) || !isIssuedAt(value.issuedAt)) {
    return validationError(
      commandId,
      "INVALID_COMMAND_PAYLOAD",
      "The worker command envelope is invalid.",
    );
  }

  const emptyPayloadReadOnly =
    value.commandType === "worker:ping" ||
    value.commandType === "session:get-status" ||
    value.commandType === "browser:get-status" ||
    value.commandType === "page:get-application-model";
  if (emptyPayloadReadOnly) {
    if (value.expectedRevision !== null || !isEmptyRecord(value.payload)) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Read-only commands require a null expected revision and valid typed payload.",
      );
    }
    return { ok: true, command: value as unknown as AutomationCommand };
  }
  if (value.commandType === "page:create-fill-plan") {
    if (value.expectedRevision !== null) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Read-only commands require a null expected revision and valid typed payload.",
      );
    }
    if (
      isRecord(value.payload) &&
      "fillPlanVersion" in value.payload &&
      value.payload.fillPlanVersion !== 2
    ) {
      return validationError(
        commandId,
        "UNSUPPORTED_FILL_PLAN_VERSION",
        "Fill-plan version 2 is required.",
      );
    }
    if (!isCreateFillPlanRequestV2(value.payload)) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "The fill-plan request is invalid or exceeds its safe limits.",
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
      !isNonEmptyString(value.payload.sessionId)
    ) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Session initialization requires only a non-empty session identifier.",
      );
    }
  } else if (value.commandType === "browser:launch") {
    if (
      !isRecord(value.payload) ||
      Object.keys(value.payload).length !== 2 ||
      !isNonEmptyString(value.payload.profilePath) ||
      !isNonEmptyString(value.payload.chromeExecutablePath)
    ) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "Browser launch requires trusted profile and Chrome paths.",
      );
    }
  } else if (value.commandType === "page:inspect-url") {
    if (
      !isRecord(value.payload) ||
      Object.keys(value.payload).length !== 1 ||
      !isNonEmptyString(value.payload.url)
    ) {
      return validationError(
        commandId,
        "INVALID_COMMAND_PAYLOAD",
        "URL inspection requires only a non-empty URL.",
      );
    }
  } else if (!isEmptyRecord(value.payload)) {
    return validationError(
      commandId,
      "INVALID_COMMAND_PAYLOAD",
      "This command requires an empty payload.",
    );
  }

  return { ok: true, command: value as unknown as AutomationCommand };
}

function isLifecycleState(value: unknown): value is BrowserLifecycleState {
  return [
    "closed",
    "launching",
    "ready",
    "navigating",
    "closing",
    "failed",
  ].includes(value as BrowserLifecycleState);
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isInspectionField(value: unknown) {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.inspectionId) &&
    ["input", "textarea", "select", "button"].includes(
      value.category as InspectionFieldCategory,
    ) &&
    (value.inputType === undefined || typeof value.inputType === "string") &&
    typeof value.accessibleName === "string" &&
    typeof value.required === "boolean" &&
    typeof value.disabled === "boolean" &&
    typeof value.readOnly === "boolean" &&
    (value.autocomplete === undefined || typeof value.autocomplete === "string")
  );
}

function isInspectionSnapshot(value: UnknownRecord) {
  return (
    isNonEmptyString(value.requestedUrl) &&
    isNonEmptyString(value.finalUrl) &&
    typeof value.title === "string" &&
    isNonEmptyString(value.inspectedAt) &&
    Number.isFinite(Date.parse(value.inspectedAt)) &&
    value.navigationOutcome === "loaded" &&
    (value.httpStatus === undefined ||
      isNonNegativeInteger(value.httpStatus)) &&
    typeof value.secure === "boolean" &&
    isNonNegativeInteger(value.formCount) &&
    isNonNegativeInteger(value.visibleFieldCount) &&
    isNonNegativeInteger(value.visibleButtonCount) &&
    isNonNegativeInteger(value.visibleLinkCount) &&
    Array.isArray(value.headings) &&
    value.headings.every((heading) => typeof heading === "string") &&
    Array.isArray(value.fields) &&
    value.fields.every(isInspectionField) &&
    value.visibleFieldCount === value.fields.length &&
    ["workday", "greenhouse", "unknown"].includes(
      value.probableAts as AtsClassification,
    ) &&
    Array.isArray(value.atsEvidence) &&
    value.atsEvidence.every((evidence) => typeof evidence === "string") &&
    isRevision(value.revision)
  );
}

function isWorkerPingResult(value: unknown): value is WorkerPingResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 4 &&
    value.available === true &&
    value.protocolVersion === AUTOMATION_PROTOCOL_VERSION &&
    value.lifecycleState === "ready" &&
    isRevision(value.revision)
  );
}

function isAutomationSessionStatus(
  value: unknown,
): value is AutomationSessionStatus {
  if (
    !isRecord(value) ||
    ![3, 4].includes(Object.keys(value).length) ||
    typeof value.active !== "boolean" ||
    value.lifecycleState !== "ready" ||
    !isRevision(value.revision) ||
    !(value.sessionId === undefined || isNonEmptyString(value.sessionId))
  ) {
    return false;
  }
  return value.active
    ? isNonEmptyString(value.sessionId)
    : value.sessionId === undefined;
}

function isSessionInitializeResult(
  value: unknown,
): value is SessionInitializeResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    isNonEmptyString(value.sessionId) &&
    value.lifecycleState === "ready"
  );
}

function isSessionCloseResult(value: unknown): value is SessionCloseResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    isNonEmptyString(value.closedSessionId) &&
    value.lifecycleState === "ready"
  );
}

function isBrowserStatusResult(value: unknown): value is BrowserStatusResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 6 &&
    isLifecycleState(value.lifecycleState) &&
    typeof value.contextActive === "boolean" &&
    typeof value.pageAvailable === "boolean" &&
    isRevision(value.revision) &&
    ["none", "current", "stale", "uncertain"].includes(
      value.capturedApplicationViewStatus as string,
    ) &&
    (value.capturedApplicationViewId === null ||
      isBoundedNonEmptyString(value.capturedApplicationViewId, 128))
  );
}

function isBrowserLaunchResult(value: unknown): value is BrowserLaunchResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 3 &&
    value.lifecycleState === "ready" &&
    value.contextActive === true &&
    value.pageAvailable === true
  );
}

function isBrowserCloseResult(value: unknown): value is BrowserCloseResult {
  return (
    isRecord(value) &&
    Object.keys(value).length === 4 &&
    value.lifecycleState === "closed" &&
    value.contextActive === false &&
    value.pageAvailable === false &&
    typeof value.alreadyClosed === "boolean"
  );
}

function isAutomationCommandResult(
  value: unknown,
): value is AutomationCommandResult {
  return (
    isWorkerPingResult(value) ||
    isAutomationSessionStatus(value) ||
    isSessionInitializeResult(value) ||
    isSessionCloseResult(value) ||
    isBrowserStatusResult(value) ||
    isBrowserLaunchResult(value) ||
    isBrowserCloseResult(value) ||
    (isRecord(value) && isInspectionSnapshot(value)) ||
    isApplicationPageModelV2(value) ||
    isFillPlanV2(value)
  );
}

export function isAutomationResponse(
  value: unknown,
): value is AutomationResponse {
  if (
    !isRecord(value) ||
    value.protocolVersion !== AUTOMATION_PROTOCOL_VERSION ||
    !isNonEmptyString(value.commandId) ||
    !isRevision(value.revision)
  ) {
    return false;
  }
  if (value.status === "success") {
    return (
      Object.keys(value).length === 5 && isAutomationCommandResult(value.result)
    );
  }
  return (
    value.status === "error" &&
    Object.keys(value).length === 5 &&
    isRecord(value.error) &&
    Object.keys(value.error).length === 2 &&
    typeof value.error.code === "string" &&
    AUTOMATION_ERROR_CODES.includes(value.error.code as AutomationErrorCode) &&
    isBoundedNonEmptyString(value.error.message, AUTOMATION_ERROR_MESSAGE_LIMIT)
  );
}

export function isAutomationResponseForCommand(
  value: unknown,
  commandType: AutomationCommandType,
): value is AutomationResponse {
  if (!isAutomationResponse(value)) return false;
  if (value.status === "error") return true;

  switch (commandType) {
    case "worker:ping":
      return isWorkerPingResult(value.result);
    case "session:get-status":
      return isAutomationSessionStatus(value.result);
    case "session:initialize":
      return isSessionInitializeResult(value.result);
    case "session:close":
      return isSessionCloseResult(value.result);
    case "browser:launch":
      return isBrowserLaunchResult(value.result);
    case "browser:get-status":
      return isBrowserStatusResult(value.result);
    case "page:inspect-url":
      return isRecord(value.result) && isInspectionSnapshot(value.result);
    case "page:get-application-model":
      return (
        isApplicationPageModelV2(value.result) &&
        value.result.revision === value.revision
      );
    case "page:create-fill-plan":
      return (
        isFillPlanV2(value.result) &&
        value.result.workerRevision === value.revision
      );
    case "browser:close":
      return isBrowserCloseResult(value.result);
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
