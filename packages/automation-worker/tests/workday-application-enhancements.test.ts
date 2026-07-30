import { describe, expect, it } from "vitest";
import {
  enhanceApplicationFrames,
  type RawApplicationFrame,
} from "../src/application-model";
import {
  enhanceWorkdayAction,
  enhanceWorkdayControl,
  isAllowedWorkdayMarker,
} from "../src/workday-application-enhancements";

const control = {
  controlType: "combobox" as const,
  accessibleName: "Degree",
  disabled: false,
  readOnly: false,
  autocomplete: null,
  options: [],
  atsMarker: "selectWidget",
};

describe("Workday application enhancements", () => {
  it("uses an exact marker allowlist", () => {
    expect(isAllowedWorkdayMarker("formField")).toBe(true);
    expect(isAllowedWorkdayMarker("dateSectionYear-input")).toBe(true);
    expect(isAllowedWorkdayMarker("formFieldUnexpected")).toBe(false);
  });
  it("annotates exact select and date markers with fixed evidence", () => {
    expect(enhanceWorkdayControl(control)).toMatchObject({
      interactionMode: "button-proxy",
      structureEvidence: [
        { ruleId: "workday-select-widget", source: "workday" },
      ],
    });
    expect(
      enhanceWorkdayControl({
        ...control,
        atsMarker: "dateSectionYear-input",
        accessibleName: "Year",
      }),
    ).toMatchObject({ semanticPart: "year" });
  });
  it("links only exact add/remove markers", () => {
    expect(
      enhanceWorkdayAction({
        formIndex: 0,
        label: "Add",
        disabled: false,
        atsMarker: "addAnotherButton",
      }).actionKind,
    ).toBe("add-record");
    expect(
      enhanceWorkdayAction({
        formIndex: 0,
        label: "Remove",
        disabled: false,
        atsMarker: "removeButton",
      }).actionKind,
    ).toBe("remove-record");
  });
  it("activates enhancement only for an authorized Workday classification", () => {
    const frame: RawApplicationFrame = {
      parentIndex: null,
      title: "Application",
      url: "https://jobs.example.test",
      sameOrigin: true,
      accessible: true,
      content: {
        title: "Application",
        forms: [
          {
            accessibleName: "",
            sections: [
              {
                title: "Education",
                description: null,
                atsMarker: "formField",
                questions: [
                  { label: "Degree", description: null, controls: [control] },
                ],
              },
            ],
          },
        ],
        actions: [],
        messages: [],
      },
    };
    expect(
      enhanceApplicationFrames([frame], "unknown")[0]!.content!.forms[0]!
        .sections[0]!.questions[0]!.controls[0]!.interactionMode,
    ).toBeUndefined();
    expect(
      enhanceApplicationFrames([frame], "workday")[0]!.content!.forms[0]!
        .sections[0]!.questions[0]!.controls[0]!.interactionMode,
    ).toBe("button-proxy");
  });
});
