import { describe, expect, expectTypeOf, it } from "vitest";
import {
  IPC_CHANNELS,
  type AllowedIpcChannel,
  type ApplicationPageModelV2,
  type AscentApi,
  type AutomationOperationResult,
  type FillPlanV2,
} from "../src";

describe("typed IPC surface", () => {
  it("keeps the existing narrow channels", () => {
    expect(Object.values(IPC_CHANNELS)).toEqual([
      "app:get-metadata",
      "app:health-check",
      "automation:start-worker",
      "automation:stop-worker",
      "automation:get-worker-status",
      "automation:initialize-session",
      "automation:get-session-status",
      "automation:close-session",
      "automation:launch-browser",
      "automation:get-browser-status",
      "automation:inspect-url",
      "automation:get-application-page-model",
      "automation:create-current-page-fill-plan",
      "automation:close-browser",
    ] satisfies AllowedIpcChannel[]);
  });
  it("describes application metadata and health-check responses", () => {
    expectTypeOf<
      Awaited<ReturnType<AscentApi["getApplicationMetadata"]>>
    >().toMatchTypeOf<{
      name: string;
      version: string;
      scope: "Job Auto-Applier MVP";
    }>();
    expectTypeOf<
      Awaited<ReturnType<AscentApi["healthCheck"]>>
    >().toEqualTypeOf<{ ok: true; service: "electron-main" }>();
  });
  it("types application capture and planning as V2", () => {
    expectTypeOf<
      AscentApi["getCurrentApplicationPageModel"]
    >().returns.toEqualTypeOf<
      Promise<AutomationOperationResult<ApplicationPageModelV2>>
    >();
    expectTypeOf<
      AscentApi["refreshCurrentApplicationPageModel"]
    >().returns.toEqualTypeOf<
      Promise<AutomationOperationResult<ApplicationPageModelV2>>
    >();
    expectTypeOf<
      AscentApi["createCurrentPageFillPlan"]
    >().returns.toEqualTypeOf<Promise<AutomationOperationResult<FillPlanV2>>>();
  });
  it("does not expose generic automation, mutation, or submission channels", () => {
    const serialized = JSON.stringify(IPC_CHANNELS);
    for (const prohibited of [
      "evaluate",
      "selector",
      "locator",
      "click",
      "navigate",
      "submit",
      "approve",
      "persist",
      "generic",
    ])
      expect(serialized).not.toContain(prohibited);
  });
});
