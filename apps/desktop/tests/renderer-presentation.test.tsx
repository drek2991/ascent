import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ApplicationPageModelV1, FillPlanV1 } from "@ascent/shared";
import {
  BuildDiagnostics,
  FillPlanReview,
  PageSummary,
  QuestionCards,
} from "../src/renderer/App";

function constraints() {
  return {
    minLength: null,
    maxLength: null,
    minValue: null,
    maxValue: null,
    step: null,
    patternPresent: false,
  };
}

function control(
  controlId: string,
  controlType: "email" | "password" | "file" | "text",
  required: boolean,
) {
  return {
    controlId,
    controlType,
    nativeType: controlType,
    accessibleName: controlId,
    order: 0,
    required,
    disabled: false,
    readOnly: false,
    multiple: false,
    hasExistingAnswer: false as const,
    autocomplete: null,
    constraints: constraints(),
    options: [],
    truncated: false,
  };
}

function question(
  questionId: string,
  label: string,
  required: boolean,
  questionControl: ReturnType<typeof control>,
) {
  return {
    questionId,
    label,
    description: null,
    order: 0,
    required,
    disabled: false,
    readOnly: false,
    hasExistingAnswer: false as const,
    validationState: "valid" as const,
    constraints: constraints(),
    controls: [questionControl],
    validationMessages: [],
    truncated: false,
  };
}

function model(): ApplicationPageModelV1 {
  return {
    applicationPageModelVersion: 1,
    snapshotId: "snapshot-identifier-1234",
    pageInstanceId: "page-identifier-1234",
    requestedUrl: "https://example.com/apply",
    finalUrl: "https://example.com/apply",
    url: "https://example.com/apply",
    title: "Create Account",
    capturedAt: "2026-07-29T12:00:00.000Z",
    revision: 3,
    stabilizationStatus: "stable",
    probableAts: "workday",
    atsEvidence: ["host"],
    mainPageSummary: {
      visibleFormCount: 1,
      visibleQuestionCount: 4,
      visibleControlCount: 4,
      visibleActionCount: 1,
    },
    forms: [
      {
        formId: "form-1",
        frameId: "frame-1",
        accessibleName: "Create Account",
        order: 0,
        visibleQuestionCount: 4,
        visibleControlCount: 4,
        sections: [
          {
            sectionId: "section-1",
            title: "Account details",
            description: null,
            order: 0,
            questions: [
              question(
                "q-email",
                "Email Address",
                true,
                control("c-email", "email", true),
              ),
              question(
                "q-password",
                "Password",
                true,
                control("c-password", "password", true),
              ),
              question(
                "q-resume",
                "Resume",
                false,
                control("c-resume", "file", false),
              ),
              question(
                "q-ssn",
                "Social Security Number",
                false,
                control("c-ssn", "text", false),
              ),
            ],
            truncated: false,
          },
        ],
        truncated: false,
      },
    ],
    actions: [
      {
        actionId: "action-submit",
        frameId: "frame-1",
        formId: "form-1",
        sectionId: null,
        label: "Submit",
        actionType: "submit",
        order: 1,
        disabled: false,
        dangerous: true,
      },
    ],
    messages: [],
    frames: [
      {
        frameId: "frame-1",
        parentFrameId: null,
        title: "Create Account",
        url: "https://example.com/apply",
        mainFrame: true,
        sameOrigin: true,
        accessible: true,
        inspected: true,
        warning: null,
        ungroupedQuestions: [],
        truncated: false,
      },
    ],
    truncation: {
      truncated: false,
      reasons: [],
      omitted: {
        forms: 0,
        sections: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
        frames: 0,
      },
    },
  };
}

function plan(): FillPlanV1 {
  return {
    fillPlanVersion: 1,
    planId: "plan-1",
    createdAt: "2026-07-29T12:01:00.000Z",
    sessionId: "session-1",
    pageInstanceId: "page-identifier-1234",
    snapshotId: "snapshot-identifier-1234",
    workerRevision: 3,
    status: "needs-review",
    entries: [
      {
        planEntryId: "entry-1",
        questionId: "q-email",
        controlId: "c-email",
        questionLabel: "Email Address",
        controlKind: "email",
        documentOrder: 0,
        proposedAnswerType: "text",
        review: { kind: "text", text: "person@example.com", truncated: false },
        disposition: "ready",
        reasonCodes: ["ANSWER_READY"],
        required: true,
        userReviewRequired: false,
        futureExecutionSupported: true,
      },
    ],
    missingRequired: [
      {
        questionId: "q-password",
        controlId: "c-password",
        questionLabel: "Password",
        reason: "PASSWORD_MANUAL_ENTRY_REQUIRED",
      },
    ],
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

describe("renderer presentation", () => {
  it("renders question states distinctly without a password input", () => {
    const html = renderToStaticMarkup(
      <QuestionCards
        model={model()}
        drafts={new Map()}
        onChange={() => undefined}
      />,
    );

    expect(html).toContain("Email Address");
    expect(html).toContain("Required");
    expect(html).toContain("Optional");
    expect(html).toContain("Manual entry required in Chrome.");
    expect(html).toContain("Ascent does not accept passwords.");
    expect(html).toContain("Manual completion");
    expect(html).toContain("Unavailable to Ascent");
    expect(html).toContain("This field cannot be planned or filled.");
    expect(html).not.toMatch(/type="password"/);
  });

  it("keeps diagnostics and dangerous actions in semantic disclosures", () => {
    const html = renderToStaticMarkup(<PageSummary model={model()} />);

    expect(html).toContain("<details");
    expect(html).toContain("<summary>Technical details</summary>");
    expect(html).toContain("Raw observed actions (1)");
    expect(html).toContain(
      "Submit boundary. Read-only metadata; not clickable.",
    );
    expect(html).not.toContain("<button");
    expect(html).toContain("Required questions");
    expect(html).toContain("snapshot-identifier-1234");
  });

  it("uses current-page wording, full safety notices, and hides empty groups", () => {
    const html = renderToStaticMarkup(<FillPlanReview plan={plan()} />);

    expect(html).toContain("Current-page plan status");
    expect(html).toContain("Current-page fill plan");
    expect(html).toContain(
      "This status evaluates only the modeled controls on the currently captured page. It does not confirm that the entire application is complete, reconciled, approved, or ready to submit.",
    );
    expect(html).toContain(
      "Dry run only. Generating this plan does not enter answers into Chrome, navigate the application, activate ATS actions, or submit anything.",
    );
    expect(html).toContain("Missing Required");
    expect(html).not.toContain('id="plan-prohibited"');
    expect(html).not.toContain('id="plan-invalid"');
    expect(html).not.toContain('id="plan-manual-only"');
  });

  it("renders bounded and unknown build commit metadata safely", () => {
    const known = renderToStaticMarkup(
      <BuildDiagnostics version="0.1.0" buildCommit="499f8cf76e9a" />,
    );
    const unknown = renderToStaticMarkup(
      <BuildDiagnostics version="0.1.0" buildCommit="unknown" />,
    );

    expect(known).toContain("Build diagnostics");
    expect(known).toContain("499f8cf76e9a");
    expect(known).toContain("Shared protocol version");
    expect(known).toContain("Application model version");
    expect(known).toContain("Fill-plan version");
    expect(unknown).toContain("unknown");
  });
});
