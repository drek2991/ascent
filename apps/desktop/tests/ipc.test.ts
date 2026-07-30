import { beforeEach, describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS, type AscentApi } from "@ascent/shared";
import { createApplicationPageModelV2 } from "../../../packages/shared/tests/application-page-model.test";

const electron = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("electron", () => ({
  app: { getName: () => "Ascent", getVersion: () => "0.1.0" },
  contextBridge: { exposeInMainWorld: electron.exposeInMainWorld },
  ipcRenderer: { invoke: electron.invoke },
}));
import { registerApplicationIpc } from "../src/main/ipc";
import "../src/preload/index";

const exposedApi = () =>
  electron.exposeInMainWorld.mock.calls[0]![1] as AscentApi;

describe("desktop application model V2 IPC", () => {
  beforeEach(async () => {
    electron.invoke.mockReset();
    electron.invoke.mockResolvedValue({
      ok: true,
      value: { lifecycleState: "stopped", revision: 0 },
    });
    await exposedApi().stopAutomationWorker();
    electron.invoke.mockReset();
  });
  it("registers one existing semantic handler for capture and strict planning", async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const ipcMain = {
      handle: vi.fn(
        (channel: string, handler: (...args: unknown[]) => unknown) =>
          handlers.set(channel, handler),
      ),
    };
    const worker = {
      start: vi.fn(),
      stop: vi.fn(),
      getStatus: vi.fn(),
      initializeSession: vi.fn(),
      getSessionStatus: vi.fn(),
      closeSession: vi.fn(),
      launchBrowser: vi.fn(),
      getBrowserStatus: vi.fn(),
      inspectUrl: vi.fn(),
      getApplicationPageModel: vi
        .fn()
        .mockResolvedValue({ ok: true, value: createApplicationPageModelV2() }),
      createFillPlan: vi.fn(),
      closeBrowser: vi.fn(),
    };
    registerApplicationIpc(ipcMain as never, worker as never);
    expect(
      ipcMain.handle.mock.calls.filter(
        ([channel]) => channel === IPC_CHANNELS.getCurrentApplicationPageModel,
      ),
    ).toHaveLength(1);
    await expect(
      handlers.get(IPC_CHANNELS.getCurrentApplicationPageModel)?.({}),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      handlers.get(IPC_CHANNELS.createCurrentPageFillPlan)?.(
        {},
        { fillPlanVersion: 1 },
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "FILL_PLAN_INVALID" },
    });
  });
  it("maps get and refresh to capture and atomically installs a trusted policy", async () => {
    const api = exposedApi();
    electron.invoke.mockResolvedValue({
      ok: true,
      value: createApplicationPageModelV2(),
    });
    await api.getCurrentApplicationPageModel();
    await api.refreshCurrentApplicationPageModel();
    expect(electron.invoke).toHaveBeenNthCalledWith(
      1,
      IPC_CHANNELS.getCurrentApplicationPageModel,
    );
    expect(electron.invoke).toHaveBeenNthCalledWith(
      2,
      IPC_CHANNELS.getCurrentApplicationPageModel,
    );
  });
  it("invokes a valid identity-bound, known, compatible draft", async () => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    electron.invoke.mockResolvedValue({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    electron.invoke.mockClear();
    const request = {
      fillPlanVersion: 2 as const,
      scope: "current-view" as const,
      pageInstanceId: model.pageInstanceId,
      applicationViewId: model.applicationViewId,
      snapshotId: model.snapshotId,
      proposedAnswers: [
        {
          questionId: "question-1",
          controlAnswers: [
            {
              controlId: "control-1",
              answer: {
                type: "text" as const,
                value: "synthetic@example.test",
              },
            },
          ],
        },
      ],
    };
    await api.createCurrentPageFillPlan(request);
    expect(electron.invoke).toHaveBeenCalledWith(
      IPC_CHANNELS.createCurrentPageFillPlan,
      request,
    );
  });
  it.each([
    [
      "fabricated question",
      () => ({
        questionId: "fabricated-question",
        controlAnswers: [
          {
            controlId: "control-1",
            answer: { type: "text" as const, value: "SENTINEL" },
          },
        ],
      }),
    ],
    [
      "fabricated control",
      () => ({
        questionId: "question-1",
        controlAnswers: [
          {
            controlId: "fabricated-control",
            answer: { type: "text" as const, value: "SENTINEL" },
          },
        ],
      }),
    ],
    [
      "wrong type",
      () => ({
        questionId: "question-1",
        controlAnswers: [
          {
            controlId: "control-1",
            answer: { type: "boolean" as const, value: true },
          },
        ],
      }),
    ],
  ])("rejects %s locally without invoking IPC", async (_label, proposal) => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    electron.invoke.mockResolvedValue({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    electron.invoke.mockClear();
    const result = await api.createCurrentPageFillPlan({
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: model.pageInstanceId,
      applicationViewId: model.applicationViewId,
      snapshotId: model.snapshotId,
      proposedAnswers: [proposal()],
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "FILL_PLAN_INVALID" },
    });
    expect(electron.invoke).not.toHaveBeenCalled();
    expect(JSON.stringify(electron.invoke.mock.calls)).not.toContain(
      "SENTINEL",
    );
  });
  it("rejects stale identities, unknown options, wrong ownership, and duplicate proposals locally", async () => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    model.questions[0]!.controls[0]!.controlType = "select";
    model.questions[0]!.controls[0]!.choiceCardinality = "single";
    model.questions[0]!.choiceCardinality = "single";
    model.questions[0]!.controls[0]!.options = [
      {
        optionId: "option-1",
        label: { text: "Alpha", truncated: false, originalLength: 5 },
        disabled: false,
        selectionState: "unknown",
        order: 0,
      },
    ];
    model.questions.push({
      ...structuredClone(model.questions[0]!),
      questionId: "question-2",
      order: 1,
      documentOrder: 1,
      controls: [
        {
          ...structuredClone(model.questions[0]!.controls[0]!),
          controlId: "control-2",
        },
      ],
    });
    model.summary.questions = 2;
    model.summary.controls = 2;
    model.summary.requiredQuestions = 2;
    model.sections[0]!.questionIds.push("question-2");
    electron.invoke.mockResolvedValue({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    const base = {
      fillPlanVersion: 2 as const,
      scope: "current-view" as const,
      pageInstanceId: model.pageInstanceId,
      applicationViewId: model.applicationViewId,
      snapshotId: model.snapshotId,
    };
    const requests = [
      { ...base, snapshotId: "stale-snapshot", proposedAnswers: [] },
      {
        ...base,
        proposedAnswers: [
          {
            questionId: "question-1",
            controlAnswers: [
              {
                controlId: "control-1",
                answer: {
                  type: "single-option" as const,
                  optionId: "unknown-option",
                },
              },
            ],
          },
        ],
      },
      {
        ...base,
        proposedAnswers: [
          {
            questionId: "question-1",
            controlAnswers: [
              {
                controlId: "control-1",
                answer: {
                  type: "single-option" as const,
                  optionId: "option-1",
                },
              },
              {
                controlId: "control-1",
                answer: {
                  type: "single-option" as const,
                  optionId: "option-1",
                },
              },
            ],
          },
        ],
      },
      {
        ...base,
        proposedAnswers: [
          {
            questionId: "question-1",
            controlAnswers: [
              {
                controlId: "control-2",
                answer: {
                  type: "single-option" as const,
                  optionId: "option-1",
                },
              },
            ],
          },
        ],
      },
    ];
    for (const request of requests) {
      electron.invoke.mockClear();
      const result = await api.createCurrentPageFillPlan(request);
      expect(result).toMatchObject({ ok: false });
      expect(electron.invoke).not.toHaveBeenCalled();
    }
  });
  it("rewrites password and protected answers to value-free prohibited markers", async () => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    model.questions[0]!.answerPolicy.policy = "prohibited";
    expect(model.questions[0]!.controls[0]!.controlType).not.toBe("password");
    electron.invoke.mockResolvedValue({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    electron.invoke.mockClear();
    electron.invoke.mockResolvedValue({
      ok: false,
      error: { code: "PROTECTED_FIELD", message: "blocked" },
    });
    await api.createCurrentPageFillPlan({
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: model.pageInstanceId,
      applicationViewId: model.applicationViewId,
      snapshotId: model.snapshotId,
      proposedAnswers: [
        {
          questionId: "question-1",
          controlAnswers: [
            {
              controlId: "control-1",
              answer: { type: "text", value: "SENTINEL" },
            },
          ],
        },
      ],
    });
    const sent = electron.invoke.mock.calls[0];
    expect(sent).toEqual([
      IPC_CHANNELS.createCurrentPageFillPlan,
      {
        fillPlanVersion: 2,
        scope: "current-view",
        pageInstanceId: "page-1",
        applicationViewId: "view-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [
          {
            questionId: "question-1",
            controlAnswers: [{ controlId: "control-1", attempt: "prohibited" }],
          },
        ],
      },
    ]);
    expect(JSON.stringify(sent)).not.toContain("SENTINEL");
  });
  it("rewrites password answers independently of the question policy", async () => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    model.questions[0]!.controls[0]!.controlType = "password";
    model.questions[0]!.controls[0]!.nativeType = "password";
    electron.invoke.mockResolvedValue({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    electron.invoke.mockClear();
    electron.invoke.mockResolvedValue({
      ok: false,
      error: { code: "PROTECTED_FIELD", message: "blocked" },
    });

    await api.createCurrentPageFillPlan({
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: model.pageInstanceId,
      applicationViewId: model.applicationViewId,
      snapshotId: model.snapshotId,
      proposedAnswers: [
        {
          questionId: "question-1",
          controlAnswers: [
            {
              controlId: "control-1",
              answer: { type: "text", value: "SENTINEL" },
            },
          ],
        },
      ],
    });

    const sent = electron.invoke.mock.calls[0];
    expect(sent?.[1]).toMatchObject({
      proposedAnswers: [
        {
          questionId: "question-1",
          controlAnswers: [{ controlId: "control-1", attempt: "prohibited" }],
        },
      ],
    });
    expect(JSON.stringify(sent)).not.toContain("SENTINEL");
  });
  it("clears trusted drafts on stale browser status", async () => {
    const api = exposedApi();
    const model = createApplicationPageModelV2();
    electron.invoke.mockResolvedValueOnce({ ok: true, value: model });
    await api.getCurrentApplicationPageModel();
    electron.invoke.mockResolvedValueOnce({
      ok: true,
      value: {
        lifecycleState: "ready",
        contextActive: true,
        pageAvailable: true,
        revision: 3,
        capturedApplicationViewStatus: "stale",
        capturedApplicationViewId: "view-1",
      },
    });
    await api.getBrowserStatus();
    electron.invoke.mockClear();
    const result = await api.createCurrentPageFillPlan({
      fillPlanVersion: 2,
      scope: "current-view",
      pageInstanceId: "page-1",
      applicationViewId: "view-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    });
    expect(result.ok).toBe(false);
    expect(electron.invoke).not.toHaveBeenCalled();
  });
  it("does not expose a generic bridge", () => {
    const keys = Object.keys(exposedApi());
    for (const prohibited of [
      "invoke",
      "sendWorkerCommand",
      "resolveTarget",
      "fillPage",
      "executeFillPlan",
      "submit",
    ])
      expect(keys).not.toContain(prohibited);
  });
});
