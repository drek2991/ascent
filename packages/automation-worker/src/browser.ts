import { randomUUID } from "node:crypto";
import { access, mkdir } from "node:fs/promises";
import {
  chromium,
  type BrowserContext,
  type Frame,
  type Page,
  type Request,
  type Response,
  type Route,
} from "playwright-core";
import {
  APPLICATION_PAGE_MODEL_LIMITS,
  isApplicationPageModelV1,
  type ApplicationPageModelV1,
  type AtsClassification,
  type BrowserStatusResult,
  type FillPlanV1,
  type PageInspectionSnapshot,
  type ProposedAnswerV1,
} from "@ascent/shared";
import {
  ApplicationTargetRegistry,
  buildApplicationPageModel,
  type RawApplicationFrame,
  type RawApplicationFrameContent,
} from "./application-model";
import { createFillPlan } from "./fill-planner";
import {
  APPLICATION_MODEL_STABILIZATION,
  waitForApplicationStability,
  type ApplicationReadinessSnapshot,
} from "./application-stabilization";
import {
  createInspectionSnapshot,
  sanitizeInspectionUrl,
  type RawInspectionData,
  validateInspectionUrl,
} from "./inspection";
import {
  assertPublicNetworkDestination,
  assertPublicServerAddress,
  resolveHostname,
  type ResolveHostname,
} from "./network-destination";
import {
  controlledAutomationError,
  isControlledAutomationError,
} from "./errors";

export interface BrowserLaunchConfiguration {
  profilePath: string;
  chromeExecutablePath: string;
}

export interface BrowserAdapter {
  launch(config: BrowserLaunchConfiguration): Promise<void>;
  close(): Promise<void>;
  inspect(url: string, revision: number): Promise<PageInspectionSnapshot>;
  getApplicationModel(
    snapshotId: string,
    revision: number,
    sessionId: string,
  ): Promise<ApplicationPageModelV1>;
  createFillPlan(
    planId: string,
    createdAt: string,
    pageInstanceId: string,
    snapshotId: string,
    proposedAnswers: ProposedAnswerV1[],
    revision: number,
    sessionId: string,
  ): Promise<FillPlanV1>;
  getStatus(revision: number): BrowserStatusResult;
}

interface BrowserAdapterDependencies {
  accessPath: typeof access;
  createDirectory: typeof mkdir;
  launchPersistentContext: typeof chromium.launchPersistentContext;
  now: () => string;
  monotonicNow?: () => number;
  sleep?: (durationMs: number) => Promise<void>;
  resolveHostname: ResolveHostname;
}

const BROWSER_LAUNCH_TIMEOUT_MS = 20_000;
const NAVIGATION_TIMEOUT_MS = 30_000;
const INSPECTION_TIMEOUT_MS = 10_000;
const APPLICATION_MODEL_CHANGED_MESSAGE =
  "The page changed while the application model was being captured. Try again.";
const DEFAULT_DEPENDENCIES: BrowserAdapterDependencies = {
  accessPath: access,
  createDirectory: mkdir,
  launchPersistentContext: chromium.launchPersistentContext.bind(chromium),
  now: () => new Date().toISOString(),
  monotonicNow: () => performance.now(),
  sleep: (durationMs) =>
    new Promise((resolve) => setTimeout(resolve, durationMs)),
  resolveHostname,
};

const controlledError = controlledAutomationError;

function safeFrameUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ||
      (process.env.NODE_ENV === "test" && url.protocol === "http:")
      ? sanitizeInspectionUrl(value)
      : null;
  } catch {
    return null;
  }
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  error: ReturnType<typeof controlledAutomationError>,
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
  private navigationError:
    ReturnType<typeof controlledAutomationError> | undefined;
  private readonly targetRegistry = new ApplicationTargetRegistry();
  private currentApplicationModel: ApplicationPageModelV1 | undefined;
  private pageInstanceId: string | undefined;
  private documentToken: string | undefined;
  private authorizedPageInstanceId: string | undefined;
  private authorizedRequestedUrl: string | undefined;
  private authorizedProbableAts: AtsClassification | undefined;
  private authorizedAtsEvidence: string[] | undefined;
  private mainDocumentGeneration = 0;
  private mainDocumentNavigationPending = false;

  private readonly dependencies: BrowserAdapterDependencies & {
    monotonicNow: () => number;
    sleep: (durationMs: number) => Promise<void>;
  };

  constructor(dependencies: BrowserAdapterDependencies = DEFAULT_DEPENDENCIES) {
    this.dependencies = {
      ...dependencies,
      monotonicNow: dependencies.monotonicNow ?? (() => performance.now()),
      sleep:
        dependencies.sleep ??
        ((durationMs) =>
          new Promise((resolve) => setTimeout(resolve, durationMs))),
    };
  }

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
        if (
          isControlledAutomationError(error) &&
          error.code === "BROWSER_LAUNCH_TIMEOUT"
        ) {
          void launchPromise
            .then((lateContext) => lateContext.close())
            .catch(() => undefined);
        }
        throw error;
      });
      this.context = context;
      await context.addInitScript(() => {
        Object.defineProperty(globalThis, "__ascentDocumentToken", {
          value: crypto.randomUUID(),
          configurable: false,
          enumerable: false,
          writable: false,
        });
      });
      const existingPages = context.pages();
      this.page = existingPages[0] ?? (await context.newPage());
      this.rotateMainDocument();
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
        this.clearApplicationState();
        if (this.lifecycleState === "closing") return;
        this.lifecycleState = "failed";
        console.error("[automation-worker] browser unexpectedly closed");
      });
      this.page.on("framenavigated", (frame) => {
        if (frame === this.page?.mainFrame())
          void this.synchronizeMainDocument();
      });
      this.page.on("close", () => {
        if (this.page?.isClosed()) this.clearApplicationState();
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
      this.clearApplicationState();
      this.lifecycleState = "failed";
      if (context) void context.close().catch(() => undefined);
      if (isControlledAutomationError(error)) throw error;
      throw controlledError(
        "BROWSER_LAUNCH_FAILED",
        "Google Chrome could not be launched.",
      );
    }
  }

  async close() {
    const context = this.context;
    if (!context) {
      this.clearApplicationState();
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
      this.clearApplicationState();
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
      await this.synchronizeMainDocument();
      this.authorizedPageInstanceId = this.pageInstanceId;
      this.authorizedRequestedUrl = snapshot.requestedUrl;
      this.authorizedProbableAts = snapshot.probableAts;
      this.authorizedAtsEvidence = [...snapshot.atsEvidence];
      this.lifecycleState = "ready";
      console.info("[automation-worker] navigation completed");
      return snapshot;
    } catch (error) {
      this.mainDocumentNavigationPending = false;
      this.authorizedPageInstanceId = undefined;
      this.authorizedRequestedUrl = undefined;
      this.authorizedProbableAts = undefined;
      this.authorizedAtsEvidence = undefined;
      this.targetRegistry.clear();
      this.currentApplicationModel = undefined;
      this.lifecycleState = this.context ? "ready" : "failed";
      if (isControlledAutomationError(error)) {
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

  async getApplicationModel(
    snapshotId: string,
    revision: number,
    sessionId: string,
  ) {
    const page = this.page;
    if (!this.context || !page || page.isClosed()) {
      throw controlledError(
        "NO_LOADED_PAGE",
        "Load an application page before capturing its model.",
      );
    }
    if (this.lifecycleState !== "ready") {
      throw controlledError(
        "NO_LOADED_PAGE",
        "The application page is not ready to be captured.",
      );
    }
    if (this.mainDocumentNavigationPending) {
      throw controlledError(
        "PAGE_CHANGED_DURING_INSPECTION",
        APPLICATION_MODEL_CHANGED_MESSAGE,
      );
    }

    const pageInstanceId = this.pageInstanceId;
    const requestedUrl = this.authorizedRequestedUrl;
    const probableAts = this.authorizedProbableAts;
    const atsEvidence = this.authorizedAtsEvidence;
    const generation = this.mainDocumentGeneration;
    if (
      !pageInstanceId ||
      !requestedUrl ||
      probableAts === undefined ||
      atsEvidence === undefined ||
      this.authorizedPageInstanceId !== pageInstanceId
    ) {
      throw controlledError(
        "NO_LOADED_PAGE",
        "The current application document is unavailable.",
      );
    }

    this.targetRegistry.clear();
    this.currentApplicationModel = undefined;
    const captureStartedAt = this.dependencies.monotonicNow();
    try {
      const stabilizationStatus = await withTimeout(
        this.waitForStructuralStability(page, generation),
        APPLICATION_MODEL_STABILIZATION.overallDeadlineMs,
        controlledError(
          "PAGE_INSPECTION_TIMEOUT",
          "The application page inspection exceeded its deadline.",
        ),
      );
      this.assertUnchangedPage(page, generation, pageInstanceId);
      const remainingCaptureMs =
        APPLICATION_MODEL_STABILIZATION.overallDeadlineMs -
        (this.dependencies.monotonicNow() - captureStartedAt);
      if (remainingCaptureMs <= 0) {
        throw controlledError(
          "PAGE_INSPECTION_TIMEOUT",
          "The application page inspection exceeded its deadline.",
        );
      }
      const capturedFrames = await withTimeout(
        this.collectApplicationFrames(page, generation),
        remainingCaptureMs,
        controlledError(
          "PAGE_INSPECTION_TIMEOUT",
          "The application page inspection exceeded its deadline.",
        ),
      );
      this.assertUnchangedPage(page, generation, pageInstanceId);
      const finalUrl = sanitizeInspectionUrl(page.url());
      const built = buildApplicationPageModel({
        snapshotId,
        pageInstanceId,
        requestedUrl,
        url: finalUrl,
        probableAts,
        atsEvidence,
        title: await page.title(),
        capturedAt: this.dependencies.now(),
        revision,
        stabilizationStatus,
        frames: capturedFrames.frames,
        omittedFrames: capturedFrames.omittedFrames,
        sessionId,
        navigationGeneration: generation,
      });
      this.assertUnchangedPage(page, generation, pageInstanceId);
      if (!isApplicationPageModelV1(built.model)) {
        throw controlledError(
          "PAGE_MODEL_INVALID",
          "The captured application page model was invalid.",
        );
      }
      this.targetRegistry.replace(built.targets);
      this.currentApplicationModel = built.model;
      return built.model;
    } catch (error) {
      if (isControlledAutomationError(error)) throw error;
      if (this.pageChanged(page, generation, pageInstanceId)) {
        throw controlledError(
          "PAGE_CHANGED_DURING_INSPECTION",
          APPLICATION_MODEL_CHANGED_MESSAGE,
        );
      }
      throw controlledError(
        "PAGE_CHANGED_DURING_INSPECTION",
        "The application page model could not be captured.",
      );
    }
  }

  async createFillPlan(
    planId: string,
    createdAt: string,
    pageInstanceId: string,
    snapshotId: string,
    proposedAnswers: ProposedAnswerV1[],
    revision: number,
    sessionId: string,
  ) {
    const page = this.page;
    if (
      !this.context ||
      !page ||
      page.isClosed() ||
      this.lifecycleState !== "ready"
    ) {
      throw controlledError(
        "NO_LOADED_PAGE",
        "Load an application page before generating a fill plan.",
      );
    }
    if (
      this.mainDocumentNavigationPending ||
      this.pageInstanceId !== pageInstanceId
    ) {
      throw controlledError(
        "STALE_PAGE_INSTANCE",
        "The application page changed. Capture a new model and try again.",
      );
    }
    const model = this.currentApplicationModel;
    if (!model || model.snapshotId !== snapshotId) {
      throw controlledError(
        "STALE_SNAPSHOT",
        "The application model snapshot is stale. Refresh and try again.",
      );
    }
    if (model.revision !== revision) {
      throw controlledError(
        "FILL_PLAN_INVALID",
        "The fill plan request does not match the current worker revision.",
      );
    }
    return createFillPlan({
      planId,
      createdAt,
      sessionId,
      pageInstanceId,
      snapshotId,
      workerRevision: revision,
      model,
      targetRegistry: this.targetRegistry,
      proposedAnswers,
    });
  }

  private async validateNavigationRoute(route: Route, request: Request) {
    if (
      !request.isNavigationRequest() ||
      request.frame() !== this.page?.mainFrame()
    ) {
      await route.continue();
      return;
    }
    if (!this.mainDocumentNavigationPending) {
      this.mainDocumentGeneration += 1;
      this.mainDocumentNavigationPending = true;
      this.authorizedPageInstanceId = undefined;
      this.authorizedRequestedUrl = undefined;
      this.authorizedProbableAts = undefined;
      this.authorizedAtsEvidence = undefined;
      this.targetRegistry.clear();
      this.currentApplicationModel = undefined;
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
      this.navigationError = isControlledAutomationError(error)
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

  private rotateMainDocument(documentToken?: string) {
    if (!this.mainDocumentNavigationPending) this.mainDocumentGeneration += 1;
    this.mainDocumentNavigationPending = false;
    this.documentToken = documentToken;
    this.pageInstanceId = randomUUID();
    this.authorizedPageInstanceId = undefined;
    this.authorizedRequestedUrl = undefined;
    this.authorizedProbableAts = undefined;
    this.authorizedAtsEvidence = undefined;
    this.targetRegistry.clear();
    this.currentApplicationModel = undefined;
  }

  private async synchronizeMainDocument() {
    const page = this.page;
    if (!page || page.isClosed()) return;
    let documentToken: string | undefined;
    try {
      documentToken = await page.evaluate(() => {
        const scope = globalThis as typeof globalThis & {
          __ascentDocumentToken?: string;
        };
        return scope.__ascentDocumentToken;
      });
    } catch {
      documentToken = undefined;
    }
    if (documentToken && documentToken === this.documentToken) {
      this.mainDocumentNavigationPending = false;
      return;
    }
    this.rotateMainDocument(documentToken);
  }

  private clearApplicationState() {
    this.mainDocumentGeneration += 1;
    this.mainDocumentNavigationPending = false;
    this.pageInstanceId = undefined;
    this.documentToken = undefined;
    this.authorizedPageInstanceId = undefined;
    this.authorizedRequestedUrl = undefined;
    this.authorizedProbableAts = undefined;
    this.authorizedAtsEvidence = undefined;
    this.targetRegistry.clear();
    this.currentApplicationModel = undefined;
  }

  private pageChanged(page: Page, generation: number, pageInstanceId: string) {
    return (
      this.page !== page ||
      page.isClosed() ||
      this.mainDocumentGeneration !== generation ||
      this.pageInstanceId !== pageInstanceId
    );
  }

  private assertUnchangedPage(
    page: Page,
    generation: number,
    pageInstanceId: string,
  ) {
    if (this.pageChanged(page, generation, pageInstanceId)) {
      throw controlledError(
        "PAGE_CHANGED_DURING_INSPECTION",
        APPLICATION_MODEL_CHANGED_MESSAGE,
      );
    }
  }

  private async waitForStructuralStability(page: Page, generation: number) {
    const observedFrames = new Map<
      Frame,
      { documentToken: string | undefined; mutationVersion: number }
    >();
    const observation = {
      mutationVersion: 0,
      initialized: false,
      frameSet: new Set<Frame>(),
    };
    await this.installMutationObservers(page);
    try {
      return await waitForApplicationStability({
        read: async () => {
          if (this.mainDocumentGeneration !== generation) {
            throw controlledError(
              "PAGE_CHANGED_DURING_INSPECTION",
              APPLICATION_MODEL_CHANGED_MESSAGE,
            );
          }
          await this.installMutationObservers(page);
          return this.collectApplicationReadiness(
            page,
            observedFrames,
            observation,
          );
        },
        now: this.dependencies.monotonicNow,
        sleep: this.dependencies.sleep,
      });
    } finally {
      await this.disconnectMutationObservers(page);
    }
  }

  private framesInDocumentOrder(page: Page) {
    const discovered = page.frames();
    const mainFrame = page.mainFrame();
    const discoveredSet = new Set(discovered);
    const childrenByParent = new Map<Frame, Frame[]>();
    for (const frame of discovered) {
      const parent = frame.parentFrame();
      if (!parent || !discoveredSet.has(parent)) continue;
      const children = childrenByParent.get(parent) ?? [];
      children.push(frame);
      childrenByParent.set(parent, children);
    }

    const ordered: Frame[] = [];
    const visited = new Set<Frame>();
    const visit = (frame: Frame) => {
      if (visited.has(frame)) return;
      visited.add(frame);
      ordered.push(frame);
      for (const child of childrenByParent.get(frame) ?? []) visit(child);
    };
    visit(mainFrame);
    for (const frame of discovered) visit(frame);
    return ordered;
  }

  private async observableApplicationFrames(page: Page) {
    const mainFrame = page.mainFrame();
    const frames: Frame[] = [];
    for (const frame of this.framesInDocumentOrder(page).slice(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.frames,
    )) {
      if (await this.isSameOriginFrame(frame, mainFrame)) frames.push(frame);
    }
    return frames;
  }

  private async installMutationObservers(page: Page) {
    for (const frame of await this.observableApplicationFrames(page)) {
      await frame.evaluate(() => {
        const scope = globalThis as typeof globalThis & {
          __ascentApplicationObservation?: {
            observer: MutationObserver;
            mutationVersion: number;
          };
        };
        if (scope.__ascentApplicationObservation) return;
        const relevantAttributes = new Set([
          "aria-hidden",
          "aria-label",
          "aria-labelledby",
          "aria-describedby",
          "aria-required",
          "aria-disabled",
          "aria-readonly",
          "aria-invalid",
          "contenteditable",
          "disabled",
          "hidden",
          "inert",
          "max",
          "maxlength",
          "min",
          "minlength",
          "multiple",
          "pattern",
          "readonly",
          "required",
          "role",
          "style",
          "type",
        ]);
        const state = {
          observer: undefined as unknown as MutationObserver,
          mutationVersion: 0,
        };
        state.observer = new MutationObserver((records) => {
          if (
            records.some(
              (record) =>
                record.type !== "attributes" ||
                relevantAttributes.has(record.attributeName ?? ""),
            )
          ) {
            state.mutationVersion += 1;
          }
        });
        state.observer.observe(document, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: [...relevantAttributes],
        });
        scope.__ascentApplicationObservation = state;
      });
    }
  }

  private async collectApplicationReadiness(
    page: Page,
    observedFrames: Map<
      Frame,
      { documentToken: string | undefined; mutationVersion: number }
    >,
    observation: {
      mutationVersion: number;
      initialized: boolean;
      frameSet: Set<Frame>;
    },
  ): Promise<ApplicationReadinessSnapshot> {
    let meaningfulStructure = false;
    let staticDocument = false;
    const frames = await this.observableApplicationFrames(page);
    const currentFrameSet = new Set(frames);
    if (
      observation.initialized &&
      (frames.length !== observation.frameSet.size ||
        frames.some((frame) => !observation.frameSet.has(frame)))
    ) {
      observation.mutationVersion += 1;
    }
    observation.frameSet = currentFrameSet;
    for (const frame of frames) {
      const readiness = await frame.evaluate(() => {
        const scope = globalThis as typeof globalThis & {
          __ascentDocumentToken?: string;
          __ascentApplicationObservation?: { mutationVersion: number };
        };
        const hardHidden = (element: Element) => {
          let current: Element | null = element;
          while (current) {
            const html = current as HTMLElement;
            const style = window.getComputedStyle(html);
            if (
              html.hidden ||
              html.inert ||
              current.getAttribute("aria-hidden") === "true" ||
              style.display === "none" ||
              style.visibility === "hidden" ||
              style.visibility === "collapse" ||
              style.contentVisibility === "hidden"
            ) {
              return true;
            }
            current = current.parentElement;
          }
          return false;
        };
        const hasCollapsedClipRegion = (style: CSSStyleDeclaration) => {
          const legacyClip = style.clip.match(
            /^rect\(\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px\s*\)$/,
          );
          if (legacyClip) {
            const [, top, right, bottom, left] = legacyClip.map(Number);
            if (right! <= left! || bottom! <= top!) return true;
          }
          if (/^(?:inset\(50%\)|circle\(0)/.test(style.clipPath)) {
            return true;
          }
          const polygon = style.clipPath.match(/^polygon\((.*)\)$/);
          if (!polygon) return false;
          const points = polygon[1]!
            .split(",")
            .map((point) => point.trim())
            .filter(Boolean);
          return (
            points.length > 1 && points.every((point) => point === points[0])
          );
        };
        const directlyRendered = (element: Element) => {
          if (hardHidden(element)) return false;
          const rect = (element as HTMLElement).getBoundingClientRect();
          if (
            rect.width <= 0 ||
            rect.height <= 0 ||
            Array.from((element as HTMLElement).getClientRects()).every(
              (clientRect) => clientRect.width <= 0 || clientRect.height <= 0,
            )
          ) {
            return false;
          }
          let current: Element | null = element;
          let effectiveOpacity = 1;
          while (current) {
            const html = current as HTMLElement;
            const style = window.getComputedStyle(html);
            effectiveOpacity *= Number.parseFloat(style.opacity || "1");
            if (hasCollapsedClipRegion(style)) return false;
            if (current !== element && /(hidden|clip)/.test(style.overflow)) {
              const clippingRect = html.getBoundingClientRect();
              if (
                rect.right <= clippingRect.left ||
                rect.left >= clippingRect.right ||
                rect.bottom <= clippingRect.top ||
                rect.top >= clippingRect.bottom
              ) {
                return false;
              }
            }
            current = current.parentElement;
          }
          if (effectiveOpacity <= 0 || rect.right <= 0) return false;
          const pageWidth = Math.max(
            document.documentElement.clientWidth,
            document.documentElement.scrollWidth,
          );
          if (rect.left >= pageWidth) return false;
          if (window.getComputedStyle(element).position === "fixed") {
            return (
              rect.right > 0 &&
              rect.left < window.innerWidth &&
              rect.bottom > 0 &&
              rect.top < window.innerHeight
            );
          }
          return true;
        };
        const visibleAssociatedRepresentation = (element: Element) => {
          if (hardHidden(element)) return false;
          const candidates: Element[] = [];
          if (
            element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            element instanceof HTMLSelectElement
          ) {
            candidates.push(...Array.from(element.labels ?? []));
          }
          const wrappingLabel = element.closest("label");
          if (wrappingLabel) candidates.push(wrappingLabel);
          const wrapper = element.parentElement;
          if (wrapper) {
            candidates.push(
              ...Array.from(
                wrapper.querySelectorAll(
                  '[role="checkbox"], [role="radio"], [role="combobox"], [role="textbox"], button',
                ),
              ).filter((candidate) => candidate !== element),
            );
          }
          return candidates.some(directlyRendered);
        };
        const visible = (element: Element) =>
          directlyRendered(element) || visibleAssociatedRepresentation(element);
        const outsidePageChrome = (element: Element) =>
          !element.closest(
            'nav, [role="navigation"], header, [role="banner"], footer, [role="contentinfo"]',
          );
        const privacyChrome = (element: Element) => {
          const container = element.closest(
            '[role="dialog"], [role="alertdialog"], [role="banner"], aside',
          );
          if (!container || container.closest('form, [role="form"]')) {
            return false;
          }
          const purpose = `${container.getAttribute("aria-label") ?? ""} ${container.textContent ?? ""}`;
          return /\b(cookie|consent|privacy|tracking preferences?)\b/i.test(
            purpose,
          );
        };
        const eligibleApplicationElement = (element: Element) =>
          visible(element) &&
          outsidePageChrome(element) &&
          !privacyChrome(element);
        const answerSelector =
          'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="listbox"], [role="spinbutton"], [role="radiogroup"], [role="radio"], [role="checkbox"]';
        const hasAnswers = Array.from(
          document.querySelectorAll(answerSelector),
        ).some(eligibleApplicationElement);
        const hasForms = Array.from(
          document.querySelectorAll('form, [role="form"]'),
        ).some(eligibleApplicationElement);
        const actionPattern =
          /\b(create\s+(?:account|profile)|continue|next|proceed|save|review|submit|send|complete|finish)\b/i;
        const hasApplicationAction = Array.from(
          document.querySelectorAll(
            'button, input[type="button"], input[type="submit"], input[type="image"], [role="button"], a[href]',
          ),
        ).some((element) => {
          if (!eligibleApplicationElement(element)) return false;
          const label =
            element.getAttribute("aria-label") ?? element.textContent ?? "";
          const globalSignIn = /\b(sign\s*in|log\s*in)\b/i.test(label);
          return (
            actionPattern.test(label) &&
            (!globalSignIn || Boolean(element.closest('form, [role="form"]')))
          );
        });
        const meaningfulStructure =
          hasAnswers || hasForms || hasApplicationAction;
        const staticEvidence = Array.from(
          document.querySelectorAll(
            "main, article, h1, h2, h3, p, a[href], img[alt]",
          ),
        ).some(visible);
        return {
          documentToken: scope.__ascentDocumentToken,
          mutationVersion:
            scope.__ascentApplicationObservation?.mutationVersion ?? 0,
          meaningfulStructure,
          staticDocument:
            document.readyState === "complete" &&
            Boolean(document.body?.isConnected) &&
            document.title.trim().length > 0 &&
            staticEvidence,
        };
      });
      const previous = observedFrames.get(frame);
      if (previous === undefined) {
        if (observation.initialized) observation.mutationVersion += 1;
      } else if (
        previous.documentToken !== readiness.documentToken ||
        previous.mutationVersion !== readiness.mutationVersion
      ) {
        observation.mutationVersion += 1;
      }
      observedFrames.set(frame, {
        documentToken: readiness.documentToken,
        mutationVersion: readiness.mutationVersion,
      });
      meaningfulStructure ||= readiness.meaningfulStructure;
      staticDocument ||= readiness.staticDocument;
    }
    for (const frame of observedFrames.keys()) {
      if (!currentFrameSet.has(frame)) observedFrames.delete(frame);
    }
    observation.initialized = true;
    return {
      mutationVersion: observation.mutationVersion,
      meaningfulStructure,
      staticDocument,
    };
  }

  private async disconnectMutationObservers(page: Page) {
    try {
      for (const frame of await this.observableApplicationFrames(page)) {
        await frame
          .evaluate(() => {
            const scope = globalThis as typeof globalThis & {
              __ascentApplicationObservation?: { observer: MutationObserver };
            };
            scope.__ascentApplicationObservation?.observer.disconnect();
            delete scope.__ascentApplicationObservation;
          })
          .catch(() => undefined);
      }
    } catch {
      // Page identity checks decide whether capture may continue.
    }
  }

  private async isSameOriginFrame(
    frame: Frame,
    mainFrame: Frame,
  ): Promise<boolean> {
    if (frame === mainFrame) return true;
    try {
      const owner = await frame.frameElement();
      try {
        const sandbox = await owner.getAttribute("sandbox");
        if (
          sandbox !== null &&
          !sandbox.toLowerCase().split(/\s+/).includes("allow-same-origin")
        ) {
          return false;
        }
      } finally {
        await owner.dispose();
      }
    } catch {
      return false;
    }
    const frameUrl = frame.url();
    if (frameUrl === "about:blank" || frameUrl === "about:srcdoc") {
      const parent = frame.parentFrame();
      return (
        parent !== null && (await this.isSameOriginFrame(parent, mainFrame))
      );
    }
    try {
      const mainUrl = new URL(mainFrame.url());
      const candidateUrl = new URL(frameUrl);
      return (
        (candidateUrl.protocol === "http:" ||
          candidateUrl.protocol === "https:") &&
        candidateUrl.origin === mainUrl.origin
      );
    } catch {
      return false;
    }
  }

  private async collectApplicationFrames(page: Page, generation: number) {
    const allFrames = this.framesInDocumentOrder(page);
    const omittedFrames = Math.max(
      0,
      allFrames.length - APPLICATION_PAGE_MODEL_LIMITS.frames,
    );
    const includedFrames = allFrames.slice(
      0,
      APPLICATION_PAGE_MODEL_LIMITS.frames,
    );
    const frameIndexes = new Map(
      includedFrames.map((frame, index) => [frame, index] as const),
    );
    const mainFrame = page.mainFrame();
    const frames: RawApplicationFrame[] = [];
    for (const frame of includedFrames) {
      if (this.mainDocumentGeneration !== generation) {
        throw controlledError(
          "PAGE_CHANGED_DURING_INSPECTION",
          APPLICATION_MODEL_CHANGED_MESSAGE,
        );
      }
      const parentIndex = frame.parentFrame()
        ? (frameIndexes.get(frame.parentFrame()!) ?? null)
        : null;
      const frameUrl = frame.url();
      const sameOrigin = await this.isSameOriginFrame(frame, mainFrame);
      if (!sameOrigin) {
        frames.push({
          parentIndex,
          title: "Embedded cross-origin content",
          url: safeFrameUrl(frameUrl),
          sameOrigin: false,
          accessible: false,
          content: null,
        });
        continue;
      }
      try {
        const documentToken = await this.readDocumentToken(frame);
        const content = await this.collectApplicationFrameContent(frame);
        const finalDocumentToken = await this.readDocumentToken(frame);
        if (
          !documentToken ||
          documentToken !== finalDocumentToken ||
          frame.url() !== frameUrl
        ) {
          throw controlledError(
            "PAGE_CHANGED_DURING_INSPECTION",
            APPLICATION_MODEL_CHANGED_MESSAGE,
          );
        }
        frames.push({
          parentIndex,
          title: content.title,
          url: safeFrameUrl(frameUrl),
          sameOrigin: true,
          accessible: true,
          content,
        });
      } catch (error) {
        if (isControlledAutomationError(error)) throw error;
        if (frame === mainFrame) {
          throw controlledError(
            "FRAME_INSPECTION_FAILED",
            "The main application frame could not be inspected.",
          );
        }
        frames.push({
          parentIndex,
          title: "Inaccessible embedded content",
          url: safeFrameUrl(frameUrl),
          sameOrigin: true,
          accessible: false,
          content: null,
        });
      }
    }
    return { frames, omittedFrames };
  }

  private readDocumentToken(frame: Frame): Promise<string | undefined> {
    return frame.evaluate(() => {
      const scope = globalThis as typeof globalThis & {
        __ascentDocumentToken?: string;
      };
      return scope.__ascentDocumentToken;
    });
  }

  private collectApplicationFrameContent(
    frame: Frame,
  ): Promise<RawApplicationFrameContent> {
    return frame.evaluate((limits) => {
      type SupportedControl =
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
        | HTMLElement;
      type Collection = keyof typeof omitted;
      const omitted = {
        forms: 0,
        sections: 0,
        questions: 0,
        controls: 0,
        options: 0,
        actions: 0,
        messages: 0,
        frames: 0,
      };
      const text = (value: string | null | undefined, limit: number) =>
        (value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
      const boundedElements = <T extends Element>(
        root: ParentNode,
        selector: string,
        limit: number,
        collection: Collection,
      ) => {
        const result: T[] = [];
        const elements = root.querySelectorAll<T>(selector);
        for (let index = 0; index < elements.length; index += 1) {
          if (result.length < limit) result.push(elements.item(index));
        }
        omitted[collection] += Math.max(0, elements.length - result.length);
        return result;
      };
      const hardHidden = (element: Element) => {
        let current: Element | null = element;
        while (current) {
          const html = current as HTMLElement;
          const style = window.getComputedStyle(html);
          if (
            html.hidden ||
            html.inert ||
            current.getAttribute("aria-hidden") === "true" ||
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.visibility === "collapse" ||
            style.contentVisibility === "hidden"
          ) {
            return true;
          }
          current = current.parentElement;
        }
        return false;
      };
      const hasCollapsedClipRegion = (style: CSSStyleDeclaration) => {
        const legacyClip = style.clip.match(
          /^rect\(\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px,?\s*(-?[\d.]+)px\s*\)$/,
        );
        if (legacyClip) {
          const [, top, right, bottom, left] = legacyClip.map(Number);
          if (right! <= left! || bottom! <= top!) return true;
        }
        if (/^(?:inset\(50%\)|circle\(0)/.test(style.clipPath)) {
          return true;
        }
        const polygon = style.clipPath.match(/^polygon\((.*)\)$/);
        if (!polygon) return false;
        const points = polygon[1]!
          .split(",")
          .map((point) => point.trim())
          .filter(Boolean);
        return (
          points.length > 1 && points.every((point) => point === points[0])
        );
      };
      const directlyRendered = (element: Element) => {
        if (hardHidden(element)) return false;
        let current: Element | null = element;
        let effectiveOpacity = 1;
        const rect = (element as HTMLElement).getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        if (
          Array.from((element as HTMLElement).getClientRects()).every(
            (clientRect) => clientRect.width <= 0 || clientRect.height <= 0,
          )
        ) {
          return false;
        }
        while (current) {
          const html = current as HTMLElement;
          const style = window.getComputedStyle(html);
          effectiveOpacity *= Number.parseFloat(style.opacity || "1");
          if (hasCollapsedClipRegion(style)) return false;
          if (current !== element && /(hidden|clip)/.test(style.overflow)) {
            const clippingRect = html.getBoundingClientRect();
            if (
              rect.right <= clippingRect.left ||
              rect.left >= clippingRect.right ||
              rect.bottom <= clippingRect.top ||
              rect.top >= clippingRect.bottom
            ) {
              return false;
            }
          }
          current = current.parentElement;
        }
        if (effectiveOpacity <= 0) return false;
        const pageWidth = Math.max(
          document.documentElement.clientWidth,
          document.documentElement.scrollWidth,
        );
        if (rect.right <= 0 || rect.left >= pageWidth) return false;
        if (window.getComputedStyle(element).position === "fixed") {
          return (
            rect.right > 0 &&
            rect.left < window.innerWidth &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight
          );
        }
        return true;
      };
      const visibleAssociatedRepresentation = (element: Element) => {
        if (hardHidden(element)) return false;
        const candidates: Element[] = [];
        if (
          element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement
        ) {
          candidates.push(...Array.from(element.labels ?? []));
        }
        const wrappingLabel = element.closest("label");
        if (wrappingLabel) candidates.push(wrappingLabel);
        const wrapper = element.parentElement;
        if (wrapper) {
          candidates.push(
            ...Array.from(
              wrapper.querySelectorAll(
                '[role="checkbox"], [role="radio"], [role="combobox"], [role="textbox"], button',
              ),
            ).filter((candidate) => candidate !== element),
          );
        }
        return candidates.some(directlyRendered);
      };
      const visible = (element: Element) =>
        directlyRendered(element) || visibleAssociatedRepresentation(element);
      const role = (element: Element) =>
        (element.getAttribute("role") ?? "").toLowerCase();
      const excludesEditableText = (element: Element) =>
        element.matches(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
        );
      const safeNodeText = (root: Node, limit: number) => {
        const parts: string[] = [];
        const visit = (node: Node) => {
          if (parts.join(" ").length >= limit) return;
          if (node.nodeType === Node.TEXT_NODE) {
            const value = text(node.nodeValue, limit);
            if (value) parts.push(value);
            return;
          }
          if (!(node instanceof Element)) return;
          if (
            excludesEditableText(node) ||
            node.matches('script, style, template, [aria-hidden="true"]')
          ) {
            return;
          }
          for (const child of Array.from(node.childNodes)) visit(child);
        };
        visit(root);
        return text(parts.join(" "), limit);
      };
      const referencedText = (
        element: Element,
        attribute: string,
        limit: number,
      ) => {
        const referenced = new Set<Element>();
        const parts: string[] = [];
        for (const id of (element.getAttribute(attribute) ?? "")
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 12)) {
          const target = document.getElementById(id);
          if (!target || referenced.has(target)) continue;
          referenced.add(target);
          const value = safeNodeText(target, limit);
          if (value) parts.push(value);
        }
        return text(parts.join(" "), limit);
      };
      const accessibleName = (element: Element) => {
        const labelled = referencedText(
          element,
          "aria-labelledby",
          limits.textLength,
        );
        if (labelled) return labelled;
        const aria = text(
          element.getAttribute("aria-label"),
          limits.textLength,
        );
        if (aria) return aria;
        if (
          element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement
        ) {
          const labels = text(
            Array.from(element.labels ?? [])
              .slice(0, 12)
              .map((label) => safeNodeText(label, limits.textLength))
              .join(" "),
            limits.textLength,
          );
          if (labels) return labels;
        }
        const wrappingLabelElement = element.closest("label");
        const wrappingLabel = wrappingLabelElement
          ? safeNodeText(wrappingLabelElement, limits.textLength)
          : "";
        if (wrappingLabel) return wrappingLabel;
        const title = text(element.getAttribute("title"), limits.textLength);
        if (title) return title;
        return text(element.getAttribute("placeholder"), limits.textLength);
      };
      const description = (element: Element) =>
        referencedText(element, "aria-describedby", 1)
          ? "Help text available."
          : null;
      const isSensitive = (element: Element) => {
        const autocomplete =
          "autocomplete" in element
            ? String((element as HTMLInputElement).autocomplete).toLowerCase()
            : "";
        const name =
          `${accessibleName(element)} ${element.getAttribute("name") ?? ""}`.toLowerCase();
        return (
          ["one-time-code", "cc-number", "cc-csc"].some((token) =>
            autocomplete.includes(token),
          ) ||
          /\b(credit card|card number|security code|cvv|one time code)\b/.test(
            name,
          )
        );
      };
      const controlType = (element: Element, groupSize = 1) => {
        const elementRole = role(element);
        if (
          element instanceof HTMLElement &&
          element.isContentEditable &&
          (elementRole === "textbox" || elementRole === "")
        ) {
          return "rich-text" as const;
        }
        if (element instanceof HTMLTextAreaElement) return "textarea" as const;
        if (element instanceof HTMLSelectElement) return "select" as const;
        if (elementRole === "combobox") return "combobox" as const;
        if (elementRole === "listbox") return "listbox" as const;
        if (elementRole === "spinbutton") return "spinbutton" as const;
        if (elementRole === "radiogroup") return "radio-group" as const;
        if (elementRole === "radio")
          return groupSize > 1 ? ("radio-group" as const) : ("radio" as const);
        if (elementRole === "checkbox")
          return groupSize > 1
            ? ("checkbox-group" as const)
            : ("checkbox" as const);
        if (elementRole === "button" || element instanceof HTMLButtonElement)
          return "button-like" as const;
        if (elementRole === "textbox")
          return element.getAttribute("aria-multiline") === "true"
            ? ("textarea" as const)
            : ("text" as const);
        if (!(element instanceof HTMLInputElement)) return "unknown" as const;
        if (element.type === "button") return "button-like" as const;
        if (element.type === "password") return "password" as const;
        if (element.type === "radio")
          return groupSize > 1 ? ("radio-group" as const) : ("radio" as const);
        if (element.type === "checkbox")
          return groupSize > 1
            ? ("checkbox-group" as const)
            : ("checkbox" as const);
        const types = {
          text: "text",
          email: "email",
          tel: "telephone",
          url: "url",
          number: "number",
          date: "date",
          month: "month",
          time: "time",
          file: "file",
        } as const;
        return types[element.type as keyof typeof types] ?? "unknown";
      };
      const controlSelector =
        'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="listbox"], [role="spinbutton"], [role="radiogroup"], [role="radio"], [role="checkbox"]';
      const pageChrome = (element: Element) =>
        Boolean(
          element.closest(
            'nav, [role="navigation"], header, [role="banner"], footer, [role="contentinfo"]',
          ),
        );
      const privacyChrome = (element: Element) => {
        const container = element.closest(
          '[role="dialog"], [role="alertdialog"], [role="banner"], aside',
        );
        if (!container || container.closest('form, [role="form"]'))
          return false;
        const purpose = `${accessibleName(container)} ${safeNodeText(
          container,
          limits.textLength,
        )}`;
        return /\b(cookie|consent|privacy|tracking preferences?)\b/i.test(
          purpose,
        );
      };
      const eligibleControls = Array.from(
        document.querySelectorAll<SupportedControl>(controlSelector),
      ).filter(
        (element) =>
          visible(element) &&
          !pageChrome(element) &&
          !privacyChrome(element) &&
          role(element) !== "button" &&
          !(element instanceof HTMLButtonElement),
      );
      const controls = eligibleControls.slice(0, limits.controls);
      omitted.controls += Math.max(
        0,
        eligibleControls.length - controls.length,
      );
      const visibleFormElements = Array.from(
        document.querySelectorAll<HTMLElement>('form, [role="form"]:not(form)'),
      ).filter(
        (element) =>
          visible(element) && !pageChrome(element) && !privacyChrome(element),
      );
      const formElements = visibleFormElements.slice(0, limits.forms);
      omitted.forms += Math.max(
        0,
        visibleFormElements.length - formElements.length,
      );
      const associatedForm = (
        control: SupportedControl,
      ): HTMLElement | null => {
        if (
          (control instanceof HTMLInputElement ||
            control instanceof HTMLTextAreaElement ||
            control instanceof HTMLSelectElement) &&
          control.form
        ) {
          return control.form;
        }
        return control.closest<HTMLElement>('form, [role="form"]');
      };
      const unassociated = controls.filter(
        (control) => associatedForm(control) === null,
      );
      const ungroupedContainer =
        unassociated.length > 0 ? ([document.body] as HTMLElement[]) : [];
      const allForms = [...formElements, ...ungroupedContainer];
      let totalSections = 0;
      let totalQuestions = 0;
      let totalControls = 0;
      let totalOptions = 0;
      const forms = allForms.map((formElement) => {
        const formControls = controls.filter((control) => {
          if (formElement === document.body)
            return unassociated.includes(control);
          return associatedForm(control) === formElement;
        });
        const availableSections = Math.max(0, limits.sections - totalSections);
        const fieldsets = boundedElements<HTMLElement>(
          formElement,
          'fieldset, [role="group"], [role="region"]',
          Math.min(limits.sections, availableSections),
          "sections",
        ).filter(visible);
        const groupedControls = new Set(
          fieldsets.flatMap((fieldset) =>
            formControls.filter(
              (control) =>
                control.closest('fieldset, [role="group"], [role="region"]') ===
                fieldset,
            ),
          ),
        );
        const includeRoot = groupedControls.size !== formControls.length;
        const maxSections = Math.min(limits.sections, availableSections);
        const sectionElements = (
          includeRoot ? [formElement, ...fieldsets] : fieldsets
        ).slice(0, maxSections);
        if (includeRoot && fieldsets.length >= maxSections)
          omitted.sections += 1;
        totalSections += sectionElements.length;
        const sections = sectionElements.map((sectionElement) => {
          const sectionControls = formControls.filter((control) => {
            const closestGroup = control.closest(
              'fieldset, [role="group"], [role="region"]',
            );
            return sectionElement === formElement
              ? closestGroup === null || closestGroup === formElement
              : closestGroup === sectionElement;
          });
          const grouped = new Map<string, SupportedControl[]>();
          for (const control of sectionControls) {
            const type = controlType(control);
            const isChoice = type === "radio" || type === "checkbox";
            const ariaGroup = isChoice
              ? control.closest('[role="radiogroup"], [role="group"]')
              : null;
            const firstInAriaGroup = ariaGroup
              ? sectionControls.find(
                  (candidate) =>
                    candidate.closest('[role="radiogroup"], [role="group"]') ===
                    ariaGroup,
                )
              : undefined;
            const key =
              isChoice && control instanceof HTMLInputElement && control.name
                ? `${type}:name:${control.name}`
                : ariaGroup
                  ? `${type}:aria:${sectionControls.indexOf(
                      firstInAriaGroup ?? control,
                    )}`
                  : `control:${sectionControls.indexOf(control)}`;
            const group = grouped.get(key) ?? [];
            group.push(control);
            grouped.set(key, group);
          }
          const availableQuestions = Math.max(
            0,
            limits.questions - totalQuestions,
          );
          const groups = Array.from(grouped.values()).slice(
            0,
            Math.min(limits.questions, availableQuestions),
          );
          omitted.questions += Math.max(0, grouped.size - groups.length);
          totalQuestions += groups.length;
          const questions = groups.map((group) => {
            const first = group[0]!;
            const labels = group
              .map(accessibleName)
              .filter(Boolean)
              .slice(0, 12);
            const label = text(
              first.closest("fieldset")?.querySelector("legend")?.textContent ??
                labels[0] ??
                "Unlabelled question",
              limits.textLength,
            );
            const groupedType = controlType(first, group.length);
            const controlElements =
              (groupedType === "radio-group" ||
                groupedType === "checkbox-group") &&
              group.length > 1
                ? [first]
                : group;
            const availableControls = Math.max(
              0,
              limits.controls - totalControls,
            );
            const includedControls = controlElements.slice(
              0,
              Math.min(limits.controls, availableControls),
            );
            omitted.controls += Math.max(
              0,
              controlElements.length - includedControls.length,
            );
            totalControls += includedControls.length;
            const controlsForQuestion = includedControls.map((control) => {
              const type = controlType(control, group.length);
              const nativeDisabled =
                "disabled" in control &&
                Boolean((control as HTMLInputElement).disabled);
              const nativeReadOnly =
                "readOnly" in control &&
                Boolean((control as HTMLInputElement).readOnly);
              const nativeRequired =
                "required" in control &&
                Boolean((control as HTMLInputElement).required);
              const controlledOptions: HTMLElement[] = [];
              for (const id of (control.getAttribute("aria-controls") ?? "")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 12)) {
                const container = document.getElementById(id);
                if (!container) continue;
                for (const option of Array.from(
                  container.querySelectorAll<HTMLElement>(
                    '[role="option"], [role="radio"], [role="checkbox"]',
                  ),
                )) {
                  controlledOptions.push(option);
                  if (controlledOptions.length >= limits.optionsPerGroup) break;
                }
                if (controlledOptions.length >= limits.optionsPerGroup) break;
              }
              const ownedOptions = Array.from(
                control.querySelectorAll<HTMLElement>(
                  '[role="option"], [role="radio"], [role="checkbox"]',
                ),
              ).slice(0, limits.optionsPerGroup);
              const optionElements: Element[] =
                control instanceof HTMLSelectElement
                  ? Array.from(control.options).slice(0, limits.optionsPerGroup)
                  : controlledOptions.length > 0
                    ? controlledOptions
                    : ownedOptions.length > 0
                      ? ownedOptions
                      : (type === "radio" ||
                            type === "radio-group" ||
                            type === "checkbox" ||
                            type === "checkbox-group") &&
                          group.length > 1
                        ? group.slice(0, limits.optionsPerGroup)
                        : type === "radio" ||
                            type === "radio-group" ||
                            type === "checkbox" ||
                            type === "checkbox-group"
                          ? [control]
                          : [];
              const rawOptionCount =
                control instanceof HTMLSelectElement
                  ? control.options.length
                  : controlledOptions.length > 0
                    ? controlledOptions.length
                    : ownedOptions.length > 0
                      ? ownedOptions.length
                      : type === "radio" ||
                          type === "radio-group" ||
                          type === "checkbox" ||
                          type === "checkbox-group"
                        ? group.length
                        : 0;
              const availableOptions = Math.max(
                0,
                limits.options - totalOptions,
              );
              const includedOptions = optionElements.slice(0, availableOptions);
              omitted.options += Math.max(
                0,
                rawOptionCount - includedOptions.length,
              );
              totalOptions += includedOptions.length;
              const numberAttribute = (name: string) => {
                const value = control.getAttribute(name);
                if (value === null || value.trim() === "") return null;
                const parsed = Number(value);
                return Number.isFinite(parsed) ? parsed : null;
              };
              const nativeType =
                control instanceof HTMLInputElement
                  ? control.type.toLowerCase()
                  : control instanceof HTMLTextAreaElement
                    ? "textarea"
                    : control instanceof HTMLSelectElement
                      ? control.multiple
                        ? "select-multiple"
                        : "select-one"
                      : role(control) || null;
              return {
                controlType: type,
                nativeType,
                accessibleName: accessibleName(control),
                required:
                  nativeRequired ||
                  control.getAttribute("aria-required") === "true",
                disabled:
                  nativeDisabled ||
                  control.getAttribute("aria-disabled") === "true",
                readOnly:
                  nativeReadOnly ||
                  control.getAttribute("aria-readonly") === "true",
                multiple:
                  (control instanceof HTMLSelectElement && control.multiple) ||
                  control.getAttribute("aria-multiselectable") === "true",
                constraints: {
                  minLength:
                    control instanceof HTMLInputElement ||
                    control instanceof HTMLTextAreaElement
                      ? control.minLength >= 0
                        ? control.minLength
                        : null
                      : null,
                  maxLength:
                    control instanceof HTMLInputElement ||
                    control instanceof HTMLTextAreaElement
                      ? control.maxLength >= 0
                        ? control.maxLength
                        : null
                      : null,
                  minValue: numberAttribute("min"),
                  maxValue: numberAttribute("max"),
                  step: numberAttribute("step"),
                  patternPresent:
                    control instanceof HTMLInputElement &&
                    control.hasAttribute("pattern"),
                },
                autocomplete:
                  "autocomplete" in control &&
                  text(
                    String((control as HTMLInputElement).autocomplete),
                    limits.textLength,
                  )
                    ? text(
                        String((control as HTMLInputElement).autocomplete),
                        limits.textLength,
                      )
                    : null,
                options: includedOptions.map((option) => ({
                  label:
                    option instanceof HTMLOptionElement
                      ? safeNodeText(option, limits.textLength) ||
                        text(option.label, limits.textLength)
                      : accessibleName(option) ||
                        safeNodeText(option, limits.textLength),
                  disabled:
                    option instanceof HTMLOptionElement
                      ? option.disabled
                      : option.getAttribute("aria-disabled") === "true" ||
                        (option instanceof HTMLInputElement && option.disabled),
                })),
              };
            });
            const hasValidationMessage = group.some((control) => {
              if (control.getAttribute("aria-invalid") === "true") return true;
              if (
                text(control.getAttribute("data-error-message"), 1) ||
                text(control.getAttribute("data-validation-message"), 1)
              ) {
                return true;
              }
              return (control.getAttribute("aria-errormessage") ?? "")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 12)
                .some((id) =>
                  text(document.getElementById(id)?.textContent, 1),
                );
            });
            return {
              label,
              description: description(first),
              required: controlsForQuestion.some((control) => control.required),
              disabled:
                controlsForQuestion.length > 0 &&
                controlsForQuestion.every((control) => control.disabled),
              readOnly:
                controlsForQuestion.length > 0 &&
                controlsForQuestion.every((control) => control.readOnly),
              validationState: hasValidationMessage
                ? ("invalid" as const)
                : ("unknown" as const),
              controls: controlsForQuestion,
              validationMessages: hasValidationMessage
                ? [
                    {
                      severity: "error" as const,
                      text: "Validation message available.",
                    },
                  ]
                : [],
            };
          });
          const heading = sectionElement.querySelector(
            ':scope > legend, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6, :scope > [role="heading"]',
          );
          return {
            title: text(
              (heading ? safeNodeText(heading, limits.textLength) : "") ||
                referencedText(
                  sectionElement,
                  "aria-labelledby",
                  limits.textLength,
                ) ||
                sectionElement.getAttribute("aria-label") ||
                "Application",
              limits.textLength,
            ),
            description: description(sectionElement),
            questions,
          };
        });
        return {
          accessibleName:
            formElement === document.body
              ? ""
              : accessibleName(formElement) ||
                text(
                  document.querySelector("h1")?.textContent,
                  limits.textLength,
                ) ||
                "Application",
          sections,
          ungrouped: formElement === document.body,
        };
      });
      const isApplicationAction = (element: HTMLElement) => {
        const elementRole = role(element);
        const nativeType =
          element instanceof HTMLButtonElement ||
          element instanceof HTMLInputElement
            ? element.type.toLowerCase()
            : "";
        const applicationScope = element.closest(
          'form, [role="form"], main, [role="main"]',
        );
        if (
          pageChrome(element) ||
          privacyChrome(element) ||
          applicationScope === null
        )
          return false;
        if (nativeType === "submit" || nativeType === "image") return true;
        const label =
          accessibleName(element) || safeNodeText(element, limits.textLength);
        if (
          /\b(create|register|join)\b.*\b(account|profile)\b|\b(sign in|signin|log in|login)\b|\b(add)\b.*\b(another|more)\b|\b(remove|delete|upload|attach|cancel|discard|back|previous|return|review|check|save|continue|next|proceed|submit|send|complete|finish)\b/i.test(
            label,
          )
        ) {
          return true;
        }
        return (
          elementRole === "button" &&
          Boolean(element.closest('form, [role="form"]'))
        );
      };
      const candidateActions = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, input[type="button"], input[type="submit"], input[type="reset"], input[type="image"], [role="button"], a[href]',
        ),
      ).filter(
        (element) =>
          visible(element) &&
          !isSensitive(element) &&
          isApplicationAction(element),
      );
      const actionElements = candidateActions.slice(0, limits.actions);
      omitted.actions += Math.max(
        0,
        candidateActions.length - actionElements.length,
      );
      const actions = actionElements
        .map((element) => {
          const nativeForm =
            element instanceof HTMLButtonElement ||
            element instanceof HTMLInputElement
              ? element.form
              : null;
          const containingForm = element.closest<HTMLElement>(
            'form, [role="form"]',
          );
          const form = nativeForm ?? containingForm;
          const label =
            accessibleName(element) ||
            (element instanceof HTMLInputElement && element.type === "submit"
              ? "Submit"
              : text(element.textContent, limits.textLength));
          return {
            formIndex: form ? formElements.indexOf(form as HTMLElement) : null,
            label,
            disabled:
              ("disabled" in element &&
                Boolean((element as HTMLButtonElement).disabled)) ||
              element.getAttribute("aria-disabled") === "true",
          };
        })
        .filter((action) => action.label.length > 0);
      const messageElements = boundedElements<HTMLElement>(
        document,
        '[role="alert"], [role="status"], [aria-live], [aria-invalid="true"]',
        limits.pageMessages,
        "messages",
      ).filter(visible);
      const messages = messageElements
        .map((element) => {
          const candidates = [
            element.getAttribute("aria-errormessage"),
            element.getAttribute("data-error-message"),
            element.getAttribute("data-validation-message"),
            role(element) === "alert" || role(element) === "status"
              ? element.textContent
              : null,
          ];
          const rawMessage = text(
            candidates.find((candidate) => text(candidate, 1)) ?? "",
            1,
          );
          const messageText = rawMessage ? "Page message available." : "";
          const elementRole = role(element);
          return {
            formIndex: null,
            sectionIndex: null,
            questionIndex: null,
            severity:
              elementRole === "alert" ||
              element.getAttribute("aria-invalid") === "true"
                ? ("error" as const)
                : elementRole === "status"
                  ? ("info" as const)
                  : ("warning" as const),
            text: messageText,
          };
        })
        .filter((message) => message.text.length > 0);
      return {
        title: text(document.title, limits.textLength),
        forms,
        actions,
        messages,
        omitted,
      };
    }, APPLICATION_PAGE_MODEL_LIMITS);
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
