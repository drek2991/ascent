import type { ApplicationPageModelV2 } from "@ascent/shared";

export const APPLICATION_MODEL_STABILIZATION = {
  overallDeadlineMs: 12_000,
  observationDeadlineMs: 8_000,
  meaningfulMinimumObservationMs: 1_500,
  quietPeriodMs: 500,
  staticEmptyMinimumObservationMs: 3_000,
  pollIntervalMs: 100,
} as const;

export interface ApplicationReadinessSnapshot {
  mutationVersion: number;
  meaningfulStructure: boolean;
  staticDocument: boolean;
}

interface WaitForApplicationStabilityOptions {
  read: () => Promise<ApplicationReadinessSnapshot>;
  now: () => number;
  sleep: (durationMs: number) => Promise<void>;
}

export async function waitForApplicationStability({
  read,
  now,
  sleep,
}: WaitForApplicationStabilityOptions): Promise<
  ApplicationPageModelV2["stabilizationStatus"]
> {
  const startedAt = now();
  let lastMutationAt = startedAt;
  let previousMutationVersion: number | undefined;

  while (true) {
    const snapshot = await read();
    const currentTime = now();
    if (
      previousMutationVersion !== undefined &&
      snapshot.mutationVersion !== previousMutationVersion
    ) {
      lastMutationAt = currentTime;
    }
    previousMutationVersion = snapshot.mutationVersion;

    const observedFor = currentTime - startedAt;
    const quietFor = currentTime - lastMutationAt;
    if (
      snapshot.meaningfulStructure &&
      observedFor >=
        APPLICATION_MODEL_STABILIZATION.meaningfulMinimumObservationMs &&
      quietFor >= APPLICATION_MODEL_STABILIZATION.quietPeriodMs
    ) {
      return "stable";
    }
    if (
      !snapshot.meaningfulStructure &&
      snapshot.staticDocument &&
      observedFor >=
        APPLICATION_MODEL_STABILIZATION.staticEmptyMinimumObservationMs &&
      quietFor >= APPLICATION_MODEL_STABILIZATION.quietPeriodMs
    ) {
      return "stable";
    }
    if (observedFor >= APPLICATION_MODEL_STABILIZATION.observationDeadlineMs) {
      return snapshot.meaningfulStructure ? "timed-out" : "incomplete";
    }

    await sleep(
      Math.min(
        APPLICATION_MODEL_STABILIZATION.pollIntervalMs,
        APPLICATION_MODEL_STABILIZATION.observationDeadlineMs - observedFor,
      ),
    );
  }
}
