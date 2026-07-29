import { randomUUID } from "node:crypto";
import { app, type IpcMain } from "electron";
import {
  IPC_CHANNELS,
  isCreateFillPlanRequestV1,
  type ApplicationMetadataResponse,
  type HealthCheckResponse,
} from "@ascent/shared";
import type { AutomationWorkerController } from "./automation-worker-controller";

export function registerApplicationIpc(
  ipcMain: IpcMain,
  automationWorker: AutomationWorkerController,
) {
  ipcMain.handle(
    IPC_CHANNELS.getApplicationMetadata,
    (): ApplicationMetadataResponse => ({
      name: app.getName(),
      version: app.getVersion(),
      scope: "Job Auto-Applier MVP",
    }),
  );
  ipcMain.handle(IPC_CHANNELS.healthCheck, (): HealthCheckResponse => ({
    ok: true,
    service: "electron-main",
  }));
  ipcMain.handle(IPC_CHANNELS.startAutomationWorker, () =>
    automationWorker.start(),
  );
  ipcMain.handle(IPC_CHANNELS.stopAutomationWorker, () =>
    automationWorker.stop(),
  );
  ipcMain.handle(IPC_CHANNELS.getAutomationWorkerStatus, () =>
    automationWorker.getStatus(),
  );
  ipcMain.handle(IPC_CHANNELS.initializeAutomationSession, () =>
    automationWorker.initializeSession(randomUUID()),
  );
  ipcMain.handle(IPC_CHANNELS.getAutomationSessionStatus, () =>
    automationWorker.getSessionStatus(),
  );
  ipcMain.handle(IPC_CHANNELS.closeAutomationSession, () =>
    automationWorker.closeSession(),
  );
  ipcMain.handle(IPC_CHANNELS.launchBrowser, () =>
    automationWorker.launchBrowser(),
  );
  ipcMain.handle(IPC_CHANNELS.getBrowserStatus, () =>
    automationWorker.getBrowserStatus(),
  );
  ipcMain.handle(IPC_CHANNELS.inspectApplicationUrl, (_event, url: unknown) =>
    typeof url === "string"
      ? automationWorker.inspectUrl(url)
      : Promise.resolve({
          ok: false as const,
          error: {
            code: "INVALID_URL" as const,
            message: "Enter a valid application URL.",
          },
        }),
  );
  ipcMain.handle(IPC_CHANNELS.getCurrentApplicationPageModel, () =>
    automationWorker.getApplicationPageModel(),
  );
  ipcMain.handle(
    IPC_CHANNELS.createCurrentPageFillPlan,
    (_event, request: unknown) =>
      isCreateFillPlanRequestV1(request)
        ? automationWorker.createFillPlan(request)
        : Promise.resolve({
            ok: false as const,
            error: {
              code: "FILL_PLAN_INVALID" as const,
              message:
                "The fill plan request is invalid or exceeds its safe limits.",
            },
          }),
  );
  ipcMain.handle(IPC_CHANNELS.closeBrowser, () =>
    automationWorker.closeBrowser(),
  );
}
