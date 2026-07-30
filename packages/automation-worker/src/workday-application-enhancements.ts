import type { ApplicationStructureEvidenceV2 } from "@ascent/shared";
import type {
  RawApplicationAction,
  RawApplicationControl,
  RawApplicationQuestion,
  RawApplicationRepeatableCollection,
  RawApplicationSection,
} from "./application-model";
import {
  groupingEvidence,
  inferSemanticPart,
} from "./application-page-extraction";

const MARKERS = new Set([
  "formField",
  "selectWidget",
  "promptIcon",
  "dateSectionMonth-input",
  "dateSectionDay-input",
  "dateSectionYear-input",
  "multiSelectContainer",
  "repeatingPanel",
  "addAnotherButton",
  "removeButton",
  "reviewPage",
  "confirmationPage",
]);

export function isAllowedWorkdayMarker(marker: string | null | undefined) {
  return marker ? MARKERS.has(marker) : false;
}

export function enhanceWorkdayControl(
  control: RawApplicationControl,
): RawApplicationControl {
  if (!isAllowedWorkdayMarker(control.atsMarker)) return control;
  const semanticPart = inferSemanticPart(
    control.accessibleName,
    control.autocomplete,
    control.atsMarker ?? null,
  );
  return {
    ...control,
    semanticPart: semanticPart ?? control.semanticPart,
    interactionMode:
      control.atsMarker === "selectWidget"
        ? "button-proxy"
        : control.interactionMode,
    structureEvidence: [
      ...(control.structureEvidence ?? []),
      ...groupingEvidence(
        control.atsMarker === "selectWidget"
          ? "workday-select-widget"
          : control.atsMarker?.startsWith("dateSection")
            ? "workday-date-components"
            : "workday-form-field",
        "workday",
      ),
    ],
  };
}

export function enhanceWorkdayQuestion(
  question: RawApplicationQuestion,
): RawApplicationQuestion {
  const controls = question.controls.map(enhanceWorkdayControl);
  const evidence = [...(question.structureEvidence ?? [])];
  if (controls.some((control) => control.semanticPart !== null)) {
    evidence.push(...groupingEvidence("workday-date-components", "workday"));
  }
  return { ...question, controls, structureEvidence: evidence };
}

export function enhanceWorkdaySection(section: RawApplicationSection) {
  return {
    ...section,
    questions: section.questions.map(enhanceWorkdayQuestion),
    structureEvidence: isAllowedWorkdayMarker(section.atsMarker)
      ? [
          ...(section.structureEvidence ?? []),
          ...groupingEvidence("workday-form-field", "workday"),
        ]
      : section.structureEvidence,
  };
}

export function enhanceWorkdayCollection(
  collection: RawApplicationRepeatableCollection,
): RawApplicationRepeatableCollection {
  if (!isAllowedWorkdayMarker(collection.atsMarker)) return collection;
  return {
    ...collection,
    structureEvidence: [
      ...collection.structureEvidence,
      ...groupingEvidence("workday-repeatable-records", "workday"),
      ...(collection.hasAddAction
        ? groupingEvidence("workday-add-record", "workday")
        : []),
    ],
  };
}

export function enhanceWorkdayAction(action: RawApplicationAction) {
  if (action.atsMarker === "addAnotherButton")
    return { ...action, actionKind: "add-record" as const };
  if (action.atsMarker === "removeButton")
    return { ...action, actionKind: "remove-record" as const };
  return action;
}

export function workdayStructureEvidence(
  marker: string | null,
): ApplicationStructureEvidenceV2[] {
  if (!isAllowedWorkdayMarker(marker)) return [];
  return groupingEvidence("workday-form-field", "workday");
}
