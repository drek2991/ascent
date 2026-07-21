import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AutomationWorkerController } from "../src/main/automation-worker-controller";

const workerPath = fileURLToPath(
  new URL(
    "../../../packages/automation-worker/dist/automation-worker.cjs",
    import.meta.url,
  ),
);

describe("automation worker controller integration", () => {
  it("starts, exchanges session commands, and stops a real child", async () => {
    const controller = new AutomationWorkerController({ workerPath });

    await expect(controller.start()).resolves.toMatchObject({
      ok: true,
      value: { lifecycleState: "ready", revision: 0 },
    });
    await expect(
      controller.initializeSession("session-1"),
    ).resolves.toMatchObject({
      ok: true,
      value: { sessionId: "session-1" },
    });
    await expect(controller.getSessionStatus()).resolves.toMatchObject({
      ok: true,
      value: { active: true, sessionId: "session-1", revision: 1 },
    });
    await expect(controller.closeSession()).resolves.toMatchObject({
      ok: true,
      value: { closedSessionId: "session-1" },
    });
    await expect(controller.stop()).resolves.toMatchObject({
      ok: true,
      value: { lifecycleState: "stopped", revision: 2 },
    });
  }, 10_000);
});
