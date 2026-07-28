import type { ApplicationControlType } from "./application-page-model";

export const FILL_PLAN_VERSION = 1 as const;

export const FILL_PLAN_LIMITS = {
  identifierLength: 128,
  proposedAnswers: 250,
  textAnswerLength: 5_000,
  selectedOptionsPerAnswer: 100,
  totalSelectedOptions: 500,
  planEntries: 250,
  missingRequiredEntries: 250,
  warnings: 50,
  reasonCodesPerEntry: 10,
  reviewTextLength: 500,
  questionLabelLength: 300,
  warningLength: 300,
} as const;

export type ProposedAnswerValue =
  | { type: "text"; value: string }
  | { type: "boolean"; value: boolean }
  | { type: "single-option"; optionId: string }
  | { type: "multi-option"; optionIds: string[] };

export interface ProposedAnswerV1 {
  questionId: string;
  controlId: string;
  answer: ProposedAnswerValue;
}

export interface CreateFillPlanRequestV1 {
  fillPlanVersion: typeof FILL_PLAN_VERSION;
  pageInstanceId: string;
  snapshotId: string;
  proposedAnswers: ProposedAnswerV1[];
}

export type FillPlanStatus = "ready" | "needs-review" | "blocked" | "invalid";
export type FillPlanDisposition =
  "ready" | "needs-review" | "manual-only" | "prohibited" | "invalid";

export type FillPlanReasonCode =
  | "ANSWER_READY"
  | "ANSWER_REQUIRED"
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
  | "MODEL_TRUNCATED";

export interface FillPlanReviewRepresentationV1 {
  kind: "none" | "text" | "boolean" | "options";
  text: string | null;
  truncated: boolean;
}

export interface FillPlanEntryV1 {
  planEntryId: string;
  questionId: string;
  controlId: string;
  questionLabel: string;
  controlKind: ApplicationControlType;
  documentOrder: number;
  proposedAnswerType: ProposedAnswerValue["type"] | null;
  review: FillPlanReviewRepresentationV1;
  disposition: FillPlanDisposition;
  reasonCodes: FillPlanReasonCode[];
  required: boolean;
  userReviewRequired: boolean;
  futureExecutionSupported: boolean;
}

export type MissingRequiredReason =
  | "NO_PROPOSED_ANSWER"
  | "EXISTING_ANSWER_UNKNOWN"
  | "NO_EXECUTABLE_ANSWER"
  | "CONTROL_DISABLED"
  | "CONTROL_READ_ONLY"
  | "PASSWORD_MANUAL_ENTRY_REQUIRED"
  | "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED";

export interface MissingRequiredQuestionV1 {
  questionId: string;
  controlId: string;
  questionLabel: string;
  reason: MissingRequiredReason;
}

export type FillPlanDispositionCounts = Record<FillPlanDisposition, number>;

export interface FillPlanTruncationV1 {
  truncated: boolean;
  omittedPlanEntries: number;
  omittedMissingRequired: number;
  omittedWarnings: number;
}

export interface FillPlanV1 {
  fillPlanVersion: typeof FILL_PLAN_VERSION;
  planId: string;
  createdAt: string;
  sessionId: string;
  pageInstanceId: string;
  snapshotId: string;
  workerRevision: number;
  status: FillPlanStatus;
  entries: FillPlanEntryV1[];
  missingRequired: MissingRequiredQuestionV1[];
  counts: FillPlanDispositionCounts;
  warnings: string[];
  truncation: FillPlanTruncationV1;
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
const CONTROL_KINDS: readonly ApplicationControlType[] = [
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
  "button-like",
  "unknown",
];
const DISPOSITIONS: readonly FillPlanDisposition[] = [
  "ready",
  "needs-review",
  "manual-only",
  "prohibited",
  "invalid",
];
const REASON_CODES: readonly FillPlanReasonCode[] = [
  "ANSWER_READY",
  "ANSWER_REQUIRED",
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
];
const MISSING_REASONS: readonly MissingRequiredReason[] = [
  "NO_PROPOSED_ANSWER",
  "EXISTING_ANSWER_UNKNOWN",
  "NO_EXECUTABLE_ANSWER",
  "CONTROL_DISABLED",
  "CONTROL_READ_ONLY",
  "PASSWORD_MANUAL_ENTRY_REQUIRED",
  "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED",
];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: UnknownRecord, keys: readonly string[]) {
  const actual = Object.keys(value).sort();
  return (
    actual.length === keys.length &&
    keys
      .slice()
      .sort()
      .every((key, index) => key === actual[index])
  );
}

function isBoundedIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= FILL_PLAN_LIMITS.identifierLength
  );
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length <= maximum;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

export function isProposedAnswerValue(
  value: unknown,
): value is ProposedAnswerValue {
  if (
    !isRecord(value) ||
    !ANSWER_TYPES.includes(value.type as ProposedAnswerValue["type"])
  )
    return false;
  if (value.type === "text") {
    return (
      hasExactKeys(value, ["type", "value"]) &&
      isBoundedString(value.value, FILL_PLAN_LIMITS.textAnswerLength)
    );
  }
  if (value.type === "boolean") {
    return (
      hasExactKeys(value, ["type", "value"]) && typeof value.value === "boolean"
    );
  }
  if (value.type === "single-option") {
    return (
      hasExactKeys(value, ["type", "optionId"]) &&
      isBoundedIdentifier(value.optionId)
    );
  }
  return (
    hasExactKeys(value, ["type", "optionIds"]) &&
    Array.isArray(value.optionIds) &&
    value.optionIds.length > 0 &&
    value.optionIds.length <= FILL_PLAN_LIMITS.selectedOptionsPerAnswer &&
    value.optionIds.every(isBoundedIdentifier) &&
    new Set(value.optionIds).size === value.optionIds.length
  );
}

export function isCreateFillPlanRequestV1(
  value: unknown,
): value is CreateFillPlanRequestV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "fillPlanVersion",
      "pageInstanceId",
      "snapshotId",
      "proposedAnswers",
    ]) ||
    value.fillPlanVersion !== FILL_PLAN_VERSION ||
    !isBoundedIdentifier(value.pageInstanceId) ||
    !isBoundedIdentifier(value.snapshotId) ||
    !Array.isArray(value.proposedAnswers) ||
    value.proposedAnswers.length > FILL_PLAN_LIMITS.proposedAnswers
  ) {
    return false;
  }
  let totalOptions = 0;
  const targetKeys = new Set<string>();
  for (const proposal of value.proposedAnswers) {
    if (
      !isRecord(proposal) ||
      !hasExactKeys(proposal, ["questionId", "controlId", "answer"]) ||
      !isBoundedIdentifier(proposal.questionId) ||
      !isBoundedIdentifier(proposal.controlId) ||
      !isProposedAnswerValue(proposal.answer)
    ) {
      return false;
    }
    const targetKey = `${proposal.questionId}\u0000${proposal.controlId}`;
    if (targetKeys.has(targetKey)) return false;
    targetKeys.add(targetKey);
    if (proposal.answer.type === "single-option") totalOptions += 1;
    if (proposal.answer.type === "multi-option")
      totalOptions += proposal.answer.optionIds.length;
    if (totalOptions > FILL_PLAN_LIMITS.totalSelectedOptions) return false;
  }
  return true;
}

function isReview(value: unknown): value is FillPlanReviewRepresentationV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["kind", "text", "truncated"]) &&
    ["none", "text", "boolean", "options"].includes(value.kind as string) &&
    (value.text === null ||
      isBoundedString(value.text, FILL_PLAN_LIMITS.reviewTextLength)) &&
    typeof value.truncated === "boolean" &&
    (value.kind === "none"
      ? value.text === null
      : typeof value.text === "string")
  );
}

function isEntry(value: unknown): value is FillPlanEntryV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "planEntryId",
      "questionId",
      "controlId",
      "questionLabel",
      "controlKind",
      "documentOrder",
      "proposedAnswerType",
      "review",
      "disposition",
      "reasonCodes",
      "required",
      "userReviewRequired",
      "futureExecutionSupported",
    ]) ||
    !isBoundedIdentifier(value.planEntryId) ||
    !isBoundedIdentifier(value.questionId) ||
    !isBoundedIdentifier(value.controlId) ||
    !isBoundedString(
      value.questionLabel,
      FILL_PLAN_LIMITS.questionLabelLength,
    ) ||
    !CONTROL_KINDS.includes(value.controlKind as ApplicationControlType) ||
    !isNonNegativeInteger(value.documentOrder) ||
    (value.proposedAnswerType !== null &&
      !ANSWER_TYPES.includes(
        value.proposedAnswerType as ProposedAnswerValue["type"],
      )) ||
    !isReview(value.review) ||
    !DISPOSITIONS.includes(value.disposition as FillPlanDisposition) ||
    !Array.isArray(value.reasonCodes) ||
    value.reasonCodes.length === 0 ||
    value.reasonCodes.length > FILL_PLAN_LIMITS.reasonCodesPerEntry ||
    !value.reasonCodes.every((reason) =>
      REASON_CODES.includes(reason as FillPlanReasonCode),
    ) ||
    new Set(value.reasonCodes).size !== value.reasonCodes.length ||
    typeof value.required !== "boolean" ||
    typeof value.userReviewRequired !== "boolean" ||
    typeof value.futureExecutionSupported !== "boolean"
  ) {
    return false;
  }
  return (
    value.disposition !== "prohibited" ||
    (value.review.kind === "none" &&
      value.review.text === null &&
      value.review.truncated === false &&
      value.futureExecutionSupported === false)
  );
}

function isMissingRequired(value: unknown): value is MissingRequiredQuestionV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, [
      "questionId",
      "controlId",
      "questionLabel",
      "reason",
    ]) &&
    isBoundedIdentifier(value.questionId) &&
    isBoundedIdentifier(value.controlId) &&
    isBoundedString(
      value.questionLabel,
      FILL_PLAN_LIMITS.questionLabelLength,
    ) &&
    MISSING_REASONS.includes(value.reason as MissingRequiredReason)
  );
}

export function isFillPlanV1(value: unknown): value is FillPlanV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "fillPlanVersion",
      "planId",
      "createdAt",
      "sessionId",
      "pageInstanceId",
      "snapshotId",
      "workerRevision",
      "status",
      "entries",
      "missingRequired",
      "counts",
      "warnings",
      "truncation",
    ]) ||
    value.fillPlanVersion !== FILL_PLAN_VERSION ||
    !isBoundedIdentifier(value.planId) ||
    !isBoundedIdentifier(value.sessionId) ||
    !isBoundedIdentifier(value.pageInstanceId) ||
    !isBoundedIdentifier(value.snapshotId) ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !isNonNegativeInteger(value.workerRevision) ||
    !["ready", "needs-review", "blocked", "invalid"].includes(
      value.status as string,
    ) ||
    !Array.isArray(value.entries) ||
    value.entries.length > FILL_PLAN_LIMITS.planEntries ||
    !value.entries.every(isEntry) ||
    !Array.isArray(value.missingRequired) ||
    value.missingRequired.length > FILL_PLAN_LIMITS.missingRequiredEntries ||
    !value.missingRequired.every(isMissingRequired) ||
    !Array.isArray(value.warnings) ||
    value.warnings.length > FILL_PLAN_LIMITS.warnings ||
    !value.warnings.every((warning) =>
      isBoundedString(warning, FILL_PLAN_LIMITS.warningLength),
    ) ||
    !isRecord(value.counts) ||
    !hasExactKeys(value.counts, DISPOSITIONS) ||
    !DISPOSITIONS.every((disposition) =>
      isNonNegativeInteger((value.counts as UnknownRecord)[disposition]),
    ) ||
    !isRecord(value.truncation) ||
    !hasExactKeys(value.truncation, [
      "truncated",
      "omittedPlanEntries",
      "omittedMissingRequired",
      "omittedWarnings",
    ]) ||
    typeof value.truncation.truncated !== "boolean" ||
    !isNonNegativeInteger(value.truncation.omittedPlanEntries) ||
    !isNonNegativeInteger(value.truncation.omittedMissingRequired) ||
    !isNonNegativeInteger(value.truncation.omittedWarnings)
  ) {
    return false;
  }
  const entries = value.entries as FillPlanEntryV1[];
  const counts = value.counts as unknown as FillPlanDispositionCounts;
  if (
    DISPOSITIONS.some(
      (disposition) =>
        counts[disposition] !==
        entries.filter((entry) => entry.disposition === disposition).length,
    )
  )
    return false;
  if (
    new Set(entries.map((entry) => entry.planEntryId)).size !== entries.length
  )
    return false;
  if (
    !entries.every(
      (entry, index) =>
        index === 0 || entries[index - 1]!.documentOrder <= entry.documentOrder,
    )
  ) {
    return false;
  }
  const missingRequired = value.missingRequired as MissingRequiredQuestionV1[];
  if (
    new Set(
      missingRequired.map(
        (entry) => `${entry.questionId}\u0000${entry.controlId}`,
      ),
    ).size !== missingRequired.length
  ) {
    return false;
  }
  const status = value.status as FillPlanStatus;
  if (counts.prohibited > 0 && status !== "blocked") return false;
  if (counts.invalid > 0 && status !== "invalid") return false;
  if (status === "blocked" && counts.prohibited === 0) return false;
  if (status === "invalid" && counts.invalid === 0) return false;
  if (
    status === "ready" &&
    (entries.some((entry) => entry.disposition !== "ready") ||
      missingRequired.length > 0 ||
      value.warnings.length > 0)
  ) {
    return false;
  }
  if (
    status === "needs-review" &&
    counts["needs-review"] === 0 &&
    counts["manual-only"] === 0 &&
    missingRequired.length === 0 &&
    value.warnings.length === 0
  ) {
    return false;
  }
  return true;
}
