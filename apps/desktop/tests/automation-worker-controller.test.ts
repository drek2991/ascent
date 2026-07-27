import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { AUTOMATION_PROTOCOL_VERSION } from "@ascent/shared";
import {
  AutomationWorkerController,
  type AutomationWorkerChild,
} from "../src/main/automation-worker-controller";

class FakeChild extends EventEmitter implements AutomationWorkerChild {
  connected = true;
  pid = 1234;
  sent: unknown[] = [];
  killedWith: NodeJS.Signals[] = [];

  send(message: unknown, callback?: (error: Error | null) => void) {
    this.sent.push(message);
    callback?.(null);
    return true;
  }

  kill(signal: NodeJS.Signals = "SIGTERM") {
    this.killedWith.push(signal);
    return true;
  }

  override removeAllListeners() {
    super.removeAllListeners();
    return this;
  }
}

function ready(child: FakeChild) {
  child.emit("message", {
    messageType: "worker:ready",
    protocolVersion: AUTOMATION_PROTOCOL_VERSION,
    revision: 0,
    lifecycleState: "ready",
  });
}

describe("automation worker controller", () => {
  it("attaches only trusted controller browser configuration", async () => {
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      createId: () => "launch-1",
      now: () => "2026-07-21T12:00:00.000Z",
      browserProfilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/trusted/google-chrome",
    });
    const started = controller.start();
    ready(child);
    await started;

    const pending = controller.launchBrowser();
    expect(child.sent).toContainEqual({
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "launch-1",
      commandType: "browser:launch",
      expectedRevision: 0,
      issuedAt: "2026-07-21T12:00:00.000Z",
      payload: {
        profilePath: "/trusted/ascent-profile",
        chromeExecutablePath: "/trusted/google-chrome",
      },
    });
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "launch-1",
      status: "error",
      revision: 0,
      error: { code: "NO_ACTIVE_SESSION", message: "Initialize first." },
    });
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: { code: "NO_ACTIVE_SESSION" },
    });
  });

  it("deduplicates concurrent starts and repeated stops", async () => {
    const child = new FakeChild();
    const forkWorker = vi.fn(() => child);
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker,
    });

    const firstStart = controller.start();
    const secondStart = controller.start();
    expect(firstStart).toBe(secondStart);
    expect(forkWorker).toHaveBeenCalledOnce();
    ready(child);
    await expect(firstStart).resolves.toMatchObject({
      ok: true,
      value: { lifecycleState: "ready" },
    });
    await controller.start();
    expect(forkWorker).toHaveBeenCalledOnce();

    const firstStop = controller.stop();
    const secondStop = controller.stop();
    expect(firstStop).toBe(secondStop);
    expect(child.sent).toHaveLength(1);
    child.emit("message", {
      messageType: "worker:shutdown-acknowledged",
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      revision: 0,
    });
    child.emit("exit", 0, null);
    await expect(firstStop).resolves.toMatchObject({
      ok: true,
      value: { lifecycleState: "stopped" },
    });
    await expect(controller.stop()).resolves.toMatchObject({ ok: true });
  });

  it("detects unexpected exit and rejects pending commands", async () => {
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
    });
    const started = controller.start();
    ready(child);
    await started;

    const pending = controller.ping();
    child.emit("exit", 1, null);

    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: { code: "WORKER_UNAVAILABLE" },
    });
    expect(controller.getStatus().lifecycleState).toBe("failed");
  });

  it("cleans timed-out commands", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      commandTimeoutMs: 25,
    });
    const started = controller.start();
    ready(child);
    await started;

    const pending = controller.ping();
    await vi.advanceTimersByTimeAsync(25);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: { code: "COMMAND_TIMEOUT" },
    });
    vi.useRealTimers();
  });

  it("rejects malformed correlated responses and cleans the timeout", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      commandTimeoutMs: 25,
    });
    const started = controller.start();
    ready(child);
    await started;

    const pending = controller.ping();
    const sent = child.sent[0] as { commandId: string };
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: sent.commandId,
      status: "success",
      revision: 99,
      result: {},
    });
    await vi.advanceTimersByTimeAsync(25);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: { code: "COMMAND_TIMEOUT" },
    });
    vi.useRealTimers();
  });

  it("reports child errors during shutdown without waiting for timeout", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      shutdownTimeoutMs: 25,
    });
    const started = controller.start();
    ready(child);
    await started;

    const stopping = controller.stop();
    child.emit("error", new Error("synthetic child failure"));
    await expect(stopping).resolves.toMatchObject({
      ok: false,
      error: { code: "INTERNAL_WORKER_ERROR" },
    });
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it("preserves startup failure after the forced exit", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      startupTimeoutMs: 25,
    });

    const starting = controller.start();
    await vi.advanceTimersByTimeAsync(25);
    await expect(starting).resolves.toMatchObject({
      ok: false,
      error: { code: "WORKER_STARTUP_FAILURE" },
    });
    child.emit("exit", null, "SIGKILL");
    expect(controller.getStatus()).toMatchObject({
      lifecycleState: "failed",
      error: { code: "WORKER_STARTUP_FAILURE" },
    });
    vi.useRealTimers();
  });

  it("force terminates after a shutdown timeout", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      shutdownTimeoutMs: 25,
    });
    const started = controller.start();
    ready(child);
    await started;

    const stopping = controller.stop();
    await vi.advanceTimersByTimeAsync(25);
    await expect(stopping).resolves.toMatchObject({
      ok: false,
      error: { code: "WORKER_SHUTDOWN_TIMEOUT" },
    });
    expect(child.killedWith).toContain("SIGKILL");
    child.emit("exit", null, "SIGKILL");
    expect(controller.getStatus()).toMatchObject({
      lifecycleState: "failed",
      error: { code: "WORKER_SHUTDOWN_TIMEOUT" },
    });
    vi.useRealTimers();
  });
});
