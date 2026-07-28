import {
  APPLICATION_PAGE_MODEL_VERSION,
  FILL_PLAN_LIMITS,
  FILL_PLAN_VERSION,
  type ApplicationControlV1,
  type ApplicationPageModelV1,
  type ApplicationQuestionV1,
  type FillPlanDisposition,
  type FillPlanEntryV1,
  type FillPlanReasonCode,
  type FillPlanReviewRepresentationV1,
  type FillPlanV1,
  type ProposedAnswerV1,
} from "@ascent/shared";
import type { ApplicationTargetRegistry } from "./application-model";
import { controlledAutomationError } from "./errors";

interface CreateFillPlanInput {
  planId: string;
  createdAt: string;
  sessionId: string;
  pageInstanceId: string;
  snapshotId: string;
  workerRevision: number;
  model: ApplicationPageModelV1;
  targetRegistry: ApplicationTargetRegistry;
  proposedAnswers: ProposedAnswerV1[];
}

interface IndexedControl {
  question: ApplicationQuestionV1;
  control: ApplicationControlV1;
  documentOrder: number;
}

const TEXT_CONTROLS = new Set([
  "text",
  "email",
  "telephone",
  "url",
  "number",
  "date",
  "month",
  "time",
  "textarea",
  "spinbutton",
]);
const SINGLE_OPTION_CONTROLS = new Set([
  "select",
  "radio-group",
  "combobox",
  "listbox",
]);
const MULTI_OPTION_CONTROLS = new Set([
  "checkbox-group",
  "listbox",
  "select",
  "combobox",
]);
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function validDate(value: string) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function validMonth(value: string) {
  const match = MONTH_PATTERN.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

function fail(
  code: Parameters<typeof controlledAutomationError>[0],
  message: string,
): never {
  throw controlledAutomationError(code, message);
}

function boundedLabel(label: string) {
  return label.slice(0, FILL_PLAN_LIMITS.questionLabelLength);
}

function protectedIdentification(
  question: ApplicationQuestionV1,
  control: ApplicationControlV1,
) {
  const evidence =
    `${question.label} ${control.accessibleName} ${control.autocomplete ?? ""}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return /\b(ssn|social security|social security number|national identification|national identity|national id|taxpayer identification|taxpayer id)\b/.test(
    evidence,
  );
}

function unsupportedReason(
  control: ApplicationControlV1,
): FillPlanReasonCode | null {
  if (control.controlType === "file") return "FILE_UPLOAD_UNSUPPORTED";
  if (control.controlType === "rich-text") return "RICH_TEXT_UNSUPPORTED";
  if (
    control.controlType === "unknown" ||
    control.controlType === "button-like"
  )
    return "CONTROL_KIND_UNSUPPORTED";
  if (
    ["select", "radio-group", "checkbox-group", "combobox", "listbox"].includes(
      control.controlType,
    ) &&
    control.options.length === 0
  ) {
    return "OPTIONS_UNAVAILABLE";
  }
  if (
    control.truncated &&
    [
      "select",
      "radio",
      "radio-group",
      "checkbox-group",
      "combobox",
      "listbox",
    ].includes(control.controlType)
  ) {
    return "OPTIONS_UNAVAILABLE";
  }
  if (control.controlType === "radio") return "CONTROL_SEMANTICS_UNCERTAIN";
  return null;
}

function compatible(proposal: ProposedAnswerV1, control: ApplicationControlV1) {
  if (proposal.answer.type === "text")
    return TEXT_CONTROLS.has(control.controlType);
  if (proposal.answer.type === "boolean")
    return control.controlType === "checkbox" && !control.multiple;
  if (proposal.answer.type === "single-option") {
    return SINGLE_OPTION_CONTROLS.has(control.controlType) && !control.multiple;
  }
  return (
    MULTI_OPTION_CONTROLS.has(control.controlType) &&
    (control.multiple || control.controlType === "checkbox-group")
  );
}

function validateText(value: string, control: ApplicationControlV1) {
  if (
    control.constraints.maxLength !== null &&
    value.length > control.constraints.maxLength
  ) {
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A proposed answer exceeds the field's structural maximum length.",
    );
  }
  if (
    control.controlType === "number" ||
    control.controlType === "spinbutton"
  ) {
    if (value.trim().length === 0 || !Number.isFinite(Number(value))) {
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A numeric proposed answer is not structurally valid.",
      );
    }
    const number = Number(value);
    if (
      control.constraints.minValue !== null &&
      number < control.constraints.minValue
    ) {
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A numeric proposed answer is outside the field's structural range.",
      );
    }
    if (
      control.constraints.maxValue !== null &&
      number > control.constraints.maxValue
    ) {
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A numeric proposed answer is outside the field's structural range.",
      );
    }
  }
  if (control.controlType === "date" && !validDate(value)) {
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A date proposed answer must use YYYY-MM-DD format.",
    );
  }
  if (control.controlType === "month" && !validMonth(value)) {
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A month proposed answer must use YYYY-MM format.",
    );
  }
  if (control.controlType === "time" && !TIME_PATTERN.test(value)) {
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A time proposed answer must use a machine-readable time format.",
    );
  }
}

function reviewRepresentation(
  proposal: ProposedAnswerV1,
  control: ApplicationControlV1,
): FillPlanReviewRepresentationV1 {
  if (proposal.answer.type === "text") {
    const truncated =
      proposal.answer.value.length > FILL_PLAN_LIMITS.reviewTextLength;
    return {
      kind: "text",
      text: proposal.answer.value.slice(0, FILL_PLAN_LIMITS.reviewTextLength),
      truncated,
    };
  }
  if (proposal.answer.type === "boolean") {
    return {
      kind: "boolean",
      text: proposal.answer.value ? "Yes" : "No",
      truncated: false,
    };
  }
  const optionIds =
    proposal.answer.type === "single-option"
      ? [proposal.answer.optionId]
      : proposal.answer.optionIds;
  const labels = optionIds.map(
    (optionId) =>
      control.options.find((option) => option.id === optionId)!.label ||
      "Unnamed option",
  );
  const joined = labels.join(", ");
  return {
    kind: "options",
    text: joined.slice(0, FILL_PLAN_LIMITS.reviewTextLength),
    truncated: joined.length > FILL_PLAN_LIMITS.reviewTextLength,
  };
}

function indexModel(model: ApplicationPageModelV1) {
  const index = new Map<string, IndexedControl>();
  let documentOrder = 0;
  const addQuestion = (question: ApplicationQuestionV1) => {
    for (const control of question.controls) {
      index.set(control.controlId, { question, control, documentOrder });
      documentOrder += 1;
    }
  };
  for (const frame of model.frames)
    frame.ungroupedQuestions.forEach(addQuestion);
  for (const form of model.forms) {
    for (const section of form.sections) section.questions.forEach(addQuestion);
  }
  return index;
}

function dispositionEntry(
  indexed: IndexedControl,
  proposal: ProposedAnswerV1 | undefined,
): Omit<FillPlanEntryV1, "planEntryId"> | null {
  const { question, control, documentOrder } = indexed;
  const base = {
    questionId: question.questionId,
    controlId: control.controlId,
    questionLabel: boundedLabel(question.label),
    controlKind: control.controlType,
    documentOrder,
    proposedAnswerType: proposal?.answer.type ?? null,
    required: question.required || control.required,
  };
  const emptyReview: FillPlanReviewRepresentationV1 = {
    kind: "none",
    text: null,
    truncated: false,
  };
  if (control.controlType === "password") {
    if (!proposal) return null;
    return {
      ...base,
      review: emptyReview,
      disposition: "prohibited",
      reasonCodes: ["PASSWORD_PROTECTED"],
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
  }
  if (protectedIdentification(question, control)) {
    if (!proposal) return null;
    return {
      ...base,
      review: emptyReview,
      disposition: "prohibited",
      reasonCodes: ["PROTECTED_IDENTIFICATION"],
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
  }
  if (control.disabled || question.disabled) {
    if (!proposal) return null;
    return {
      ...base,
      review: emptyReview,
      disposition: "prohibited",
      reasonCodes: ["CONTROL_DISABLED"],
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
  }
  if (control.readOnly || question.readOnly) {
    if (!proposal) return null;
    return {
      ...base,
      review: emptyReview,
      disposition: "prohibited",
      reasonCodes: ["CONTROL_READ_ONLY"],
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
  }
  const manualReason = unsupportedReason(control);
  if (manualReason) {
    return {
      ...base,
      review: proposal ? reviewRepresentation(proposal, control) : emptyReview,
      disposition: "manual-only",
      reasonCodes: [manualReason],
      userReviewRequired: true,
      futureExecutionSupported: false,
    };
  }
  if (!proposal) return null;
  return {
    ...base,
    review: reviewRepresentation(proposal, control),
    disposition: "ready",
    reasonCodes: ["ANSWER_READY"],
    userReviewRequired: false,
    futureExecutionSupported: true,
  };
}

export function createFillPlan(input: CreateFillPlanInput): FillPlanV1 {
  if (
    input.model.applicationPageModelVersion !== APPLICATION_PAGE_MODEL_VERSION
  ) {
    fail(
      "UNSUPPORTED_MODEL_VERSION",
      "The application page model version is unsupported.",
    );
  }
  if (input.model.pageInstanceId !== input.pageInstanceId) {
    fail(
      "STALE_PAGE_INSTANCE",
      "The application page changed. Capture a new model and try again.",
    );
  }
  if (input.model.snapshotId !== input.snapshotId) {
    fail(
      "STALE_SNAPSHOT",
      "The application model snapshot is stale. Refresh and try again.",
    );
  }
  if (input.targetRegistry.size === 0) {
    fail(
      "STALE_SNAPSHOT",
      "The application model snapshot is no longer available.",
    );
  }
  const indexedControls = indexModel(input.model);
  const proposals = new Map<string, ProposedAnswerV1>();
  for (const proposal of input.proposedAnswers) {
    const questionTarget = input.targetRegistry.get(proposal.questionId);
    const controlTarget = input.targetRegistry.get(proposal.controlId);
    if (!questionTarget || questionTarget.targetType !== "question") {
      fail(
        "TARGET_NOT_FOUND",
        "A proposed question target is unavailable in the current snapshot.",
      );
    }
    if (!controlTarget || controlTarget.targetType !== "control") {
      fail(
        "TARGET_NOT_FOUND",
        "A proposed control target is unavailable in the current snapshot.",
      );
    }
    for (const target of [questionTarget, controlTarget]) {
      if (target.pageInstanceId !== input.pageInstanceId)
        fail(
          "STALE_PAGE_INSTANCE",
          "The application page changed. Capture a new model and try again.",
        );
      if (
        target.snapshotId !== input.snapshotId ||
        target.sessionId !== input.sessionId
      )
        fail(
          "STALE_SNAPSHOT",
          "The application model snapshot is stale. Refresh and try again.",
        );
    }
    if (
      controlTarget.questionId !== proposal.questionId ||
      questionTarget.questionId !== proposal.questionId
    ) {
      fail(
        "TARGET_ASSOCIATION_INVALID",
        "A proposed answer does not match its current question.",
      );
    }
    const indexed = indexedControls.get(proposal.controlId);
    if (!indexed || indexed.question.questionId !== proposal.questionId) {
      fail(
        "TARGET_ASSOCIATION_INVALID",
        "A proposed answer does not match its current control.",
      );
    }
    const { question, control } = indexed;
    if (
      control.controlType === "password" ||
      protectedIdentification(question, control)
    ) {
      proposals.set(proposal.controlId, proposal);
      continue;
    }
    if (!compatible(proposal, control)) {
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A proposed answer type is incompatible with its control.",
      );
    }
    if (proposal.answer.type === "text")
      validateText(proposal.answer.value, control);
    const optionIds =
      proposal.answer.type === "single-option"
        ? [proposal.answer.optionId]
        : proposal.answer.type === "multi-option"
          ? proposal.answer.optionIds
          : [];
    for (const optionId of optionIds) {
      const target = input.targetRegistry.get(optionId);
      const option = control.options.find(
        (candidate) => candidate.id === optionId,
      );
      if (
        !target ||
        target.targetType !== "option" ||
        !option ||
        option.disabled
      ) {
        fail(
          "OPTION_NOT_FOUND",
          "A proposed option is unavailable in the current snapshot.",
        );
      }
      if (
        target.snapshotId !== input.snapshotId ||
        target.controlId !== control.controlId ||
        target.questionId !== question.questionId
      ) {
        fail(
          "TARGET_ASSOCIATION_INVALID",
          "A proposed option does not match its current control.",
        );
      }
    }
    proposals.set(proposal.controlId, proposal);
  }

  const entries: FillPlanEntryV1[] = [];
  const missingRequired: FillPlanV1["missingRequired"] = [];
  for (const indexed of [...indexedControls.values()].sort(
    (a, b) => a.documentOrder - b.documentOrder,
  )) {
    const proposal = proposals.get(indexed.control.controlId);
    const entry = dispositionEntry(indexed, proposal);
    if (entry)
      entries.push({
        planEntryId: `${input.planId}-${entries.length + 1}`,
        ...entry,
      });
    const required = indexed.question.required || indexed.control.required;
    if (
      !required ||
      indexed.control.hasExistingAnswer === true ||
      indexed.question.hasExistingAnswer === true
    )
      continue;
    const executable = entry?.disposition === "ready";
    if (!executable) {
      missingRequired.push({
        questionId: indexed.question.questionId,
        controlId: indexed.control.controlId,
        questionLabel: boundedLabel(indexed.question.label),
        reason:
          indexed.control.controlType === "password"
            ? "PASSWORD_MANUAL_ENTRY_REQUIRED"
            : protectedIdentification(indexed.question, indexed.control)
              ? "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED"
              : indexed.control.disabled || indexed.question.disabled
                ? "CONTROL_DISABLED"
                : indexed.control.readOnly || indexed.question.readOnly
                  ? "CONTROL_READ_ONLY"
                  : indexed.control.hasExistingAnswer === "unknown" ||
                      indexed.question.hasExistingAnswer === "unknown"
                    ? "EXISTING_ANSWER_UNKNOWN"
                    : proposal
                      ? "NO_EXECUTABLE_ANSWER"
                      : "NO_PROPOSED_ANSWER",
      });
    }
  }

  if (
    entries.length > FILL_PLAN_LIMITS.planEntries ||
    missingRequired.length > FILL_PLAN_LIMITS.missingRequiredEntries
  ) {
    fail("FILL_PLAN_INVALID", "The fill plan exceeds its safe output limits.");
  }
  const dispositions: FillPlanDisposition[] = [
    "ready",
    "needs-review",
    "manual-only",
    "prohibited",
    "invalid",
  ];
  const counts = Object.fromEntries(
    dispositions.map((disposition) => [
      disposition,
      entries.filter((entry) => entry.disposition === disposition).length,
    ]),
  ) as FillPlanV1["counts"];
  const warnings = input.model.truncation.truncated
    ? ["The application page model was truncated; review the page manually."]
    : [];
  const status: FillPlanV1["status"] =
    counts.prohibited > 0
      ? "blocked"
      : counts.invalid > 0
        ? "invalid"
        : counts["needs-review"] > 0 ||
            counts["manual-only"] > 0 ||
            missingRequired.length > 0 ||
            warnings.length > 0
          ? "needs-review"
          : "ready";
  return {
    fillPlanVersion: FILL_PLAN_VERSION,
    planId: input.planId,
    createdAt: input.createdAt,
    sessionId: input.sessionId,
    pageInstanceId: input.pageInstanceId,
    snapshotId: input.snapshotId,
    workerRevision: input.workerRevision,
    status,
    entries,
    missingRequired,
    counts,
    warnings,
    truncation: {
      truncated: false,
      omittedPlanEntries: 0,
      omittedMissingRequired: 0,
      omittedWarnings: 0,
    },
  };
}
