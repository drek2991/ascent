import { describe, expect, it } from "vitest";
import {
  AUTOMATION_COMMAND_TYPES,
  AUTOMATION_PROTOCOL_VERSION,
  validateAutomationCommand,
} from "../src";

const baseCommand = {
  protocolVersion: AUTOMATION_PROTOCOL_VERSION,
  commandId: "command-1",
  issuedAt: "2026-07-21T12:00:00.000Z",
};

describe("automation protocol validation", () => {
  it("defines the fixed initial version and command allowlist", () => {
    expect(AUTOMATION_PROTOCOL_VERSION).toBe(1);
    expect(AUTOMATION_COMMAND_TYPES).toEqual([
      "worker:ping",
      "session:initialize",
      "session:get-status",
      "session:close",
    ]);
  });

  it("accepts valid read and mutation commands", () => {
    expect(
      validateAutomationCommand({
        ...baseCommand,
        commandType: "worker:ping",
        expectedRevision: null,
        payload: {},
      }).ok,
    ).toBe(true);
    expect(
      validateAutomationCommand({
        ...baseCommand,
        commandType: "session:initialize",
        expectedRevision: 0,
        payload: { sessionId: "session-1" },
      }).ok,
    ).toBe(true);
  });

  it.each([
    {
      input: { ...baseCommand, protocolVersion: 2, commandType: "worker:ping" },
      code: "UNSUPPORTED_PROTOCOL_VERSION",
    },
    {
      input: { ...baseCommand, commandType: "browser:launch" },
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
  ])("rejects invalid boundary input with $code", ({ input, code }) => {
    const result = validateAutomationCommand(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });
});
