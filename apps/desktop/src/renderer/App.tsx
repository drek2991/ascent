import { useCallback, useEffect, useState } from "react";
import type {
  AutomationProtocolError,
  PageInspectionSnapshot,
} from "@ascent/shared";
import type { ShellState } from "./shell";
import {
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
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
  const [applicationUrl, setApplicationUrl] = useState("");
  const [inspection, setInspection] = useState<PageInspectionSnapshot | null>(
    null,
  );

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

  const runAction = async <T,>(
    action: () => Promise<
      { ok: true; value: T } | { ok: false; error: AutomationProtocolError }
    >,
    onSuccess?: (value: T) => void,
  ) => {
    setActionPending(true);
    setOperationalError(null);
    try {
      const result = await action();
      if (!result.ok) {
        setOperationalError(displayOperationalError(result.error));
      } else {
        onSuccess?.(result.value);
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
  const browser = shellState?.browser ?? {
    lifecycleState: "closed" as const,
    contextActive: false,
    pageAvailable: false,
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
              onClick={() =>
                void runAction(window.ascent.stopAutomationWorker, () =>
                  setInspection(null),
                )
              }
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
                void runAction(window.ascent.closeAutomationSession, () =>
                  setInspection(null),
                )
              }
            >
              Close Session
            </button>
          </div>
        </section>

        <section className="browser-section" aria-labelledby="browser-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Read-only inspection</p>
              <h2 id="browser-heading">Google Chrome</h2>
            </div>
            <span className="worker-state" data-status={browser.lifecycleState}>
              {browser.lifecycleState}
            </span>
          </div>

          <dl className="status-list" aria-live="polite">
            <div>
              <dt>Current revision</dt>
              <dd>{browser.revision}</dd>
            </div>
            <div>
              <dt>Browser context</dt>
              <dd>{browser.contextActive ? "Active" : "Closed"}</dd>
            </div>
          </dl>

          <div className="worker-actions">
            <button
              type="button"
              disabled={
                actionPending ||
                !canLaunchBrowser(workerState, session, browser)
              }
              onClick={() => void runAction(window.ascent.launchBrowser)}
            >
              Launch Chrome
            </button>
            <button
              type="button"
              disabled={
                actionPending || !canCloseBrowser(workerState, session, browser)
              }
              onClick={() =>
                void runAction(window.ascent.closeBrowser, () =>
                  setInspection(null),
                )
              }
            >
              Close Chrome
            </button>
          </div>

          <label className="url-field">
            <span>Application URL</span>
            <input
              type="url"
              inputMode="url"
              value={applicationUrl}
              placeholder="https://example.com"
              disabled={actionPending}
              onChange={(event) => {
                setApplicationUrl(event.target.value);
                setInspection(null);
              }}
            />
          </label>
          <button
            className="inspect-button"
            type="button"
            disabled={
              actionPending ||
              !canInspectUrl(workerState, session, browser, applicationUrl)
            }
            onClick={() =>
              void runAction(
                () => window.ascent.inspectApplicationUrl(applicationUrl),
                setInspection,
              )
            }
          >
            Inspect URL
          </button>

          {inspection && (
            <section
              className="inspection-result"
              aria-labelledby="result-heading"
            >
              <h3 id="result-heading">Inspection snapshot</h3>
              <dl className="inspection-grid">
                <div>
                  <dt>Requested URL</dt>
                  <dd>{inspection.requestedUrl}</dd>
                </div>
                <div>
                  <dt>Final URL</dt>
                  <dd>{inspection.finalUrl}</dd>
                </div>
                <div>
                  <dt>Page title</dt>
                  <dd>{inspection.title || "Untitled"}</dd>
                </div>
                <div>
                  <dt>Probable ATS</dt>
                  <dd>{inspection.probableAts}</dd>
                </div>
                <div>
                  <dt>Forms</dt>
                  <dd>{inspection.formCount}</dd>
                </div>
                <div>
                  <dt>Visible fields</dt>
                  <dd>{inspection.visibleFieldCount}</dd>
                </div>
                <div>
                  <dt>Visible buttons</dt>
                  <dd>{inspection.visibleButtonCount}</dd>
                </div>
              </dl>
              {inspection.fields.length > 0 && (
                <ul className="field-list">
                  {inspection.fields.map((field) => (
                    <li key={field.inspectionId}>
                      <strong>
                        {field.accessibleName || "Unnamed control"}
                      </strong>
                      <span>
                        {field.category}
                        {field.inputType ? ` · ${field.inputType}` : ""}
                        {field.required ? " · required" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </section>

        {(operationalError ?? shellState?.worker.error?.message) && (
          <p className="operational-error" role="status">
            {operationalError ?? shellState?.worker.error?.message}
          </p>
        )}

        <p className="notice">
          Inspection reports bounded structural metadata only. Filling,
          traversal, review, approval, and submission are not implemented.
        </p>
      </section>
    </main>
  );
}
