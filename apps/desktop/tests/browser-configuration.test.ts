import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getAscentBrowserProfilePath,
  getGoogleChromeExecutablePath,
} from "../src/main/browser-configuration";

describe("trusted browser configuration", () => {
  it("derives the persistent profile under Electron application data", () => {
    expect(
      getAscentBrowserProfilePath(
        "/Users/example/Library/Application Support/Ascent",
      ),
    ).toBe(
      path.join(
        "/Users/example/Library/Application Support/Ascent",
        "browser-profiles",
        "primary",
      ),
    );
  });

  it("selects installed branded Google Chrome on macOS", () => {
    expect(getGoogleChromeExecutablePath("darwin")).toBe(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    );
  });
});
