import type { AscentApi } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import {
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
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
    getAutomationSessionStatus: vi.fn(),
    closeAutomationSession: vi.fn(),
    launchBrowser: vi.fn(),
    getBrowserStatus: vi.fn(),
    inspectApplicationUrl: vi.fn(),
    closeBrowser: vi.fn(),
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
      browser: {
        lifecycleState: "closed",
        contextActive: false,
        pageAvailable: false,
        revision: 0,
      },
    });
    expect(api.getAutomationSessionStatus).not.toHaveBeenCalled();
    expect(api.getBrowserStatus).not.toHaveBeenCalled();
    expect(Object.keys(api).sort()).toEqual([
      "closeAutomationSession",
      "closeBrowser",
      "getApplicationMetadata",
      "getAutomationSessionStatus",
      "getAutomationWorkerStatus",
      "getBrowserStatus",
      "healthCheck",
      "initializeAutomationSession",
      "inspectApplicationUrl",
      "launchBrowser",
      "startAutomationWorker",
      "stopAutomationWorker",
    ]);
    expect(Object.keys(api)).not.toContain("sendWorkerCommand");
  });

  it("loads browser and session status only while the worker is ready", async () => {
    const api = createApi();
    vi.mocked(api.getAutomationWorkerStatus).mockResolvedValue({
      lifecycleState: "ready",
      revision: 2,
    });
    vi.mocked(api.getAutomationSessionStatus).mockResolvedValue({
      ok: true,
      value: {
        active: true,
        sessionId: "session-1",
        lifecycleState: "ready",
        revision: 2,
      },
    });
    vi.mocked(api.getBrowserStatus).mockResolvedValue({
      ok: true,
      value: {
        lifecycleState: "ready",
        contextActive: true,
        pageAvailable: true,
        revision: 2,
      },
    });

    await expect(loadShellState(api)).resolves.toMatchObject({
      session: { active: true },
      browser: { lifecycleState: "ready", contextActive: true },
    });
  });

  it("enables only valid worker, session, browser, and inspection controls", () => {
    const inactive = {
      active: false,
      lifecycleState: "ready" as const,
      revision: 0,
    };
    const active = { ...inactive, active: true, sessionId: "session-1" };
    const closed = {
      lifecycleState: "closed" as const,
      contextActive: false,
      pageAvailable: false,
      revision: 1,
    };
    const ready = {
      lifecycleState: "ready" as const,
      contextActive: true,
      pageAvailable: true,
      revision: 2,
    };

    expect(canStartWorker("stopped")).toBe(true);
    expect(canStartWorker("ready")).toBe(false);
    expect(canStopWorker("ready")).toBe(true);
    expect(canStopWorker("starting")).toBe(false);
    expect(canInitializeSession("ready", inactive)).toBe(true);
    expect(canInitializeSession("ready", active)).toBe(false);
    expect(canCloseSession("ready", active)).toBe(true);
    expect(canCloseSession("stopped", active)).toBe(false);
    expect(canLaunchBrowser("ready", active, closed)).toBe(true);
    expect(canLaunchBrowser("ready", inactive, closed)).toBe(false);
    expect(canCloseBrowser("ready", active, ready)).toBe(true);
    expect(canInspectUrl("ready", active, ready, "https://example.com")).toBe(
      true,
    );
    expect(canInspectUrl("ready", active, ready, "http://example.com")).toBe(
      false,
    );
    expect(canInspectUrl("ready", active, closed, "https://example.com")).toBe(
      false,
    );
  });
});
