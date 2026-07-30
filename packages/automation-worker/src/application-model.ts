import { randomUUID } from "node:crypto";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  APPLICATION_PAGE_MODEL_VERSION,
  type ApplicationActionKind,
  type ApplicationAnswerPolicy,
  type ApplicationChoiceCardinality,
  type ApplicationControlInteractionMode,
  type ApplicationControlSemanticPart,
  type ApplicationControlType,
  type ApplicationEvidenceSource,
  type ApplicationMessageSeverity,
  type ApplicationPageModelCollection,
  type ApplicationPageModelCollectionCounts,
  type ApplicationPageModelV2,
  type ApplicationPagePurpose,
  type ApplicationSelectionState,
  type ApplicationStructuralConstraintsV2,
  type ApplicationStructureEvidenceV2,
  type ApplicationValidationState,
  type AtsClassification,
  type ProposedAnswerValueV2,
} from "@ascent/shared";
import { classifyAnswerPolicy } from "./answer-policy";
import {
  classifyRequirement,
  deriveQuestionCardinality,
  inferSemanticPart,
  normalizeQuestionComposition,
  type RequirementFacts,
} from "./application-page-extraction";
import { sanitizeIdentityStaticText } from "./application-view-identity";
import { sanitizeInspectionUrl } from "./inspection";
import {
  enhanceWorkdayAction,
  enhanceWorkdayCollection,
  enhanceWorkdayQuestion,
  enhanceWorkdaySection,
} from "./workday-application-enhancements";

export type ApplicationTargetType =
  | "frame"
  | "form"
  | "section"
  | "repeatable-collection"
  | "repeatable-record"
  | "question"
  | "control"
  | "option"
  | "action"
  | "message";
export type ApplicationDraftPolicy = "draftable" | "manual-only" | "prohibited";
export interface ApplicationTargetMetadata {
  targetId: string;
  targetType: ApplicationTargetType;
  snapshotId: string;
  pageInstanceId: string;
  applicationViewId: string;
  frameId: string;
  sessionId: string;
  navigationGeneration: number;
  formId?: string;
  sectionId?: string;
  collectionId?: string;
  recordId?: string;
  questionId?: string;
  controlId?: string;
  draftPolicy?: ApplicationDraftPolicy;
  allowedAnswerTypes?: ProposedAnswerValueV2["type"][];
  allowedOptionIds?: string[];
}
export class ApplicationTargetRegistry {
  private readonly targets = new Map<string, ApplicationTargetMetadata>();
  replace(entries: readonly ApplicationTargetMetadata[]) {
    this.targets.clear();
    for (const entry of entries)
      this.targets.set(entry.targetId, structuredClone(entry));
  }
  clear() {
    this.targets.clear();
  }
  list() {
    return [...this.targets.values()].map((entry) => structuredClone(entry));
  }
  get(targetId: string) {
    const entry = this.targets.get(targetId);
    return entry ? structuredClone(entry) : undefined;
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
  selectionState?: ApplicationSelectionState;
}
export interface RawApplicationFileUpload {
  acceptedTypes: string[];
  multiple: boolean;
  existingFileState: "present" | "absent" | "unknown";
  instructionSummaries: string[];
}
export interface RawApplicationControl {
  controlType: ApplicationControlType;
  nativeType?: string | null;
  accessibleName: string;
  required?: boolean;
  requirementFacts?: RequirementFacts;
  disabled: boolean;
  readOnly: boolean;
  multiple?: boolean;
  autocomplete: string | null;
  constraints?: RawApplicationStructuralConstraints;
  options: RawApplicationOption[];
  semanticPart?: ApplicationControlSemanticPart | null;
  interactionMode?: ApplicationControlInteractionMode;
  choiceCardinality?: ApplicationChoiceCardinality | null;
  fileUpload?: RawApplicationFileUpload | null;
  structureEvidence?: ApplicationStructureEvidenceV2[];
  atsMarker?: string | null;
  hasExistingAnswer?: true | false | "unknown";
}
export interface RawApplicationQuestion {
  label: string;
  description: string | null;
  required?: boolean;
  requirementFacts?: RequirementFacts;
  disabled?: boolean;
  readOnly?: boolean;
  hasExistingAnswer?: true | false | "unknown";
  validationState?: ApplicationValidationState;
  constraints?: RawApplicationStructuralConstraints;
  controls: RawApplicationControl[];
  validationMessages?: Array<{
    severity: ApplicationMessageSeverity;
    text: string;
  }>;
  structureEvidence?: ApplicationStructureEvidenceV2[];
}
export interface RawApplicationRepeatableRecord {
  label: string;
  questions: RawApplicationQuestion[];
  actions?: RawApplicationAction[];
}
export interface RawApplicationRepeatableCollection {
  label: string;
  records: RawApplicationRepeatableRecord[];
  hasAddAction: boolean;
  structureEvidence: ApplicationStructureEvidenceV2[];
  atsMarker?: string | null;
}
export interface RawApplicationSection {
  title: string;
  description: string | null;
  questions: RawApplicationQuestion[];
  parentSectionIndex?: number | null;
  repeatableCollections?: RawApplicationRepeatableCollection[];
  structureEvidence?: ApplicationStructureEvidenceV2[];
  atsMarker?: string | null;
}
export interface RawApplicationForm {
  accessibleName: string;
  sections: RawApplicationSection[];
  ungrouped?: boolean;
  structureEvidence?: ApplicationStructureEvidenceV2[];
}
export interface RawApplicationAction {
  formIndex: number | null;
  sectionIndex?: number | null;
  collectionIndex?: number | null;
  recordIndex?: number | null;
  questionIndex?: number | null;
  controlIndex?: number | null;
  label: string;
  disabled: boolean;
  actionKind?: ApplicationActionKind;
  atsMarker?: string | null;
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
  omitted?: Partial<ApplicationPageModelCollectionCounts>;
  pagePurpose?: ApplicationPagePurpose;
  pagePurposeSource?: ApplicationEvidenceSource;
  activeStepRuleId?: string | null;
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
  applicationViewId: string;
  identityReliability: ApplicationPageModelV2["identityReliability"];
  requestedUrl?: string;
  url: string;
  probableAts?: AtsClassification;
  atsEvidence?: string[];
  title: string;
  capturedAt: string;
  revision: number;
  stabilizationStatus: ApplicationPageModelV2["stabilizationStatus"];
  frames: RawApplicationFrame[];
  omittedFrames?: number;
  sessionId: string;
  navigationGeneration: number;
  createTargetId?: (semanticKey: string) => string;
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
const IDENTITY_COLLECTIONS = new Set<ApplicationPageModelCollection>([
  "frames",
  "sections",
  "repeatableCollections",
  "repeatableRecords",
  "questions",
  "controls",
  "options",
  "actions",
]);
const TEXT_CONTROLS = new Set<ApplicationControlType>([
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

export function boundedApplicationText(value: string, maximum: number) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return {
    text: normalized.slice(0, maximum),
    truncated: normalized.length > maximum,
    originalLength: normalized.length,
  };
}
function constraints(
  raw?: RawApplicationStructuralConstraints,
): ApplicationStructuralConstraintsV2 {
  return {
    minLength:
      Number.isSafeInteger(raw?.minLength) && Number(raw?.minLength) >= 0
        ? Number(raw!.minLength)
        : null,
    maxLength:
      Number.isSafeInteger(raw?.maxLength) && Number(raw?.maxLength) >= 0
        ? Number(raw!.maxLength)
        : null,
    minValue:
      typeof raw?.minValue === "number" && Number.isFinite(raw.minValue)
        ? raw.minValue
        : null,
    maxValue:
      typeof raw?.maxValue === "number" && Number.isFinite(raw.maxValue)
        ? raw.maxValue
        : null,
    step:
      typeof raw?.step === "number" && Number.isFinite(raw.step) && raw.step > 0
        ? raw.step
        : null,
    patternPresent: raw?.patternPresent === true,
  };
}
function emptyCounts(): ApplicationPageModelCollectionCounts {
  return {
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
  };
}
export function classifyApplicationAction(
  label: string,
): ApplicationActionKind {
  const value = label.toLowerCase();
  if (/\bsubmit\b|\bsend application\b/.test(value)) return "submit";
  if (/\bremove\b.*\b(file|attachment|resume|cv)\b/.test(value))
    return "remove-file";
  if (/\breplace\b.*\b(file|attachment|resume|cv)\b/.test(value))
    return "replace-file";
  if (/\badd\b.*\b(another|more)\b/.test(value)) return "add-record";
  if (/\bremove\b|\bdelete\b/.test(value)) return "remove-record";
  if (/\bedit\b/.test(value)) return "edit-record";
  if (/\bsave\b.*\b(continue|next)\b/.test(value)) return "save-and-continue";
  if (/\bback\b|\bprevious\b/.test(value)) return "back";
  if (/\breview\b/.test(value)) return "review";
  return "other";
}
function requirement(raw: {
  required?: boolean;
  requirementFacts?: RequirementFacts;
}) {
  return classifyRequirement({
    nativeRequired: raw.required,
    ...raw.requirementFacts,
  });
}
function deriveExistingAnswer(
  raw: RawApplicationQuestion,
  controls: RawApplicationControl[],
) {
  if (raw.hasExistingAnswer !== undefined) return raw.hasExistingAnswer;
  const states = controls.map(
    (control) =>
      control.hasExistingAnswer ??
      (control.options.some((option) => option.selectionState === "selected")
        ? true
        : "unknown"),
  );
  return states.some((state) => state === true)
    ? true
    : states.length > 0 && states.every((state) => state === false)
      ? false
      : "unknown";
}
function draftPolicy(
  policy: ApplicationAnswerPolicy,
  control: RawApplicationControl,
): ApplicationDraftPolicy {
  if (policy === "prohibited" || control.controlType === "password")
    return "prohibited";
  if (
    policy === "manual-only" ||
    ["file", "rich-text", "unknown", "radio"].includes(control.controlType) ||
    control.disabled ||
    control.readOnly ||
    control.choiceCardinality === "unknown" ||
    ([
      "select",
      "radio-group",
      "checkbox-group",
      "combobox",
      "listbox",
    ].includes(control.controlType) &&
      control.options.length === 0)
  )
    return "manual-only";
  return "draftable";
}
function answerTypes(
  control: RawApplicationControl,
): ProposedAnswerValueV2["type"][] {
  if (TEXT_CONTROLS.has(control.controlType)) return ["text"];
  if (control.controlType === "checkbox" && control.options.length === 0)
    return ["boolean"];
  if (control.choiceCardinality === "single") return ["single-option"];
  if (control.choiceCardinality === "multiple") return ["multi-option"];
  return [];
}
export function enhanceApplicationFrames(
  frames: RawApplicationFrame[],
  probableAts: AtsClassification,
) {
  if (probableAts !== "workday") return frames;
  return frames.map((frame) =>
    frame.content
      ? {
          ...frame,
          content: {
            ...frame.content,
            forms: frame.content.forms.map((form) => ({
              ...form,
              sections: form.sections.map((section) => {
                const enhanced = enhanceWorkdaySection(section);
                return {
                  ...enhanced,
                  questions: enhanced.questions.map(enhanceWorkdayQuestion),
                  repeatableCollections: (
                    enhanced.repeatableCollections ?? []
                  ).map(enhanceWorkdayCollection),
                };
              }),
            })),
            ungroupedQuestions: frame.content.ungroupedQuestions?.map(
              enhanceWorkdayQuestion,
            ),
            actions: frame.content.actions.map(enhanceWorkdayAction),
          },
        }
      : frame,
  );
}

export function rawViewProjection(
  frames: RawApplicationFrame[],
  probableAts: AtsClassification,
) {
  const contents = frames.flatMap((frame) =>
    frame.content ? [frame.content] : [],
  );
  const identityCollections = [
    "frames",
    "sections",
    "repeatableCollections",
    "repeatableRecords",
    "questions",
    "controls",
    "options",
    "actions",
  ] as const;
  if (
    contents.some((content) =>
      identityCollections.some(
        (collection) => (content.omitted?.[collection] ?? 0) > 0,
      ),
    )
  ) {
    return null;
  }
  const questions = contents.flatMap((content) => [
    ...content.forms.flatMap((form) =>
      form.sections.flatMap((section) => [
        ...section.questions,
        ...(section.repeatableCollections ?? []).flatMap((collection) =>
          collection.records.flatMap((record) => record.questions),
        ),
      ]),
    ),
    ...(content.ungroupedQuestions ?? []),
  ]);
  return JSON.stringify({
    probableAts,
    purpose: contents[0]?.pagePurpose ?? "unknown",
    activeStep: contents[0]?.activeStepRuleId ?? null,
    frames: frames.map((frame) => ({
      sameOrigin: frame.sameOrigin,
      accessible: frame.accessible,
    })),
    forms: contents.flatMap((content) =>
      content.forms.map((form) => ({
        diagnostic: !form.ungrouped,
        sections: form.sections.length,
      })),
    ),
    sections: contents.flatMap((content) =>
      content.forms.flatMap((form) =>
        form.sections.map((section) => ({
          parent: section.parentSectionIndex ?? null,
          promptToken: sanitizeIdentityStaticText({
            text: section.title,
            staticPrompt: true,
          }),
          questions: section.questions.length,
          collections: (section.repeatableCollections ?? []).map(
            (collection) => collection.records.length,
          ),
          rules: (section.structureEvidence ?? []).map((item) => item.ruleId),
        })),
      ),
    ),
    questions: questions.map((question) => ({
      promptToken: sanitizeIdentityStaticText({
        text: question.label,
        staticPrompt: true,
      }),
      requirement: requirement(question).state,
      policyRules: classifyAnswerPolicy({
        label: question.label,
        accessibleNames: question.controls.map((item) => item.accessibleName),
        autocompletes: question.controls.map((item) => item.autocomplete),
        controlTypes: question.controls.map((item) => item.controlType),
      }).evidence.map((item) => item.ruleId),
      composition: normalizeQuestionComposition(question),
      controls: question.controls.map((control) => ({
        type: control.controlType,
        part:
          control.semanticPart ??
          inferSemanticPart(
            control.accessibleName,
            control.autocomplete,
            control.atsMarker ?? null,
          ),
        mode: control.interactionMode ?? "native",
        cardinality: control.choiceCardinality ?? null,
        optionCount: control.options.length,
        disabledPattern: control.options.map((option) => option.disabled),
      })),
    })),
    actions: contents.flatMap((content) =>
      content.actions
        .map((item) => item.actionKind ?? classifyApplicationAction(item.label))
        .filter((kind) => kind !== "other"),
    ),
  });
}

interface OwnerIds {
  frameId: string;
  formId: string | null;
  sectionId: string | null;
  collectionId: string | null;
  recordId: string | null;
  questionId: string | null;
  controlId: string | null;
}

export function buildApplicationPageModel(
  input: BuildApplicationPageModelInput,
): { model: ApplicationPageModelV2; targets: ApplicationTargetMetadata[] } {
  const probableAts = input.probableAts ?? "unknown";
  const sourceFrames = enhanceApplicationFrames(input.frames, probableAts);
  const omitted = emptyCounts();
  omitted.frames = Math.max(
    input.omittedFrames ?? 0,
    sourceFrames.length - APPLICATION_PAGE_MODEL_LIMITS.frames,
  );
  const framesRaw = sourceFrames.slice(0, APPLICATION_PAGE_MODEL_LIMITS.frames);
  for (const frame of framesRaw)
    for (const collection of COLLECTIONS)
      omitted[collection] += frame.content?.omitted?.[collection] ?? 0;

  const generatedIds = new Map<string, string>();
  const nextId = (key: string) => {
    const existing = generatedIds.get(key);
    if (existing) return existing;
    const value = input.createTargetId?.(key) ?? randomUUID();
    generatedIds.set(key, value);
    return value;
  };
  const targets: ApplicationTargetMetadata[] = [];
  const register = (
    metadata: Omit<
      ApplicationTargetMetadata,
      | "snapshotId"
      | "pageInstanceId"
      | "applicationViewId"
      | "sessionId"
      | "navigationGeneration"
    >,
  ) =>
    targets.push({
      ...metadata,
      snapshotId: input.snapshotId,
      pageInstanceId: input.pageInstanceId,
      applicationViewId: input.applicationViewId,
      sessionId: input.sessionId,
      navigationGeneration: input.navigationGeneration,
    });
  const evidence = <T>(items: readonly T[] | undefined) => {
    const source = items ?? [];
    const result = source.slice(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.evidencePerObject,
    );
    omitted.evidence += source.length - result.length;
    return result;
  };

  const frameIds = framesRaw.map((_, index) => nextId(`frame:${index}`));
  const frames: ApplicationPageModelV2["frames"] = framesRaw.map(
    (raw, index) => {
      const frameId = frameIds[index]!;
      register({ targetId: frameId, targetType: "frame", frameId });
      const inspected =
        raw.sameOrigin && raw.accessible && raw.content !== null;
      return {
        frameId,
        parentFrameId:
          raw.parentIndex === null ? null : (frameIds[raw.parentIndex] ?? null),
        title: boundedApplicationText(
          raw.title,
          APPLICATION_PAGE_MODEL_LIMITS.frameTitleLength,
        ),
        url: raw.url
          ? (() => {
              try {
                return sanitizeInspectionUrl(raw.url);
              } catch {
                return null;
              }
            })()
          : null,
        mainFrame: index === 0,
        sameOrigin: raw.sameOrigin,
        accessible: raw.accessible,
        inspected,
        warning: inspected
          ? null
          : boundedApplicationText(
              raw.sameOrigin
                ? "Frame content was not inspected."
                : "Cross-origin frame was not inspected.",
              APPLICATION_PAGE_MODEL_LIMITS.diagnosticTextLength,
            ),
        truncated: false,
      };
    },
  );
  const forms: ApplicationPageModelV2["forms"] = [];
  const sections: ApplicationPageModelV2["sections"] = [];
  const collections: ApplicationPageModelV2["repeatableCollections"] = [];
  const records: ApplicationPageModelV2["repeatableRecords"] = [];
  const questions: ApplicationPageModelV2["questions"] = [];
  const actions: ApplicationPageModelV2["actions"] = [];
  const messages: ApplicationPageModelV2["messages"] = [];
  const formIds = new Map<string, string | null>();
  const sectionIds = new Map<string, string>();
  const collectionIds = new Map<string, string>();
  const recordIds = new Map<string, string>();
  const questionIds = new Map<string, string>();
  const controlIds = new Map<string, string>();
  const pendingRecordActions: Array<{
    key: string;
    raw: RawApplicationAction;
    owners: OwnerIds;
  }> = [];
  let documentOrder = 0;
  let controlCount = 0;
  let optionCount = 0;

  const addQuestion = (
    raw: RawApplicationQuestion,
    owners: Omit<OwnerIds, "questionId" | "controlId">,
    order: number,
    key: string,
  ) => {
    if (questions.length >= APPLICATION_PAGE_MODEL_LIMITS.questions) {
      omitted.questions += 1;
      return null;
    }
    const questionId = nextId(`${key}:question`);
    questionIds.set(key, questionId);
    const normalizedControls = raw.controls.map((control) => ({
      ...control,
      semanticPart:
        control.semanticPart ??
        inferSemanticPart(
          control.accessibleName,
          control.autocomplete,
          control.atsMarker ?? null,
        ),
    }));
    const req = classifyRequirement({
      ...raw.requirementFacts,
      nativeRequired:
        raw.required || normalizedControls.some((control) => control.required),
    });
    const policy = classifyAnswerPolicy({
      label: raw.label,
      accessibleNames: normalizedControls.map((item) => item.accessibleName),
      autocompletes: normalizedControls.map((item) => item.autocomplete),
      controlTypes: normalizedControls.map((item) => item.controlType),
      source: probableAts === "workday" ? "workday" : "generic",
    });
    const availableControls = Math.min(
      APPLICATION_PAGE_MODEL_LIMITS.controlsPerQuestion,
      Math.max(0, APPLICATION_PAGE_MODEL_LIMITS.controls - controlCount),
    );
    const includedControls = normalizedControls.slice(0, availableControls);
    omitted.controls += normalizedControls.length - includedControls.length;
    controlCount += includedControls.length;
    const controls = includedControls.map((control, controlOrder) => {
      const controlId = nextId(`${key}:control:${controlOrder}`);
      controlIds.set(`${key}:${controlOrder}`, controlId);
      const req = requirement(control);
      const availableOptions = Math.min(
        APPLICATION_PAGE_MODEL_LIMITS.optionsPerControl,
        Math.max(0, APPLICATION_PAGE_MODEL_LIMITS.options - optionCount),
      );
      const includedOptions = control.options.slice(0, availableOptions);
      omitted.options += control.options.length - includedOptions.length;
      optionCount += includedOptions.length;
      const suppressSelection =
        policy.policy === "prohibited" ||
        control.controlType === "password" ||
        policy.evidence.some(
          (item) => item.ruleId === "manual-authentication-challenge",
        );
      const options = includedOptions.map((option, optionOrder) => {
        const optionId = nextId(
          `${key}:control:${controlOrder}:option:${optionOrder}`,
        );
        register({
          targetId: optionId,
          targetType: "option",
          frameId: owners.frameId,
          formId: owners.formId ?? undefined,
          sectionId: owners.sectionId ?? undefined,
          collectionId: owners.collectionId ?? undefined,
          recordId: owners.recordId ?? undefined,
          questionId,
          controlId,
        });
        return {
          optionId,
          label: boundedApplicationText(
            option.label,
            APPLICATION_PAGE_MODEL_LIMITS.optionLabelLength,
          ),
          disabled: option.disabled,
          selectionState: suppressSelection
            ? ("unknown" as const)
            : (option.selectionState ?? "unknown"),
          order: optionOrder,
        };
      });
      const choiceCardinality =
        control.choiceCardinality ??
        (control.controlType === "radio" ||
        control.controlType === "radio-group"
          ? "single"
          : control.controlType === "checkbox-group"
            ? "multiple"
            : control.controlType === "select" ||
                control.controlType === "listbox" ||
                control.controlType === "combobox"
              ? control.multiple
                ? "multiple"
                : "single"
              : null);
      const normalized = { ...control, choiceCardinality };
      const policyForDraft = draftPolicy(policy.policy, normalized);
      const allowedAnswerTypes =
        policyForDraft === "draftable" ? answerTypes(normalized) : [];
      const actualDraftPolicy =
        allowedAnswerTypes.length === 0 && policyForDraft === "draftable"
          ? "manual-only"
          : policyForDraft;
      register({
        targetId: controlId,
        targetType: "control",
        frameId: owners.frameId,
        formId: owners.formId ?? undefined,
        sectionId: owners.sectionId ?? undefined,
        collectionId: owners.collectionId ?? undefined,
        recordId: owners.recordId ?? undefined,
        questionId,
        controlId,
        draftPolicy: actualDraftPolicy,
        allowedAnswerTypes:
          actualDraftPolicy === "draftable" ? allowedAnswerTypes : [],
        allowedOptionIds: options.map((item) => item.optionId),
      });
      const fileAccepted = [
        ...new Set(control.fileUpload?.acceptedTypes ?? []),
      ];
      const fileInstructions = control.fileUpload?.instructionSummaries ?? [];
      return {
        controlId,
        controlType: control.controlType,
        nativeType:
          control.nativeType?.slice(
            0,
            APPLICATION_PAGE_MODEL_LIMITS.nativeTypeLength,
          ) ?? null,
        accessibleName: boundedApplicationText(
          control.accessibleName,
          APPLICATION_PAGE_MODEL_LIMITS.controlNameLength,
        ),
        order: controlOrder,
        semanticPart: control.semanticPart ?? null,
        interactionMode: control.interactionMode ?? "native",
        requirementState: req.state,
        requirementEvidence: evidence(req.evidence),
        disabled: control.disabled,
        readOnly: control.readOnly,
        hasExistingAnswer:
          control.hasExistingAnswer ??
          (control.options.some(
            (option) => option.selectionState === "selected",
          )
            ? true
            : ("unknown" as const)),
        autocomplete:
          control.autocomplete?.slice(
            0,
            APPLICATION_PAGE_MODEL_LIMITS.diagnosticTextLength,
          ) ?? null,
        constraints: constraints(control.constraints),
        choiceCardinality,
        options,
        fileUpload:
          control.controlType === "file"
            ? {
                acceptedTypes: fileAccepted.slice(
                  0,
                  APPLICATION_PAGE_MODEL_LIMITS.fileAcceptedTypes,
                ),
                multiple:
                  control.fileUpload?.multiple ?? control.multiple === true,
                existingFileState:
                  control.fileUpload?.existingFileState ?? "unknown",
                instructionSummaries: fileInstructions
                  .slice(
                    0,
                    APPLICATION_PAGE_MODEL_LIMITS.fileInstructionSummaries,
                  )
                  .map((item) =>
                    boundedApplicationText(
                      item,
                      APPLICATION_PAGE_MODEL_LIMITS.fileInstructionLength,
                    ),
                  ),
              }
            : null,
        truncated:
          control.options.length > includedOptions.length ||
          fileAccepted.length >
            APPLICATION_PAGE_MODEL_LIMITS.fileAcceptedTypes ||
          fileInstructions.length >
            APPLICATION_PAGE_MODEL_LIMITS.fileInstructionSummaries,
      };
    });
    if (controls.length === 0) {
      omitted.questions += 1;
      return null;
    }
    const validationSource = raw.validationMessages ?? [];
    const validationMessages = validationSource
      .slice(0, APPLICATION_PAGE_MODEL_LIMITS.validationMessagesPerQuestion)
      .map((item, index) => {
        const messageId = nextId(`${key}:validation:${index}`);
        register({
          targetId: messageId,
          targetType: "message",
          frameId: owners.frameId,
          questionId,
        });
        return {
          messageId,
          severity: item.severity,
          text: boundedApplicationText(
            item.text,
            APPLICATION_PAGE_MODEL_LIMITS.validationMessageLength,
          ),
        };
      });
    omitted.messages += validationSource.length - validationMessages.length;
    const label = boundedApplicationText(
      raw.label || "Unlabelled question",
      APPLICATION_PAGE_MODEL_LIMITS.questionLabelLength,
    );
    const description =
      raw.description === null
        ? null
        : boundedApplicationText(
            raw.description,
            APPLICATION_PAGE_MODEL_LIMITS.questionDescriptionLength,
          );
    const truncated =
      raw.controls.length > includedControls.length ||
      validationSource.length > validationMessages.length ||
      label.truncated ||
      Boolean(description?.truncated) ||
      controls.some(
        (item) =>
          item.truncated ||
          item.accessibleName.truncated ||
          item.options.some((option) => option.label.truncated),
      ) ||
      validationMessages.some((message) => message.text.truncated);
    const question: ApplicationPageModelV2["questions"][number] = {
      questionId,
      frameId: owners.frameId,
      formId: owners.formId,
      sectionId: owners.sectionId,
      recordId: owners.recordId,
      label,
      description,
      order,
      documentOrder: documentOrder++,
      composition: controls.length > 1 ? "composite" : "single-control",
      requirementState: req.state,
      requirementEvidence: evidence(req.evidence),
      choiceCardinality: deriveQuestionCardinality(includedControls),
      answerPolicy: {
        policy: policy.policy,
        evidence: evidence(policy.evidence),
      },
      disabled: raw.disabled ?? controls.every((item) => item.disabled),
      readOnly: raw.readOnly ?? controls.every((item) => item.readOnly),
      hasExistingAnswer: deriveExistingAnswer(raw, includedControls),
      validationState:
        raw.validationState ??
        (validationMessages.some((item) => item.severity === "error")
          ? "invalid"
          : "unknown"),
      controls,
      validationMessages,
      truncated,
    };
    const policies = controls.map(
      (item) =>
        targets.find((target) => target.targetId === item.controlId)
          ?.draftPolicy,
    );
    register({
      targetId: questionId,
      targetType: "question",
      frameId: owners.frameId,
      formId: owners.formId ?? undefined,
      sectionId: owners.sectionId ?? undefined,
      collectionId: owners.collectionId ?? undefined,
      recordId: owners.recordId ?? undefined,
      questionId,
      draftPolicy: policies.some((item) => item === "prohibited")
        ? "prohibited"
        : policies.every((item) => item === "draftable")
          ? "draftable"
          : "manual-only",
      allowedAnswerTypes: [],
      allowedOptionIds: [],
    });
    questions.push(question);
    return questionId;
  };

  framesRaw.forEach((rawFrame, frameIndex) => {
    const content = rawFrame.content;
    if (!content) return;
    const frameId = frameIds[frameIndex]!;
    const localSectionIds = new Map<number, string>();
    content.forms.forEach((rawForm, formIndex) => {
      let formId: string | null = null;
      if (!rawForm.ungrouped) {
        if (forms.length < APPLICATION_PAGE_MODEL_LIMITS.forms) {
          formId = nextId(`frame:${frameIndex}:form:${formIndex}`);
          const formLabel = boundedApplicationText(
            rawForm.accessibleName,
            APPLICATION_PAGE_MODEL_LIMITS.formLabelLength,
          );
          forms.push({
            formId,
            frameId,
            label: formLabel,
            order: forms.length,
            structureEvidence: evidence(
              rawForm.structureEvidence?.length
                ? rawForm.structureEvidence
                : [{ ruleId: "native-form", source: "generic" as const }],
            ),
            truncated: formLabel.truncated,
          });
          register({ targetId: formId, targetType: "form", frameId });
        } else omitted.forms += 1;
      }
      formIds.set(`${frameIndex}:${formIndex}`, formId);
      rawForm.sections.forEach((rawSection, sectionIndex) => {
        if (sections.length >= APPLICATION_PAGE_MODEL_LIMITS.sections) {
          omitted.sections += 1;
          return;
        }
        const sectionId = nextId(
          `frame:${frameIndex}:form:${formIndex}:section:${sectionIndex}`,
        );
        sectionIds.set(`${frameIndex}:${formIndex}:${sectionIndex}`, sectionId);
        localSectionIds.set(sectionIndex, sectionId);
        const sectionTitle = boundedApplicationText(
          rawSection.title,
          APPLICATION_PAGE_MODEL_LIMITS.sectionLabelLength,
        );
        const sectionDescription =
          rawSection.description === null
            ? null
            : boundedApplicationText(
                rawSection.description,
                APPLICATION_PAGE_MODEL_LIMITS.sectionDescriptionLength,
              );
        const section = {
          sectionId,
          frameId,
          formId,
          parentSectionId:
            rawSection.parentSectionIndex == null
              ? null
              : (localSectionIds.get(rawSection.parentSectionIndex) ?? null),
          title: sectionTitle,
          description: sectionDescription,
          order: sectionIndex,
          documentOrder: sections.length,
          questionIds: [] as string[],
          collectionIds: [] as string[],
          structureEvidence: evidence(
            rawSection.structureEvidence?.length
              ? rawSection.structureEvidence
              : [
                  {
                    ruleId: rawForm.ungrouped
                      ? "aria-group"
                      : "native-fieldset",
                    source: "generic" as const,
                  },
                ],
          ),
          truncated:
            sectionTitle.truncated || Boolean(sectionDescription?.truncated),
        };
        sections.push(section);
        register({
          targetId: sectionId,
          targetType: "section",
          frameId,
          formId: formId ?? undefined,
        });
        rawSection.questions.forEach((question, questionIndex) => {
          const id = addQuestion(
            question,
            { frameId, formId, sectionId, collectionId: null, recordId: null },
            questionIndex,
            `frame:${frameIndex}:form:${formIndex}:section:${sectionIndex}:q:${questionIndex}`,
          );
          if (id) section.questionIds.push(id);
          else section.truncated = true;
        });
        (rawSection.repeatableCollections ?? []).forEach(
          (rawCollection, collectionIndex) => {
            if (
              collections.length >=
              APPLICATION_PAGE_MODEL_LIMITS.repeatableCollections
            ) {
              omitted.repeatableCollections += 1;
              section.truncated = true;
              return;
            }
            const collectionId = nextId(
              `frame:${frameIndex}:form:${formIndex}:section:${sectionIndex}:collection:${collectionIndex}`,
            );
            collectionIds.set(
              `${frameIndex}:${formIndex}:${sectionIndex}:${collectionIndex}`,
              collectionId,
            );
            const collectionLabel = boundedApplicationText(
              rawCollection.label,
              APPLICATION_PAGE_MODEL_LIMITS.collectionLabelLength,
            );
            const collection = {
              collectionId,
              frameId,
              sectionId,
              label: collectionLabel,
              order: collectionIndex,
              recordIds: [] as string[],
              addActionId: null as string | null,
              structureEvidence: evidence(rawCollection.structureEvidence),
              truncated: collectionLabel.truncated,
            };
            collections.push(collection);
            section.collectionIds.push(collectionId);
            register({
              targetId: collectionId,
              targetType: "repeatable-collection",
              frameId,
              formId: formId ?? undefined,
              sectionId,
              collectionId,
            });
            const recordCapacity = Math.min(
              APPLICATION_PAGE_MODEL_LIMITS.recordsPerCollection,
              Math.max(
                0,
                APPLICATION_PAGE_MODEL_LIMITS.repeatableRecords -
                  records.length,
              ),
            );
            const includedRecords = rawCollection.records.slice(
              0,
              recordCapacity,
            );
            omitted.repeatableRecords +=
              rawCollection.records.length - includedRecords.length;
            collection.truncated ||=
              rawCollection.records.length > includedRecords.length;
            includedRecords.forEach((rawRecord, recordIndex) => {
              const recordId = nextId(`${collectionId}:record:${recordIndex}`);
              recordIds.set(
                `${frameIndex}:${formIndex}:${sectionIndex}:${collectionIndex}:${recordIndex}`,
                recordId,
              );
              const recordLabel = boundedApplicationText(
                rawRecord.label,
                APPLICATION_PAGE_MODEL_LIMITS.recordLabelLength,
              );
              const record = {
                recordId,
                collectionId,
                label: recordLabel,
                order: recordIndex,
                questionIds: [] as string[],
                actionIds: [] as string[],
                truncated: recordLabel.truncated,
              };
              records.push(record);
              collection.recordIds.push(recordId);
              register({
                targetId: recordId,
                targetType: "repeatable-record",
                frameId,
                formId: formId ?? undefined,
                sectionId,
                collectionId,
                recordId,
              });
              rawRecord.questions.forEach((question, questionIndex) => {
                const key = `frame:${frameIndex}:form:${formIndex}:section:${sectionIndex}:collection:${collectionIndex}:record:${recordIndex}:q:${questionIndex}`;
                const id = addQuestion(
                  question,
                  { frameId, formId, sectionId, collectionId, recordId },
                  questionIndex,
                  key,
                );
                if (id) record.questionIds.push(id);
                else
                  record.truncated =
                    collection.truncated =
                    section.truncated =
                      true;
              });
              for (const [actionIndex, rawAction] of (
                rawRecord.actions ?? []
              ).entries())
                pendingRecordActions.push({
                  key: `${collectionId}:record:${recordIndex}:action:${actionIndex}`,
                  raw: rawAction,
                  owners: {
                    frameId,
                    formId,
                    sectionId,
                    collectionId,
                    recordId,
                    questionId: null,
                    controlId: null,
                  },
                });
            });
          },
        );
      });
    });
    for (const [questionIndex, question] of (
      content.ungroupedQuestions ?? []
    ).entries())
      addQuestion(
        question,
        {
          frameId,
          formId: null,
          sectionId: null,
          collectionId: null,
          recordId: null,
        },
        questionIndex,
        `frame:${frameIndex}:ungrouped:${questionIndex}`,
      );
  });

  const addAction = (
    raw: RawApplicationAction,
    owners: OwnerIds,
    key: string,
  ) => {
    if (actions.length >= APPLICATION_PAGE_MODEL_LIMITS.actions) {
      omitted.actions += 1;
      return null;
    }
    const actionId = nextId(key);
    const kind = raw.actionKind ?? classifyApplicationAction(raw.label);
    const label = boundedApplicationText(
      raw.label,
      APPLICATION_PAGE_MODEL_LIMITS.actionLabelLength,
    );
    const action = {
      actionId,
      frameId: owners.frameId,
      formId: owners.formId,
      sectionId: owners.sectionId,
      questionId: owners.questionId,
      controlId: owners.controlId,
      collectionId: owners.collectionId,
      recordId: owners.recordId,
      label,
      actionKind: kind,
      order: actions.length,
      disabled: raw.disabled,
      dangerous: kind === "submit",
      truncated: label.truncated,
    };
    actions.push(action);
    register({
      targetId: actionId,
      targetType: "action",
      frameId: owners.frameId,
      formId: owners.formId ?? undefined,
      sectionId: owners.sectionId ?? undefined,
      collectionId: owners.collectionId ?? undefined,
      recordId: owners.recordId ?? undefined,
      questionId: owners.questionId ?? undefined,
      controlId: owners.controlId ?? undefined,
    });
    if (owners.recordId)
      records
        .find((record) => record.recordId === owners.recordId)
        ?.actionIds.push(actionId);
    if (kind === "add-record" && owners.collectionId) {
      const collection = collections.find(
        (item) => item.collectionId === owners.collectionId,
      );
      if (collection && collection.addActionId === null)
        collection.addActionId = actionId;
    }
    return actionId;
  };

  framesRaw.forEach((rawFrame, frameIndex) => {
    const content = rawFrame.content;
    if (!content) return;
    const frameId = frameIds[frameIndex]!;
    content.actions.forEach((raw, actionIndex) => {
      const formId =
        raw.formIndex === null
          ? null
          : (formIds.get(`${frameIndex}:${raw.formIndex}`) ?? null);
      const sectionId =
        raw.formIndex === null || raw.sectionIndex == null
          ? null
          : (sectionIds.get(
              `${frameIndex}:${raw.formIndex}:${raw.sectionIndex}`,
            ) ?? null);
      let collectionId =
        raw.formIndex === null ||
        raw.sectionIndex == null ||
        raw.collectionIndex == null
          ? null
          : (collectionIds.get(
              `${frameIndex}:${raw.formIndex}:${raw.sectionIndex}:${raw.collectionIndex}`,
            ) ?? null);
      if (
        !collectionId &&
        sectionId &&
        (raw.actionKind ?? classifyApplicationAction(raw.label)) ===
          "add-record"
      ) {
        const candidates = collections.filter(
          (item) => item.sectionId === sectionId,
        );
        if (candidates.length === 1) collectionId = candidates[0]!.collectionId;
      }
      const recordId =
        raw.formIndex === null ||
        raw.sectionIndex == null ||
        raw.collectionIndex == null ||
        raw.recordIndex == null
          ? null
          : (recordIds.get(
              `${frameIndex}:${raw.formIndex}:${raw.sectionIndex}:${raw.collectionIndex}:${raw.recordIndex}`,
            ) ?? null);
      let questionId: string | null = null;
      let controlId: string | null = null;
      if (
        raw.formIndex !== null &&
        raw.sectionIndex != null &&
        raw.questionIndex != null
      ) {
        const prefix =
          recordId && raw.collectionIndex != null && raw.recordIndex != null
            ? `frame:${frameIndex}:form:${raw.formIndex}:section:${raw.sectionIndex}:collection:${raw.collectionIndex}:record:${raw.recordIndex}:q:${raw.questionIndex}`
            : `frame:${frameIndex}:form:${raw.formIndex}:section:${raw.sectionIndex}:q:${raw.questionIndex}`;
        questionId = questionIds.get(prefix) ?? null;
        if (raw.controlIndex != null)
          controlId = controlIds.get(`${prefix}:${raw.controlIndex}`) ?? null;
      }
      addAction(
        raw,
        {
          frameId,
          formId,
          sectionId,
          collectionId,
          recordId,
          questionId,
          controlId,
        },
        `frame:${frameIndex}:action:${actionIndex}`,
      );
    });
    content.messages.forEach((raw, messageIndex) => {
      if (messages.length >= APPLICATION_PAGE_MODEL_LIMITS.pageMessages) {
        omitted.messages += 1;
        return;
      }
      const questionId =
        raw.formIndex === null ||
        raw.sectionIndex === null ||
        raw.questionIndex === null
          ? null
          : (questionIds.get(
              `frame:${frameIndex}:form:${raw.formIndex}:section:${raw.sectionIndex}:q:${raw.questionIndex}`,
            ) ?? null);
      const messageId = nextId(`frame:${frameIndex}:message:${messageIndex}`);
      messages.push({
        messageId,
        frameId,
        questionId,
        severity: raw.severity,
        text: boundedApplicationText(
          raw.text,
          APPLICATION_PAGE_MODEL_LIMITS.pageMessageLength,
        ),
      });
      register({
        targetId: messageId,
        targetType: "message",
        frameId,
        questionId: questionId ?? undefined,
      });
    });
  });
  for (const pending of pendingRecordActions)
    addAction(pending.raw, pending.owners, pending.key);

  const explicitPurpose = framesRaw[0]?.content?.pagePurpose;
  const activeStep = framesRaw[0]?.content?.activeStepRuleId;
  const hasSubmit = actions.some((item) => item.dangerous);
  const hasReview =
    actions.some((item) => item.actionKind === "review") ||
    explicitPurpose === "review" ||
    explicitPurpose === "review-submit-boundary" ||
    activeStep === "workday-active-review-step";
  const hasConfirmation =
    explicitPurpose === "confirmation" ||
    activeStep === "workday-active-confirmation-step";
  const pagePurpose: ApplicationPagePurpose =
    hasConfirmation && !hasSubmit && questions.length === 0
      ? "confirmation"
      : hasSubmit && hasReview
        ? "review-submit-boundary"
        : hasSubmit
          ? "unknown"
          : hasReview
            ? "review"
            : questions.length > 0
              ? "data-entry"
              : (explicitPurpose ?? "unknown");
  const pagePurposeEvidence: ApplicationPageModelV2["pagePurposeEvidence"] = [];
  if (questions.length > 0)
    pagePurposeEvidence.push({
      ruleId: "answer-controls-observed",
      source: "generic",
    });
  if (hasReview)
    pagePurposeEvidence.push({
      ruleId: "review-structure-observed",
      source: "generic",
    });
  if (hasSubmit)
    pagePurposeEvidence.push({
      ruleId: "dangerous-submit-observed",
      source: "generic",
    });
  if (hasConfirmation)
    pagePurposeEvidence.push({
      ruleId: "confirmation-structure-observed",
      source: framesRaw[0]?.content?.pagePurposeSource ?? "generic",
    });
  if (activeStep === "workday-active-review-step")
    pagePurposeEvidence.push({ ruleId: activeStep, source: "workday" });
  if (activeStep === "workday-active-confirmation-step")
    pagePurposeEvidence.push({ ruleId: activeStep, source: "workday" });

  for (const section of sections)
    section.truncated ||=
      section.title.truncated ||
      Boolean(section.description?.truncated) ||
      section.questionIds.some(
        (id) => questions.find((item) => item.questionId === id)?.truncated,
      ) ||
      section.collectionIds.some(
        (id) => collections.find((item) => item.collectionId === id)?.truncated,
      );
  for (const collection of collections)
    collection.truncated ||=
      collection.label.truncated ||
      collection.recordIds.some(
        (id) => records.find((item) => item.recordId === id)?.truncated,
      );
  for (const record of records)
    record.truncated ||=
      record.label.truncated ||
      record.questionIds.some(
        (id) => questions.find((item) => item.questionId === id)?.truncated,
      );
  for (const form of forms)
    form.truncated ||=
      form.label.truncated ||
      sections.some(
        (section) => section.formId === form.formId && section.truncated,
      );
  for (const frame of frames)
    frame.truncated ||=
      forms.some((form) => form.frameId === frame.frameId && form.truncated) ||
      sections.some(
        (section) => section.frameId === frame.frameId && section.truncated,
      ) ||
      questions.some(
        (question) => question.frameId === frame.frameId && question.truncated,
      );

  const reasons = COLLECTIONS.filter((collection) => omitted[collection] > 0);
  const identityAffected =
    reasons.some((collection) => IDENTITY_COLLECTIONS.has(collection)) ||
    frames.some(
      (frame) =>
        frame.title.truncated ||
        Boolean(frame.warning?.truncated) ||
        frame.truncated,
    ) ||
    sections.some((section) => section.truncated) ||
    collections.some((collection) => collection.truncated) ||
    records.some((record) => record.truncated) ||
    questions.some((question) => question.truncated) ||
    actions.some((action) => action.truncated);
  const model: ApplicationPageModelV2 = {
    applicationPageModelVersion: APPLICATION_PAGE_MODEL_VERSION,
    scope: "current-view",
    pageInstanceId: input.pageInstanceId,
    applicationViewId: input.applicationViewId,
    identityReliability: identityAffected
      ? "uncertain"
      : input.identityReliability,
    snapshotId: input.snapshotId,
    requestedUrl: sanitizeInspectionUrl(input.requestedUrl ?? input.url),
    finalUrl: sanitizeInspectionUrl(input.url),
    title: boundedApplicationText(
      input.title,
      APPLICATION_PAGE_MODEL_LIMITS.frameTitleLength,
    ),
    capturedAt: input.capturedAt,
    revision: input.revision,
    stabilizationStatus: input.stabilizationStatus,
    probableAts,
    atsEvidence: (input.atsEvidence ?? [])
      .slice(0, APPLICATION_PAGE_MODEL_LIMITS.atsEvidence)
      .map((item) =>
        item.slice(0, APPLICATION_PAGE_MODEL_LIMITS.atsEvidenceLength),
      ),
    pagePurpose,
    pagePurposeEvidence: evidence(pagePurposeEvidence),
    summary: {
      forms: forms.length,
      sections: sections.length,
      repeatableCollections: collections.length,
      repeatableRecords: records.length,
      questions: questions.length,
      controls: questions.reduce((sum, item) => sum + item.controls.length, 0),
      actions: actions.length,
      requiredQuestions: questions.filter(
        (item) => item.requirementState === "required",
      ).length,
      optionalQuestions: questions.filter(
        (item) => item.requirementState === "optional",
      ).length,
      unspecifiedQuestions: questions.filter(
        (item) => item.requirementState === "unspecified",
      ).length,
    },
    frames,
    forms,
    sections,
    repeatableCollections: collections,
    repeatableRecords: records,
    questions,
    actions,
    messages,
    truncation: {
      truncated: reasons.length > 0,
      reasons,
      omitted,
      identityAffected,
    },
  };
  return { model, targets };
}
