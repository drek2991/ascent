import { useEffect, useState } from "react";
import type { ShellState } from "./shell";
import { loadShellState } from "./shell";

export function App() {
  const [shellState, setShellState] = useState<ShellState | null>(null);
  const [connectionFailed, setConnectionFailed] = useState(false);

  useEffect(() => {
    let active = true;

    loadShellState(window.ascent)
      .then((state) => {
        if (active) {
          setShellState(state);
        }
      })
      .catch(() => {
        if (active) {
          setConnectionFailed(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const connectionStatus = connectionFailed
    ? "Unavailable"
    : shellState?.mainProcessConnected
      ? "Connected"
      : "Checking…";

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

        <p className="notice">
          Browser automation has not yet been implemented.
        </p>
      </section>
    </main>
  );
}
