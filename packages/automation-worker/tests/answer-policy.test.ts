import { describe, expect, it } from "vitest";
import { classifyAnswerPolicy } from "../src/answer-policy";

const classify = (
  label: string,
  controlTypes: Parameters<typeof classifyAnswerPolicy>[0]["controlTypes"] = [
    "text",
  ],
) =>
  classifyAnswerPolicy({
    label,
    accessibleNames: [],
    autocompletes: [],
    controlTypes,
  });

describe("sensitive answer policy", () => {
  it.each([
    ["Social security number", "prohibited", "protected-social-security"],
    [
      "National identification",
      "prohibited",
      "protected-national-identification",
    ],
    ["Password", "manual-only", "manual-password", ["password"]],
    ["CAPTCHA challenge", "manual-only", "manual-authentication-challenge"],
    ["Secure identity upload", "manual-only", "manual-secure-upload", ["file"]],
    ["Disability status", "explicit-answer-only", "explicit-disability"],
    [
      "Conflict of interest relationship",
      "explicit-answer-only",
      "explicit-relationship",
    ],
    [
      "Will you require sponsorship?",
      "confirmed-fact-only",
      "confirmed-sponsorship",
    ],
    [
      "Government employment",
      "confirmed-fact-only",
      "confirmed-government-employment",
    ],
    ["Email address", "deterministic-profile", "profile-contact"],
    ["LinkedIn profile", "deterministic-profile", "profile-linkedin"],
  ] as const)("classifies %s", (label, policy, rule, controls) => {
    const result = classify(
      label,
      (controls ?? ["text"]) as Parameters<
        typeof classifyAnswerPolicy
      >[0]["controlTypes"],
    );
    expect(result.policy).toBe(policy);
    expect(result.evidence.some((item) => item.ruleId === rule)).toBe(true);
    expect(JSON.stringify(result)).not.toContain(label);
  });
  it("uses prohibited precedence over lower-risk labels", () =>
    expect(classify("Social security number for contact profile").policy).toBe(
      "prohibited",
    ));
  it("does not infer nationality policy from indirect résumé or school wording", () =>
    expect(classify("Résumé education summary").policy).not.toBe(
      "confirmed-fact-only",
    ));
  it("returns unclassified without arbitrary evidence", () =>
    expect(classify("Custom company question")).toEqual({
      policy: "unclassified",
      evidence: [],
    }));
});
