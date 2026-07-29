import { describe, expect, it } from "vitest";
import { normalizeBuildCommit } from "../build-metadata";

describe("desktop build metadata", () => {
  it("accepts only bounded hexadecimal short commit identifiers", () => {
    expect(normalizeBuildCommit("ABCDEF1")).toBe("abcdef1");
    expect(normalizeBuildCommit(" 499F8CF76E9A ")).toBe("499f8cf76e9a");
    expect(normalizeBuildCommit("abcdef")).toBe("unknown");
    expect(normalizeBuildCommit("abcdef1234567")).toBe("unknown");
    expect(normalizeBuildCommit("main")).toBe("unknown");
    expect(normalizeBuildCommit("abcdef1\n/root/repository")).toBe("unknown");
    expect(normalizeBuildCommit(undefined)).toBe("unknown");
  });
});
