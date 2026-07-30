import type { ApplicationPageModelV2 } from "./application-page-model";
import type { CreateFillPlanRequestV2, FillPlanV2 } from "./fill-plan";
import type {
  AutomationOperationResult,
  AutomationSessionStatus,
  AutomationWorkerStatus,
  BrowserCloseResult,
  BrowserLaunchResult,
  BrowserStatusResult,
  PageInspectionSnapshot,
  SessionCloseResult,
  SessionInitializeResult,
} from "./automation-protocol";

export const IPC_CHANNELS = {
  getApplicationMetadata: "app:get-metadata",
  healthCheck: "app:health-check",
  startAutomationWorker: "automation:start-worker",
  stopAutomationWorker: "automation:stop-worker",
  getAutomationWorkerStatus: "automation:get-worker-status",
  initializeAutomationSession: "automation:initialize-session",
  getAutomationSessionStatus: "automation:get-session-status",
  closeAutomationSession: "automation:close-session",
  launchBrowser: "automation:launch-browser",
  getBrowserStatus: "automation:get-browser-status",
  inspectApplicationUrl: "automation:inspect-url",
  getCurrentApplicationPageModel: "automation:get-application-page-model",
  createCurrentPageFillPlan: "automation:create-current-page-fill-plan",
  closeBrowser: "automation:close-browser",
} as const;

export type AllowedIpcChannel =
  (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
export type ApplicationMetadataRequest = Readonly<Record<string, never>>;
export interface ApplicationMetadataResponse {
  name: string;
  version: string;
  scope: "Job Auto-Applier MVP";
}
export type HealthCheckRequest = Readonly<Record<string, never>>;
export interface HealthCheckResponse {
  ok: true;
  service: "electron-main";
}

export interface AscentApi {
  getApplicationMetadata(
    request?: ApplicationMetadataRequest,
  ): Promise<ApplicationMetadataResponse>;
  healthCheck(request?: HealthCheckRequest): Promise<HealthCheckResponse>;
  startAutomationWorker(): Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  >;
  stopAutomationWorker(): Promise<
    AutomationOperationResult<AutomationWorkerStatus>
  >;
  getAutomationWorkerStatus(): Promise<AutomationWorkerStatus>;
  initializeAutomationSession(): Promise<
    AutomationOperationResult<SessionInitializeResult>
  >;
  getAutomationSessionStatus(): Promise<
    AutomationOperationResult<AutomationSessionStatus>
  >;
  closeAutomationSession(): Promise<
    AutomationOperationResult<SessionCloseResult>
  >;
  launchBrowser(): Promise<AutomationOperationResult<BrowserLaunchResult>>;
  getBrowserStatus(): Promise<AutomationOperationResult<BrowserStatusResult>>;
  inspectApplicationUrl(
    url: string,
  ): Promise<AutomationOperationResult<PageInspectionSnapshot>>;
  getCurrentApplicationPageModel(): Promise<
    AutomationOperationResult<ApplicationPageModelV2>
  >;
  refreshCurrentApplicationPageModel(): Promise<
    AutomationOperationResult<ApplicationPageModelV2>
  >;
  createCurrentPageFillPlan(
    request: CreateFillPlanRequestV2,
  ): Promise<AutomationOperationResult<FillPlanV2>>;
  closeBrowser(): Promise<AutomationOperationResult<BrowserCloseResult>>;
}
