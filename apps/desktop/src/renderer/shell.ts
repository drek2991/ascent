import type {
  AscentApi,
  ApplicationMetadataResponse,
  ApplicationPageModelV1,
  AutomationOperationResult,
  AutomationProtocolError,
  AutomationSessionStatus,
  AutomationWorkerLifecycleState,
  AutomationWorkerStatus,
  BrowserStatusResult,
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
  let controls = 0;
  let options = 0;
  const countQuestion = (
    question: ApplicationPageModelV1["frames"][number]["ungroupedQuestions"][number],
  ) => {
    questions += 1;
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
    controls,
    options,
    actions: model.actions.length,
    messages: model.messages.length,
    frames: model.frames.length,
  };
}

export function displayOperationalError(error: AutomationProtocolError) {
  return error.message;
}
