import { describe, expect, expectTypeOf, it } from "vitest";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  APPLICATION_PAGE_MODEL_VERSION,
  isApplicationPageModelV1,
  validateApplicationPageModelV1,
  type ApplicationPageModelV1,
} from "../src";

const constraints = () => ({
  minLength: null,
  maxLength: null,
  minValue: null,
  maxValue: null,
  step: null,
  patternPresent: false,
});

function createModel(): ApplicationPageModelV1 {
  return {
    applicationPageModelVersion: APPLICATION_PAGE_MODEL_VERSION,
    snapshotId: "snapshot-1",
    pageInstanceId: "page-instance-1",
    requestedUrl: "https://jobs.example.com/start",
    finalUrl: "https://jobs.example.com/apply",
    url: "https://jobs.example.com/apply",
    title: "Application",
    capturedAt: "2026-07-27T12:00:00.000Z",
    revision: 4,
    stabilizationStatus: "stable",
    probableAts: "unknown",
    atsEvidence: [],
    mainPageSummary: {
      visibleFormCount: 1,
      visibleQuestionCount: 3,
      visibleControlCount: 3,
      visibleActionCount: 2,
    },
    frames: [
      {
        frameId: "frame-main",
        parentFrameId: null,
        title: "Application",
        url: "https://jobs.example.com/apply",
        mainFrame: true,
        sameOrigin: true,
        accessible: true,
        inspected: true,
        warning: null,
        ungroupedQuestions: [
          {
            questionId: "question-page",
            label: "Page-level acknowledgement",
            description: null,
            order: 0,
            required: false,
            disabled: false,
            readOnly: false,
            hasExistingAnswer: "unknown",
            validationState: "unknown",
            constraints: constraints(),
            controls: [
              {
                controlId: "control-page",
                controlType: "checkbox",
                nativeType: "checkbox",
                accessibleName: "Page-level acknowledgement",
                order: 0,
                required: false,
                disabled: false,
                readOnly: false,
                multiple: false,
                hasExistingAnswer: "unknown",
                autocomplete: null,
                constraints: constraints(),
                options: [],
                truncated: false,
              },
            ],
            validationMessages: [],
            truncated: false,
          },
        ],
        truncated: false,
      },
      {
        frameId: "frame-cross-origin",
        parentFrameId: "frame-main",
        title: "Protected content",
        url: null,
        mainFrame: false,
        sameOrigin: false,
        accessible: false,
        inspected: false,
        warning: "Cross-origin frame was not inspected.",
        ungroupedQuestions: [],
        truncated: false,
      },
    ],
    forms: [
      {
        formId: "form-1",
        frameId: "frame-main",
        accessibleName: "Job application",
        order: 0,
        visibleQuestionCount: 2,
        visibleControlCount: 2,
        sections: [
          {
            sectionId: "section-contact",
            title: "Contact information",
            description: null,
            order: 0,
            questions: [
              {
                questionId: "question-email",
                label: "Email address",
                description: "Help text available.",
                order: 0,
                required: true,
                disabled: false,
                readOnly: false,
                hasExistingAnswer: "unknown",
                validationState: "invalid",
                constraints: {
                  ...constraints(),
                  minLength: 3,
                  maxLength: 100,
                  patternPresent: true,
                },
                validationMessages: [
                  {
                    messageId: "validation-email",
                    severity: "error",
                    text: "Validation message available.",
                  },
                ],
                controls: [
                  {
                    controlId: "control-email",
                    controlType: "email",
                    nativeType: "email",
                    accessibleName: "Email address",
                    order: 0,
                    required: true,
                    disabled: false,
                    readOnly: false,
                    multiple: false,
                    hasExistingAnswer: "unknown",
                    autocomplete: "email",
                    constraints: {
                      ...constraints(),
                      minLength: 3,
                      maxLength: 100,
                      patternPresent: true,
                    },
                    options: [],
                    truncated: false,
                  },
                ],
                truncated: false,
              },
              {
                questionId: "question-work-authorization",
                label: "Are you authorized to work in this location?",
                description: null,
                order: 1,
                required: true,
                disabled: false,
                readOnly: false,
                hasExistingAnswer: "unknown",
                validationState: "unknown",
                constraints: constraints(),
                validationMessages: [],
                controls: [
                  {
                    controlId: "control-work-authorization",
                    controlType: "listbox",
                    nativeType: null,
                    accessibleName: "Work authorization",
                    order: 0,
                    required: true,
                    disabled: false,
                    readOnly: false,
                    multiple: false,
                    hasExistingAnswer: "unknown",
                    autocomplete: null,
                    constraints: constraints(),
                    options: [
                      {
                        id: "option-yes",
                        label: "Yes",
                        disabled: false,
                        order: 0,
                      },
                      {
                        id: "option-no",
                        label: "No",
                        disabled: false,
                        order: 1,
                      },
                    ],
                    truncated: false,
                  },
                ],
                truncated: false,
              },
            ],
            truncated: false,
          },
        ],
        truncated: false,
      },
    ],
    actions: [
      {
        actionId: "action-continue",
        frameId: "frame-main",
        formId: "form-1",
        sectionId: "section-contact",
        label: "Save and continue",
        actionType: "save-and-continue",
        order: 0,
        disabled: false,
        dangerous: false,
      },
      {
        actionId: "action-submit",
        frameId: "frame-main",
        formId: "form-1",
        sectionId: null,
        label: "Submit application",
        actionType: "submit",
        order: 1,
        disabled: false,
        dangerous: true,
      },
    ],
    messages: [
      {
        messageId: "message-page",
        frameId: "frame-main",
        severity: "success",
        text: "Page message available.",
      },
    ],
    truncation: {
      truncated: false,
      reasons: [],
      omitted: {
        frames: 0,
        forms: 0,
        sections: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
      },
    },
  };
}

function cloneModel(): Record<string, unknown> {
  return structuredClone(createModel()) as unknown as Record<string, unknown>;
}

function firstQuestion(model: Record<string, unknown>) {
  const forms = model.forms as Array<Record<string, unknown>>;
  const sections = forms[0]!.sections as Array<Record<string, unknown>>;
  return (sections[0]!.questions as Array<Record<string, unknown>>)[0]!;
}

function firstControl(model: Record<string, unknown>) {
  return (firstQuestion(model).controls as Array<Record<string, unknown>>)[0]!;
}

describe("application page model v1", () => {
  it("exports a strict version and conservative limits", () => {
    expect(APPLICATION_PAGE_MODEL_VERSION).toBe(1);
    expect(APPLICATION_PAGE_MODEL_LIMITS).toMatchObject({
      identifierLength: 128,
      urlLength: 2_048,
      textLength: 300,
      nativeTypeLength: 40,
      atsEvidenceLength: 120,
      atsEvidence: 6,
      frames: 20,
      forms: 20,
      sections: 50,
      questions: 250,
      controls: 300,
      optionsPerGroup: 100,
      options: 500,
      actions: 50,
      pageMessages: 50,
      validationMessagesPerQuestion: 10,
      truncationReasons: 8,
    });
    expectTypeOf(createModel()).toEqualTypeOf<ApplicationPageModelV1>();
  });

  it("accepts each exact stabilization status", () => {
    for (const stabilizationStatus of [
      "stable",
      "timed-out",
      "incomplete",
    ] as const) {
      const model = createModel();
      model.stabilizationStatus = stabilizationStatus;
      expect(isApplicationPageModelV1(model)).toBe(true);
      expect(validateApplicationPageModelV1(model)).toEqual({
        ok: true,
        model,
      });
    }
  });

  it("rejects missing and invalid stabilization statuses", () => {
    const missing = cloneModel();
    delete missing.stabilizationStatus;
    expect(isApplicationPageModelV1(missing)).toBe(false);

    for (const stabilizationStatus of ["timeout", "Stable", "unknown", null]) {
      const invalid = cloneModel();
      invalid.stabilizationStatus = stabilizationStatus;
      expect(isApplicationPageModelV1(invalid)).toBe(false);
    }
  });

  it("keeps stabilization status independent of truncation", () => {
    for (const stabilizationStatus of [
      "stable",
      "timed-out",
      "incomplete",
    ] as const) {
      const complete = cloneModel();
      complete.stabilizationStatus = stabilizationStatus;
      expect(isApplicationPageModelV1(complete)).toBe(true);

      const truncated = cloneModel();
      truncated.stabilizationStatus = stabilizationStatus;
      truncated.truncation = {
        truncated: true,
        reasons: ["actions"],
        omitted: {
          frames: 0,
          forms: 0,
          sections: 0,
          questions: 0,
          controls: 0,
          options: 0,
          actions: 1,
          messages: 0,
        },
      };
      expect(isApplicationPageModelV1(truncated)).toBe(true);
    }
  });

  it("rejects unsupported versions and unknown or missing recursive fields", () => {
    const unsupported = cloneModel();
    unsupported.applicationPageModelVersion = 2;
    expect(isApplicationPageModelV1(unsupported)).toBe(false);

    const extra = cloneModel();
    firstControl(extra).value = "private";
    expect(isApplicationPageModelV1(extra)).toBe(false);

    const missing = cloneModel();
    delete firstQuestion(missing).validationState;
    expect(isApplicationPageModelV1(missing)).toBe(false);
  });

  it("requires sanitized requested, final, compatibility, and frame URLs", () => {
    for (const field of ["requestedUrl", "finalUrl", "url"] as const) {
      for (const url of [
        "https://person:secret@jobs.example.com/apply",
        "https://jobs.example.com/apply?token=secret",
        "https://jobs.example.com/apply#private",
        "file:///Users/person/application.html",
      ]) {
        const model = cloneModel();
        model[field] = url;
        expect(isApplicationPageModelV1(model)).toBe(false);
      }
    }
    const mismatched = cloneModel();
    mismatched.url = "https://jobs.example.com/other";
    expect(isApplicationPageModelV1(mismatched)).toBe(false);
  });

  it("bounds probable ATS evidence without accepting arbitrary ATS values", () => {
    const invalidAts = cloneModel();
    invalidAts.probableAts = "custom-ats";
    expect(isApplicationPageModelV1(invalidAts)).toBe(false);

    const tooMuchEvidence = cloneModel();
    tooMuchEvidence.atsEvidence = Array.from(
      { length: APPLICATION_PAGE_MODEL_LIMITS.atsEvidence + 1 },
      (_, index) => `Evidence ${index}`,
    );
    expect(isApplicationPageModelV1(tooMuchEvidence)).toBe(false);

    const longEvidence = cloneModel();
    longEvidence.atsEvidence = [
      "x".repeat(APPLICATION_PAGE_MODEL_LIMITS.atsEvidenceLength + 1),
    ];
    expect(isApplicationPageModelV1(longEvidence)).toBe(false);
  });

  it("rejects duplicate identifiers, broken references, and invalid associations", () => {
    const duplicate = cloneModel();
    firstQuestion(duplicate).questionId = "frame-main";
    expect(isApplicationPageModelV1(duplicate)).toBe(false);

    const brokenFrame = cloneModel();
    const forms = brokenFrame.forms as Array<Record<string, unknown>>;
    forms[0]!.frameId = "missing-frame";
    expect(isApplicationPageModelV1(brokenFrame)).toBe(false);

    const brokenSection = cloneModel();
    const actions = brokenSection.actions as Array<Record<string, unknown>>;
    actions[0]!.sectionId = "missing-section";
    expect(isApplicationPageModelV1(brokenSection)).toBe(false);

    const noForm = cloneModel();
    const noFormActions = noForm.actions as Array<Record<string, unknown>>;
    noFormActions[0]!.formId = null;
    expect(isApplicationPageModelV1(noForm)).toBe(false);
  });

  it("requires one main root frame and valid acyclic parent references", () => {
    const twoMainFrames = cloneModel();
    const frames = twoMainFrames.frames as Array<Record<string, unknown>>;
    frames[1]!.mainFrame = true;
    expect(isApplicationPageModelV1(twoMainFrames)).toBe(false);

    const missingParent = cloneModel();
    const missingFrames = missingParent.frames as Array<
      Record<string, unknown>
    >;
    missingFrames[1]!.parentFrameId = "missing-frame";
    expect(isApplicationPageModelV1(missingParent)).toBe(false);

    const inspectedCrossOrigin = cloneModel();
    const crossFrames = inspectedCrossOrigin.frames as Array<
      Record<string, unknown>
    >;
    crossFrames[1]!.inspected = true;
    expect(isApplicationPageModelV1(inspectedCrossOrigin)).toBe(false);
  });

  it("keeps options and answer state metadata-only", () => {
    for (const disclosure of [
      { selected: true },
      { checked: true },
      { selectedLabel: "Synthetic answer" },
      { value: "Synthetic answer" },
    ]) {
      const model = cloneModel();
      const forms = model.forms as Array<Record<string, unknown>>;
      const sections = forms[0]!.sections as Array<Record<string, unknown>>;
      const questions = sections[0]!.questions as Array<
        Record<string, unknown>
      >;
      const controls = questions[1]!.controls as Array<Record<string, unknown>>;
      const options = controls[0]!.options as Array<Record<string, unknown>>;
      Object.assign(options[0]!, disclosure);
      expect(isApplicationPageModelV1(model)).toBe(false);
    }

    const invalidExistingAnswer = cloneModel();
    firstControl(invalidExistingAnswer).hasExistingAnswer = "yes";
    expect(isApplicationPageModelV1(invalidExistingAnswer)).toBe(false);
  });

  it("rejects button-like controls inside questions", () => {
    const formQuestion = cloneModel();
    firstControl(formQuestion).controlType = "button-like";
    expect(isApplicationPageModelV1(formQuestion)).toBe(false);

    const ungroupedQuestion = cloneModel();
    const frames = ungroupedQuestion.frames as Array<Record<string, unknown>>;
    const questions = frames[0]!.ungroupedQuestions as Array<
      Record<string, unknown>
    >;
    const controls = questions[0]!.controls as Array<Record<string, unknown>>;
    controls[0]!.controlType = "button-like";
    expect(isApplicationPageModelV1(ungroupedQuestion)).toBe(false);
  });

  it("accepts expanded controls, actions, severities, and validation states", () => {
    for (const controlType of ["password", "listbox", "spinbutton"] as const) {
      const model = cloneModel();
      const control = firstControl(model);
      control.controlType = controlType;
      control.nativeType = controlType === "password" ? "password" : null;
      control.options =
        controlType === "listbox"
          ? [
              {
                id: `option-${controlType}`,
                label: "Synthetic option",
                disabled: false,
                order: 0,
              },
            ]
          : [];
      expect(isApplicationPageModelV1(model)).toBe(true);
    }

    const actionKinds = [
      "continue",
      "back",
      "save",
      "save-and-continue",
      "review",
      "submit",
      "cancel",
      "add-another",
      "remove",
      "upload",
      "sign-in",
      "create-account",
      "unknown",
    ] as const;
    for (const actionType of actionKinds) {
      const model = cloneModel();
      const actions = model.actions as Array<Record<string, unknown>>;
      actions[0]!.actionType = actionType;
      actions[0]!.dangerous = actionType === "submit";
      expect(isApplicationPageModelV1(model)).toBe(true);
    }

    for (const severity of ["info", "warning", "error", "success", "unknown"]) {
      const model = cloneModel();
      const messages = model.messages as Array<Record<string, unknown>>;
      messages[0]!.severity = severity;
      expect(isApplicationPageModelV1(model)).toBe(true);
    }
  });

  it("enforces dangerous submit, contiguous order, safe constraints, and counts", () => {
    const unsafeSubmit = cloneModel();
    const unsafeActions = unsafeSubmit.actions as Array<
      Record<string, unknown>
    >;
    unsafeActions[1]!.dangerous = false;
    expect(isApplicationPageModelV1(unsafeSubmit)).toBe(false);

    const badOrder = cloneModel();
    firstControl(badOrder).order = 2;
    expect(isApplicationPageModelV1(badOrder)).toBe(false);

    const badConstraints = cloneModel();
    const controlConstraints = firstControl(badConstraints)
      .constraints as Record<string, unknown>;
    controlConstraints.minLength = 10;
    controlConstraints.maxLength = 2;
    expect(isApplicationPageModelV1(badConstraints)).toBe(false);

    const badSummary = cloneModel();
    const summary = badSummary.mainPageSummary as Record<string, unknown>;
    summary.visibleQuestionCount = 2;
    expect(isApplicationPageModelV1(badSummary)).toBe(false);

    const badFormCounts = cloneModel();
    const forms = badFormCounts.forms as Array<Record<string, unknown>>;
    forms[0]!.visibleControlCount = 1;
    expect(isApplicationPageModelV1(badFormCounts)).toBe(false);
  });

  it("enforces collection, native type, and recursive truncation bounds", () => {
    const longNativeType = cloneModel();
    firstControl(longNativeType).nativeType = "x".repeat(
      APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength + 1,
    );
    expect(isApplicationPageModelV1(longNativeType)).toBe(false);

    const tooManyMessages = cloneModel();
    firstQuestion(tooManyMessages).validationMessages = Array.from(
      {
        length: APPLICATION_PAGE_MODEL_LIMITS.validationMessagesPerQuestion + 1,
      },
      (_, index) => ({
        messageId: `validation-${index}`,
        severity: "error",
        text: "Validation message available.",
      }),
    );
    expect(isApplicationPageModelV1(tooManyMessages)).toBe(false);

    const childOnly = cloneModel();
    firstControl(childOnly).truncated = true;
    expect(isApplicationPageModelV1(childOnly)).toBe(false);

    const consistent = cloneModel();
    const forms = consistent.forms as Array<Record<string, unknown>>;
    const sections = forms[0]!.sections as Array<Record<string, unknown>>;
    const questions = sections[0]!.questions as Array<Record<string, unknown>>;
    const controls = questions[1]!.controls as Array<Record<string, unknown>>;
    controls[0]!.truncated = true;
    questions[1]!.truncated = true;
    sections[0]!.truncated = true;
    forms[0]!.truncated = true;
    consistent.truncation = {
      truncated: true,
      reasons: ["options"],
      omitted: {
        frames: 0,
        forms: 0,
        sections: 0,
        questions: 0,
        controls: 0,
        options: 1,
        actions: 0,
        messages: 0,
      },
    };
    expect(isApplicationPageModelV1(consistent)).toBe(true);
  });

  it("returns one sanitized validation error", () => {
    expect(validateApplicationPageModelV1({ personalValue: "secret" })).toEqual(
      {
        ok: false,
        error: {
          code: "PAGE_MODEL_INVALID",
          message: "The application page model does not match version 1.",
        },
      },
    );
  });
});
