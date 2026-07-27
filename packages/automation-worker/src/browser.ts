import { access, mkdir } from "node:fs/promises";
import {
  chromium,
  type BrowserContext,
  type Page,
  type Request,
  type Response,
  type Route,
} from "playwright-core";
import type {
  AutomationProtocolError,
  BrowserStatusResult,
  PageInspectionSnapshot,
} from "@ascent/shared";
import {
  createInspectionSnapshot,
  type RawInspectionData,
  validateInspectionUrl,
} from "./inspection";
import {
  assertPublicNetworkDestination,
  assertPublicServerAddress,
  resolveHostname,
  type ResolveHostname,
} from "./network-destination";

export interface BrowserLaunchConfiguration {
  profilePath: string;
  chromeExecutablePath: string;
}

export interface BrowserAdapter {
  launch(config: BrowserLaunchConfiguration): Promise<void>;
  close(): Promise<void>;
  inspect(url: string, revision: number): Promise<PageInspectionSnapshot>;
  getStatus(revision: number): BrowserStatusResult;
}

interface BrowserAdapterDependencies {
  accessPath: typeof access;
  createDirectory: typeof mkdir;
  launchPersistentContext: typeof chromium.launchPersistentContext;
  now: () => string;
  resolveHostname: ResolveHostname;
}

const BROWSER_LAUNCH_TIMEOUT_MS = 20_000;
const NAVIGATION_TIMEOUT_MS = 30_000;
const INSPECTION_TIMEOUT_MS = 10_000;
const DEFAULT_DEPENDENCIES: BrowserAdapterDependencies = {
  accessPath: access,
  createDirectory: mkdir,
  launchPersistentContext: chromium.launchPersistentContext.bind(chromium),
  now: () => new Date().toISOString(),
  resolveHostname,
};

function controlledError(
  code: AutomationProtocolError["code"],
  message: string,
): AutomationProtocolError {
  return { code, message };
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  error: AutomationProtocolError,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(error), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (reason) => {
        clearTimeout(timer);
        reject(reason);
      },
    );
  });
}

export class PlaywrightChromeAdapter implements BrowserAdapter {
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private lifecycleState: BrowserStatusResult["lifecycleState"] = "closed";
  private navigationError: AutomationProtocolError | undefined;

  constructor(
    private readonly dependencies: BrowserAdapterDependencies = DEFAULT_DEPENDENCIES,
  ) {}

  getStatus(revision: number): BrowserStatusResult {
    return {
      lifecycleState: this.lifecycleState,
      contextActive: this.context !== undefined,
      pageAvailable: this.page !== undefined && !this.page.isClosed(),
      revision,
    };
  }

  async launch(config: BrowserLaunchConfiguration) {
    if (this.context || this.lifecycleState === "launching") {
      throw controlledError(
        "BROWSER_ALREADY_ACTIVE",
        "Google Chrome is already active.",
      );
    }

    console.info("[automation-worker] browser launch started");
    this.lifecycleState = "launching";
    try {
      await this.dependencies.accessPath(config.chromeExecutablePath);
    } catch {
      this.lifecycleState = "failed";
      throw controlledError(
        "CHROME_NOT_INSTALLED",
        "Google Chrome is not installed in the expected location.",
      );
    }

    try {
      await this.dependencies.createDirectory(config.profilePath, {
        recursive: true,
      });
      const launchPromise = this.dependencies.launchPersistentContext(
        config.profilePath,
        {
          executablePath: config.chromeExecutablePath,
          headless: false,
          acceptDownloads: false,
          timeout: BROWSER_LAUNCH_TIMEOUT_MS,
        },
      );
      const context = await withTimeout(
        launchPromise,
        BROWSER_LAUNCH_TIMEOUT_MS,
        controlledError(
          "BROWSER_LAUNCH_TIMEOUT",
          "Google Chrome did not launch in time.",
        ),
      ).catch((error) => {
        if (isProtocolError(error) && error.code === "BROWSER_LAUNCH_TIMEOUT") {
          void launchPromise
            .then((lateContext) => lateContext.close())
            .catch(() => undefined);
        }
        throw error;
      });
      this.context = context;
      const existingPages = context.pages();
      this.page = existingPages[0] ?? (await context.newPage());
      await this.page.route("**/*", (route, request) =>
        this.validateNavigationRoute(route, request),
      );
      context.on("page", (page) => {
        if (page !== this.page) {
          console.info("[automation-worker] popup blocked");
          void page.close();
        }
      });
      context.on("close", () => {
        if (this.context !== context) return;
        this.context = undefined;
        this.page = undefined;
        if (this.lifecycleState === "closing") return;
        this.lifecycleState = "failed";
        console.error("[automation-worker] browser unexpectedly closed");
      });
      this.page.on("download", (download) => {
        console.info("[automation-worker] download blocked");
        void download.cancel();
      });
      this.lifecycleState = "ready";
      console.info("[automation-worker] browser ready");
    } catch (error) {
      const context = this.context;
      this.context = undefined;
      this.page = undefined;
      this.lifecycleState = "failed";
      if (context) void context.close().catch(() => undefined);
      if (isProtocolError(error)) throw error;
      throw controlledError(
        "BROWSER_LAUNCH_FAILED",
        "Google Chrome could not be launched.",
      );
    }
  }

  async close() {
    const context = this.context;
    if (!context) {
      this.lifecycleState = "closed";
      return;
    }
    console.info("[automation-worker] browser close");
    this.lifecycleState = "closing";
    try {
      await context.close();
    } finally {
      this.context = undefined;
      this.page = undefined;
      this.lifecycleState = "closed";
    }
  }

  async inspect(urlInput: string, revision: number) {
    const validated = validateInspectionUrl(
      urlInput,
      process.env.NODE_ENV === "test",
    );
    if (!validated.ok) throw controlledError(validated.code, validated.message);
    if (!this.context || !this.page || this.page.isClosed()) {
      throw controlledError(
        "BROWSER_UNAVAILABLE",
        "Launch Google Chrome before inspecting a URL.",
      );
    }

    this.lifecycleState = "navigating";
    this.navigationError = undefined;
    const requestedUrl = validated.url.href;
    console.info("[automation-worker] navigation started");
    try {
      await assertPublicNetworkDestination(
        validated.url,
        this.dependencies.resolveHostname,
      );
      const response = await this.page.goto(requestedUrl, {
        waitUntil: "domcontentloaded",
        timeout: NAVIGATION_TIMEOUT_MS,
      });
      if (this.navigationError) throw this.navigationError;
      const finalValidation = validateInspectionUrl(
        this.page.url(),
        process.env.NODE_ENV === "test",
      );
      if (!finalValidation.ok) {
        throw controlledError(
          finalValidation.code,
          "The application redirected to a disallowed URL.",
        );
      }
      await assertPublicNetworkDestination(
        finalValidation.url,
        this.dependencies.resolveHostname,
      );
      await this.assertPublicResponseAddress(response);
      const raw = await withTimeout(
        this.collectInspection(this.page),
        INSPECTION_TIMEOUT_MS,
        controlledError(
          "INSPECTION_FAILED",
          "The page inspection did not complete in time.",
        ),
      );
      const snapshot = createInspectionSnapshot({
        requestedUrl,
        finalUrl: this.page.url(),
        inspectedAt: this.dependencies.now(),
        ...(response ? { httpStatus: response.status() } : {}),
        revision,
        raw,
      });
      this.lifecycleState = "ready";
      console.info("[automation-worker] navigation completed");
      return snapshot;
    } catch (error) {
      this.lifecycleState = this.context ? "ready" : "failed";
      if (isProtocolError(error)) {
        console.error(`[automation-worker] navigation failed ${error.code}`);
        throw error;
      }
      if (this.navigationError) throw this.navigationError;
      if (error instanceof Error && error.name === "TimeoutError") {
        console.error("[automation-worker] navigation failed timeout");
        throw controlledError(
          "NAVIGATION_TIMEOUT",
          "The page did not finish initial loading in time.",
        );
      }
      console.error("[automation-worker] navigation failed load");
      throw controlledError(
        "NAVIGATION_FAILED",
        "The application URL could not be loaded.",
      );
    }
  }

  private async validateNavigationRoute(route: Route, request: Request) {
    if (
      !request.isNavigationRequest() ||
      request.frame() !== this.page?.mainFrame()
    ) {
      await route.continue();
      return;
    }
    const validation = validateInspectionUrl(
      request.url(),
      process.env.NODE_ENV === "test",
    );
    if (!validation.ok) {
      this.navigationError = controlledError(
        validation.code,
        "The application redirected to a disallowed URL.",
      );
      await route.abort("blockedbyclient");
      return;
    }
    try {
      await assertPublicNetworkDestination(
        validation.url,
        this.dependencies.resolveHostname,
      );
      await route.continue();
    } catch (error) {
      this.navigationError = isProtocolError(error)
        ? error
        : controlledError(
            "NON_PUBLIC_NETWORK_DESTINATION",
            "This URL does not resolve to a public internet destination.",
          );
      console.error(
        "[automation-worker] navigation blocked non-public destination",
      );
      await route.abort("blockedbyclient");
    }
  }

  private async assertPublicResponseAddress(response: Response | null) {
    if (!response) {
      throw controlledError(
        "NON_PUBLIC_NETWORK_DESTINATION",
        "This URL does not resolve to a public internet destination.",
      );
    }
    const serverAddress = await response.serverAddr();
    try {
      assertPublicServerAddress(serverAddress?.ipAddress);
    } catch (error) {
      console.error("[automation-worker] navigation blocked connected address");
      throw error;
    }
  }

  private collectInspection(page: Page): Promise<RawInspectionData> {
    return page.evaluate(() => {
      type InspectionControl =
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
        | HTMLButtonElement;
      const visible = (element: Element) => {
        const html = element as HTMLElement;
        const style = window.getComputedStyle(html);
        const rect = html.getBoundingClientRect();
        return (
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const label = (element: InspectionControl) => {
        const aria = element.getAttribute("aria-label");
        if (aria) return aria;
        if (element.id) {
          const associated = document.querySelector(
            `label[for="${CSS.escape(element.id)}"]`,
          );
          if (associated?.textContent) return associated.textContent;
        }
        return (
          element.closest("label")?.textContent ??
          element.getAttribute("placeholder") ??
          ""
        );
      };
      const controls = Array.from(
        document.querySelectorAll<InspectionControl>(
          'input:not([type="hidden"]), textarea, select, button',
        ),
      )
        .filter(visible)
        .slice(0, 100);
      return {
        title: document.title.slice(0, 200),
        formCount: document.forms.length,
        visibleButtonCount: Array.from(
          document.querySelectorAll(
            "button, input[type=button], input[type=submit]",
          ),
        ).filter(visible).length,
        visibleLinkCount: Array.from(
          document.querySelectorAll("a[href]"),
        ).filter(visible).length,
        headings: Array.from(document.querySelectorAll("h1, h2, h3"))
          .filter(visible)
          .slice(0, 12)
          .map((element) => (element.textContent ?? "").slice(0, 160)),
        fields: controls.map((element) => {
          const category = element.tagName.toLowerCase() as
            "input" | "textarea" | "select" | "button";
          const supportsRequired = !(element instanceof HTMLButtonElement);
          const autocomplete =
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            element instanceof HTMLSelectElement
              ? element.autocomplete
              : "";
          return {
            category,
            ...(element instanceof HTMLInputElement
              ? { inputType: element.type }
              : {}),
            accessibleName: label(element).slice(0, 160),
            required: supportsRequired ? element.required : false,
            disabled: element.disabled,
            readOnly:
              element instanceof HTMLInputElement ||
              element instanceof HTMLTextAreaElement
                ? element.readOnly
                : false,
            ...(autocomplete ? { autocomplete } : {}),
          };
        }),
        structuralEvidence: Array.from(
          document.querySelectorAll(
            '[data-automation-id], [class*="greenhouse" i], [id*="greenhouse" i]',
          ),
        )
          .slice(0, 6)
          .map((element) =>
            element.hasAttribute("data-automation-id")
              ? `automation marker ${(element.getAttribute("data-automation-id") ?? "").slice(0, 80)}`
              : "greenhouse structural marker",
          ),
      };
    });
  }
}

function isProtocolError(value: unknown): value is AutomationProtocolError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof value.code === "string" &&
    typeof value.message === "string"
  );
}
