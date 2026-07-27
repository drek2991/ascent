import { EventEmitter } from "node:events";
import type {
  BrowserContext,
  Download,
  Page,
  Request,
  Response,
  Route,
} from "playwright-core";
import { describe, expect, it, vi } from "vitest";
import { PlaywrightChromeAdapter } from "../src/browser";
import type { RawInspectionData } from "../src/inspection";

class FakePage extends EventEmitter {
  closed = false;
  currentUrl = "about:blank";
  routeHandler: ((route: Route, request: Request) => Promise<void>) | undefined;
  serverAddress = "8.8.8.8";
  redirectUrl: string | undefined;
  route = vi.fn(async (_pattern, handler) => {
    this.routeHandler = handler;
  });
  goto = vi.fn(async (url: string) => {
    const destination = this.redirectUrl ?? url;
    if (this.routeHandler) {
      const continueRequest = vi.fn(async () => undefined);
      const abortRequest = vi.fn(async () => undefined);
      await this.routeHandler(
        {
          continue: continueRequest,
          abort: abortRequest,
        } as unknown as Route,
        {
          isNavigationRequest: () => true,
          frame: () => this.mainFrame(),
          url: () => destination,
        } as unknown as Request,
      );
      if (abortRequest.mock.calls.length > 0) {
        const error = new Error("net::ERR_BLOCKED_BY_CLIENT");
        error.name = "Error";
        throw error;
      }
    }
    this.currentUrl = destination;
    return {
      status: () => 200,
      serverAddr: async () => ({
        ipAddress: this.serverAddress,
        port: 443,
      }),
    } as Response;
  });
  evaluate = vi.fn(async (): Promise<RawInspectionData> => ({
    title: "Example Domain",
    formCount: 0,
    visibleButtonCount: 0,
    visibleLinkCount: 1,
    headings: ["Example Domain"],
    fields: [],
    structuralEvidence: [],
  }));
  isClosed() {
    return this.closed;
  }
  mainFrame() {
    return this;
  }
  url() {
    return this.currentUrl;
  }
  close = vi.fn(async () => {
    this.closed = true;
  });
}

class FakeContext extends EventEmitter {
  page = new FakePage();
  pages() {
    return [this.page as unknown as Page];
  }
  newPage = vi.fn(async () => this.page as unknown as Page);
  close = vi.fn(async () => {
    this.emit("close");
  });
}

function createAdapter(context = new FakeContext()) {
  const accessPath = vi.fn(async () => undefined);
  const createDirectory = vi.fn(async () => undefined);
  const launchPersistentContext = vi.fn(
    async () => context as unknown as BrowserContext,
  );
  const resolveHostname = vi.fn(async () => [
    { address: "8.8.8.8", family: 4 as const },
  ]);
  const adapter = new PlaywrightChromeAdapter({
    accessPath,
    createDirectory,
    launchPersistentContext,
    now: () => "2026-07-21T12:00:00.000Z",
    resolveHostname,
  });
  return {
    adapter,
    context,
    accessPath,
    createDirectory,
    launchPersistentContext,
    resolveHostname,
  };
}

describe("Playwright Chrome adapter", () => {
  it("launches branded Chrome persistently with trusted configuration", async () => {
    const { adapter, createDirectory, launchPersistentContext } =
      createAdapter();

    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    });

    expect(createDirectory).toHaveBeenCalledWith("/trusted/ascent-profile", {
      recursive: true,
    });
    expect(launchPersistentContext).toHaveBeenCalledWith(
      "/trusted/ascent-profile",
      expect.objectContaining({
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless: false,
        acceptDownloads: false,
      }),
    );
    expect(adapter.getStatus(2)).toEqual({
      lifecycleState: "ready",
      contextActive: true,
      pageAvailable: true,
      revision: 2,
    });
  });

  it("returns a structured Chrome-not-installed error", async () => {
    const { adapter, accessPath, launchPersistentContext } = createAdapter();
    accessPath.mockRejectedValueOnce(new Error("missing"));

    await expect(
      adapter.launch({
        profilePath: "/trusted/ascent-profile",
        chromeExecutablePath: "/missing/google-chrome",
      }),
    ).rejects.toEqual({
      code: "CHROME_NOT_INSTALLED",
      message: "Google Chrome is not installed in the expected location.",
    });
    expect(launchPersistentContext).not.toHaveBeenCalled();
  });

  it("returns a structured browser launch failure without raw diagnostics", async () => {
    const { adapter, launchPersistentContext } = createAdapter();
    launchPersistentContext.mockRejectedValueOnce(
      new Error("raw secret-bearing launch stack"),
    );

    await expect(
      adapter.launch({
        profilePath: "/trusted/ascent-profile",
        chromeExecutablePath: "/chrome",
      }),
    ).rejects.toEqual({
      code: "BROWSER_LAUNCH_FAILED",
      message: "Google Chrome could not be launched.",
    });
  });

  it("blocks popups and cancels downloads", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    const popup = new FakePage();
    const cancel = vi.fn(async () => undefined);

    context.emit("page", popup as unknown as Page);
    context.page.emit("download", { cancel } as unknown as Download);
    await Promise.resolve();

    expect(popup.close).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("returns a sanitized inspection and preserves the context", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });

    await expect(adapter.inspect("https://example.com", 3)).resolves.toEqual({
      requestedUrl: "https://example.com/",
      finalUrl: "https://example.com/",
      title: "Example Domain",
      inspectedAt: "2026-07-21T12:00:00.000Z",
      navigationOutcome: "loaded",
      httpStatus: 200,
      secure: true,
      formCount: 0,
      visibleFieldCount: 0,
      visibleButtonCount: 0,
      visibleLinkCount: 1,
      headings: ["Example Domain"],
      fields: [],
      probableAts: "unknown",
      atsEvidence: [],
      revision: 3,
    });
    expect(context.page.goto).toHaveBeenCalledWith(
      "https://example.com/",
      expect.objectContaining({ waitUntil: "domcontentloaded" }),
    );
    expect(adapter.getStatus(3).lifecycleState).toBe("ready");
  });

  it("blocks a redirect to a private-resolving hostname before continuing", async () => {
    const { adapter, context, resolveHostname } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    context.page.redirectUrl = "https://internal.example.test/apply";
    resolveHostname.mockImplementation(async (hostname) =>
      hostname === "internal.example.test"
        ? [{ address: "10.0.0.4", family: 4 as const }]
        : [{ address: "8.8.8.8", family: 4 as const }],
    );

    const inspection = adapter.inspect("https://example.com", 3);
    await expect(inspection).rejects.toEqual({
      code: "NON_PUBLIC_NETWORK_DESTINATION",
      message: "This URL does not resolve to a public internet destination.",
    });
    await inspection.catch((error: unknown) => {
      expect(JSON.stringify(error)).not.toContain("10.0.0.4");
    });
  });

  it("rejects a public hostname connected to a private server address", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    context.page.serverAddress = "192.168.1.4";

    await expect(adapter.inspect("https://example.com", 3)).rejects.toEqual({
      code: "NON_PUBLIC_NETWORK_DESTINATION",
      message: "This URL does not resolve to a public internet destination.",
    });
  });

  it("detects unexpected closure and can launch again", async () => {
    const first = new FakeContext();
    const second = new FakeContext();
    const accessPath = vi.fn(async () => undefined);
    const createDirectory = vi.fn(async () => undefined);
    const launchPersistentContext = vi
      .fn()
      .mockResolvedValueOnce(first as unknown as BrowserContext)
      .mockResolvedValueOnce(second as unknown as BrowserContext);
    const adapter = new PlaywrightChromeAdapter({
      accessPath,
      createDirectory,
      launchPersistentContext,
      now: () => "2026-07-21T12:00:00.000Z",
      resolveHostname: async () => [{ address: "8.8.8.8", family: 4 as const }],
    });
    const config = {
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    };

    await adapter.launch(config);
    first.emit("close");
    expect(adapter.getStatus(2)).toMatchObject({
      lifecycleState: "failed",
      contextActive: false,
    });
    await adapter.launch(config);
    expect(adapter.getStatus(3).lifecycleState).toBe("ready");
  });

  it("closes safely when already closed", async () => {
    const { adapter, context } = createAdapter();
    await adapter.close();
    expect(adapter.getStatus(0).lifecycleState).toBe("closed");

    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.close();
    expect(context.close).toHaveBeenCalledOnce();
    expect(adapter.getStatus(2).lifecycleState).toBe("closed");
  });
});
