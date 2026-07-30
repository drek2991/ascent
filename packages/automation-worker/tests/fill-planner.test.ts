import { describe, expect, it } from "vitest";
import {
  ApplicationTargetRegistry,
  buildApplicationPageModel,
  type RawApplicationControl,
  type RawApplicationFrame,
} from "../src/application-model";
import { createFillPlan } from "../src/fill-planner";

function setup(
  controls: RawApplicationControl[],
  overrides: {
    label?: string;
    required?: boolean;
    identityReliability?: "reliable" | "uncertain";
    pagePurpose?:
      "data-entry" | "review" | "review-submit-boundary" | "unknown";
  } = {},
) {
  let id = 0;
  const raw: RawApplicationFrame = {
    parentIndex: null,
    title: "Application",
    url: "https://jobs.example.test/apply",
    sameOrigin: true,
    accessible: true,
    content: {
      title: "Application",
      forms: [
        {
          accessibleName: "Application",
          sections: [
            {
              title: "Questions",
              description: null,
              questions:
                controls.length > 0
                  ? [
                      {
                        label: overrides.label ?? "Question",
                        description: null,
                        required: overrides.required,
                        controls,
                      },
                    ]
                  : [],
            },
          ],
        },
      ],
      actions:
        overrides.pagePurpose === "review-submit-boundary"
          ? [
              { formIndex: 0, label: "Review", disabled: false },
              { formIndex: 0, label: "Submit application", disabled: false },
            ]
          : [],
      messages: [],
      pagePurpose: overrides.pagePurpose,
    },
  };
  const built = buildApplicationPageModel({
    snapshotId: "snapshot-1",
    pageInstanceId: "page-1",
    applicationViewId: "view-1",
    identityReliability: overrides.identityReliability ?? "reliable",
    requestedUrl: "https://jobs.example.test/apply",
    url: "https://jobs.example.test/apply",
    probableAts: "unknown",
    atsEvidence: [],
    title: "Application",
    capturedAt: "2026-07-29T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    frames: [raw],
    sessionId: "session-1",
    navigationGeneration: 1,
    createTargetId: () => `opaque-${++id}`,
  });
  const registry = new ApplicationTargetRegistry();
  registry.replace(built.targets);
  return {
    model: built.model,
    registry,
    plan: (
      proposedAnswers: Parameters<typeof createFillPlan>[0]["proposedAnswers"],
    ) =>
      createFillPlan({
        planId: "plan-1",
        createdAt: "2026-07-29T12:01:00.000Z",
        sessionId: "session-1",
        pageInstanceId: "page-1",
        applicationViewId: "view-1",
        snapshotId: "snapshot-1",
        workerRevision: 3,
        model: built.model,
        targetRegistry: registry,
        proposedAnswers,
      }),
  };
}
const textControl = (
  overrides: Partial<RawApplicationControl> = {},
): RawApplicationControl => ({
  controlType: "text",
  accessibleName: "Question",
  disabled: false,
  readOnly: false,
  autocomplete: null,
  options: [],
  ...overrides,
});

describe("fill planner V2", () => {
  it("plans one logical composite question with ordered control reviews", () => {
    const fixture = setup(
      [
        textControl({ accessibleName: "Month", semanticPart: "month" }),
        textControl({ accessibleName: "Year", semanticPart: "year" }),
      ],
      { required: true },
    );
    const question = fixture.model.questions[0]!;
    const [month, year] = question.controls;
    const plan = fixture.plan([
      {
        questionId: question.questionId,
        controlAnswers: [
          {
            controlId: month!.controlId,
            answer: { type: "text", value: "01" },
          },
          {
            controlId: year!.controlId,
            answer: { type: "text", value: "2026" },
          },
        ],
      },
    ]);
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0]).toMatchObject({
      disposition: "ready",
      requirementState: "required",
    });
    expect(plan.entries[0]!.controls.map((item) => item.semanticPart)).toEqual([
      "month",
      "year",
    ]);
  });
  it("makes partial composites review-required and missing-required", () => {
    const fixture = setup(
      [
        textControl({ semanticPart: "month" }),
        textControl({ semanticPart: "year" }),
      ],
      { required: true },
    );
    const question = fixture.model.questions[0]!;
    const plan = fixture.plan([
      {
        questionId: question.questionId,
        controlAnswers: [
          {
            controlId: question.controls[0]!.controlId,
            answer: { type: "text", value: "01" },
          },
        ],
      },
    ]);
    expect(plan.entries[0]!.reasonCodes).toContain(
      "COMPOSITE_ANSWER_INCOMPLETE",
    );
    expect(plan.missingRequired[0]!.unresolvedControlIds).toEqual([
      question.controls[1]!.controlId,
    ]);
  });
  it("treats unanswered unspecified requirements as needs-review, not missing", () => {
    const fixture = setup([textControl()]);
    const plan = fixture.plan([]);
    expect(plan.entries[0]).toMatchObject({
      disposition: "needs-review",
      reasonCodes: ["REQUIREMENT_UNSPECIFIED"],
    });
    expect(plan.missingRequired).toEqual([]);
  });
  it("keeps password and protected attempts value-free and blocked", () => {
    const password = setup([textControl({ controlType: "password" })], {
      required: true,
    });
    const question = password.model.questions[0]!;
    const control = question.controls[0]!;
    const plan = password.plan([
      {
        questionId: question.questionId,
        controlAnswers: [
          { controlId: control.controlId, attempt: "prohibited" },
        ],
      },
    ]);
    expect(plan.status).toBe("blocked");
    expect(plan.entries[0]!.controls[0]).toMatchObject({
      disposition: "prohibited",
      review: { text: null },
      reasonCodes: ["PASSWORD_PROTECTED"],
    });
    expect(JSON.stringify(plan)).not.toContain("value");
    const protectedFixture = setup([textControl()], {
      label: "National identification",
      required: true,
    });
    const protectedQuestion = protectedFixture.model.questions[0]!;
    expect(() =>
      protectedFixture.plan([
        {
          questionId: protectedQuestion.questionId,
          controlAnswers: [
            {
              controlId: protectedQuestion.controls[0]!.controlId,
              answer: { type: "text", value: "sentinel" },
            },
          ],
        },
      ]),
    ).toThrowError(expect.objectContaining({ code: "PROTECTED_FIELD" }));
  });
  it("keeps file controls manual-only with no file proposal type", () => {
    const fixture = setup(
      [
        textControl({
          controlType: "file",
          fileUpload: {
            acceptedTypes: [".pdf"],
            multiple: false,
            existingFileState: "absent",
            instructionSummaries: [],
          },
        }),
      ],
      { required: true },
    );
    const question = fixture.model.questions[0]!;
    const control = question.controls[0]!;
    const plan = fixture.plan([
      {
        questionId: question.questionId,
        controlAnswers: [
          { controlId: control.controlId, attempt: "prohibited" },
        ],
      },
    ]);
    expect(plan.entries[0]!.controls[0]).toMatchObject({
      disposition: "manual-only",
      reasonCodes: ["FILE_UPLOAD_UNSUPPORTED"],
    });
    expect(plan.missingRequired[0]).toMatchObject({
      reason: "EXISTING_ANSWER_UNKNOWN",
    });
  });
  it.each([
    [textControl({ disabled: true }), "CONTROL_DISABLED"],
    [textControl({ readOnly: true }), "CONTROL_READ_ONLY"],
    [textControl({ controlType: "rich-text" }), "RICH_TEXT_UNSUPPORTED"],
    [textControl({ controlType: "unknown" }), "CONTROL_KIND_UNSUPPORTED"],
    [
      textControl({ controlType: "combobox", choiceCardinality: "single" }),
      "OPTIONS_UNAVAILABLE",
    ],
    [textControl({ controlType: "radio" }), "CONTROL_SEMANTICS_UNCERTAIN"],
  ] as const)("keeps manual target %# review-only", (rawControl, reason) => {
    const fixture = setup([rawControl], { required: true });
    const question = fixture.model.questions[0]!;
    const plan = fixture.plan([
      {
        questionId: question.questionId,
        controlAnswers: [
          {
            controlId: question.controls[0]!.controlId,
            attempt: "prohibited",
          },
        ],
      },
    ]);
    expect(plan.entries[0]!.controls[0]).toMatchObject({
      disposition: "manual-only",
      reasonCodes: [reason],
      review: { text: null },
    });
    expect(plan.status).toBe("needs-review");
  });
  it("requires reliable identity and rejects stale ownership, answer types, and options", () => {
    const uncertain = setup([textControl()], {
      identityReliability: "uncertain",
    });
    expect(() => uncertain.plan([])).toThrowError(
      expect.objectContaining({ code: "STALE_APPLICATION_VIEW" }),
    );
    const fixture = setup([textControl()]);
    const question = fixture.model.questions[0]!;
    expect(() =>
      fixture.plan([
        {
          questionId: question.questionId,
          controlAnswers: [
            {
              controlId: "fabricated",
              answer: { type: "text", value: "sentinel" },
            },
          ],
        },
      ]),
    ).toThrowError(
      expect.objectContaining({ code: "TARGET_ASSOCIATION_INVALID" }),
    );
    expect(() =>
      fixture.plan([
        {
          questionId: question.questionId,
          controlAnswers: [
            {
              controlId: question.controls[0]!.controlId,
              answer: { type: "boolean", value: true },
            },
          ],
        },
      ]),
    ).toThrowError(
      expect.objectContaining({ code: "ANSWER_TYPE_INCOMPATIBLE" }),
    );

    const choice = setup([
      textControl({
        controlType: "select",
        choiceCardinality: "single",
        options: [{ label: "Alpha", disabled: false }],
      }),
    ]);
    const choiceQuestion = choice.model.questions[0]!;
    expect(() =>
      choice.plan([
        {
          questionId: choiceQuestion.questionId,
          controlAnswers: [
            {
              controlId: choiceQuestion.controls[0]!.controlId,
              answer: { type: "single-option", optionId: "fabricated" },
            },
          ],
        },
      ]),
    ).toThrowError(expect.objectContaining({ code: "OPTION_NOT_FOUND" }));
  });
  it.each([
    ["date", "2026-02-30"],
    ["date", "02/28/2026"],
    ["month", "2026-13"],
    ["time", "25:00"],
    ["number", "not-a-number"],
  ] as const)("rejects structurally invalid %s text", (controlType, value) => {
    const fixture = setup([textControl({ controlType })]);
    const question = fixture.model.questions[0]!;
    expect(() =>
      fixture.plan([
        {
          questionId: question.questionId,
          controlAnswers: [
            {
              controlId: question.controls[0]!.controlId,
              answer: { type: "text", value },
            },
          ],
        },
      ]),
    ).toThrowError(
      expect.objectContaining({ code: "ANSWER_TYPE_INCOMPATIBLE" }),
    );
  });
  it("validates numeric ranges and text length constraints", () => {
    const numeric = setup([
      textControl({
        controlType: "number",
        constraints: { minValue: 1, maxValue: 10 },
      }),
    ]);
    const numericQuestion = numeric.model.questions[0]!;
    expect(() =>
      numeric.plan([
        {
          questionId: numericQuestion.questionId,
          controlAnswers: [
            {
              controlId: numericQuestion.controls[0]!.controlId,
              answer: { type: "text", value: "11" },
            },
          ],
        },
      ]),
    ).toThrowError(
      expect.objectContaining({ code: "ANSWER_TYPE_INCOMPATIBLE" }),
    );

    const bounded = setup([
      textControl({ constraints: { minLength: 2, maxLength: 4 } }),
    ]);
    const boundedQuestion = bounded.model.questions[0]!;
    for (const value of ["x", "12345"])
      expect(() =>
        bounded.plan([
          {
            questionId: boundedQuestion.questionId,
            controlAnswers: [
              {
                controlId: boundedQuestion.controls[0]!.controlId,
                answer: { type: "text", value },
              },
            ],
          },
        ]),
      ).toThrowError(
        expect.objectContaining({ code: "ANSWER_TYPE_INCOMPATIBLE" }),
      );
  });
  it("rejects an unknown question before producing a plan", () => {
    const fixture = setup([textControl()]);
    expect(() =>
      fixture.plan([
        {
          questionId: "fabricated-question",
          controlAnswers: [
            {
              controlId: fixture.model.questions[0]!.controls[0]!.controlId,
              answer: { type: "text", value: "sentinel" },
            },
          ],
        },
      ]),
    ).toThrowError(expect.objectContaining({ code: "TARGET_NOT_FOUND" }));
  });
  it("classifies review-submit and zero-control views as review-required", () => {
    const boundary = setup([], { pagePurpose: "review-submit-boundary" });
    const plan = boundary.plan([]);
    expect(plan.status).toBe("needs-review");
    expect(plan.viewReviewReasons).toEqual(
      expect.arrayContaining([
        "no-answer-bearing-controls",
        "review-page",
        "submission-boundary",
      ]),
    );
  });
  it("respects existing-answer tri-state for required questions", () => {
    const answered = setup([textControl({ hasExistingAnswer: true })], {
      required: true,
    });
    expect(answered.plan([]).missingRequired).toEqual([]);

    const unknown = setup([textControl({ hasExistingAnswer: "unknown" })], {
      required: true,
    });
    expect(unknown.plan([]).missingRequired[0]).toMatchObject({
      reason: "EXISTING_ANSWER_UNKNOWN",
    });
  });
  it("bounds review text without changing the proposed answer input", () => {
    const fixture = setup([textControl()]);
    const question = fixture.model.questions[0]!;
    const value = "x".repeat(501);
    const proposedAnswers = [
      {
        questionId: question.questionId,
        controlAnswers: [
          {
            controlId: question.controls[0]!.controlId,
            answer: { type: "text" as const, value },
          },
        ],
      },
    ];
    const plan = fixture.plan(proposedAnswers);
    expect(plan.entries[0]!.controls[0]!.review).toMatchObject({
      text: "x".repeat(500),
      truncated: true,
    });
    expect(proposedAnswers[0]!.controlAnswers[0]!.answer.value).toBe(value);
  });
  it("forces truncated wording to needs-review", () => {
    const fixture = setup([textControl()]);
    fixture.model.questions[0]!.label = {
      text: "x",
      truncated: true,
      originalLength: 2,
    };
    fixture.model.questions[0]!.truncated = true;
    const q = fixture.model.questions[0]!;
    const plan = fixture.plan([
      {
        questionId: q.questionId,
        controlAnswers: [
          {
            controlId: q.controls[0]!.controlId,
            answer: { type: "text", value: "safe" },
          },
        ],
      },
    ]);
    expect(plan.entries[0]).toMatchObject({ disposition: "needs-review" });
    expect(plan.entries[0]!.reasonCodes).toContain("WORDING_TRUNCATED");
  });
});
