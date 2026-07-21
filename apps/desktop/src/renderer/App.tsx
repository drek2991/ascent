import { useCallback, useEffect, useState } from "react";
import type { AutomationProtocolError } from "@ascent/shared";
import type { ShellState } from "./shell";
import {
  canCloseSession,
  canInitializeSession,
  canStartWorker,
  canStopWorker,
  displayOperationalError,
  loadShellState,
} from "./shell";

export function App() {
  const [shellState, setShellState] = useState<ShellState | null>(null);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [operationalError, setOperationalError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const state = await loadShellState(window.ascent);
    setShellState(state);
    return state;
  }, []);

  useEffect(() => {
    let active = true;

    refresh().catch(() => {
      if (active) setConnectionFailed(true);
    });

    return () => {
      active = false;
    };
  }, [refresh]);

  const runAction = async (
    action: () => Promise<
      | { ok: true; value: unknown }
      | { ok: false; error: AutomationProtocolError }
    >,
  ) => {
    setActionPending(true);
    setOperationalError(null);
    try {
      const result = await action();
      if (!result.ok) {
        setOperationalError(displayOperationalError(result.error));
      }
      await refresh();
    } catch {
      setOperationalError("The automation operation could not be completed.");
    } finally {
      setActionPending(false);
    }
  };

  const connectionStatus = connectionFailed
    ? "Unavailable"
    : shellState?.mainProcessConnected
      ? "Connected"
      : "Checking…";
  const workerState = shellState?.worker.lifecycleState ?? "stopped";
  const session = shellState?.session ?? {
    active: false,
    lifecycleState: "ready" as const,
    revision: 0,
  };

  return (
    <main className="shell">
      <section className="shell-card" aria-labelledby="product-name">
        <p className="eyebrow">Application shell</p>
        <h1 id="product-name">{shellState?.metadata.name ?? "Ascent"}</h1>
        <p className="scope">
          {shellState?.metadata.scope ?? "Job Auto-Applier MVP"}
        </p>

        <dl className="status-list">
          <div>
            <dt>Application-shell status</dt>
            <dd>Ready</dd>
          </div>
          <div>
            <dt>Main-process connection</dt>
            <dd data-status={connectionStatus.toLowerCase()}>
              {connectionStatus}
            </dd>
          </div>
        </dl>

        <section className="worker-section" aria-labelledby="worker-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Isolated process</p>
              <h2 id="worker-heading">Automation worker</h2>
            </div>
            <span className="worker-state" data-status={workerState}>
              {workerState}
            </span>
          </div>

          <dl className="status-list" aria-live="polite">
            <div>
              <dt>Worker revision</dt>
              <dd>{shellState?.worker.revision ?? 0}</dd>
            </div>
            <div>
              <dt>Automation session</dt>
              <dd>{session.active ? "Active" : "Inactive"}</dd>
            </div>
          </dl>

          <div className="worker-actions">
            <button
              type="button"
              disabled={actionPending || !canStartWorker(workerState)}
              onClick={() =>
                void runAction(window.ascent.startAutomationWorker)
              }
            >
              Start Worker
            </button>
            <button
              type="button"
              disabled={actionPending || !canStopWorker(workerState)}
              onClick={() => void runAction(window.ascent.stopAutomationWorker)}
            >
              Stop Worker
            </button>
            <button
              type="button"
              disabled={
                actionPending || !canInitializeSession(workerState, session)
              }
              onClick={() =>
                void runAction(window.ascent.initializeAutomationSession)
              }
            >
              Initialize Session
            </button>
            <button
              type="button"
              disabled={actionPending || !canCloseSession(workerState, session)}
              onClick={() =>
                void runAction(window.ascent.closeAutomationSession)
              }
            >
              Close Session
            </button>
          </div>

          {(operationalError ?? shellState?.worker.error?.message) && (
            <p className="operational-error" role="status">
              {operationalError ?? shellState?.worker.error?.message}
            </p>
          )}
        </section>

        <p className="notice">
          Worker isolation is available. Browser automation has not yet been
          implemented.
        </p>
      </section>
    </main>
  );
}
