import { describe, expect, it } from "vitest";
import {
  AUTOMATION_COMMAND_TYPES,
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponseForCommand,
  validateAutomationCommand,
  type AutomationErrorCode,
} from "../src";
import { createApplicationPageModelV2 } from "./application-page-model.test";
import { createFillPlanV2 } from "./fill-plan.test";

const envelope = (
  commandType: string,
  payload: unknown,
  expectedRevision: number | null = null,
) => ({
  protocolVersion: 1,
  commandId: "command-1",
  commandType,
  expectedRevision,
  issuedAt: "2026-07-29T12:00:00.000Z",
  payload,
});

describe("automation protocol V1 envelope with V2 application payloads", () => {
  it("preserves protocol version and command identifiers", () => {
    expect(AUTOMATION_PROTOCOL_VERSION).toBe(1);
    expect(AUTOMATION_COMMAND_TYPES).toContain("page:get-application-model");
    expect(AUTOMATION_COMMAND_TYPES).toContain("page:create-fill-plan");
  });
  it("validates V2 fill-plan requests and rejects V1", () => {
    const valid = envelope("page:create-fill-plan", {
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: "page-1",
      applicationViewId: "view-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    });
    expect(validateAutomationCommand(valid).ok).toBe(true);
    const old = validateAutomationCommand(
      envelope("page:create-fill-plan", {
        fillPlanVersion: 1,
        pageInstanceId: "page-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [],
      }),
    );
    expect(old).toMatchObject({
      ok: false,
      error: { code: "UNSUPPORTED_FILL_PLAN_VERSION" },
    });
  });
  it("accepts V2-only successful responses", () => {
    const model = createApplicationPageModelV2();
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-1",
          status: "success",
          revision: model.revision,
          result: model,
        },
        "page:get-application-model",
      ),
    ).toBe(true);
    const plan = createFillPlanV2();
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-1",
          status: "success",
          revision: plan.workerRevision,
          result: plan,
        },
        "page:create-fill-plan",
      ),
    ).toBe(true);
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-1",
          status: "success",
          revision: 0,
          result: { applicationPageModelVersion: 1 },
        },
        "page:get-application-model",
      ),
    ).toBe(false);
  });
  it("accepts the typed browser view status and stale-view error", () => {
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-1",
          status: "success",
          revision: 3,
          result: {
            lifecycleState: "ready",
            contextActive: true,
            pageAvailable: true,
            revision: 3,
            capturedApplicationViewStatus: "stale",
            capturedApplicationViewId: "view-1",
          },
        },
        "browser:get-status",
      ),
    ).toBe(true);
    const code: AutomationErrorCode = "STALE_APPLICATION_VIEW";
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-1",
          status: "error",
          revision: 3,
          error: { code, message: "Capture a new model." },
        },
        "page:create-fill-plan",
      ),
    ).toBe(true);
  });
});
