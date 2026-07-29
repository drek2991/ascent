import {
  APPLICATION_PAGE_MODEL_LIMITS,
  isApplicationPageModelV1,
} from "@ascent/shared";
import { describe, expect, it } from "vitest";
import {
  ApplicationTargetRegistry,
  buildApplicationPageModel,
  classifyApplicationAction,
  type RawApplicationFrame,
} from "../src/application-model";

function frame(
  overrides: Partial<RawApplicationFrame> = {},
): RawApplicationFrame {
  return {
    parentIndex: null,
    title: "Application",
    url: "https://jobs.example.com/apply?token=private#resume",
    sameOrigin: true,
    accessible: true,
    content: {
      title: "Application",
      forms: [
        {
          accessibleName: "Job application",
          sections: [
            {
              title: "Contact information",
              description: "Provide current contact details.",
              questions: [
                {
                  label: "Email address",
                  description: "Use an address you check regularly.",
                  required: true,
                  constraints: {
                    minLength: 3,
                    maxLength: 100,
                    patternPresent: true,
                  },
                  controls: [
                    {
                      controlType: "email",
                      nativeType: "email",
                      accessibleName: "Email address",
                      required: true,
                      disabled: false,
                      readOnly: false,
                      multiple: false,
                      autocomplete: "email",
                      constraints: {
                        minLength: 3,
                        maxLength: 100,
                        patternPresent: true,
                      },
                      options: [],
                    },
                  ],
                },
                {
                  label: "Work authorization",
                  description: null,
                  required: true,
                  controls: [
                    {
                      controlType: "listbox",
                      nativeType: null,
                      accessibleName: "Authorized to work",
                      required: true,
                      disabled: false,
                      readOnly: false,
                      multiple: false,
                      autocomplete: null,
                      options: [
                        { label: "Yes", disabled: false },
                        { label: "No", disabled: false },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      ungroupedQuestions: [
        {
          label: "Page-level acknowledgement",
          description: null,
          required: false,
          controls: [
            {
              controlType: "checkbox",
              nativeType: "checkbox",
              accessibleName: "Page-level acknowledgement",
              required: false,
              disabled: false,
              readOnly: false,
              multiple: false,
              autocomplete: null,
              options: [],
            },
          ],
        },
      ],
      actions: [
        {
          formIndex: 0,
          sectionIndex: 0,
          label: "Save and continue",
          disabled: false,
        },
        {
          formIndex: 0,
          sectionIndex: null,
          label: "Review application",
          disabled: false,
        },
        {
          formIndex: 0,
          sectionIndex: null,
          label: "Submit application",
          disabled: true,
        },
      ],
      messages: [
        {
          formIndex: 0,
          sectionIndex: 0,
          questionIndex: 0,
          severity: "error",
          text: "Validation message available.",
        },
      ],
    },
    ...overrides,
  };
}

function build(frames: RawApplicationFrame[] = [frame()]) {
  return buildApplicationPageModel({
    snapshotId: "snapshot-1",
    pageInstanceId: "page-instance-1",
    requestedUrl: "https://jobs.example.com/start?email=private#application",
    url: "https://jobs.example.com/apply?email=private#resume",
    title: " Application  ",
    capturedAt: "2026-07-27T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    frames,
    sessionId: "session-1",
    navigationGeneration: 7,
    createTargetId: (() => {
      let id = 0;
      return () => `opaque-${++id}`;
    })(),
  });
}

describe("bounded application page model", () => {
  it("deterministically builds the strict public contract", () => {
    const first = build();
    const second = build();

    expect(first).toEqual(second);
    expect(isApplicationPageModelV1(first.model)).toBe(true);
    expect(first.model).toMatchObject({
      requestedUrl: "https://jobs.example.com/start",
      finalUrl: "https://jobs.example.com/apply",
      url: "https://jobs.example.com/apply",
      title: "Application",
      probableAts: "unknown",
      atsEvidence: [],
      revision: 3,
      mainPageSummary: {
        visibleFormCount: 1,
        visibleQuestionCount: 3,
        visibleControlCount: 3,
        visibleActionCount: 3,
      },
      truncation: { truncated: false, reasons: [] },
    });
    expect(first.model.frames[0]).toMatchObject({
      mainFrame: true,
      warning: null,
      truncated: false,
    });
    expect(first.model.frames[0]?.ungroupedQuestions).toHaveLength(1);
    expect(first.model.forms[0]).toMatchObject({
      order: 0,
      visibleQuestionCount: 2,
      visibleControlCount: 2,
      truncated: false,
    });
    expect(first.model.forms[0]?.sections[0]).toMatchObject({
      order: 0,
      truncated: false,
    });
    expect(first.model.forms[0]?.sections[0]?.questions[0]).toMatchObject({
      order: 0,
      required: true,
      disabled: false,
      readOnly: false,
      hasExistingAnswer: "unknown",
      validationState: "invalid",
      constraints: {
        minLength: 3,
        maxLength: 100,
        patternPresent: true,
      },
      truncated: false,
      validationMessages: [
        expect.objectContaining({
          severity: "error",
          text: "Validation message available.",
        }),
      ],
    });
    expect(
      first.model.forms[0]?.sections[0]?.questions[0]?.controls[0],
    ).toMatchObject({
      controlType: "email",
      nativeType: "email",
      order: 0,
      multiple: false,
      hasExistingAnswer: "unknown",
      truncated: false,
    });
    expect(first.model.actions).toEqual([
      expect.objectContaining({
        actionType: "save-and-continue",
        order: 0,
        dangerous: false,
        formId: first.model.forms[0]?.formId,
        sectionId: first.model.forms[0]?.sections[0]?.sectionId,
      }),
      expect.objectContaining({
        actionType: "review",
        order: 1,
        dangerous: false,
        sectionId: null,
      }),
      expect.objectContaining({
        actionType: "submit",
        order: 2,
        dangerous: true,
      }),
    ]);
    expect(JSON.stringify(first.model)).not.toContain("private");
  });

  it("keeps values and arbitrary descriptions/messages out of the model", () => {
    const adversarial = frame();
    const section = adversarial.content!.forms[0]!.sections[0]!;
    section.description =
      "Upload resume-private.pdf for candidate@example.test";
    section.questions[0]!.description =
      "entered cover letter token-very-private selected Yes checked true";
    section.questions[0]!.validationMessages = [
      {
        severity: "error",
        text: "candidate@example.test resume-private.pdf token-very-private",
      },
    ];
    adversarial.content!.messages = [
      {
        formIndex: null,
        sectionIndex: null,
        questionIndex: null,
        severity: "success",
        text: "candidate@example.test selected Yes checked true",
      },
    ];

    const { model } = build([adversarial]);
    const serialized = JSON.stringify(model);

    expect(serialized).not.toContain("candidate@example.test");
    expect(serialized).not.toContain("resume-private.pdf");
    expect(serialized).not.toContain("token-very-private");
    expect(serialized).not.toContain("selected");
    expect(serialized).not.toContain("checked");
    expect(serialized).not.toContain('"value"');
    expect(model.forms[0]?.sections[0]?.description).toBe(
      "Help text available.",
    );
    expect(model.messages[0]).toMatchObject({
      severity: "success",
      text: "Page message available.",
    });
    for (const question of [
      ...model.frames.flatMap((item) => item.ungroupedQuestions),
      ...model.forms.flatMap((form) =>
        form.sections.flatMap((item) => item.questions),
      ),
    ]) {
      expect(question.hasExistingAnswer).toBe("unknown");
      expect(
        question.controls.every(
          (control) => control.hasExistingAnswer === "unknown",
        ),
      ).toBe(true);
    }
  });

  it("omits action-only raw questions without consuming question or control counts", () => {
    const actionOnly = frame();
    actionOnly.content!.forms[0]!.sections[0]!.questions.push({
      label: "Continue",
      description: null,
      required: false,
      controls: [
        {
          controlType: "button-like",
          nativeType: "submit",
          accessibleName: "Continue",
          required: false,
          disabled: false,
          readOnly: false,
          multiple: false,
          autocomplete: null,
          options: [],
        },
      ],
    });
    actionOnly.content!.ungroupedQuestions.push({
      label: "Cookie settings",
      description: null,
      required: false,
      controls: [
        {
          controlType: "button-like",
          nativeType: null,
          accessibleName: "Accept",
          required: false,
          disabled: false,
          readOnly: false,
          multiple: false,
          autocomplete: null,
          options: [],
        },
      ],
    });

    const { model } = build([actionOnly]);

    expect(model.forms[0]?.sections[0]?.questions).toHaveLength(2);
    expect(model.frames[0]?.ungroupedQuestions).toHaveLength(1);
    expect(model.mainPageSummary).toMatchObject({
      visibleQuestionCount: 3,
      visibleControlCount: 3,
    });
    expect(model.truncation.omitted).toMatchObject({
      questions: 0,
      controls: 0,
    });
    expect(isApplicationPageModelV1(model)).toBe(true);
  });

  it("normalizes expanded controls and bounds nullable native types", () => {
    const kinds = frame();
    kinds.content!.forms[0]!.sections[0]!.questions = [
      "password",
      "listbox",
      "spinbutton",
    ].map((controlType) => ({
      label: `${controlType} question`,
      description: null,
      required: false,
      controls: [
        {
          controlType: controlType as "password" | "listbox" | "spinbutton",
          nativeType:
            controlType === "password"
              ? "x".repeat(APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength + 20)
              : null,
          accessibleName: `${controlType} control`,
          required: false,
          disabled: false,
          readOnly: false,
          multiple: controlType === "listbox",
          autocomplete: null,
          options:
            controlType === "listbox"
              ? [{ label: "Option label", disabled: false }]
              : [],
        },
      ],
    }));

    const { model } = build([kinds]);
    const controls = model.forms[0]!.sections[0]!.questions.map(
      (question) => question.controls[0]!,
    );
    expect(controls.map((control) => control.controlType)).toEqual([
      "password",
      "listbox",
      "spinbutton",
    ]);
    expect(controls[0]!.nativeType).toHaveLength(
      APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength,
    );
    expect(controls[1]).toMatchObject({ multiple: true, nativeType: null });
    expect(isApplicationPageModelV1(model)).toBe(true);
  });

  it("moves synthetic outside-form content to frame questions", () => {
    const outsideForm = frame();
    outsideForm.content!.forms.push({
      accessibleName: "",
      ungrouped: true,
      sections: [
        {
          title: "Application",
          description: null,
          questions: [
            {
              label: "Outside form question",
              description: null,
              required: false,
              controls: [
                {
                  controlType: "text",
                  nativeType: "text",
                  accessibleName: "Outside form question",
                  required: false,
                  disabled: false,
                  readOnly: false,
                  multiple: false,
                  autocomplete: null,
                  options: [],
                },
              ],
            },
          ],
        },
      ],
    });

    const { model } = build([outsideForm]);

    expect(model.forms).toHaveLength(1);
    expect(model.frames[0]!.ungroupedQuestions).toHaveLength(2);
    expect(model.mainPageSummary).toMatchObject({
      visibleFormCount: 1,
      visibleQuestionCount: 4,
    });
    expect(isApplicationPageModelV1(model)).toBe(true);
  });

  it("summarizes inaccessible frames generically", () => {
    const crossOrigin = frame({
      parentIndex: 0,
      title: "Protected content",
      url: "https://vendor.example.net/embed?candidate=private",
      sameOrigin: false,
      accessible: false,
      content: null,
    });
    const { model } = build([frame(), crossOrigin]);

    expect(model.frames[1]).toMatchObject({
      parentFrameId: model.frames[0]?.frameId,
      mainFrame: false,
      url: "https://vendor.example.net/embed",
      sameOrigin: false,
      accessible: false,
      inspected: false,
      warning: "Cross-origin frame was not inspected.",
      ungroupedQuestions: [],
      truncated: false,
    });
    expect(model.forms).toHaveLength(1);
  });

  it("reports exact bounds and recursive truncation metadata", () => {
    const overflowing = frame();
    overflowing.content!.forms = Array.from(
      { length: APPLICATION_PAGE_MODEL_LIMITS.forms + 3 },
      (_, formIndex) => ({
        accessibleName: `Form ${formIndex}`,
        sections: [
          {
            title: "Section",
            description: null,
            questions: Array.from(
              { length: APPLICATION_PAGE_MODEL_LIMITS.questions + 2 },
              (_, questionIndex) => ({
                label: `Question ${questionIndex}`,
                description: null,
                required: false,
                controls: [
                  {
                    controlType: "text" as const,
                    nativeType: "text",
                    accessibleName: `Question ${questionIndex}`,
                    required: false,
                    disabled: false,
                    readOnly: false,
                    multiple: false,
                    autocomplete: null,
                    options: [],
                  },
                ],
              }),
            ),
          },
        ],
      }),
    );
    const { model } = build([overflowing]);

    expect(model.forms).toHaveLength(APPLICATION_PAGE_MODEL_LIMITS.forms);
    expect(model.mainPageSummary.visibleFormCount).toBe(
      APPLICATION_PAGE_MODEL_LIMITS.forms + 3,
    );
    expect(model.truncation.truncated).toBe(true);
    expect(model.truncation.omitted.forms).toBe(3);
    expect(model.truncation.omitted.sections).toBe(3);
    expect(model.truncation.omitted.questions).toBeGreaterThan(0);
    expect(model.truncation.reasons).toEqual([
      "forms",
      "sections",
      "questions",
      "controls",
    ]);
    expect(model.forms.some((form) => form.truncated)).toBe(true);
    expect(isApplicationPageModelV1(model)).toBe(true);
  });

  it("stores metadata-only targets and replaces or clears atomically", () => {
    const registry = new ApplicationTargetRegistry();
    const first = build();
    registry.replace(first.targets);

    expect(registry.list()).toEqual(first.targets);
    for (const target of registry.list()) {
      expect(Object.keys(target).sort()).toEqual(
        [
          "frameId",
          "navigationGeneration",
          "pageInstanceId",
          "sessionId",
          "snapshotId",
          "targetId",
          "targetType",
          ...(target.questionId ? ["questionId"] : []),
          ...(target.controlId ? ["controlId"] : []),
        ].sort(),
      );
      expect(target).not.toHaveProperty("selector");
      expect(target).not.toHaveProperty("elementHandle");
      expect(target).not.toHaveProperty("domPath");
      expect(target).not.toHaveProperty("rawDomId");
    }

    registry.replace([]);
    expect(registry.list()).toEqual([]);
    registry.replace(first.targets);
    registry.clear();
    expect(registry.list()).toEqual([]);
  });

  it.each([
    ["Next", "continue"],
    ["Save", "save"],
    ["Save & continue", "save-and-continue"],
    ["Previous", "back"],
    ["Review answers", "review"],
    ["Submit", "submit"],
    ["Cancel", "cancel"],
    ["Add another", "add-another"],
    ["Remove entry", "remove"],
    ["Upload resume", "upload"],
    ["Sign in", "sign-in"],
    ["Create account", "create-account"],
    ["Custom action", "unknown"],
  ] as const)("classifies %s as %s", (label, expected) => {
    expect(classifyApplicationAction(label)).toBe(expected);
  });
});
