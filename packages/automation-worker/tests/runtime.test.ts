import type {
  BrowserStatusResult,
  PageInspectionSnapshot,
} from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import { AUTOMATION_PROTOCOL_VERSION } from "@ascent/shared";
import type { BrowserAdapter } from "../src/browser";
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

class FakeBrowser implements BrowserAdapter {
  lifecycleState: BrowserStatusResult["lifecycleState"] = "closed";
  contextActive = false;
  pageAvailable = false;
  launch = vi.fn(async () => {
    this.lifecycleState = "ready";
    this.contextActive = true;
    this.pageAvailable = true;
  });
  close = vi.fn(async () => {
    this.lifecycleState = "closed";
    this.contextActive = false;
    this.pageAvailable = false;
  });
  inspect = vi.fn(
    async (url: string, revision: number): Promise<PageInspectionSnapshot> => ({
      requestedUrl: url,
      finalUrl: url,
      title: "Example",
      inspectedAt: "2026-07-21T12:01:00.000Z",
      navigationOutcome: "loaded",
      httpStatus: 200,
      secure: true,
      formCount: 0,
      visibleFieldCount: 0,
      visibleButtonCount: 0,
      visibleLinkCount: 1,
      headings: ["Example Domain"],
      fields: [],
      probableAts: "unknown",
      atsEvidence: [],
      revision,
    }),
  );

  getStatus(revision: number): BrowserStatusResult {
    return {
      lifecycleState: this.lifecycleState,
      contextActive: this.contextActive,
      pageAvailable: this.pageAvailable,
      revision,
    };
  }
}

async function initialize(runtime: AutomationWorkerRuntime) {
  return runtime.handle(
    command("initialize-1", "session:initialize", 0, {
      sessionId: "session-1",
    }),
  );
}

describe("automation worker runtime", () => {
  it("returns availability without incrementing revision", async () => {
    const runtime = new AutomationWorkerRuntime({ browser: new FakeBrowser() });
    const response = await runtime.handle(
      command("ping-1", "worker:ping", null),
    );

    expect(response).toMatchObject({ status: "success", revision: 0 });
    expect(runtime.getRevision()).toBe(0);
  });

  it("requires an active session for browser commands", async () => {
    const runtime = new AutomationWorkerRuntime({ browser: new FakeBrowser() });

    await expect(
      runtime.handle(
        command("launch-1", "browser:launch", 0, {
          profilePath: "/trusted/profile",
          chromeExecutablePath: "/chrome",
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });
    await expect(
      runtime.handle(
        command("inspect-1", "page:inspect-url", 0, {
          url: "https://example.com",
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });
  });

  it("launches once with trusted configuration and keeps status read-only", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    const launch = command("launch-1", "browser:launch", 1, {
      profilePath: "/trusted/profile",
      chromeExecutablePath: "/trusted/chrome",
    });

    const first = await runtime.handle(launch);
    const duplicate = await runtime.handle(launch);
    const status = await runtime.handle(
      command("browser-status-1", "browser:get-status", null),
    );

    expect(first).toMatchObject({ status: "success", revision: 2 });
    expect(duplicate).toEqual(first);
    expect(status).toMatchObject({ status: "success", revision: 2 });
    expect(browser.launch).toHaveBeenCalledOnce();
    expect(browser.launch).toHaveBeenCalledWith({
      profilePath: "/trusted/profile",
      chromeExecutablePath: "/trusted/chrome",
    });
    expect(runtime.getRevision()).toBe(2);
  });

  it("inspects once, rejects stale revisions, and detects conflicting IDs", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-1", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );
    const inspect = command("inspect-1", "page:inspect-url", 2, {
      url: "https://example.com",
    });

    const first = await runtime.handle(inspect);
    const duplicate = await runtime.handle(inspect);

    expect(first).toMatchObject({ status: "success", revision: 3 });
    expect(duplicate).toEqual(first);
    expect(browser.inspect).toHaveBeenCalledOnce();
    await expect(
      runtime.handle(command("close-stale", "browser:close", 2)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "REVISION_CONFLICT" },
    });
    await expect(
      runtime.handle(command("inspect-1", "browser:close", 3)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "COMMAND_ID_CONFLICT" },
    });
  });

  it("closes safely, increments once for state change, and is idempotent", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-1", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );

    const close = command("browser-close-1", "browser:close", 2);
    const first = await runtime.handle(close);
    const duplicate = await runtime.handle(close);
    const alreadyClosed = await runtime.handle(
      command("browser-close-2", "browser:close", 3),
    );

    expect(first).toMatchObject({
      status: "success",
      revision: 3,
      result: { alreadyClosed: false },
    });
    expect(duplicate).toEqual(first);
    expect(alreadyClosed).toMatchObject({
      status: "success",
      revision: 3,
      result: { alreadyClosed: true },
    });
    expect(browser.close).toHaveBeenCalledTimes(2);
  });

  it("cleans up the browser on session close and worker shutdown", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-1", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );

    await expect(
      runtime.handle(command("session-close-1", "session:close", 2)),
    ).resolves.toMatchObject({ status: "success", revision: 3 });
    expect(browser.close).toHaveBeenCalledOnce();

    browser.lifecycleState = "ready";
    browser.contextActive = true;
    browser.pageAvailable = true;
    await runtime.shutdown();
    await runtime.shutdown();
    expect(browser.close).toHaveBeenCalledTimes(2);
  });

  it("returns controlled launch and unexpected-close errors", async () => {
    const browser = new FakeBrowser();
    browser.launch.mockRejectedValueOnce({
      code: "CHROME_NOT_INSTALLED",
      message: "Google Chrome is not installed in the expected location.",
    });
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);

    await expect(
      runtime.handle(
        command("launch-1", "browser:launch", 1, {
          profilePath: "/trusted/profile",
          chromeExecutablePath: "/missing/chrome",
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      revision: 1,
      error: { code: "CHROME_NOT_INSTALLED" },
    });

    browser.lifecycleState = "failed";
    await expect(
      runtime.handle(
        command("inspect-1", "page:inspect-url", 1, {
          url: "https://example.com",
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "BROWSER_UNEXPECTEDLY_CLOSED" },
    });
  });

  it("returns structured version, command, payload, and domain errors", async () => {
    const runtime = new AutomationWorkerRuntime({ browser: new FakeBrowser() });

    await expect(
      runtime.handle({
        ...command("v", "worker:ping", null),
        protocolVersion: 2,
      }),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "UNSUPPORTED_PROTOCOL_VERSION" },
    });
    await expect(
      runtime.handle(command("u", "page:evaluate", null)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "UNKNOWN_COMMAND_TYPE" },
    });
    await expect(
      runtime.handle(
        command("i", "session:initialize", 0, {
          sessionId: "",
          url: "https://example.com",
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "INVALID_COMMAND_PAYLOAD" },
    });
    await expect(
      runtime.handle(command("c", "session:close", 0)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });
  });
});
