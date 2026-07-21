import type { AscentApi } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import {
  canCloseSession,
  canInitializeSession,
  canStartWorker,
  canStopWorker,
  loadShellState,
} from "../src/renderer/shell";

function createApi(): AscentApi {
  return {
    getApplicationMetadata: vi.fn().mockResolvedValue({
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    }),
    healthCheck: vi.fn().mockResolvedValue({
      ok: true,
      service: "electron-main",
    }),
    startAutomationWorker: vi.fn(),
    stopAutomationWorker: vi.fn(),
    getAutomationWorkerStatus: vi.fn().mockResolvedValue({
      lifecycleState: "stopped",
      revision: 0,
    }),
    initializeAutomationSession: vi.fn(),
    getAutomationSessionStatus: vi.fn().mockResolvedValue({
      ok: false,
      error: { code: "WORKER_UNAVAILABLE", message: "Not ready." },
    }),
    closeAutomationSession: vi.fn(),
  };
}

describe("renderer shell state", () => {
  it("consumes only the explicit preload API", async () => {
    const api = createApi();

    await expect(loadShellState(api)).resolves.toEqual({
      metadata: {
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP",
      },
      mainProcessConnected: true,
      worker: { lifecycleState: "stopped", revision: 0 },
      session: {
        active: false,
        lifecycleState: "ready",
        revision: 0,
      },
    });
    expect(Object.keys(api).sort()).toEqual([
      "closeAutomationSession",
      "getApplicationMetadata",
      "getAutomationSessionStatus",
      "getAutomationWorkerStatus",
      "healthCheck",
      "initializeAutomationSession",
      "startAutomationWorker",
      "stopAutomationWorker",
    ]);
  });

  it("enables only valid worker and session controls", () => {
    const inactive = {
      active: false,
      lifecycleState: "ready" as const,
      revision: 0,
    };
    const active = { ...inactive, active: true, sessionId: "session-1" };

    expect(canStartWorker("stopped")).toBe(true);
    expect(canStartWorker("ready")).toBe(false);
    expect(canStopWorker("ready")).toBe(true);
    expect(canStopWorker("starting")).toBe(false);
    expect(canInitializeSession("ready", inactive)).toBe(true);
    expect(canInitializeSession("ready", active)).toBe(false);
    expect(canCloseSession("ready", active)).toBe(true);
    expect(canCloseSession("stopped", active)).toBe(false);
  });
});
