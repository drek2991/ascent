import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  type ApplicationMetadataResponse,
  type ApplicationPageModelV1,
  type AscentApi,
  type AutomationOperationResult,
  type AutomationSessionStatus,
  type AutomationWorkerStatus,
  type BrowserCloseResult,
  type BrowserLaunchResult,
  type BrowserStatusResult,
  type CreateFillPlanRequestV1,
  type FillPlanV1,
  type HealthCheckResponse,
  type PageInspectionSnapshot,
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
  launchBrowser: () =>
    ipcRenderer.invoke(IPC_CHANNELS.launchBrowser) as Promise<
      AutomationOperationResult<BrowserLaunchResult>
    >,
  getBrowserStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getBrowserStatus) as Promise<
      AutomationOperationResult<BrowserStatusResult>
    >,
  inspectApplicationUrl: (url: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.inspectApplicationUrl, url) as Promise<
      AutomationOperationResult<PageInspectionSnapshot>
    >,
  getCurrentApplicationPageModel: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getCurrentApplicationPageModel) as Promise<
      AutomationOperationResult<ApplicationPageModelV1>
    >,
  refreshCurrentApplicationPageModel: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getCurrentApplicationPageModel) as Promise<
      AutomationOperationResult<ApplicationPageModelV1>
    >,
  createCurrentPageFillPlan: (request: CreateFillPlanRequestV1) =>
    ipcRenderer.invoke(
      IPC_CHANNELS.createCurrentPageFillPlan,
      request,
    ) as Promise<AutomationOperationResult<FillPlanV1>>,
  closeBrowser: () =>
    ipcRenderer.invoke(IPC_CHANNELS.closeBrowser) as Promise<
      AutomationOperationResult<BrowserCloseResult>
    >,
});

contextBridge.exposeInMainWorld("ascent", ascentApi);
