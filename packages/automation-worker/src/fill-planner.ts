import {
  APPLICATION_PAGE_MODEL_VERSION,
  FILL_PLAN_LIMITS,
  FILL_PLAN_VERSION,
  type ApplicationControlV2,
  type ApplicationPageModelV2,
  type ApplicationQuestionV2,
  type FillPlanControlReviewV2,
  type FillPlanDispositionV2,
  type FillPlanEntryV2,
  type FillPlanReasonCodeV2,
  type FillPlanV2,
  type ProposedAnswerValueV2,
  type ProposedQuestionAnswerV2,
} from "@ascent/shared";
import type { ApplicationTargetRegistry } from "./application-model";
import { controlledAutomationError } from "./errors";

interface CreateFillPlanInput {
  planId: string;
  createdAt: string;
  sessionId: string;
  pageInstanceId: string;
  applicationViewId: string;
  snapshotId: string;
  workerRevision: number;
  model: ApplicationPageModelV2;
  targetRegistry: ApplicationTargetRegistry;
  proposedAnswers: ProposedQuestionAnswerV2[];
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
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const fail = (
  code: Parameters<typeof controlledAutomationError>[0],
  message: string,
): never => {
  throw controlledAutomationError(code, message);
};
function validateText(value: string, control: ApplicationControlV2) {
  if (
    control.constraints.minLength !== null &&
    value.length < control.constraints.minLength
  )
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A proposed answer is shorter than the field's structural minimum length.",
    );
  if (
    control.constraints.maxLength !== null &&
    value.length > control.constraints.maxLength
  )
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A proposed answer exceeds the field's structural maximum length.",
    );
  if (["number", "spinbutton"].includes(control.controlType)) {
    if (value.trim() === "" || !Number.isFinite(Number(value)))
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A numeric proposed answer is not structurally valid.",
      );
    const numeric = Number(value);
    if (
      (control.constraints.minValue !== null &&
        numeric < control.constraints.minValue) ||
      (control.constraints.maxValue !== null &&
        numeric > control.constraints.maxValue)
    )
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A numeric proposed answer is outside the field's structural range.",
      );
  }
  if (control.controlType === "date") {
    const match = DATE_PATTERN.exec(value);
    if (
      !match ||
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
    )
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A date proposed answer must use a valid YYYY-MM-DD date.",
      );
  }
  if (control.controlType === "month") {
    const match = MONTH_PATTERN.exec(value);
    const month = Number(match?.[2]);
    if (!match || month < 1 || month > 12)
      fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A month proposed answer must use a valid YYYY-MM month.",
      );
  }
  if (control.controlType === "time" && !TIME_PATTERN.test(value))
    fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A time proposed answer must use a machine-readable time format.",
    );
}
function review(answer: ProposedAnswerValueV2, control: ApplicationControlV2) {
  if (answer.type === "text")
    return {
      kind: "text" as const,
      text: answer.value.slice(0, FILL_PLAN_LIMITS.reviewTextLength),
      truncated: answer.value.length > FILL_PLAN_LIMITS.reviewTextLength,
    };
  if (answer.type === "boolean")
    return {
      kind: "boolean" as const,
      text: answer.value ? "Yes" : "No",
      truncated: false,
    };
  const ids =
    answer.type === "single-option" ? [answer.optionId] : answer.optionIds;
  const text = ids
    .map(
      (id) =>
        control.options.find((item) => item.optionId === id)?.label.text ??
        "Unnamed option",
    )
    .join(", ");
  return {
    kind: "options" as const,
    text: text.slice(0, FILL_PLAN_LIMITS.reviewTextLength),
    truncated: text.length > FILL_PLAN_LIMITS.reviewTextLength,
  };
}
function emptyReview() {
  return { kind: "none" as const, text: null, truncated: false };
}
function aggregateDisposition(
  controls: FillPlanControlReviewV2[],
): FillPlanDispositionV2 {
  for (const disposition of [
    "invalid",
    "prohibited",
    "needs-review",
    "manual-only",
    "ready",
  ] as const)
    if (controls.some((item) => item.disposition === disposition))
      return disposition;
  return "needs-review";
}
function aggregateReasons(
  controls: FillPlanControlReviewV2[],
  extra: FillPlanReasonCodeV2[] = [],
) {
  return [
    ...new Set([...extra, ...controls.flatMap((item) => item.reasonCodes)]),
  ].slice(0, FILL_PLAN_LIMITS.reasonCodesPerEntry);
}
function controlReview(
  question: ApplicationQuestionV2,
  control: ApplicationControlV2,
  proposal: ProposedQuestionAnswerV2["controlAnswers"][number] | undefined,
  registry: ApplicationTargetRegistry,
): FillPlanControlReviewV2 | null {
  const target = registry.get(control.controlId);
  if (
    !target ||
    target.targetType !== "control" ||
    target.questionId !== question.questionId
  ) {
    return fail(
      "TARGET_ASSOCIATION_INVALID",
      "A proposed answer target does not match the current question.",
    );
  }
  if (proposal && proposal.controlId !== control.controlId)
    return fail(
      "TARGET_ASSOCIATION_INVALID",
      "A proposed answer target does not match the current control.",
    );
  const base = {
    controlId: control.controlId,
    controlType: control.controlType,
    semanticPart: control.semanticPart,
    proposedAnswerType:
      proposal && "answer" in proposal ? proposal.answer.type : null,
  };
  if (proposal && "attempt" in proposal) {
    if (target.draftPolicy === "prohibited")
      return {
        ...base,
        review: emptyReview(),
        disposition: "prohibited",
        reasonCodes: [
          control.controlType === "password"
            ? "PASSWORD_PROTECTED"
            : "PROTECTED_IDENTIFICATION",
        ],
      };
    if (target.draftPolicy === "manual-only")
      return {
        ...base,
        review: emptyReview(),
        disposition: "manual-only",
        reasonCodes: [
          control.disabled
            ? "CONTROL_DISABLED"
            : control.readOnly
              ? "CONTROL_READ_ONLY"
              : control.controlType === "file"
                ? "FILE_UPLOAD_UNSUPPORTED"
                : control.controlType === "rich-text"
                  ? "RICH_TEXT_UNSUPPORTED"
                  : [
                        "select",
                        "radio-group",
                        "checkbox-group",
                        "combobox",
                        "listbox",
                      ].includes(control.controlType) &&
                      control.options.length === 0
                    ? "OPTIONS_UNAVAILABLE"
                    : control.controlType === "radio" ||
                        control.choiceCardinality === "unknown"
                      ? "CONTROL_SEMANTICS_UNCERTAIN"
                      : "CONTROL_KIND_UNSUPPORTED",
        ],
      };
    return fail(
      "FILL_PLAN_INVALID",
      "A prohibited-attempt marker does not match current policy.",
    );
  }
  if (target.draftPolicy === "prohibited") {
    if (proposal)
      return fail(
        "PROTECTED_FIELD",
        "Ascent does not accept answers for protected fields.",
      );
    return null;
  }
  if (target.draftPolicy === "manual-only")
    return {
      ...base,
      review: emptyReview(),
      disposition: "manual-only",
      reasonCodes: [
        control.disabled
          ? "CONTROL_DISABLED"
          : control.readOnly
            ? "CONTROL_READ_ONLY"
            : control.controlType === "file"
              ? "FILE_UPLOAD_UNSUPPORTED"
              : control.controlType === "rich-text"
                ? "RICH_TEXT_UNSUPPORTED"
                : [
                      "select",
                      "radio-group",
                      "checkbox-group",
                      "combobox",
                      "listbox",
                    ].includes(control.controlType) &&
                    control.options.length === 0
                  ? "OPTIONS_UNAVAILABLE"
                  : control.controlType === "radio" ||
                      control.choiceCardinality === "unknown"
                    ? "CONTROL_SEMANTICS_UNCERTAIN"
                    : "CONTROL_KIND_UNSUPPORTED",
      ],
    };
  if (!proposal) return null;
  if (!("answer" in proposal))
    return fail(
      "FILL_PLAN_INVALID",
      "A prohibited-attempt marker does not match current policy.",
    );
  const answer = proposal.answer;
  if (!target.allowedAnswerTypes?.includes(answer.type))
    return fail(
      "ANSWER_TYPE_INCOMPATIBLE",
      "A proposed answer type is incompatible with its control.",
    );
  if (answer.type === "text") {
    if (!TEXT_CONTROLS.has(control.controlType))
      return fail(
        "ANSWER_TYPE_INCOMPATIBLE",
        "A proposed answer type is incompatible with its control.",
      );
    validateText(answer.value, control);
  }
  const optionIds: string[] =
    answer.type === "single-option"
      ? [answer.optionId]
      : answer.type === "multi-option"
        ? answer.optionIds
        : [];
  if (
    optionIds.some(
      (id) =>
        !target.allowedOptionIds?.includes(id) ||
        control.options.find((item) => item.optionId === id)?.disabled,
    )
  )
    return fail(
      "OPTION_NOT_FOUND",
      "A proposed option is unavailable in the current snapshot.",
    );
  return {
    ...base,
    review: review(answer, control),
    disposition: "ready",
    reasonCodes: ["ANSWER_READY"],
  };
}
function missingReason(
  question: ApplicationQuestionV2,
  controls: ApplicationControlV2[],
  proposed: Set<string>,
) {
  if (controls.some((item) => item.controlType === "password"))
    return "PASSWORD_MANUAL_ENTRY_REQUIRED" as const;
  if (question.answerPolicy.policy === "prohibited")
    return "PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED" as const;
  if (controls.some((item) => item.disabled))
    return "CONTROL_DISABLED" as const;
  if (controls.some((item) => item.readOnly))
    return "CONTROL_READ_ONLY" as const;
  if (
    controls.length > 1 &&
    controls.some((item) => proposed.has(item.controlId)) &&
    controls.some((item) => !proposed.has(item.controlId))
  )
    return "COMPOSITE_ANSWER_INCOMPLETE" as const;
  if (
    question.hasExistingAnswer === "unknown" ||
    controls.some((item) => item.hasExistingAnswer === "unknown")
  )
    return "EXISTING_ANSWER_UNKNOWN" as const;
  return "NO_PROPOSED_ANSWER" as const;
}

export function createFillPlan(input: CreateFillPlanInput): FillPlanV2 {
  if (
    input.model.applicationPageModelVersion !== APPLICATION_PAGE_MODEL_VERSION
  )
    fail(
      "UNSUPPORTED_MODEL_VERSION",
      "The application page model version is unsupported.",
    );
  if (input.model.pageInstanceId !== input.pageInstanceId)
    fail(
      "STALE_PAGE_INSTANCE",
      "The application page changed. Capture a new model and try again.",
    );
  if (
    input.model.applicationViewId !== input.applicationViewId ||
    input.model.identityReliability !== "reliable"
  )
    fail(
      "STALE_APPLICATION_VIEW",
      "The application view changed. Capture a new model and try again.",
    );
  if (input.model.snapshotId !== input.snapshotId)
    fail(
      "STALE_SNAPSHOT",
      "The application model snapshot is stale. Refresh and try again.",
    );
  if (input.model.truncation.identityAffected)
    fail(
      "FILL_PLAN_INVALID",
      "The partial current-view capture cannot be planned safely.",
    );
  const modelQuestionIds = new Set(
    input.model.questions.map((question) => question.questionId),
  );
  if (
    input.proposedAnswers.some(
      (proposal) => !modelQuestionIds.has(proposal.questionId),
    )
  )
    fail(
      "TARGET_NOT_FOUND",
      "A proposed answer target is unavailable in the current snapshot.",
    );
  const proposals = new Map(
    input.proposedAnswers.map((item) => [item.questionId, item]),
  );
  const entries: FillPlanEntryV2[] = [];
  const missingRequired: FillPlanV2["missingRequired"] = [];
  for (const question of [...input.model.questions].sort(
    (a, b) => a.documentOrder - b.documentOrder,
  )) {
    const proposedQuestion = proposals.get(question.questionId);
    const proposalMap = new Map(
      proposedQuestion?.controlAnswers.map((item) => [item.controlId, item]),
    );
    if (
      proposedQuestion &&
      proposedQuestion.controlAnswers.some(
        (item) =>
          !question.controls.some(
            (control) => control.controlId === item.controlId,
          ),
      )
    )
      fail(
        "TARGET_ASSOCIATION_INVALID",
        "A proposed answer target does not match the current question.",
      );
    const controls = question.controls
      .map((control) =>
        controlReview(
          question,
          control,
          proposalMap.get(control.controlId),
          input.targetRegistry,
        ),
      )
      .filter((item): item is FillPlanControlReviewV2 => item !== null);
    const extra: FillPlanReasonCodeV2[] = [];
    if (question.requirementState === "unspecified" && !proposedQuestion)
      extra.push("REQUIREMENT_UNSPECIFIED");
    if (
      question.truncated ||
      question.label.truncated ||
      question.description?.truncated ||
      question.controls.some(
        (item) =>
          item.accessibleName.truncated ||
          item.options.some((option) => option.label.truncated),
      )
    )
      extra.push("WORDING_TRUNCATED");
    if (
      question.controls.length > 1 &&
      proposedQuestion &&
      proposalMap.size < question.controls.length
    )
      extra.push("COMPOSITE_ANSWER_INCOMPLETE");
    if (extra.length > 0 || controls.length > 0) {
      const disposition =
        extra.length > 0 ? "needs-review" : aggregateDisposition(controls);
      const reasons = aggregateReasons(controls, extra);
      entries.push({
        planEntryId: `${input.planId}-${entries.length + 1}`,
        questionId: question.questionId,
        questionLabel: question.label.text,
        documentOrder: question.documentOrder,
        requirementState: question.requirementState,
        answerPolicy: question.answerPolicy.policy,
        choiceCardinality: question.choiceCardinality,
        controls,
        disposition,
        reasonCodes: reasons,
        userReviewRequired: disposition !== "ready",
        futureExecutionSupported:
          disposition === "ready" && !question.truncated,
      });
    }
    if (
      question.requirementState === "required" &&
      question.hasExistingAnswer !== true
    ) {
      const proposedIds = new Set(
        proposedQuestion?.controlAnswers.map((item) => item.controlId),
      );
      const unresolved = question.controls
        .filter(
          (item) =>
            item.hasExistingAnswer !== true && !proposedIds.has(item.controlId),
        )
        .map((item) => item.controlId);
      if (
        unresolved.length > 0 ||
        question.controls.some(
          (item) =>
            input.targetRegistry.get(item.controlId)?.draftPolicy !==
            "draftable",
        )
      )
        missingRequired.push({
          questionId: question.questionId,
          questionLabel: question.label.text,
          unresolvedControlIds: unresolved.length
            ? unresolved
            : question.controls.map((item) => item.controlId),
          reason: missingReason(question, question.controls, proposedIds),
        });
    }
  }
  const viewReviewReasons: FillPlanV2["viewReviewReasons"] = [];
  if (input.model.questions.length === 0)
    viewReviewReasons.push("no-answer-bearing-controls");
  if (
    input.model.pagePurpose === "review" ||
    input.model.pagePurpose === "review-submit-boundary"
  )
    viewReviewReasons.push("review-page");
  if (
    input.model.pagePurpose === "review-submit-boundary" ||
    input.model.actions.some((item) => item.dangerous)
  )
    viewReviewReasons.push("submission-boundary");
  const dispositions: FillPlanDispositionV2[] = [
    "ready",
    "needs-review",
    "manual-only",
    "prohibited",
    "invalid",
  ];
  const counts = Object.fromEntries(
    dispositions.map((item) => [
      item,
      entries.filter((entry) => entry.disposition === item).length,
    ]),
  ) as FillPlanV2["counts"];
  const warnings = input.model.truncation.truncated
    ? ["The current-view model is partial; review omitted structure manually."]
    : [];
  const status: FillPlanV2["status"] = counts.prohibited
    ? "blocked"
    : counts.invalid
      ? "invalid"
      : counts["needs-review"] ||
          counts["manual-only"] ||
          missingRequired.length ||
          warnings.length ||
          viewReviewReasons.length
        ? "needs-review"
        : "ready";
  return {
    fillPlanVersion: FILL_PLAN_VERSION,
    scope: "current-view",
    planId: input.planId,
    createdAt: input.createdAt,
    sessionId: input.sessionId,
    pageInstanceId: input.pageInstanceId,
    applicationViewId: input.applicationViewId,
    snapshotId: input.snapshotId,
    workerRevision: input.workerRevision,
    pagePurpose: input.model.pagePurpose,
    status,
    viewReviewReasons,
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
