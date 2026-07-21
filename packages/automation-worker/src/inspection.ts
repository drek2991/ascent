import type {
  AtsClassification,
  InspectionFieldDescriptor,
  PageInspectionSnapshot,
} from "@ascent/shared";

export const INSPECTION_LIMITS = {
  maxUrlLength: 2_048,
  maxTitleLength: 200,
  maxHeadings: 12,
  maxFields: 100,
  maxLabelLength: 160,
  maxEvidence: 6,
} as const;

export interface RawInspectionData {
  title: string;
  formCount: number;
  visibleButtonCount: number;
  visibleLinkCount: number;
  headings: string[];
  fields: Omit<InspectionFieldDescriptor, "inspectionId">[];
  structuralEvidence: string[];
}

function truncate(value: string, limit: number) {
  return value.replace(/\s+/g, " ").trim().slice(0, limit);
}

export function sanitizeInspectionUrl(input: string) {
  const url = new URL(input);
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  return url.href.slice(0, INSPECTION_LIMITS.maxUrlLength);
}

export function validateInspectionUrl(
  input: string,
  allowHttp = false,
):
  | { ok: true; url: URL }
  | {
      ok: false;
      code: "INVALID_URL" | "DISALLOWED_URL_SCHEME";
      message: string;
    } {
  if (!input || input.length > INSPECTION_LIMITS.maxUrlLength) {
    return {
      ok: false,
      code: "INVALID_URL",
      message: "Enter a valid absolute application URL.",
    };
  }
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return {
      ok: false,
      code: "INVALID_URL",
      message: "Enter a valid absolute application URL.",
    };
  }
  if (url.username || url.password) {
    return {
      ok: false,
      code: "INVALID_URL",
      message: "URLs containing credentials are not allowed.",
    };
  }
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) {
    return {
      ok: false,
      code: "DISALLOWED_URL_SCHEME",
      message: "Only HTTPS application URLs are allowed.",
    };
  }
  return { ok: true, url };
}

export function classifyAts(
  requestedUrl: string,
  finalUrl: string,
  structuralEvidence: string[],
): { probableAts: AtsClassification; atsEvidence: string[] } {
  const requestedHost = new URL(requestedUrl).hostname.toLowerCase();
  const finalHost = new URL(finalUrl).hostname.toLowerCase();
  const evidence = structuralEvidence.map((item) => truncate(item, 120));
  const hasWorkdayHost = [requestedHost, finalHost].some(
    (host) =>
      host === "myworkdayjobs.com" || host.endsWith(".myworkdayjobs.com"),
  );
  const hasGreenhouseHost = [requestedHost, finalHost].some(
    (host) => host === "greenhouse.io" || host.endsWith(".greenhouse.io"),
  );
  const hasWorkdayEvidence = evidence.some((item) =>
    item.toLowerCase().includes("workday"),
  );
  const hasGreenhouseEvidence = evidence.some((item) =>
    item.toLowerCase().includes("greenhouse"),
  );

  if (hasWorkdayHost || hasWorkdayEvidence) {
    return {
      probableAts: "workday",
      atsEvidence: [
        ...(requestedHost.includes("workday")
          ? ["Requested hostname references Workday."]
          : []),
        ...(finalHost.includes("workday")
          ? ["Final hostname references Workday."]
          : []),
        ...evidence.filter((item) => item.toLowerCase().includes("workday")),
      ].slice(0, INSPECTION_LIMITS.maxEvidence),
    };
  }
  if (hasGreenhouseHost || hasGreenhouseEvidence) {
    return {
      probableAts: "greenhouse",
      atsEvidence: [
        ...(requestedHost.includes("greenhouse")
          ? ["Requested hostname references Greenhouse."]
          : []),
        ...(finalHost.includes("greenhouse")
          ? ["Final hostname references Greenhouse."]
          : []),
        ...evidence.filter((item) => item.toLowerCase().includes("greenhouse")),
      ].slice(0, INSPECTION_LIMITS.maxEvidence),
    };
  }
  return { probableAts: "unknown", atsEvidence: [] };
}

export function createInspectionSnapshot(input: {
  requestedUrl: string;
  finalUrl: string;
  inspectedAt: string;
  httpStatus?: number;
  revision: number;
  raw: RawInspectionData;
}): PageInspectionSnapshot {
  const classification = classifyAts(
    input.requestedUrl,
    input.finalUrl,
    input.raw.structuralEvidence,
  );
  const fields = input.raw.fields
    .slice(0, INSPECTION_LIMITS.maxFields)
    .map((field, index) => ({
      inspectionId: `field-${index + 1}`,
      category: field.category,
      ...(field.inputType ? { inputType: truncate(field.inputType, 40) } : {}),
      accessibleName: truncate(
        field.accessibleName,
        INSPECTION_LIMITS.maxLabelLength,
      ),
      required: field.required,
      disabled: field.disabled,
      readOnly: field.readOnly,
      ...(field.autocomplete
        ? { autocomplete: truncate(field.autocomplete, 80) }
        : {}),
    }));
  return {
    requestedUrl: sanitizeInspectionUrl(input.requestedUrl),
    finalUrl: sanitizeInspectionUrl(input.finalUrl),
    title: truncate(input.raw.title, INSPECTION_LIMITS.maxTitleLength),
    inspectedAt: input.inspectedAt,
    navigationOutcome: "loaded",
    ...(input.httpStatus !== undefined ? { httpStatus: input.httpStatus } : {}),
    secure: new URL(input.finalUrl).protocol === "https:",
    formCount: Math.max(0, input.raw.formCount),
    visibleFieldCount: fields.length,
    visibleButtonCount: Math.max(0, input.raw.visibleButtonCount),
    visibleLinkCount: Math.max(0, input.raw.visibleLinkCount),
    headings: input.raw.headings
      .slice(0, INSPECTION_LIMITS.maxHeadings)
      .map((heading) => truncate(heading, INSPECTION_LIMITS.maxLabelLength))
      .filter(Boolean),
    fields,
    probableAts: classification.probableAts,
    atsEvidence: classification.atsEvidence,
    revision: input.revision,
  };
}
