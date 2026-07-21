import {
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationWorkerShutdownMessage,
  type AutomationWorkerOutboundMessage,
} from "@ascent/shared";
import { AutomationWorkerRuntime } from "./runtime";

const runtime = new AutomationWorkerRuntime();

function send(message: AutomationWorkerOutboundMessage) {
  if (!process.send) {
    return false;
  }

  process.send(message);
  return true;
}

process.on("message", (message: unknown) => {
  if (isAutomationWorkerShutdownMessage(message)) {
    send({
      messageType: "worker:shutdown-acknowledged",
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      revision: runtime.getRevision(),
    });
    process.disconnect();
    return;
  }

  try {
    send(runtime.handle(message));
  } catch {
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
  }
});

process.on("disconnect", () => {
  process.exitCode = 0;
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
