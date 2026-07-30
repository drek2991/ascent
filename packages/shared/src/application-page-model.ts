export const APPLICATION_PAGE_MODEL_VERSION = 2 as const;

export const APPLICATION_PAGE_MODEL_LIMITS = {
  identifierLength: 128,
  urlLength: 2_048,
  questionLabelLength: 4_096,
  questionDescriptionLength: 4_096,
  validationMessageLength: 2_048,
  pageMessageLength: 2_048,
  sectionLabelLength: 1_024,
  sectionDescriptionLength: 2_048,
  recordLabelLength: 1_024,
  collectionLabelLength: 1_024,
  formLabelLength: 1_024,
  frameTitleLength: 1_024,
  optionLabelLength: 1_024,
  actionLabelLength: 512,
  controlNameLength: 1_024,
  fileInstructionLength: 1_024,
  diagnosticTextLength: 300,
  evidenceTextLength: 300,
  identityStaticTokenLength: 256,
  nativeTypeLength: 40,
  atsEvidenceLength: 120,
  atsEvidence: 6,
  frames: 20,
  forms: 20,
  sections: 75,
  repeatableCollections: 30,
  recordsPerCollection: 30,
  repeatableRecords: 150,
  questions: 250,
  controlsPerQuestion: 12,
  controls: 300,
  optionsPerControl: 100,
  options: 500,
  actions: 75,
  pageMessages: 50,
  validationMessagesPerQuestion: 10,
  evidencePerObject: 8,
  fileAcceptedTypes: 20,
  fileInstructionSummaries: 4,
  identityProjectionBytes: 128_000,
  mutationRecordsPerCallback: 250,
  mutationQueueSignals: 1,
  truncationReasons: 12,
} as const;

export type ApplicationAtsClassification = "workday" | "greenhouse" | "unknown";
export type ApplicationPagePurpose =
  | "data-entry"
  | "review"
  | "review-submit-boundary"
  | "confirmation"
  | "unknown";
export type ApplicationRequirementState =
  "required" | "optional" | "unspecified";
export type ApplicationChoiceCardinality = "single" | "multiple" | "unknown";
export type ApplicationAnswerPolicy =
  | "deterministic-profile"
  | "confirmed-fact-only"
  | "explicit-answer-only"
  | "manual-only"
  | "prohibited"
  | "unclassified";
export type ApplicationControlType =
  | "text"
  | "email"
  | "telephone"
  | "url"
  | "password"
  | "number"
  | "date"
  | "month"
  | "time"
  | "textarea"
  | "rich-text"
  | "select"
  | "combobox"
  | "listbox"
  | "spinbutton"
  | "radio"
  | "radio-group"
  | "checkbox"
  | "checkbox-group"
  | "file"
  | "unknown";
export type ApplicationControlSemanticPart =
  | "month"
  | "day"
  | "year"
  | "country-code"
  | "phone-number"
  | "given-name"
  | "middle-name"
  | "family-name";
export type ApplicationControlInteractionMode =
  "native" | "aria" | "button-proxy" | "visible-proxy" | "unknown";
export type ApplicationActionKind =
  | "add-record"
  | "remove-record"
  | "edit-record"
  | "remove-file"
  | "replace-file"
  | "save-and-continue"
  | "back"
  | "review"
  | "submit"
  | "other";
export type ApplicationMessageSeverity =
  "info" | "warning" | "error" | "success" | "unknown";
export type ApplicationValidationState = "valid" | "invalid" | "unknown";
export type ApplicationPageStabilizationStatus =
  "stable" | "timed-out" | "incomplete";
export type ApplicationQuestionExistingAnswer = true | false | "unknown";
export type ApplicationSelectionState = "selected" | "not-selected" | "unknown";
export type ApplicationIdentityReliability = "reliable" | "uncertain";

export type ApplicationEvidenceSource = "generic" | "workday";
export type ApplicationRequirementRuleId =
  | "native-required"
  | "aria-required"
  | "group-required"
  | "visible-required-text"
  | "visible-required-marker"
  | "explicit-optional-text"
  | "workday-required-marker"
  | "workday-required-metadata"
  | "workday-optional-metadata"
  | "requirement-conflict";
export type ApplicationRequirementEvidenceCategory =
  | "native-attribute"
  | "aria-state"
  | "associated-group"
  | "associated-visible-marker"
  | "ats-metadata";
export type ApplicationPagePurposeRuleId =
  | "answer-controls-observed"
  | "review-structure-observed"
  | "dangerous-submit-observed"
  | "confirmation-structure-observed"
  | "workday-active-review-step"
  | "workday-active-confirmation-step";
export type ApplicationAnswerPolicyRuleId =
  | "protected-social-security"
  | "protected-national-identification"
  | "protected-taxpayer-identification"
  | "manual-password"
  | "manual-authentication-challenge"
  | "manual-secure-upload"
  | "explicit-demographic"
  | "explicit-veteran"
  | "explicit-disability"
  | "explicit-relationship"
  | "confirmed-work-authorization"
  | "confirmed-sponsorship"
  | "confirmed-government-employment"
  | "confirmed-prior-company-employment"
  | "confirmed-employee-status"
  | "confirmed-citizenship-screening"
  | "confirmed-non-compete"
  | "profile-name"
  | "profile-contact"
  | "profile-address"
  | "profile-education"
  | "profile-employment"
  | "profile-language"
  | "profile-linkedin"
  | "profile-availability"
  | "policy-conflict";
export type ApplicationAnswerPolicyEvidenceCategory =
  "label" | "autocomplete" | "control-type" | "ats-metadata";
export type ApplicationStructureRuleId =
  | "native-form"
  | "native-fieldset"
  | "aria-region"
  | "aria-group"
  | "heading-owner"
  | "native-radio-group"
  | "aria-radio-group"
  | "native-checkbox-group"
  | "aria-choice-group"
  | "composite-explicit-owner"
  | "repeatable-sibling-records"
  | "repeatable-add-action"
  | "workday-form-field"
  | "workday-select-widget"
  | "workday-date-components"
  | "workday-repeatable-records"
  | "workday-add-record"
  | "workday-single-choice";

export interface ApplicationTextV2 {
  text: string;
  truncated: boolean;
  originalLength: number;
}

export interface ApplicationRequirementEvidenceV2 {
  ruleId: ApplicationRequirementRuleId;
  category: ApplicationRequirementEvidenceCategory;
  source: ApplicationEvidenceSource;
}

export interface ApplicationPurposeEvidenceV2 {
  ruleId: ApplicationPagePurposeRuleId;
  source: ApplicationEvidenceSource;
}

export interface ApplicationAnswerPolicyEvidenceV2 {
  ruleId: ApplicationAnswerPolicyRuleId;
  category: ApplicationAnswerPolicyEvidenceCategory;
  source: ApplicationEvidenceSource;
}

export interface ApplicationStructureEvidenceV2 {
  ruleId: ApplicationStructureRuleId;
  source: ApplicationEvidenceSource;
}

export interface ApplicationAnswerPolicyClassificationV2 {
  policy: ApplicationAnswerPolicy;
  evidence: ApplicationAnswerPolicyEvidenceV2[];
}

export interface ApplicationStructuralConstraintsV2 {
  minLength: number | null;
  maxLength: number | null;
  minValue: number | null;
  maxValue: number | null;
  step: number | null;
  patternPresent: boolean;
}

export interface ApplicationOptionV2 {
  optionId: string;
  label: ApplicationTextV2;
  disabled: boolean;
  selectionState: ApplicationSelectionState;
  order: number;
}

export interface ApplicationFileUploadV2 {
  acceptedTypes: string[];
  multiple: boolean;
  existingFileState: "present" | "absent" | "unknown";
  instructionSummaries: ApplicationTextV2[];
}

export interface ApplicationControlV2 {
  controlId: string;
  controlType: ApplicationControlType;
  nativeType: string | null;
  accessibleName: ApplicationTextV2;
  order: number;
  semanticPart: ApplicationControlSemanticPart | null;
  interactionMode: ApplicationControlInteractionMode;
  requirementState: ApplicationRequirementState;
  requirementEvidence: ApplicationRequirementEvidenceV2[];
  disabled: boolean;
  readOnly: boolean;
  hasExistingAnswer: ApplicationQuestionExistingAnswer;
  autocomplete: string | null;
  constraints: ApplicationStructuralConstraintsV2;
  choiceCardinality: ApplicationChoiceCardinality | null;
  options: ApplicationOptionV2[];
  fileUpload: ApplicationFileUploadV2 | null;
  truncated: boolean;
}

export interface ApplicationValidationMessageV2 {
  messageId: string;
  severity: ApplicationMessageSeverity;
  text: ApplicationTextV2;
}

export interface ApplicationQuestionV2 {
  questionId: string;
  frameId: string;
  formId: string | null;
  sectionId: string | null;
  recordId: string | null;
  label: ApplicationTextV2;
  description: ApplicationTextV2 | null;
  order: number;
  documentOrder: number;
  composition: "single-control" | "composite";
  requirementState: ApplicationRequirementState;
  requirementEvidence: ApplicationRequirementEvidenceV2[];
  choiceCardinality: ApplicationChoiceCardinality | null;
  answerPolicy: ApplicationAnswerPolicyClassificationV2;
  disabled: boolean;
  readOnly: boolean;
  hasExistingAnswer: ApplicationQuestionExistingAnswer;
  validationState: ApplicationValidationState;
  controls: ApplicationControlV2[];
  validationMessages: ApplicationValidationMessageV2[];
  truncated: boolean;
}

export interface ApplicationFrameV2 {
  frameId: string;
  parentFrameId: string | null;
  title: ApplicationTextV2;
  url: string | null;
  mainFrame: boolean;
  sameOrigin: boolean;
  accessible: boolean;
  inspected: boolean;
  warning: ApplicationTextV2 | null;
  truncated: boolean;
}

export interface ApplicationFormV2 {
  formId: string;
  frameId: string;
  label: ApplicationTextV2;
  order: number;
  structureEvidence: ApplicationStructureEvidenceV2[];
  truncated: boolean;
}

export interface ApplicationSectionV2 {
  sectionId: string;
  frameId: string;
  formId: string | null;
  parentSectionId: string | null;
  title: ApplicationTextV2;
  description: ApplicationTextV2 | null;
  order: number;
  documentOrder: number;
  questionIds: string[];
  collectionIds: string[];
  structureEvidence: ApplicationStructureEvidenceV2[];
  truncated: boolean;
}

export interface ApplicationRepeatableCollectionV2 {
  collectionId: string;
  frameId: string;
  sectionId: string;
  label: ApplicationTextV2;
  order: number;
  recordIds: string[];
  addActionId: string | null;
  structureEvidence: ApplicationStructureEvidenceV2[];
  truncated: boolean;
}

export interface ApplicationRepeatableRecordV2 {
  recordId: string;
  collectionId: string;
  label: ApplicationTextV2;
  order: number;
  questionIds: string[];
  actionIds: string[];
  truncated: boolean;
}

export interface ApplicationActionV2 {
  actionId: string;
  frameId: string;
  formId: string | null;
  sectionId: string | null;
  questionId: string | null;
  controlId: string | null;
  collectionId: string | null;
  recordId: string | null;
  label: ApplicationTextV2;
  actionKind: ApplicationActionKind;
  order: number;
  disabled: boolean;
  dangerous: boolean;
  truncated: boolean;
}

export interface ApplicationMessageV2 {
  messageId: string;
  frameId: string;
  questionId: string | null;
  severity: ApplicationMessageSeverity;
  text: ApplicationTextV2;
}

export interface ApplicationViewSummaryV2 {
  forms: number;
  sections: number;
  repeatableCollections: number;
  repeatableRecords: number;
  questions: number;
  controls: number;
  actions: number;
  requiredQuestions: number;
  optionalQuestions: number;
  unspecifiedQuestions: number;
}

export type ApplicationPageModelCollection =
  | "frames"
  | "forms"
  | "sections"
  | "repeatableCollections"
  | "repeatableRecords"
  | "questions"
  | "controls"
  | "options"
  | "actions"
  | "messages"
  | "evidence";
export type ApplicationPageModelCollectionCounts = Record<
  ApplicationPageModelCollection,
  number
>;

export interface ApplicationPageModelTruncationV2 {
  truncated: boolean;
  reasons: ApplicationPageModelCollection[];
  omitted: ApplicationPageModelCollectionCounts;
  identityAffected: boolean;
}

export interface ApplicationPageModelV2 {
  applicationPageModelVersion: typeof APPLICATION_PAGE_MODEL_VERSION;
  scope: "current-view";
  pageInstanceId: string;
  applicationViewId: string;
  identityReliability: ApplicationIdentityReliability;
  snapshotId: string;
  requestedUrl: string;
  finalUrl: string;
  title: ApplicationTextV2;
  capturedAt: string;
  revision: number;
  stabilizationStatus: ApplicationPageStabilizationStatus;
  probableAts: ApplicationAtsClassification;
  atsEvidence: string[];
  pagePurpose: ApplicationPagePurpose;
  pagePurposeEvidence: ApplicationPurposeEvidenceV2[];
  summary: ApplicationViewSummaryV2;
  frames: ApplicationFrameV2[];
  forms: ApplicationFormV2[];
  sections: ApplicationSectionV2[];
  repeatableCollections: ApplicationRepeatableCollectionV2[];
  repeatableRecords: ApplicationRepeatableRecordV2[];
  questions: ApplicationQuestionV2[];
  actions: ApplicationActionV2[];
  messages: ApplicationMessageV2[];
  truncation: ApplicationPageModelTruncationV2;
}

export interface ApplicationPageModelValidationError {
  code: "PAGE_MODEL_INVALID";
  message: string;
}
export type ApplicationPageModelValidationResult =
  | { ok: true; model: ApplicationPageModelV2 }
  | { ok: false; error: ApplicationPageModelValidationError };

interface UnknownRecord {
  [key: string]: unknown;
}
const COLLECTIONS: readonly ApplicationPageModelCollection[] = [
  "frames",
  "forms",
  "sections",
  "repeatableCollections",
  "repeatableRecords",
  "questions",
  "controls",
  "options",
  "actions",
  "messages",
  "evidence",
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
const ACTION_KINDS: readonly ApplicationActionKind[] = [
  "add-record",
  "remove-record",
  "edit-record",
  "remove-file",
  "replace-file",
  "save-and-continue",
  "back",
  "review",
  "submit",
  "other",
];
const REQUIREMENT_RULES: readonly ApplicationRequirementRuleId[] = [
  "native-required",
  "aria-required",
  "group-required",
  "visible-required-text",
  "visible-required-marker",
  "explicit-optional-text",
  "workday-required-marker",
  "workday-required-metadata",
  "workday-optional-metadata",
  "requirement-conflict",
];
const REQUIREMENT_CATEGORIES: readonly ApplicationRequirementEvidenceCategory[] =
  [
    "native-attribute",
    "aria-state",
    "associated-group",
    "associated-visible-marker",
    "ats-metadata",
  ];
const PURPOSE_RULES: readonly ApplicationPagePurposeRuleId[] = [
  "answer-controls-observed",
  "review-structure-observed",
  "dangerous-submit-observed",
  "confirmation-structure-observed",
  "workday-active-review-step",
  "workday-active-confirmation-step",
];
const POLICY_RULES: readonly ApplicationAnswerPolicyRuleId[] = [
  "protected-social-security",
  "protected-national-identification",
  "protected-taxpayer-identification",
  "manual-password",
  "manual-authentication-challenge",
  "manual-secure-upload",
  "explicit-demographic",
  "explicit-veteran",
  "explicit-disability",
  "explicit-relationship",
  "confirmed-work-authorization",
  "confirmed-sponsorship",
  "confirmed-government-employment",
  "confirmed-prior-company-employment",
  "confirmed-employee-status",
  "confirmed-citizenship-screening",
  "confirmed-non-compete",
  "profile-name",
  "profile-contact",
  "profile-address",
  "profile-education",
  "profile-employment",
  "profile-language",
  "profile-linkedin",
  "profile-availability",
  "policy-conflict",
];
const POLICY_CATEGORIES: readonly ApplicationAnswerPolicyEvidenceCategory[] = [
  "label",
  "autocomplete",
  "control-type",
  "ats-metadata",
];
const STRUCTURE_RULES: readonly ApplicationStructureRuleId[] = [
  "native-form",
  "native-fieldset",
  "aria-region",
  "aria-group",
  "heading-owner",
  "native-radio-group",
  "aria-radio-group",
  "native-checkbox-group",
  "aria-choice-group",
  "composite-explicit-owner",
  "repeatable-sibling-records",
  "repeatable-add-action",
  "workday-form-field",
  "workday-select-widget",
  "workday-date-components",
  "workday-repeatable-records",
  "workday-add-record",
  "workday-single-choice",
];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function exact(value: UnknownRecord, keys: readonly string[]) {
  const actual = Object.keys(value).sort();
  return (
    actual.length === keys.length &&
    [...keys].sort().every((key, index) => key === actual[index])
  );
}
function isInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= APPLICATION_PAGE_MODEL_LIMITS.identifierLength
  );
}
function isText(value: unknown, maximum: number): value is ApplicationTextV2 {
  return (
    isRecord(value) &&
    exact(value, ["text", "truncated", "originalLength"]) &&
    typeof value.text === "string" &&
    value.text.length <= maximum &&
    typeof value.truncated === "boolean" &&
    isInteger(value.originalLength) &&
    value.originalLength >= value.text.length &&
    value.truncated === value.originalLength > value.text.length
  );
}
function isSafeUrl(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > APPLICATION_PAGE_MODEL_LIMITS.urlLength
  )
    return false;
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
function isNullableId(value: unknown) {
  return value === null || isId(value);
}
function isRequirementEvidence(
  value: unknown,
): value is ApplicationRequirementEvidenceV2 {
  return (
    isRecord(value) &&
    exact(value, ["ruleId", "category", "source"]) &&
    REQUIREMENT_RULES.includes(value.ruleId as ApplicationRequirementRuleId) &&
    REQUIREMENT_CATEGORIES.includes(
      value.category as ApplicationRequirementEvidenceCategory,
    ) &&
    ["generic", "workday"].includes(value.source as string)
  );
}
function isPurposeEvidence(
  value: unknown,
): value is ApplicationPurposeEvidenceV2 {
  return (
    isRecord(value) &&
    exact(value, ["ruleId", "source"]) &&
    PURPOSE_RULES.includes(value.ruleId as ApplicationPagePurposeRuleId) &&
    ["generic", "workday"].includes(value.source as string)
  );
}
function isPolicyEvidence(
  value: unknown,
): value is ApplicationAnswerPolicyEvidenceV2 {
  return (
    isRecord(value) &&
    exact(value, ["ruleId", "category", "source"]) &&
    POLICY_RULES.includes(value.ruleId as ApplicationAnswerPolicyRuleId) &&
    POLICY_CATEGORIES.includes(
      value.category as ApplicationAnswerPolicyEvidenceCategory,
    ) &&
    ["generic", "workday"].includes(value.source as string)
  );
}
function isStructureEvidence(
  value: unknown,
): value is ApplicationStructureEvidenceV2 {
  return (
    isRecord(value) &&
    exact(value, ["ruleId", "source"]) &&
    STRUCTURE_RULES.includes(value.ruleId as ApplicationStructureRuleId) &&
    ["generic", "workday"].includes(value.source as string)
  );
}
function evidenceArray(value: unknown, validate: (item: unknown) => boolean) {
  return (
    Array.isArray(value) &&
    value.length <= APPLICATION_PAGE_MODEL_LIMITS.evidencePerObject &&
    value.every(validate)
  );
}
function isConstraints(
  value: unknown,
): value is ApplicationStructuralConstraintsV2 {
  if (
    !isRecord(value) ||
    !exact(value, [
      "minLength",
      "maxLength",
      "minValue",
      "maxValue",
      "step",
      "patternPresent",
    ])
  )
    return false;
  const nullableInt = (item: unknown) => item === null || isInteger(item);
  const nullableNumber = (item: unknown) =>
    item === null || (typeof item === "number" && Number.isFinite(item));
  return (
    nullableInt(value.minLength) &&
    nullableInt(value.maxLength) &&
    (value.minLength === null ||
      value.maxLength === null ||
      Number(value.minLength) <= Number(value.maxLength)) &&
    nullableNumber(value.minValue) &&
    nullableNumber(value.maxValue) &&
    (value.minValue === null ||
      value.maxValue === null ||
      Number(value.minValue) <= Number(value.maxValue)) &&
    nullableNumber(value.step) &&
    (value.step === null || Number(value.step) > 0) &&
    typeof value.patternPresent === "boolean"
  );
}
function requirementConsistent(state: unknown, evidence: unknown[]) {
  if (!["required", "optional", "unspecified"].includes(state as string))
    return false;
  const required = evidence.some(
    (item) =>
      isRecord(item) &&
      ![
        "explicit-optional-text",
        "workday-optional-metadata",
        "requirement-conflict",
      ].includes(item.ruleId as string),
  );
  const optional = evidence.some(
    (item) =>
      isRecord(item) &&
      ["explicit-optional-text", "workday-optional-metadata"].includes(
        item.ruleId as string,
      ),
  );
  return state === "required"
    ? required && !optional
    : state === "optional"
      ? optional && !required
      : !required || optional;
}
function hasUniqueIds(items: unknown[], key: string) {
  const ids = items.map((item) => (isRecord(item) ? item[key] : undefined));
  return ids.every(isId) && new Set(ids).size === ids.length;
}
function contiguous(items: unknown[]) {
  return items.every((item, index) => isRecord(item) && item.order === index);
}

function isOption(value: unknown): value is ApplicationOptionV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "optionId",
      "label",
      "disabled",
      "selectionState",
      "order",
    ]) &&
    isId(value.optionId) &&
    isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.optionLabelLength) &&
    typeof value.disabled === "boolean" &&
    ["selected", "not-selected", "unknown"].includes(
      value.selectionState as string,
    ) &&
    isInteger(value.order)
  );
}
function isFileUpload(value: unknown): value is ApplicationFileUploadV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "acceptedTypes",
      "multiple",
      "existingFileState",
      "instructionSummaries",
    ]) &&
    Array.isArray(value.acceptedTypes) &&
    value.acceptedTypes.length <=
      APPLICATION_PAGE_MODEL_LIMITS.fileAcceptedTypes &&
    value.acceptedTypes.every(
      (item) =>
        typeof item === "string" && item.length > 0 && item.length <= 120,
    ) &&
    new Set(value.acceptedTypes).size === value.acceptedTypes.length &&
    typeof value.multiple === "boolean" &&
    ["present", "absent", "unknown"].includes(
      value.existingFileState as string,
    ) &&
    Array.isArray(value.instructionSummaries) &&
    value.instructionSummaries.length <=
      APPLICATION_PAGE_MODEL_LIMITS.fileInstructionSummaries &&
    value.instructionSummaries.every((item) =>
      isText(item, APPLICATION_PAGE_MODEL_LIMITS.fileInstructionLength),
    )
  );
}
function isControl(value: unknown): value is ApplicationControlV2 {
  if (
    !isRecord(value) ||
    !exact(value, [
      "controlId",
      "controlType",
      "nativeType",
      "accessibleName",
      "order",
      "semanticPart",
      "interactionMode",
      "requirementState",
      "requirementEvidence",
      "disabled",
      "readOnly",
      "hasExistingAnswer",
      "autocomplete",
      "constraints",
      "choiceCardinality",
      "options",
      "fileUpload",
      "truncated",
    ])
  )
    return false;
  if (
    !isId(value.controlId) ||
    !CONTROL_TYPES.includes(value.controlType as ApplicationControlType) ||
    !(
      value.nativeType === null ||
      (typeof value.nativeType === "string" &&
        value.nativeType.length <=
          APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength)
    ) ||
    !isText(
      value.accessibleName,
      APPLICATION_PAGE_MODEL_LIMITS.controlNameLength,
    ) ||
    !isInteger(value.order) ||
    !(
      value.semanticPart === null ||
      [
        "month",
        "day",
        "year",
        "country-code",
        "phone-number",
        "given-name",
        "middle-name",
        "family-name",
      ].includes(value.semanticPart as string)
    ) ||
    !["native", "aria", "button-proxy", "visible-proxy", "unknown"].includes(
      value.interactionMode as string,
    ) ||
    !evidenceArray(value.requirementEvidence, isRequirementEvidence) ||
    !requirementConsistent(
      value.requirementState,
      value.requirementEvidence as unknown[],
    ) ||
    typeof value.disabled !== "boolean" ||
    typeof value.readOnly !== "boolean" ||
    ![true, false, "unknown"].includes(
      value.hasExistingAnswer as ApplicationQuestionExistingAnswer,
    ) ||
    !(
      value.autocomplete === null ||
      (typeof value.autocomplete === "string" &&
        value.autocomplete.length <=
          APPLICATION_PAGE_MODEL_LIMITS.diagnosticTextLength)
    ) ||
    !isConstraints(value.constraints) ||
    !(
      value.choiceCardinality === null ||
      ["single", "multiple", "unknown"].includes(
        value.choiceCardinality as string,
      )
    ) ||
    !Array.isArray(value.options) ||
    value.options.length > APPLICATION_PAGE_MODEL_LIMITS.optionsPerControl ||
    !contiguous(value.options) ||
    !hasUniqueIds(value.options, "optionId") ||
    !value.options.every(isOption) ||
    !(value.fileUpload === null || isFileUpload(value.fileUpload)) ||
    typeof value.truncated !== "boolean"
  )
    return false;
  return (
    (value.controlType === "file") === (value.fileUpload !== null) &&
    (value.options.length > 0 || value.choiceCardinality === null)
  );
}
function isValidationMessage(
  value: unknown,
): value is ApplicationValidationMessageV2 {
  return (
    isRecord(value) &&
    exact(value, ["messageId", "severity", "text"]) &&
    isId(value.messageId) &&
    ["info", "warning", "error", "success", "unknown"].includes(
      value.severity as string,
    ) &&
    isText(value.text, APPLICATION_PAGE_MODEL_LIMITS.validationMessageLength)
  );
}
function isQuestion(value: unknown): value is ApplicationQuestionV2 {
  if (
    !isRecord(value) ||
    !exact(value, [
      "questionId",
      "frameId",
      "formId",
      "sectionId",
      "recordId",
      "label",
      "description",
      "order",
      "documentOrder",
      "composition",
      "requirementState",
      "requirementEvidence",
      "choiceCardinality",
      "answerPolicy",
      "disabled",
      "readOnly",
      "hasExistingAnswer",
      "validationState",
      "controls",
      "validationMessages",
      "truncated",
    ])
  )
    return false;
  if (
    !isId(value.questionId) ||
    !isId(value.frameId) ||
    !isNullableId(value.formId) ||
    !isNullableId(value.sectionId) ||
    !isNullableId(value.recordId) ||
    !isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.questionLabelLength) ||
    !(
      value.description === null ||
      isText(
        value.description,
        APPLICATION_PAGE_MODEL_LIMITS.questionDescriptionLength,
      )
    ) ||
    !isInteger(value.order) ||
    !isInteger(value.documentOrder) ||
    !["single-control", "composite"].includes(value.composition as string) ||
    !evidenceArray(value.requirementEvidence, isRequirementEvidence) ||
    !requirementConsistent(
      value.requirementState,
      value.requirementEvidence as unknown[],
    ) ||
    !(
      value.choiceCardinality === null ||
      ["single", "multiple", "unknown"].includes(
        value.choiceCardinality as string,
      )
    ) ||
    !isRecord(value.answerPolicy) ||
    !exact(value.answerPolicy, ["policy", "evidence"]) ||
    ![
      "deterministic-profile",
      "confirmed-fact-only",
      "explicit-answer-only",
      "manual-only",
      "prohibited",
      "unclassified",
    ].includes(value.answerPolicy.policy as string) ||
    !evidenceArray(value.answerPolicy.evidence, isPolicyEvidence) ||
    typeof value.disabled !== "boolean" ||
    typeof value.readOnly !== "boolean" ||
    ![true, false, "unknown"].includes(
      value.hasExistingAnswer as ApplicationQuestionExistingAnswer,
    ) ||
    !["valid", "invalid", "unknown"].includes(
      value.validationState as string,
    ) ||
    !Array.isArray(value.controls) ||
    value.controls.length === 0 ||
    value.controls.length > APPLICATION_PAGE_MODEL_LIMITS.controlsPerQuestion ||
    !contiguous(value.controls) ||
    !hasUniqueIds(value.controls, "controlId") ||
    !value.controls.every(isControl) ||
    !Array.isArray(value.validationMessages) ||
    value.validationMessages.length >
      APPLICATION_PAGE_MODEL_LIMITS.validationMessagesPerQuestion ||
    !hasUniqueIds(value.validationMessages, "messageId") ||
    !value.validationMessages.every(isValidationMessage) ||
    typeof value.truncated !== "boolean"
  )
    return false;
  return (
    value.composition ===
    (value.controls.length > 1 ? "composite" : "single-control")
  );
}
function isFrame(value: unknown): value is ApplicationFrameV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "frameId",
      "parentFrameId",
      "title",
      "url",
      "mainFrame",
      "sameOrigin",
      "accessible",
      "inspected",
      "warning",
      "truncated",
    ]) &&
    isId(value.frameId) &&
    isNullableId(value.parentFrameId) &&
    isText(value.title, APPLICATION_PAGE_MODEL_LIMITS.frameTitleLength) &&
    (value.url === null || isSafeUrl(value.url)) &&
    typeof value.mainFrame === "boolean" &&
    typeof value.sameOrigin === "boolean" &&
    typeof value.accessible === "boolean" &&
    typeof value.inspected === "boolean" &&
    (value.warning === null ||
      isText(
        value.warning,
        APPLICATION_PAGE_MODEL_LIMITS.diagnosticTextLength,
      )) &&
    typeof value.truncated === "boolean" &&
    (!value.inspected || (value.sameOrigin && value.accessible))
  );
}
function isForm(value: unknown): value is ApplicationFormV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "formId",
      "frameId",
      "label",
      "order",
      "structureEvidence",
      "truncated",
    ]) &&
    isId(value.formId) &&
    isId(value.frameId) &&
    isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.formLabelLength) &&
    isInteger(value.order) &&
    evidenceArray(value.structureEvidence, isStructureEvidence) &&
    typeof value.truncated === "boolean"
  );
}
function isSection(value: unknown): value is ApplicationSectionV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "sectionId",
      "frameId",
      "formId",
      "parentSectionId",
      "title",
      "description",
      "order",
      "documentOrder",
      "questionIds",
      "collectionIds",
      "structureEvidence",
      "truncated",
    ]) &&
    isId(value.sectionId) &&
    isId(value.frameId) &&
    isNullableId(value.formId) &&
    isNullableId(value.parentSectionId) &&
    isText(value.title, APPLICATION_PAGE_MODEL_LIMITS.sectionLabelLength) &&
    (value.description === null ||
      isText(
        value.description,
        APPLICATION_PAGE_MODEL_LIMITS.sectionDescriptionLength,
      )) &&
    isInteger(value.order) &&
    isInteger(value.documentOrder) &&
    Array.isArray(value.questionIds) &&
    value.questionIds.every(isId) &&
    new Set(value.questionIds).size === value.questionIds.length &&
    Array.isArray(value.collectionIds) &&
    value.collectionIds.every(isId) &&
    new Set(value.collectionIds).size === value.collectionIds.length &&
    evidenceArray(value.structureEvidence, isStructureEvidence) &&
    typeof value.truncated === "boolean"
  );
}
function isCollection(
  value: unknown,
): value is ApplicationRepeatableCollectionV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "collectionId",
      "frameId",
      "sectionId",
      "label",
      "order",
      "recordIds",
      "addActionId",
      "structureEvidence",
      "truncated",
    ]) &&
    isId(value.collectionId) &&
    isId(value.frameId) &&
    isId(value.sectionId) &&
    isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.collectionLabelLength) &&
    isInteger(value.order) &&
    Array.isArray(value.recordIds) &&
    value.recordIds.length <=
      APPLICATION_PAGE_MODEL_LIMITS.recordsPerCollection &&
    value.recordIds.every(isId) &&
    new Set(value.recordIds).size === value.recordIds.length &&
    isNullableId(value.addActionId) &&
    evidenceArray(value.structureEvidence, isStructureEvidence) &&
    typeof value.truncated === "boolean"
  );
}
function isRepeatableRecord(
  value: unknown,
): value is ApplicationRepeatableRecordV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "recordId",
      "collectionId",
      "label",
      "order",
      "questionIds",
      "actionIds",
      "truncated",
    ]) &&
    isId(value.recordId) &&
    isId(value.collectionId) &&
    isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.recordLabelLength) &&
    isInteger(value.order) &&
    Array.isArray(value.questionIds) &&
    value.questionIds.every(isId) &&
    new Set(value.questionIds).size === value.questionIds.length &&
    Array.isArray(value.actionIds) &&
    value.actionIds.every(isId) &&
    new Set(value.actionIds).size === value.actionIds.length &&
    typeof value.truncated === "boolean"
  );
}
function isAction(value: unknown): value is ApplicationActionV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "actionId",
      "frameId",
      "formId",
      "sectionId",
      "questionId",
      "controlId",
      "collectionId",
      "recordId",
      "label",
      "actionKind",
      "order",
      "disabled",
      "dangerous",
      "truncated",
    ]) &&
    isId(value.actionId) &&
    isId(value.frameId) &&
    isNullableId(value.formId) &&
    isNullableId(value.sectionId) &&
    isNullableId(value.questionId) &&
    isNullableId(value.controlId) &&
    isNullableId(value.collectionId) &&
    isNullableId(value.recordId) &&
    isText(value.label, APPLICATION_PAGE_MODEL_LIMITS.actionLabelLength) &&
    ACTION_KINDS.includes(value.actionKind as ApplicationActionKind) &&
    isInteger(value.order) &&
    typeof value.disabled === "boolean" &&
    typeof value.dangerous === "boolean" &&
    value.dangerous === (value.actionKind === "submit") &&
    typeof value.truncated === "boolean"
  );
}
function isMessage(value: unknown): value is ApplicationMessageV2 {
  return (
    isRecord(value) &&
    exact(value, ["messageId", "frameId", "questionId", "severity", "text"]) &&
    isId(value.messageId) &&
    isId(value.frameId) &&
    isNullableId(value.questionId) &&
    ["info", "warning", "error", "success", "unknown"].includes(
      value.severity as string,
    ) &&
    isText(value.text, APPLICATION_PAGE_MODEL_LIMITS.pageMessageLength)
  );
}
function isSummary(value: unknown): value is ApplicationViewSummaryV2 {
  return (
    isRecord(value) &&
    exact(value, [
      "forms",
      "sections",
      "repeatableCollections",
      "repeatableRecords",
      "questions",
      "controls",
      "actions",
      "requiredQuestions",
      "optionalQuestions",
      "unspecifiedQuestions",
    ]) &&
    Object.values(value).every(isInteger) &&
    Number(value.requiredQuestions) +
      Number(value.optionalQuestions) +
      Number(value.unspecifiedQuestions) ===
      Number(value.questions)
  );
}
function isCounts(
  value: unknown,
): value is ApplicationPageModelCollectionCounts {
  return (
    isRecord(value) &&
    exact(value, COLLECTIONS) &&
    COLLECTIONS.every((key) => isInteger(value[key]))
  );
}
function isTruncation(
  value: unknown,
): value is ApplicationPageModelTruncationV2 {
  return (
    isRecord(value) &&
    exact(value, ["truncated", "reasons", "omitted", "identityAffected"]) &&
    typeof value.truncated === "boolean" &&
    Array.isArray(value.reasons) &&
    value.reasons.length <= APPLICATION_PAGE_MODEL_LIMITS.truncationReasons &&
    value.reasons.every((reason) =>
      COLLECTIONS.includes(reason as ApplicationPageModelCollection),
    ) &&
    new Set(value.reasons).size === value.reasons.length &&
    isCounts(value.omitted) &&
    typeof value.identityAffected === "boolean" &&
    value.truncated ===
      COLLECTIONS.some((key) => (value.omitted as UnknownRecord)[key] !== 0)
  );
}
function referencesValid(model: ApplicationPageModelV2) {
  const frames = new Map(model.frames.map((item) => [item.frameId, item]));
  const forms = new Map(model.forms.map((item) => [item.formId, item]));
  const sections = new Map(
    model.sections.map((item) => [item.sectionId, item]),
  );
  const collections = new Map(
    model.repeatableCollections.map((item) => [item.collectionId, item]),
  );
  const records = new Map(
    model.repeatableRecords.map((item) => [item.recordId, item]),
  );
  const questions = new Map(
    model.questions.map((item) => [item.questionId, item]),
  );
  const controls = new Map(
    model.questions.flatMap((question) =>
      question.controls.map(
        (control) => [control.controlId, { question, control }] as const,
      ),
    ),
  );
  const actions = new Map(model.actions.map((item) => [item.actionId, item]));
  if (
    model.frames.filter((item) => item.mainFrame).length !== 1 ||
    model.frames.filter((item) => item.parentFrameId === null).length !== 1
  )
    return false;
  if (
    !model.frames.every(
      (item) => item.parentFrameId === null || frames.has(item.parentFrameId),
    )
  )
    return false;
  if (!model.forms.every((item) => frames.get(item.frameId)?.inspected))
    return false;
  if (
    !model.sections.every(
      (item) =>
        frames.get(item.frameId)?.inspected &&
        (item.formId === null ||
          forms.get(item.formId)?.frameId === item.frameId) &&
        (item.parentSectionId === null ||
          sections.get(item.parentSectionId)?.frameId === item.frameId) &&
        item.questionIds.every(
          (id) => questions.get(id)?.sectionId === item.sectionId,
        ) &&
        item.collectionIds.every(
          (id) => collections.get(id)?.sectionId === item.sectionId,
        ),
    )
  )
    return false;
  if (
    !model.repeatableCollections.every(
      (item) =>
        sections.has(item.sectionId) &&
        item.recordIds.every(
          (id) => records.get(id)?.collectionId === item.collectionId,
        ) &&
        (item.addActionId === null ||
          actions.get(item.addActionId)?.collectionId === item.collectionId),
    )
  )
    return false;
  if (
    !model.repeatableRecords.every(
      (item) =>
        collections.has(item.collectionId) &&
        item.questionIds.every(
          (id) => questions.get(id)?.recordId === item.recordId,
        ) &&
        item.actionIds.every(
          (id) => actions.get(id)?.recordId === item.recordId,
        ),
    )
  )
    return false;
  if (
    !model.questions.every(
      (item) =>
        frames.get(item.frameId)?.inspected &&
        (item.formId === null ||
          forms.get(item.formId)?.frameId === item.frameId) &&
        (item.sectionId === null ||
          sections.get(item.sectionId)?.frameId === item.frameId) &&
        (item.recordId === null ||
          (records.has(item.recordId) &&
            item.sectionId !== null &&
            collections.get(records.get(item.recordId)!.collectionId)
              ?.sectionId === item.sectionId)),
    )
  )
    return false;
  if (
    !model.actions.every(
      (item) =>
        frames.get(item.frameId)?.inspected &&
        (item.formId === null ||
          forms.get(item.formId)?.frameId === item.frameId) &&
        (item.sectionId === null || sections.has(item.sectionId)) &&
        (item.questionId === null || questions.has(item.questionId)) &&
        (item.controlId === null ||
          (controls.has(item.controlId) &&
            item.questionId ===
              controls.get(item.controlId)!.question.questionId)) &&
        (item.collectionId === null ||
          (collections.has(item.collectionId) &&
            item.sectionId ===
              collections.get(item.collectionId)!.sectionId)) &&
        (item.recordId === null ||
          (records.has(item.recordId) &&
            item.collectionId === records.get(item.recordId)!.collectionId)),
    )
  )
    return false;
  return model.messages.every(
    (item) =>
      frames.get(item.frameId)?.inspected &&
      (item.questionId === null || questions.has(item.questionId)),
  );
}

export function isApplicationPageModelV2(
  value: unknown,
): value is ApplicationPageModelV2 {
  if (
    !isRecord(value) ||
    !exact(value, [
      "applicationPageModelVersion",
      "scope",
      "pageInstanceId",
      "applicationViewId",
      "identityReliability",
      "snapshotId",
      "requestedUrl",
      "finalUrl",
      "title",
      "capturedAt",
      "revision",
      "stabilizationStatus",
      "probableAts",
      "atsEvidence",
      "pagePurpose",
      "pagePurposeEvidence",
      "summary",
      "frames",
      "forms",
      "sections",
      "repeatableCollections",
      "repeatableRecords",
      "questions",
      "actions",
      "messages",
      "truncation",
    ])
  )
    return false;
  if (
    value.applicationPageModelVersion !== 2 ||
    value.scope !== "current-view" ||
    !isId(value.pageInstanceId) ||
    !isId(value.applicationViewId) ||
    !["reliable", "uncertain"].includes(value.identityReliability as string) ||
    !isId(value.snapshotId) ||
    !isSafeUrl(value.requestedUrl) ||
    !isSafeUrl(value.finalUrl) ||
    !isText(value.title, APPLICATION_PAGE_MODEL_LIMITS.frameTitleLength) ||
    typeof value.capturedAt !== "string" ||
    new Date(value.capturedAt).toISOString() !== value.capturedAt ||
    !isInteger(value.revision) ||
    !["stable", "timed-out", "incomplete"].includes(
      value.stabilizationStatus as string,
    ) ||
    !["workday", "greenhouse", "unknown"].includes(
      value.probableAts as string,
    ) ||
    !Array.isArray(value.atsEvidence) ||
    value.atsEvidence.length > APPLICATION_PAGE_MODEL_LIMITS.atsEvidence ||
    !value.atsEvidence.every(
      (item) =>
        typeof item === "string" &&
        item.length > 0 &&
        item.length <= APPLICATION_PAGE_MODEL_LIMITS.atsEvidenceLength,
    ) ||
    ![
      "data-entry",
      "review",
      "review-submit-boundary",
      "confirmation",
      "unknown",
    ].includes(value.pagePurpose as string) ||
    !evidenceArray(value.pagePurposeEvidence, isPurposeEvidence) ||
    !isSummary(value.summary) ||
    !Array.isArray(value.frames) ||
    value.frames.length === 0 ||
    value.frames.length > APPLICATION_PAGE_MODEL_LIMITS.frames ||
    !hasUniqueIds(value.frames, "frameId") ||
    !value.frames.every(isFrame) ||
    !Array.isArray(value.forms) ||
    value.forms.length > APPLICATION_PAGE_MODEL_LIMITS.forms ||
    !contiguous(value.forms) ||
    !hasUniqueIds(value.forms, "formId") ||
    !value.forms.every(isForm) ||
    !Array.isArray(value.sections) ||
    value.sections.length > APPLICATION_PAGE_MODEL_LIMITS.sections ||
    !hasUniqueIds(value.sections, "sectionId") ||
    !value.sections.every(isSection) ||
    !Array.isArray(value.repeatableCollections) ||
    value.repeatableCollections.length >
      APPLICATION_PAGE_MODEL_LIMITS.repeatableCollections ||
    !hasUniqueIds(value.repeatableCollections, "collectionId") ||
    !value.repeatableCollections.every(isCollection) ||
    !Array.isArray(value.repeatableRecords) ||
    value.repeatableRecords.length >
      APPLICATION_PAGE_MODEL_LIMITS.repeatableRecords ||
    !hasUniqueIds(value.repeatableRecords, "recordId") ||
    !value.repeatableRecords.every(isRepeatableRecord) ||
    !Array.isArray(value.questions) ||
    value.questions.length > APPLICATION_PAGE_MODEL_LIMITS.questions ||
    !hasUniqueIds(value.questions, "questionId") ||
    !value.questions.every(isQuestion) ||
    !Array.isArray(value.actions) ||
    value.actions.length > APPLICATION_PAGE_MODEL_LIMITS.actions ||
    !contiguous(value.actions) ||
    !hasUniqueIds(value.actions, "actionId") ||
    !value.actions.every(isAction) ||
    !Array.isArray(value.messages) ||
    value.messages.length > APPLICATION_PAGE_MODEL_LIMITS.pageMessages ||
    !hasUniqueIds(value.messages, "messageId") ||
    !value.messages.every(isMessage) ||
    !isTruncation(value.truncation)
  )
    return false;
  const model = value as unknown as ApplicationPageModelV2;
  const controls = model.questions.reduce(
    (total, item) => total + item.controls.length,
    0,
  );
  const options = model.questions.reduce(
    (total, item) =>
      total +
      item.controls.reduce((sum, control) => sum + control.options.length, 0),
    0,
  );
  const summaryValid =
    model.summary.forms === model.forms.length &&
    model.summary.sections === model.sections.length &&
    model.summary.repeatableCollections ===
      model.repeatableCollections.length &&
    model.summary.repeatableRecords === model.repeatableRecords.length &&
    model.summary.questions === model.questions.length &&
    model.summary.controls === controls &&
    model.summary.actions === model.actions.length &&
    model.summary.requiredQuestions ===
      model.questions.filter((item) => item.requirementState === "required")
        .length &&
    model.summary.optionalQuestions ===
      model.questions.filter((item) => item.requirementState === "optional")
        .length &&
    model.summary.unspecifiedQuestions ===
      model.questions.filter((item) => item.requirementState === "unspecified")
        .length;
  const allIds = [
    ...model.frames.map((item) => item.frameId),
    ...model.forms.map((item) => item.formId),
    ...model.sections.map((item) => item.sectionId),
    ...model.repeatableCollections.map((item) => item.collectionId),
    ...model.repeatableRecords.map((item) => item.recordId),
    ...model.questions.flatMap((item) => [
      item.questionId,
      ...item.controls.flatMap((control) => [
        control.controlId,
        ...control.options.map((option) => option.optionId),
      ]),
      ...item.validationMessages.map((message) => message.messageId),
    ]),
    ...model.actions.map((item) => item.actionId),
    ...model.messages.map((item) => item.messageId),
  ];
  return (
    controls <= APPLICATION_PAGE_MODEL_LIMITS.controls &&
    options <= APPLICATION_PAGE_MODEL_LIMITS.options &&
    new Set(allIds).size === allIds.length &&
    summaryValid &&
    referencesValid(model) &&
    (model.identityReliability === "uncertain" ||
      !model.truncation.identityAffected)
  );
}

export function validateApplicationPageModelV2(
  value: unknown,
): ApplicationPageModelValidationResult {
  return isApplicationPageModelV2(value)
    ? { ok: true, model: value }
    : {
        ok: false,
        error: {
          code: "PAGE_MODEL_INVALID",
          message: "The application page model does not match version 2.",
        },
      };
}
