import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type ApplicationMetadataResponse,
  type AscentApi,
  type HealthCheckResponse,
} from "@ascent/shared";

const ascentApi: AscentApi = Object.freeze({
  getApplicationMetadata: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.getApplicationMetadata,
    ) as Promise<ApplicationMetadataResponse>,
  healthCheck: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.healthCheck,
    ) as Promise<HealthCheckResponse>,
});

contextBridge.exposeInMainWorld("ascent", ascentApi);
