import { describe, expect, it } from "vitest";
import {
  FILL_PLAN_LIMITS,
  FILL_PLAN_VERSION,
  isCreateFillPlanRequestV2,
  isFillPlanV2,
} from "../src";
import { createFillPlanV2 } from "./fixtures/application-v2";

describe("FillPlanV2", () => {
  it("exports version 2 and bounded request limits", () => {
    expect(FILL_PLAN_VERSION).toBe(2);
    expect(FILL_PLAN_LIMITS.controlAnswersPerQuestion).toBe(12);
  });
  it("validates structured composite requests", () => {
    expect(
      isCreateFillPlanRequestV2({
        fillPlanVersion: 2,
        scope: "current-view",
        pageInstanceId: "page-1",
        applicationViewId: "view-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [
          {
            questionId: "question-1",
            controlAnswers: [
              {
                controlId: "month",
                answer: { type: "single-option", optionId: "jan" },
              },
              { controlId: "year", answer: { type: "text", value: "2026" } },
            ],
          },
        ],
      }),
    ).toBe(true);
  });
  it("rejects V1, duplicate, malformed, and value-bearing prohibited attempts", () => {
    expect(
      isCreateFillPlanRequestV2({
        fillPlanVersion: 1,
        pageInstanceId: "page-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [],
      }),
    ).toBe(false);
    expect(
      isCreateFillPlanRequestV2({
        fillPlanVersion: 2,
        scope: "current-view",
        pageInstanceId: "page-1",
        applicationViewId: "view-1",
        snapshotId: "snapshot-1",
        proposedAnswers: [
          {
            questionId: "q",
            controlAnswers: [
              { controlId: "c", answer: { type: "text", value: "safe" } },
              { controlId: "c", attempt: "prohibited" },
            ],
          },
        ],
      }),
    ).toBe(false);
  });
  it("accepts an exact plan and rejects inconsistent counts or unsafe prohibited output", () => {
    expect(isFillPlanV2(createFillPlanV2())).toBe(true);
    expect(
      isFillPlanV2({
        ...createFillPlanV2(),
        counts: { ...createFillPlanV2().counts, ready: 0 },
      }),
    ).toBe(false);
    const blocked = createFillPlanV2();
    blocked.status = "blocked";
    blocked.entries[0]!.disposition = "prohibited";
    blocked.entries[0]!.controls[0]!.disposition = "prohibited";
    blocked.entries[0]!.controls[0]!.review = {
      kind: "none",
      text: null,
      truncated: false,
    };
    blocked.entries[0]!.controls[0]!.reasonCodes = ["PROTECTED_IDENTIFICATION"];
    blocked.entries[0]!.reasonCodes = ["PROTECTED_IDENTIFICATION"];
    blocked.entries[0]!.futureExecutionSupported = false;
    blocked.entries[0]!.userReviewRequired = true;
    blocked.counts = {
      ready: 0,
      "needs-review": 0,
      "manual-only": 0,
      prohibited: 1,
      invalid: 0,
    };
    expect(isFillPlanV2(blocked)).toBe(true);
    blocked.entries[0]!.controls[0]!.review = {
      kind: "text",
      text: "forbidden",
      truncated: false,
    };
    expect(isFillPlanV2(blocked)).toBe(false);
  });
  it("requires zero-control views to remain review-required", () => {
    const zero = createFillPlanV2();
    zero.status = "needs-review";
    zero.entries = [];
    zero.counts.ready = 0;
    zero.viewReviewReasons = ["no-answer-bearing-controls"];
    expect(isFillPlanV2(zero)).toBe(true);
    expect(isFillPlanV2({ ...zero, status: "ready" })).toBe(false);
  });
});
