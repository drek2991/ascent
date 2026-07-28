import { describe, expect, it } from "vitest";
import {
  APPLICATION_MODEL_STABILIZATION,
  waitForApplicationStability,
  type ApplicationReadinessSnapshot,
} from "../src/application-stabilization";

function lifecycle(
  readAt: (time: number) => ApplicationReadinessSnapshot,
  sampledAt: number[],
) {
  let time = 0;
  return waitForApplicationStability({
    read: async () => {
      sampledAt.push(time);
      return readAt(time);
    },
    now: () => time,
    sleep: async (duration) => {
      time += duration;
    },
  });
}

describe("application model stabilization", () => {
  it("does not declare a hydrating shell stable before observation and quiet periods", async () => {
    const sampledAt: number[] = [];
    await expect(
      lifecycle(
        (time) => ({
          mutationVersion: time >= 1_200 ? 1 : 0,
          meaningfulStructure: time >= 1_200,
          staticDocument: false,
        }),
        sampledAt,
      ),
    ).resolves.toBe("stable");

    expect(sampledAt.at(-1)).toBe(1_700);
    expect(sampledAt).not.toContain(75);
  });

  it("resets the quiet period after every relevant mutation", async () => {
    const sampledAt: number[] = [];
    await expect(
      lifecycle(
        (time) => ({
          mutationVersion: time < 1_400 ? 0 : time < 1_800 ? 1 : 2,
          meaningfulStructure: true,
          staticDocument: false,
        }),
        sampledAt,
      ),
    ).resolves.toBe("stable");

    expect(sampledAt.at(-1)).toBe(2_300);
  });

  it("returns timed-out for meaningful structure that never becomes quiet", async () => {
    const sampledAt: number[] = [];
    await expect(
      lifecycle(
        (time) => ({
          mutationVersion: Math.floor(time / 100),
          meaningfulStructure: true,
          staticDocument: false,
        }),
        sampledAt,
      ),
    ).resolves.toBe("timed-out");

    expect(sampledAt.at(-1)).toBe(
      APPLICATION_MODEL_STABILIZATION.observationDeadlineMs,
    );
  });

  it("returns incomplete for an apparent shell at the hard deadline", async () => {
    const sampledAt: number[] = [];
    await expect(
      lifecycle(
        () => ({
          mutationVersion: 0,
          meaningfulStructure: false,
          staticDocument: false,
        }),
        sampledAt,
      ),
    ).resolves.toBe("incomplete");

    expect(sampledAt.at(-1)).toBe(
      APPLICATION_MODEL_STABILIZATION.observationDeadlineMs,
    );
  });

  it("allows a genuinely static empty document to become stable", async () => {
    const sampledAt: number[] = [];
    await expect(
      lifecycle(
        () => ({
          mutationVersion: 0,
          meaningfulStructure: false,
          staticDocument: true,
        }),
        sampledAt,
      ),
    ).resolves.toBe("stable");

    expect(sampledAt.at(-1)).toBe(
      APPLICATION_MODEL_STABILIZATION.staticEmptyMinimumObservationMs,
    );
  });
});
