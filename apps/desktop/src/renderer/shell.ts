import type {
  AscentApi,
  ApplicationMetadataResponse,
  AutomationProtocolError,
  AutomationSessionStatus,
  AutomationWorkerLifecycleState,
  AutomationWorkerStatus,
} from "@ascent/shared";

export interface ShellState {
  metadata: ApplicationMetadataResponse;
  mainProcessConnected: boolean;
  worker: AutomationWorkerStatus;
  session: AutomationSessionStatus;
}

export async function loadShellState(api: AscentApi): Promise<ShellState> {
  const [metadata, health, worker] = await Promise.all([
    api.getApplicationMetadata(),
    api.healthCheck(),
    api.getAutomationWorkerStatus(),
  ]);
  const sessionResult = await api.getAutomationSessionStatus();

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

export function displayOperationalError(error: AutomationProtocolError) {
  return error.message;
}
