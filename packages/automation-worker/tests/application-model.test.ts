import { describe, expect, it } from "vitest";
import { isApplicationPageModelV2 } from "@ascent/shared";
import {
  ApplicationTargetRegistry,
  boundedApplicationText,
  buildApplicationPageModel,
  classifyApplicationAction,
  rawViewProjection,
  type RawApplicationFrame,
} from "../src/application-model";

const frame = (
  overrides: Partial<RawApplicationFrame> = {},
): RawApplicationFrame => ({
  parentIndex: null,
  title: "Application",
  url: "https://jobs.example.test/apply?token=removed#step",
  sameOrigin: true,
  accessible: true,
  content: {
    title: "Application",
    forms: [
      {
        accessibleName: "Application form",
        sections: [
          {
            title: "Experience",
            description: "Static instructions",
            structureEvidence: [
              { ruleId: "native-fieldset", source: "generic" },
            ],
            questions: [
              {
                label: "Start date",
                description: "Month and year",
                requirementFacts: { visibleRequiredText: true },
                controls: [
                  {
                    controlType: "select",
                    accessibleName: "Month",
                    disabled: false,
                    readOnly: false,
                    autocomplete: null,
                    semanticPart: "month",
                    choiceCardinality: "single",
                    options: [
                      {
                        label: "Alpha",
                        disabled: false,
                        selectionState: "not-selected",
                      },
                    ],
                  },
                  {
                    controlType: "number",
                    accessibleName: "Year",
                    disabled: false,
                    readOnly: false,
                    autocomplete: null,
                    semanticPart: "year",
                    options: [],
                  },
                ],
              },
            ],
            repeatableCollections: [
              {
                label: "Employment",
                hasAddAction: true,
                structureEvidence: [
                  { ruleId: "repeatable-add-action", source: "generic" },
                ],
                records: [
                  {
                    label: "Record 1",
                    questions: [
                      {
                        label: "Employer",
                        description: null,
                        controls: [
                          {
                            controlType: "text",
                            accessibleName: "Employer",
                            disabled: false,
                            readOnly: false,
                            autocomplete: "organization",
                            options: [],
                          },
                        ],
                      },
                    ],
                    actions: [
                      { formIndex: 0, label: "Remove entry", disabled: false },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    actions: [
      {
        formIndex: 0,
        sectionIndex: 0,
        collectionIndex: 0,
        label: "Add another",
        disabled: false,
      },
      { formIndex: 0, label: "Submit application", disabled: false },
    ],
    messages: [],
  },
  ...overrides,
});
function build(
  rawFrames = [frame()],
  createTargetId?: (key: string) => string,
) {
  let id = 0;
  return buildApplicationPageModel({
    snapshotId: "snapshot-1",
    pageInstanceId: "page-1",
    applicationViewId: "view-1",
    identityReliability: "reliable",
    requestedUrl: "https://jobs.example.test/start?secret=removed",
    url: "https://jobs.example.test/apply?secret=removed",
    probableAts: "unknown",
    atsEvidence: [],
    title: "Application",
    capturedAt: "2026-07-29T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    frames: rawFrames,
    sessionId: "session-1",
    navigationGeneration: 4,
    createTargetId: createTargetId ?? (() => `opaque-${++id}`),
  });
}

describe("application model V2 builder", () => {
  it("builds a strict current-view model with composites and repeatables", () => {
    const built = build();
    expect(isApplicationPageModelV2(built.model)).toBe(true);
    expect(built.model).toMatchObject({
      applicationPageModelVersion: 2,
      scope: "current-view",
      applicationViewId: "view-1",
      requestedUrl: "https://jobs.example.test/start",
      finalUrl: "https://jobs.example.test/apply",
      pagePurpose: "unknown",
      summary: {
        sections: 1,
        repeatableCollections: 1,
        repeatableRecords: 1,
        questions: 2,
        controls: 3,
      },
    });
    expect(built.model.questions[0]).toMatchObject({
      composition: "composite",
      requirementState: "required",
    });
    expect(
      built.model.questions[0]!.controls.map((control) => control.semanticPart),
    ).toEqual(["month", "year"]);
    expect(built.model.repeatableCollections[0]!.addActionId).not.toBeNull();
    expect(
      built.model.actions.find((action) => action.actionKind === "submit"),
    ).toMatchObject({ dangerous: true });
  });
  it("keeps worker registry metadata-only and identity-bound", () => {
    const built = build();
    const serialized = JSON.stringify(built.targets);
    expect(
      built.targets.every(
        (target) =>
          target.applicationViewId === "view-1" &&
          target.snapshotId === "snapshot-1",
      ),
    ).toBe(true);
    for (const forbidden of [
      "selector",
      "locator",
      "domId",
      "path",
      "answerValue",
    ])
      expect(serialized).not.toContain(forbidden);
    const registry = new ApplicationTargetRegistry();
    registry.replace(built.targets);
    expect(registry.size).toBe(built.targets.length);
    registry.clear();
    expect(registry.size).toBe(0);
  });
  it("uses opaque stable IDs supplied by the active view identity map", () => {
    const ids = new Map<string, string>();
    const create = (key: string) =>
      ids.get(key) ??
      (() => {
        const value = `stable-${ids.size + 1}`;
        ids.set(key, value);
        return value;
      })();
    expect(build([frame()], create).model.questions[0]!.questionId).toBe(
      build([frame()], create).model.questions[0]!.questionId,
    );
  });
  it("marks identity-bearing truncation uncertain with exact omission counts", () => {
    const questions = Array.from({ length: 251 }, (_, index) => ({
      label: `Question ${index}`,
      description: null,
      controls: [
        {
          controlType: "text" as const,
          accessibleName: `Question ${index}`,
          disabled: false,
          readOnly: false,
          autocomplete: null,
          options: [],
        },
      ],
    }));
    const raw = frame();
    raw.content!.forms[0]!.sections[0]!.questions = questions;
    raw.content!.forms[0]!.sections[0]!.repeatableCollections = [];
    const model = build([raw]).model;
    expect(model.questions).toHaveLength(250);
    expect(model.truncation.omitted.questions).toBe(1);
    expect(model.truncation.identityAffected).toBe(true);
    expect(model.identityReliability).toBe("uncertain");
  });
  it("reports wording original length without shortening canonical limits", () => {
    expect(boundedApplicationText("x".repeat(4_097), 4_096)).toEqual({
      text: "x".repeat(4_096),
      truncated: true,
      originalLength: 4_097,
    });
  });
  it("makes identity uncertain when identity-bearing wording is truncated", () => {
    const raw = frame();
    raw.content!.forms[0]!.sections[0]!.questions[0]!.label = "x".repeat(4_097);
    const model = build([raw]).model;
    expect(model.questions[0]!.label.truncated).toBe(true);
    expect(model.questions[0]!.truncated).toBe(true);
    expect(model.truncation.identityAffected).toBe(true);
    expect(model.identityReliability).toBe("uncertain");
  });
  it("rejects a reliable raw projection when identity-bearing facts were omitted", () => {
    const raw = frame();
    raw.content!.omitted = { controls: 1 };
    expect(rawViewProjection([raw], "unknown")).toBeNull();
  });
  it("excludes answer state and personal-looking record text from identity", () => {
    const first = frame();
    const second = structuredClone(first);
    first.content!.forms[0]!.sections[0]!.repeatableCollections![0]!.records[0]!.label =
      "person-one@example.test";
    second.content!.forms[0]!.sections[0]!.repeatableCollections![0]!.records[0]!.label =
      "person-two@example.test";
    first.content!.forms[0]!.sections[0]!.questions[0]!.controls[0]!.options[0]!.selectionState =
      "selected";
    second.content!.forms[0]!.sections[0]!.questions[0]!.controls[0]!.options[0]!.selectionState =
      "not-selected";
    expect(rawViewProjection([first], "unknown")).toBe(
      rawViewProjection([second], "unknown"),
    );
  });
  it.each([
    ["Submit application", "submit"],
    ["Add another", "add-record"],
    ["Remove file", "remove-file"],
    ["Replace attachment", "replace-file"],
    ["Save and continue", "save-and-continue"],
    ["Previous", "back"],
    ["Review application", "review"],
    ["Custom", "other"],
  ] as const)("classifies %s as %s", (label, expected) =>
    expect(classifyApplicationAction(label)).toBe(expected),
  );
});
