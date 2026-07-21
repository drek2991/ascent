import { describe, expect, expectTypeOf, it } from "vitest";
import {
  IPC_CHANNELS,
  type AllowedIpcChannel,
  type ApplicationMetadataResponse,
  type HealthCheckResponse,
} from "../src";

describe("shared IPC contracts", () => {
  it("defines only the approved explicit application channels", () => {
    expect(IPC_CHANNELS).toEqual({
      getApplicationMetadata: "app:get-metadata",
      healthCheck: "app:health-check",
      startAutomationWorker: "automation:start-worker",
      stopAutomationWorker: "automation:stop-worker",
      getAutomationWorkerStatus: "automation:get-worker-status",
      initializeAutomationSession: "automation:initialize-session",
      getAutomationSessionStatus: "automation:get-session-status",
      closeAutomationSession: "automation:close-session",
      launchBrowser: "automation:launch-browser",
      getBrowserStatus: "automation:get-browser-status",
      inspectApplicationUrl: "automation:inspect-url",
      closeBrowser: "automation:close-browser",
    });
    expect(Object.values(IPC_CHANNELS)).not.toContain(
      "automation:send-worker-command",
    );
    expect(Object.values(IPC_CHANNELS)).not.toContain("automation:evaluate");
    expectTypeOf<AllowedIpcChannel>().toEqualTypeOf<
      | "app:get-metadata"
      | "app:health-check"
      | "automation:start-worker"
      | "automation:stop-worker"
      | "automation:get-worker-status"
      | "automation:initialize-session"
      | "automation:get-session-status"
      | "automation:close-session"
      | "automation:launch-browser"
      | "automation:get-browser-status"
      | "automation:inspect-url"
      | "automation:close-browser"
    >();
  });

  it("describes the application metadata response", () => {
    const response = {
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    } satisfies ApplicationMetadataResponse;

    expect(response.scope).toBe("Job Auto-Applier MVP");
  });

  it("describes the narrow health-check response", () => {
    const response = {
      ok: true,
      service: "electron-main",
    } satisfies HealthCheckResponse;

    expect(response).toEqual({ ok: true, service: "electron-main" });
  });
});
