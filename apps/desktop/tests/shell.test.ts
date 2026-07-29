import type { AscentApi } from "@ascent/shared";
import { describe, expect, it, vi } from "vitest";
import {
  canCaptureApplicationPageModel,
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
  canStartWorker,
  canStopWorker,
  buildFillPlanRequest,
  countApplicationPageModel,
  currentWorkflowStage,
  describeCaptureStatus,
  describeChromeStatus,
  describeControlType,
  describeFillPlanReason,
  describeFillPlanStatus,
  describeSessionStatus,
  describeWorkerStatus,
  draftControlCategory,
  describeMissingRequiredReason,
  getApplicationPageModelPresentation,
  planMatchesModel,
  inspectAndCaptureApplicationPageModel,
  loadShellState,
  refreshApplicationPageModel,
  shortenModelId,
  shouldClearApplicationPageModel,
} from "../src/renderer/shell";

function createApi(): AscentApi {
  return {
    getApplicationMetadata: vi.fn().mockResolvedValue({
      name: "Ascent",
      version: "0.1.0",
      scope: "Job Auto-Applier MVP",
    }),
    healthCheck: vi.fn().mockResolvedValue({
      ok: true,
      service: "electron-main",
    }),
    startAutomationWorker: vi.fn(),
    stopAutomationWorker: vi.fn(),
    getAutomationWorkerStatus: vi.fn().mockResolvedValue({
      lifecycleState: "stopped",
      revision: 0,
    }),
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

describe("renderer shell state", () => {
  it("consumes only the explicit preload API", async () => {
    const api = createApi();

    await expect(loadShellState(api)).resolves.toEqual({
      metadata: {
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP",
      },
      mainProcessConnected: true,
      worker: { lifecycleState: "stopped", revision: 0 },
      session: {
        active: false,
        lifecycleState: "ready",
        revision: 0,
      },
      browser: {
        lifecycleState: "closed",
        contextActive: false,
        pageAvailable: false,
        revision: 0,
      },
    });
    expect(api.getAutomationSessionStatus).not.toHaveBeenCalled();
    expect(api.getBrowserStatus).not.toHaveBeenCalled();
    expect(Object.keys(api).sort()).toEqual([
      "closeAutomationSession",
      "closeBrowser",
      "createCurrentPageFillPlan",
      "getApplicationMetadata",
      "getAutomationSessionStatus",
      "getAutomationWorkerStatus",
      "getBrowserStatus",
      "getCurrentApplicationPageModel",
      "healthCheck",
      "initializeAutomationSession",
      "inspectApplicationUrl",
      "launchBrowser",
      "refreshCurrentApplicationPageModel",
      "startAutomationWorker",
      "stopAutomationWorker",
    ]);
    expect(Object.keys(api)).not.toContain("sendWorkerCommand");
  });

  it("loads browser and session status only while the worker is ready", async () => {
    const api = createApi();
    vi.mocked(api.getAutomationWorkerStatus).mockResolvedValue({
      lifecycleState: "ready",
      revision: 2,
    });
    vi.mocked(api.getAutomationSessionStatus).mockResolvedValue({
      ok: true,
      value: {
        active: true,
        sessionId: "session-1",
        lifecycleState: "ready",
        revision: 2,
      },
    });
    vi.mocked(api.getBrowserStatus).mockResolvedValue({
      ok: true,
      value: {
        lifecycleState: "ready",
        contextActive: true,
        pageAvailable: true,
        revision: 2,
      },
    });

    await expect(loadShellState(api)).resolves.toMatchObject({
      session: { active: true },
      browser: { lifecycleState: "ready", contextActive: true },
    });
  });

  it("enables only valid worker, session, browser, and inspection controls", () => {
    const inactive = {
      active: false,
      lifecycleState: "ready" as const,
      revision: 0,
    };
    const active = { ...inactive, active: true, sessionId: "session-1" };
    const closed = {
      lifecycleState: "closed" as const,
      contextActive: false,
      pageAvailable: false,
      revision: 1,
    };
    const ready = {
      lifecycleState: "ready" as const,
      contextActive: true,
      pageAvailable: true,
      revision: 2,
    };

    expect(canStartWorker("stopped")).toBe(true);
    expect(canStartWorker("ready")).toBe(false);
    expect(canStopWorker("ready")).toBe(true);
    expect(canStopWorker("starting")).toBe(false);
    expect(canInitializeSession("ready", inactive)).toBe(true);
    expect(canInitializeSession("ready", active)).toBe(false);
    expect(canCloseSession("ready", active)).toBe(true);
    expect(canCloseSession("stopped", active)).toBe(false);
    expect(canLaunchBrowser("ready", active, closed)).toBe(true);
    expect(canLaunchBrowser("ready", inactive, closed)).toBe(false);
    expect(canCloseBrowser("ready", active, ready)).toBe(true);
    expect(canInspectUrl("ready", active, ready, "https://example.com")).toBe(
      true,
    );
    expect(canInspectUrl("ready", active, ready, "http://example.com")).toBe(
      false,
    );
    expect(canInspectUrl("ready", active, closed, "https://example.com")).toBe(
      false,
    );
    expect(canCaptureApplicationPageModel("ready", active, ready, true)).toBe(
      true,
    );
    expect(canCaptureApplicationPageModel("ready", active, ready, false)).toBe(
      false,
    );
    expect(canCaptureApplicationPageModel("ready", inactive, ready, true)).toBe(
      false,
    );
  });

  it("presents consistent text statuses and current workflow stages", () => {
    const state = {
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
      browser: {
        lifecycleState: "ready" as const,
        contextActive: true,
        pageAvailable: true,
        revision: 3,
      },
    };

    expect(describeWorkerStatus("ready")).toEqual({
      label: "Ready",
      tone: "positive",
    });
    expect(describeWorkerStatus("failed")).toEqual({
      label: "Failed",
      tone: "danger",
    });
    expect(describeSessionStatus(state.session).label).toBe("Active");
    expect(describeChromeStatus(state.browser).label).toBe("Connected");
    expect(
      describeChromeStatus({
        ...state.browser,
        lifecycleState: "failed",
        contextActive: false,
      }).label,
    ).toBe("Connection failed");
    expect(currentWorkflowStage(null, false, false)).toBe("connect");
    expect(
      currentWorkflowStage(
        { ...state, worker: { lifecycleState: "stopped", revision: 3 } },
        false,
        false,
      ),
    ).toBe("connect");
    expect(currentWorkflowStage(state, false, false)).toBe("inspect");
    expect(currentWorkflowStage(state, true, false)).toBe("draft");
    expect(currentWorkflowStage(state, true, true)).toBe("review-plan");
  });

  it("uses human-readable model and plan presentation without adding semantics", () => {
    expect(describeCaptureStatus("stable")).toBe("Captured");
    expect(describeCaptureStatus("timed-out")).toContain("warning");
    expect(describeControlType("text")).toBe("Text input");
    expect(describeControlType("password")).toBe("Password");
    expect(describeFillPlanStatus("needs-review")).toBe("Needs review");
    expect(describeFillPlanReason("FILE_UPLOAD_UNSUPPORTED")).toContain(
      "manual completion",
    );
    expect(describeFillPlanReason("PROTECTED_IDENTIFICATION")).toContain(
      "Policy prohibits",
    );
  });

  it("orchestrates URL inspection before model capture", async () => {
    const api = createApi();
    const inspection = {
      requestedUrl: "https://example.com/apply",
      finalUrl: "https://example.com/apply",
      title: "Application",
      inspectedAt: "2026-07-27T12:00:00.000Z",
      navigationOutcome: "loaded" as const,
      secure: true,
      formCount: 1,
      visibleFieldCount: 0,
      visibleButtonCount: 1,
      visibleLinkCount: 0,
      headings: [],
      fields: [],
      probableAts: "unknown" as const,
      atsEvidence: [],
      revision: 2,
    };
    const model = {
      applicationPageModelVersion: 1 as const,
      snapshotId: "snapshot-identifier-1234",
      pageInstanceId: "page-identifier-1234",
      requestedUrl: "https://example.com/apply",
      finalUrl: "https://example.com/apply",
      url: "https://example.com/apply",
      title: "Application",
      capturedAt: "2026-07-27T12:00:01.000Z",
      revision: 2,
      stabilizationStatus: "stable" as const,
      probableAts: "unknown" as const,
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
          frameId: "frame-identifier-1234",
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
    vi.mocked(api.inspectApplicationUrl).mockResolvedValue({
      ok: true,
      value: inspection,
    });
    vi.mocked(api.getCurrentApplicationPageModel).mockResolvedValue({
      ok: true,
      value: model,
    });

    await expect(
      inspectAndCaptureApplicationPageModel(api, inspection.requestedUrl),
    ).resolves.toEqual({ ok: true, value: model });
    expect(api.inspectApplicationUrl).toHaveBeenCalledBefore(
      vi.mocked(api.getCurrentApplicationPageModel),
    );
  });

  it("does not capture a model after a failed inspection", async () => {
    const api = createApi();
    vi.mocked(api.inspectApplicationUrl).mockResolvedValue({
      ok: false,
      error: { code: "INVALID_URL", message: "Invalid URL." },
    });

    await expect(
      inspectAndCaptureApplicationPageModel(api, "invalid"),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_URL" } });
    expect(api.getCurrentApplicationPageModel).not.toHaveBeenCalled();
  });

  it("clears the current model before a failed manual refresh", async () => {
    const api = createApi();
    const onStarted = vi.fn();
    vi.mocked(api.refreshCurrentApplicationPageModel).mockResolvedValue({
      ok: false,
      error: {
        code: "PAGE_CHANGED_DURING_INSPECTION",
        message: "The page changed while capture was in progress.",
      },
    });

    await expect(
      refreshApplicationPageModel(api, onStarted),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "PAGE_CHANGED_DURING_INSPECTION" },
    });
    expect(onStarted).toHaveBeenCalledBefore(
      vi.mocked(api.refreshCurrentApplicationPageModel),
    );
  });

  it("clears the model when the worker, session, browser, or page becomes unavailable", () => {
    const available = {
      metadata: {
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP" as const,
      },
      mainProcessConnected: true,
      worker: { lifecycleState: "ready" as const, revision: 2 },
      session: {
        active: true,
        sessionId: "session-1",
        lifecycleState: "ready" as const,
        revision: 2,
      },
      browser: {
        lifecycleState: "ready" as const,
        contextActive: true,
        pageAvailable: true,
        revision: 2,
      },
    };

    expect(shouldClearApplicationPageModel(available, available)).toBe(false);
    expect(
      shouldClearApplicationPageModel(available, {
        ...available,
        mainProcessConnected: false,
      }),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(available, {
        ...available,
        worker: { lifecycleState: "failed", revision: 2 },
      }),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(available, {
        ...available,
        session: { ...available.session, active: false, sessionId: undefined },
      }),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(available, {
        ...available,
        browser: {
          lifecycleState: "failed",
          contextActive: false,
          pageAvailable: false,
          revision: 2,
        },
      }),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(available, {
        ...available,
        browser: { ...available.browser, pageAvailable: false },
      }),
    ).toBe(true);
  });

  it("clears the model when page or session identity changes", () => {
    const previous = {
      metadata: {
        name: "Ascent",
        version: "0.1.0",
        scope: "Job Auto-Applier MVP" as const,
      },
      mainProcessConnected: true,
      worker: { lifecycleState: "ready" as const, revision: 2 },
      session: {
        active: true,
        sessionId: "session-1",
        lifecycleState: "ready" as const,
        revision: 2,
      },
      browser: {
        lifecycleState: "ready" as const,
        contextActive: true,
        pageAvailable: true,
        revision: 2,
      },
    };

    expect(
      shouldClearApplicationPageModel(previous, {
        ...previous,
        browser: { ...previous.browser, revision: 3 },
      }),
    ).toBe(true);
    expect(
      shouldClearApplicationPageModel(previous, {
        ...previous,
        session: { ...previous.session, sessionId: "session-2" },
      }),
    ).toBe(true);
  });

  it.each([
    {
      stabilizationStatus: "stable" as const,
      truncated: false,
      expected: [
        {
          kind: "stabilization",
          tone: "positive",
          title: "Page stabilized",
          detail: "Capture is complete within model bounds.",
        },
      ],
    },
    {
      stabilizationStatus: "stable" as const,
      truncated: true,
      expected: [
        {
          kind: "stabilization",
          tone: "positive",
          title: "Page stabilized",
          detail: "The page settled before capture.",
        },
        {
          kind: "truncation",
          tone: "warning",
          title: "Capture was truncated",
          detail: "Some collections exceeded the model bounds.",
        },
      ],
    },
    {
      stabilizationStatus: "timed-out" as const,
      truncated: false,
      expected: [
        {
          kind: "stabilization",
          tone: "warning",
          title: "Page did not settle",
          detail:
            "Meaningful page structure was captured, but the page did not settle. Use Refresh Model to capture the page again.",
        },
      ],
    },
    {
      stabilizationStatus: "timed-out" as const,
      truncated: true,
      expected: [
        {
          kind: "stabilization",
          tone: "warning",
          title: "Page did not settle",
          detail:
            "Meaningful page structure was captured, but the page did not settle. Use Refresh Model to capture the page again.",
        },
        {
          kind: "truncation",
          tone: "warning",
          title: "Capture was truncated",
          detail: "Some collections exceeded the model bounds.",
        },
      ],
    },
    {
      stabilizationStatus: "incomplete" as const,
      truncated: false,
      expected: [
        {
          kind: "stabilization",
          tone: "warning",
          title: "Page may still be loading",
          detail:
            "Meaningful page structure was not observed. The page may still load; use Refresh Model to capture the page again.",
        },
      ],
    },
    {
      stabilizationStatus: "incomplete" as const,
      truncated: true,
      expected: [
        {
          kind: "stabilization",
          tone: "warning",
          title: "Page may still be loading",
          detail:
            "Meaningful page structure was not observed. The page may still load; use Refresh Model to capture the page again.",
        },
        {
          kind: "truncation",
          tone: "warning",
          title: "Capture was truncated",
          detail: "Some collections exceeded the model bounds.",
        },
      ],
    },
  ])(
    "presents $stabilizationStatus with truncated=$truncated without executing an interaction",
    ({ stabilizationStatus, truncated, expected }) => {
      const api = createApi();

      expect(
        getApplicationPageModelPresentation(stabilizationStatus, truncated),
      ).toEqual(expected);
      expect(api.refreshCurrentApplicationPageModel).not.toHaveBeenCalled();
      expect(api.inspectApplicationUrl).not.toHaveBeenCalled();
    },
  );

  it("never describes a warning stabilization status as complete", () => {
    for (const stabilizationStatus of ["timed-out", "incomplete"] as const) {
      for (const truncated of [false, true]) {
        const copy = getApplicationPageModelPresentation(
          stabilizationStatus,
          truncated,
        )
          .flatMap((notice) => [notice.title, notice.detail])
          .join(" ");
        expect(copy).not.toMatch(/capture is complete/i);
      }
    }
  });

  it("binds draft requests and plans to the exact model identity", () => {
    const model = {
      applicationPageModelVersion: 1 as const,
      snapshotId: "snapshot-1",
      pageInstanceId: "page-1",
      requestedUrl: "https://example.com/apply",
      finalUrl: "https://example.com/apply",
      url: "https://example.com/apply",
      title: "Application",
      capturedAt: "2026-07-28T12:00:00.000Z",
      revision: 3,
      stabilizationStatus: "stable" as const,
      probableAts: "unknown" as const,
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
          frameId: "frame",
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
    expect(buildFillPlanRequest(model, new Map())).toEqual({
      fillPlanVersion: 1,
      pageInstanceId: "page-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    });
    const plan = {
      pageInstanceId: "page-1",
      snapshotId: "snapshot-1",
      workerRevision: 3,
    };
    expect(planMatchesModel(plan as never, model)).toBe(true);
    expect(
      planMatchesModel({ ...plan, snapshotId: "snapshot-2" } as never, model),
    ).toBe(false);
  });

  it("classifies protected and unsupported draft controls conservatively", () => {
    const binding = (
      controlType: "password" | "text" | "file" | "combobox",
      label: string,
      options: Array<{ id: string }> = [],
    ) => ({
      question: { label, disabled: false, readOnly: false },
      control: {
        controlType,
        accessibleName: label,
        autocomplete: null,
        disabled: false,
        readOnly: false,
        options,
        truncated: false,
      },
    });
    expect(draftControlCategory(binding("password", "Password") as never)).toBe(
      "password",
    );
    expect(
      draftControlCategory(binding("text", "Social Security Number") as never),
    ).toBe("prohibited");
    expect(draftControlCategory(binding("file", "Resume") as never)).toBe(
      "manual-only",
    );
    expect(draftControlCategory(binding("combobox", "Location") as never)).toBe(
      "manual-only",
    );
    expect(draftControlCategory(binding("text", "Email") as never)).toBe(
      "supported",
    );
    const disabled = binding("text", "Disabled");
    disabled.control.disabled = true;
    expect(draftControlCategory(disabled as never)).toBe("prohibited");
    const readOnly = binding("text", "Read-only");
    readOnly.control.readOnly = true;
    expect(draftControlCategory(readOnly as never)).toBe("prohibited");
  });

  it("presents protected missing-required reasons as manual Chrome work", () => {
    expect(
      describeMissingRequiredReason("PASSWORD_MANUAL_ENTRY_REQUIRED"),
    ).toBe("Manual entry required in Chrome — not accepted by Ascent");
    expect(
      describeMissingRequiredReason("PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED"),
    ).toBe("Protected field requires manual completion in Chrome");
    expect(describeMissingRequiredReason("EXISTING_ANSWER_UNKNOWN")).toContain(
      "verify manually",
    );
  });

  it("shortens identifiers and counts frame and section questions", () => {
    expect(shortenModelId("short-id")).toBe("short-id");
    expect(shortenModelId("1234567890abcdef")).toBe("123456…cdef");
    expect(
      countApplicationPageModel({
        applicationPageModelVersion: 1,
        snapshotId: "snapshot",
        pageInstanceId: "page",
        requestedUrl: "https://example.com/apply",
        finalUrl: "https://example.com/apply",
        url: "https://example.com/apply",
        title: "Application",
        capturedAt: "2026-07-27T12:00:00.000Z",
        revision: 1,
        stabilizationStatus: "stable",
        probableAts: "unknown",
        atsEvidence: [],
        mainPageSummary: {
          visibleFormCount: 1,
          visibleQuestionCount: 2,
          visibleControlCount: 2,
          visibleActionCount: 0,
        },
        forms: [
          {
            formId: "form",
            frameId: "frame",
            accessibleName: "Application",
            order: 0,
            visibleQuestionCount: 1,
            visibleControlCount: 1,
            sections: [
              {
                sectionId: "section",
                title: "Details",
                description: null,
                order: 0,
                questions: [
                  {
                    questionId: "question",
                    label: "Country",
                    description: null,
                    order: 0,
                    required: true,
                    disabled: false,
                    readOnly: false,
                    hasExistingAnswer: "unknown",
                    validationState: "unknown",
                    constraints: {
                      minLength: null,
                      maxLength: null,
                      minValue: null,
                      maxValue: null,
                      step: null,
                      patternPresent: false,
                    },
                    validationMessages: [],
                    controls: [
                      {
                        controlId: "control",
                        controlType: "select",
                        nativeType: "select-one",
                        accessibleName: "Country",
                        order: 0,
                        required: true,
                        disabled: false,
                        readOnly: false,
                        multiple: false,
                        hasExistingAnswer: "unknown",
                        autocomplete: "country-name",
                        constraints: {
                          minLength: null,
                          maxLength: null,
                          minValue: null,
                          maxValue: null,
                          step: null,
                          patternPresent: false,
                        },
                        options: [
                          {
                            id: "option",
                            label: "Example",
                            disabled: false,
                            order: 0,
                          },
                        ],
                        truncated: false,
                      },
                    ],
                    truncated: false,
                  },
                ],
                truncated: false,
              },
            ],
            truncated: false,
          },
        ],
        actions: [],
        messages: [],
        frames: [
          {
            frameId: "frame",
            parentFrameId: null,
            title: "Application",
            url: "https://example.com/apply",
            mainFrame: true,
            sameOrigin: true,
            accessible: true,
            inspected: true,
            warning: null,
            ungroupedQuestions: [
              {
                questionId: "page-question",
                label: "Page confirmation",
                description: null,
                order: 0,
                required: false,
                disabled: false,
                readOnly: false,
                hasExistingAnswer: false,
                validationState: "valid",
                constraints: {
                  minLength: null,
                  maxLength: null,
                  minValue: null,
                  maxValue: null,
                  step: null,
                  patternPresent: false,
                },
                controls: [
                  {
                    controlId: "page-control",
                    controlType: "checkbox",
                    nativeType: "checkbox",
                    accessibleName: "Page confirmation",
                    order: 0,
                    required: false,
                    disabled: false,
                    readOnly: false,
                    multiple: false,
                    hasExistingAnswer: false,
                    autocomplete: null,
                    constraints: {
                      minLength: null,
                      maxLength: null,
                      minValue: null,
                      maxValue: null,
                      step: null,
                      patternPresent: false,
                    },
                    options: [],
                    truncated: false,
                  },
                ],
                validationMessages: [],
                truncated: false,
              },
            ],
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
      }),
    ).toEqual({
      forms: 1,
      sections: 1,
      questions: 2,
      requiredQuestions: 1,
      controls: 2,
      options: 1,
      actions: 0,
      messages: 0,
      frames: 1,
    });
  });
});
