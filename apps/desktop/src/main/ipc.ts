import { app, type IpcMain } from "electron";
import {
  IPC_CHANNELS,
  type ApplicationMetadataResponse,
  type HealthCheckResponse,
} from "@ascent/shared";

export function registerApplicationIpc(ipcMain: IpcMain) {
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
}
