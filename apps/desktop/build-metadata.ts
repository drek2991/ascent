import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHORT_COMMIT_PATTERN = /^[0-9a-fA-F]{7,12}$/;
const GIT_TIMEOUT_MS = 2_000;

export function normalizeBuildCommit(value: unknown) {
  if (typeof value !== "string") return "unknown";
  const normalized = value.trim();
  return SHORT_COMMIT_PATTERN.test(normalized)
    ? normalized.toLowerCase()
    : "unknown";
}

export function readBuildCommit() {
  const repositoryRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );

  try {
    return normalizeBuildCommit(
      execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
        cwd: repositoryRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: GIT_TIMEOUT_MS,
      }),
    );
  } catch {
    return "unknown";
  }
}
