import {
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationWorkerShutdownMessage,
  type AutomationWorkerOutboundMessage,
} from "@ascent/shared";
import { AutomationWorkerRuntime } from "./runtime";

const runtime = new AutomationWorkerRuntime();
let commandQueue = Promise.resolve();
let shutdownPromise: Promise<void> | undefined;

function send(message: AutomationWorkerOutboundMessage) {
  if (!process.send) return false;
  process.send(message);
  return true;
}

function shutdown() {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = runtime
    .shutdown()
    .catch(() => undefined)
    .then(() => {
      send({
        messageType: "worker:shutdown-acknowledged",
        protocolVersion: AUTOMATION_PROTOCOL_VERSION,
        revision: runtime.getRevision(),
      });
      process.disconnect();
    });
  return shutdownPromise;
}

process.on("message", (message: unknown) => {
  if (isAutomationWorkerShutdownMessage(message)) {
    void shutdown();
    return;
  }
  if (shutdownPromise) return;

  commandQueue = commandQueue
    .then(async () => {
      if (shutdownPromise) return;
      send(await runtime.handle(message));
    })
    .catch(() => {
      send({
        protocolVersion: AUTOMATION_PROTOCOL_VERSION,
        commandId: "unknown",
        status: "error",
        revision: runtime.getRevision(),
        error: {
          code: "INTERNAL_WORKER_ERROR",
          message: "The worker could not complete the command.",
        },
      });
    });
});

process.on("disconnect", () => {
  void runtime.shutdown().finally(() => {
    process.exitCode = 0;
  });
});

if (!process.send) {
  process.exitCode = 1;
} else {
  send({
    messageType: "worker:ready",
    protocolVersion: AUTOMATION_PROTOCOL_VERSION,
    revision: runtime.getRevision(),
    lifecycleState: "ready",
  });
}
