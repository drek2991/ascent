import type { AscentApi, BrowserStatusResult } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import {
  buildFillPlanRequest,
  canCaptureApplicationPageModel,
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
  canStartWorker,
  canStopWorker,
  countApplicationPageModel,
  currentWorkflowStage,
  describeCaptureStatus,
  describeControlType,
  describeFillPlanReason,
  describeFillPlanStatus,
  describeMissingRequiredReason,
  draftControlCategory,
  getApplicationPageModelPresentation,
  inspectAndCaptureApplicationPageModel,
  loadShellState,
  planMatchesModel,
  refreshApplicationPageModel,
  shortenModelId,
  shouldClearApplicationPageModel,
} from "../src/renderer/shell";
import { createApplicationPageModelV2 } from "../../../packages/shared/tests/fixtures/application-v2";
import { createFillPlanV2 } from "../../../packages/shared/tests/fixtures/application-v2";

const browser = (
  overrides: Partial<BrowserStatusResult> = {},
): BrowserStatusResult => ({
  lifecycleState: "ready",
  contextActive: true,
  pageAvailable: true,
  revision: 3,
  capturedApplicationViewStatus: "current",
  capturedApplicationViewId: "view-1",
  ...overrides,
});
function api(): AscentApi {
  return {
    getApplicationMetadata: vi.fn().mockResolvedValue({
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    }),
    healthCheck: vi
      .fn()
      .mockResolvedValue({ ok: true, service: "electron-main" }),
    startAutomationWorker: vi.fn(),
    stopAutomationWorker: vi.fn(),
    getAutomationWorkerStatus: vi
      .fn()
      .mockResolvedValue({ lifecycleState: "stopped", revision: 0 }),
    initializeAutomationSession: vi.fn(),
    getAutomationSessionStatus: vi.fn(),
    closeAutomationSession: vi.fn(),
    launchBrowser: vi.fn(),
    getBrowserStatus: vi.fn(),
    inspectApplicationUrl: vi.fn(),
    getCurrentApplicationPageModel: vi.fn(),
    refreshCurrentApplicationPageModel: vi.fn(),
    createCurrentPageFillPlan: vi.fn(),
    closeBrowser: vi.fn(),
  };
}
const shell = (status = browser()) => ({
  metadata: {
    name: "Ascent",
    version: "0.1.0",
    scope: "Job Auto-Applier MVP" as const,
  },
  mainProcessConnected: true,
  worker: { lifecycleState: "ready" as const, revision: 3 },
  session: {
    active: true,
    sessionId: "session-1",
    lifecycleState: "ready" as const,
    revision: 3,
  },
  browser: status,
});

describe("renderer shell V2", () => {
  it("loads only explicit preload state and supplies typed closed view status", async () => {
    const value = api();
    await expect(loadShellState(value)).resolves.toMatchObject({
      browser: {
        lifecycleState: "closed",
        capturedApplicationViewStatus: "none",
        capturedApplicationViewId: null,
      },
    });
    expect(value.getBrowserStatus).not.toHaveBeenCalled();
  });
  it("loads ready session and current captured view status", async () => {
    const value = api();
    vi.mocked(value.getAutomationWorkerStatus).mockResolvedValue({
      lifecycleState: "ready",
      revision: 3,
    });
    vi.mocked(value.getAutomationSessionStatus).mockResolvedValue({
      ok: true,
      value: shell().session,
    });
    vi.mocked(value.getBrowserStatus).mockResolvedValue({
      ok: true,
      value: browser(),
    });
    await expect(loadShellState(value)).resolves.toMatchObject({
      browser: {
        capturedApplicationViewStatus: "current",
        capturedApplicationViewId: "view-1",
      },
    });
  });
  it("enables only valid lifecycle actions", () => {
    const inactive = {
      active: false,
      lifecycleState: "ready" as const,
      revision: 0,
    };
    const active = { ...inactive, active: true, sessionId: "session-1" };
    const closed = browser({
      lifecycleState: "closed",
      contextActive: false,
      pageAvailable: false,
      capturedApplicationViewStatus: "none",
      capturedApplicationViewId: null,
    });
    expect(canStartWorker("stopped")).toBe(true);
    expect(canStopWorker("ready")).toBe(true);
    expect(canInitializeSession("ready", inactive)).toBe(true);
    expect(canCloseSession("ready", active)).toBe(true);
    expect(canLaunchBrowser("ready", active, closed)).toBe(true);
    expect(canCloseBrowser("ready", active, browser())).toBe(true);
    expect(
      canInspectUrl("ready", active, browser(), "https://example.test"),
    ).toBe(true);
    expect(
      canInspectUrl("ready", active, browser(), "http://example.test"),
    ).toBe(false);
    expect(
      canCaptureApplicationPageModel("ready", active, browser(), true),
    ).toBe(true);
  });
  it("tracks the four stages", () => {
    expect(currentWorkflowStage(null, false, false)).toBe("connect");
    expect(currentWorkflowStage(shell(), false, false)).toBe("inspect");
    expect(currentWorkflowStage(shell(), true, false)).toBe("draft");
    expect(currentWorkflowStage(shell(), true, true)).toBe("review-plan");
  });
  it("invalidates on stale, uncertain, changed view, revision, and session", () => {
    const model = createApplicationPageModelV2();
    expect(
      shouldClearApplicationPageModel(
        shell(),
        shell(browser({ capturedApplicationViewStatus: "stale" })),
        model,
      ),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(
        shell(),
        shell(browser({ capturedApplicationViewStatus: "uncertain" })),
        model,
      ),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(
        shell(),
        shell(browser({ capturedApplicationViewId: "other" })),
        model,
      ),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(
        shell(),
        shell(browser({ revision: 4 })),
        model,
      ),
    ).toBe(true);
    expect(shouldClearApplicationPageModel(null, shell(), model)).toBe(false);
  });
  it("builds question-grouped V2 requests and matches all identities", () => {
    const model = createApplicationPageModelV2();
    const request = buildFillPlanRequest(
      model,
      new Map([
        ["control-1", { type: "text", value: "synthetic@example.test" }],
      ]),
    );
    expect(request).toEqual({
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: "page-1",
      applicationViewId: "view-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [
        {
          questionId: "question-1",
          controlAnswers: [
            {
              controlId: "control-1",
              answer: { type: "text", value: "synthetic@example.test" },
            },
          ],
        },
      ],
    });
    expect(planMatchesModel(createFillPlanV2(), model)).toBe(true);
    expect(
      planMatchesModel(
        { ...createFillPlanV2(), applicationViewId: "other" },
        model,
      ),
    ).toBe(false);
  });
  it("categorizes controls using model policy instead of renderer label inference", () => {
    const model = createApplicationPageModelV2();
    expect(
      draftControlCategory({
        question: model.questions[0]!,
        control: model.questions[0]!.controls[0]!,
      }),
    ).toBe("supported");
    const password = structuredClone(model.questions[0]!);
    password.controls[0]!.controlType = "password";
    expect(
      draftControlCategory({
        question: password,
        control: password.controls[0]!,
      }),
    ).toBe("password");
    password.answerPolicy.policy = "prohibited";
    password.controls[0]!.controlType = "text";
    expect(
      draftControlCategory({
        question: password,
        control: password.controls[0]!,
      }),
    ).toBe("prohibited");
  });
  it("captures after inspection and clears before refresh", async () => {
    const value = api();
    vi.mocked(value.inspectApplicationUrl).mockResolvedValue({
      ok: true,
      value: {} as never,
    });
    vi.mocked(value.getCurrentApplicationPageModel).mockResolvedValue({
      ok: true,
      value: createApplicationPageModelV2(),
    });
    await expect(
      inspectAndCaptureApplicationPageModel(value, "https://example.test"),
    ).resolves.toMatchObject({ ok: true });
    const started = vi.fn();
    vi.mocked(value.refreshCurrentApplicationPageModel).mockResolvedValue({
      ok: true,
      value: createApplicationPageModelV2(),
    });
    await refreshApplicationPageModel(value, started);
    expect(started).toHaveBeenCalledOnce();
  });
  it("presents V2 reasons, counts, and diagnostics labels", () => {
    const model = createApplicationPageModelV2();
    expect(countApplicationPageModel(model)).toMatchObject({
      questions: 1,
      controls: 1,
      requiredQuestions: 1,
    });
    expect(describeControlType("file")).toBe("File upload");
    expect(describeCaptureStatus("timed-out")).toContain("warning");
    expect(describeFillPlanStatus("needs-review")).toBe("Needs review");
    expect(describeFillPlanReason("WORDING_TRUNCATED")).toContain(
      "Incomplete wording",
    );
    expect(
      describeMissingRequiredReason("COMPOSITE_ANSWER_INCOMPLETE"),
    ).toContain("incomplete");
    expect(getApplicationPageModelPresentation("stable", true)[1]!.title).toBe(
      "Partial current-view capture",
    );
    expect(shortenModelId("1234567890123456")).toContain("…");
  });
});
