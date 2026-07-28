import { describe, expect, it } from "vitest";
import {
  classifyApplicationElement,
  classifyGenericApplicationAction,
  evaluateApplicationPageReadiness,
  evaluateApplicationVisibility,
  isAnswerBearingControl,
  isApplicationAction,
  isGenericApplicationContext,
  type ApplicationElementFacts,
  type ApplicationVisibilityFacts,
  type GenericApplicationContextFacts,
} from "../src/application-page-extraction";

const applicationContext: GenericApplicationContextFacts = {
  semanticContainers: ["main", "form"],
  associatedWithApplicationStructure: true,
};

function element(
  overrides: Partial<ApplicationElementFacts> = {},
): ApplicationElementFacts {
  return {
    kind: "input",
    nativeInputType: "text",
    role: null,
    actionText: null,
    context: applicationContext,
    visibility: {},
    ...overrides,
  };
}

describe("generic application-page extraction policy", () => {
  it("user case 7: separates native and operative actions from answer-bearing controls", () => {
    const actions = [
      element({ kind: "button", nativeInputType: null, actionText: "Next" }),
      ...["button", "submit", "reset", "image"].map((nativeInputType) =>
        element({ nativeInputType, actionText: "Continue" }),
      ),
      element({ kind: "generic", role: "button", actionText: "Save" }),
    ];

    expect(
      actions.every((candidate) => !isAnswerBearingControl(candidate)),
    ).toBe(true);
    expect(actions.every(isApplicationAction)).toBe(true);
    expect(actions.map(classifyApplicationElement)).toEqual(
      actions.map((candidate) =>
        expect.objectContaining({
          purpose: "application-action",
          actionType: classifyGenericApplicationAction(
            candidate.actionText ?? "",
          ),
        }),
      ),
    );
  });

  it("user case 8: treats application action links as actions, not questions", () => {
    const actionLink = element({
      kind: "link",
      nativeInputType: null,
      role: "link",
      hasHref: true,
      actionText: "Review answers",
    });
    const unrelatedLink = element({
      kind: "link",
      nativeInputType: null,
      role: "link",
      hasHref: true,
      actionText: "Company information",
    });

    expect(classifyApplicationElement(actionLink)).toMatchObject({
      purpose: "application-action",
      actionType: "review",
    });
    expect(isAnswerBearingControl(actionLink)).toBe(false);
    expect(classifyApplicationElement(unrelatedLink).purpose).toBe("other");
  });

  it("user case 9: preserves checkbox, radio, textbox, combobox, file, and rich-text answers", () => {
    const answers = [
      element({ nativeInputType: "checkbox" }),
      element({ nativeInputType: "radio" }),
      element({ kind: "generic", nativeInputType: null, role: "textbox" }),
      element({ kind: "generic", nativeInputType: null, role: "combobox" }),
      element({ nativeInputType: "file" }),
      element({
        kind: "generic",
        nativeInputType: null,
        role: null,
        contentEditable: true,
      }),
    ];

    expect(answers.every(isAnswerBearingControl)).toBe(true);
    expect(
      answers.map((candidate) => classifyApplicationElement(candidate).purpose),
    ).toEqual(Array.from({ length: answers.length }, () => "answer-control"));
  });

  it("user case 10: excludes navigation and page-header/footer landmark contexts", () => {
    for (const semanticContainer of [
      "nav",
      "navigation",
      "header",
      "banner",
      "footer",
      "contentinfo",
    ]) {
      const candidate = element({
        context: {
          semanticContainers: [semanticContainer, "form"],
          associatedWithApplicationStructure: true,
        },
      });
      expect(isGenericApplicationContext(candidate.context)).toBe(false);
      expect(classifyApplicationElement(candidate).purpose).toBe(
        "excluded-context",
      );
    }
  });

  it("user case 11: conservatively excludes cookie, privacy, and consent chrome", () => {
    for (const pageChrome of ["cookie", "privacy", "consent"] as const) {
      const candidate = element({
        kind: "button",
        nativeInputType: null,
        actionText: "Continue",
        context: {
          pageChrome: [pageChrome],
          associatedWithApplicationStructure: false,
        },
      });
      expect(classifyApplicationElement(candidate).purpose).toBe(
        "excluded-context",
      );
    }
  });

  it("user case 12: derives readiness only from filtered application questions and actions", () => {
    const cookieContinue = element({
      kind: "button",
      nativeInputType: null,
      actionText: "Continue",
      context: { pageChrome: ["cookie"] },
    });
    const navigationSearch = element({
      role: "textbox",
      context: {
        semanticContainers: ["navigation"],
        globalUtility: "search",
      },
    });
    const globalSignIn = element({
      kind: "button",
      nativeInputType: null,
      actionText: "Sign in",
      context: {
        semanticContainers: ["main"],
        globalUtility: "authentication",
        associatedWithApplicationStructure: false,
      },
    });
    const globalSearch = element({
      kind: "button",
      nativeInputType: null,
      actionText: "Search",
      context: {
        semanticContainers: ["main"],
        globalUtility: "search",
        associatedWithApplicationStructure: false,
      },
    });
    const nonApplicationCandidates = [
      cookieContinue,
      navigationSearch,
      globalSignIn,
      globalSearch,
    ];

    expect(
      evaluateApplicationPageReadiness({
        candidates: nonApplicationCandidates,
      }),
    ).toEqual({
      ready: false,
      questionControlCount: 0,
      applicationActionCount: 0,
    });

    expect(
      evaluateApplicationPageReadiness({
        candidates: [
          ...nonApplicationCandidates,
          element({ nativeInputType: "checkbox" }),
          element({
            kind: "button",
            nativeInputType: null,
            actionText: "Save and continue",
          }),
        ],
      }),
    ).toEqual({
      ready: true,
      questionControlCount: 1,
      applicationActionCount: 1,
    });
  });

  it("user case 13: rejects own or ancestor hard-hidden states", () => {
    const states: Array<{
      facts: ApplicationVisibilityFacts;
      reason: string;
    }> = [
      { facts: { own: { hidden: true } }, reason: "hidden" },
      {
        facts: { ancestors: [{ ariaHidden: true }] },
        reason: "aria-hidden",
      },
      { facts: { own: { inert: true } }, reason: "inert" },
      {
        facts: { ancestors: [{ displayNone: true }] },
        reason: "display-none",
      },
      {
        facts: { own: { visibilityHiddenOrCollapse: true } },
        reason: "visibility-hidden-or-collapse",
      },
      {
        facts: { ancestors: [{ contentVisibilityHidden: true }] },
        reason: "content-visibility-hidden",
      },
    ];

    for (const state of states) {
      expect(evaluateApplicationVisibility(state.facts)).toEqual({
        visible: false,
        representedByProxy: false,
        reason: state.reason,
      });
    }
  });

  it("user case 14: preserves structurally hidden controls with credible visible proxies", () => {
    for (const structuralFacts of [
      { opacityZero: true },
      { zeroSize: true },
      { fullyClipped: true },
      { offCanvas: true },
    ]) {
      expect(
        evaluateApplicationVisibility({
          ...structuralFacts,
          associatedRepresentations: [
            {
              visible: true,
              humanFacing: true,
              operable: true,
            },
          ],
          nonHumanEvidence: ["not-user-operable"],
        }),
      ).toEqual({
        visible: true,
        representedByProxy: true,
        reason: "visible",
      });
    }

    expect(
      isAnswerBearingControl(
        element({
          nativeInputType: "checkbox",
          visibility: {
            opacityZero: true,
            associatedRepresentations: [
              {
                visible: true,
                humanFacing: true,
                operable: true,
              },
            ],
          },
        }),
      ),
    ).toBe(true);
  });

  it("excludes the live collapsed clip-region structure without relying on wording", () => {
    const liveStructure: ApplicationVisibilityFacts = {
      zeroSize: false,
      fullyClipped: false,
      collapsedClipRegion: true,
      associatedRepresentations: [
        {
          visible: false,
          humanFacing: false,
          operable: true,
        },
      ],
    };

    expect(evaluateApplicationVisibility(liveStructure)).toEqual({
      visible: false,
      representedByProxy: false,
      reason: "collapsed-clip-region",
    });
    expect(isAnswerBearingControl(element({ visibility: liveStructure }))).toBe(
      false,
    );
    expect(
      evaluateApplicationVisibility({
        ...liveStructure,
        associatedRepresentations: [
          {
            visible: true,
            humanFacing: true,
            operable: true,
          },
        ],
      }),
    ).toEqual({
      visible: true,
      representedByProxy: true,
      reason: "visible",
    });
  });

  it("user case 15: excludes suspicious structure only with combined nonhuman evidence", () => {
    expect(
      evaluateApplicationVisibility({
        zeroSize: true,
        fullyClipped: true,
        associatedRepresentations: [],
        nonHumanEvidence: ["automation-only", "not-user-operable"],
      }),
    ).toEqual({
      visible: false,
      representedByProxy: false,
      reason: "structural-and-nonhuman",
    });

    expect(
      evaluateApplicationVisibility({
        zeroSize: true,
        associatedRepresentations: [
          {
            visible: true,
            humanFacing: true,
            operable: false,
          },
        ],
        nonHumanEvidence: ["not-user-operable"],
      }).visible,
    ).toBe(false);
  });

  it("user case 16: never excludes from robot or honeypot wording alone", () => {
    expect(
      evaluateApplicationVisibility({
        nonHumanEvidence: ["robot-or-honeypot-language"],
      }),
    ).toEqual({
      visible: true,
      representedByProxy: false,
      reason: "visible",
    });
    expect(
      isAnswerBearingControl(
        element({
          visibility: {
            nonHumanEvidence: ["robot-or-honeypot-language"],
          },
        }),
      ),
    ).toBe(true);
  });

  it("user case 17: preserves normal-flow controls below the viewport", () => {
    expect(
      evaluateApplicationVisibility({
        offCanvas: true,
        normalFlowBelowFold: true,
        associatedRepresentations: [],
        nonHumanEvidence: ["not-user-operable"],
      }),
    ).toEqual({
      visible: true,
      representedByProxy: false,
      reason: "visible",
    });
  });

  it("uses deterministic privacy-safe facts without values or DOM resolution data", () => {
    const facts = element({
      nativeInputType: "file",
      context: applicationContext,
      visibility: {
        zeroSize: true,
        associatedRepresentations: [
          {
            kind: "custom-control",
            visible: true,
            humanFacing: true,
            operable: true,
          },
        ],
      },
    });

    expect(classifyApplicationElement(facts)).toEqual(
      classifyApplicationElement(structuredClone(facts)),
    );
    const serialized = JSON.stringify(facts);
    for (const prohibitedProperty of [
      "value",
      "selector",
      "rawId",
      "domId",
      "content",
      "password",
      "credential",
      "sensitive",
    ]) {
      expect(serialized).not.toContain(`"${prohibitedProperty}"`);
    }
  });

  it.each([
    ["Next", "continue"],
    ["Save", "save"],
    ["Save & continue", "save-and-continue"],
    ["Previous", "back"],
    ["Review answers", "review"],
    ["Submit", "submit"],
    ["Cancel", "cancel"],
    ["Add another", "add-another"],
    ["Remove entry", "remove"],
    ["Upload resume", "upload"],
    ["Sign in", "sign-in"],
    ["Create account", "create-account"],
    ["Custom action", "unknown"],
  ] as const)(
    "aligns generic action %s with %s vocabulary",
    (text, expected) => {
      expect(classifyGenericApplicationAction(text)).toBe(expected);
    },
  );
});
