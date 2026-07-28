export const APPLICATION_PAGE_MODEL_VERSION = 1 as const;

export const APPLICATION_PAGE_MODEL_LIMITS = {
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
} as const;

export type ApplicationAtsClassification = "workday" | "greenhouse" | "unknown";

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
  | "button-like"
  | "unknown";

export type ApplicationActionType =
  | "continue"
  | "back"
  | "save"
  | "save-and-continue"
  | "review"
  | "submit"
  | "cancel"
  | "add-another"
  | "remove"
  | "upload"
  | "sign-in"
  | "create-account"
  | "unknown";

export type ApplicationMessageSeverity =
  "info" | "warning" | "error" | "success" | "unknown";

export type ApplicationValidationState = "valid" | "invalid" | "unknown";

export type ApplicationPageStabilizationStatus =
  "stable" | "timed-out" | "incomplete";

export type ApplicationPageModelCollection =
  | "frames"
  | "forms"
  | "sections"
  | "questions"
  | "controls"
  | "options"
  | "actions"
  | "messages";

export interface ApplicationStructuralConstraintsV1 {
  minLength: number | null;
  maxLength: number | null;
  minValue: number | null;
  maxValue: number | null;
  step: number | null;
  patternPresent: boolean;
}

export interface ApplicationOptionV1 {
  id: string;
  label: string;
  disabled: boolean;
  order: number;
}

export type ApplicationQuestionExistingAnswer = true | false | "unknown";

export interface ApplicationControlV1 {
  controlId: string;
  controlType: ApplicationControlType;
  nativeType: string | null;
  accessibleName: string;
  order: number;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
  multiple: boolean;
  hasExistingAnswer: ApplicationQuestionExistingAnswer;
  autocomplete: string | null;
  constraints: ApplicationStructuralConstraintsV1;
  options: ApplicationOptionV1[];
  truncated: boolean;
}

export interface ApplicationValidationMessageV1 {
  messageId: string;
  severity: ApplicationMessageSeverity;
  text: string;
}

export interface ApplicationQuestionV1 {
  questionId: string;
  label: string;
  description: string | null;
  order: number;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
  hasExistingAnswer: ApplicationQuestionExistingAnswer;
  validationState: ApplicationValidationState;
  constraints: ApplicationStructuralConstraintsV1;
  controls: ApplicationControlV1[];
  validationMessages: ApplicationValidationMessageV1[];
  truncated: boolean;
}

export interface ApplicationSectionV1 {
  sectionId: string;
  title: string;
  description: string | null;
  order: number;
  questions: ApplicationQuestionV1[];
  truncated: boolean;
}

export interface ApplicationFormV1 {
  formId: string;
  frameId: string;
  accessibleName: string;
  order: number;
  visibleQuestionCount: number;
  visibleControlCount: number;
  sections: ApplicationSectionV1[];
  truncated: boolean;
}

export interface ApplicationActionV1 {
  actionId: string;
  frameId: string;
  formId: string | null;
  sectionId: string | null;
  label: string;
  actionType: ApplicationActionType;
  order: number;
  disabled: boolean;
  dangerous: boolean;
}

export interface ApplicationMessageV1 {
  messageId: string;
  frameId: string;
  severity: ApplicationMessageSeverity;
  text: string;
}

export interface ApplicationFrameV1 {
  frameId: string;
  parentFrameId: string | null;
  title: string;
  url: string | null;
  mainFrame: boolean;
  sameOrigin: boolean;
  accessible: boolean;
  inspected: boolean;
  warning: string | null;
  ungroupedQuestions: ApplicationQuestionV1[];
  truncated: boolean;
}

export interface ApplicationMainPageSummaryV1 {
  visibleFormCount: number;
  visibleQuestionCount: number;
  visibleControlCount: number;
  visibleActionCount: number;
}

export type ApplicationPageModelCollectionCounts = Record<
  ApplicationPageModelCollection,
  number
>;

export interface ApplicationPageModelTruncationV1 {
  truncated: boolean;
  reasons: ApplicationPageModelCollection[];
  omitted: ApplicationPageModelCollectionCounts;
}

export interface ApplicationPageModelV1 {
  applicationPageModelVersion: typeof APPLICATION_PAGE_MODEL_VERSION;
  snapshotId: string;
  pageInstanceId: string;
  requestedUrl: string;
  finalUrl: string;
  /** @deprecated Use finalUrl. Retained for the version 1 compatibility boundary. */
  url: string;
  title: string;
  capturedAt: string;
  revision: number;
  stabilizationStatus: ApplicationPageStabilizationStatus;
  probableAts: ApplicationAtsClassification;
  atsEvidence: string[];
  mainPageSummary: ApplicationMainPageSummaryV1;
  frames: ApplicationFrameV1[];
  forms: ApplicationFormV1[];
  messages: ApplicationMessageV1[];
  actions: ApplicationActionV1[];
  truncation: ApplicationPageModelTruncationV1;
}

export interface ApplicationPageModelValidationError {
  code: "PAGE_MODEL_INVALID";
  message: string;
}

export type ApplicationPageModelValidationResult =
  | { ok: true; model: ApplicationPageModelV1 }
  | { ok: false; error: ApplicationPageModelValidationError };

interface UnknownRecord {
  [key: string]: unknown;
}

type ValidationContext = {
  formIds: Set<string>;
  frameIds: Set<string>;
  sectionIds: Set<string>;
  identifiers: Set<string>;
  sections: number;
  questions: number;
  controls: number;
  options: number;
};

const COLLECTIONS: readonly ApplicationPageModelCollection[] = [
  "frames",
  "forms",
  "sections",
  "questions",
  "controls",
  "options",
  "actions",
  "messages",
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
  "button-like",
  "unknown",
];

const OPTION_CONTROL_TYPES: readonly ApplicationControlType[] = [
  "select",
  "combobox",
  "listbox",
  "radio",
  "radio-group",
  "checkbox",
  "checkbox-group",
];

const ACTION_TYPES: readonly ApplicationActionType[] = [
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
];

const MESSAGE_SEVERITIES: readonly ApplicationMessageSeverity[] = [
  "info",
  "warning",
  "error",
  "success",
  "unknown",
];

const VALIDATION_STATES: readonly ApplicationValidationState[] = [
  "valid",
  "invalid",
  "unknown",
];

const STABILIZATION_STATUSES: readonly ApplicationPageStabilizationStatus[] = [
  "stable",
  "timed-out",
  "incomplete",
];

const ATS_CLASSIFICATIONS: readonly ApplicationAtsClassification[] = [
  "workday",
  "greenhouse",
  "unknown",
];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: UnknownRecord, required: readonly string[]) {
  const keys = Object.keys(value);
  return (
    keys.length === required.length && required.every((key) => key in value)
  );
}

function isBoundedString(
  value: unknown,
  maximumLength: number,
  allowEmpty = true,
): value is string {
  return (
    typeof value === "string" &&
    value.length <= maximumLength &&
    (allowEmpty || value.trim().length > 0)
  );
}

function isExposedText(value: unknown, allowEmpty = true): value is string {
  return isBoundedString(
    value,
    APPLICATION_PAGE_MODEL_LIMITS.textLength,
    allowEmpty,
  );
}

function isIdentifier(value: unknown): value is string {
  return isBoundedString(
    value,
    APPLICATION_PAGE_MODEL_LIMITS.identifierLength,
    false,
  );
}

function addIdentifier(
  value: unknown,
  context: ValidationContext,
): value is string {
  if (!isIdentifier(value) || context.identifiers.has(value)) return false;
  context.identifiers.add(value);
  return true;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isNullableNonNegativeInteger(value: unknown): value is number | null {
  return value === null || isNonNegativeInteger(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return (
    value === null || (typeof value === "number" && Number.isFinite(value))
  );
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  const timestamp = Date.parse(value);
  return (
    Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  );
}

function isSafePageUrl(value: unknown): value is string {
  if (!isBoundedString(value, APPLICATION_PAGE_MODEL_LIMITS.urlLength, false)) {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === ""
    );
  } catch {
    return false;
  }
}

function hasContiguousOrder(values: unknown[]) {
  return values.every(
    (value, index) => isRecord(value) && value.order === index,
  );
}

function isConstraints(
  value: unknown,
): value is ApplicationStructuralConstraintsV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "minLength",
      "maxLength",
      "minValue",
      "maxValue",
      "step",
      "patternPresent",
    ]) ||
    !isNullableNonNegativeInteger(value.minLength) ||
    !isNullableNonNegativeInteger(value.maxLength) ||
    !isNullableFiniteNumber(value.minValue) ||
    !isNullableFiniteNumber(value.maxValue) ||
    !isNullableFiniteNumber(value.step) ||
    typeof value.patternPresent !== "boolean"
  ) {
    return false;
  }
  return (
    (value.minLength === null ||
      value.maxLength === null ||
      value.minLength <= value.maxLength) &&
    (value.minValue === null ||
      value.maxValue === null ||
      value.minValue <= value.maxValue) &&
    (value.step === null || value.step > 0)
  );
}

function isMessageContent(value: UnknownRecord, context: ValidationContext) {
  return (
    addIdentifier(value.messageId, context) &&
    MESSAGE_SEVERITIES.includes(value.severity as ApplicationMessageSeverity) &&
    isExposedText(value.text)
  );
}

function isValidationMessage(
  value: unknown,
  context: ValidationContext,
): value is ApplicationValidationMessageV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["messageId", "severity", "text"]) &&
    isMessageContent(value, context)
  );
}

function isOption(
  value: unknown,
  context: ValidationContext,
): value is ApplicationOptionV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["id", "label", "disabled", "order"]) &&
    addIdentifier(value.id, context) &&
    isExposedText(value.label) &&
    typeof value.disabled === "boolean" &&
    isNonNegativeInteger(value.order)
  );
}

function isControl(
  value: unknown,
  context: ValidationContext,
): value is ApplicationControlV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "controlId",
      "controlType",
      "nativeType",
      "accessibleName",
      "order",
      "required",
      "disabled",
      "readOnly",
      "multiple",
      "hasExistingAnswer",
      "autocomplete",
      "constraints",
      "options",
      "truncated",
    ]) ||
    !addIdentifier(value.controlId, context) ||
    !CONTROL_TYPES.includes(value.controlType as ApplicationControlType) ||
    !(
      value.nativeType === null ||
      isBoundedString(
        value.nativeType,
        APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength,
        false,
      )
    ) ||
    !isExposedText(value.accessibleName) ||
    !isNonNegativeInteger(value.order) ||
    typeof value.required !== "boolean" ||
    typeof value.disabled !== "boolean" ||
    typeof value.readOnly !== "boolean" ||
    typeof value.multiple !== "boolean" ||
    ![true, false, "unknown"].includes(
      value.hasExistingAnswer as ApplicationQuestionExistingAnswer,
    ) ||
    !(value.autocomplete === null || isExposedText(value.autocomplete)) ||
    !isConstraints(value.constraints) ||
    !Array.isArray(value.options) ||
    value.options.length > APPLICATION_PAGE_MODEL_LIMITS.optionsPerGroup ||
    typeof value.truncated !== "boolean" ||
    !hasContiguousOrder(value.options)
  ) {
    return false;
  }

  context.options += value.options.length;
  if (context.options > APPLICATION_PAGE_MODEL_LIMITS.options) return false;
  if (!value.options.every((option) => isOption(option, context))) return false;
  if (
    !OPTION_CONTROL_TYPES.includes(
      value.controlType as ApplicationControlType,
    ) &&
    value.options.length > 0
  ) {
    return false;
  }
  return (
    !value.truncated ||
    OPTION_CONTROL_TYPES.includes(value.controlType as ApplicationControlType)
  );
}

function isQuestion(
  value: unknown,
  context: ValidationContext,
): value is ApplicationQuestionV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "questionId",
      "label",
      "description",
      "order",
      "required",
      "disabled",
      "readOnly",
      "hasExistingAnswer",
      "validationState",
      "constraints",
      "controls",
      "validationMessages",
      "truncated",
    ]) ||
    !addIdentifier(value.questionId, context) ||
    !isExposedText(value.label) ||
    !(value.description === null || isExposedText(value.description)) ||
    !isNonNegativeInteger(value.order) ||
    typeof value.required !== "boolean" ||
    typeof value.disabled !== "boolean" ||
    typeof value.readOnly !== "boolean" ||
    ![true, false, "unknown"].includes(
      value.hasExistingAnswer as ApplicationQuestionExistingAnswer,
    ) ||
    !VALIDATION_STATES.includes(
      value.validationState as ApplicationValidationState,
    ) ||
    !isConstraints(value.constraints) ||
    !Array.isArray(value.controls) ||
    !hasContiguousOrder(value.controls) ||
    !Array.isArray(value.validationMessages) ||
    value.validationMessages.length >
      APPLICATION_PAGE_MODEL_LIMITS.validationMessagesPerQuestion ||
    typeof value.truncated !== "boolean"
  ) {
    return false;
  }

  context.controls += value.controls.length;
  if (
    context.controls > APPLICATION_PAGE_MODEL_LIMITS.controls ||
    !value.controls.every((control) => isControl(control, context)) ||
    !value.validationMessages.every((message) =>
      isValidationMessage(message, context),
    )
  ) {
    return false;
  }

  const controls = value.controls as ApplicationControlV1[];
  const messages = value.validationMessages as ApplicationValidationMessageV1[];
  return (
    !controls.some((control) => control.controlType === "button-like") &&
    (!controls.some((control) => control.required) || value.required) &&
    (controls.length === 0 ||
      !controls.every((control) => control.disabled) ||
      value.disabled) &&
    (controls.length === 0 ||
      !controls.every((control) => control.readOnly) ||
      value.readOnly) &&
    (!controls.some((control) => control.truncated) || value.truncated) &&
    (value.validationState !== "invalid" ||
      messages.some((message) => message.severity === "error"))
  );
}

function isSection(
  value: unknown,
  context: ValidationContext,
): value is ApplicationSectionV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "sectionId",
      "title",
      "description",
      "order",
      "questions",
      "truncated",
    ]) ||
    !addIdentifier(value.sectionId, context) ||
    !isExposedText(value.title) ||
    !(value.description === null || isExposedText(value.description)) ||
    !isNonNegativeInteger(value.order) ||
    !Array.isArray(value.questions) ||
    !hasContiguousOrder(value.questions) ||
    typeof value.truncated !== "boolean"
  ) {
    return false;
  }

  context.sectionIds.add(value.sectionId);
  context.questions += value.questions.length;
  return (
    context.questions <= APPLICATION_PAGE_MODEL_LIMITS.questions &&
    value.questions.every((question) => isQuestion(question, context)) &&
    (!(value.questions as ApplicationQuestionV1[]).some(
      (question) => question.truncated,
    ) ||
      value.truncated)
  );
}

function countFormContent(form: Pick<ApplicationFormV1, "sections">) {
  let questions = 0;
  let controls = 0;
  for (const section of form.sections) {
    questions += section.questions.length;
    controls += section.questions.reduce(
      (total, question) => total + question.controls.length,
      0,
    );
  }
  return { questions, controls };
}

function isForm(
  value: unknown,
  context: ValidationContext,
): value is ApplicationFormV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "formId",
      "frameId",
      "accessibleName",
      "order",
      "visibleQuestionCount",
      "visibleControlCount",
      "sections",
      "truncated",
    ]) ||
    !addIdentifier(value.formId, context) ||
    !isIdentifier(value.frameId) ||
    !isExposedText(value.accessibleName) ||
    !isNonNegativeInteger(value.order) ||
    !isNonNegativeInteger(value.visibleQuestionCount) ||
    !isNonNegativeInteger(value.visibleControlCount) ||
    !Array.isArray(value.sections) ||
    !hasContiguousOrder(value.sections) ||
    typeof value.truncated !== "boolean"
  ) {
    return false;
  }

  context.formIds.add(value.formId);
  context.sections += value.sections.length;
  if (
    context.sections > APPLICATION_PAGE_MODEL_LIMITS.sections ||
    !value.sections.every((section) => isSection(section, context))
  ) {
    return false;
  }
  const counts = countFormContent(value as unknown as ApplicationFormV1);
  return (
    value.visibleQuestionCount >= counts.questions &&
    value.visibleControlCount >= counts.controls &&
    (value.visibleQuestionCount === counts.questions &&
    value.visibleControlCount === counts.controls
      ? !(value.sections as ApplicationSectionV1[]).some(
          (section) => section.truncated,
        ) || value.truncated
      : value.truncated)
  );
}

function isFrame(
  value: unknown,
  context: ValidationContext,
): value is ApplicationFrameV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "frameId",
      "parentFrameId",
      "title",
      "url",
      "mainFrame",
      "sameOrigin",
      "accessible",
      "inspected",
      "warning",
      "ungroupedQuestions",
      "truncated",
    ]) ||
    !addIdentifier(value.frameId, context) ||
    !(value.parentFrameId === null || isIdentifier(value.parentFrameId)) ||
    !isExposedText(value.title) ||
    !(value.url === null || isSafePageUrl(value.url)) ||
    typeof value.mainFrame !== "boolean" ||
    typeof value.sameOrigin !== "boolean" ||
    typeof value.accessible !== "boolean" ||
    typeof value.inspected !== "boolean" ||
    !(value.warning === null || isExposedText(value.warning)) ||
    !Array.isArray(value.ungroupedQuestions) ||
    !hasContiguousOrder(value.ungroupedQuestions) ||
    typeof value.truncated !== "boolean" ||
    ((value.sameOrigin === false || value.accessible === false) &&
      value.inspected !== false) ||
    (!value.inspected && value.ungroupedQuestions.length > 0)
  ) {
    return false;
  }

  context.frameIds.add(value.frameId);
  context.questions += value.ungroupedQuestions.length;
  return (
    context.questions <= APPLICATION_PAGE_MODEL_LIMITS.questions &&
    value.ungroupedQuestions.every((question) =>
      isQuestion(question, context),
    ) &&
    (!(value.ungroupedQuestions as ApplicationQuestionV1[]).some(
      (question) => question.truncated,
    ) ||
      value.truncated)
  );
}

function isAction(
  value: unknown,
  context: ValidationContext,
): value is ApplicationActionV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, [
      "actionId",
      "frameId",
      "formId",
      "sectionId",
      "label",
      "actionType",
      "order",
      "disabled",
      "dangerous",
    ]) &&
    addIdentifier(value.actionId, context) &&
    isIdentifier(value.frameId) &&
    (value.formId === null || isIdentifier(value.formId)) &&
    (value.sectionId === null || isIdentifier(value.sectionId)) &&
    isExposedText(value.label) &&
    ACTION_TYPES.includes(value.actionType as ApplicationActionType) &&
    isNonNegativeInteger(value.order) &&
    typeof value.disabled === "boolean" &&
    typeof value.dangerous === "boolean" &&
    value.dangerous === (value.actionType === "submit") &&
    (value.sectionId === null || value.formId !== null)
  );
}

function isMessage(
  value: unknown,
  context: ValidationContext,
): value is ApplicationMessageV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["messageId", "frameId", "severity", "text"]) &&
    isIdentifier(value.frameId) &&
    isMessageContent(value, context)
  );
}

function isCounts(
  value: unknown,
): value is ApplicationPageModelCollectionCounts {
  return (
    isRecord(value) &&
    hasExactKeys(value, COLLECTIONS) &&
    COLLECTIONS.every((collection) => isNonNegativeInteger(value[collection]))
  );
}

function isTruncation(
  value: unknown,
): value is ApplicationPageModelTruncationV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ["truncated", "reasons", "omitted"]) ||
    typeof value.truncated !== "boolean" ||
    !Array.isArray(value.reasons) ||
    value.reasons.length > APPLICATION_PAGE_MODEL_LIMITS.truncationReasons ||
    !value.reasons.every((reason) =>
      COLLECTIONS.includes(reason as ApplicationPageModelCollection),
    ) ||
    new Set(value.reasons).size !== value.reasons.length ||
    !isCounts(value.omitted)
  ) {
    return false;
  }

  const omitted = value.omitted as ApplicationPageModelCollectionCounts;
  const reasons = value.reasons as ApplicationPageModelCollection[];
  const omittedCollections = COLLECTIONS.filter(
    (collection) => omitted[collection] > 0,
  );
  return (
    value.truncated === omittedCollections.length > 0 &&
    reasons.length === omittedCollections.length &&
    omittedCollections.every(
      (collection, index) => reasons[index] === collection,
    )
  );
}

function isMainPageSummary(
  value: unknown,
): value is ApplicationMainPageSummaryV1 {
  return (
    isRecord(value) &&
    hasExactKeys(value, [
      "visibleFormCount",
      "visibleQuestionCount",
      "visibleControlCount",
      "visibleActionCount",
    ]) &&
    isNonNegativeInteger(value.visibleFormCount) &&
    isNonNegativeInteger(value.visibleQuestionCount) &&
    isNonNegativeInteger(value.visibleControlCount) &&
    isNonNegativeInteger(value.visibleActionCount)
  );
}

function referencesAndCountsAreValid(
  model: ApplicationPageModelV1,
  context: ValidationContext,
): boolean {
  const rootFrames = model.frames.filter(
    (frame) => frame.parentFrameId === null,
  );
  const mainFrames = model.frames.filter((frame) => frame.mainFrame);
  if (
    rootFrames.length !== 1 ||
    mainFrames.length !== 1 ||
    rootFrames[0]?.frameId !== mainFrames[0]?.frameId
  ) {
    return false;
  }

  const frameById = new Map(
    model.frames.map((frame) => [frame.frameId, frame] as const),
  );
  const formById = new Map(
    model.forms.map((form) => [form.formId, form] as const),
  );
  const sectionOwner = new Map<string, ApplicationFormV1>();
  for (const form of model.forms) {
    for (const section of form.sections)
      sectionOwner.set(section.sectionId, form);
  }
  const isInspectedSameOriginFrame = (frameId: string) => {
    const frame = frameById.get(frameId);
    return (
      frame?.sameOrigin === true &&
      frame.accessible === true &&
      frame.inspected === true
    );
  };
  const hasAcyclicParentChain = (frame: ApplicationFrameV1) => {
    const visited = new Set([frame.frameId]);
    let parentFrameId = frame.parentFrameId;
    while (parentFrameId !== null) {
      if (visited.has(parentFrameId)) return false;
      visited.add(parentFrameId);
      const parent = frameById.get(parentFrameId);
      if (parent === undefined) return false;
      parentFrameId = parent.parentFrameId;
    }
    return true;
  };

  if (
    !model.frames.every(hasAcyclicParentChain) ||
    !model.forms.every((form) => isInspectedSameOriginFrame(form.frameId)) ||
    !model.actions.every((action) => {
      if (!isInspectedSameOriginFrame(action.frameId)) return false;
      const form =
        action.formId === null ? undefined : formById.get(action.formId);
      if (action.formId !== null && form?.frameId !== action.frameId)
        return false;
      if (action.sectionId !== null) {
        const sectionForm = sectionOwner.get(action.sectionId);
        if (sectionForm === undefined || sectionForm.formId !== action.formId) {
          return false;
        }
      }
      return true;
    }) ||
    !model.messages.every((message) =>
      isInspectedSameOriginFrame(message.frameId),
    )
  ) {
    return false;
  }

  const mainFrame = mainFrames[0]!;
  const mainForms = model.forms.filter(
    (form) => form.frameId === mainFrame.frameId,
  );
  const formQuestions = mainForms.reduce(
    (total, form) => total + countFormContent(form).questions,
    0,
  );
  const formControls = mainForms.reduce(
    (total, form) => total + countFormContent(form).controls,
    0,
  );
  const ungroupedControls = mainFrame.ungroupedQuestions.reduce(
    (total, question) => total + question.controls.length,
    0,
  );
  const representedActions = model.actions.filter(
    (action) => action.frameId === mainFrame.frameId,
  ).length;
  const summaryMatchesRepresented =
    model.mainPageSummary.visibleFormCount === mainForms.length &&
    model.mainPageSummary.visibleQuestionCount ===
      formQuestions + mainFrame.ungroupedQuestions.length &&
    model.mainPageSummary.visibleControlCount ===
      formControls + ungroupedControls &&
    model.mainPageSummary.visibleActionCount === representedActions;
  return (
    model.mainPageSummary.visibleFormCount >= mainForms.length &&
    model.mainPageSummary.visibleQuestionCount >=
      formQuestions + mainFrame.ungroupedQuestions.length &&
    model.mainPageSummary.visibleControlCount >=
      formControls + ungroupedControls &&
    model.mainPageSummary.visibleActionCount >= representedActions &&
    (summaryMatchesRepresented || model.truncation.truncated) &&
    (![
      ...model.frames,
      ...model.forms,
      ...model.forms.flatMap((form) => form.sections),
      ...model.frames.flatMap((frame) => frame.ungroupedQuestions),
      ...model.forms.flatMap((form) =>
        form.sections.flatMap((section) => section.questions),
      ),
      ...model.frames.flatMap((frame) =>
        frame.ungroupedQuestions.flatMap((question) => question.controls),
      ),
      ...model.forms.flatMap((form) =>
        form.sections.flatMap((section) =>
          section.questions.flatMap((question) => question.controls),
        ),
      ),
    ].some((item) => item.truncated) ||
      model.truncation.truncated) &&
    context.formIds.size === model.forms.length &&
    context.frameIds.size === model.frames.length
  );
}

export function isApplicationPageModelV1(
  value: unknown,
): value is ApplicationPageModelV1 {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "applicationPageModelVersion",
      "snapshotId",
      "pageInstanceId",
      "requestedUrl",
      "finalUrl",
      "url",
      "title",
      "capturedAt",
      "revision",
      "stabilizationStatus",
      "probableAts",
      "atsEvidence",
      "mainPageSummary",
      "frames",
      "forms",
      "messages",
      "actions",
      "truncation",
    ]) ||
    value.applicationPageModelVersion !== APPLICATION_PAGE_MODEL_VERSION ||
    !isIdentifier(value.snapshotId) ||
    !isIdentifier(value.pageInstanceId) ||
    !isSafePageUrl(value.requestedUrl) ||
    !isSafePageUrl(value.finalUrl) ||
    value.url !== value.finalUrl ||
    !isExposedText(value.title) ||
    !isIsoTimestamp(value.capturedAt) ||
    !isNonNegativeInteger(value.revision) ||
    !STABILIZATION_STATUSES.includes(
      value.stabilizationStatus as ApplicationPageStabilizationStatus,
    ) ||
    !ATS_CLASSIFICATIONS.includes(
      value.probableAts as ApplicationAtsClassification,
    ) ||
    !Array.isArray(value.atsEvidence) ||
    value.atsEvidence.length > APPLICATION_PAGE_MODEL_LIMITS.atsEvidence ||
    !value.atsEvidence.every((evidence) =>
      isBoundedString(
        evidence,
        APPLICATION_PAGE_MODEL_LIMITS.atsEvidenceLength,
        false,
      ),
    ) ||
    new Set(value.atsEvidence).size !== value.atsEvidence.length ||
    !isMainPageSummary(value.mainPageSummary) ||
    !Array.isArray(value.frames) ||
    value.frames.length === 0 ||
    value.frames.length > APPLICATION_PAGE_MODEL_LIMITS.frames ||
    !Array.isArray(value.forms) ||
    value.forms.length > APPLICATION_PAGE_MODEL_LIMITS.forms ||
    !hasContiguousOrder(value.forms) ||
    !Array.isArray(value.messages) ||
    value.messages.length > APPLICATION_PAGE_MODEL_LIMITS.pageMessages ||
    !Array.isArray(value.actions) ||
    value.actions.length > APPLICATION_PAGE_MODEL_LIMITS.actions ||
    !hasContiguousOrder(value.actions) ||
    !isTruncation(value.truncation)
  ) {
    return false;
  }

  const context: ValidationContext = {
    formIds: new Set(),
    frameIds: new Set(),
    sectionIds: new Set(),
    identifiers: new Set(),
    sections: 0,
    questions: 0,
    controls: 0,
    options: 0,
  };

  if (!value.frames.every((frame) => isFrame(frame, context))) return false;
  if (!value.forms.every((form) => isForm(form, context))) return false;
  if (!value.actions.every((action) => isAction(action, context))) return false;
  if (!value.messages.every((message) => isMessage(message, context))) {
    return false;
  }

  return referencesAndCountsAreValid(
    value as unknown as ApplicationPageModelV1,
    context,
  );
}

export function validateApplicationPageModelV1(
  value: unknown,
): ApplicationPageModelValidationResult {
  if (isApplicationPageModelV1(value)) return { ok: true, model: value };
  return {
    ok: false,
    error: {
      code: "PAGE_MODEL_INVALID",
      message: "The application page model does not match version 1.",
    },
  };
}
