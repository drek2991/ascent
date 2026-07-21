export const IPC_CHANNELS = {
  getApplicationMetadata: "app:get-metadata",
  healthCheck: "app:health-check",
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
}
