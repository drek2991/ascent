import type {
  ApplicationChoiceCardinality,
  ApplicationControlSemanticPart,
  ApplicationRequirementEvidenceV2,
  ApplicationRequirementState,
  ApplicationStructureEvidenceV2,
} from "@ascent/shared";
import type {
  RawApplicationControl,
  RawApplicationQuestion,
  RawApplicationRepeatableCollection,
  RawApplicationSection,
} from "./application-model";

export type ApplicationElementKind =
  "input" | "button" | "textarea" | "select" | "link" | "generic";
export type GenericPageChromeKind = "cookie" | "privacy" | "consent";
export type GlobalUtilityKind = "authentication" | "search";
export interface GenericApplicationContextFacts {
  semanticContainers?: readonly string[];
  pageChrome?: readonly GenericPageChromeKind[];
  globalUtility?: GlobalUtilityKind | null;
  associatedWithApplicationStructure?: boolean;
}
export interface VisibilityLayerFacts {
  hidden?: boolean;
  ariaHidden?: boolean;
  inert?: boolean;
  displayNone?: boolean;
  visibilityHiddenOrCollapse?: boolean;
  contentVisibilityHidden?: boolean;
}
export interface AssociatedRepresentationFacts {
  visible: boolean;
  humanFacing: boolean;
  operable: boolean;
}
export type NonHumanVisibilityEvidence =
  | "automation-only"
  | "not-user-operable"
  | "presentation-only"
  | "robot-or-honeypot-language";
export interface ApplicationVisibilityFacts {
  own?: VisibilityLayerFacts;
  ancestors?: readonly VisibilityLayerFacts[];
  opacityZero?: boolean;
  zeroSize?: boolean;
  fullyClipped?: boolean;
  collapsedClipRegion?: boolean;
  offCanvas?: boolean;
  normalFlowBelowFold?: boolean;
  associatedRepresentations?: readonly AssociatedRepresentationFacts[];
  nonHumanEvidence?: readonly NonHumanVisibilityEvidence[];
}
export type ApplicationVisibilityReason =
  | "visible"
  | "hidden"
  | "aria-hidden"
  | "inert"
  | "display-none"
  | "visibility-hidden-or-collapse"
  | "content-visibility-hidden"
  | "collapsed-clip-region"
  | "structural-and-nonhuman";
export interface ApplicationVisibilityDecision {
  visible: boolean;
  representedByProxy: boolean;
  reason: ApplicationVisibilityReason;
}
export interface ApplicationElementFacts {
  kind: ApplicationElementKind;
  nativeInputType?: string | null;
  role?: string | null;
  contentEditable?: boolean;
  hasHref?: boolean;
  actionText?: string | null;
  ariaHasPopup?: string | null;
  hasControlledOptions?: boolean;
  context?: GenericApplicationContextFacts;
  visibility?: ApplicationVisibilityFacts;
}
export type ApplicationElementPurpose =
  | "answer-control"
  | "application-action"
  | "excluded-context"
  | "not-visible"
  | "other";
export interface ApplicationExtractionDecision {
  purpose: ApplicationElementPurpose;
  visibility: ApplicationVisibilityDecision;
}

const EXCLUDED_LANDMARKS = new Set([
  "nav",
  "navigation",
  "header",
  "banner",
  "footer",
  "contentinfo",
]);
const ACTION_INPUT_TYPES = new Set(["button", "submit", "reset", "image"]);
const ANSWER_ROLES = new Set([
  "checkbox",
  "combobox",
  "listbox",
  "radio",
  "radiogroup",
  "spinbutton",
  "textbox",
]);
const normalize = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase();
export function isGenericApplicationContext(
  facts?: GenericApplicationContextFacts,
) {
  return (
    !(facts?.semanticContainers ?? []).some((item) =>
      EXCLUDED_LANDMARKS.has(normalize(item)),
    ) && (facts?.pageChrome?.length ?? 0) === 0
  );
}
function hiddenReason(
  layer: VisibilityLayerFacts,
): ApplicationVisibilityReason | null {
  if (layer.hidden) return "hidden";
  if (layer.ariaHidden) return "aria-hidden";
  if (layer.inert) return "inert";
  if (layer.displayNone) return "display-none";
  if (layer.visibilityHiddenOrCollapse) return "visibility-hidden-or-collapse";
  if (layer.contentVisibilityHidden) return "content-visibility-hidden";
  return null;
}
export function evaluateApplicationVisibility(
  facts: ApplicationVisibilityFacts = {},
): ApplicationVisibilityDecision {
  const own = facts.own ? hiddenReason(facts.own) : null;
  if (own) return { visible: false, representedByProxy: false, reason: own };
  for (const ancestor of facts.ancestors ?? []) {
    const reason = hiddenReason(ancestor);
    if (reason) return { visible: false, representedByProxy: false, reason };
  }
  const suspicious =
    facts.opacityZero ||
    facts.zeroSize ||
    facts.fullyClipped ||
    facts.collapsedClipRegion ||
    (facts.offCanvas && !facts.normalFlowBelowFold);
  const proxy = Boolean(
    suspicious &&
    (facts.associatedRepresentations ?? []).some(
      (item) => item.visible && item.humanFacing && item.operable,
    ),
  );
  if (proxy)
    return { visible: true, representedByProxy: true, reason: "visible" };
  if (facts.collapsedClipRegion)
    return {
      visible: false,
      representedByProxy: false,
      reason: "collapsed-clip-region",
    };
  if (suspicious && (facts.nonHumanEvidence?.length ?? 0) > 0)
    return {
      visible: false,
      representedByProxy: false,
      reason: "structural-and-nonhuman",
    };
  return { visible: true, representedByProxy: false, reason: "visible" };
}
export function classifyApplicationElement(
  facts: ApplicationElementFacts,
): ApplicationExtractionDecision {
  const visibility = evaluateApplicationVisibility(facts.visibility);
  if (!visibility.visible) return { purpose: "not-visible", visibility };
  if (!isGenericApplicationContext(facts.context))
    return { purpose: "excluded-context", visibility };
  const type = normalize(facts.nativeInputType);
  const role = normalize(facts.role);
  if (
    (facts.kind === "button" &&
      !(facts.ariaHasPopup && facts.hasControlledOptions)) ||
    ACTION_INPUT_TYPES.has(type) ||
    (role === "button" && !(facts.ariaHasPopup && facts.hasControlledOptions))
  )
    return { purpose: "application-action", visibility };
  const answer =
    (facts.kind === "input" && type !== "hidden") ||
    facts.kind === "textarea" ||
    facts.kind === "select" ||
    facts.contentEditable ||
    ANSWER_ROLES.has(role) ||
    (role === "button" &&
      Boolean(facts.ariaHasPopup && facts.hasControlledOptions));
  return { purpose: answer ? "answer-control" : "other", visibility };
}
export const isAnswerBearingControl = (facts: ApplicationElementFacts) =>
  classifyApplicationElement(facts).purpose === "answer-control";
export const isApplicationAction = (facts: ApplicationElementFacts) =>
  classifyApplicationElement(facts).purpose === "application-action";

export interface RequirementFacts {
  nativeRequired?: boolean;
  ariaRequired?: boolean;
  groupRequired?: boolean;
  visibleRequiredText?: boolean;
  visibleAssociatedAsterisk?: boolean;
  explicitOptionalText?: boolean;
  workdayRequiredMarker?: boolean;
  workdayRequiredMetadata?: boolean;
  workdayOptionalMetadata?: boolean;
}
export function classifyRequirement(facts: RequirementFacts): {
  state: ApplicationRequirementState;
  evidence: ApplicationRequirementEvidenceV2[];
} {
  const evidence: ApplicationRequirementEvidenceV2[] = [];
  const add = (
    condition: boolean | undefined,
    ruleId: ApplicationRequirementEvidenceV2["ruleId"],
    category: ApplicationRequirementEvidenceV2["category"],
    source: ApplicationRequirementEvidenceV2["source"] = "generic",
  ) => {
    if (condition) evidence.push({ ruleId, category, source });
  };
  add(facts.nativeRequired, "native-required", "native-attribute");
  add(facts.ariaRequired, "aria-required", "aria-state");
  add(facts.groupRequired, "group-required", "associated-group");
  add(
    facts.visibleRequiredText,
    "visible-required-text",
    "associated-visible-marker",
  );
  add(
    facts.visibleAssociatedAsterisk,
    "visible-required-marker",
    "associated-visible-marker",
  );
  add(
    facts.explicitOptionalText,
    "explicit-optional-text",
    "associated-visible-marker",
  );
  add(
    facts.workdayRequiredMarker,
    "workday-required-marker",
    "associated-visible-marker",
    "workday",
  );
  add(
    facts.workdayRequiredMetadata,
    "workday-required-metadata",
    "ats-metadata",
    "workday",
  );
  add(
    facts.workdayOptionalMetadata,
    "workday-optional-metadata",
    "ats-metadata",
    "workday",
  );
  const required = evidence.some(
    (item) =>
      !["explicit-optional-text", "workday-optional-metadata"].includes(
        item.ruleId,
      ),
  );
  const optional = evidence.some((item) =>
    ["explicit-optional-text", "workday-optional-metadata"].includes(
      item.ruleId,
    ),
  );
  if (required && optional) {
    const conflict: ApplicationRequirementEvidenceV2 = {
      ruleId: "requirement-conflict",
      category: "associated-group",
      source: "generic",
    };
    return {
      state: "unspecified",
      evidence: [...evidence, conflict].slice(0, 8),
    };
  }
  return {
    state: required ? "required" : optional ? "optional" : "unspecified",
    evidence,
  };
}

export function inferSemanticPart(
  label: string,
  autocomplete: string | null,
  marker: string | null,
): ApplicationControlSemanticPart | null {
  const value =
    `${label} ${autocomplete ?? ""} ${(marker ?? "").replace(/([a-z])([A-Z])/g, "$1 $2")}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ");
  if (/\bmonth\b/.test(value)) return "month";
  if (/\bday\b/.test(value)) return "day";
  if (/\byear\b/.test(value)) return "year";
  if (/\bcountry code\b|\btel country code\b/.test(value))
    return "country-code";
  if (/\bphone number\b|\btel national\b/.test(value)) return "phone-number";
  if (/\bgiven name\b|\bfirst name\b/.test(value)) return "given-name";
  if (/\bmiddle name\b/.test(value)) return "middle-name";
  if (/\bfamily name\b|\blast name\b|\bsurname\b/.test(value))
    return "family-name";
  return null;
}
export function canGroupComposite(controls: RawApplicationControl[]) {
  if (controls.length < 2) return false;
  const parts = controls.map((item) => item.semanticPart).filter(Boolean);
  return (
    parts.length === controls.length && new Set(parts).size === parts.length
  );
}
export function deriveQuestionCardinality(
  controls: RawApplicationControl[],
): ApplicationChoiceCardinality | null {
  const choices = controls
    .map((item) => item.choiceCardinality)
    .filter(
      (item): item is ApplicationChoiceCardinality =>
        item !== null && item !== undefined,
    );
  if (choices.length === 0) return null;
  return new Set(choices).size === 1 ? choices[0]! : "unknown";
}
export function detectGenericSections(sections: RawApplicationSection[]) {
  return sections.filter((item) => (item.structureEvidence?.length ?? 0) > 0);
}
export function detectRepeatableCollections(
  collections: RawApplicationRepeatableCollection[],
) {
  return collections.filter(
    (item) => item.records.length > 1 || item.hasAddAction,
  );
}
export function groupingEvidence(
  ruleId: ApplicationStructureEvidenceV2["ruleId"],
  source: ApplicationStructureEvidenceV2["source"] = "generic",
): ApplicationStructureEvidenceV2[] {
  return [{ ruleId, source }];
}
export function normalizeQuestionComposition(question: RawApplicationQuestion) {
  return canGroupComposite(question.controls)
    ? ("composite" as const)
    : ("single-control" as const);
}
