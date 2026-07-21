import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packageJsonPath = fileURLToPath(
  new URL("../package.json", import.meta.url),
);

describe("automation worker package boundary", () => {
  it("does not declare Playwright or browser dependencies", async () => {
    const packageJson = JSON.parse(
      await readFile(packageJsonPath, "utf8"),
    ) as Record<string, unknown>;
    const dependencyText = JSON.stringify({
      dependencies: packageJson.dependencies,
      devDependencies: packageJson.devDependencies,
      optionalDependencies: packageJson.optionalDependencies,
    }).toLowerCase();

    expect(dependencyText).not.toContain("playwright");
    expect(dependencyText).not.toContain("chromium");
  });
});
