import type { AscentApi, ApplicationMetadataResponse } from "@ascent/shared";

export interface ShellState {
  metadata: ApplicationMetadataResponse;
  mainProcessConnected: boolean;
}

export async function loadShellState(api: AscentApi): Promise<ShellState> {
  const [metadata, health] = await Promise.all([
    api.getApplicationMetadata(),
    api.healthCheck(),
  ]);

  return {
    metadata,
    mainProcessConnected:
      health.ok === true && health.service === "electron-main",
  };
}
