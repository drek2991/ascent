import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUTOMATION_WORKER_STATUS } from "../src";

const packageJsonPath = fileURLToPath(
  new URL("../package.json", import.meta.url),
);

describe("automation worker boundary", () => {
  it("remains an explicit unimplemented placeholder", () => {
    expect(AUTOMATION_WORKER_STATUS).toBe("not-implemented");
  });

  it("does not declare Playwright", async () => {
    const packageJson = JSON.parse(
      await readFile(packageJsonPath, "utf8"),
    ) as Record<string, unknown>;
    const dependencyText = JSON.stringify({
      dependencies: packageJson.dependencies,
      devDependencies: packageJson.devDependencies,
      optionalDependencies: packageJson.optionalDependencies,
    });

    expect(dependencyText.toLowerCase()).not.toContain("playwright");
  });
});
