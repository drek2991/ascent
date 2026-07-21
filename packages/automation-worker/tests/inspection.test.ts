import { describe, expect, it } from "vitest";
import {
  INSPECTION_LIMITS,
  classifyAts,
  createInspectionSnapshot,
  validateInspectionUrl,
  type RawInspectionData,
} from "../src/inspection";

function raw(overrides: Partial<RawInspectionData> = {}): RawInspectionData {
  return {
    title: "Example",
    formCount: 1,
    visibleButtonCount: 1,
    visibleLinkCount: 2,
    headings: ["Apply"],
    fields: [
      {
        category: "input",
        inputType: "text",
        accessibleName: "Full name",
        required: true,
        disabled: false,
        readOnly: false,
        autocomplete: "name",
      },
    ],
    structuralEvidence: [],
    ...overrides,
  };
}

describe("inspection URL validation", () => {
  it("accepts absolute HTTPS URLs", () => {
    expect(validateInspectionUrl("https://example.com/jobs/1")).toMatchObject({
      ok: true,
    });
  });

  it("allows public HTTP only when explicitly enabled for tests", () => {
    expect(validateInspectionUrl("http://example.com", true)).toMatchObject({
      ok: true,
    });
    expect(validateInspectionUrl("http://example.com")).toEqual({
      ok: false,
      code: "DISALLOWED_URL_SCHEME",
      message: "Only HTTPS application URLs are allowed.",
    });
  });

  it.each([
    "",
    "not a url",
    "https://user:password@example.com",
    `https://example.com/${"a".repeat(INSPECTION_LIMITS.maxUrlLength)}`,
  ])("rejects invalid or credential-bearing URL %s", (url) => {
    expect(validateInspectionUrl(url)).toMatchObject({
      ok: false,
      code: "INVALID_URL",
    });
  });

  it.each([
    "file:///tmp/index.html",
    "javascript:alert(1)",
    "data:text/plain,test",
    "blob:https://example.com/id",
    "about:blank",
    "chrome://settings",
    "chrome-extension://id/page.html",
    "ftp://example.com/file",
  ])("rejects disallowed scheme %s", (url) => {
    expect(validateInspectionUrl(url)).toMatchObject({
      ok: false,
      code: "DISALLOWED_URL_SCHEME",
    });
  });
});

describe("bounded read-only inspection snapshots", () => {
  it("strips query strings and fragments from renderer-facing URLs", () => {
    const snapshot = createInspectionSnapshot({
      requestedUrl: "https://example.com/apply?email=user%40example.com#resume",
      finalUrl: "https://example.com/redirect?token=secret#callback",
      inspectedAt: "2026-07-21T12:00:00.000Z",
      revision: 3,
      raw: raw(),
    });

    expect(snapshot.requestedUrl).toBe("https://example.com/apply");
    expect(snapshot.finalUrl).toBe("https://example.com/redirect");
    expect(JSON.stringify(snapshot)).not.toContain("secret");
    expect(JSON.stringify(snapshot)).not.toContain("user%40example.com");
  });

  it("omits values and hidden controls by construction", () => {
    const snapshot = createInspectionSnapshot({
      requestedUrl: "https://example.com/apply",
      finalUrl: "https://example.com/apply",
      inspectedAt: "2026-07-21T12:00:00.000Z",
      revision: 3,
      raw: raw(),
    });

    expect(snapshot.fields[0]).toEqual({
      inspectionId: "field-1",
      category: "input",
      inputType: "text",
      accessibleName: "Full name",
      required: true,
      disabled: false,
      readOnly: false,
      autocomplete: "name",
    });
    expect(JSON.stringify(snapshot)).not.toContain("value");
    expect(JSON.stringify(snapshot)).not.toContain("password contents");
    expect(snapshot.visibleFieldCount).toBe(1);
  });

  it("applies conservative field, heading, text, URL, and evidence limits", () => {
    const longText = "x".repeat(500);
    const snapshot = createInspectionSnapshot({
      requestedUrl: `https://example.com/${"a".repeat(3_000)}`,
      finalUrl: `https://example.com/${"b".repeat(3_000)}`,
      inspectedAt: "2026-07-21T12:00:00.000Z",
      revision: 3,
      raw: raw({
        title: longText,
        headings: Array.from({ length: 50 }, () => longText),
        fields: Array.from({ length: 150 }, () => ({
          category: "input" as const,
          inputType: longText,
          accessibleName: longText,
          required: false,
          disabled: false,
          readOnly: false,
          autocomplete: longText,
        })),
        structuralEvidence: Array.from(
          { length: 20 },
          (_, index) => `workday marker ${index} ${longText}`,
        ),
      }),
    });

    expect(snapshot.requestedUrl.length).toBeLessThanOrEqual(
      INSPECTION_LIMITS.maxUrlLength,
    );
    expect(snapshot.finalUrl.length).toBeLessThanOrEqual(
      INSPECTION_LIMITS.maxUrlLength,
    );
    expect(snapshot.title.length).toBe(INSPECTION_LIMITS.maxTitleLength);
    expect(snapshot.headings).toHaveLength(INSPECTION_LIMITS.maxHeadings);
    expect(snapshot.fields).toHaveLength(INSPECTION_LIMITS.maxFields);
    expect(snapshot.fields[0]?.accessibleName.length).toBe(
      INSPECTION_LIMITS.maxLabelLength,
    );
    expect(snapshot.atsEvidence.length).toBeLessThanOrEqual(
      INSPECTION_LIMITS.maxEvidence,
    );
  });

  it.each([
    [
      "https://company.wd5.myworkdayjobs.com/job",
      "https://company.wd5.myworkdayjobs.com/job",
      [],
      "workday",
    ],
    [
      "https://boards.greenhouse.io/company/jobs/1",
      "https://boards.greenhouse.io/company/jobs/1",
      [],
      "greenhouse",
    ],
    [
      "https://jobs.example.com/apply",
      "https://jobs.example.com/apply",
      [],
      "unknown",
    ],
    [
      "https://jobs.example.com/apply",
      "https://jobs.example.com/apply",
      ["automation marker submit-button"],
      "unknown",
    ],
  ])("classifies %s as %s", (requestedUrl, finalUrl, evidence, expected) => {
    expect(classifyAts(requestedUrl, finalUrl, evidence)).toMatchObject({
      probableAts: expected,
    });
  });
});
