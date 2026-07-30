import { describe, expect, it } from "vitest";
import {
  canGroupComposite,
  classifyApplicationElement,
  classifyRequirement,
  deriveQuestionCardinality,
  detectRepeatableCollections,
  evaluateApplicationVisibility,
  inferSemanticPart,
} from "../src/application-page-extraction";
import type {
  RawApplicationControl,
  RawApplicationRepeatableCollection,
} from "../src/application-model";

const control = (
  overrides: Partial<RawApplicationControl> = {},
): RawApplicationControl => ({
  controlType: "text",
  accessibleName: "Field",
  disabled: false,
  readOnly: false,
  autocomplete: null,
  options: [],
  ...overrides,
});

describe("generic V2 extraction rules", () => {
  it("classifies native and ARIA answer controls while separating actions", () => {
    expect(
      classifyApplicationElement({ kind: "input", nativeInputType: "text" })
        .purpose,
    ).toBe("answer-control");
    expect(
      classifyApplicationElement({ kind: "generic", role: "combobox" }).purpose,
    ).toBe("answer-control");
    expect(
      classifyApplicationElement({ kind: "button", actionText: "Continue" })
        .purpose,
    ).toBe("application-action");
  });
  it("recognizes only a semantically paired button proxy", () => {
    expect(
      classifyApplicationElement({
        kind: "button",
        role: "button",
        ariaHasPopup: "listbox",
        hasControlledOptions: true,
      }).purpose,
    ).toBe("answer-control");
    expect(
      classifyApplicationElement({
        kind: "button",
        role: "button",
        ariaHasPopup: "listbox",
        hasControlledOptions: false,
      }).purpose,
    ).toBe("application-action");
  });
  it("handles visibility and hidden backing proxies conservatively", () => {
    expect(
      evaluateApplicationVisibility({ own: { displayNone: true } }),
    ).toMatchObject({ visible: false, reason: "display-none" });
    expect(
      evaluateApplicationVisibility({
        opacityZero: true,
        associatedRepresentations: [
          { visible: true, humanFacing: true, operable: true },
        ],
      }),
    ).toMatchObject({ visible: true, representedByProxy: true });
    expect(
      evaluateApplicationVisibility({
        zeroSize: true,
        nonHumanEvidence: ["robot-or-honeypot-language"],
      }).visible,
    ).toBe(false);
  });
  it.each([
    [{ nativeRequired: true }, "required", "native-required"],
    [{ ariaRequired: true }, "required", "aria-required"],
    [{ groupRequired: true }, "required", "group-required"],
    [{ visibleRequiredText: true }, "required", "visible-required-text"],
    [
      { visibleAssociatedAsterisk: true },
      "required",
      "visible-required-marker",
    ],
    [{ explicitOptionalText: true }, "optional", "explicit-optional-text"],
    [{ workdayRequiredMarker: true }, "required", "workday-required-marker"],
    [
      { workdayRequiredMetadata: true },
      "required",
      "workday-required-metadata",
    ],
    [
      { workdayOptionalMetadata: true },
      "optional",
      "workday-optional-metadata",
    ],
    [{}, "unspecified", undefined],
  ] as const)("classifies requirement evidence %#", (facts, state, rule) => {
    const result = classifyRequirement(facts);
    expect(result.state).toBe(state);
    if (rule)
      expect(result.evidence.some((item) => item.ruleId === rule)).toBe(true);
  });
  it("preserves conflicting evidence and emits a fixed conflict diagnostic", () => {
    const result = classifyRequirement({
      nativeRequired: true,
      explicitOptionalText: true,
    });
    expect(result.state).toBe("unspecified");
    expect(result.evidence.map((item) => item.ruleId)).toEqual([
      "native-required",
      "explicit-optional-text",
      "requirement-conflict",
    ]);
  });
  it("does not infer requirement from an unassociated decorative marker", () =>
    expect(classifyRequirement({}).state).toBe("unspecified"));
  it.each([
    ["Month", null, null, "month"],
    ["Field", "bday-day", null, "day"],
    ["Field", null, "dateSectionYear-input", "year"],
    ["Country code", null, null, "country-code"],
    ["Family name", null, null, "family-name"],
  ] as const)(
    "infers semantic part %s",
    (label, autocomplete, marker, expected) =>
      expect(inferSemanticPart(label, autocomplete, marker)).toBe(expected),
  );
  it("groups only complete, unique semantic parts", () => {
    expect(
      canGroupComposite([
        control({ semanticPart: "month" }),
        control({ semanticPart: "year" }),
      ]),
    ).toBe(true);
    expect(
      canGroupComposite([
        control({ semanticPart: "month" }),
        control({ semanticPart: null }),
      ]),
    ).toBe(false);
    expect(
      canGroupComposite([
        control({ semanticPart: "month" }),
        control({ semanticPart: "month" }),
      ]),
    ).toBe(false);
  });
  it("derives choice cardinality conservatively", () => {
    expect(
      deriveQuestionCardinality([control({ choiceCardinality: "single" })]),
    ).toBe("single");
    expect(
      deriveQuestionCardinality([
        control({ choiceCardinality: "single" }),
        control({ choiceCardinality: "multiple" }),
      ]),
    ).toBe("unknown");
    expect(deriveQuestionCardinality([control()])).toBeNull();
  });
  it("requires explicit repeat evidence", () => {
    const base: RawApplicationRepeatableCollection = {
      label: "Experience",
      records: [{ label: "One", questions: [] }],
      hasAddAction: false,
      structureEvidence: [],
    };
    expect(detectRepeatableCollections([base])).toEqual([]);
    expect(
      detectRepeatableCollections([{ ...base, hasAddAction: true }]),
    ).toHaveLength(1);
    expect(
      detectRepeatableCollections([
        {
          ...base,
          records: [...base.records, { label: "Two", questions: [] }],
        },
      ]),
    ).toHaveLength(1);
  });
});
