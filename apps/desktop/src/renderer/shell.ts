import type {
  AscentApi,
  ApplicationMetadataResponse,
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

export function displayOperationalError(error: AutomationProtocolError) {
  return error.message;
}
