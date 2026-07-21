import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type ApplicationMetadataResponse,
  type AscentApi,
  type AutomationOperationResult,
  type AutomationSessionStatus,
  type AutomationWorkerStatus,
  type HealthCheckResponse,
  type SessionCloseResult,
  type SessionInitializeResult,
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
  startAutomationWorker: () =>
    ipcRenderer.invoke(IPC_CHANNELS.startAutomationWorker) as Promise<
      AutomationOperationResult<AutomationWorkerStatus>
    >,
  stopAutomationWorker: () =>
    ipcRenderer.invoke(IPC_CHANNELS.stopAutomationWorker) as Promise<
      AutomationOperationResult<AutomationWorkerStatus>
    >,
  getAutomationWorkerStatus: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.getAutomationWorkerStatus,
    ) as Promise<AutomationWorkerStatus>,
  initializeAutomationSession: () =>
    ipcRenderer.invoke(IPC_CHANNELS.initializeAutomationSession) as Promise<
      AutomationOperationResult<SessionInitializeResult>
    >,
  getAutomationSessionStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getAutomationSessionStatus) as Promise<
      AutomationOperationResult<AutomationSessionStatus>
    >,
  closeAutomationSession: () =>
    ipcRenderer.invoke(IPC_CHANNELS.closeAutomationSession) as Promise<
      AutomationOperationResult<SessionCloseResult>
    >,
});

contextBridge.exposeInMainWorld("ascent", ascentApi);
