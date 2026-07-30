import { describe, expect, it } from "vitest";
import {
  ApplicationViewIdentityStore,
  sanitizeIdentityStaticText,
  signatureForProjection,
} from "../src/application-view-identity";
import { reduceApplicationViewMutationRecords } from "../src/application-dom-observation";

describe("application view identity", () => {
  it("sanitizes only static schema text", () => {
    expect(
      sanitizeIdentityStaticText({
        text: "Work Experience",
        staticPrompt: true,
      }),
    ).toMatch(/^[a-f0-9]{24}$/);
    for (const text of [
      "person@example.test",
      "+1 555 010 2000",
      "/Users/example/resume.pdf",
      "https://example.test/?token=x",
      "123-45-6789",
    ])
      expect(
        sanitizeIdentityStaticText({ text, staticPrompt: true }),
      ).toBeNull();
    expect(
      sanitizeIdentityStaticText({
        text: "Review",
        staticPrompt: true,
        reviewOwned: true,
      }),
    ).toBeNull();
    expect(
      sanitizeIdentityStaticText({
        text: "Record",
        staticPrompt: true,
        recordSummaryOwned: true,
      }),
    ).toBeNull();
  });
  it("reuses one opaque view ID only for a reliable matching signature", () => {
    const store = new ApplicationViewIdentityStore();
    const first = store.resolve("page-1", "signature-a");
    const same = store.resolve("page-1", "signature-a");
    const changed = store.resolve("page-1", "signature-b");
    expect(same.applicationViewId).toBe(first.applicationViewId);
    expect(changed.applicationViewId).not.toBe(first.applicationViewId);
    expect(changed.reliability).toBe("reliable");
  });
  it("rotates uncertain identities and clears on new lifecycle", () => {
    const store = new ApplicationViewIdentityStore();
    const first = store.resolve("page-1", null);
    const second = store.resolve("page-1", null);
    expect(second.applicationViewId).not.toBe(first.applicationViewId);
    expect(second.reliability).toBe("uncertain");
    store.clear();
    expect(store.resolve("page-1", "signature").applicationViewId).not.toBe(
      first.applicationViewId,
    );
  });
  it("rejects unreliable or oversized projections", () => {
    const projection = {
      reliable: false,
      purpose: "unknown",
      atsRuleIds: [],
      activeStepRuleIds: [],
      frames: [],
      sections: [],
      collections: [],
      records: [],
      questions: [],
      actionKinds: [],
    };
    expect(signatureForProjection(projection)).toBeNull();
  });
  it("filters value-only observer mutations and bounds callbacks", () => {
    expect(
      reduceApplicationViewMutationRecords([
        { type: "attributes", attributeName: "value" },
        { type: "attributes", attributeName: "aria-invalid" },
      ]),
    ).toBe("none");
    expect(
      reduceApplicationViewMutationRecords([
        { type: "attributes", attributeName: "aria-label" },
      ]),
    ).toBe("identity-relevant");
    expect(
      reduceApplicationViewMutationRecords(
        Array.from({ length: 251 }, () => ({
          type: "childList" as const,
          addedNodes: 1,
        })),
      ),
    ).toBe("uncertain");
  });
});
