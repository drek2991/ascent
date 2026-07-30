import type {
  ApplicationAnswerPolicy,
  ApplicationChoiceCardinality,
  ApplicationControlType,
  ApplicationPagePurpose,
  ApplicationRequirementState,
} from "./application-page-model";

export const FILL_PLAN_VERSION = 2 as const;
export const FILL_PLAN_LIMITS = {
  identifierLength: 128,
  proposedQuestions: 250,
  controlAnswersPerQuestion: 12,
  textAnswerLength: 5_000,
  selectedOptionsPerAnswer: 100,
  totalSelectedOptions: 500,
  planEntries: 250,
  missingRequiredEntries: 250,
  unresolvedControlsPerQuestion: 12,
  warnings: 50,
  reasonCodesPerEntry: 12,
  reviewComponentsPerEntry: 12,
  reviewTextLength: 500,
  questionLabelLength: 4_096,
  warningLength: 300,
  viewReviewReasons: 8,
} as const;

export type ProposedAnswerValueV2 =
  | { type: "text"; value: string }
  | { type: "boolean"; value: boolean }
  | { type: "single-option"; optionId: string }
  | { type: "multi-option"; optionIds: string[] };
export type ProposedControlAnswerV2 =
  | { controlId: string; answer: ProposedAnswerValueV2 }
  | { controlId: string; attempt: "prohibited" };
export interface ProposedQuestionAnswerV2 {
  questionId: string;
  controlAnswers: ProposedControlAnswerV2[];
}
export interface CreateFillPlanRequestV2 {
  fillPlanVersion: typeof FILL_PLAN_VERSION;
  scope: "current-view";
  pageInstanceId: string;
  applicationViewId: string;
  snapshotId: string;
  proposedAnswers: ProposedQuestionAnswerV2[];
}

export type FillPlanStatusV2 = "ready" | "needs-review" | "blocked" | "invalid";
export type FillPlanDispositionV2 =
  "ready" | "needs-review" | "manual-only" | "prohibited" | "invalid";
export type FillPlanReasonCodeV2 =
  | "ANSWER_READY"
  | "REQUIREMENT_UNSPECIFIED"
  | "COMPOSITE_ANSWER_INCOMPLETE"
  | "NO_ANSWER_BEARING_CONTROLS"
  | "REVIEW_PAGE"
  | "SUBMISSION_BOUNDARY"
  | "EXISTING_ANSWER_UNKNOWN"
  | "CONTROL_DISABLED"
  | "CONTROL_READ_ONLY"
  | "PASSWORD_PROTECTED"
  | "PROTECTED_IDENTIFICATION"
  | "FILE_UPLOAD_UNSUPPORTED"
  | "RICH_TEXT_UNSUPPORTED"
  | "OPTIONS_UNAVAILABLE"
  | "CONTROL_KIND_UNSUPPORTED"
  | "CONTROL_SEMANTICS_UNCERTAIN"
  | "MODEL_TRUNCATED"
  | "WORDING_TRUNCATED";
export type FillPlanViewReviewReasonV2 =
  | "no-answer-bearing-controls"
  | "review-page"
  | "submission-boundary"
  | "identity-uncertain";
export type MissingRequiredReasonV2 =
  | "NO_PROPOSED_ANSWER"
  | "EXISTING_ANSWER_UNKNOWN"
  | "NO_EXECUTABLE_ANSWER"
  | "CONTROL_DISABLED"
  | "CONTROL_READ_ONLY"
  | "PASSWORD_MANUAL_ENTRY_REQUIRED"
  | "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED"
  | "COMPOSITE_ANSWER_INCOMPLETE";

export interface FillPlanControlReviewV2 {
  controlId: string;
  controlType: ApplicationControlType;
  semanticPart: string | null;
  proposedAnswerType: ProposedAnswerValueV2["type"] | null;
  review: {
    kind: "none" | "text" | "boolean" | "options";
    text: string | null;
    truncated: boolean;
  };
  disposition: FillPlanDispositionV2;
  reasonCodes: FillPlanReasonCodeV2[];
}
export interface FillPlanEntryV2 {
  planEntryId: string;
  questionId: string;
  questionLabel: string;
  documentOrder: number;
  requirementState: ApplicationRequirementState;
  answerPolicy: ApplicationAnswerPolicy;
  choiceCardinality: ApplicationChoiceCardinality | null;
  controls: FillPlanControlReviewV2[];
  disposition: FillPlanDispositionV2;
  reasonCodes: FillPlanReasonCodeV2[];
  userReviewRequired: boolean;
  futureExecutionSupported: boolean;
}
export interface MissingRequiredQuestionV2 {
  questionId: string;
  questionLabel: string;
  unresolvedControlIds: string[];
  reason: MissingRequiredReasonV2;
}
export type FillPlanDispositionCountsV2 = Record<FillPlanDispositionV2, number>;
export interface FillPlanTruncationV2 {
  truncated: boolean;
  omittedPlanEntries: number;
  omittedMissingRequired: number;
  omittedWarnings: number;
}
export interface FillPlanV2 {
  fillPlanVersion: typeof FILL_PLAN_VERSION;
  scope: "current-view";
  planId: string;
  createdAt: string;
  sessionId: string;
  pageInstanceId: string;
  applicationViewId: string;
  snapshotId: string;
  workerRevision: number;
  pagePurpose: ApplicationPagePurpose;
  status: FillPlanStatusV2;
  viewReviewReasons: FillPlanViewReviewReasonV2[];
  entries: FillPlanEntryV2[];
  missingRequired: MissingRequiredQuestionV2[];
  counts: FillPlanDispositionCountsV2;
  warnings: string[];
  truncation: FillPlanTruncationV2;
}

interface UnknownRecord {
  [key: string]: unknown;
}
const ANSWER_TYPES = [
  "text",
  "boolean",
  "single-option",
  "multi-option",
] as const;
const DISPOSITIONS: readonly FillPlanDispositionV2[] = [
  "ready",
  "needs-review",
  "manual-only",
  "prohibited",
  "invalid",
];
const REASONS: readonly FillPlanReasonCodeV2[] = [
  "ANSWER_READY",
  "REQUIREMENT_UNSPECIFIED",
  "COMPOSITE_ANSWER_INCOMPLETE",
  "NO_ANSWER_BEARING_CONTROLS",
  "REVIEW_PAGE",
  "SUBMISSION_BOUNDARY",
  "EXISTING_ANSWER_UNKNOWN",
  "CONTROL_DISABLED",
  "CONTROL_READ_ONLY",
  "PASSWORD_PROTECTED",
  "PROTECTED_IDENTIFICATION",
  "FILE_UPLOAD_UNSUPPORTED",
  "RICH_TEXT_UNSUPPORTED",
  "OPTIONS_UNAVAILABLE",
  "CONTROL_KIND_UNSUPPORTED",
  "CONTROL_SEMANTICS_UNCERTAIN",
  "MODEL_TRUNCATED",
  "WORDING_TRUNCATED",
];
const MISSING_REASONS: readonly MissingRequiredReasonV2[] = [
  "NO_PROPOSED_ANSWER",
  "EXISTING_ANSWER_UNKNOWN",
  "NO_EXECUTABLE_ANSWER",
  "CONTROL_DISABLED",
  "CONTROL_READ_ONLY",
  "PASSWORD_MANUAL_ENTRY_REQUIRED",
  "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED",
  "COMPOSITE_ANSWER_INCOMPLETE",
];
const VIEW_REASONS: readonly FillPlanViewReviewReasonV2[] = [
  "no-answer-bearing-controls",
  "review-page",
  "submission-boundary",
  "identity-uncertain",
];
const CONTROL_TYPES: readonly ApplicationControlType[] = [
  "text",
  "email",
  "telephone",
  "url",
  "password",
  "number",
  "date",
  "month",
  "time",
  "textarea",
  "rich-text",
  "select",
  "combobox",
  "listbox",
  "spinbutton",
  "radio",
  "radio-group",
  "checkbox",
  "checkbox-group",
  "file",
  "unknown",
];
const REQUIREMENTS: readonly ApplicationRequirementState[] = [
  "required",
  "optional",
  "unspecified",
];
const POLICIES: readonly ApplicationAnswerPolicy[] = [
  "deterministic-profile",
  "confirmed-fact-only",
  "explicit-answer-only",
  "manual-only",
  "prohibited",
  "unclassified",
];

function record(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function exact(value: UnknownRecord, keys: readonly string[]) {
  const actual = Object.keys(value).sort();
  return (
    actual.length === keys.length &&
    [...keys].sort().every((key, index) => key === actual[index])
  );
}
function id(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= FILL_PLAN_LIMITS.identifierLength
  );
}
function integer(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
function bounded(value: unknown, length: number): value is string {
  return typeof value === "string" && value.length <= length;
}
export function isProposedAnswerValueV2(
  value: unknown,
): value is ProposedAnswerValueV2 {
  if (
    !record(value) ||
    !ANSWER_TYPES.includes(value.type as ProposedAnswerValueV2["type"])
  )
    return false;
  if (value.type === "text")
    return (
      exact(value, ["type", "value"]) &&
      bounded(value.value, FILL_PLAN_LIMITS.textAnswerLength)
    );
  if (value.type === "boolean")
    return exact(value, ["type", "value"]) && typeof value.value === "boolean";
  if (value.type === "single-option")
    return exact(value, ["type", "optionId"]) && id(value.optionId);
  return (
    exact(value, ["type", "optionIds"]) &&
    Array.isArray(value.optionIds) &&
    value.optionIds.length > 0 &&
    value.optionIds.length <= FILL_PLAN_LIMITS.selectedOptionsPerAnswer &&
    value.optionIds.every(id) &&
    new Set(value.optionIds).size === value.optionIds.length
  );
}
function isControlProposal(value: unknown): value is ProposedControlAnswerV2 {
  return (
    record(value) &&
    ((exact(value, ["controlId", "answer"]) &&
      id(value.controlId) &&
      isProposedAnswerValueV2(value.answer)) ||
      (exact(value, ["controlId", "attempt"]) &&
        id(value.controlId) &&
        value.attempt === "prohibited"))
  );
}
export function isCreateFillPlanRequestV2(
  value: unknown,
): value is CreateFillPlanRequestV2 {
  if (
    !record(value) ||
    !exact(value, [
      "fillPlanVersion",
      "scope",
      "pageInstanceId",
      "applicationViewId",
      "snapshotId",
      "proposedAnswers",
    ]) ||
    value.fillPlanVersion !== 2 ||
    value.scope !== "current-view" ||
    !id(value.pageInstanceId) ||
    !id(value.applicationViewId) ||
    !id(value.snapshotId) ||
    !Array.isArray(value.proposedAnswers) ||
    value.proposedAnswers.length > FILL_PLAN_LIMITS.proposedQuestions
  )
    return false;
  let options = 0;
  const questions = new Set<string>();
  const controls = new Set<string>();
  for (const proposal of value.proposedAnswers) {
    if (
      !record(proposal) ||
      !exact(proposal, ["questionId", "controlAnswers"]) ||
      !id(proposal.questionId) ||
      questions.has(proposal.questionId) ||
      !Array.isArray(proposal.controlAnswers) ||
      proposal.controlAnswers.length === 0 ||
      proposal.controlAnswers.length >
        FILL_PLAN_LIMITS.controlAnswersPerQuestion ||
      !proposal.controlAnswers.every(isControlProposal)
    )
      return false;
    questions.add(proposal.questionId);
    for (const control of proposal.controlAnswers as ProposedControlAnswerV2[]) {
      if (controls.has(control.controlId)) return false;
      controls.add(control.controlId);
      if ("answer" in control)
        options +=
          control.answer.type === "single-option"
            ? 1
            : control.answer.type === "multi-option"
              ? control.answer.optionIds.length
              : 0;
      if (options > FILL_PLAN_LIMITS.totalSelectedOptions) return false;
    }
  }
  return true;
}
function isReview(value: unknown) {
  return (
    record(value) &&
    exact(value, ["kind", "text", "truncated"]) &&
    ["none", "text", "boolean", "options"].includes(value.kind as string) &&
    (value.text === null ||
      bounded(value.text, FILL_PLAN_LIMITS.reviewTextLength)) &&
    typeof value.truncated === "boolean" &&
    (value.kind === "none"
      ? value.text === null
      : typeof value.text === "string")
  );
}
function isControlReview(value: unknown) {
  return (
    record(value) &&
    exact(value, [
      "controlId",
      "controlType",
      "semanticPart",
      "proposedAnswerType",
      "review",
      "disposition",
      "reasonCodes",
    ]) &&
    id(value.controlId) &&
    CONTROL_TYPES.includes(value.controlType as ApplicationControlType) &&
    (value.semanticPart === null || typeof value.semanticPart === "string") &&
    (value.proposedAnswerType === null ||
      ANSWER_TYPES.includes(
        value.proposedAnswerType as ProposedAnswerValueV2["type"],
      )) &&
    isReview(value.review) &&
    DISPOSITIONS.includes(value.disposition as FillPlanDispositionV2) &&
    Array.isArray(value.reasonCodes) &&
    value.reasonCodes.length > 0 &&
    value.reasonCodes.length <= FILL_PLAN_LIMITS.reasonCodesPerEntry &&
    value.reasonCodes.every((reason) =>
      REASONS.includes(reason as FillPlanReasonCodeV2),
    )
  );
}
function isEntry(value: unknown): value is FillPlanEntryV2 {
  return (
    record(value) &&
    exact(value, [
      "planEntryId",
      "questionId",
      "questionLabel",
      "documentOrder",
      "requirementState",
      "answerPolicy",
      "choiceCardinality",
      "controls",
      "disposition",
      "reasonCodes",
      "userReviewRequired",
      "futureExecutionSupported",
    ]) &&
    id(value.planEntryId) &&
    id(value.questionId) &&
    bounded(value.questionLabel, FILL_PLAN_LIMITS.questionLabelLength) &&
    integer(value.documentOrder) &&
    REQUIREMENTS.includes(
      value.requirementState as ApplicationRequirementState,
    ) &&
    POLICIES.includes(value.answerPolicy as ApplicationAnswerPolicy) &&
    (value.choiceCardinality === null ||
      ["single", "multiple", "unknown"].includes(
        value.choiceCardinality as string,
      )) &&
    Array.isArray(value.controls) &&
    value.controls.length <= FILL_PLAN_LIMITS.reviewComponentsPerEntry &&
    value.controls.every(isControlReview) &&
    DISPOSITIONS.includes(value.disposition as FillPlanDispositionV2) &&
    Array.isArray(value.reasonCodes) &&
    value.reasonCodes.length > 0 &&
    value.reasonCodes.length <= FILL_PLAN_LIMITS.reasonCodesPerEntry &&
    value.reasonCodes.every((reason) =>
      REASONS.includes(reason as FillPlanReasonCodeV2),
    ) &&
    typeof value.userReviewRequired === "boolean" &&
    typeof value.futureExecutionSupported === "boolean" &&
    (value.disposition !== "prohibited" ||
      (value.controls.every(
        (item) =>
          record(item) && record(item.review) && item.review.text === null,
      ) &&
        !value.futureExecutionSupported))
  );
}
function isMissing(value: unknown): value is MissingRequiredQuestionV2 {
  return (
    record(value) &&
    exact(value, [
      "questionId",
      "questionLabel",
      "unresolvedControlIds",
      "reason",
    ]) &&
    id(value.questionId) &&
    bounded(value.questionLabel, FILL_PLAN_LIMITS.questionLabelLength) &&
    Array.isArray(value.unresolvedControlIds) &&
    value.unresolvedControlIds.length > 0 &&
    value.unresolvedControlIds.length <=
      FILL_PLAN_LIMITS.unresolvedControlsPerQuestion &&
    value.unresolvedControlIds.every(id) &&
    new Set(value.unresolvedControlIds).size ===
      value.unresolvedControlIds.length &&
    MISSING_REASONS.includes(value.reason as MissingRequiredReasonV2)
  );
}
export function isFillPlanV2(value: unknown): value is FillPlanV2 {
  if (
    !record(value) ||
    !exact(value, [
      "fillPlanVersion",
      "scope",
      "planId",
      "createdAt",
      "sessionId",
      "pageInstanceId",
      "applicationViewId",
      "snapshotId",
      "workerRevision",
      "pagePurpose",
      "status",
      "viewReviewReasons",
      "entries",
      "missingRequired",
      "counts",
      "warnings",
      "truncation",
    ]) ||
    value.fillPlanVersion !== 2 ||
    value.scope !== "current-view" ||
    !id(value.planId) ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !id(value.sessionId) ||
    !id(value.pageInstanceId) ||
    !id(value.applicationViewId) ||
    !id(value.snapshotId) ||
    !integer(value.workerRevision) ||
    ![
      "data-entry",
      "review",
      "review-submit-boundary",
      "confirmation",
      "unknown",
    ].includes(value.pagePurpose as string) ||
    !["ready", "needs-review", "blocked", "invalid"].includes(
      value.status as string,
    ) ||
    !Array.isArray(value.viewReviewReasons) ||
    value.viewReviewReasons.length > FILL_PLAN_LIMITS.viewReviewReasons ||
    !value.viewReviewReasons.every((reason) =>
      VIEW_REASONS.includes(reason as FillPlanViewReviewReasonV2),
    ) ||
    !Array.isArray(value.entries) ||
    value.entries.length > FILL_PLAN_LIMITS.planEntries ||
    !value.entries.every(isEntry) ||
    !Array.isArray(value.missingRequired) ||
    value.missingRequired.length > FILL_PLAN_LIMITS.missingRequiredEntries ||
    !value.missingRequired.every(isMissing) ||
    !record(value.counts) ||
    !exact(value.counts, DISPOSITIONS) ||
    !DISPOSITIONS.every((key) =>
      integer((value.counts as UnknownRecord)[key]),
    ) ||
    !Array.isArray(value.warnings) ||
    value.warnings.length > FILL_PLAN_LIMITS.warnings ||
    !value.warnings.every((warning) =>
      bounded(warning, FILL_PLAN_LIMITS.warningLength),
    ) ||
    !record(value.truncation) ||
    !exact(value.truncation, [
      "truncated",
      "omittedPlanEntries",
      "omittedMissingRequired",
      "omittedWarnings",
    ]) ||
    typeof value.truncation.truncated !== "boolean" ||
    !integer(value.truncation.omittedPlanEntries) ||
    !integer(value.truncation.omittedMissingRequired) ||
    !integer(value.truncation.omittedWarnings)
  )
    return false;
  const entries = value.entries as FillPlanEntryV2[];
  const counts = value.counts as unknown as FillPlanDispositionCountsV2;
  if (
    DISPOSITIONS.some(
      (key) =>
        counts[key] !==
        entries.filter((entry) => entry.disposition === key).length,
    )
  )
    return false;
  if (
    (counts.prohibited > 0 && value.status !== "blocked") ||
    (counts.invalid > 0 && value.status !== "invalid") ||
    (value.status === "ready" &&
      (entries.some((entry) => entry.disposition !== "ready") ||
        value.missingRequired.length > 0 ||
        value.warnings.length > 0 ||
        value.viewReviewReasons.length > 0))
  )
    return false;
  if (
    value.status === "needs-review" &&
    counts["needs-review"] === 0 &&
    counts["manual-only"] === 0 &&
    value.missingRequired.length === 0 &&
    value.warnings.length === 0 &&
    value.viewReviewReasons.length === 0
  )
    return false;
  return (
    new Set(entries.map((entry) => entry.planEntryId)).size === entries.length
  );
}
