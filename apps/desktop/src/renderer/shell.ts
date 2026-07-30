import type {
  ApplicationControlType,
  ApplicationMetadataResponse,
  ApplicationPageModelV2,
  ApplicationQuestionV2,
  AscentApi,
  AutomationOperationResult,
  AutomationProtocolError,
  AutomationSessionStatus,
  AutomationWorkerLifecycleState,
  AutomationWorkerStatus,
  BrowserStatusResult,
  CreateFillPlanRequestV2,
  FillPlanReasonCodeV2,
  FillPlanStatusV2,
  FillPlanV2,
  MissingRequiredReasonV2,
  ProposedAnswerValueV2,
  ProposedQuestionAnswerV2,
} from "@ascent/shared";

export interface ShellState {
  metadata: ApplicationMetadataResponse;
  mainProcessConnected: boolean;
  worker: AutomationWorkerStatus;
  session: AutomationSessionStatus;
  browser: BrowserStatusResult;
}

function closedBrowser(revision: number): BrowserStatusResult {
  return {
    lifecycleState: "closed",
    contextActive: false,
    pageAvailable: false,
    revision,
    capturedApplicationViewStatus: "none",
    capturedApplicationViewId: null,
  };
}

export async function loadShellState(api: AscentApi): Promise<ShellState> {
  const [metadata, health, worker] = await Promise.all([
    api.getApplicationMetadata(),
    api.healthCheck(),
    api.getAutomationWorkerStatus(),
  ]);
  if (worker.lifecycleState !== "ready") {
    return {
      metadata,
      mainProcessConnected: health.ok && health.service === "electron-main",
      worker,
      session: {
        active: false,
        lifecycleState: "ready",
        revision: worker.revision,
      },
      browser: closedBrowser(worker.revision),
    };
  }
  const [sessionResult, browserResult] = await Promise.all([
    api.getAutomationSessionStatus(),
    api.getBrowserStatus(),
  ]);
  return {
    metadata,
    mainProcessConnected: health.ok && health.service === "electron-main",
    worker,
    session: sessionResult.ok
      ? sessionResult.value
      : { active: false, lifecycleState: "ready", revision: worker.revision },
    browser: browserResult.ok
      ? browserResult.value
      : closedBrowser(worker.revision),
  };
}

export type WorkflowStage = "connect" | "inspect" | "draft" | "review-plan";
export interface StatusPresentation {
  label: string;
  tone: "neutral" | "positive" | "warning" | "danger";
}

export function describeWorkerStatus(
  state: AutomationWorkerLifecycleState,
): StatusPresentation {
  if (state === "ready") return { label: "Ready", tone: "positive" };
  if (state === "failed") return { label: "Failed", tone: "danger" };
  if (state === "starting") return { label: "Starting", tone: "warning" };
  if (state === "stopping") return { label: "Stopping", tone: "warning" };
  return { label: "Stopped", tone: "neutral" };
}
export function describeSessionStatus(
  session: AutomationSessionStatus,
): StatusPresentation {
  return session.active
    ? { label: "Active", tone: "positive" }
    : { label: "Inactive", tone: "neutral" };
}
export function describeChromeStatus(
  browser: BrowserStatusResult,
): StatusPresentation {
  if (browser.lifecycleState === "ready" && browser.contextActive)
    return { label: "Connected", tone: "positive" };
  if (browser.lifecycleState === "failed")
    return { label: "Connection failed", tone: "danger" };
  if (browser.lifecycleState === "launching")
    return { label: "Connecting", tone: "warning" };
  if (browser.lifecycleState === "navigating")
    return { label: "Loading page", tone: "warning" };
  if (browser.lifecycleState === "closing")
    return { label: "Closing", tone: "warning" };
  return { label: "Closed", tone: "neutral" };
}

export function currentWorkflowStage(
  state: ShellState | null,
  hasModel: boolean,
  hasPlan: boolean,
): WorkflowStage {
  if (
    !state ||
    state.worker.lifecycleState !== "ready" ||
    !state.session.active ||
    state.browser.lifecycleState !== "ready" ||
    !state.browser.contextActive ||
    !state.browser.pageAvailable
  )
    return "connect";
  if (!hasModel) return "inspect";
  if (!hasPlan) return "draft";
  return "review-plan";
}
export const canStartWorker = (state: AutomationWorkerLifecycleState) =>
  state === "stopped" || state === "failed";
export const canStopWorker = (state: AutomationWorkerLifecycleState) =>
  state === "ready";
export const canInitializeSession = (
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
) => state === "ready" && !session.active;
export const canCloseSession = (
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
) => state === "ready" && session.active;
export function canLaunchBrowser(
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
) {
  return (
    state === "ready" &&
    session.active &&
    !browser.contextActive &&
    (browser.lifecycleState === "closed" || browser.lifecycleState === "failed")
  );
}
export function canCloseBrowser(
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
) {
  return state === "ready" && session.active && browser.contextActive;
}
export function canInspectUrl(
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
  url: string,
) {
  if (
    state !== "ready" ||
    !session.active ||
    browser.lifecycleState !== "ready" ||
    !browser.contextActive ||
    !browser.pageAvailable
  )
    return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}
export function canCaptureApplicationPageModel(
  state: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
  hasModel: boolean,
) {
  return (
    state === "ready" &&
    session.active &&
    browser.lifecycleState === "ready" &&
    browser.contextActive &&
    browser.pageAvailable &&
    hasModel
  );
}

export async function inspectAndCaptureApplicationPageModel(
  api: AscentApi,
  url: string,
): Promise<AutomationOperationResult<ApplicationPageModelV2>> {
  const inspection = await api.inspectApplicationUrl(url);
  if (!inspection.ok) return inspection;
  return api.getCurrentApplicationPageModel();
}
export async function refreshApplicationPageModel(
  api: AscentApi,
  onStarted: () => void,
) {
  onStarted();
  return api.refreshCurrentApplicationPageModel();
}
export function hasAvailableApplicationPage(state: ShellState) {
  return (
    state.mainProcessConnected &&
    state.worker.lifecycleState === "ready" &&
    state.session.active &&
    state.browser.lifecycleState === "ready" &&
    state.browser.contextActive &&
    state.browser.pageAvailable
  );
}
export function shouldClearApplicationPageModel(
  previous: ShellState | null,
  current: ShellState,
  model?: ApplicationPageModelV2 | null,
) {
  if (!hasAvailableApplicationPage(current)) return true;
  if (
    current.browser.capturedApplicationViewStatus === "stale" ||
    current.browser.capturedApplicationViewStatus === "uncertain"
  )
    return true;
  if (
    model &&
    current.browser.capturedApplicationViewStatus === "current" &&
    current.browser.capturedApplicationViewId !== model.applicationViewId
  )
    return true;
  return (
    previous !== null &&
    (previous.session.sessionId !== current.session.sessionId ||
      previous.browser.revision !== current.browser.revision)
  );
}

export interface DraftControlBinding {
  question: ApplicationQuestionV2;
  control: ApplicationQuestionV2["controls"][number];
}
export function listDraftControls(
  model: ApplicationPageModelV2,
): DraftControlBinding[] {
  return model.questions.flatMap((question) =>
    question.controls.map((control) => ({ question, control })),
  );
}
export type DraftControlCategory =
  "supported" | "password" | "manual-only" | "prohibited";
export function draftControlCategory({
  question,
  control,
}: DraftControlBinding): DraftControlCategory {
  if (control.controlType === "password") return "password";
  if (question.answerPolicy.policy === "prohibited") return "prohibited";
  if (
    question.answerPolicy.policy === "manual-only" ||
    control.controlType === "file" ||
    control.controlType === "rich-text" ||
    control.controlType === "unknown" ||
    control.controlType === "radio" ||
    control.choiceCardinality === "unknown" ||
    (control.truncated && control.options.length > 0) ||
    ([
      "select",
      "radio-group",
      "checkbox-group",
      "combobox",
      "listbox",
    ].includes(control.controlType) &&
      control.options.length === 0)
  )
    return "manual-only";
  if (
    control.disabled ||
    control.readOnly ||
    question.disabled ||
    question.readOnly
  )
    return "prohibited";
  return "supported";
}

export type DraftAnswers = ReadonlyMap<string, ProposedAnswerValueV2>;
export function buildFillPlanRequest(
  model: ApplicationPageModelV2,
  drafts: DraftAnswers,
): CreateFillPlanRequestV2 {
  const proposedAnswers: ProposedQuestionAnswerV2[] = [];
  for (const question of model.questions) {
    const controlAnswers = question.controls.flatMap((control) => {
      const answer = drafts.get(control.controlId);
      return answer ? [{ controlId: control.controlId, answer }] : [];
    });
    if (controlAnswers.length > 0)
      proposedAnswers.push({ questionId: question.questionId, controlAnswers });
  }
  return {
    fillPlanVersion: 2,
    scope: "current-view",
    pageInstanceId: model.pageInstanceId,
    applicationViewId: model.applicationViewId,
    snapshotId: model.snapshotId,
    proposedAnswers,
  };
}
export function planMatchesModel(
  plan: FillPlanV2,
  model: ApplicationPageModelV2,
) {
  return (
    plan.scope === model.scope &&
    plan.pageInstanceId === model.pageInstanceId &&
    plan.applicationViewId === model.applicationViewId &&
    plan.snapshotId === model.snapshotId &&
    plan.workerRevision === model.revision
  );
}

export function describeMissingRequiredReason(reason: MissingRequiredReasonV2) {
  const descriptions: Record<MissingRequiredReasonV2, string> = {
    NO_PROPOSED_ANSWER: "No proposed answer",
    EXISTING_ANSWER_UNKNOWN:
      "Existing answer is unknown — verify manually in Chrome",
    NO_EXECUTABLE_ANSWER: "No executable Ascent answer is available",
    CONTROL_DISABLED: "Required control is disabled — review in Chrome",
    CONTROL_READ_ONLY: "Required control is read-only — review in Chrome",
    PASSWORD_MANUAL_ENTRY_REQUIRED:
      "Manual entry required in Chrome — not accepted by Ascent",
    PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED:
      "Protected field requires manual completion in Chrome",
    COMPOSITE_ANSWER_INCOMPLETE: "Composite answer is incomplete",
  };
  return descriptions[reason];
}
export function shortenModelId(identifier: string) {
  return identifier.length <= 12
    ? identifier
    : `${identifier.slice(0, 6)}…${identifier.slice(-4)}`;
}
export interface ApplicationPageModelPresentationNotice {
  kind: "stabilization" | "truncation";
  tone: "positive" | "warning";
  title: string;
  detail: string;
}
export function getApplicationPageModelPresentation(
  status: ApplicationPageModelV2["stabilizationStatus"],
  truncated: boolean,
): ApplicationPageModelPresentationNotice[] {
  const notices: ApplicationPageModelPresentationNotice[] =
    status === "stable"
      ? [
          {
            kind: "stabilization",
            tone: "positive",
            title: "Page stabilized",
            detail: truncated
              ? "The page settled before capture."
              : "Capture is complete within model bounds.",
          },
        ]
      : [
          {
            kind: "stabilization",
            tone: "warning",
            title:
              status === "timed-out"
                ? "Page did not settle"
                : "Page may still be loading",
            detail:
              status === "timed-out"
                ? "Meaningful page structure was captured, but the page did not settle. Use Refresh Model to capture the page again."
                : "Meaningful page structure was not observed. The page may still load; use Refresh Model to capture the page again.",
          },
        ];
  if (truncated)
    notices.push({
      kind: "truncation",
      tone: "warning",
      title: "Partial current-view capture",
      detail:
        "Some bounded structure or wording was omitted. Review omission counts and incomplete wording.",
    });
  return notices;
}
export function countApplicationPageModel(model: ApplicationPageModelV2) {
  const options = model.questions.reduce(
    (sum, question) =>
      sum +
      question.controls.reduce(
        (count, control) => count + control.options.length,
        0,
      ),
    0,
  );
  return {
    ...model.summary,
    options,
    messages: model.messages.length,
    frames: model.frames.length,
  };
}
export function describeControlType(controlType: ApplicationControlType) {
  const descriptions: Record<ApplicationControlType, string> = {
    text: "Text input",
    email: "Email input",
    telephone: "Telephone input",
    url: "URL input",
    password: "Password",
    number: "Number input",
    date: "Date input",
    month: "Month input",
    time: "Time input",
    textarea: "Long text",
    "rich-text": "Rich text",
    select: "Select menu",
    combobox: "Combo box",
    listbox: "List box",
    spinbutton: "Number stepper",
    radio: "Radio option",
    "radio-group": "Radio group",
    checkbox: "Checkbox",
    "checkbox-group": "Checkbox group",
    file: "File upload",
    unknown: "Unknown control",
  };
  return descriptions[controlType];
}
export function describeCaptureStatus(
  status: ApplicationPageModelV2["stabilizationStatus"],
) {
  return status === "stable"
    ? "Captured"
    : status === "timed-out"
      ? "Captured with stabilization warning"
      : "Capture may be incomplete";
}
export function describeFillPlanStatus(status: FillPlanStatusV2) {
  return (
    {
      ready: "Ready",
      "needs-review": "Needs review",
      blocked: "Blocked",
      invalid: "Invalid",
    } as const
  )[status];
}
export function describeFillPlanReason(reason: FillPlanReasonCodeV2) {
  const descriptions: Record<FillPlanReasonCodeV2, string> = {
    ANSWER_READY: "Proposed answer is structurally ready",
    REQUIREMENT_UNSPECIFIED: "Requirement is unspecified",
    COMPOSITE_ANSWER_INCOMPLETE: "Composite answer is incomplete",
    NO_ANSWER_BEARING_CONTROLS: "No answer-bearing controls were observed",
    REVIEW_PAGE: "This is a review view",
    SUBMISSION_BOUNDARY: "A submission boundary was observed",
    EXISTING_ANSWER_UNKNOWN: "Existing answer status requires review",
    CONTROL_DISABLED: "The control is disabled",
    CONTROL_READ_ONLY: "The control is read-only",
    PASSWORD_PROTECTED: "Ascent does not accept passwords",
    PROTECTED_IDENTIFICATION:
      "Policy prohibits Ascent from accepting this identification value",
    FILE_UPLOAD_UNSUPPORTED: "File upload requires manual completion",
    RICH_TEXT_UNSUPPORTED: "Rich text requires manual completion",
    OPTIONS_UNAVAILABLE: "Options are unavailable for safe planning",
    CONTROL_KIND_UNSUPPORTED: "This control type is unsupported",
    CONTROL_SEMANTICS_UNCERTAIN: "The control structure requires review",
    MODEL_TRUNCATED: "The captured model was truncated",
    WORDING_TRUNCATED: "Incomplete wording requires review",
  };
  return descriptions[reason];
}
export function displayOperationalError(error: AutomationProtocolError) {
  return error.message;
}
