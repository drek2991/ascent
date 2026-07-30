import { createHash, randomUUID } from "node:crypto";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  type ApplicationPageModelV2,
} from "@ascent/shared";

export interface IdentityStaticTextFacts {
  text: string;
  staticPrompt: boolean;
  containsEditableDescendant?: boolean;
  reviewOwned?: boolean;
  fileOwned?: boolean;
  recordSummaryOwned?: boolean;
}

const UNSAFE_TEXT = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /(?:\+?\d[\d\s().-]{7,}\d)/,
  /(?:^|\s)(?:[A-Za-z]:\\|\/Users\/|\/home\/|\/root\/)/,
  /\b(?:token|secret|session|candidate)[-_=:][A-Za-z0-9_-]+\b/i,
  /\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/,
  /https?:\/\//i,
  /\b[^\s]+\.(?:pdf|docx?|rtf|txt)\b/i,
];

export function sanitizeIdentityStaticText(facts: IdentityStaticTextFacts) {
  if (
    !facts.staticPrompt ||
    facts.containsEditableDescendant ||
    facts.reviewOwned ||
    facts.fileOwned ||
    facts.recordSummaryOwned ||
    UNSAFE_TEXT.some((pattern) => pattern.test(facts.text))
  ) {
    return null;
  }
  const normalized = facts.text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, APPLICATION_PAGE_MODEL_LIMITS.identityStaticTokenLength);
  if (!normalized) return null;
  return createHash("sha256").update(normalized).digest("hex").slice(0, 24);
}

export interface ApplicationViewProjection {
  reliable: boolean;
  purpose: string;
  atsRuleIds: string[];
  activeStepRuleIds: string[];
  frames: Array<{ main: boolean; inspected: boolean }>;
  sections: Array<{ parent: number | null; ruleIds: string[] }>;
  collections: Array<{ records: number; ruleIds: string[] }>;
  records: Array<{ questionCount: number; actionKinds: string[] }>;
  questions: Array<{
    promptToken: string | null;
    policy: string;
    requirement: string;
    cardinality: string | null;
    controls: Array<{
      type: string;
      part: string | null;
      mode: string;
      optionCount: number;
      disabledPattern: boolean[];
    }>;
  }>;
  actionKinds: string[];
}

export function projectApplicationView(
  model: Omit<ApplicationPageModelV2, "applicationViewId">,
): ApplicationViewProjection {
  const sectionIndex = new Map(
    model.sections.map((item, index) => [item.sectionId, index]),
  );
  return {
    reliable:
      model.identityReliability === "reliable" &&
      !model.truncation.identityAffected &&
      model.stabilizationStatus === "stable",
    purpose: model.pagePurpose,
    atsRuleIds: model.atsEvidence.map(() => "ats-evidence"),
    activeStepRuleIds: model.pagePurposeEvidence
      .filter((item) => item.source === "workday")
      .map((item) => item.ruleId),
    frames: model.frames.map((item) => ({
      main: item.mainFrame,
      inspected: item.inspected,
    })),
    sections: model.sections.map((item) => ({
      parent:
        item.parentSectionId === null
          ? null
          : (sectionIndex.get(item.parentSectionId) ?? null),
      ruleIds: item.structureEvidence.map((entry) => entry.ruleId),
    })),
    collections: model.repeatableCollections.map((item) => ({
      records: item.recordIds.length,
      ruleIds: item.structureEvidence.map((entry) => entry.ruleId),
    })),
    records: model.repeatableRecords.map((item) => ({
      questionCount: item.questionIds.length,
      actionKinds: item.actionIds.flatMap((id) => {
        const kind = model.actions.find(
          (action) => action.actionId === id,
        )?.actionKind;
        return kind ? [kind] : [];
      }),
    })),
    questions: model.questions.map((item) => ({
      promptToken: sanitizeIdentityStaticText({
        text: item.label.text,
        staticPrompt: true,
        reviewOwned:
          model.pagePurpose === "review" ||
          model.pagePurpose === "review-submit-boundary",
        recordSummaryOwned: item.recordId !== null,
      }),
      policy: item.answerPolicy.policy,
      requirement: item.requirementState,
      cardinality: item.choiceCardinality,
      controls: item.controls.map((control) => ({
        type: control.controlType,
        part: control.semanticPart,
        mode: control.interactionMode,
        optionCount: control.options.length,
        disabledPattern: control.options.map((option) => option.disabled),
      })),
    })),
    actionKinds: model.actions.map((item) => item.actionKind),
  };
}

export function signatureForProjection(projection: ApplicationViewProjection) {
  const serialized = JSON.stringify(projection);
  if (
    !projection.reliable ||
    Buffer.byteLength(serialized, "utf8") >
      APPLICATION_PAGE_MODEL_LIMITS.identityProjectionBytes
  ) {
    return null;
  }
  return createHash("sha256").update(serialized).digest("hex");
}

export class ApplicationViewIdentityStore {
  private pageInstanceId: string | undefined;
  private signature: string | undefined;
  private applicationViewId: string | undefined;

  resolve(pageInstanceId: string, signature: string | null) {
    if (
      signature !== null &&
      this.pageInstanceId === pageInstanceId &&
      this.signature === signature &&
      this.applicationViewId
    ) {
      return {
        applicationViewId: this.applicationViewId,
        reliability: "reliable" as const,
      };
    }
    const applicationViewId = randomUUID();
    this.pageInstanceId = pageInstanceId;
    this.signature = signature ?? undefined;
    this.applicationViewId = applicationViewId;
    return {
      applicationViewId,
      reliability:
        signature === null ? ("uncertain" as const) : ("reliable" as const),
    };
  }

  clear() {
    this.pageInstanceId = undefined;
    this.signature = undefined;
    this.applicationViewId = undefined;
  }
}
