import { randomUUID } from "node:crypto";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  APPLICATION_PAGE_MODEL_VERSION,
  type ApplicationActionType,
  type ApplicationControlType,
  type ApplicationMessageSeverity,
  type ApplicationPageModelCollection,
  type ApplicationPageModelCollectionCounts,
  type ApplicationPageModelV1,
  type ApplicationQuestionV1,
  type ApplicationStructuralConstraintsV1,
  type ApplicationValidationState,
  type AtsClassification,
} from "@ascent/shared";
import { classifyAts, sanitizeInspectionUrl } from "./inspection";

export type ApplicationTargetType =
  | "frame"
  | "form"
  | "section"
  | "question"
  | "control"
  | "option"
  | "action"
  | "message";

export interface ApplicationTargetMetadata {
  targetId: string;
  targetType: ApplicationTargetType;
  snapshotId: string;
  pageInstanceId: string;
  frameId: string;
  sessionId: string;
  navigationGeneration: number;
  questionId?: string;
  controlId?: string;
}

export class ApplicationTargetRegistry {
  private readonly targets = new Map<string, ApplicationTargetMetadata>();

  replace(entries: readonly ApplicationTargetMetadata[]) {
    this.targets.clear();
    for (const entry of entries) this.targets.set(entry.targetId, { ...entry });
  }

  clear() {
    this.targets.clear();
  }

  list(): ApplicationTargetMetadata[] {
    return [...this.targets.values()].map((entry) => ({ ...entry }));
  }

  get(targetId: string): ApplicationTargetMetadata | undefined {
    const entry = this.targets.get(targetId);
    return entry ? { ...entry } : undefined;
  }

  get size() {
    return this.targets.size;
  }
}

export interface RawApplicationStructuralConstraints {
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  step?: number | null;
  patternPresent?: boolean;
}

export interface RawApplicationOption {
  label: string;
  disabled: boolean;
}

export interface RawApplicationControl {
  controlType: ApplicationControlType;
  nativeType?: string | null;
  accessibleName: string;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
  multiple?: boolean;
  autocomplete: string | null;
  constraints?: RawApplicationStructuralConstraints;
  options: RawApplicationOption[];
}

export interface RawApplicationQuestion {
  label: string;
  description: string | null;
  required: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  validationState?: ApplicationValidationState;
  constraints?: RawApplicationStructuralConstraints;
  controls: RawApplicationControl[];
  validationMessages?: Array<{
    severity: ApplicationMessageSeverity;
    text: string;
  }>;
}

export interface RawApplicationSection {
  title: string;
  description: string | null;
  questions: RawApplicationQuestion[];
}

export interface RawApplicationForm {
  accessibleName: string;
  sections: RawApplicationSection[];
  ungrouped?: boolean;
}

export interface RawApplicationAction {
  formIndex: number | null;
  sectionIndex?: number | null;
  label: string;
  disabled: boolean;
}

export interface RawApplicationMessage {
  formIndex: number | null;
  sectionIndex: number | null;
  questionIndex: number | null;
  severity: ApplicationMessageSeverity;
  text: string;
}

export interface RawApplicationFrameContent {
  title: string;
  forms: RawApplicationForm[];
  ungroupedQuestions?: RawApplicationQuestion[];
  actions: RawApplicationAction[];
  messages: RawApplicationMessage[];
  omitted?: ApplicationPageModelCollectionCounts;
}

export interface RawApplicationFrame {
  parentIndex: number | null;
  title: string;
  url: string | null;
  sameOrigin: boolean;
  accessible: boolean;
  content: RawApplicationFrameContent | null;
}

export interface BuildApplicationPageModelInput {
  snapshotId: string;
  pageInstanceId: string;
  requestedUrl?: string;
  url: string;
  probableAts?: AtsClassification;
  atsEvidence?: string[];
  title: string;
  capturedAt: string;
  revision: number;
  stabilizationStatus: ApplicationPageModelV1["stabilizationStatus"];
  frames: RawApplicationFrame[];
  omittedFrames?: number;
  sessionId: string;
  navigationGeneration: number;
  createTargetId?: () => string;
}

interface IdentifierFactory {
  next(): string;
}

const COLLECTION_ORDER: readonly ApplicationPageModelCollection[] = [
  "frames",
  "forms",
  "sections",
  "questions",
  "controls",
  "options",
  "actions",
  "messages",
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

const EMPTY_CONSTRAINTS: ApplicationStructuralConstraintsV1 = {
  minLength: null,
  maxLength: null,
  minValue: null,
  maxValue: null,
  step: null,
  patternPresent: false,
};

function boundedText(value: string, limit: number) {
  return value.replace(/\s+/g, " ").trim().slice(0, limit);
}

function presenceText(value: string | null, placeholder: string) {
  return value !== null && boundedText(value, 1).length > 0
    ? placeholder
    : null;
}

function safeUrl(value: string | null) {
  if (value === null) return null;
  try {
    return sanitizeInspectionUrl(value);
  } catch {
    return null;
  }
}

function finiteNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonNegativeInteger(value: number | null | undefined) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function normalizeConstraints(
  constraints?: RawApplicationStructuralConstraints,
): ApplicationStructuralConstraintsV1 {
  const minLength = nonNegativeInteger(constraints?.minLength);
  const maxLength = nonNegativeInteger(constraints?.maxLength);
  const minValue = finiteNumber(constraints?.minValue);
  const maxValue = finiteNumber(constraints?.maxValue);
  const step = finiteNumber(constraints?.step);
  return {
    minLength:
      minLength !== null && (maxLength === null || minLength <= maxLength)
        ? minLength
        : null,
    maxLength:
      maxLength !== null && (minLength === null || minLength <= maxLength)
        ? maxLength
        : null,
    minValue:
      minValue !== null && (maxValue === null || minValue <= maxValue)
        ? minValue
        : null,
    maxValue:
      maxValue !== null && (minValue === null || minValue <= maxValue)
        ? maxValue
        : null,
    step: step !== null && step > 0 ? step : null,
    patternPresent: constraints?.patternPresent === true,
  };
}

function combineConstraints(
  explicit: RawApplicationStructuralConstraints | undefined,
  controls: readonly { constraints: ApplicationStructuralConstraintsV1 }[],
): ApplicationStructuralConstraintsV1 {
  if (explicit) return normalizeConstraints(explicit);
  if (controls.length !== 1) return { ...EMPTY_CONSTRAINTS };
  return { ...controls[0]!.constraints };
}

function createCounts(): ApplicationPageModelCollectionCounts {
  return {
    frames: 0,
    forms: 0,
    sections: 0,
    questions: 0,
    controls: 0,
    options: 0,
    actions: 0,
    messages: 0,
  };
}

function identifierFactory(createTargetId: () => string): IdentifierFactory {
  return {
    next() {
      return createTargetId();
    },
  };
}

function answerControls(question: RawApplicationQuestion) {
  return question.controls.filter(
    (control) => control.controlType !== "button-like",
  );
}

function hasAnswerControls(question: RawApplicationQuestion) {
  return answerControls(question).length > 0;
}

function answerQuestions(section: RawApplicationSection) {
  return section.questions.filter(hasAnswerControls);
}

function countQuestionContent(question: RawApplicationQuestion) {
  const controls = answerControls(question);
  return {
    controls: controls.length,
    options: controls.reduce(
      (total, control) => total + control.options.length,
      0,
    ),
  };
}

function countSectionContent(section: RawApplicationSection) {
  let controls = 0;
  let options = 0;
  const questions = answerQuestions(section);
  for (const question of questions) {
    const counts = countQuestionContent(question);
    controls += counts.controls;
    options += counts.options;
  }
  return { questions: questions.length, controls, options };
}

function countFormContent(form: RawApplicationForm) {
  let questions = 0;
  let controls = 0;
  let options = 0;
  for (const section of form.sections) {
    const counts = countSectionContent(section);
    questions += counts.questions;
    controls += counts.controls;
    options += counts.options;
  }
  return { sections: form.sections.length, questions, controls, options };
}

export function classifyApplicationAction(
  label: string,
): ApplicationActionType {
  const normalized = boundedText(
    label,
    APPLICATION_PAGE_MODEL_LIMITS.textLength,
  )
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (/\b(submit|send)\b/.test(normalized)) return "submit";
  if (/\b(save)\b.*\b(continue|next|proceed)\b/.test(normalized)) {
    return "save-and-continue";
  }
  if (/\b(create|register|join)\b.*\b(account|profile)\b/.test(normalized)) {
    return "create-account";
  }
  if (/\b(sign in|signin|log in|login)\b/.test(normalized)) return "sign-in";
  if (/\b(add)\b.*\b(another|more)\b/.test(normalized)) return "add-another";
  if (/\b(remove|delete)\b/.test(normalized)) return "remove";
  if (/\b(upload|attach)\b/.test(normalized)) return "upload";
  if (/\b(cancel|discard)\b/.test(normalized)) return "cancel";
  if (/\b(back|previous|return)\b/.test(normalized)) return "back";
  if (/\b(review|check)\b/.test(normalized)) return "review";
  if (/\bsave\b/.test(normalized)) return "save";
  if (/\b(continue|next|proceed)\b/.test(normalized)) return "continue";
  return "unknown";
}

export function buildApplicationPageModel(
  input: BuildApplicationPageModelInput,
): {
  model: ApplicationPageModelV1;
  targets: ApplicationTargetMetadata[];
} {
  const ids = identifierFactory(input.createTargetId ?? randomUUID);
  const issuedIds = new Set<string>();
  const nextId = () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = ids.next();
      if (
        candidate.length > 0 &&
        candidate.length <= APPLICATION_PAGE_MODEL_LIMITS.identifierLength &&
        !issuedIds.has(candidate)
      ) {
        issuedIds.add(candidate);
        return candidate;
      }
    }
    throw new Error("The opaque target identifier source was invalid.");
  };
  const omitted = createCounts();
  const targets: ApplicationTargetMetadata[] = [];
  const register = (
    targetId: string,
    targetType: ApplicationTargetType,
    frameId: string,
    association: Pick<
      ApplicationTargetMetadata,
      "questionId" | "controlId"
    > = {},
  ) => {
    targets.push({
      targetId,
      targetType,
      snapshotId: input.snapshotId,
      pageInstanceId: input.pageInstanceId,
      frameId,
      sessionId: input.sessionId,
      navigationGeneration: input.navigationGeneration,
      ...association,
    });
  };

  const includedRawFrames = input.frames.slice(
    0,
    APPLICATION_PAGE_MODEL_LIMITS.frames,
  );
  omitted.frames = Math.max(
    input.omittedFrames ?? 0,
    input.frames.length - includedRawFrames.length,
  );
  for (const rawFrame of includedRawFrames) {
    if (!rawFrame.content?.omitted) continue;
    for (const collection of COLLECTION_ORDER) {
      if (collection !== "frames") {
        omitted[collection] += rawFrame.content.omitted[collection];
      }
    }
  }

  const frameIds = includedRawFrames.map(() => nextId());
  const frames: ApplicationPageModelV1["frames"] = includedRawFrames.map(
    (rawFrame, index) => {
      const frameId = frameIds[index]!;
      register(frameId, "frame", frameId);
      const parentFrameId =
        rawFrame.parentIndex === null
          ? null
          : (frameIds[rawFrame.parentIndex] ?? null);
      const inspected =
        rawFrame.sameOrigin && rawFrame.accessible && rawFrame.content !== null;
      return {
        frameId,
        parentFrameId,
        title: boundedText(
          rawFrame.title,
          APPLICATION_PAGE_MODEL_LIMITS.textLength,
        ),
        url: safeUrl(rawFrame.url),
        mainFrame: index === 0,
        sameOrigin: rawFrame.sameOrigin,
        accessible: rawFrame.accessible,
        inspected,
        warning: inspected
          ? null
          : rawFrame.sameOrigin
            ? "Frame content was not inspected."
            : "Cross-origin frame was not inspected.",
        ungroupedQuestions: [],
        truncated: false,
      };
    },
  );

  let sectionCount = 0;
  let questionCount = 0;
  let controlCount = 0;
  let optionCount = 0;
  const forms: ApplicationPageModelV1["forms"] = [];
  const formIdsByFrame = new Map<number, Array<string | undefined>>();
  const sectionIdsByFrameAndForm = new Map<string, Array<string | undefined>>();

  const buildQuestion = (
    rawQuestion: RawApplicationQuestion,
    frameId: string,
    order: number,
    rawMessages: RawApplicationQuestion["validationMessages"] = [],
  ): ApplicationQuestionV1 => {
    const questionId = nextId();
    register(questionId, "question", frameId, { questionId });
    const availableControls = Math.max(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.controls - controlCount,
    );
    const eligibleRawControls = answerControls(rawQuestion);
    const includedRawControls = eligibleRawControls.slice(0, availableControls);
    const excludedRawControls = eligibleRawControls.slice(
      includedRawControls.length,
    );
    omitted.controls += excludedRawControls.length;
    omitted.options += excludedRawControls.reduce(
      (total, control) => total + control.options.length,
      0,
    );
    controlCount += includedRawControls.length;

    const controls = includedRawControls.map((rawControl, controlOrder) => {
      const controlId = nextId();
      register(controlId, "control", frameId, { questionId, controlId });
      const supportsOptions = OPTION_CONTROL_TYPES.includes(
        rawControl.controlType,
      );
      const rawOptions = supportsOptions ? rawControl.options : [];
      const availableOptions = Math.max(
        0,
        APPLICATION_PAGE_MODEL_LIMITS.options - optionCount,
      );
      const includedOptions = rawOptions.slice(
        0,
        Math.min(
          APPLICATION_PAGE_MODEL_LIMITS.optionsPerGroup,
          availableOptions,
        ),
      );
      const optionsOmitted = rawOptions.length - includedOptions.length;
      omitted.options += optionsOmitted;
      optionCount += includedOptions.length;
      const options = includedOptions.map((rawOption, optionOrder) => {
        const optionId = nextId();
        register(optionId, "option", frameId, { questionId, controlId });
        return {
          id: optionId,
          label: boundedText(
            rawOption.label,
            APPLICATION_PAGE_MODEL_LIMITS.textLength,
          ),
          disabled: rawOption.disabled,
          order: optionOrder,
        };
      });
      const nativeType =
        rawControl.nativeType === undefined
          ? null
          : rawControl.nativeType === null
            ? null
            : boundedText(
                rawControl.nativeType,
                APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength,
              ) || null;
      return {
        controlId,
        controlType: rawControl.controlType,
        nativeType,
        accessibleName: boundedText(
          rawControl.accessibleName,
          APPLICATION_PAGE_MODEL_LIMITS.textLength,
        ),
        order: controlOrder,
        required: rawControl.required,
        disabled: rawControl.disabled,
        readOnly: rawControl.readOnly,
        multiple: rawControl.multiple === true,
        hasExistingAnswer: "unknown" as const,
        autocomplete:
          rawControl.autocomplete === null
            ? null
            : boundedText(
                rawControl.autocomplete,
                APPLICATION_PAGE_MODEL_LIMITS.textLength,
              ),
        constraints: normalizeConstraints(rawControl.constraints),
        options,
        truncated: optionsOmitted > 0,
      };
    });

    const combinedMessages = [
      ...(rawQuestion.validationMessages ?? []),
      ...rawMessages,
    ];
    const includedMessages = combinedMessages.slice(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.validationMessagesPerQuestion,
    );
    const messagesOmitted = combinedMessages.length - includedMessages.length;
    omitted.messages += messagesOmitted;
    const validationMessages = includedMessages.map((rawMessage) => {
      const messageId = nextId();
      register(messageId, "message", frameId);
      return {
        messageId,
        severity: rawMessage.severity,
        text: rawMessage.text ? "Validation message available." : "",
      };
    });
    const controlsOmitted = excludedRawControls.length > 0;
    const truncated =
      controlsOmitted ||
      messagesOmitted > 0 ||
      controls.some((control) => control.truncated);
    const validationState =
      rawQuestion.validationState ??
      (validationMessages.some((message) => message.severity === "error")
        ? "invalid"
        : "unknown");
    return {
      questionId,
      label: boundedText(
        rawQuestion.label,
        APPLICATION_PAGE_MODEL_LIMITS.textLength,
      ),
      description: presenceText(
        rawQuestion.description,
        "Help text available.",
      ),
      order,
      required:
        rawQuestion.required || controls.some((control) => control.required),
      disabled:
        rawQuestion.disabled ??
        (controls.length > 0 && controls.every((control) => control.disabled)),
      readOnly:
        rawQuestion.readOnly ??
        (controls.length > 0 && controls.every((control) => control.readOnly)),
      hasExistingAnswer: "unknown",
      validationState,
      constraints: combineConstraints(rawQuestion.constraints, controls),
      controls,
      validationMessages,
      truncated,
    };
  };

  for (
    let frameIndex = 0;
    frameIndex < includedRawFrames.length;
    frameIndex += 1
  ) {
    const rawFrame = includedRawFrames[frameIndex]!;
    const frameId = frameIds[frameIndex]!;
    const rawForms = rawFrame.content?.forms ?? [];
    const indexedGroupedForms = rawForms
      .map((form, rawIndex) => ({ form, rawIndex }))
      .filter(({ form }) => form.ungrouped !== true);
    const rawUngroupedQuestions = [
      ...(rawFrame.content?.ungroupedQuestions ?? []).filter(hasAnswerControls),
      ...rawForms
        .filter((form) => form.ungrouped === true)
        .flatMap((form) => form.sections.flatMap(answerQuestions)),
    ];
    const availableForms = Math.max(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.forms - forms.length,
    );
    const includedIndexedForms = indexedGroupedForms.slice(0, availableForms);
    const excludedForms = indexedGroupedForms
      .slice(includedIndexedForms.length)
      .map(({ form }) => form);
    omitted.forms += excludedForms.length;
    for (const excludedForm of excludedForms) {
      const counts = countFormContent(excludedForm);
      omitted.sections += counts.sections;
      omitted.questions += counts.questions;
      omitted.controls += counts.controls;
      omitted.options += counts.options;
    }

    const frameFormIds: Array<string | undefined> = [];
    formIdsByFrame.set(frameIndex, frameFormIds);
    for (
      let formIndex = 0;
      formIndex < includedIndexedForms.length;
      formIndex += 1
    ) {
      const { form: rawForm, rawIndex } = includedIndexedForms[formIndex]!;
      const formId = nextId();
      frameFormIds[rawIndex] = formId;
      register(formId, "form", frameId);
      const rawFormCounts = countFormContent(rawForm);
      const availableSections = Math.max(
        0,
        APPLICATION_PAGE_MODEL_LIMITS.sections - sectionCount,
      );
      const includedSections = rawForm.sections.slice(0, availableSections);
      const excludedSections = rawForm.sections.slice(includedSections.length);
      omitted.sections += excludedSections.length;
      for (const excludedSection of excludedSections) {
        const counts = countSectionContent(excludedSection);
        omitted.questions += counts.questions;
        omitted.controls += counts.controls;
        omitted.options += counts.options;
      }
      sectionCount += includedSections.length;
      const sectionIds: Array<string | undefined> = [];
      sectionIdsByFrameAndForm.set(`${frameIndex}:${rawIndex}`, sectionIds);

      const sections = includedSections.map((rawSection, sectionOrder) => {
        const sectionId = nextId();
        sectionIds[sectionOrder] = sectionId;
        register(sectionId, "section", frameId);
        const availableQuestions = Math.max(
          0,
          APPLICATION_PAGE_MODEL_LIMITS.questions - questionCount,
        );
        const eligibleQuestions = answerQuestions(rawSection);
        const includedQuestions = eligibleQuestions.slice(
          0,
          availableQuestions,
        );
        const excludedQuestions = eligibleQuestions.slice(
          includedQuestions.length,
        );
        omitted.questions += excludedQuestions.length;
        for (const excludedQuestion of excludedQuestions) {
          const counts = countQuestionContent(excludedQuestion);
          omitted.controls += counts.controls;
          omitted.options += counts.options;
        }
        questionCount += includedQuestions.length;
        const questions = includedQuestions.map(
          (rawQuestion, questionOrder) => {
            const associatedMessages =
              rawFrame.content?.messages.filter(
                (message) =>
                  message.formIndex === rawIndex &&
                  message.sectionIndex === sectionOrder &&
                  message.questionIndex === questionOrder,
              ) ?? [];
            return buildQuestion(
              rawQuestion,
              frameId,
              questionOrder,
              associatedMessages,
            );
          },
        );
        return {
          sectionId,
          title: boundedText(
            rawSection.title,
            APPLICATION_PAGE_MODEL_LIMITS.textLength,
          ),
          description: presenceText(
            rawSection.description,
            "Help text available.",
          ),
          order: sectionOrder,
          questions,
          truncated:
            excludedQuestions.length > 0 ||
            questions.some((question) => question.truncated),
        };
      });
      const includedQuestionCount = sections.reduce(
        (total, section) => total + section.questions.length,
        0,
      );
      const includedControlCount = sections.reduce(
        (total, section) =>
          total +
          section.questions.reduce(
            (questionTotal, question) =>
              questionTotal + question.controls.length,
            0,
          ),
        0,
      );
      forms.push({
        formId,
        frameId,
        accessibleName: boundedText(
          rawForm.accessibleName,
          APPLICATION_PAGE_MODEL_LIMITS.textLength,
        ),
        order: forms.length,
        visibleQuestionCount: rawFormCounts.questions,
        visibleControlCount: rawFormCounts.controls,
        sections,
        truncated:
          includedQuestionCount < rawFormCounts.questions ||
          includedControlCount < rawFormCounts.controls ||
          sections.some((section) => section.truncated),
      });
    }

    const availableQuestions = Math.max(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.questions - questionCount,
    );
    const includedUngroupedQuestions = rawUngroupedQuestions.slice(
      0,
      availableQuestions,
    );
    const excludedUngroupedQuestions = rawUngroupedQuestions.slice(
      includedUngroupedQuestions.length,
    );
    omitted.questions += excludedUngroupedQuestions.length;
    for (const excludedQuestion of excludedUngroupedQuestions) {
      const counts = countQuestionContent(excludedQuestion);
      omitted.controls += counts.controls;
      omitted.options += counts.options;
    }
    questionCount += includedUngroupedQuestions.length;
    frames[frameIndex]!.ungroupedQuestions = includedUngroupedQuestions.map(
      (rawQuestion, order) => buildQuestion(rawQuestion, frameId, order),
    );
    const rawFrameOmitted = rawFrame.content?.omitted;
    frames[frameIndex]!.truncated =
      excludedUngroupedQuestions.length > 0 ||
      frames[frameIndex]!.ungroupedQuestions.some(
        (question) => question.truncated,
      ) ||
      (rawFrameOmitted !== undefined &&
        COLLECTION_ORDER.some(
          (collection) =>
            collection !== "frames" && rawFrameOmitted[collection] > 0,
        ));
  }

  const actions: ApplicationPageModelV1["actions"] = [];
  const messages: ApplicationPageModelV1["messages"] = [];
  for (
    let frameIndex = 0;
    frameIndex < includedRawFrames.length;
    frameIndex += 1
  ) {
    const rawFrame = includedRawFrames[frameIndex]!;
    const frameId = frameIds[frameIndex]!;
    const frameFormIds = formIdsByFrame.get(frameIndex) ?? [];
    const rawActions = rawFrame.content?.actions ?? [];
    const includedActions = rawActions.slice(
      0,
      Math.max(0, APPLICATION_PAGE_MODEL_LIMITS.actions - actions.length),
    );
    omitted.actions += rawActions.length - includedActions.length;
    for (const rawAction of includedActions) {
      const actionId = nextId();
      register(actionId, "action", frameId);
      const formId =
        rawAction.formIndex === null
          ? null
          : (frameFormIds[rawAction.formIndex] ?? null);
      const sectionIds =
        rawAction.formIndex === null
          ? undefined
          : sectionIdsByFrameAndForm.get(
              `${frameIndex}:${rawAction.formIndex}`,
            );
      const sectionId =
        formId === null || rawAction.sectionIndex == null
          ? null
          : (sectionIds?.[rawAction.sectionIndex] ?? null);
      const actionType = classifyApplicationAction(rawAction.label);
      actions.push({
        actionId,
        frameId,
        formId,
        sectionId,
        label: boundedText(
          rawAction.label,
          APPLICATION_PAGE_MODEL_LIMITS.textLength,
        ),
        actionType,
        order: actions.length,
        disabled: rawAction.disabled,
        dangerous: actionType === "submit",
      });
    }

    const rawMessages =
      rawFrame.content?.messages.filter(
        (message) =>
          message.formIndex === null ||
          message.sectionIndex === null ||
          message.questionIndex === null,
      ) ?? [];
    const includedMessages = rawMessages.slice(
      0,
      Math.max(0, APPLICATION_PAGE_MODEL_LIMITS.pageMessages - messages.length),
    );
    omitted.messages += rawMessages.length - includedMessages.length;
    for (const rawMessage of includedMessages) {
      const messageId = nextId();
      register(messageId, "message", frameId);
      messages.push({
        messageId,
        frameId,
        severity: rawMessage.severity,
        text: rawMessage.text ? "Page message available." : "",
      });
    }
  }

  const requestedUrl = sanitizeInspectionUrl(input.requestedUrl ?? input.url);
  const finalUrl = sanitizeInspectionUrl(input.url);
  const classification =
    input.probableAts === undefined
      ? classifyAts(requestedUrl, finalUrl, input.atsEvidence ?? [])
      : {
          probableAts: input.probableAts,
          atsEvidence: [
            ...new Set(
              (input.atsEvidence ?? []).map((evidence) =>
                boundedText(
                  evidence,
                  APPLICATION_PAGE_MODEL_LIMITS.atsEvidenceLength,
                ),
              ),
            ),
          ]
            .filter(Boolean)
            .slice(0, APPLICATION_PAGE_MODEL_LIMITS.atsEvidence),
        };
  const mainFrameIndex = frames.findIndex((frame) => frame.mainFrame);
  const mainRawContent = includedRawFrames[mainFrameIndex]?.content;
  const mainGroupedForms =
    mainRawContent?.forms.filter((form) => form.ungrouped !== true) ?? [];
  const mainUngroupedQuestions = [
    ...(mainRawContent?.ungroupedQuestions ?? []).filter(hasAnswerControls),
    ...(mainRawContent?.forms
      .filter((form) => form.ungrouped === true)
      .flatMap((form) => form.sections.flatMap(answerQuestions)) ?? []),
  ];
  const mainVisibleFormCount = mainGroupedForms.length;
  const mainVisibleQuestionCount =
    mainGroupedForms.reduce(
      (total, form) => total + countFormContent(form).questions,
      0,
    ) + mainUngroupedQuestions.length;
  const mainVisibleControlCount =
    mainGroupedForms.reduce(
      (total, form) => total + countFormContent(form).controls,
      0,
    ) +
    mainUngroupedQuestions.reduce(
      (total, question) => total + answerControls(question).length,
      0,
    );
  const mainVisibleActionCount = mainRawContent?.actions.length ?? 0;
  const reasons = COLLECTION_ORDER.filter(
    (collection) => omitted[collection] > 0,
  );
  const model: ApplicationPageModelV1 = {
    applicationPageModelVersion: APPLICATION_PAGE_MODEL_VERSION,
    snapshotId: input.snapshotId,
    pageInstanceId: input.pageInstanceId,
    requestedUrl,
    finalUrl,
    url: finalUrl,
    title: boundedText(input.title, APPLICATION_PAGE_MODEL_LIMITS.textLength),
    capturedAt: input.capturedAt,
    revision: input.revision,
    stabilizationStatus: input.stabilizationStatus,
    probableAts: classification.probableAts,
    atsEvidence: classification.atsEvidence,
    mainPageSummary: {
      visibleFormCount: mainVisibleFormCount,
      visibleQuestionCount: mainVisibleQuestionCount,
      visibleControlCount: mainVisibleControlCount,
      visibleActionCount: mainVisibleActionCount,
    },
    frames,
    forms,
    messages,
    actions,
    truncation: {
      truncated: reasons.length > 0,
      reasons,
      omitted,
    },
  };
  return { model, targets };
}
