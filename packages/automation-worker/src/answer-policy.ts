import type {
  ApplicationAnswerPolicyClassificationV2,
  ApplicationAnswerPolicyEvidenceCategory,
  ApplicationAnswerPolicyRuleId,
  ApplicationControlType,
  ApplicationEvidenceSource,
} from "@ascent/shared";

export interface AnswerPolicyFacts {
  label: string;
  accessibleNames: string[];
  autocompletes: Array<string | null>;
  controlTypes: ApplicationControlType[];
  source?: ApplicationEvidenceSource;
}

type Rule = {
  policy: ApplicationAnswerPolicyClassificationV2["policy"];
  ruleId: ApplicationAnswerPolicyRuleId;
  category: ApplicationAnswerPolicyEvidenceCategory;
  pattern: RegExp;
};

const PROHIBITED: Rule[] = [
  {
    policy: "prohibited",
    ruleId: "protected-social-security",
    category: "label",
    pattern: /\b(ssn|social security)\b/,
  },
  {
    policy: "prohibited",
    ruleId: "protected-national-identification",
    category: "label",
    pattern: /\b(national identification|national identity|national id)\b/,
  },
  {
    policy: "prohibited",
    ruleId: "protected-taxpayer-identification",
    category: "label",
    pattern: /\b(taxpayer identification|taxpayer id|tax id)\b/,
  },
];
const EXPLICIT: Rule[] = [
  {
    policy: "explicit-answer-only",
    ruleId: "explicit-demographic",
    category: "label",
    pattern: /\b(gender|sex|race|ethnic|hispanic|latino)\b/,
  },
  {
    policy: "explicit-answer-only",
    ruleId: "explicit-veteran",
    category: "label",
    pattern: /\bveteran\b/,
  },
  {
    policy: "explicit-answer-only",
    ruleId: "explicit-disability",
    category: "label",
    pattern: /\bdisability|disabled individual\b/,
  },
  {
    policy: "explicit-answer-only",
    ruleId: "explicit-relationship",
    category: "label",
    pattern:
      /\b(family relationship|related to|conflict of interest|personal relationship)\b/,
  },
];
const CONFIRMED: Rule[] = [
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-work-authorization",
    category: "label",
    pattern: /\b(authorized|authorization)\b.*\bwork\b|\bwork authorization\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-sponsorship",
    category: "label",
    pattern: /\bsponsor|sponsorship\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-government-employment",
    category: "label",
    pattern: /\bgovernment\b.*\b(employ(?:ment|ed|er)?|work(?:ed|ing)?)\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-prior-company-employment",
    category: "label",
    pattern: /\b(previous|prior|formerly)\b.*\b(employ|work)\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-employee-status",
    category: "label",
    pattern: /\bcurrent employee|existing employee\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-citizenship-screening",
    category: "label",
    pattern: /\bcitizen|permanent resident|residency status\b/,
  },
  {
    policy: "confirmed-fact-only",
    ruleId: "confirmed-non-compete",
    category: "label",
    pattern: /\bnon.?compete|restrictive covenant\b/,
  },
];
const PROFILE: Rule[] = [
  {
    policy: "deterministic-profile",
    ruleId: "profile-name",
    category: "label",
    pattern:
      /\b(name|given name|first name|middle name|last name|family name)\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-contact",
    category: "label",
    pattern: /\b(email|phone|telephone)\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-address",
    category: "label",
    pattern: /\b(address|city|state|province|postal|zip|country)\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-education",
    category: "label",
    pattern: /\b(education|school|university|degree|field of study)\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-employment",
    category: "label",
    pattern: /\b(employment history|work experience|job title|employer)\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-language",
    category: "label",
    pattern: /\blanguage|proficiency\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-linkedin",
    category: "label",
    pattern: /\blinkedin\b/,
  },
  {
    policy: "deterministic-profile",
    ruleId: "profile-availability",
    category: "label",
    pattern: /\bavailability|available start|notice period\b/,
  },
];

function evidence(rule: Rule, source: ApplicationEvidenceSource) {
  return { ruleId: rule.ruleId, category: rule.category, source };
}

export function classifyAnswerPolicy(
  facts: AnswerPolicyFacts,
): ApplicationAnswerPolicyClassificationV2 {
  const source = facts.source ?? "generic";
  const text = [
    facts.label,
    ...facts.accessibleNames,
    ...facts.autocompletes.map((item) => item ?? ""),
  ]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");

  for (const rule of PROHIBITED)
    if (rule.pattern.test(text))
      return { policy: rule.policy, evidence: [evidence(rule, source)] };
  if (facts.controlTypes.includes("password")) {
    return {
      policy: "manual-only",
      evidence: [
        { ruleId: "manual-password", category: "control-type", source },
      ],
    };
  }
  if (
    /\b(captcha|mfa|multi factor|one time code|authentication challenge)\b/.test(
      text,
    )
  ) {
    return {
      policy: "manual-only",
      evidence: [
        {
          ruleId: "manual-authentication-challenge",
          category: "label",
          source,
        },
      ],
    };
  }
  if (
    facts.controlTypes.includes("file") &&
    /\b(secure|identity|identification|credential)\b/.test(text)
  ) {
    return {
      policy: "manual-only",
      evidence: [
        { ruleId: "manual-secure-upload", category: "control-type", source },
      ],
    };
  }
  for (const rules of [EXPLICIT, CONFIRMED, PROFILE]) {
    const matches = rules.filter((rule) => rule.pattern.test(text));
    const policies = new Set(matches.map((rule) => rule.policy));
    if (policies.size > 1) {
      return {
        policy: "unclassified",
        evidence: [{ ruleId: "policy-conflict", category: "label", source }],
      };
    }
    if (matches[0])
      return {
        policy: matches[0].policy,
        evidence: matches.map((rule) => evidence(rule, source)).slice(0, 8),
      };
  }
  return { policy: "unclassified", evidence: [] };
}
