import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ApplicationPageModelV2, FillPlanV2 } from "@ascent/shared";
import {
  BuildDiagnostics,
  FillPlanReview,
  PageSummary,
  QuestionCards,
} from "../src/renderer/App";

const text = (
  value: string,
  truncated = false,
  originalLength = value.length,
) => ({ text: value, truncated, originalLength });
function model(): ApplicationPageModelV2 {
  return {
    applicationPageModelVersion: 2,
    scope: "current-view",
    pageInstanceId: "page-identifier-1234",
    applicationViewId: "view-identifier-1234",
    identityReliability: "reliable",
    snapshotId: "snapshot-identifier-1234",
    requestedUrl: "https://example.test/apply",
    finalUrl: "https://example.test/apply",
    title: text("Review Application"),
    capturedAt: "2026-07-29T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    probableAts: "workday",
    atsEvidence: ["host"],
    pagePurpose: "review-submit-boundary",
    pagePurposeEvidence: [
      { ruleId: "review-structure-observed", source: "generic" },
      { ruleId: "dangerous-submit-observed", source: "generic" },
    ],
    summary: {
      forms: 1,
      sections: 1,
      repeatableCollections: 1,
      repeatableRecords: 1,
      questions: 4,
      controls: 6,
      actions: 2,
      requiredQuestions: 2,
      optionalQuestions: 1,
      unspecifiedQuestions: 1,
    },
    frames: [
      {
        frameId: "frame-1",
        parentFrameId: null,
        title: text("Application"),
        url: "https://example.test/apply",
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
        label: text("Application"),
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
        title: text("Account details"),
        description: null,
        order: 0,
        documentOrder: 0,
        questionIds: ["q-email", "q-date", "q-password", "q-resume"],
        collectionIds: ["collection-1"],
        structureEvidence: [
          { ruleId: "workday-form-field", source: "workday" },
        ],
        truncated: false,
      },
    ],
    repeatableCollections: [
      {
        collectionId: "collection-1",
        frameId: "frame-1",
        sectionId: "section-1",
        label: text("Experience"),
        order: 0,
        recordIds: ["record-1"],
        addActionId: "action-add",
        structureEvidence: [
          { ruleId: "workday-repeatable-records", source: "workday" },
        ],
        truncated: false,
      },
    ],
    repeatableRecords: [
      {
        recordId: "record-1",
        collectionId: "collection-1",
        label: text("Record 1"),
        order: 0,
        questionIds: [],
        actionIds: [],
        truncated: false,
      },
    ],
    questions: [
      question(
        "q-email",
        "Email Address",
        "required",
        [control("c-email", "email")],
        "deterministic-profile",
      ),
      question(
        "q-date",
        "Availability date",
        "unspecified",
        [
          control("c-month", "select", "month", "single", [
            {
              optionId: "opt-1",
              label: text("Alpha"),
              disabled: false,
              selectionState: "unknown",
              order: 0,
            },
          ]),
          control("c-year", "number", "year"),
        ],
        "deterministic-profile",
      ),
      question(
        "q-password",
        "Password",
        "required",
        [control("c-password", "password")],
        "manual-only",
      ),
      question(
        "q-resume",
        "Resume",
        "optional",
        [
          {
            ...control("c-resume", "file"),
            fileUpload: {
              acceptedTypes: [".pdf", "application/pdf"],
              multiple: false,
              existingFileState: "unknown",
              instructionSummaries: [],
            },
          },
        ],
        "manual-only",
      ),
    ],
    actions: [
      {
        actionId: "action-add",
        frameId: "frame-1",
        formId: "form-1",
        sectionId: "section-1",
        questionId: null,
        controlId: null,
        collectionId: "collection-1",
        recordId: null,
        label: text("Add Another"),
        actionKind: "add-record",
        order: 0,
        disabled: false,
        dangerous: false,
        truncated: false,
      },
      {
        actionId: "action-submit",
        frameId: "frame-1",
        formId: "form-1",
        sectionId: null,
        questionId: null,
        controlId: null,
        collectionId: null,
        recordId: null,
        label: text("Submit"),
        actionKind: "submit",
        order: 1,
        disabled: false,
        dangerous: true,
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
function control(
  controlId: string,
  controlType: ApplicationPageModelV2["questions"][number]["controls"][number]["controlType"],
  semanticPart: ApplicationPageModelV2["questions"][number]["controls"][number]["semanticPart"] = null,
  cardinality: ApplicationPageModelV2["questions"][number]["controls"][number]["choiceCardinality"] = null,
  options: ApplicationPageModelV2["questions"][number]["controls"][number]["options"] = [],
) {
  return {
    controlId,
    controlType,
    nativeType: controlType,
    accessibleName: text(controlId),
    order: 0,
    semanticPart,
    interactionMode: "native" as const,
    requirementState: "unspecified" as const,
    requirementEvidence: [],
    disabled: false,
    readOnly: false,
    hasExistingAnswer: "unknown" as const,
    autocomplete: null,
    constraints: {
      minLength: null,
      maxLength: null,
      minValue: null,
      maxValue: null,
      step: null,
      patternPresent: false,
    },
    choiceCardinality: cardinality,
    options,
    fileUpload: null,
    truncated: false,
  };
}
function question(
  questionId: string,
  label: string,
  requirementState: ApplicationPageModelV2["questions"][number]["requirementState"],
  controls: ApplicationPageModelV2["questions"][number]["controls"],
  policy: ApplicationPageModelV2["questions"][number]["answerPolicy"]["policy"],
): ApplicationPageModelV2["questions"][number] {
  return {
    questionId,
    frameId: "frame-1",
    formId: "form-1",
    sectionId: "section-1",
    recordId: null,
    label: text(label),
    description: null,
    order: 0,
    documentOrder: Number(questionId.length),
    composition: controls.length > 1 ? "composite" : "single-control",
    requirementState,
    requirementEvidence:
      requirementState === "required"
        ? [
            {
              ruleId: "native-required",
              category: "native-attribute",
              source: "generic",
            },
          ]
        : [],
    choiceCardinality: controls[0]?.choiceCardinality ?? null,
    answerPolicy: { policy, evidence: [] },
    disabled: false,
    readOnly: false,
    hasExistingAnswer: "unknown",
    validationState: "unknown",
    controls: controls.map((item, order) => ({ ...item, order })),
    validationMessages: [],
    truncated: false,
  };
}
function plan(): FillPlanV2 {
  return {
    fillPlanVersion: 2,
    scope: "current-view",
    planId: "plan-1",
    createdAt: "2026-07-29T12:01:00.000Z",
    sessionId: "session-1",
    pageInstanceId: "page-identifier-1234",
    applicationViewId: "view-identifier-1234",
    snapshotId: "snapshot-identifier-1234",
    workerRevision: 3,
    pagePurpose: "review-submit-boundary",
    status: "needs-review",
    viewReviewReasons: ["review-page", "submission-boundary"],
    entries: [
      {
        planEntryId: "entry-1",
        questionId: "q-date",
        questionLabel: "Availability date",
        documentOrder: 1,
        requirementState: "unspecified",
        answerPolicy: "deterministic-profile",
        choiceCardinality: "single",
        controls: [
          {
            controlId: "c-month",
            controlType: "select",
            semanticPart: "month",
            proposedAnswerType: "single-option",
            review: { kind: "options", text: "Alpha", truncated: false },
            disposition: "ready",
            reasonCodes: ["ANSWER_READY"],
          },
          {
            controlId: "c-year",
            controlType: "number",
            semanticPart: "year",
            proposedAnswerType: null,
            review: { kind: "none", text: null, truncated: false },
            disposition: "needs-review",
            reasonCodes: ["COMPOSITE_ANSWER_INCOMPLETE"],
          },
        ],
        disposition: "needs-review",
        reasonCodes: ["COMPOSITE_ANSWER_INCOMPLETE"],
        userReviewRequired: true,
        futureExecutionSupported: false,
      },
    ],
    missingRequired: [
      {
        questionId: "q-password",
        questionLabel: "Password",
        unresolvedControlIds: ["c-password"],
        reason: "PASSWORD_MANUAL_ENTRY_REQUIRED",
      },
    ],
    counts: {
      ready: 0,
      "needs-review": 1,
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

describe("renderer V2 presentation", () => {
  it("shows view identity, purpose, semantic counts, and noninteractive actions", () => {
    const markup = renderToStaticMarkup(<PageSummary model={model()} />);
    for (const text of [
      "View identity",
      "review-submit-boundary",
      "Collections / records",
      "Required / optional / unspecified",
      "Submit boundary",
      "not clickable",
    ])
      expect(markup).toContain(text);
    expect(markup).not.toContain("<button");
  });
  it("renders requirement badges, composite parts, cardinality, file manual callout, and policies", () => {
    const markup = renderToStaticMarkup(
      <QuestionCards
        model={model()}
        drafts={new Map()}
        onChange={() => undefined}
      />,
    );
    for (const text of [
      "Required",
      "Optional",
      "Requirement Unspecified",
      "Composite",
      "month",
      "year",
      "Single choice",
      "Manual file upload",
      ".pdf",
      "Deterministic Profile",
      "Manual Only",
    ])
      expect(markup).toContain(text);
    expect(markup).not.toContain('type="password"');
    expect(markup).not.toContain('type="file"');
  });
  it("labels incomplete wording with original length", () => {
    const partial = model();
    partial.questions[0]!.label = text("Incomplete", true, 5000);
    partial.questions[0]!.truncated = true;
    expect(
      renderToStaticMarkup(
        <QuestionCards
          model={partial}
          drafts={new Map()}
          onChange={() => undefined}
        />,
      ),
    ).toContain("Incomplete wording (5000 characters originally)");
  });
  it("renders review-boundary and zero-success reasons without readiness claims", () => {
    const markup = renderToStaticMarkup(<FillPlanReview plan={plan()} />);
    for (const text of [
      "Needs review",
      "review-page",
      "submission-boundary",
      "Composite answer is incomplete",
      "Manual entry required in Chrome",
      "Dry run only",
    ])
      expect(markup).toContain(text);
  });
  it("reports model and fill-plan diagnostics as 2/2", () => {
    const markup = renderToStaticMarkup(
      <BuildDiagnostics version="0.1.0" buildCommit="abc123" />,
    );
    expect(markup).toContain("Application model version</dt><dd>2");
    expect(markup).toContain("Fill-plan version</dt><dd>2");
  });
});
