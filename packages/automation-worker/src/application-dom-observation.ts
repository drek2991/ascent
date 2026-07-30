import { APPLICATION_PAGE_MODEL_LIMITS } from "@ascent/shared";

export const APPLICATION_VIEW_OBSERVER_GLOBAL =
  "__ascentApplicationViewObservation" as const;
export const APPLICATION_VIEW_OBSERVER_DEBOUNCE_MS = 150;

export type ApplicationViewMutationSignal =
  "none" | "identity-relevant" | "uncertain";

export interface ApplicationViewMutationRecordFacts {
  type: "attributes" | "characterData" | "childList" | "unknown";
  attributeName?: string | null;
  addedNodes?: number;
  removedNodes?: number;
}

const VALUE_ONLY_ATTRIBUTES = new Set([
  "aria-checked",
  "aria-invalid",
  "aria-selected",
  "checked",
  "selected",
  "value",
]);

export function reduceApplicationViewMutationRecords(
  records: readonly ApplicationViewMutationRecordFacts[],
): ApplicationViewMutationSignal {
  if (
    records.length > APPLICATION_PAGE_MODEL_LIMITS.mutationRecordsPerCallback
  ) {
    return "uncertain";
  }

  for (const record of records) {
    if (record.type === "attributes") {
      if (!VALUE_ONLY_ATTRIBUTES.has(record.attributeName ?? "")) {
        return "identity-relevant";
      }
      continue;
    }
    if (record.type === "childList") {
      if ((record.addedNodes ?? 0) > 0 || (record.removedNodes ?? 0) > 0) {
        return "identity-relevant";
      }
      continue;
    }
    if (record.type === "characterData") return "identity-relevant";
    return "uncertain";
  }

  return "none";
}
