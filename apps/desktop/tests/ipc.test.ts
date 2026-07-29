import { describe, expect, it, vi } from "vitest";
import { IPC_CHANNELS, type AscentApi } from "@ascent/shared";

const electron = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("electron", () => ({
  app: {
    getName: () => "Ascent",
    getVersion: () => "0.1.0",
  },
  contextBridge: { exposeInMainWorld: electron.exposeInMainWorld },
  ipcRenderer: { invoke: electron.invoke },
}));

import { registerApplicationIpc } from "../src/main/ipc";
import "../src/preload/index";

describe("desktop application model IPC", () => {
  it("registers one explicit handler for application model capture", async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const ipcMain = {
      handle: vi.fn(
        (channel: string, handler: (...args: unknown[]) => unknown) => {
          handlers.set(channel, handler);
        },
      ),
    };
    const getApplicationPageModel = vi.fn().mockResolvedValue({
      ok: false,
      error: {
        code: "APPLICATION_PAGE_UNAVAILABLE",
        message: "Load an application page first.",
      },
    });
    const automationWorker = {
      start: vi.fn(),
      stop: vi.fn(),
      getStatus: vi.fn(),
      initializeSession: vi.fn(),
      getSessionStatus: vi.fn(),
      closeSession: vi.fn(),
      launchBrowser: vi.fn(),
      getBrowserStatus: vi.fn(),
      inspectUrl: vi.fn(),
      getApplicationPageModel,
      createFillPlan: vi.fn(),
      closeBrowser: vi.fn(),
    };

    registerApplicationIpc(ipcMain as never, automationWorker as never);

    expect(
      ipcMain.handle.mock.calls.filter(
        ([channel]) => channel === IPC_CHANNELS.getCurrentApplicationPageModel,
      ),
    ).toHaveLength(1);
    await expect(
      handlers.get(IPC_CHANNELS.getCurrentApplicationPageModel)?.({}),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "APPLICATION_PAGE_UNAVAILABLE" },
    });
    expect(getApplicationPageModel).toHaveBeenCalledOnce();
  });

  it("maps get and refresh to the same narrow invoke operation", async () => {
    expect(electron.exposeInMainWorld).toHaveBeenCalledOnce();
    const [, api] = electron.exposeInMainWorld.mock.calls[0] as [
      string,
      AscentApi,
    ];
    electron.invoke.mockResolvedValue({ ok: true, value: {} });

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
    expect(Object.keys(api)).not.toContain("invoke");
    expect(Object.keys(api)).not.toContain("sendWorkerCommand");
  });

  it("exposes one strict semantic fill-plan method without a generic bridge", async () => {
    expect(electron.exposeInMainWorld).toHaveBeenCalledOnce();
    const [, api] = electron.exposeInMainWorld.mock.calls[0] as [
      string,
      AscentApi,
    ];
    const request = {
      fillPlanVersion: 1 as const,
      pageInstanceId: "page-1",
      snapshotId: "snapshot-1",
      proposedAnswers: [],
    };
    electron.invoke.mockResolvedValue({ ok: true, value: {} });

    await api.createCurrentPageFillPlan(request);

    expect(electron.invoke).toHaveBeenCalledWith(
      IPC_CHANNELS.createCurrentPageFillPlan,
      request,
    );
    expect(Object.keys(api)).not.toContain("resolveTarget");
    expect(Object.keys(api)).not.toContain("fillPage");
    expect(Object.keys(api)).not.toContain("executeFillPlan");
    expect(Object.keys(api)).not.toContain("getBuildDiagnostics");
  });
});
