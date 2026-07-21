import { describe, expect, it } from "vitest";
import { AUTOMATION_PROTOCOL_VERSION } from "@ascent/shared";
import { AutomationWorkerRuntime } from "../src";

function command(
  commandId: string,
  commandType: string,
  expectedRevision: number | null,
  payload: Record<string, unknown> = {},
) {
  return {
    protocolVersion: AUTOMATION_PROTOCOL_VERSION,
    commandId,
    commandType,
    expectedRevision,
    issuedAt: "2026-07-21T12:00:00.000Z",
    payload,
  };
}

describe("automation worker runtime", () => {
  it("returns availability without incrementing revision", () => {
    const runtime = new AutomationWorkerRuntime();
    const response = runtime.handle(command("ping-1", "worker:ping", null));

    expect(response).toMatchObject({ status: "success", revision: 0 });
    expect(runtime.getRevision()).toBe(0);
  });

  it("initializes once and returns the original response for a duplicate", () => {
    const runtime = new AutomationWorkerRuntime();
    const initialize = command("initialize-1", "session:initialize", 0, {
      sessionId: "session-1",
    });

    const first = runtime.handle(initialize);
    const duplicate = runtime.handle(initialize);

    expect(first).toMatchObject({ status: "success", revision: 1 });
    expect(duplicate).toEqual(first);
    expect(runtime.getRevision()).toBe(1);
  });

  it("rejects conflicting command IDs and stale revisions", () => {
    const runtime = new AutomationWorkerRuntime();
    runtime.handle(
      command("command-1", "session:initialize", 0, {
        sessionId: "session-1",
      }),
    );

    expect(
      runtime.handle(command("command-1", "session:close", 1)),
    ).toMatchObject({
      status: "error",
      error: { code: "COMMAND_ID_CONFLICT" },
    });
    expect(
      runtime.handle(command("command-2", "session:close", 0)),
    ).toMatchObject({
      status: "error",
      error: { code: "REVISION_CONFLICT" },
    });
    expect(runtime.getRevision()).toBe(1);
  });

  it("keeps reads stable and closes exactly once", () => {
    const runtime = new AutomationWorkerRuntime();
    runtime.handle(
      command("initialize-1", "session:initialize", 0, {
        sessionId: "session-1",
      }),
    );
    const status = runtime.handle(
      command("status-1", "session:get-status", null),
    );
    const close = runtime.handle(command("close-1", "session:close", 1));
    const duplicate = runtime.handle(command("close-1", "session:close", 1));

    expect(status).toMatchObject({ status: "success", revision: 1 });
    expect(close).toMatchObject({ status: "success", revision: 2 });
    expect(duplicate).toEqual(close);
    expect(runtime.getRevision()).toBe(2);
  });

  it("returns structured version, command, payload, and domain errors", () => {
    const runtime = new AutomationWorkerRuntime();

    expect(
      runtime.handle({
        ...command("v", "worker:ping", null),
        protocolVersion: 2,
      }),
    ).toMatchObject({
      status: "error",
      error: { code: "UNSUPPORTED_PROTOCOL_VERSION" },
    });
    expect(runtime.handle(command("u", "browser:launch", null))).toMatchObject({
      status: "error",
      error: { code: "UNKNOWN_COMMAND_TYPE" },
    });
    expect(
      runtime.handle(
        command("i", "session:initialize", 0, {
          sessionId: "",
          url: "https://example.com",
        }),
      ),
    ).toMatchObject({
      status: "error",
      error: { code: "INVALID_COMMAND_PAYLOAD" },
    });
    expect(runtime.handle(command("c", "session:close", 0))).toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });
  });
});
