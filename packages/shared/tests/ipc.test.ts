import { describe, expect, expectTypeOf, it } from "vitest";
import {
  IPC_CHANNELS,
  type AllowedIpcChannel,
  type ApplicationMetadataResponse,
  type HealthCheckResponse,
} from "../src";

describe("shared IPC contracts", () => {
  it("defines only the approved application-shell channels", () => {
    expect(IPC_CHANNELS).toEqual({
      getApplicationMetadata: "app:get-metadata",
      healthCheck: "app:health-check",
    });
    expect(Object.isFrozen(IPC_CHANNELS)).toBe(false);
    expectTypeOf<AllowedIpcChannel>().toEqualTypeOf<
      "app:get-metadata" | "app:health-check"
    >();
  });

  it("describes the application metadata response", () => {
    const response = {
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    } satisfies ApplicationMetadataResponse;

    expect(response).toEqual({
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    });
  });

  it("describes the narrow health-check response", () => {
    const response = {
      ok: true,
      service: "electron-main",
    } satisfies HealthCheckResponse;

    expect(response).toEqual({
      ok: true,
      service: "electron-main",
    });
  });
});
