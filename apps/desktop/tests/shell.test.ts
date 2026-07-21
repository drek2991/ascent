import type { AscentApi } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import { loadShellState } from "../src/renderer/shell";

describe("renderer shell state", () => {
  it("consumes only the narrow preload API", async () => {
    const api: AscentApi = {
      getApplicationMetadata: vi.fn().mockResolvedValue({
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP",
      }),
      healthCheck: vi.fn().mockResolvedValue({
        ok: true,
        service: "electron-main",
      }),
    };

    await expect(loadShellState(api)).resolves.toEqual({
      metadata: {
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP",
      },
      mainProcessConnected: true,
    });
    expect(Object.keys(api).sort()).toEqual([
      "getApplicationMetadata",
      "healthCheck",
    ]);
  });
});
