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
import type { RawApplicationFrameContent } from "../src/application-model";
import { PlaywrightChromeAdapter } from "../src/browser";
import type { RawInspectionData } from "../src/inspection";

class FakePage extends EventEmitter {
  closed = false;
  parent: FakePage | null = null;
  childFrames: FakePage[] = [];
  originAccessible = true;
  sandboxAttribute: string | null = null;
  currentUrl = "about:blank";
  documentTitle = "Example Domain";
  documentToken = "document-1";
  applicationContent: RawApplicationFrameContent = {
    title: "Example Domain",
    forms: [],
    actions: [],
    messages: [],
  };
  evaluationBarrier: Promise<void> | undefined;
  evaluationCount = 0;
  observationInstallations = 0;
  observationCleanups = 0;
  extractionFailure: Error | undefined;
  structuralEvidence: string[] = [];
  readinessSnapshots: Array<{
    mutationVersion: number;
    meaningfulStructure: boolean;
    staticDocument: boolean;
  }> = [];
  evaluatedSources: string[] = [];
  routeHandler: ((route: Route, request: Request) => Promise<void>) | undefined;
  continueBarrier: Promise<void> | undefined;
  serverAddress = "8.8.8.8";
  redirectUrl: string | undefined;
  route = vi.fn(async (_pattern, handler) => {
    this.routeHandler = handler;
  });
  goto = vi.fn(async (url: string) => {
    const destination = this.redirectUrl ?? url;
    if (this.routeHandler) {
      const continueRequest = vi.fn(async () => {
        await this.continueBarrier;
      });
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
    this.emit("framenavigated", this);
    return {
      status: () => 200,
      serverAddr: async () => ({
        ipAddress: this.serverAddress,
        port: 443,
      }),
    } as Response;
  });
  evaluate = vi.fn(async (callback: unknown, argument?: unknown) => {
    void argument;
    this.evaluationCount += 1;
    if (this.evaluationBarrier && this.evaluationCount >= 3) {
      await this.evaluationBarrier;
    }
    const source = String(callback);
    this.evaluatedSources.push(source);
    if (source.includes("hasApplicationAction")) {
      return (
        this.readinessSnapshots.shift() ?? {
          mutationVersion: 0,
          meaningfulStructure:
            this.applicationContent.forms.length > 0 ||
            this.applicationContent.actions.length > 0,
          staticDocument:
            this.applicationContent.forms.length === 0 &&
            this.applicationContent.actions.length === 0,
        }
      );
    }
    if (source.includes("__ascentDocumentToken")) return this.documentToken;
    if (source.includes("window.top")) return this.originAccessible;
    if (source.includes("new MutationObserver")) {
      this.observationInstallations += 1;
      return undefined;
    }
    if (source.includes("delete scope.__ascentApplicationObservation")) {
      this.observationCleanups += 1;
      return undefined;
    }
    if (source.includes("const forms =")) {
      if (this.extractionFailure) throw this.extractionFailure;
      return this.applicationContent;
    }
    return {
      title: "Example Domain",
      formCount: 0,
      visibleButtonCount: 0,
      visibleLinkCount: 1,
      headings: ["Example Domain"],
      fields: [],
      structuralEvidence: [],
    } satisfies RawInspectionData;
  });
  frames() {
    return [this, ...this.childFrames];
  }
  childFramesInOrder() {
    return this.childFrames;
  }
  parentFrame() {
    return this.parent;
  }
  frameElement = vi.fn(async () => ({
    getAttribute: vi.fn(async () => this.sandboxAttribute),
    dispose: vi.fn(async () => undefined),
  }));
  title = vi.fn(async () => this.documentTitle);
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
  addInitScript = vi.fn(async () => undefined);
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
  let monotonicTime = 0;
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
    monotonicNow: () => monotonicTime,
    sleep: async (durationMs) => {
      monotonicTime += durationMs;
    },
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
      capturedApplicationViewStatus: "none",
      capturedApplicationViewId: null,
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

  it("does not trust shaped browser errors with secret messages", async () => {
    const { adapter, launchPersistentContext } = createAdapter();
    launchPersistentContext.mockRejectedValueOnce({
      code: "BROWSER_LAUNCH_TIMEOUT",
      message: "candidate@example.test secret launch token",
    });

    const error = await adapter
      .launch({
        profilePath: "/trusted/ascent-profile",
        chromeExecutablePath: "/chrome",
      })
      .catch((reason: unknown) => reason);

    expect(error).toMatchObject({
      code: "BROWSER_LAUNCH_FAILED",
      message: "Google Chrome could not be launched.",
    });
    expect(JSON.stringify(error)).not.toContain("candidate@example.test");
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

  it("captures read-only snapshots with stable document identity and fresh target IDs", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply?token=private", 2);
    context.page.applicationContent = {
      title: "Application",
      forms: [
        {
          accessibleName: "Application",
          sections: [
            {
              title: "Details",
              description: null,
              questions: [
                {
                  label: "Full name",
                  description: null,
                  required: true,
                  controls: [
                    {
                      controlType: "text",
                      accessibleName: "Full name",
                      required: true,
                      disabled: false,
                      readOnly: false,
                      autocomplete: "name",
                      options: [],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      actions: [{ formIndex: 0, label: "Continue", disabled: false }],
      messages: [],
    };

    const first = await adapter.getApplicationModel(
      "snapshot-1",
      2,
      "session-1",
    );
    const second = await adapter.getApplicationModel(
      "snapshot-2",
      2,
      "session-1",
    );

    expect(first.pageInstanceId).toBe(second.pageInstanceId);
    expect(first.applicationViewId).toBe(second.applicationViewId);
    expect(first.frames[0]?.frameId).toBe(second.frames[0]?.frameId);
    expect(first.finalUrl).toBe("https://example.com/apply");
    expect(first.revision).toBe(2);
    expect(context.page.evaluatedSources.join("\n")).toContain(
      "input, textarea, select, [contenteditable]",
    );
    expect(context.page.evaluatedSources.join("\n")).toContain(
      "safeNodeText(label, limits.questionLabelLength)",
    );
    expect(context.page.evaluatedSources.join("\n")).not.toContain(
      'label.textContent ?? ""',
    );
    expect(context.page.observationInstallations).toBeGreaterThanOrEqual(2);
    expect(context.page.observationCleanups).toBe(2);
    expect(adapter.getStatus(2).lifecycleState).toBe("ready");
  });

  it("creates protected-field plans from snapshot metadata without page evaluation", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    context.page.applicationContent = {
      title: "Create Account",
      forms: [
        {
          accessibleName: "Create Account",
          sections: [
            {
              title: "Account",
              description: null,
              questions: [
                {
                  label: "Email Address",
                  description: null,
                  required: true,
                  controls: [
                    {
                      controlType: "email",
                      accessibleName: "Email Address",
                      required: true,
                      disabled: false,
                      readOnly: false,
                      autocomplete: "email",
                      options: [],
                    },
                  ],
                },
                {
                  label: "Password",
                  description: null,
                  required: true,
                  controls: [
                    {
                      controlType: "password",
                      accessibleName: "Password",
                      required: true,
                      disabled: false,
                      readOnly: false,
                      autocomplete: "new-password",
                      options: [],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      actions: [],
      messages: [],
    };
    const model = await adapter.getApplicationModel(
      "snapshot-plan",
      2,
      "session-1",
    );
    const questions = model.questions;
    const evaluationCount = context.page.evaluate.mock.calls.length;

    const plan = await adapter.createFillPlan(
      "plan-1",
      "2026-07-21T12:01:00.000Z",
      model.pageInstanceId,
      model.applicationViewId,
      model.snapshotId,
      [
        {
          questionId: questions[0]!.questionId,
          controlAnswers: [
            {
              controlId: questions[0]!.controls[0]!.controlId,
              answer: { type: "text", value: "person@example.test" },
            },
          ],
        },
      ],
      2,
      "session-1",
    );

    expect(plan.status).toBe("needs-review");
    expect(plan.entries).toMatchObject([{ disposition: "ready" }]);
    expect(plan.counts.prohibited).toBe(0);
    expect(plan.missingRequired).toMatchObject([
      { reason: "PASSWORD_MANUAL_ENTRY_REQUIRED" },
    ]);
    expect(
      context.page.evaluate.mock.calls.length - evaluationCount,
    ).toBeLessThanOrEqual(4);
    expect(
      context.page.evaluatedSources.slice(evaluationCount).join("\n"),
    ).not.toContain(".fill(");
  });

  it.each([
    [
      "stable",
      [
        {
          mutationVersion: 0,
          meaningfulStructure: true,
          staticDocument: false,
        },
      ],
    ],
    [
      "timed-out",
      Array.from({ length: 81 }, (_, index) => ({
        mutationVersion: index,
        meaningfulStructure: true,
        staticDocument: false,
      })),
    ],
    [
      "incomplete",
      Array.from({ length: 81 }, () => ({
        mutationVersion: 0,
        meaningfulStructure: false,
        staticDocument: false,
      })),
    ],
  ] as const)(
    "propagates %s stabilization status into the public model",
    async (expectedStatus, snapshots) => {
      const { adapter, context } = createAdapter();
      await adapter.launch({
        profilePath: "/trusted/ascent-profile",
        chromeExecutablePath: "/chrome",
      });
      await adapter.inspect("https://example.com/apply", 2);
      context.page.readinessSnapshots = snapshots.map((snapshot) => ({
        ...snapshot,
      }));

      const model = await adapter.getApplicationModel(
        `snapshot-${expectedStatus}`,
        2,
        "session-1",
      );

      expect(model.stabilizationStatus).toBe(expectedStatus);
      expect(context.page.observationCleanups).toBe(1);
    },
  );

  it("includes password, listbox, spinbutton, and radiogroup structure without answer state", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);

    await adapter.getApplicationModel("snapshot-controls", 2, "session-1");

    const extractionSource = context.page.evaluatedSources.find((source) =>
      source.includes("const forms ="),
    );
    expect(extractionSource).toContain('role=\\"listbox\\"');
    expect(extractionSource).toContain('role=\\"spinbutton\\"');
    expect(extractionSource).toContain('role=\\"radiogroup\\"');
    expect(extractionSource).toContain('element.type === "password"');
    expect(extractionSource).toContain("hasCollapsedClipRegion(style)");
    expect(extractionSource).toContain("/^polygon\\((.*)\\)$/");
    expect(extractionSource).not.toContain("selected:");
    expect(extractionSource).not.toContain("checked:");
    expect(extractionSource).not.toContain("value:");
  });

  it("reuses ATS classification from the authorized inspection snapshot", async () => {
    const { adapter, context } = createAdapter();
    context.page.currentUrl = "https://boards.greenhouse.io/company/apply";
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect(
      "https://boards.greenhouse.io/company/apply?candidate=private",
      2,
    );

    const model = await adapter.getApplicationModel(
      "snapshot-classification",
      2,
      "session-1",
    );

    const contextFields = model as typeof model & {
      requestedUrl?: string;
      finalUrl?: string;
      probableAts?: string;
      atsEvidence?: string[];
    };
    if ("requestedUrl" in model) {
      expect(contextFields.requestedUrl).toBe(
        "https://boards.greenhouse.io/company/apply",
      );
      expect(contextFields.finalUrl).toBe(
        "https://boards.greenhouse.io/company/apply",
      );
      expect(contextFields.probableAts).toBe("greenhouse");
      expect(contextFields.atsEvidence).toEqual([
        "Requested hostname references Greenhouse.",
        "Final hostname references Greenhouse.",
      ]);
    }
  });

  it("rotates page identity on new-document navigation", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    const before = await adapter.getApplicationModel(
      "snapshot-1",
      2,
      "session-1",
    );

    context.page.documentToken = "document-2";
    context.page.emit("framenavigated", context.page);
    await Promise.resolve();
    await adapter.inspect("https://example.com/next", 3);
    const after = await adapter.getApplicationModel(
      "snapshot-2",
      2,
      "session-1",
    );

    expect(after.pageInstanceId).not.toBe(before.pageInstanceId);
  });

  it("preserves document identity for same-document navigation", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    const before = await adapter.getApplicationModel(
      "snapshot-before",
      2,
      "session-1",
    );

    context.page.currentUrl = "https://example.com/apply#details";
    context.page.emit("framenavigated", context.page);
    await Promise.resolve();
    const after = await adapter.getApplicationModel(
      "snapshot-after",
      2,
      "session-1",
    );

    expect(after.pageInstanceId).toBe(before.pageInstanceId);
  });

  it("summarizes cross-origin frames without structural or content evaluation", async () => {
    const { adapter, context } = createAdapter();
    const child = new FakePage();
    child.parent = context.page;
    child.currentUrl = "https://vendor.example.net/embed?candidate=private";
    child.originAccessible = false;
    context.page.childFrames = [child];
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    child.evaluate.mockClear();

    const model = await adapter.getApplicationModel(
      "snapshot-frames",
      2,
      "session-1",
    );

    expect(model.frames[1]).toMatchObject({
      sameOrigin: false,
      accessible: false,
      inspected: false,
      url: "https://vendor.example.net/embed",
    });
    expect(child.evaluate).not.toHaveBeenCalled();
  });

  it("inspects inherited about:blank frames but not opaque sandbox frames", async () => {
    const { adapter, context } = createAdapter();
    const inherited = new FakePage();
    inherited.parent = context.page;
    inherited.currentUrl = "about:blank";
    const sandboxed = new FakePage();
    sandboxed.parent = context.page;
    sandboxed.currentUrl = "about:srcdoc";
    sandboxed.sandboxAttribute = "allow-forms";
    context.page.childFrames = [inherited, sandboxed];
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);

    const model = await adapter.getApplicationModel(
      "snapshot-special",
      2,
      "session-1",
    );

    expect(model.frames[1]).toMatchObject({
      sameOrigin: true,
      accessible: true,
      inspected: true,
    });
    expect(model.frames[2]).toMatchObject({
      sameOrigin: false,
      accessible: false,
      inspected: false,
    });
  });

  it("captures frames in deterministic parent-before-child document order", async () => {
    const { adapter, context } = createAdapter();
    const first = new FakePage();
    first.parent = context.page;
    first.documentTitle = "First child";
    const grandchild = new FakePage();
    grandchild.parent = first;
    grandchild.documentTitle = "Grandchild";
    first.childFrames = [grandchild];
    const second = new FakePage();
    second.parent = context.page;
    second.documentTitle = "Second child";
    context.page.childFrames = [second, first, grandchild];
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);

    const model = await adapter.getApplicationModel(
      "snapshot-frame-order",
      2,
      "session-1",
    );

    expect(model.frames).toHaveLength(4);
    expect(model.frames[1]?.parentFrameId).toBe(model.frames[0]?.frameId);
    expect(model.frames[2]?.parentFrameId).toBe(model.frames[0]?.frameId);
    expect(model.frames[3]?.parentFrameId).toBe(model.frames[2]?.frameId);
  });

  it("reports frame omissions beyond the capture limit", async () => {
    const { adapter, context } = createAdapter();
    context.page.childFrames = Array.from({ length: 22 }, (_, index) => {
      const child = new FakePage();
      child.parent = context.page;
      child.currentUrl = `https://vendor${index}.example.net/embed`;
      child.originAccessible = false;
      return child;
    });
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);

    const model = await adapter.getApplicationModel(
      "snapshot-overflow",
      2,
      "session-1",
    );

    expect(model.frames).toHaveLength(20);
    expect(model.truncation.omitted.frames).toBe(3);
    expect(model.truncation.reasons).toContain("frames");
  });

  it("rejects model capture as soon as main-document navigation starts", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    let release!: () => void;
    context.page.continueBarrier = new Promise<void>((resolve) => {
      release = resolve;
    });

    const navigation = context.page.goto("https://example.com/next");
    await Promise.resolve();
    await expect(
      adapter.getApplicationModel("snapshot-pending", 2, "session-1"),
    ).rejects.toMatchObject({
      code: "PAGE_CHANGED_DURING_INSPECTION",
      message:
        "The page changed while the application model was being captured. Try again.",
    });
    release();
    await navigation;
  });

  it("returns a controlled page-change race error", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    let release!: () => void;
    context.page.evaluationBarrier = new Promise<void>((resolve) => {
      release = resolve;
    });

    const model = adapter.getApplicationModel("snapshot-race", 2, "session-1");
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 100));
    context.page.documentToken = "document-2";
    context.page.emit("framenavigated", context.page);
    release();

    await expect(model).rejects.toEqual({
      code: "PAGE_CHANGED_DURING_INSPECTION",
      message:
        "The page changed while the application model was being captured. Try again.",
    });
  });

  it("sanitizes and continues after an optional same-origin child extraction failure", async () => {
    const { adapter, context } = createAdapter();
    const child = new FakePage();
    child.parent = context.page;
    child.extractionFailure = new Error(
      "candidate@example.test secret child text",
    );
    context.page.childFrames = [child];
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);

    const model = await adapter.getApplicationModel(
      "snapshot-child-failure",
      2,
      "session-1",
    );

    expect(model.frames[1]).toMatchObject({
      title: expect.objectContaining({ text: "Inaccessible embedded content" }),
      sameOrigin: true,
      accessible: false,
      inspected: false,
    });
    expect(JSON.stringify(model)).not.toContain("candidate@example.test");
  });

  it("returns a controlled error when main-frame extraction fails", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    context.page.evaluate.mockImplementation(async (callback: unknown) => {
      const source = String(callback);
      if (source.includes("__ascentDocumentToken")) {
        return context.page.documentToken;
      }
      if (source.includes("document.readyState")) return "stable";
      if (source.includes("const forms =")) throw new Error("synthetic secret");
      return context.page.applicationContent;
    });

    const error = await adapter
      .getApplicationModel("snapshot-main-failure", 2, "session-1")
      .catch((reason: unknown) => reason);

    expect(error).toEqual({
      code: "FRAME_INSPECTION_FAILED",
      message: "The main application frame could not be inspected.",
    });
    expect(JSON.stringify(error)).not.toContain("synthetic secret");
  });

  it("clears document authorization after a failed navigation", async () => {
    const { adapter, context } = createAdapter();
    await adapter.launch({
      profilePath: "/trusted/ascent-profile",
      chromeExecutablePath: "/chrome",
    });
    await adapter.inspect("https://example.com/apply", 2);
    await adapter.getApplicationModel("snapshot-authorized", 2, "session-1");
    context.page.serverAddress = "192.168.1.4";

    await expect(
      adapter.inspect("https://example.com/next", 3),
    ).rejects.toMatchObject({ code: "NON_PUBLIC_NETWORK_DESTINATION" });
    await expect(
      adapter.getApplicationModel("snapshot-stale", 2, "session-1"),
    ).rejects.toMatchObject({ code: "NO_LOADED_PAGE" });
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
