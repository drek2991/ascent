import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ApplicationPageModelV1,
  ApplicationQuestionV1,
  ApplicationStructuralConstraintsV1,
  AutomationProtocolError,
  FillPlanDisposition,
  FillPlanV1,
  ProposedAnswerV1,
} from "@ascent/shared";
import type { ShellState } from "./shell";
import {
  canCaptureApplicationPageModel,
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
  buildFillPlanRequest,
  canStartWorker,
  canStopWorker,
  countApplicationPageModel,
  describeMissingRequiredReason,
  draftControlCategory,
  displayOperationalError,
  getApplicationPageModelPresentation,
  inspectAndCaptureApplicationPageModel,
  listDraftControls,
  loadShellState,
  refreshApplicationPageModel,
  shortenModelId,
  shouldClearApplicationPageModel,
} from "./shell";

function ModelIdentifier({ value }: { value: string }) {
  return <code className="model-id">{shortenModelId(value)}</code>;
}

function describeExistingAnswer(
  value: ApplicationQuestionV1["hasExistingAnswer"],
) {
  if (value === true) return "Existing answer observed";
  if (value === false) return "No existing answer observed";
  return "Existing answer unknown";
}

function describeConstraints(constraints: ApplicationStructuralConstraintsV1) {
  const descriptions = [
    constraints.minLength === null
      ? null
      : `minimum length ${constraints.minLength}`,
    constraints.maxLength === null
      ? null
      : `maximum length ${constraints.maxLength}`,
    constraints.minValue === null ? null : `minimum ${constraints.minValue}`,
    constraints.maxValue === null ? null : `maximum ${constraints.maxValue}`,
    constraints.step === null ? null : `step ${constraints.step}`,
    constraints.patternPresent ? "pattern constraint" : null,
  ].filter((description): description is string => description !== null);
  return descriptions.length === 0
    ? "No structural constraints observed"
    : descriptions.join(" · ");
}

function QuestionList({
  questions,
  label,
}: {
  questions: ApplicationQuestionV1[];
  label: string;
}) {
  if (questions.length === 0) return null;

  return (
    <section className="question-group" aria-label={label}>
      <h6 className="question-group-heading">{label}</h6>
      <div className="question-list">
        {questions.map((question, questionIndex) => (
          <article className="model-question" key={question.questionId}>
            <div className="model-item-heading compact">
              <div>
                <span className="model-index">
                  Question {questionIndex + 1} · order {question.order}
                </span>
                <h6>{question.label || "Unlabelled question"}</h6>
              </div>
              <ModelIdentifier value={question.questionId} />
            </div>
            {question.description && (
              <p className="model-description">{question.description}</p>
            )}
            <p className="attribute-line">
              {question.required ? "Required" : "Optional"} ·{" "}
              {question.disabled ? "disabled" : "enabled"} ·{" "}
              {question.readOnly ? "read-only" : "editable"} · validation{" "}
              {question.validationState} ·{" "}
              {describeExistingAnswer(question.hasExistingAnswer)}
              {question.truncated ? " · question metadata truncated" : ""}
            </p>
            <p className="attribute-line">
              {describeConstraints(question.constraints)}
            </p>

            <div className="control-list">
              {question.controls.map((control) => (
                <div className="model-control" key={control.controlId}>
                  <div className="control-heading">
                    <strong>
                      {control.accessibleName || "Unnamed control"}
                    </strong>
                    <span className="control-kind">{control.controlType}</span>
                  </div>
                  <p className="attribute-line">
                    <ModelIdentifier value={control.controlId} /> · order{" "}
                    {control.order} ·{" "}
                    {control.required ? "required" : "optional"}
                    {control.disabled ? " · disabled" : " · enabled"}
                    {control.readOnly ? " · read-only" : " · editable"}
                    {control.multiple ? " · multiple" : " · single"} ·{" "}
                    {describeExistingAnswer(control.hasExistingAnswer)}
                    {control.nativeType
                      ? ` · native type ${control.nativeType}`
                      : ""}
                    {control.autocomplete
                      ? ` · autocomplete ${control.autocomplete}`
                      : ""}
                    {control.truncated ? " · options truncated" : ""}
                  </p>
                  <p className="attribute-line">
                    {describeConstraints(control.constraints)}
                  </p>
                  {control.options.length > 0 && (
                    <ul className="option-list" aria-label="Observed options">
                      {control.options.map((option) => (
                        <li key={option.id}>
                          <span>{option.label || "Unnamed option"}</span>
                          <span>
                            order {option.order}
                            {option.disabled ? " · disabled" : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {question.validationMessages.length > 0 && (
              <ul className="message-list validation-list">
                {question.validationMessages.map((message) => (
                  <li key={message.messageId} data-severity={message.severity}>
                    <strong>{message.severity}</strong>
                    <span>{message.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function AnswerDrafts({
  model,
  drafts,
  onChange,
}: {
  model: ApplicationPageModelV1;
  drafts: ReadonlyMap<string, ProposedAnswerV1>;
  onChange: (answer: ProposedAnswerV1 | null, controlId: string) => void;
}) {
  return (
    <section className="draft-section" aria-labelledby="draft-heading">
      <p className="eyebrow">Local answer draft</p>
      <h3 id="draft-heading">Proposed answers</h3>
      <p className="summary-note">
        Drafts remain in memory and are tied to this page and snapshot.
      </p>
      <div className="draft-list">
        {listDraftControls(model).map((binding) => {
          const { question, control } = binding;
          const category = draftControlCategory(binding);
          const draft = drafts.get(control.controlId);
          const label =
            question.label || control.accessibleName || "Unlabelled question";
          if (category !== "supported") {
            return (
              <article className="draft-control" key={control.controlId}>
                <strong>{label}</strong>
                <span className={`draft-classification ${category}`}>
                  {category === "password"
                    ? "Manual entry required in Chrome — not accepted by Ascent"
                    : category === "prohibited"
                      ? "Protected identification field — prohibited"
                      : category === "manual-only"
                        ? "Manual-only control"
                        : "Unavailable for planning — review in Chrome"}
                </span>
              </article>
            );
          }
          const update = (answer: ProposedAnswerV1["answer"] | null) =>
            onChange(
              answer
                ? {
                    questionId: question.questionId,
                    controlId: control.controlId,
                    answer,
                  }
                : null,
              control.controlId,
            );
          if (control.controlType === "checkbox" && !control.multiple) {
            return (
              <label
                className="draft-control checkbox-draft"
                key={control.controlId}
              >
                <input
                  type="checkbox"
                  checked={
                    draft?.answer.type === "boolean"
                      ? draft.answer.value
                      : false
                  }
                  onChange={(event) =>
                    update({ type: "boolean", value: event.target.checked })
                  }
                />
                <span>{label}</span>
              </label>
            );
          }
          const multiple =
            control.multiple || control.controlType === "checkbox-group";
          if (control.options.length > 0) {
            const selected =
              draft?.answer.type === "single-option"
                ? [draft.answer.optionId]
                : draft?.answer.type === "multi-option"
                  ? draft.answer.optionIds
                  : [];
            return (
              <label className="draft-control" key={control.controlId}>
                <span>{label}</span>
                <select
                  multiple={multiple}
                  value={selected}
                  onChange={(event) => {
                    const optionIds = Array.from(
                      event.target.selectedOptions,
                      (option) => option.value,
                    );
                    if (optionIds.length === 0) update(null);
                    else if (multiple)
                      update({ type: "multi-option", optionIds });
                    else
                      update({
                        type: "single-option",
                        optionId: optionIds[0]!,
                      });
                  }}
                >
                  {!multiple && <option value="">Select an option</option>}
                  {control.options.map((option) => (
                    <option
                      key={option.id}
                      value={option.id}
                      disabled={option.disabled}
                    >
                      {option.label || "Unnamed option"}
                    </option>
                  ))}
                </select>
              </label>
            );
          }
          const value = draft?.answer.type === "text" ? draft.answer.value : "";
          const textType =
            control.controlType === "email" ||
            control.controlType === "url" ||
            control.controlType === "date" ||
            control.controlType === "month" ||
            control.controlType === "time" ||
            control.controlType === "number"
              ? control.controlType
              : control.controlType === "telephone"
                ? "tel"
                : "text";
          return (
            <label className="draft-control" key={control.controlId}>
              <span>{label}</span>
              {control.controlType === "textarea" ? (
                <textarea
                  value={value}
                  maxLength={Math.min(
                    control.constraints.maxLength ?? 5_000,
                    5_000,
                  )}
                  onChange={(event) =>
                    update({ type: "text", value: event.target.value })
                  }
                />
              ) : (
                <input
                  type={textType}
                  value={value}
                  maxLength={Math.min(
                    control.constraints.maxLength ?? 5_000,
                    5_000,
                  )}
                  min={control.constraints.minValue ?? undefined}
                  max={control.constraints.maxValue ?? undefined}
                  onChange={(event) =>
                    update({ type: "text", value: event.target.value })
                  }
                />
              )}
            </label>
          );
        })}
      </div>
    </section>
  );
}

const PLAN_GROUPS: Array<{ disposition: FillPlanDisposition; title: string }> =
  [
    { disposition: "ready", title: "Ready" },
    { disposition: "needs-review", title: "Needs review" },
    { disposition: "manual-only", title: "Manual-only" },
    { disposition: "prohibited", title: "Prohibited" },
    { disposition: "invalid", title: "Invalid" },
  ];

function FillPlanReview({ plan }: { plan: FillPlanV1 }) {
  return (
    <section className="fill-plan" aria-labelledby="fill-plan-heading">
      <div className="model-heading-row">
        <div>
          <p className="eyebrow">Validated plan</p>
          <h3 id="fill-plan-heading">Dry-run fill plan</h3>
        </div>
        <span className="model-revision">{plan.status}</span>
      </div>
      <p className="dry-run-notice">
        Dry run only — no changes have been made to Chrome.
      </p>
      {PLAN_GROUPS.map(({ disposition, title }) => {
        const entries = plan.entries.filter(
          (entry) => entry.disposition === disposition,
        );
        if (entries.length === 0) return null;
        return (
          <section className="plan-group" key={disposition}>
            <h4>{title}</h4>
            <ul className="plan-entry-list">
              {entries.map((entry) => (
                <li key={entry.planEntryId}>
                  <div>
                    <strong>
                      {entry.questionLabel || "Unlabelled question"}
                    </strong>
                    <span>
                      {entry.controlKind} · {entry.reasonCodes.join(", ")}
                    </span>
                    {entry.review.text !== null && (
                      <span>
                        {entry.review.text}
                        {entry.review.truncated ? "…" : ""}
                      </span>
                    )}
                  </div>
                  <span>{entry.required ? "Required" : "Optional"}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section className="plan-group">
        <h4>Missing required</h4>
        {plan.missingRequired.length === 0 ? (
          <p className="empty-model">
            No known required questions are missing.
          </p>
        ) : (
          <ul className="plan-entry-list">
            {plan.missingRequired.map((entry) => (
              <li key={`${entry.questionId}-${entry.controlId}`}>
                <strong>
                  {entry.questionLabel || "Unlabelled required question"}
                </strong>
                <span>{describeMissingRequiredReason(entry.reason)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function ModelView({ model }: { model: ApplicationPageModelV1 }) {
  const counts = countApplicationPageModel(model);
  const omitted = model.truncation.omitted;
  const presentationNotices = getApplicationPageModelPresentation(
    model.stabilizationStatus,
    model.truncation.truncated,
  );

  return (
    <section className="model-result" aria-labelledby="model-heading">
      <div className="model-heading-row">
        <div>
          <p className="eyebrow">Read-only capture</p>
          <h3 id="model-heading">Application page model</h3>
        </div>
        <span className="model-revision">Revision {model.revision}</span>
      </div>

      <dl className="model-grid model-metadata">
        <div>
          <dt>Page</dt>
          <dd>
            {model.title || "Untitled"} ·{" "}
            <ModelIdentifier value={model.pageInstanceId} />
          </dd>
        </div>
        <div>
          <dt>Sanitized requested URL</dt>
          <dd>{model.requestedUrl}</dd>
        </div>
        <div>
          <dt>Sanitized final URL</dt>
          <dd>{model.finalUrl}</dd>
        </div>
        <div>
          <dt>Probable ATS</dt>
          <dd>{model.probableAts}</dd>
        </div>
        <div>
          <dt>ATS evidence</dt>
          <dd>
            {model.atsEvidence.length > 0
              ? model.atsEvidence.join(" · ")
              : "No ATS evidence observed"}
          </dd>
        </div>
        <div>
          <dt>Snapshot</dt>
          <dd>
            <ModelIdentifier value={model.snapshotId} />
          </dd>
        </div>
        <div>
          <dt>Captured</dt>
          <dd>{new Date(model.capturedAt).toLocaleString()}</dd>
        </div>
        <div>
          <dt>Model version</dt>
          <dd>{model.applicationPageModelVersion}</dd>
        </div>
      </dl>

      <dl className="model-grid page-summary" aria-label="Main page summary">
        <div>
          <dt>Visible forms</dt>
          <dd>{model.mainPageSummary.visibleFormCount}</dd>
        </div>
        <div>
          <dt>Visible questions</dt>
          <dd>{model.mainPageSummary.visibleQuestionCount}</dd>
        </div>
        <div>
          <dt>Visible controls</dt>
          <dd>{model.mainPageSummary.visibleControlCount}</dd>
        </div>
        <div>
          <dt>Visible actions</dt>
          <dd>{model.mainPageSummary.visibleActionCount}</dd>
        </div>
      </dl>

      <dl className="model-counts" aria-label="Captured collection counts">
        {Object.entries(counts).map(([collection, count]) => (
          <div key={collection}>
            <dt>{collection}</dt>
            <dd>
              {count}
              {omitted[collection as keyof typeof omitted] > 0
                ? ` (+${omitted[collection as keyof typeof omitted]} omitted)`
                : ""}
            </dd>
          </div>
        ))}
      </dl>

      <div className="model-notices" aria-live="polite">
        {presentationNotices.map((notice) => (
          <div
            className={`model-notice ${notice.tone}`}
            key={notice.kind}
            role={notice.tone === "warning" ? "status" : undefined}
          >
            <strong>{notice.title}</strong>
            <span>
              {notice.detail}
              {notice.kind === "truncation" &&
                model.truncation.reasons.length > 0 && (
                  <>
                    {" "}
                    Limited collections: {model.truncation.reasons.join(", ")}.
                  </>
                )}
            </span>
          </div>
        ))}
      </div>

      <div className="model-stack">
        {model.frames
          .filter((frame) => frame.mainFrame)
          .map((frame) => (
            <QuestionList
              key={`${frame.frameId}-ungrouped`}
              questions={frame.ungroupedQuestions}
              label="Page questions outside forms"
            />
          ))}

        {model.forms.length === 0 ? (
          <p className="empty-model">No application forms were observed.</p>
        ) : (
          model.forms.map((form, formIndex) => (
            <article className="model-form" key={form.formId}>
              <div className="model-item-heading">
                <div>
                  <span className="model-index">
                    Form {formIndex + 1} · order {form.order}
                  </span>
                  <h4>{form.accessibleName || "Unnamed form"}</h4>
                </div>
                <ModelIdentifier value={form.formId} />
              </div>
              <p className="model-reference">
                Frame <ModelIdentifier value={form.frameId} /> ·{" "}
                {form.visibleQuestionCount} visible questions ·{" "}
                {form.visibleControlCount} visible controls
                {form.truncated ? " · form metadata truncated" : ""}
              </p>

              {form.sections.map((section, sectionIndex) => (
                <section className="model-section" key={section.sectionId}>
                  <div className="model-item-heading">
                    <div>
                      <span className="model-index">
                        Section {sectionIndex + 1} · order {section.order}
                      </span>
                      <h5>{section.title || "Untitled section"}</h5>
                    </div>
                    <ModelIdentifier value={section.sectionId} />
                  </div>
                  {section.description && (
                    <p className="model-description">{section.description}</p>
                  )}
                  {section.truncated && (
                    <p className="attribute-line">Section metadata truncated</p>
                  )}
                  <QuestionList
                    questions={section.questions}
                    label="Section questions"
                  />
                </section>
              ))}
            </article>
          ))
        )}
      </div>

      <section className="model-summary" aria-labelledby="actions-heading">
        <h4 id="actions-heading">Observed actions</h4>
        <p className="summary-note">
          Listed as metadata only; actions cannot be run here.
        </p>
        {model.actions.length === 0 ? (
          <p className="empty-model">No actions were observed.</p>
        ) : (
          <ul className="summary-list">
            {model.actions.map((action) => (
              <li key={action.actionId}>
                <div>
                  <strong>{action.label || "Unnamed action"}</strong>
                  <span>
                    {action.actionType} · order {action.order}
                    {action.disabled ? " · disabled" : " · enabled"}
                    {action.dangerous
                      ? " · dangerous submit boundary (read-only)"
                      : ""}
                  </span>
                </div>
                <span>
                  <ModelIdentifier value={action.actionId} /> · frame{" "}
                  <ModelIdentifier value={action.frameId} />
                  {action.formId && (
                    <>
                      {" "}
                      · form <ModelIdentifier value={action.formId} />
                    </>
                  )}
                  {action.sectionId && (
                    <>
                      {" "}
                      · section <ModelIdentifier value={action.sectionId} />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="model-summary" aria-labelledby="messages-heading">
        <h4 id="messages-heading">Observed messages</h4>
        {model.messages.length === 0 ? (
          <p className="empty-model">
            No status or validation messages were observed.
          </p>
        ) : (
          <ul className="message-list">
            {model.messages.map((message) => (
              <li key={message.messageId} data-severity={message.severity}>
                <strong>{message.severity}</strong>
                <span>{message.text}</span>
                <ModelIdentifier value={message.messageId} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="model-summary" aria-labelledby="frames-heading">
        <h4 id="frames-heading">Frame summaries</h4>
        <ul className="summary-list">
          {model.frames.map((frame) => (
            <li
              className={frame.warning ? "frame-warning" : undefined}
              key={frame.frameId}
            >
              <div>
                <strong>{frame.title || "Untitled frame"}</strong>
                <span>
                  {frame.mainFrame ? "main frame" : "child frame"} ·{" "}
                  {frame.sameOrigin ? "same origin" : "cross origin"} ·{" "}
                  {frame.accessible ? "accessible" : "inaccessible"} ·{" "}
                  {frame.inspected ? "inspected" : "not inspected"}
                  {frame.truncated ? " · frame content truncated" : ""}
                </span>
                {frame.url && <span>{frame.url}</span>}
                {frame.warning && (
                  <span className="frame-warning-text">{frame.warning}</span>
                )}
                {frame.ungroupedQuestions.length > 0 && (
                  <span>
                    {frame.ungroupedQuestions.length} ungrouped question
                    {frame.ungroupedQuestions.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <span>
                <ModelIdentifier value={frame.frameId} />
                {frame.parentFrameId && (
                  <>
                    {" "}
                    · parent <ModelIdentifier value={frame.parentFrameId} />
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

export function App() {
  const [shellState, setShellState] = useState<ShellState | null>(null);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [operationalError, setOperationalError] = useState<string | null>(null);
  const [applicationUrl, setApplicationUrl] = useState("");
  const [applicationModel, setApplicationModel] =
    useState<ApplicationPageModelV1 | null>(null);
  const [drafts, setDrafts] = useState<Map<string, ProposedAnswerV1>>(
    new Map(),
  );
  const [fillPlan, setFillPlan] = useState<FillPlanV1 | null>(null);
  const shellStateRef = useRef<ShellState | null>(null);

  const clearDraftsAndPlan = () => {
    setDrafts(new Map());
    setFillPlan(null);
  };
  const clearApplicationModel = () => {
    setApplicationModel(null);
    clearDraftsAndPlan();
  };
  const replaceApplicationModel = (model: ApplicationPageModelV1) => {
    clearDraftsAndPlan();
    setApplicationModel(model);
  };
  const updateDraft = (answer: ProposedAnswerV1 | null, controlId: string) => {
    setFillPlan(null);
    setDrafts((current) => {
      const next = new Map(current);
      if (answer) next.set(controlId, answer);
      else next.delete(controlId);
      return next;
    });
  };

  const refresh = useCallback(async () => {
    const state = await loadShellState(window.ascent);
    if (shouldClearApplicationPageModel(shellStateRef.current, state)) {
      setApplicationModel(null);
      setDrafts(new Map());
      setFillPlan(null);
    }
    shellStateRef.current = state;
    setShellState(state);
    setConnectionFailed(false);
    return state;
  }, []);

  useEffect(() => {
    let active = true;
    refresh().catch(() => {
      if (active) setConnectionFailed(true);
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!applicationModel) return;
    const timer = window.setInterval(() => {
      void refresh().catch(() => {
        setConnectionFailed(true);
        setApplicationModel(null);
        setDrafts(new Map());
        setFillPlan(null);
      });
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [applicationModel, refresh]);

  const runAction = async <T,>(
    action: () => Promise<
      { ok: true; value: T } | { ok: false; error: AutomationProtocolError }
    >,
    onSuccess?: (value: T) => void,
  ) => {
    setActionPending(true);
    setOperationalError(null);
    try {
      const result = await action();
      if (!result.ok) {
        setOperationalError(displayOperationalError(result.error));
      }
      await refresh();
      if (result.ok) onSuccess?.(result.value);
    } catch {
      setOperationalError("The automation operation could not be completed.");
    } finally {
      setActionPending(false);
    }
  };

  const connectionStatus = connectionFailed
    ? "Unavailable"
    : shellState?.mainProcessConnected
      ? "Connected"
      : "Checking…";
  const workerState = shellState?.worker.lifecycleState ?? "stopped";
  const session = shellState?.session ?? {
    active: false,
    lifecycleState: "ready" as const,
    revision: 0,
  };
  const browser = shellState?.browser ?? {
    lifecycleState: "closed" as const,
    contextActive: false,
    pageAvailable: false,
    revision: 0,
  };

  return (
    <main className="shell">
      <section className="shell-card" aria-labelledby="product-name">
        <p className="eyebrow">Application shell</p>
        <h1 id="product-name">{shellState?.metadata.name ?? "Ascent"}</h1>
        <p className="scope">
          {shellState?.metadata.scope ?? "Job Auto-Applier MVP"}
        </p>

        <dl className="status-list">
          <div>
            <dt>Application-shell status</dt>
            <dd>Ready</dd>
          </div>
          <div>
            <dt>Main-process connection</dt>
            <dd data-status={connectionStatus.toLowerCase()}>
              {connectionStatus}
            </dd>
          </div>
        </dl>

        <section className="worker-section" aria-labelledby="worker-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Isolated process</p>
              <h2 id="worker-heading">Automation worker</h2>
            </div>
            <span className="worker-state" data-status={workerState}>
              {workerState}
            </span>
          </div>

          <dl className="status-list" aria-live="polite">
            <div>
              <dt>Worker revision</dt>
              <dd>{shellState?.worker.revision ?? 0}</dd>
            </div>
            <div>
              <dt>Automation session</dt>
              <dd>{session.active ? "Active" : "Inactive"}</dd>
            </div>
          </dl>

          <div className="worker-actions">
            <button
              type="button"
              disabled={actionPending || !canStartWorker(workerState)}
              onClick={() =>
                void runAction(window.ascent.startAutomationWorker)
              }
            >
              Start Worker
            </button>
            <button
              type="button"
              disabled={actionPending || !canStopWorker(workerState)}
              onClick={() =>
                void runAction(
                  window.ascent.stopAutomationWorker,
                  clearApplicationModel,
                )
              }
            >
              Stop Worker
            </button>
            <button
              type="button"
              disabled={
                actionPending || !canInitializeSession(workerState, session)
              }
              onClick={() =>
                void runAction(window.ascent.initializeAutomationSession)
              }
            >
              Initialize Session
            </button>
            <button
              type="button"
              disabled={actionPending || !canCloseSession(workerState, session)}
              onClick={() =>
                void runAction(
                  window.ascent.closeAutomationSession,
                  clearApplicationModel,
                )
              }
            >
              Close Session
            </button>
          </div>
        </section>

        <section className="browser-section" aria-labelledby="browser-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Read-only inspection</p>
              <h2 id="browser-heading">Google Chrome</h2>
            </div>
            <span className="worker-state" data-status={browser.lifecycleState}>
              {browser.lifecycleState}
            </span>
          </div>

          <dl className="status-list" aria-live="polite">
            <div>
              <dt>Current revision</dt>
              <dd>{browser.revision}</dd>
            </div>
            <div>
              <dt>Browser context</dt>
              <dd>{browser.contextActive ? "Active" : "Closed"}</dd>
            </div>
          </dl>

          <div className="worker-actions">
            <button
              type="button"
              disabled={
                actionPending ||
                !canLaunchBrowser(workerState, session, browser)
              }
              onClick={() => void runAction(window.ascent.launchBrowser)}
            >
              Launch Chrome
            </button>
            <button
              type="button"
              disabled={
                actionPending || !canCloseBrowser(workerState, session, browser)
              }
              onClick={() =>
                void runAction(
                  window.ascent.closeBrowser,
                  clearApplicationModel,
                )
              }
            >
              Close Chrome
            </button>
          </div>

          <label className="url-field">
            <span>Application URL</span>
            <input
              type="url"
              inputMode="url"
              value={applicationUrl}
              placeholder="https://example.com"
              disabled={actionPending}
              onChange={(event) => {
                setApplicationUrl(event.target.value);
                clearApplicationModel();
              }}
            />
          </label>
          <button
            className="inspect-button"
            type="button"
            disabled={
              actionPending ||
              !canInspectUrl(workerState, session, browser, applicationUrl)
            }
            onClick={() => {
              clearApplicationModel();
              void runAction(
                () =>
                  inspectAndCaptureApplicationPageModel(
                    window.ascent,
                    applicationUrl,
                  ),
                replaceApplicationModel,
              );
            }}
          >
            Inspect URL and Capture Model
          </button>

          {applicationModel && (
            <>
              <div className="model-toolbar">
                <button
                  className="refresh-button"
                  type="button"
                  disabled={
                    actionPending ||
                    !canCaptureApplicationPageModel(
                      workerState,
                      session,
                      browser,
                      true,
                    )
                  }
                  onClick={() =>
                    void runAction(
                      () =>
                        refreshApplicationPageModel(
                          window.ascent,
                          clearApplicationModel,
                        ),
                      replaceApplicationModel,
                    )
                  }
                >
                  Refresh Model
                </button>
              </div>
              <ModelView model={applicationModel} />
              <AnswerDrafts
                model={applicationModel}
                drafts={drafts}
                onChange={updateDraft}
              />
              <button
                className="inspect-button"
                type="button"
                disabled={actionPending}
                onClick={() =>
                  void runAction(
                    () =>
                      window.ascent.createCurrentPageFillPlan(
                        buildFillPlanRequest(applicationModel, drafts),
                      ),
                    setFillPlan,
                  )
                }
              >
                Generate Fill Plan
              </button>
              {fillPlan && <FillPlanReview plan={fillPlan} />}
            </>
          )}
        </section>

        {(operationalError ?? shellState?.worker.error?.message) && (
          <p className="operational-error" role="status">
            {operationalError ?? shellState?.worker.error?.message}
          </p>
        )}

        <p className="notice">
          Inspection, local answer drafts, and fill planning are
          non-interactive. Dry-run plans do not change Chrome. Filling,
          traversal, approval, and submission are not implemented.
        </p>
      </section>
    </main>
  );
}
