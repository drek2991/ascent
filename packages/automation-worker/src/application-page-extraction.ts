import type { ApplicationActionType } from "@ascent/shared";
import { classifyApplicationAction } from "./application-model";

/**
 * DOM-free facts consumed by the generic application-page extraction policy.
 * The browser boundary can collect these facts without exposing selectors, DOM
 * identifiers, field values, or element handles to this module.
 */
export type ApplicationElementKind =
  "input" | "button" | "textarea" | "select" | "link" | "generic";

export type GenericPageChromeKind = "cookie" | "privacy" | "consent";

export type GlobalUtilityKind = "authentication" | "search";

const EXCLUDED_LANDMARKS = [
  "nav",
  "navigation",
  "header",
  "banner",
  "footer",
  "contentinfo",
] as const;

export type ExcludedLandmark = (typeof EXCLUDED_LANDMARKS)[number];

export interface GenericApplicationContextFacts {
  /** Semantic elements and ARIA landmarks containing the candidate. */
  semanticContainers?: readonly string[];
  /** Pre-normalized, generic page-chrome evidence; never raw page text. */
  pageChrome?: readonly GenericPageChromeKind[];
  /** Global account/search utilities are ignored only for readiness. */
  globalUtility?: GlobalUtilityKind | null;
  /** True when structure associates the candidate with application content. */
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
  /** The representation itself, or its association, operates the candidate. */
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
  /** CSS clip or clip-path resolves to a zero-area painted region. */
  collapsedClipRegion?: boolean;
  offCanvas?: boolean;
  /** Recorded explicitly so a below-fold control is never treated as off-canvas. */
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
  /** Accessible action wording only; never an entered or selected value. */
  actionText?: string | null;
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
  actionType: ApplicationActionType | null;
  visibility: ApplicationVisibilityDecision;
}

export interface ApplicationPageReadinessFacts {
  candidates: readonly ApplicationElementFacts[];
}

export interface ApplicationPageReadiness {
  ready: boolean;
  questionControlCount: number;
  applicationActionCount: number;
}

const ACTION_INPUT_TYPES = new Set(["button", "submit", "reset", "image"]);
const EXCLUDED_INPUT_TYPES = new Set(["hidden", ...ACTION_INPUT_TYPES]);
const EXCLUDED_LANDMARK_SET = new Set<string>(EXCLUDED_LANDMARKS);
const ANSWER_ROLES = new Set([
  "checkbox",
  "combobox",
  "listbox",
  "radio",
  "radiogroup",
  "spinbutton",
  "textbox",
]);
function normalizeToken(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

/** Delegates to the generic vocabulary owned by application-model.ts. */
export const classifyGenericApplicationAction = classifyApplicationAction;

export function isGenericApplicationContext(
  facts: GenericApplicationContextFacts | undefined,
) {
  const containers = facts?.semanticContainers ?? [];
  if (
    containers.some((container) =>
      EXCLUDED_LANDMARK_SET.has(normalizeToken(container)),
    )
  ) {
    return false;
  }
  return (facts?.pageChrome?.length ?? 0) === 0;
}

function hiddenLayerReason(
  layer: VisibilityLayerFacts,
): ApplicationVisibilityReason | null {
  if (layer.hidden === true) return "hidden";
  if (layer.ariaHidden === true) return "aria-hidden";
  if (layer.inert === true) return "inert";
  if (layer.displayNone === true) return "display-none";
  if (layer.visibilityHiddenOrCollapse === true) {
    return "visibility-hidden-or-collapse";
  }
  if (layer.contentVisibilityHidden === true) {
    return "content-visibility-hidden";
  }
  return null;
}

export function evaluateApplicationVisibility(
  facts: ApplicationVisibilityFacts | undefined,
): ApplicationVisibilityDecision {
  const visibility = facts ?? {};
  const ownHiddenReason = visibility.own
    ? hiddenLayerReason(visibility.own)
    : null;
  if (ownHiddenReason !== null) {
    return {
      visible: false,
      representedByProxy: false,
      reason: ownHiddenReason,
    };
  }
  for (const ancestor of visibility.ancestors ?? []) {
    const reason = hiddenLayerReason(ancestor);
    if (reason !== null) {
      return { visible: false, representedByProxy: false, reason };
    }
  }

  const structurallySuspicious =
    visibility.opacityZero === true ||
    visibility.zeroSize === true ||
    visibility.fullyClipped === true ||
    visibility.collapsedClipRegion === true ||
    (visibility.offCanvas === true && visibility.normalFlowBelowFold !== true);
  const representedByProxy =
    structurallySuspicious &&
    (visibility.associatedRepresentations ?? []).some(
      (representation) =>
        representation.visible &&
        representation.humanFacing &&
        representation.operable,
    );

  if (representedByProxy) {
    return { visible: true, representedByProxy: true, reason: "visible" };
  }
  if (visibility.collapsedClipRegion === true) {
    return {
      visible: false,
      representedByProxy: false,
      reason: "collapsed-clip-region",
    };
  }
  if (
    structurallySuspicious &&
    (visibility.nonHumanEvidence?.length ?? 0) > 0
  ) {
    return {
      visible: false,
      representedByProxy: false,
      reason: "structural-and-nonhuman",
    };
  }
  return { visible: true, representedByProxy: false, reason: "visible" };
}

function classifyEligibleElement(
  facts: ApplicationElementFacts,
  visibility: ApplicationVisibilityDecision,
): ApplicationExtractionDecision {
  const inputType = normalizeToken(facts.nativeInputType);
  const role = normalizeToken(facts.role);
  const nativeAction =
    facts.kind === "button" ||
    (facts.kind === "input" && ACTION_INPUT_TYPES.has(inputType)) ||
    role === "button";
  const actionType = classifyGenericApplicationAction(facts.actionText ?? "");
  const isLink =
    facts.kind === "link" || role === "link" || facts.hasHref === true;

  if (nativeAction || (isLink && actionType !== "unknown")) {
    return { purpose: "application-action", actionType, visibility };
  }

  const answerBearing =
    (facts.kind === "input" && !EXCLUDED_INPUT_TYPES.has(inputType)) ||
    facts.kind === "textarea" ||
    facts.kind === "select" ||
    facts.contentEditable === true ||
    ANSWER_ROLES.has(role);
  return {
    purpose: answerBearing ? "answer-control" : "other",
    actionType: null,
    visibility,
  };
}

export function classifyApplicationElement(
  facts: ApplicationElementFacts,
): ApplicationExtractionDecision {
  const visibility = evaluateApplicationVisibility(facts.visibility);
  if (!visibility.visible) {
    return { purpose: "not-visible", actionType: null, visibility };
  }
  if (!isGenericApplicationContext(facts.context)) {
    return { purpose: "excluded-context", actionType: null, visibility };
  }
  return classifyEligibleElement(facts, visibility);
}

export function isApplicationAction(facts: ApplicationElementFacts) {
  return classifyApplicationElement(facts).purpose === "application-action";
}

export function isAnswerBearingControl(facts: ApplicationElementFacts) {
  return classifyApplicationElement(facts).purpose === "answer-control";
}

function countsTowardReadiness(facts: ApplicationElementFacts) {
  return (
    facts.context?.associatedWithApplicationStructure === true &&
    facts.context.globalUtility == null
  );
}

export function evaluateApplicationPageReadiness(
  facts: ApplicationPageReadinessFacts,
): ApplicationPageReadiness {
  let questionControlCount = 0;
  let applicationActionCount = 0;

  for (const candidate of facts.candidates) {
    if (!countsTowardReadiness(candidate)) continue;
    const decision = classifyApplicationElement(candidate);
    if (decision.purpose === "answer-control") {
      questionControlCount += 1;
    } else if (decision.purpose === "application-action") {
      applicationActionCount += 1;
    }
  }

  return {
    ready: questionControlCount > 0 || applicationActionCount > 0,
    questionControlCount,
    applicationActionCount,
  };
}
