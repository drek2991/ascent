import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  AUTOMATION_PROTOCOL_VERSION,
  type ApplicationPageModelV2,
} from "@ascent/shared";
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

function createApplicationPageModel(): ApplicationPageModelV2 {
  const text = (value: string) => ({
    text: value,
    truncated: false,
    originalLength: value.length,
  });
  return {
    applicationPageModelVersion: 2,
    scope: "current-view",
    snapshotId: "snapshot-1",
    pageInstanceId: "page-instance-1",
    applicationViewId: "view-1",
    identityReliability: "reliable",
    requestedUrl: "https://jobs.example.test/apply",
    finalUrl: "https://jobs.example.test/apply",
    title: text("Application"),
    capturedAt: "2026-07-27T12:00:00.000Z",
    revision: 0,
    stabilizationStatus: "stable",
    probableAts: "unknown",
    atsEvidence: [],
    pagePurpose: "unknown",
    pagePurposeEvidence: [],
    summary: {
      forms: 0,
      sections: 0,
      repeatableCollections: 0,
      repeatableRecords: 0,
      questions: 0,
      controls: 0,
      actions: 0,
      requiredQuestions: 0,
      optionalQuestions: 0,
      unspecifiedQuestions: 0,
    },
    frames: [
      {
        frameId: "frame-main",
        parentFrameId: null,
        title: text("Application"),
        url: "https://jobs.example.test/apply",
        mainFrame: true,
        sameOrigin: true,
        accessible: true,
        inspected: true,
        warning: null,
        truncated: false,
      },
    ],
    forms: [],
    sections: [],
    repeatableCollections: [],
    repeatableRecords: [],
    questions: [],
    messages: [],
    actions: [],
    truncation: {
      truncated: false,
      reasons: [],
      omitted: {
        frames: 0,
        forms: 0,
        sections: 0,
        repeatableCollections: 0,
        repeatableRecords: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
        evidence: 0,
      },
      identityAffected: false,
    },
  };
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

  it("accepts only a strictly valid application model response", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const identifiers = ["model-valid", "model-invalid"];
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      createId: () => identifiers.shift()!,
    });
    const started = controller.start();
    ready(child);
    await started;

    const validPending = controller.getApplicationPageModel();
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "model-valid",
      status: "success",
      revision: 0,
      result: createApplicationPageModel(),
    });
    await expect(validPending).resolves.toEqual({
      ok: true,
      value: createApplicationPageModel(),
    });

    const invalidPending = controller.getApplicationPageModel();
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "model-invalid",
      status: "success",
      revision: 0,
      result: { ...createApplicationPageModel(), summary: undefined },
    });
    expect(
      await Promise.race([
        invalidPending.then(() => "settled"),
        Promise.resolve("pending"),
      ]),
    ).toBe("pending");
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(invalidPending).resolves.toMatchObject({
      ok: false,
      error: { code: "COMMAND_TIMEOUT" },
    });
    vi.useRealTimers();
  });

  it("replaces worker-provided error text with a controlled message", async () => {
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      createId: () => "model-error",
    });
    const started = controller.start();
    ready(child);
    await started;

    const pending = controller.getApplicationPageModel();
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "model-error",
      status: "error",
      revision: 0,
      error: {
        code: "PAGE_MODEL_INVALID",
        message: "candidate@example.test secret worker text",
      },
    });

    const result = await pending;
    expect(result).toEqual({
      ok: false,
      error: {
        code: "PAGE_MODEL_INVALID",
        message: "The captured application page model was invalid.",
      },
    });
    expect(JSON.stringify(result)).not.toContain("candidate@example.test");
  });

  it("sends the strict read-only fill-plan command and sanitizes its errors", async () => {
    const child = new FakeChild();
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      createId: () => "fill-plan-error",
      now: () => "2026-07-28T12:00:00.000Z",
    });
    const started = controller.start();
    ready(child);
    await started;
    const request = {
      fillPlanVersion: 2 as const,
      scope: "current-view" as const,
      pageInstanceId: "page-instance-1",
      applicationViewId: "view-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    };

    const pending = controller.createFillPlan(request);
    expect(child.sent.at(-1)).toEqual({
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "fill-plan-error",
      commandType: "page:create-fill-plan",
      expectedRevision: null,
      issuedAt: "2026-07-28T12:00:00.000Z",
      payload: request,
    });
    child.emit("message", {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "fill-plan-error",
      status: "error",
      revision: 0,
      error: {
        code: "PROTECTED_FIELD",
        message: "123-45-6789 should never reach the renderer",
      },
    });

    const result = await pending;
    expect(result).toEqual({
      ok: false,
      error: {
        code: "PROTECTED_FIELD",
        message: "Ascent does not accept answers for protected fields.",
      },
    });
    expect(JSON.stringify(result)).not.toContain("123-45-6789");
  });

  it("sends a fresh bounded read-only application model command", async () => {
    vi.useFakeTimers();
    const child = new FakeChild();
    const identifiers = ["model-1", "model-2"];
    const controller = new AutomationWorkerController({
      workerPath: "/worker.cjs",
      forkWorker: () => child,
      createId: () => identifiers.shift()!,
      now: () => "2026-07-27T12:00:00.000Z",
      commandTimeoutMs: 25,
    });
    const started = controller.start();
    ready(child);
    await started;

    const first = controller.getApplicationPageModel();
    const second = controller.getApplicationPageModel();
    expect(child.sent).toEqual([
      {
        protocolVersion: AUTOMATION_PROTOCOL_VERSION,
        commandId: "model-1",
        commandType: "page:get-application-model",
        expectedRevision: null,
        issuedAt: "2026-07-27T12:00:00.000Z",
        payload: {},
      },
      {
        protocolVersion: AUTOMATION_PROTOCOL_VERSION,
        commandId: "model-2",
        commandType: "page:get-application-model",
        expectedRevision: null,
        issuedAt: "2026-07-27T12:00:00.000Z",
        payload: {},
      },
    ]);

    await vi.advanceTimersByTimeAsync(14_999);
    expect(
      await Promise.race([
        first.then(() => "settled"),
        Promise.resolve("pending"),
      ]),
    ).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    await expect(first).resolves.toMatchObject({
      ok: false,
      error: { code: "COMMAND_TIMEOUT" },
    });
    await expect(second).resolves.toMatchObject({
      ok: false,
      error: { code: "COMMAND_TIMEOUT" },
    });
    vi.useRealTimers();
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
