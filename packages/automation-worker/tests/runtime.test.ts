import type {
  ApplicationPageModelV1,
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
  createFillPlan = vi.fn(
    async (
      planId: string,
      createdAt: string,
      pageInstanceId: string,
      snapshotId: string,
      proposedAnswers: import("@ascent/shared").ProposedAnswerV1[],
      revision: number,
      sessionId: string,
    ): Promise<import("@ascent/shared").FillPlanV1> => ({
      fillPlanVersion: 1,
      planId,
      createdAt,
      sessionId,
      pageInstanceId,
      snapshotId,
      workerRevision: revision,
      status: proposedAnswers.length === 0 ? "ready" : "needs-review",
      entries: [],
      missingRequired: [],
      counts: {
        ready: 0,
        "needs-review": 0,
        "manual-only": 0,
        prohibited: 0,
        invalid: 0,
      },
      warnings: [],
      truncation: {
        truncated: false,
        omittedPlanEntries: 0,
        omittedMissingRequired: 0,
        omittedWarnings: 0,
      },
    }),
  );
  getApplicationModel = vi.fn(
    async (
      snapshotId: string,
      revision: number,
      sessionId: string,
    ): Promise<ApplicationPageModelV1> => {
      void sessionId;
      return {
        applicationPageModelVersion: 1,
        snapshotId,
        pageInstanceId: "page-instance-1",
        requestedUrl: "https://example.com/apply",
        finalUrl: "https://example.com/apply",
        url: "https://example.com/apply",
        title: "Application",
        capturedAt: "2026-07-21T12:02:00.000Z",
        revision,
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
            frameId: "00000000-0000-4000-8000-000000000001",
            parentFrameId: null,
            title: "Application",
            url: "https://example.com/apply",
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
    },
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
  it("sanitizes arbitrary shaped adapter errors", async () => {
    const browser = new FakeBrowser();
    browser.launch.mockRejectedValueOnce({
      code: "EACCES",
      message: "secret filesystem path /private/candidate-token",
    });
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);

    const response = await runtime.handle(
      command("launch-shaped-error", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );

    expect(response).toMatchObject({
      status: "error",
      revision: 1,
      error: {
        code: "INTERNAL_WORKER_ERROR",
        message: "The worker could not complete the command.",
      },
    });
    expect(JSON.stringify(response)).not.toContain("candidate-token");
    expect(JSON.stringify(response)).not.toContain("EACCES");
  });

  it("sanitizes forged protocol-code adapter errors", async () => {
    const browser = new FakeBrowser();
    browser.launch.mockRejectedValueOnce({
      code: "CHROME_NOT_INSTALLED",
      message: "candidate@example.test secret token",
    });
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);

    const response = await runtime.handle(
      command("launch-forged-error", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );

    expect(response).toMatchObject({
      status: "error",
      error: { code: "INTERNAL_WORKER_ERROR" },
    });
    expect(JSON.stringify(response)).not.toContain("candidate@example.test");
  });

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

  it("serializes overlapping mutations at the revision check", async () => {
    const browser = new FakeBrowser();
    let release!: () => void;
    browser.launch.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = () => {
            browser.lifecycleState = "ready";
            browser.contextActive = true;
            browser.pageAvailable = true;
            resolve();
          };
        }),
    );
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);

    const launch = runtime.handle(
      command("launch-concurrent", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );
    const close = runtime.handle(
      command("close-concurrent", "browser:close", 1),
    );
    await Promise.resolve();
    release();

    await expect(launch).resolves.toMatchObject({
      status: "success",
      revision: 2,
    });
    await expect(close).resolves.toMatchObject({
      status: "error",
      revision: 2,
      error: { code: "REVISION_CONFLICT" },
    });
    expect(browser.close).not.toHaveBeenCalled();
  });

  it("captures a fresh read-only model per command and preserves duplicate semantics", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-1", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );
    const getModel = command("model-1", "page:get-application-model", null);

    const first = await runtime.handle(getModel);
    const duplicate = await runtime.handle(getModel);
    const second = await runtime.handle(
      command("model-2", "page:get-application-model", null),
    );

    expect(first).toEqual(duplicate);
    expect(first).toMatchObject({
      status: "success",
      revision: 2,
      result: { pageInstanceId: "page-instance-1", revision: 2 },
    });
    expect(second).toMatchObject({ status: "success", revision: 2 });
    expect(browser.getApplicationModel).toHaveBeenCalledTimes(2);
    expect(browser.getApplicationModel.mock.calls[0]?.[2]).toBe("session-1");
    expect(browser.getApplicationModel.mock.calls[0]?.[0]).not.toBe(
      browser.getApplicationModel.mock.calls[1]?.[0],
    );
    expect(runtime.getRevision()).toBe(2);

    await expect(
      runtime.handle(command("model-1", "worker:ping", null)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "COMMAND_ID_CONFLICT" },
    });
  });

  it("creates idempotent read-only plans without changing revision", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-plan", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );
    const protectedValue = "candidate-secret-never-cache-raw";
    const create = command("plan-1", "page:create-fill-plan", null, {
      fillPlanVersion: 1,
      pageInstanceId: "page-instance-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [
        {
          questionId: "question-password",
          controlId: "control-password",
          answer: { type: "text", value: protectedValue },
        },
      ],
    });

    const first = await runtime.handle(create);
    const replay = await runtime.handle(create);
    const second = await runtime.handle(
      command("plan-2", "page:create-fill-plan", null, {
        fillPlanVersion: 1,
        pageInstanceId: "page-instance-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [],
      }),
    );

    expect(first).toEqual(replay);
    expect(first).toMatchObject({ status: "success", revision: 2 });
    expect(second).toMatchObject({ status: "success", revision: 2 });
    if (first.status === "success" && second.status === "success") {
      expect(
        (first.result as import("@ascent/shared").FillPlanV1).planId,
      ).not.toBe((second.result as import("@ascent/shared").FillPlanV1).planId);
    }
    expect(browser.createFillPlan).toHaveBeenCalledTimes(2);
    const cache = (
      runtime as unknown as {
        commandCache: Map<string, { fingerprint: string; response: unknown }>;
      }
    ).commandCache;
    const cached = cache.get("plan-1")!;
    expect(cached.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify({ fingerprint: cached.fingerprint })).not.toContain(
      protectedValue,
    );
    expect(runtime.getRevision()).toBe(2);
    await expect(
      runtime.handle(
        command("plan-1", "page:create-fill-plan", null, {
          fillPlanVersion: 1,
          pageInstanceId: "different",
          snapshotId: "snapshot-1",
          proposedAnswers: [],
        }),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "COMMAND_ID_CONFLICT" },
    });
  });

  it("keeps revision unchanged after failed planning", async () => {
    const browser = new FakeBrowser();
    browser.createFillPlan.mockRejectedValueOnce(new Error("planner failed"));
    const runtime = new AutomationWorkerRuntime({ browser });
    await initialize(runtime);
    await runtime.handle(
      command("launch-plan-fail", "browser:launch", 1, {
        profilePath: "/trusted/profile",
        chromeExecutablePath: "/trusted/chrome",
      }),
    );
    await expect(
      runtime.handle(
        command("plan-fail", "page:create-fill-plan", null, {
          fillPlanVersion: 1,
          pageInstanceId: "page-instance-1",
          snapshotId: "snapshot-1",
          proposedAnswers: [],
        }),
      ),
    ).resolves.toMatchObject({ status: "error", revision: 2 });
    expect(runtime.getRevision()).toBe(2);
  });

  it("requires an active ready application page for model capture", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });

    await expect(
      runtime.handle(
        command("model-no-session", "page:get-application-model", null),
      ),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });
    await initialize(runtime);
    await expect(
      runtime.handle(
        command("model-no-page", "page:get-application-model", null),
      ),
    ).resolves.toMatchObject({
      status: "error",
      revision: 1,
      error: { code: "NO_LOADED_PAGE" },
    });
    expect(browser.getApplicationModel).not.toHaveBeenCalled();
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
    browser.launch.mockRejectedValueOnce(new Error("missing Chrome"));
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
      error: { code: "INTERNAL_WORKER_ERROR" },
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
