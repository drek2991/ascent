import { describe, expect, it } from "vitest";
import {
  AUTOMATION_COMMAND_TYPES,
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponseForCommand,
  validateAutomationCommand,
  type ApplicationPageModelV1,
  type AutomationErrorCode,
} from "../src";

const baseCommand = {
  protocolVersion: AUTOMATION_PROTOCOL_VERSION,
  commandId: "command-1",
  issuedAt: "2026-07-21T12:00:00.000Z",
};

function createApplicationPageModel(): ApplicationPageModelV1 {
  return {
    applicationPageModelVersion: 1,
    snapshotId: "snapshot-1",
    pageInstanceId: "page-instance-1",
    requestedUrl: "https://jobs.example.com/apply",
    finalUrl: "https://jobs.example.com/apply",
    url: "https://jobs.example.com/apply",
    title: "Application",
    capturedAt: "2026-07-27T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    probableAts: "unknown",
    atsEvidence: [],
    mainPageSummary: {
      visibleFormCount: 0,
      visibleQuestionCount: 0,
      visibleControlCount: 0,
      visibleActionCount: 0,
    },
    forms: [],
    actions: [],
    messages: [],
    frames: [
      {
        frameId: "frame-main",
        parentFrameId: null,
        title: "Application",
        url: "https://jobs.example.com/apply",
        mainFrame: true,
        sameOrigin: true,
        accessible: true,
        inspected: true,
        warning: null,
        ungroupedQuestions: [],
        truncated: false,
      },
    ],
    truncation: {
      truncated: false,
      reasons: [],
      omitted: {
        forms: 0,
        sections: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
        frames: 0,
      },
    },
  };
}

describe("automation protocol validation", () => {
  it("keeps version 1 and defines the explicit command allowlist", () => {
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
    [
      "page:create-fill-plan",
      null,
      {
        fillPlanVersion: 1,
        pageInstanceId: "page-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [],
      },
    ],
    ["session:initialize", 0, { sessionId: "session-1" }],
    [
      "browser:launch",
      1,
      { profilePath: "/trusted/profile", chromeExecutablePath: "/chrome" },
    ],
    ["page:inspect-url", 2, { url: "https://example.com" }],
    ["browser:close", 3, {}],
    ["session:close", 4, {}],
  ])("accepts valid %s commands", (commandType, expectedRevision, payload) => {
    expect(
      validateAutomationCommand({
        ...baseCommand,
        commandType,
        expectedRevision,
        payload,
      }).ok,
    ).toBe(true);
  });

  it.each([
    {
      input: { ...baseCommand, protocolVersion: 2, commandType: "worker:ping" },
      code: "UNSUPPORTED_PROTOCOL_VERSION",
    },
    {
      input: { ...baseCommand, commandType: "page:evaluate" },
      code: "UNKNOWN_COMMAND_TYPE",
    },
    {
      input: {
        ...baseCommand,
        commandType: "page:get-application-model",
        expectedRevision: 0,
        payload: {},
      },
      code: "INVALID_COMMAND_PAYLOAD",
    },
    {
      input: {
        ...baseCommand,
        commandType: "page:get-application-model",
        expectedRevision: null,
        payload: { refresh: true },
      },
      code: "INVALID_COMMAND_PAYLOAD",
    },
    {
      input: {
        ...baseCommand,
        commandType: "session:initialize",
        expectedRevision: 0,
        payload: { sessionId: "", url: "https://example.com" },
      },
      code: "INVALID_COMMAND_PAYLOAD",
    },
    {
      input: {
        ...baseCommand,
        commandType: "browser:launch",
        expectedRevision: 1,
        payload: {
          profilePath: "/profile",
          chromeExecutablePath: "/chrome",
          args: ["--remote-debugging-port=1"],
        },
      },
      code: "INVALID_COMMAND_PAYLOAD",
    },
    {
      input: {
        ...baseCommand,
        commandType: "page:inspect-url",
        expectedRevision: 2,
        payload: { url: "https://example.com", profilePath: "/personal" },
      },
      code: "INVALID_COMMAND_PAYLOAD",
    },
  ])("rejects invalid boundary input with $code", ({ input, code }) => {
    const result = validateAutomationCommand(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  it("requires null revision and strict fill-plan payload version", () => {
    const payload = {
      fillPlanVersion: 1,
      pageInstanceId: "page-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    };
    expect(
      validateAutomationCommand({
        ...baseCommand,
        commandType: "page:create-fill-plan",
        expectedRevision: 0,
        payload,
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_COMMAND_PAYLOAD" } });
    expect(
      validateAutomationCommand({
        ...baseCommand,
        commandType: "page:create-fill-plan",
        expectedRevision: null,
        payload: { ...payload, fillPlanVersion: 2 },
      }),
    ).toMatchObject({
      ok: false,
      error: { code: "UNSUPPORTED_FILL_PLAN_VERSION" },
    });
  });

  it("accepts the sanitized public-destination error", () => {
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: AUTOMATION_PROTOCOL_VERSION,
          commandId: "command-network",
          status: "error",
          revision: 2,
          error: {
            code: "NON_PUBLIC_NETWORK_DESTINATION",
            message:
              "This URL does not resolve to a public internet destination.",
          },
        },
        "page:inspect-url",
      ),
    ).toBe(true);
  });

  it("includes all application model error codes", () => {
    const codes = [
      "NO_LOADED_PAGE",
      "PAGE_INSPECTION_TIMEOUT",
      "PAGE_MODEL_INVALID",
      "PAGE_CHANGED_DURING_INSPECTION",
      "FRAME_INSPECTION_FAILED",
      "MODEL_LIMIT_EXCEEDED",
      "UNSUPPORTED_MODEL_VERSION",
    ] as const satisfies readonly AutomationErrorCode[];

    for (const code of codes) {
      expect(
        isAutomationResponseForCommand(
          {
            protocolVersion: AUTOMATION_PROTOCOL_VERSION,
            commandId: `command-${code}`,
            status: "error",
            revision: 3,
            error: { code, message: "The page model operation failed." },
          },
          "page:get-application-model",
        ),
      ).toBe(true);
    }
  });

  it("rejects empty and overlong worker error messages", () => {
    const response = {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "command-error-message",
      status: "error",
      revision: 3,
      error: { code: "PAGE_MODEL_INVALID", message: "" },
    };

    expect(
      isAutomationResponseForCommand(response, "page:get-application-model"),
    ).toBe(false);
    response.error.message = "x".repeat(301);
    expect(
      isAutomationResponseForCommand(response, "page:get-application-model"),
    ).toBe(false);
  });

  it("validates application model responses only for their command", () => {
    const response = {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "command-model",
      status: "success",
      revision: 3,
      result: createApplicationPageModel(),
    };

    expect(
      isAutomationResponseForCommand(response, "page:get-application-model"),
    ).toBe(true);
    expect(isAutomationResponseForCommand(response, "browser:get-status")).toBe(
      false,
    );

    const malformed = structuredClone(response);
    malformed.result.frames = [];
    expect(
      isAutomationResponseForCommand(malformed, "page:get-application-model"),
    ).toBe(false);

    const mismatchedRevision = structuredClone(response);
    mismatchedRevision.result.revision = response.revision + 1;
    expect(
      isAutomationResponseForCommand(
        mismatchedRevision,
        "page:get-application-model",
      ),
    ).toBe(false);
  });

  it("uses command-specific validators for structurally adjacent results", () => {
    const browserLaunch = {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "command-launch",
      status: "success",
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

    const initialize = {
      protocolVersion: AUTOMATION_PROTOCOL_VERSION,
      commandId: "command-session",
      status: "success",
      revision: 1,
      result: { sessionId: "session-1", lifecycleState: "ready" },
    };
    expect(
      isAutomationResponseForCommand(initialize, "session:initialize"),
    ).toBe(true);
    expect(isAutomationResponseForCommand(initialize, "session:close")).toBe(
      false,
    );
  });

  it("rejects malformed correlated browser and inspection responses", () => {
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: AUTOMATION_PROTOCOL_VERSION,
          commandId: "command-1",
          status: "success",
          revision: 2,
          result: { lifecycleState: "ready", contextActive: true },
        },
        "browser:launch",
      ),
    ).toBe(false);
    expect(
      isAutomationResponseForCommand(
        {
          protocolVersion: AUTOMATION_PROTOCOL_VERSION,
          commandId: "command-2",
          status: "success",
          revision: 3,
          result: {
            requestedUrl: "https://example.com/",
            finalUrl: "https://example.com/",
            title: "Example",
            inspectedAt: "2026-07-21T12:00:00.000Z",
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
});
