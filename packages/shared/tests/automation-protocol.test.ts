import { describe, expect, it } from "vitest";
import {
  AUTOMATION_COMMAND_TYPES,
  AUTOMATION_PROTOCOL_VERSION,
  isAutomationResponseForCommand,
  validateAutomationCommand,
} from "../src";

const baseCommand = {
  protocolVersion: AUTOMATION_PROTOCOL_VERSION,
  commandId: "command-1",
  issuedAt: "2026-07-21T12:00:00.000Z",
};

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
      "browser:close",
    ]);
  });

  it.each([
    ["worker:ping", null, {}],
    ["session:get-status", null, {}],
    ["browser:get-status", null, {}],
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
