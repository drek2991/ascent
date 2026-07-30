import { contextBridge, ipcRenderer } from "electron";
import {
  IPC_CHANNELS,
  isApplicationPageModelV2,
  isCreateFillPlanRequestV2,
  type ApplicationMetadataResponse,
  type ApplicationPageModelV2,
  type AscentApi,
  type AutomationOperationResult,
  type AutomationProtocolError,
  type AutomationSessionStatus,
  type AutomationWorkerStatus,
  type BrowserCloseResult,
  type BrowserLaunchResult,
  type BrowserStatusResult,
  type CreateFillPlanRequestV2,
  type FillPlanV2,
  type HealthCheckResponse,
  type PageInspectionSnapshot,
  type ProposedAnswerValueV2,
  type ProposedControlAnswerV2,
  type SessionCloseResult,
  type SessionInitializeResult,
} from "@ascent/shared";

type TrustedDraftPolicy = "draftable" | "manual-only" | "prohibited";
interface TrustedDraftControlPolicy {
  draftPolicy: TrustedDraftPolicy;
  allowedAnswerTypes: ProposedAnswerValueV2["type"][];
  allowedOptionIds: Set<string>;
}
interface TrustedDraftPolicyCache {
  pageInstanceId: string;
  applicationViewId: string;
  snapshotId: string;
  questions: Map<string, { controls: Map<string, TrustedDraftControlPolicy> }>;
}

const SAFE_DRAFT_ERROR: AutomationProtocolError = {
  code: "FILL_PLAN_INVALID",
  message: "The fill plan request is invalid or exceeds its safe limits.",
};
let trustedDraftPolicyCache: TrustedDraftPolicyCache | null = null;

function clearTrustedDraftPolicy() {
  trustedDraftPolicyCache = null;
}

function policyForControl(
  model: ApplicationPageModelV2,
  question: ApplicationPageModelV2["questions"][number],
  control: ApplicationPageModelV2["questions"][number]["controls"][number],
): TrustedDraftControlPolicy {
  if (
    question.answerPolicy.policy === "prohibited" ||
    control.controlType === "password"
  ) {
    return {
      draftPolicy: "prohibited",
      allowedAnswerTypes: [],
      allowedOptionIds: new Set(),
    };
  }
  if (
    question.answerPolicy.policy === "manual-only" ||
    control.disabled ||
    control.readOnly ||
    control.choiceCardinality === "unknown" ||
    ["file", "rich-text", "unknown", "radio"].includes(control.controlType) ||
    control.truncated ||
    question.truncated ||
    model.identityReliability !== "reliable"
  ) {
    return {
      draftPolicy: "manual-only",
      allowedAnswerTypes: [],
      allowedOptionIds: new Set(),
    };
  }
  const allowedAnswerTypes: ProposedAnswerValueV2["type"][] = [];
  if (
    [
      "text",
      "email",
      "telephone",
      "url",
      "number",
      "date",
      "month",
      "time",
      "textarea",
      "spinbutton",
    ].includes(control.controlType)
  )
    allowedAnswerTypes.push("text");
  if (control.controlType === "checkbox" && control.options.length === 0)
    allowedAnswerTypes.push("boolean");
  if (control.choiceCardinality === "single")
    allowedAnswerTypes.push("single-option");
  if (control.choiceCardinality === "multiple")
    allowedAnswerTypes.push("multi-option");
  return {
    draftPolicy: allowedAnswerTypes.length > 0 ? "draftable" : "manual-only",
    allowedAnswerTypes,
    allowedOptionIds: new Set(control.options.map((option) => option.optionId)),
  };
}

function replaceTrustedDraftPolicy(model: ApplicationPageModelV2) {
  const questions = new Map<
    string,
    { controls: Map<string, TrustedDraftControlPolicy> }
  >();
  for (const question of model.questions) {
    const controls = new Map<string, TrustedDraftControlPolicy>();
    for (const control of question.controls)
      controls.set(
        control.controlId,
        policyForControl(model, question, control),
      );
    questions.set(question.questionId, { controls });
  }
  trustedDraftPolicyCache = {
    pageInstanceId: model.pageInstanceId,
    applicationViewId: model.applicationViewId,
    snapshotId: model.snapshotId,
    questions,
  };
}

function trustedModelResult(
  result: AutomationOperationResult<ApplicationPageModelV2>,
): AutomationOperationResult<ApplicationPageModelV2> {
  if (result.ok && isApplicationPageModelV2(result.value))
    replaceTrustedDraftPolicy(result.value);
  else clearTrustedDraftPolicy();
  return result;
}

function localFillPlanFailure(): Promise<
  AutomationOperationResult<FillPlanV2>
> {
  return Promise.resolve({ ok: false, error: SAFE_DRAFT_ERROR });
}

function answerAllowed(
  answer: ProposedAnswerValueV2,
  policy: TrustedDraftControlPolicy,
) {
  if (!policy.allowedAnswerTypes.includes(answer.type)) return false;
  if (answer.type === "single-option")
    return policy.allowedOptionIds.has(answer.optionId);
  if (answer.type === "multi-option")
    return answer.optionIds.every((id) => policy.allowedOptionIds.has(id));
  return true;
}

function sanitizeTrustedFillPlanRequest(request: CreateFillPlanRequestV2) {
  if (!isCreateFillPlanRequestV2(request)) return null;
  const cache = trustedDraftPolicyCache;
  if (
    !cache ||
    cache.pageInstanceId !== request.pageInstanceId ||
    cache.applicationViewId !== request.applicationViewId ||
    cache.snapshotId !== request.snapshotId
  )
    return null;

  const questionIds = new Set<string>();
  const controlIds = new Set<string>();
  const proposedAnswers: CreateFillPlanRequestV2["proposedAnswers"] = [];
  for (const proposedQuestion of request.proposedAnswers) {
    if (questionIds.has(proposedQuestion.questionId)) return null;
    questionIds.add(proposedQuestion.questionId);
    const trustedQuestion = cache.questions.get(proposedQuestion.questionId);
    if (!trustedQuestion) return null;
    const controlAnswers: ProposedControlAnswerV2[] = [];
    for (const proposedControl of proposedQuestion.controlAnswers) {
      if (controlIds.has(proposedControl.controlId)) return null;
      controlIds.add(proposedControl.controlId);
      const trustedControl = trustedQuestion.controls.get(
        proposedControl.controlId,
      );
      if (!trustedControl) return null;
      if (trustedControl.draftPolicy !== "draftable") {
        controlAnswers.push({
          controlId: proposedControl.controlId,
          attempt: "prohibited",
        });
        continue;
      }
      if (
        !("answer" in proposedControl) ||
        !answerAllowed(proposedControl.answer, trustedControl)
      )
        return null;
      controlAnswers.push(structuredClone(proposedControl));
    }
    proposedAnswers.push({
      questionId: proposedQuestion.questionId,
      controlAnswers,
    });
  }
  return { ...request, proposedAnswers };
}

async function captureApplicationModel() {
  clearTrustedDraftPolicy();
  try {
    const result = (await ipcRenderer.invoke(
      IPC_CHANNELS.getCurrentApplicationPageModel,
    )) as AutomationOperationResult<ApplicationPageModelV2>;
    return trustedModelResult(result);
  } catch (error) {
    clearTrustedDraftPolicy();
    throw error;
  }
}

const ascentApi: AscentApi = Object.freeze({
  getApplicationMetadata: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.getApplicationMetadata,
    ) as Promise<ApplicationMetadataResponse>,
  healthCheck: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.healthCheck,
    ) as Promise<HealthCheckResponse>,
  startAutomationWorker: () =>
    ipcRenderer.invoke(IPC_CHANNELS.startAutomationWorker) as Promise<
      AutomationOperationResult<AutomationWorkerStatus>
    >,
  stopAutomationWorker: async () => {
    clearTrustedDraftPolicy();
    return ipcRenderer.invoke(IPC_CHANNELS.stopAutomationWorker) as Promise<
      AutomationOperationResult<AutomationWorkerStatus>
    >;
  },
  getAutomationWorkerStatus: () =>
    ipcRenderer.invoke(
      IPC_CHANNELS.getAutomationWorkerStatus,
    ) as Promise<AutomationWorkerStatus>,
  initializeAutomationSession: () =>
    ipcRenderer.invoke(IPC_CHANNELS.initializeAutomationSession) as Promise<
      AutomationOperationResult<SessionInitializeResult>
    >,
  getAutomationSessionStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getAutomationSessionStatus) as Promise<
      AutomationOperationResult<AutomationSessionStatus>
    >,
  closeAutomationSession: async () => {
    clearTrustedDraftPolicy();
    return ipcRenderer.invoke(IPC_CHANNELS.closeAutomationSession) as Promise<
      AutomationOperationResult<SessionCloseResult>
    >;
  },
  launchBrowser: () =>
    ipcRenderer.invoke(IPC_CHANNELS.launchBrowser) as Promise<
      AutomationOperationResult<BrowserLaunchResult>
    >,
  getBrowserStatus: async () => {
    const result = (await ipcRenderer.invoke(
      IPC_CHANNELS.getBrowserStatus,
    )) as AutomationOperationResult<BrowserStatusResult>;
    if (result.ok && result.value.capturedApplicationViewStatus !== "current")
      clearTrustedDraftPolicy();
    return result;
  },
  inspectApplicationUrl: async (url: string) => {
    clearTrustedDraftPolicy();
    return ipcRenderer.invoke(
      IPC_CHANNELS.inspectApplicationUrl,
      url,
    ) as Promise<AutomationOperationResult<PageInspectionSnapshot>>;
  },
  getCurrentApplicationPageModel: captureApplicationModel,
  refreshCurrentApplicationPageModel: captureApplicationModel,
  createCurrentPageFillPlan: (request: CreateFillPlanRequestV2) => {
    const trustedRequest = sanitizeTrustedFillPlanRequest(request);
    return trustedRequest
      ? (ipcRenderer.invoke(
          IPC_CHANNELS.createCurrentPageFillPlan,
          trustedRequest,
        ) as Promise<AutomationOperationResult<FillPlanV2>>)
      : localFillPlanFailure();
  },
  closeBrowser: async () => {
    clearTrustedDraftPolicy();
    return ipcRenderer.invoke(IPC_CHANNELS.closeBrowser) as Promise<
      AutomationOperationResult<BrowserCloseResult>
    >;
  },
});

contextBridge.exposeInMainWorld("ascent", ascentApi);
