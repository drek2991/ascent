import type {
  AscentApi,
  ApplicationMetadataResponse,
  ApplicationPageModelV1,
  AutomationOperationResult,
  ApplicationControlType,
  AutomationProtocolError,
  AutomationSessionStatus,
  AutomationWorkerLifecycleState,
  AutomationWorkerStatus,
  BrowserStatusResult,
  CreateFillPlanRequestV1,
  FillPlanReasonCode,
  FillPlanStatus,
  FillPlanV1,
  ProposedAnswerV1,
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
      mainProcessConnected:
        health.ok === true && health.service === "electron-main",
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
    mainProcessConnected:
      health.ok === true && health.service === "electron-main",
    worker,
    session: sessionResult.ok
      ? sessionResult.value
      : {
          active: false,
          lifecycleState: "ready",
          revision: worker.revision,
        },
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
  if (browser.lifecycleState === "ready" && browser.contextActive) {
    return { label: "Connected", tone: "positive" };
  }
  if (browser.lifecycleState === "failed") {
    return { label: "Connection failed", tone: "danger" };
  }
  if (browser.lifecycleState === "launching") {
    return { label: "Connecting", tone: "warning" };
  }
  if (browser.lifecycleState === "navigating") {
    return { label: "Loading page", tone: "warning" };
  }
  if (browser.lifecycleState === "closing") {
    return { label: "Closing", tone: "warning" };
  }
  return { label: "Closed", tone: "neutral" };
}

export function currentWorkflowStage(
  state: ShellState | null,
  hasModel: boolean,
  hasPlan: boolean,
): WorkflowStage {
  if (!state) return "connect";
  if (
    state.worker.lifecycleState !== "ready" ||
    !state.session.active ||
    state.browser.lifecycleState !== "ready" ||
    !state.browser.contextActive ||
    !state.browser.pageAvailable
  ) {
    return "connect";
  }
  if (!hasModel) return "inspect";
  if (!hasPlan) return "draft";
  return "review-plan";
}

export function canStartWorker(state: AutomationWorkerLifecycleState) {
  return state === "stopped" || state === "failed";
}

export function canStopWorker(state: AutomationWorkerLifecycleState) {
  return state === "ready";
}

export function canInitializeSession(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
) {
  return workerState === "ready" && !session.active;
}

export function canCloseSession(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
) {
  return workerState === "ready" && session.active;
}

export function canLaunchBrowser(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
) {
  return (
    workerState === "ready" &&
    session.active &&
    !browser.contextActive &&
    (browser.lifecycleState === "closed" || browser.lifecycleState === "failed")
  );
}

export function canCloseBrowser(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
) {
  return workerState === "ready" && session.active && browser.contextActive;
}

export function canInspectUrl(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
  url: string,
) {
  if (
    workerState !== "ready" ||
    !session.active ||
    browser.lifecycleState !== "ready" ||
    !browser.contextActive ||
    !browser.pageAvailable
  ) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function canCaptureApplicationPageModel(
  workerState: AutomationWorkerLifecycleState,
  session: AutomationSessionStatus,
  browser: BrowserStatusResult,
  hasModel: boolean,
) {
  return (
    workerState === "ready" &&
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
): Promise<AutomationOperationResult<ApplicationPageModelV1>> {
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
) {
  if (!hasAvailableApplicationPage(current)) return true;
  return (
    previous !== null &&
    (previous.session.sessionId !== current.session.sessionId ||
      previous.browser.revision !== current.browser.revision)
  );
}

export interface DraftControlBinding {
  question: ApplicationPageModelV1["frames"][number]["ungroupedQuestions"][number];
  control: ApplicationPageModelV1["frames"][number]["ungroupedQuestions"][number]["controls"][number];
}

export function listDraftControls(
  model: ApplicationPageModelV1,
): DraftControlBinding[] {
  const controls: DraftControlBinding[] = [];
  const add = (question: DraftControlBinding["question"]) => {
    for (const control of question.controls)
      controls.push({ question, control });
  };
  for (const frame of model.frames) frame.ungroupedQuestions.forEach(add);
  for (const form of model.forms) {
    for (const section of form.sections) section.questions.forEach(add);
  }
  return controls;
}

export type DraftControlCategory =
  "supported" | "password" | "manual-only" | "prohibited";

export function draftControlCategory({
  question,
  control,
}: DraftControlBinding): DraftControlCategory {
  const evidence =
    `${question.label} ${control.accessibleName} ${control.autocomplete ?? ""}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ");
  if (control.controlType === "password") return "password" as const;
  if (
    /\b(ssn|social security|national identification|national identity|national id|taxpayer identification|taxpayer id)\b/.test(
      evidence,
    )
  ) {
    return "prohibited" as const;
  }
  if (
    control.controlType === "file" ||
    control.controlType === "rich-text" ||
    control.controlType === "unknown" ||
    control.controlType === "button-like" ||
    control.controlType === "radio" ||
    (control.truncated && control.options.length > 0) ||
    ([
      "select",
      "radio-group",
      "checkbox-group",
      "combobox",
      "listbox",
    ].includes(control.controlType) &&
      control.options.length === 0)
  ) {
    return "manual-only" as const;
  }
  if (
    control.disabled ||
    control.readOnly ||
    question.disabled ||
    question.readOnly
  ) {
    return "prohibited" as const;
  }
  return "supported" as const;
}

export function buildFillPlanRequest(
  model: ApplicationPageModelV1,
  drafts: ReadonlyMap<string, ProposedAnswerV1>,
): CreateFillPlanRequestV1 {
  return {
    fillPlanVersion: 1,
    pageInstanceId: model.pageInstanceId,
    snapshotId: model.snapshotId,
    proposedAnswers: [...drafts.values()],
  };
}

export function planMatchesModel(
  plan: FillPlanV1,
  model: ApplicationPageModelV1,
) {
  return (
    plan.pageInstanceId === model.pageInstanceId &&
    plan.snapshotId === model.snapshotId &&
    plan.workerRevision === model.revision
  );
}

export function describeMissingRequiredReason(
  reason: FillPlanV1["missingRequired"][number]["reason"],
) {
  if (reason === "PASSWORD_MANUAL_ENTRY_REQUIRED") {
    return "Manual entry required in Chrome — not accepted by Ascent";
  }
  if (reason === "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED") {
    return "Protected field requires manual completion in Chrome";
  }
  if (reason === "EXISTING_ANSWER_UNKNOWN") {
    return "Existing answer is unknown — verify manually in Chrome";
  }
  if (reason === "CONTROL_DISABLED") {
    return "Required control is disabled — review in Chrome";
  }
  if (reason === "CONTROL_READ_ONLY") {
    return "Required control is read-only — review in Chrome";
  }
  if (reason === "NO_EXECUTABLE_ANSWER") {
    return "No executable Ascent answer is available";
  }
  return "No proposed answer";
}

export function shortenModelId(identifier: string) {
  if (identifier.length <= 12) return identifier;
  return `${identifier.slice(0, 6)}…${identifier.slice(-4)}`;
}

export interface ApplicationPageModelPresentationNotice {
  kind: "stabilization" | "truncation";
  tone: "positive" | "warning";
  title: string;
  detail: string;
}

export function getApplicationPageModelPresentation(
  stabilizationStatus: ApplicationPageModelV1["stabilizationStatus"],
  truncated: boolean,
): ApplicationPageModelPresentationNotice[] {
  const notices: ApplicationPageModelPresentationNotice[] = [];

  if (stabilizationStatus === "stable") {
    notices.push({
      kind: "stabilization",
      tone: "positive",
      title: "Page stabilized",
      detail: truncated
        ? "The page settled before capture."
        : "Capture is complete within model bounds.",
    });
  } else if (stabilizationStatus === "timed-out") {
    notices.push({
      kind: "stabilization",
      tone: "warning",
      title: "Page did not settle",
      detail:
        "Meaningful page structure was captured, but the page did not settle. Use Refresh Model to capture the page again.",
    });
  } else {
    notices.push({
      kind: "stabilization",
      tone: "warning",
      title: "Page may still be loading",
      detail:
        "Meaningful page structure was not observed. The page may still load; use Refresh Model to capture the page again.",
    });
  }

  if (truncated) {
    notices.push({
      kind: "truncation",
      tone: "warning",
      title: "Capture was truncated",
      detail: "Some collections exceeded the model bounds.",
    });
  }

  return notices;
}

export function countApplicationPageModel(model: ApplicationPageModelV1) {
  let sections = 0;
  let questions = 0;
  let requiredQuestions = 0;
  let controls = 0;
  let options = 0;
  const countQuestion = (
    question: ApplicationPageModelV1["frames"][number]["ungroupedQuestions"][number],
  ) => {
    questions += 1;
    if (question.required) requiredQuestions += 1;
    controls += question.controls.length;
    for (const control of question.controls) {
      options += control.options.length;
    }
  };

  for (const frame of model.frames) {
    frame.ungroupedQuestions.forEach(countQuestion);
  }
  for (const form of model.forms) {
    sections += form.sections.length;
    for (const section of form.sections) {
      section.questions.forEach(countQuestion);
    }
  }
  return {
    forms: model.forms.length,
    sections,
    questions,
    requiredQuestions,
    controls,
    options,
    actions: model.actions.length,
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
    "button-like": "Button-like control",
    unknown: "Unknown control",
  };
  return descriptions[controlType];
}

export function describeCaptureStatus(
  status: ApplicationPageModelV1["stabilizationStatus"],
) {
  if (status === "stable") return "Captured";
  if (status === "timed-out") return "Captured with stabilization warning";
  return "Capture may be incomplete";
}

export function describeFillPlanStatus(status: FillPlanStatus) {
  const descriptions: Record<FillPlanStatus, string> = {
    ready: "Ready",
    "needs-review": "Needs review",
    blocked: "Blocked",
    invalid: "Invalid",
  };
  return descriptions[status];
}

export function describeFillPlanReason(reason: FillPlanReasonCode) {
  const descriptions: Record<FillPlanReasonCode, string> = {
    ANSWER_READY: "Proposed answer is structurally ready",
    ANSWER_REQUIRED: "An answer is required",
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
  };
  return descriptions[reason];
}

export function displayOperationalError(error: AutomationProtocolError) {
  return error.message;
}
