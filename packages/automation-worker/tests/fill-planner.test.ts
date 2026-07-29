import { describe, expect, it } from "vitest";
import type { ApplicationControlType, ProposedAnswerV1 } from "@ascent/shared";
import {
  ApplicationTargetRegistry,
  buildApplicationPageModel,
  type RawApplicationControl,
  type RawApplicationQuestion,
} from "../src/application-model";
import { createFillPlan } from "../src/fill-planner";

function control(
  controlType: ApplicationControlType,
  overrides: Partial<RawApplicationControl> = {},
): RawApplicationControl {
  return {
    controlType,
    nativeType: controlType,
    accessibleName: controlType,
    required: false,
    disabled: false,
    readOnly: false,
    autocomplete: null,
    options: [],
    ...overrides,
  };
}

function fixture(questions: RawApplicationQuestion[]) {
  let id = 0;
  const built = buildApplicationPageModel({
    snapshotId: "snapshot-1",
    pageInstanceId: "page-1",
    requestedUrl: "https://example.com/apply",
    url: "https://example.com/apply",
    title: "Application",
    capturedAt: "2026-07-28T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    sessionId: "session-1",
    navigationGeneration: 1,
    createTargetId: () => `target-${++id}`,
    frames: [
      {
        parentIndex: null,
        title: "Application",
        url: "https://example.com/apply",
        sameOrigin: true,
        accessible: true,
        content: {
          title: "Application",
          forms: [],
          ungroupedQuestions: questions,
          actions: [],
          messages: [],
        },
      },
    ],
  });
  const registry = new ApplicationTargetRegistry();
  registry.replace(built.targets);
  const controls = built.model.frames[0]!.ungroupedQuestions.flatMap(
    (question) =>
      question.controls.map((item) => ({ question, control: item })),
  );
  const plan = (
    proposedAnswers: ProposedAnswerV1[],
    overrides: Partial<Parameters<typeof createFillPlan>[0]> = {},
  ) =>
    createFillPlan({
      planId: "plan-1",
      createdAt: "2026-07-28T12:01:00.000Z",
      sessionId: "session-1",
      pageInstanceId: "page-1",
      snapshotId: "snapshot-1",
      workerRevision: 3,
      model: built.model,
      targetRegistry: registry,
      proposedAnswers,
      ...overrides,
    });
  return { ...built, registry, controls, plan };
}

function proposal(
  binding: ReturnType<typeof fixture>["controls"][number],
  answer: ProposedAnswerV1["answer"],
): ProposedAnswerV1 {
  return {
    questionId: binding.question.questionId,
    controlId: binding.control.controlId,
    answer,
  };
}

function question(
  label: string,
  item: RawApplicationControl,
  required = false,
): RawApplicationQuestion {
  return { label, description: null, required, controls: [item] };
}

describe("dry-run fill planner", () => {
  it("accepts compatible text, boolean, and exact option answers in document order", () => {
    const f = fixture([
      question("Email", control("email", { required: true }), true),
      question("Terms", control("checkbox")),
      question(
        "Country",
        control("select", { options: [{ label: "Canada", disabled: false }] }),
      ),
      question(
        "Skills",
        control("checkbox-group", {
          multiple: true,
          options: [{ label: "TypeScript", disabled: false }],
        }),
      ),
    ]);
    const answers = [
      proposal(f.controls[0]!, { type: "text", value: "person@example.test" }),
      proposal(f.controls[1]!, { type: "boolean", value: true }),
      proposal(f.controls[2]!, {
        type: "single-option",
        optionId: f.controls[2]!.control.options[0]!.id,
      }),
      proposal(f.controls[3]!, {
        type: "multi-option",
        optionIds: [f.controls[3]!.control.options[0]!.id],
      }),
    ];
    const plan = f.plan(answers);
    expect(plan.status).toBe("ready");
    expect(plan.entries.map((entry) => entry.disposition)).toEqual([
      "ready",
      "ready",
      "ready",
      "ready",
    ]);
    expect(plan.entries[2]!.review.text).toBe("Canada");
    expect(plan.entries[2]!.review.text).not.toBe(
      f.controls[2]!.control.options[0]!.id,
    );
    expect(plan.missingRequired).toEqual([]);
  });

  it.each([
    ["checkbox", { type: "text", value: "wrong" }],
    ["text", { type: "boolean", value: true }],
    ["date", { type: "text", value: "28/07/2026" }],
    ["month", { type: "text", value: "July 2026" }],
    ["time", { type: "text", value: "25:10" }],
    ["number", { type: "text", value: "not a number" }],
  ] as const)(
    "rejects incompatible or malformed %s answers",
    (kind, answer) => {
      const f = fixture([question("Question", control(kind))]);
      expect(() => f.plan([proposal(f.controls[0]!, answer)])).toThrow();
    },
  );

  it("validates numeric ranges and maximum lengths", () => {
    const f = fixture([
      question(
        "Years",
        control("number", { constraints: { minValue: 2, maxValue: 10 } }),
      ),
      question("Code", control("text", { constraints: { maxLength: 3 } })),
    ]);
    expect(() =>
      f.plan([proposal(f.controls[0]!, { type: "text", value: "11" })]),
    ).toThrow();
    expect(() =>
      f.plan([proposal(f.controls[1]!, { type: "text", value: "four" })]),
    ).toThrow();
  });

  it("rejects stale identity, missing targets, association mismatches, and unknown options", () => {
    const f = fixture([
      question(
        "Choice A",
        control("select", { options: [{ label: "A", disabled: false }] }),
      ),
      question(
        "Choice B",
        control("select", { options: [{ label: "B", disabled: false }] }),
      ),
    ]);
    expect(() => f.plan([], { pageInstanceId: "old-page" })).toThrow();
    expect(() => f.plan([], { snapshotId: "old-snapshot" })).toThrow();
    const missing = proposal(f.controls[0]!, {
      type: "single-option",
      optionId: "missing",
    });
    expect(() => f.plan([missing])).toThrow();
    const mismatch = {
      ...proposal(f.controls[0]!, {
        type: "single-option",
        optionId: f.controls[0]!.control.options[0]!.id,
      }),
      questionId: f.controls[1]!.question.questionId,
    };
    expect(() => f.plan([mismatch])).toThrow();
    f.registry.clear();
    expect(() => f.plan([])).toThrow();
  });

  it("reports unanswered required protected fields for manual completion without blocking", () => {
    const f = fixture([
      question("Password", control("password"), true),
      question("Social Security Number", control("text"), true),
    ]);

    const plan = f.plan([]);

    expect(plan.status).toBe("needs-review");
    expect(plan.entries).toEqual([]);
    expect(plan.counts.prohibited).toBe(0);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "PASSWORD_MANUAL_ENTRY_REQUIRED",
      "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED",
    ]);
  });

  it("keeps optional unanswered protected fields out of entries and ready status", () => {
    const f = fixture([
      question("Optional Password", control("password")),
      question("Optional National ID", control("text")),
    ]);

    const plan = f.plan([]);

    expect(plan.status).toBe("ready");
    expect(plan.entries).toEqual([]);
    expect(plan.missingRequired).toEqual([]);
    expect(plan.counts.prohibited).toBe(0);
  });

  it("blocks supplied protected proposals without serializing their values", () => {
    const f = fixture([
      question("Password", control("password"), true),
      question("Social Security Number", control("text"), true),
    ]);
    const passwordValue = "candidate-secret";
    const identificationValue = "123-45-6789";

    const plan = f.plan([
      proposal(f.controls[0]!, { type: "text", value: passwordValue }),
      proposal(f.controls[1]!, { type: "text", value: identificationValue }),
    ]);

    expect(plan.status).toBe("blocked");
    expect(plan.entries).toMatchObject([
      {
        proposedAnswerType: "text",
        disposition: "prohibited",
        reasonCodes: ["PASSWORD_PROTECTED"],
        futureExecutionSupported: false,
        review: { kind: "none", text: null, truncated: false },
      },
      {
        proposedAnswerType: "text",
        disposition: "prohibited",
        reasonCodes: ["PROTECTED_IDENTIFICATION"],
        futureExecutionSupported: false,
        review: { kind: "none", text: null, truncated: false },
      },
    ]);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "PASSWORD_MANUAL_ENTRY_REQUIRED",
      "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED",
    ]);
    expect(JSON.stringify(plan)).not.toContain(passwordValue);
    expect(JSON.stringify(plan)).not.toContain(identificationValue);
  });

  it("keeps ready proposals ready while required passwords remain manual review", () => {
    const f = fixture([
      question("Email Address", control("email", { required: true }), true),
      question("Password", control("password"), true),
      question("Verify New Password", control("password"), true),
      question("Terms", control("checkbox", { required: true }), true),
    ]);

    const plan = f.plan([
      proposal(f.controls[0]!, {
        type: "text",
        value: "person@example.test",
      }),
      proposal(f.controls[3]!, { type: "boolean", value: true }),
    ]);

    expect(plan.status).toBe("needs-review");
    expect(plan.entries.map((entry) => entry.disposition)).toEqual([
      "ready",
      "ready",
    ]);
    expect(plan.counts).toMatchObject({ ready: 2, prohibited: 0 });
    expect(plan.missingRequired.map((entry) => entry.questionLabel)).toEqual([
      "Password",
      "Verify New Password",
    ]);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "PASSWORD_MANUAL_ENTRY_REQUIRED",
      "PASSWORD_MANUAL_ENTRY_REQUIRED",
    ]);
  });

  it("keeps unknown protected existing-answer state in manual review", () => {
    const f = fixture([question("Password", control("password"), true)]);

    const plan = f.plan([]);

    expect(f.controls[0]!.control.hasExistingAnswer).toBe("unknown");
    expect(plan.status).toBe("needs-review");
    expect(plan.entries).toEqual([]);
    expect(plan.missingRequired).toMatchObject([
      { reason: "PASSWORD_MANUAL_ENTRY_REQUIRED" },
    ]);
  });

  it("prohibits disabled and read-only proposals without exposing their values", () => {
    const f = fixture([
      question(
        "Disabled required",
        control("text", { disabled: true, required: true }),
        true,
      ),
      question(
        "Read-only required",
        control("text", { readOnly: true, required: true }),
        true,
      ),
    ]);
    f.controls.forEach((binding) => {
      binding.control.hasExistingAnswer = false;
      binding.question.hasExistingAnswer = false;
    });
    const disabledValue = "disabled-answer-value";
    const readOnlyValue = "read-only-answer-value";

    const plan = f.plan([
      proposal(f.controls[0]!, { type: "text", value: disabledValue }),
      proposal(f.controls[1]!, { type: "text", value: readOnlyValue }),
    ]);

    expect(plan.status).toBe("blocked");
    expect(plan.entries).toMatchObject([
      {
        disposition: "prohibited",
        reasonCodes: ["CONTROL_DISABLED"],
        futureExecutionSupported: false,
        review: { kind: "none", text: null },
      },
      {
        disposition: "prohibited",
        reasonCodes: ["CONTROL_READ_ONLY"],
        futureExecutionSupported: false,
        review: { kind: "none", text: null },
      },
    ]);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "CONTROL_DISABLED",
      "CONTROL_READ_ONLY",
    ]);
    expect(JSON.stringify(plan)).not.toContain(disabledValue);
    expect(JSON.stringify(plan)).not.toContain(readOnlyValue);
  });

  it("reports required disabled and read-only controls without proposals", () => {
    const f = fixture([
      question(
        "Disabled required",
        control("text", { disabled: true, required: true }),
        true,
      ),
      question(
        "Read-only required",
        control("text", { readOnly: true, required: true }),
        true,
      ),
    ]);
    f.controls.forEach((binding) => {
      binding.control.hasExistingAnswer = false;
      binding.question.hasExistingAnswer = false;
    });

    const plan = f.plan([]);

    expect(plan.status).toBe("needs-review");
    expect(plan.entries).toEqual([]);
    expect(plan.counts.prohibited).toBe(0);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "CONTROL_DISABLED",
      "CONTROL_READ_ONLY",
    ]);
  });

  it("classifies file, rich text, unknown, and optionless comboboxes as manual-only", () => {
    const f = fixture([
      question("Resume", control("file")),
      question("Response", control("rich-text")),
      question("Custom", control("unknown")),
      question("Location", control("combobox")),
    ]);
    const plan = f.plan([]);
    expect(plan.entries.map((entry) => entry.disposition)).toEqual([
      "manual-only",
      "manual-only",
      "manual-only",
      "manual-only",
    ]);
    expect(plan.status).toBe("needs-review");
  });

  it("keeps unanswered required manual-only controls in needs-review", () => {
    const f = fixture([
      question("Resume", control("file", { required: true }), true),
    ]);
    f.controls[0]!.control.hasExistingAnswer = false;
    f.controls[0]!.question.hasExistingAnswer = false;

    const plan = f.plan([]);

    expect(plan.status).toBe("needs-review");
    expect(plan.entries).toMatchObject([
      { disposition: "manual-only", reasonCodes: ["FILE_UPLOAD_UNSUPPORTED"] },
    ]);
    expect(plan.counts.prohibited).toBe(0);
    expect(plan.missingRequired).toMatchObject([
      { reason: "NO_PROPOSED_ANSWER" },
    ]);
  });

  it("reports required controls while respecting existing-answer tri-state", () => {
    const f = fixture([
      question("Required unknown", control("text", { required: true }), true),
      question("Required false", control("text", { required: true }), true),
      question("Optional", control("text"), false),
    ]);
    f.controls[1]!.control.hasExistingAnswer = false;
    f.controls[1]!.question.hasExistingAnswer = false;
    f.controls[2]!.control.hasExistingAnswer = false;
    f.controls[2]!.question.hasExistingAnswer = false;
    const plan = f.plan([]);
    expect(plan.missingRequired.map((entry) => entry.reason)).toEqual([
      "EXISTING_ANSWER_UNKNOWN",
      "NO_PROPOSED_ANSWER",
    ]);
    expect(plan.status).toBe("needs-review");
  });

  it("keeps long answer review bounded while preserving the proposal input", () => {
    const f = fixture([question("Essay", control("textarea"))]);
    const value = "x".repeat(900);
    const answer = proposal(f.controls[0]!, { type: "text", value });
    const plan = f.plan([answer]);
    expect((answer.answer as { value: string }).value).toBe(value);
    expect(plan.entries[0]!.review.text).toHaveLength(500);
    expect(plan.entries[0]!.review.truncated).toBe(true);
  });
});
