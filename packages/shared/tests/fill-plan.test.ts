import { describe, expect, expectTypeOf, it } from "vitest";
import {
  FILL_PLAN_LIMITS,
  FILL_PLAN_VERSION,
  isCreateFillPlanRequestV1,
  isFillPlanV1,
  type FillPlanV1,
  type ProposedAnswerV1,
} from "../src";

function plan(): FillPlanV1 {
  return {
    fillPlanVersion: 1,
    planId: "plan-1",
    createdAt: "2026-07-28T12:00:00.000Z",
    sessionId: "session-1",
    pageInstanceId: "page-1",
    snapshotId: "snapshot-1",
    workerRevision: 3,
    status: "ready",
    entries: [
      {
        planEntryId: "entry-1",
        questionId: "question-1",
        controlId: "control-1",
        questionLabel: "Email",
        controlKind: "email",
        documentOrder: 0,
        proposedAnswerType: "text",
        review: { kind: "text", text: "person@example.test", truncated: false },
        disposition: "ready",
        reasonCodes: ["ANSWER_READY"],
        required: true,
        userReviewRequired: false,
        futureExecutionSupported: true,
      },
    ],
    missingRequired: [],
    counts: {
      ready: 1,
      "needs-review": 0,
      "manual-only": 0,
      prohibited: 0,
      invalid: 0,
    },
    warnings: [],
    truncation: {
      truncated: false,
      omittedPlanEntries: 0,
      omittedMissingRequired: 0,
      omittedWarnings: 0,
    },
  };
}

describe("fill-plan contracts", () => {
  it("uses an independent strict version", () => {
    expect(FILL_PLAN_VERSION).toBe(1);
    expectTypeOf(plan()).toEqualTypeOf<FillPlanV1>();
    expect(isFillPlanV1(plan())).toBe(true);
    expect(isFillPlanV1({ ...plan(), fillPlanVersion: 2 })).toBe(false);
    expect(isFillPlanV1({ ...plan(), protocolVersion: 1 })).toBe(false);
  });

  it("accepts only strict typed proposed answers", () => {
    const proposedAnswers = [
      {
        questionId: "q1",
        controlId: "c1",
        answer: { type: "text", value: "Exact text " },
      },
      {
        questionId: "q2",
        controlId: "c2",
        answer: { type: "boolean", value: true },
      },
      {
        questionId: "q3",
        controlId: "c3",
        answer: { type: "single-option", optionId: "o1" },
      },
      {
        questionId: "q4",
        controlId: "c4",
        answer: { type: "multi-option", optionIds: ["o2", "o3"] },
      },
    ] satisfies ProposedAnswerV1[];
    expect(
      isCreateFillPlanRequestV1({
        fillPlanVersion: 1,
        pageInstanceId: "page",
        snapshotId: "snapshot",
        proposedAnswers,
      }),
    ).toBe(true);
    expect(
      isCreateFillPlanRequestV1({
        fillPlanVersion: 1,
        pageInstanceId: "page",
        snapshotId: "snapshot",
        proposedAnswers: [
          {
            questionId: "q",
            controlId: "c",
            answer: { type: "single-option", value: "raw" },
          },
        ],
      }),
    ).toBe(false);
    expect(
      isCreateFillPlanRequestV1({
        fillPlanVersion: 1,
        pageInstanceId: "page",
        snapshotId: "snapshot",
        proposedAnswers: [
          {
            questionId: "q",
            controlId: "c",
            answer: { type: "multi-option", optionIds: ["o", "o"] },
          },
        ],
      }),
    ).toBe(false);
  });

  it("enforces hard input and output bounds without truncating", () => {
    const proposal = (index: number): ProposedAnswerV1 => ({
      questionId: `q-${index}`,
      controlId: `c-${index}`,
      answer: { type: "text", value: "x" },
    });
    expect(
      isCreateFillPlanRequestV1({
        fillPlanVersion: 1,
        pageInstanceId: "page",
        snapshotId: "snapshot",
        proposedAnswers: Array.from(
          { length: FILL_PLAN_LIMITS.proposedAnswers + 1 },
          (_, index) => proposal(index),
        ),
      }),
    ).toBe(false);
    expect(
      isCreateFillPlanRequestV1({
        fillPlanVersion: 1,
        pageInstanceId: "page",
        snapshotId: "snapshot",
        proposedAnswers: [
          {
            questionId: "q",
            controlId: "c",
            answer: {
              type: "text",
              value: "x".repeat(FILL_PLAN_LIMITS.textAnswerLength + 1),
            },
          },
        ],
      }),
    ).toBe(false);
    const malformed = plan();
    malformed.entries = Array.from(
      { length: FILL_PLAN_LIMITS.planEntries + 1 },
      (_, index) => ({
        ...plan().entries[0]!,
        planEntryId: `entry-${index}`,
        documentOrder: index,
      }),
    );
    malformed.counts.ready = malformed.entries.length;
    expect(isFillPlanV1(malformed)).toBe(false);
  });

  it("accepts safe protected manual-entry missing-required reasons", () => {
    for (const reason of [
      "PASSWORD_MANUAL_ENTRY_REQUIRED",
      "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED",
    ] as const) {
      expect(
        isFillPlanV1({
          ...plan(),
          status: "needs-review",
          entries: [],
          missingRequired: [
            {
              questionId: "question-1",
              controlId: "control-1",
              questionLabel: "Protected question",
              reason,
            },
          ],
          counts: { ...plan().counts, ready: 0 },
        }),
      ).toBe(true);
    }
  });

  it("rejects prohibited entries that expose review data or use a non-blocked status", () => {
    const prohibited = {
      ...plan().entries[0]!,
      controlKind: "password" as const,
      disposition: "prohibited" as const,
      reasonCodes: ["PASSWORD_PROTECTED" as const],
      review: { kind: "none" as const, text: null, truncated: false },
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
    const blocked = {
      ...plan(),
      status: "blocked" as const,
      entries: [prohibited],
      counts: { ...plan().counts, ready: 0, prohibited: 1 },
    };

    expect(isFillPlanV1(blocked)).toBe(true);
    expect(
      isFillPlanV1({
        ...blocked,
        entries: [
          {
            ...prohibited,
            review: {
              kind: "text",
              text: "candidate-secret",
              truncated: false,
            },
          },
        ],
      }),
    ).toBe(false);
    expect(isFillPlanV1({ ...blocked, status: "needs-review" })).toBe(false);
  });

  it("rejects malformed plans and inconsistent counts", () => {
    expect(isFillPlanV1({ ...plan(), secret: "not allowed" })).toBe(false);
    expect(
      isFillPlanV1({ ...plan(), counts: { ...plan().counts, ready: 0 } }),
    ).toBe(false);
    expect(
      isFillPlanV1({
        ...plan(),
        entries: [
          {
            ...plan().entries[0],
            review: { kind: "text", text: "x".repeat(501), truncated: false },
          },
        ],
      }),
    ).toBe(false);
  });
});
