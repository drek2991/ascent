import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packageJsonPath = fileURLToPath(
  new URL("../package.json", import.meta.url),
);

describe("automation worker package boundary", () => {
  it("uses playwright-core without bundled browser downloads", async () => {
    const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
    };

    expect(packageJson.dependencies?.["playwright-core"]).toBe("1.61.1");
    expect(packageJson.dependencies).not.toHaveProperty("playwright");
    expect(packageJson.dependencies).not.toHaveProperty("puppeteer");
    expect(packageJson.optionalDependencies).toBeUndefined();
  });
});
