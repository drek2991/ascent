import { describe, expect, expectTypeOf, it } from "vitest";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  APPLICATION_PAGE_MODEL_VERSION,
  isApplicationPageModelV2,
  validateApplicationPageModelV2,
  type ApplicationPageModelV2,
} from "../src/application-page-model";

const text = (value: string) => ({
  text: value,
  truncated: false,
  originalLength: value.length,
});

export function createApplicationPageModelV2(): ApplicationPageModelV2 {
  return {
    applicationPageModelVersion: 2,
    scope: "current-view",
    pageInstanceId: "page-1",
    applicationViewId: "view-1",
    identityReliability: "reliable",
    snapshotId: "snapshot-1",
    requestedUrl: "https://jobs.example.test/start",
    finalUrl: "https://jobs.example.test/apply",
    title: text("Application"),
    capturedAt: "2026-07-29T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    probableAts: "workday",
    atsEvidence: ["hostname match"],
    pagePurpose: "data-entry",
    pagePurposeEvidence: [
      { ruleId: "answer-controls-observed", source: "generic" },
    ],
    summary: {
      forms: 1,
      sections: 1,
      repeatableCollections: 0,
      repeatableRecords: 0,
      questions: 1,
      controls: 1,
      actions: 1,
      requiredQuestions: 1,
      optionalQuestions: 0,
      unspecifiedQuestions: 0,
    },
    frames: [
      {
        frameId: "frame-1",
        parentFrameId: null,
        title: text("Application"),
        url: "https://jobs.example.test/apply",
        mainFrame: true,
        sameOrigin: true,
        accessible: true,
        inspected: true,
        warning: null,
        truncated: false,
      },
    ],
    forms: [
      {
        formId: "form-1",
        frameId: "frame-1",
        label: text("Application form"),
        order: 0,
        structureEvidence: [{ ruleId: "native-form", source: "generic" }],
        truncated: false,
      },
    ],
    sections: [
      {
        sectionId: "section-1",
        frameId: "frame-1",
        formId: "form-1",
        parentSectionId: null,
        title: text("Contact"),
        description: null,
        order: 0,
        documentOrder: 0,
        questionIds: ["question-1"],
        collectionIds: [],
        structureEvidence: [{ ruleId: "native-fieldset", source: "generic" }],
        truncated: false,
      },
    ],
    repeatableCollections: [],
    repeatableRecords: [],
    questions: [
      {
        questionId: "question-1",
        frameId: "frame-1",
        formId: "form-1",
        sectionId: "section-1",
        recordId: null,
        label: text("Email address"),
        description: null,
        order: 0,
        documentOrder: 0,
        composition: "single-control",
        requirementState: "required",
        requirementEvidence: [
          {
            ruleId: "native-required",
            category: "native-attribute",
            source: "generic",
          },
        ],
        choiceCardinality: null,
        answerPolicy: {
          policy: "deterministic-profile",
          evidence: [
            { ruleId: "profile-contact", category: "label", source: "generic" },
          ],
        },
        disabled: false,
        readOnly: false,
        hasExistingAnswer: "unknown",
        validationState: "unknown",
        controls: [
          {
            controlId: "control-1",
            controlType: "email",
            nativeType: "email",
            accessibleName: text("Email address"),
            order: 0,
            semanticPart: null,
            interactionMode: "native",
            requirementState: "required",
            requirementEvidence: [
              {
                ruleId: "native-required",
                category: "native-attribute",
                source: "generic",
              },
            ],
            disabled: false,
            readOnly: false,
            hasExistingAnswer: "unknown",
            autocomplete: "email",
            constraints: {
              minLength: null,
              maxLength: 200,
              minValue: null,
              maxValue: null,
              step: null,
              patternPresent: false,
            },
            choiceCardinality: null,
            options: [],
            fileUpload: null,
            truncated: false,
          },
        ],
        validationMessages: [],
        truncated: false,
      },
    ],
    actions: [
      {
        actionId: "action-1",
        frameId: "frame-1",
        formId: "form-1",
        sectionId: null,
        questionId: null,
        controlId: null,
        collectionId: null,
        recordId: null,
        label: text("Save and continue"),
        actionKind: "save-and-continue",
        order: 0,
        disabled: false,
        dangerous: false,
        truncated: false,
      },
    ],
    messages: [],
    truncation: {
      truncated: false,
      reasons: [],
      omitted: {
        frames: 0,
        forms: 0,
        sections: 0,
        repeatableCollections: 0,
        repeatableRecords: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
        evidence: 0,
      },
      identityAffected: false,
    },
  };
}

describe("ApplicationPageModelV2", () => {
  it("exports the approved version and limits", () => {
    expect(APPLICATION_PAGE_MODEL_VERSION).toBe(2);
    expect(APPLICATION_PAGE_MODEL_LIMITS).toMatchObject({
      identifierLength: 128,
      urlLength: 2_048,
      questionLabelLength: 4_096,
      optionLabelLength: 1_024,
      identityProjectionBytes: 128_000,
      frames: 20,
      forms: 20,
      sections: 75,
      questions: 250,
      controls: 300,
      options: 500,
      actions: 75,
      pageMessages: 50,
      validationMessagesPerQuestion: 10,
    });
    expectTypeOf(
      createApplicationPageModelV2(),
    ).toEqualTypeOf<ApplicationPageModelV2>();
  });
  it("accepts an exact reference-valid V2 model", () => {
    const model = createApplicationPageModelV2();
    expect(isApplicationPageModelV2(model)).toBe(true);
    expect(validateApplicationPageModelV2(model)).toEqual({ ok: true, model });
    for (const stabilizationStatus of [
      "stable",
      "timed-out",
      "incomplete",
    ] as const) {
      const variant = structuredClone(model);
      variant.stabilizationStatus = stabilizationStatus;
      expect(isApplicationPageModelV2(variant)).toBe(true);
    }
  });
  it("rejects historical V1-shaped and extra-key payloads", () => {
    expect(
      isApplicationPageModelV2({
        applicationPageModelVersion: 1,
        snapshotId: "old",
        url: "https://example.test",
      }),
    ).toBe(false);
    expect(
      isApplicationPageModelV2({
        ...createApplicationPageModelV2(),
        personalValue: "forbidden",
      }),
    ).toBe(false);
    const missing = structuredClone(
      createApplicationPageModelV2(),
    ) as unknown as Record<string, unknown>;
    delete missing.stabilizationStatus;
    expect(isApplicationPageModelV2(missing)).toBe(false);
    for (const stabilizationStatus of ["timeout", "Stable", "unknown", null])
      expect(
        isApplicationPageModelV2({
          ...createApplicationPageModelV2(),
          stabilizationStatus,
        }),
      ).toBe(false);
  });
  it("rejects broken references and globally duplicate IDs", () => {
    const broken = structuredClone(createApplicationPageModelV2());
    broken.questions[0]!.sectionId = "missing";
    expect(isApplicationPageModelV2(broken)).toBe(false);
    const duplicate = structuredClone(createApplicationPageModelV2());
    duplicate.actions[0]!.actionId = "control-1";
    expect(isApplicationPageModelV2(duplicate)).toBe(false);
    const twoRoots = structuredClone(createApplicationPageModelV2());
    twoRoots.frames.push({
      ...structuredClone(twoRoots.frames[0]!),
      frameId: "frame-2",
      mainFrame: true,
    });
    expect(isApplicationPageModelV2(twoRoots)).toBe(false);
    const missingParent = structuredClone(twoRoots);
    missingParent.frames[1]!.mainFrame = false;
    missingParent.frames[1]!.parentFrameId = "missing-frame";
    expect(isApplicationPageModelV2(missingParent)).toBe(false);
    const inspectedCrossOrigin = structuredClone(twoRoots);
    inspectedCrossOrigin.frames[0]!.mainFrame = true;
    inspectedCrossOrigin.frames[1]!.mainFrame = false;
    inspectedCrossOrigin.frames[1]!.parentFrameId = "frame-1";
    inspectedCrossOrigin.frames[1]!.sameOrigin = false;
    inspectedCrossOrigin.frames[1]!.accessible = false;
    inspectedCrossOrigin.frames[1]!.inspected = true;
    expect(isApplicationPageModelV2(inspectedCrossOrigin)).toBe(false);
  });
  it("requires sanitized URLs and bounded ATS evidence", () => {
    for (const field of ["requestedUrl", "finalUrl"] as const)
      for (const url of [
        "https://person:secret@jobs.example.test/apply",
        "https://jobs.example.test/apply?token=secret",
        "https://jobs.example.test/apply#private",
        "file:///Users/example/application.html",
      ])
        expect(
          isApplicationPageModelV2({
            ...createApplicationPageModelV2(),
            [field]: url,
          }),
        ).toBe(false);
    expect(
      isApplicationPageModelV2({
        ...createApplicationPageModelV2(),
        probableAts: "custom-ats",
      }),
    ).toBe(false);
    expect(
      isApplicationPageModelV2({
        ...createApplicationPageModelV2(),
        atsEvidence: Array.from({ length: 7 }, (_, index) => `e${index}`),
      }),
    ).toBe(false);
    expect(
      isApplicationPageModelV2({
        ...createApplicationPageModelV2(),
        atsEvidence: ["x".repeat(121)],
      }),
    ).toBe(false);
  });
  it("preserves 4096-character questions and visibly marks overflow", () => {
    const complete = createApplicationPageModelV2();
    complete.questions[0]!.label = text("L".repeat(4_096));
    expect(isApplicationPageModelV2(complete)).toBe(true);
    const truncated = createApplicationPageModelV2();
    truncated.questions[0]!.label = {
      text: "L".repeat(4_096),
      truncated: true,
      originalLength: 4_097,
    };
    truncated.questions[0]!.truncated = true;
    expect(isApplicationPageModelV2(truncated)).toBe(true);
    const dishonest = structuredClone(truncated);
    dishonest.questions[0]!.label.originalLength = 4_096;
    expect(isApplicationPageModelV2(dishonest)).toBe(false);
  });
  it("enforces metadata-only options, constraints, order, and summary counts", () => {
    for (const disclosure of [
      { selected: true },
      { checked: true },
      { value: "Synthetic answer" },
    ]) {
      const model = structuredClone(createApplicationPageModelV2());
      model.questions[0]!.controls[0]!.controlType = "select";
      model.questions[0]!.controls[0]!.choiceCardinality = "single";
      model.questions[0]!.controls[0]!.options = [
        {
          optionId: "option-1",
          label: text("Alpha"),
          disabled: false,
          selectionState: "unknown",
          order: 0,
          ...disclosure,
        } as never,
      ];
      expect(isApplicationPageModelV2(model)).toBe(false);
    }
    const badOrder = structuredClone(createApplicationPageModelV2());
    badOrder.questions[0]!.controls[0]!.order = 2;
    expect(isApplicationPageModelV2(badOrder)).toBe(false);
    const badLengthRange = structuredClone(createApplicationPageModelV2());
    badLengthRange.questions[0]!.controls[0]!.constraints.minLength = 10;
    badLengthRange.questions[0]!.controls[0]!.constraints.maxLength = 2;
    expect(isApplicationPageModelV2(badLengthRange)).toBe(false);
    const badNumberRange = structuredClone(createApplicationPageModelV2());
    badNumberRange.questions[0]!.controls[0]!.constraints.minValue = 10;
    badNumberRange.questions[0]!.controls[0]!.constraints.maxValue = 2;
    expect(isApplicationPageModelV2(badNumberRange)).toBe(false);
    const badStep = structuredClone(createApplicationPageModelV2());
    badStep.questions[0]!.controls[0]!.constraints.step = 0;
    expect(isApplicationPageModelV2(badStep)).toBe(false);
    const badSummary = structuredClone(createApplicationPageModelV2());
    badSummary.summary.questions = 2;
    expect(isApplicationPageModelV2(badSummary)).toBe(false);
  });
  it("enforces dangerous submit, collection bounds, and recursive truncation", () => {
    const unsafeSubmit = structuredClone(createApplicationPageModelV2());
    unsafeSubmit.actions[0]!.actionKind = "submit";
    unsafeSubmit.actions[0]!.dangerous = false;
    expect(isApplicationPageModelV2(unsafeSubmit)).toBe(false);
    const longNativeType = structuredClone(createApplicationPageModelV2());
    longNativeType.questions[0]!.controls[0]!.nativeType = "x".repeat(41);
    expect(isApplicationPageModelV2(longNativeType)).toBe(false);
    const tooManyMessages = structuredClone(createApplicationPageModelV2());
    tooManyMessages.questions[0]!.validationMessages = Array.from(
      { length: 11 },
      (_, index) => ({
        messageId: `message-${index}`,
        severity: "error" as const,
        text: text("Validation message"),
      }),
    );
    expect(isApplicationPageModelV2(tooManyMessages)).toBe(false);
    const inconsistentIdentity = structuredClone(
      createApplicationPageModelV2(),
    );
    inconsistentIdentity.truncation = {
      ...inconsistentIdentity.truncation,
      truncated: true,
      reasons: ["controls"],
      omitted: { ...inconsistentIdentity.truncation.omitted, controls: 1 },
      identityAffected: true,
    };
    expect(isApplicationPageModelV2(inconsistentIdentity)).toBe(false);
    inconsistentIdentity.identityReliability = "uncertain";
    expect(isApplicationPageModelV2(inconsistentIdentity)).toBe(true);
  });
  it("rejects cross-owned question controls and repeatable actions", () => {
    const model = createApplicationPageModelV2();
    model.actions[0]!.questionId = "question-1";
    model.actions[0]!.controlId = "control-1";
    expect(isApplicationPageModelV2(model)).toBe(true);
    const wrongQuestion = structuredClone(model);
    wrongQuestion.actions[0]!.questionId = null;
    expect(isApplicationPageModelV2(wrongQuestion)).toBe(false);
  });
  it("returns one sanitized validation error", () => {
    expect(
      validateApplicationPageModelV2({ personalValue: "secret@example.test" }),
    ).toEqual({
      ok: false,
      error: {
        code: "PAGE_MODEL_INVALID",
        message: "The application page model does not match version 2.",
      },
    });
  });
  it("validates repeatable ownership and linked actions", () => {
    const model = createApplicationPageModelV2();
    model.summary.repeatableCollections = 1;
    model.summary.repeatableRecords = 1;
    model.sections[0]!.collectionIds = ["collection-1"];
    model.repeatableCollections = [
      {
        collectionId: "collection-1",
        frameId: "frame-1",
        sectionId: "section-1",
        label: text("Experience"),
        order: 0,
        recordIds: ["record-1"],
        addActionId: "action-1",
        structureEvidence: [
          { ruleId: "repeatable-add-action", source: "generic" },
        ],
        truncated: false,
      },
    ];
    model.repeatableRecords = [
      {
        recordId: "record-1",
        collectionId: "collection-1",
        label: text("Record 1"),
        order: 0,
        questionIds: ["question-1"],
        actionIds: [],
        truncated: false,
      },
    ];
    model.questions[0]!.recordId = "record-1";
    model.actions[0]!.actionKind = "add-record";
    model.actions[0]!.sectionId = "section-1";
    model.actions[0]!.collectionId = "collection-1";
    expect(isApplicationPageModelV2(model)).toBe(true);
  });
});
