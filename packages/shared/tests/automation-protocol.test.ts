import { describe, expect, it } from "vitest";
import {
  AUTOMATION_COMMAND_TYPES,
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponseForCommand,
  validateAutomationCommand,
  type AutomationErrorCode,
} from "../src";
import { createApplicationPageModelV2 } from "./fixtures/application-v2";
import { createFillPlanV2 } from "./fixtures/application-v2";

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

const validFillRequest = {
  fillPlanVersion: 2,
  scope: "current-view",
  pageInstanceId: "page-1",
  applicationViewId: "view-1",
  snapshotId: "snapshot-1",
  proposedAnswers: [],
};

describe("automation protocol V1 envelope with V2 application payloads", () => {
  it("preserves protocol version and command identifiers", () => {
    expect(AUTOMATION_PROTOCOL_VERSION).toBe(1);
    expect(AUTOMATION_COMMAND_TYPES).toEqual([
      "worker:ping",
      "session:initialize",
      "session:get-status",
      "session:close",
      "browser:launch",
      "browser:get-status",
      "page:inspect-url",
      "page:get-application-model",
      "page:create-fill-plan",
      "browser:close",
    ]);
  });
  it.each([
    ["worker:ping", null, {}],
    ["session:get-status", null, {}],
    ["browser:get-status", null, {}],
    ["page:get-application-model", null, {}],
    ["page:create-fill-plan", null, validFillRequest],
    ["session:initialize", 0, { sessionId: "session-1" }],
    [
      "browser:launch",
      1,
      { profilePath: "/trusted/profile", chromeExecutablePath: "/chrome" },
    ],
    ["page:inspect-url", 2, { url: "https://example.test" }],
    ["browser:close", 3, {}],
    ["session:close", 4, {}],
  ])("accepts valid %s commands", (commandType, expectedRevision, payload) => {
    expect(
      validateAutomationCommand(
        envelope(commandType, payload, expectedRevision),
      ).ok,
    ).toBe(true);
  });
  it.each([
    [
      { ...envelope("worker:ping", {}), protocolVersion: 2 },
      "UNSUPPORTED_PROTOCOL_VERSION",
    ],
    [envelope("page:evaluate", {}), "UNKNOWN_COMMAND_TYPE"],
    [envelope("page:get-application-model", {}, 0), "INVALID_COMMAND_PAYLOAD"],
    [
      envelope("page:get-application-model", { refresh: true }),
      "INVALID_COMMAND_PAYLOAD",
    ],
    [
      envelope("session:initialize", { sessionId: "", extra: true }, 0),
      "INVALID_COMMAND_PAYLOAD",
    ],
    [
      envelope(
        "browser:launch",
        {
          profilePath: "/profile",
          chromeExecutablePath: "/chrome",
          args: ["--remote-debugging-port=1"],
        },
        1,
      ),
      "INVALID_COMMAND_PAYLOAD",
    ],
    [
      envelope(
        "page:inspect-url",
        { url: "https://example.test", profilePath: "/personal" },
        2,
      ),
      "INVALID_COMMAND_PAYLOAD",
    ],
  ] as const)("rejects invalid boundary input with %s", (input, code) => {
    const result = validateAutomationCommand(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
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
  it("accepts model errors and bounded worker messages", () => {
    for (const code of [
      "NO_LOADED_PAGE",
      "PAGE_INSPECTION_TIMEOUT",
      "PAGE_MODEL_INVALID",
      "PAGE_CHANGED_DURING_INSPECTION",
      "FRAME_INSPECTION_FAILED",
      "MODEL_LIMIT_EXCEEDED",
      "UNSUPPORTED_MODEL_VERSION",
      "STALE_APPLICATION_VIEW",
    ] as const satisfies readonly AutomationErrorCode[])
      expect(
        isAutomationResponseForCommand(
          {
            protocolVersion: 1,
            commandId: `command-${code}`,
            status: "error",
            revision: 3,
            error: { code, message: "The page operation failed." },
          },
          "page:get-application-model",
        ),
      ).toBe(true);
    for (const message of ["", "x".repeat(301)])
      expect(
        isAutomationResponseForCommand(
          {
            protocolVersion: 1,
            commandId: "command-error",
            status: "error",
            revision: 3,
            error: { code: "PAGE_MODEL_INVALID", message },
          },
          "page:get-application-model",
        ),
      ).toBe(false);
  });
  it("uses command-specific response validators and revision correlation", () => {
    const model = createApplicationPageModelV2();
    const response = {
      protocolVersion: 1,
      commandId: "command-model",
      status: "success" as const,
      revision: model.revision,
      result: model,
    };
    expect(
      isAutomationResponseForCommand(response, "page:get-application-model"),
    ).toBe(true);
    expect(isAutomationResponseForCommand(response, "browser:get-status")).toBe(
      false,
    );
    expect(
      isAutomationResponseForCommand(
        { ...response, revision: model.revision + 1 },
        "page:get-application-model",
      ),
    ).toBe(false);

    const browserLaunch = {
      protocolVersion: 1,
      commandId: "command-launch",
      status: "success" as const,
      revision: 2,
      result: {
        lifecycleState: "ready",
        contextActive: true,
        pageAvailable: true,
      },
    };
    expect(
      isAutomationResponseForCommand(browserLaunch, "browser:launch"),
    ).toBe(true);
    expect(
      isAutomationResponseForCommand(browserLaunch, "browser:get-status"),
    ).toBe(false);
    expect(
      isAutomationResponseForCommand(
        {
          ...browserLaunch,
          result: { lifecycleState: "ready", contextActive: true },
        },
        "browser:launch",
      ),
    ).toBe(false);
  });
  it("rejects malformed correlated inspection responses", () => {
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: 1,
          commandId: "command-inspection",
          status: "success",
          revision: 3,
          result: {
            requestedUrl: "https://example.test/",
            finalUrl: "https://example.test/",
            title: "Example",
            inspectedAt: "2026-07-29T12:00:00.000Z",
            navigationOutcome: "loaded",
            secure: true,
            formCount: 1,
            visibleFieldCount: 1,
            visibleButtonCount: 0,
            visibleLinkCount: 0,
            headings: [],
            fields: [null],
            probableAts: "unknown",
            atsEvidence: [],
            revision: 3,
          },
        },
        "page:inspect-url",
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
