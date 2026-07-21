import { fork } from "node:child_process";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponse,
  isAutomationWorkerReadyMessage,
  type AutomationWorkerOutboundMessage,
} from "@ascent/shared";
import { afterEach, describe, expect, it } from "vitest";

const workerPath = fileURLToPath(
  new URL("../dist/automation-worker.cjs", import.meta.url),
);
let child: ReturnType<typeof fork> | undefined;

function waitForMessage(
  predicate: (message: unknown) => boolean,
  timeoutMs = 3_000,
) {
  return new Promise<AutomationWorkerOutboundMessage>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Timed out waiting for worker message.")),
      timeoutMs,
    );
    child?.on("message", (message) => {
      if (!predicate(message)) return;
      clearTimeout(timer);
      resolve(message as AutomationWorkerOutboundMessage);
    });
  });
}

function send(message: unknown) {
  return new Promise<void>((resolve, reject) => {
    child?.send(message, (error) => (error ? reject(error) : resolve()));
  });
}

afterEach(() => {
  if (child && child.exitCode === null) child.kill("SIGKILL");
  child = undefined;
});

describe("automation worker process boundary", () => {
  it("runs in a separate process, handles commands, and stops gracefully", async () => {
    await access(workerPath);
    child = fork(workerPath, [], {
      env: { PATH: process.env.PATH ?? "" },
      serialization: "json",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    expect(child.pid).toBeTypeOf("number");
    expect(child.pid).not.toBe(process.pid);

    await expect(
      waitForMessage(isAutomationWorkerReadyMessage),
    ).resolves.toMatchObject({ revision: 0, lifecycleState: "ready" });

    const responsePromise = waitForMessage(
      (message) =>
        isAutomationResponse(message) && message.commandId === "ping",
    );
    await send({
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "ping",
      commandType: "worker:ping",
      expectedRevision: null,
      issuedAt: "2026-07-21T12:00:00.000Z",
      payload: {},
    });
    await expect(responsePromise).resolves.toMatchObject({
      status: "success",
      revision: 0,
    });

    const exitPromise = new Promise<number | null>((resolve) =>
      child?.once("exit", resolve),
    );
    const shutdownPromise = waitForMessage(
      (message) =>
        typeof message === "object" &&
        message !== null &&
        "messageType" in message &&
        message.messageType === "worker:shutdown-acknowledged",
    );
    await send({
      messageType: "worker:shutdown",
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
    });
    await expect(shutdownPromise).resolves.toMatchObject({ revision: 0 });
    await expect(exitPromise).resolves.toBe(0);
  }, 10_000);
});
