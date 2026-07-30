import type {
  ApplicationPageModelV2,
  BrowserStatusResult,
  FillPlanV2,
  PageInspectionSnapshot,
  ProposedQuestionAnswerV2,
} from "@ascent/shared";
import { AUTOMATION_PROTOCOL_VERSION } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import type { BrowserAdapter } from "../src/browser";
import { AutomationWorkerRuntime } from "../src";

const command = (
  commandId: string,
  commandType: string,
  expectedRevision: number | null,
  payload: Record<string, unknown> = {},
) => ({
  protocolVersion: AUTOMATION_PROTOCOL_VERSION,
  commandId,
  commandType,
  expectedRevision,
  issuedAt: "2026-07-29T12:00:00.000Z",
  payload,
});
const text = (value: string) => ({
  text: value,
  truncated: false,
  originalLength: value.length,
});
class FakeBrowser implements BrowserAdapter {
  lifecycleState: BrowserStatusResult["lifecycleState"] = "closed";
  contextActive = false;
  pageAvailable = false;
  capturedApplicationViewStatus: BrowserStatusResult["capturedApplicationViewStatus"] =
    "none";
  capturedApplicationViewId: string | null = null;
  launch = vi.fn(async () => {
    this.lifecycleState = "ready";
    this.contextActive = true;
    this.pageAvailable = true;
  });
  close = vi.fn(async () => {
    this.lifecycleState = "closed";
    this.contextActive = false;
    this.pageAvailable = false;
    this.capturedApplicationViewStatus = "none";
    this.capturedApplicationViewId = null;
  });
  inspect = vi.fn(
    async (url: string, revision: number): Promise<PageInspectionSnapshot> => ({
      requestedUrl: url,
      finalUrl: url,
      title: "Example",
      inspectedAt: "2026-07-29T12:01:00.000Z",
      navigationOutcome: "loaded",
      httpStatus: 200,
      secure: true,
      formCount: 0,
      visibleFieldCount: 0,
      visibleButtonCount: 0,
      visibleLinkCount: 1,
      headings: ["Example"],
      fields: [],
      probableAts: "unknown",
      atsEvidence: [],
      revision,
    }),
  );
  getApplicationModel = vi.fn(
    async (
      snapshotId: string,
      revision: number,
    ): Promise<ApplicationPageModelV2> => {
      this.capturedApplicationViewStatus = "current";
      this.capturedApplicationViewId = "view-1";
      return {
        applicationPageModelVersion: 2,
        scope: "current-view",
        pageInstanceId: "page-1",
        applicationViewId: "view-1",
        identityReliability: "reliable",
        snapshotId,
        requestedUrl: "https://example.test/apply",
        finalUrl: "https://example.test/apply",
        title: text("Application"),
        capturedAt: "2026-07-29T12:02:00.000Z",
        revision,
        stabilizationStatus: "stable",
        probableAts: "unknown",
        atsEvidence: [],
        pagePurpose: "unknown",
        pagePurposeEvidence: [],
        summary: {
          forms: 0,
          sections: 0,
          repeatableCollections: 0,
          repeatableRecords: 0,
          questions: 0,
          controls: 0,
          actions: 0,
          requiredQuestions: 0,
          optionalQuestions: 0,
          unspecifiedQuestions: 0,
        },
        frames: [
          {
            frameId: "frame-1",
            parentFrameId: null,
            title: text("Application"),
            url: "https://example.test/apply",
            mainFrame: true,
            sameOrigin: true,
            accessible: true,
            inspected: true,
            warning: null,
            truncated: false,
          },
        ],
        forms: [],
        sections: [],
        repeatableCollections: [],
        repeatableRecords: [],
        questions: [],
        actions: [],
        messages: [],
        truncation: {
          truncated: false,
          reasons: [],
          omitted: {
            frames: 0,
            forms: 0,
            sections: 0,
            repeatableCollections: 0,
            repeatableRecords: 0,
            questions: 0,
            controls: 0,
            options: 0,
            actions: 0,
            messages: 0,
            evidence: 0,
          },
          identityAffected: false,
        },
      };
    },
  );
  createFillPlan = vi.fn(
    async (
      planId: string,
      createdAt: string,
      pageInstanceId: string,
      applicationViewId: string,
      snapshotId: string,
      proposedAnswers: ProposedQuestionAnswerV2[],
      revision: number,
      sessionId: string,
    ): Promise<FillPlanV2> => ({
      fillPlanVersion: 2,
      scope: "current-view",
      planId,
      createdAt,
      sessionId,
      pageInstanceId,
      applicationViewId,
      snapshotId,
      workerRevision: revision,
      pagePurpose: "unknown",
      status: proposedAnswers.length ? "needs-review" : "ready",
      viewReviewReasons: [],
      entries: [],
      missingRequired: [],
      counts: {
        ready: 0,
        "needs-review": 0,
        "manual-only": 0,
        prohibited: 0,
        invalid: 0,
      },
      warnings: proposedAnswers.length ? ["Review"] : [],
      truncation: {
        truncated: false,
        omittedPlanEntries: 0,
        omittedMissingRequired: 0,
        omittedWarnings: 0,
      },
    }),
  );
  getStatus(revision: number): BrowserStatusResult {
    return {
      lifecycleState: this.lifecycleState,
      contextActive: this.contextActive,
      pageAvailable: this.pageAvailable,
      revision,
      capturedApplicationViewStatus: this.capturedApplicationViewStatus,
      capturedApplicationViewId: this.capturedApplicationViewId,
    };
  }
}
async function initialize(runtime: AutomationWorkerRuntime) {
  return runtime.handle(
    command("initialize", "session:initialize", 0, { sessionId: "session-1" }),
  );
}
async function readyRuntime() {
  const browser = new FakeBrowser();
  const runtime = new AutomationWorkerRuntime({ browser });
  await initialize(runtime);
  await runtime.handle(
    command("launch", "browser:launch", 1, {
      profilePath: "/trusted",
      chromeExecutablePath: "/chrome",
    }),
  );
  return { runtime, browser };
}

describe("automation runtime V2", () => {
  it("preserves revision semantics for lifecycle commands", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    const ping = await runtime.handle(command("ping", "worker:ping", null));
    expect(ping).toMatchObject({ status: "success", revision: 0 });
    expect(runtime.getRevision()).toBe(0);

    await initialize(runtime);
    expect(runtime.getRevision()).toBe(1);
    const launch = command("launch", "browser:launch", 1, {
      profilePath: "/trusted",
      chromeExecutablePath: "/chrome",
    });
    const firstLaunch = await runtime.handle(launch);
    expect(await runtime.handle(launch)).toEqual(firstLaunch);
    expect(browser.launch).toHaveBeenCalledOnce();
    expect(runtime.getRevision()).toBe(2);
    await runtime.handle(
      command("inspect", "page:inspect-url", 2, {
        url: "https://example.test/apply",
      }),
    );
    expect(runtime.getRevision()).toBe(3);
    await runtime.handle(command("model", "page:get-application-model", null));
    expect(runtime.getRevision()).toBe(3);
  });
  it("passes all three identities to read-only fill planning", async () => {
    const { runtime, browser } = await readyRuntime();
    await runtime.handle(
      command("inspect", "page:inspect-url", 2, {
        url: "https://example.test/apply",
      }),
    );
    const modelCommand = command("model", "page:get-application-model", null);
    const modelResponse = await runtime.handle(modelCommand);
    expect(await runtime.handle(modelCommand)).toEqual(modelResponse);
    const secondModelResponse = await runtime.handle(
      command("model-2", "page:get-application-model", null),
    );
    expect(modelResponse.status).toBe("success");
    expect(secondModelResponse.status).toBe("success");
    expect(browser.getApplicationModel).toHaveBeenCalledTimes(2);
    expect(browser.getApplicationModel.mock.calls[0]?.[0]).not.toBe(
      browser.getApplicationModel.mock.calls[1]?.[0],
    );
    const model =
      modelResponse.status === "success"
        ? (modelResponse.result as ApplicationPageModelV2)
        : undefined;
    const planCommand = command("plan", "page:create-fill-plan", null, {
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: model!.pageInstanceId,
      applicationViewId: model!.applicationViewId,
      snapshotId: model!.snapshotId,
      proposedAnswers: [],
    });
    const response = await runtime.handle(planCommand);
    expect(await runtime.handle(planCommand)).toEqual(response);
    expect(response.status).toBe("success");
    expect(browser.createFillPlan).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      "page-1",
      "view-1",
      model!.snapshotId,
      [],
      3,
      "session-1",
    );
    expect(browser.createFillPlan).toHaveBeenCalledOnce();
    expect(runtime.getRevision()).toBe(3);
  });
  it("keeps exact duplicate command IDs idempotent and rejects conflicting reuse", async () => {
    const { runtime } = await readyRuntime();
    const first = runtime.handle(command("status", "browser:get-status", null));
    const second = runtime.handle(
      command("status", "browser:get-status", null),
    );
    expect(await first).toEqual(await second);
    const conflict = await runtime.handle(
      command("status", "worker:ping", null),
    );
    expect(conflict).toMatchObject({
      status: "error",
      error: { code: "COMMAND_ID_CONFLICT" },
    });
    await expect(
      runtime.handle(command("stale", "browser:close", 1)),
    ).resolves.toMatchObject({
      status: "error",
      error: { code: "REVISION_CONFLICT" },
    });
  });
  it("serializes overlapping lifecycle mutations at revision checks", async () => {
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
      command("concurrent-launch", "browser:launch", 1, {
        profilePath: "/trusted",
        chromeExecutablePath: "/chrome",
      }),
    );
    const close = runtime.handle(
      command("concurrent-close", "browser:close", 1),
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
  it("rejects V1 fill requests before reaching the adapter", async () => {
    const { runtime, browser } = await readyRuntime();
    const result = await runtime.handle(
      command("old", "page:create-fill-plan", null, {
        fillPlanVersion: 1,
        pageInstanceId: "page-1",
        snapshotId: "snapshot",
        proposedAnswers: [],
      }),
    );
    expect(result).toMatchObject({
      status: "error",
      error: { code: "UNSUPPORTED_FILL_PLAN_VERSION" },
    });
    expect(browser.createFillPlan).not.toHaveBeenCalled();
  });
  it("requires an active session and ready browser", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    expect(
      await runtime.handle(
        command("model", "page:get-application-model", null),
      ),
    ).toMatchObject({ status: "error", error: { code: "NO_ACTIVE_SESSION" } });
    await initialize(runtime);
    expect(
      await runtime.handle(
        command("model-2", "page:get-application-model", null),
      ),
    ).toMatchObject({ status: "error", error: { code: "NO_LOADED_PAGE" } });
  });
  it("sanitizes arbitrary adapter errors", async () => {
    const { runtime, browser } = await readyRuntime();
    browser.inspect.mockRejectedValueOnce(
      new Error("person@example.test secret"),
    );
    const result = await runtime.handle(
      command("inspect", "page:inspect-url", 2, {
        url: "https://example.test",
      }),
    );
    expect(result).toMatchObject({
      status: "error",
      error: { code: "INTERNAL_WORKER_ERROR" },
    });
    expect(JSON.stringify(result)).not.toContain("person@example.test");

    browser.inspect.mockRejectedValueOnce({
      code: "CHROME_NOT_INSTALLED",
      message: "forged@example.test secret",
    });
    const forged = await runtime.handle(
      command("inspect-forged", "page:inspect-url", 2, {
        url: "https://example.test",
      }),
    );
    expect(forged).toMatchObject({
      status: "error",
      error: { code: "INTERNAL_WORKER_ERROR" },
    });
    expect(JSON.stringify(forged)).not.toContain("forged@example.test");
  });
  it("closes browser on session close and shutdown", async () => {
    const { runtime, browser } = await readyRuntime();
    const close = command("close-browser", "browser:close", 2);
    const first = await runtime.handle(close);
    expect(await runtime.handle(close)).toEqual(first);
    expect(first).toMatchObject({
      status: "success",
      revision: 3,
      result: { alreadyClosed: false },
    });
    const alreadyClosed = await runtime.handle(
      command("close-browser-2", "browser:close", 3),
    );
    expect(alreadyClosed).toMatchObject({
      status: "success",
      revision: 3,
      result: { alreadyClosed: true },
    });

    browser.lifecycleState = "ready";
    browser.contextActive = true;
    browser.pageAvailable = true;
    await runtime.handle(command("close-session", "session:close", 3));
    expect(browser.close).toHaveBeenCalledTimes(3);
    await runtime.shutdown();
    await runtime.shutdown();
    expect(browser.close).toHaveBeenCalledTimes(4);
  });
  it("returns controlled browser state errors and structured boundary errors", async () => {
    const browser = new FakeBrowser();
    const runtime = new AutomationWorkerRuntime({ browser });
    expect(
      await runtime.handle({
        ...command("version", "worker:ping", null),
        protocolVersion: 2,
      }),
    ).toMatchObject({
      status: "error",
      error: { code: "UNSUPPORTED_PROTOCOL_VERSION" },
    });
    expect(
      await runtime.handle(command("unknown", "page:evaluate", null)),
    ).toMatchObject({
      status: "error",
      error: { code: "UNKNOWN_COMMAND_TYPE" },
    });
    expect(
      await runtime.handle(
        command("invalid", "session:initialize", 0, { sessionId: "" }),
      ),
    ).toMatchObject({
      status: "error",
      error: { code: "INVALID_COMMAND_PAYLOAD" },
    });
    expect(
      await runtime.handle(command("close-no-session", "session:close", 0)),
    ).toMatchObject({
      status: "error",
      error: { code: "NO_ACTIVE_SESSION" },
    });

    await initialize(runtime);
    browser.lifecycleState = "failed";
    browser.contextActive = true;
    browser.pageAvailable = true;
    expect(
      await runtime.handle(
        command("inspect-failed", "page:inspect-url", 1, {
          url: "https://example.test",
        }),
      ),
    ).toMatchObject({
      status: "error",
      error: { code: "BROWSER_UNEXPECTEDLY_CLOSED" },
    });
  });
});
