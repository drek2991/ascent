import { useCallback, useEffect, useRef, useState } from "react";
import {
  APPLICATION_PAGE_MODEL_VERSION,
  AUTOMATION_PROTOCOL_VERSION,
  FILL_PLAN_VERSION,
  type ApplicationControlV1,
  type ApplicationPageModelV1,
  type ApplicationQuestionV1,
  type ApplicationStructuralConstraintsV1,
  type AutomationProtocolError,
  type FillPlanDisposition,
  type FillPlanV1,
  type ProposedAnswerV1,
} from "@ascent/shared";
import type { ShellState, WorkflowStage } from "./shell";
import {
  buildFillPlanRequest,
  canCaptureApplicationPageModel,
  canCloseBrowser,
  canCloseSession,
  canInitializeSession,
  canInspectUrl,
  canLaunchBrowser,
  canStartWorker,
  canStopWorker,
  countApplicationPageModel,
  currentWorkflowStage,
  describeCaptureStatus,
  describeChromeStatus,
  describeControlType,
  describeFillPlanReason,
  describeFillPlanStatus,
  describeMissingRequiredReason,
  describeSessionStatus,
  describeWorkerStatus,
  displayOperationalError,
  draftControlCategory,
  getApplicationPageModelPresentation,
  inspectAndCaptureApplicationPageModel,
  listDraftControls,
  loadShellState,
  refreshApplicationPageModel,
  shortenModelId,
  shouldClearApplicationPageModel,
} from "./shell";

const CURRENT_PAGE_SCOPE_NOTICE =
  "This status evaluates only the modeled controls on the currently captured page. It does not confirm that the entire application is complete, reconciled, approved, or ready to submit.";
const DRY_RUN_NOTICE =
  "Dry run only. Generating this plan does not enter answers into Chrome, navigate the application, activate ATS actions, or submit anything.";

function ModelIdentifier({
  value,
  shorten = false,
}: {
  value: string;
  shorten?: boolean;
}) {
  return (
    <code className="model-id">{shorten ? shortenModelId(value) : value}</code>
  );
}

function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return (
    <span className="badge" data-tone={tone}>
      {children}
    </span>
  );
}

function StageCard({
  stage,
  number,
  title,
  description,
  currentStage,
  children,
}: {
  stage: WorkflowStage;
  number: number;
  title: string;
  description: string;
  currentStage: WorkflowStage;
  children: React.ReactNode;
}) {
  const current = stage === currentStage;
  return (
    <section
      className="stage-card"
      data-current={current || undefined}
      aria-labelledby={`${stage}-heading`}
    >
      <header className="stage-heading">
        <div className="stage-number" aria-hidden="true">
          {number}
        </div>
        <div>
          <p className="stage-kicker">
            Stage {number} {current && <span>· Current stage</span>}
          </p>
          <h2 id={`${stage}-heading`}>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

export function SystemStatusHeader({
  shellState,
  pageTitle,
}: {
  shellState: ShellState | null;
  pageTitle?: string;
}) {
  const worker = shellState?.worker ?? {
    lifecycleState: "stopped" as const,
    revision: 0,
  };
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
  const workerStatus = describeWorkerStatus(worker.lifecycleState);
  const sessionStatus = describeSessionStatus(session);
  const chromeStatus = describeChromeStatus(browser);

  return (
    <section
      className="system-status"
      aria-label="System status"
      aria-live="polite"
    >
      <div className="status-item">
        <span>Worker</span>
        <Badge tone={workerStatus.tone}>● {workerStatus.label}</Badge>
      </div>
      <div className="status-item">
        <span>Session</span>
        <Badge tone={sessionStatus.tone}>● {sessionStatus.label}</Badge>
      </div>
      <div className="status-item">
        <span>Chrome</span>
        <Badge tone={chromeStatus.tone}>● {chromeStatus.label}</Badge>
      </div>
      <div className="status-item">
        <span>Revision</span>
        <strong>{browser.revision}</strong>
      </div>
      {pageTitle && (
        <div className="status-item status-page">
          <span>Current page</span>
          <strong>{pageTitle}</strong>
        </div>
      )}
    </section>
  );
}

function describeExistingAnswer(
  value: ApplicationQuestionV1["hasExistingAnswer"],
) {
  if (value === true) return "Existing answer observed";
  if (value === "unknown") return "Existing answer unknown";
  return null;
}

function describeConstraints(constraints: ApplicationStructuralConstraintsV1) {
  return [
    constraints.minLength === null
      ? null
      : `Minimum length ${constraints.minLength}`,
    constraints.maxLength === null
      ? null
      : `Maximum length ${constraints.maxLength}`,
    constraints.minValue === null ? null : `Minimum ${constraints.minValue}`,
    constraints.maxValue === null ? null : `Maximum ${constraints.maxValue}`,
    constraints.step === null ? null : `Step ${constraints.step}`,
    constraints.patternPresent ? "Pattern constraint present" : null,
  ].filter((description): description is string => description !== null);
}

function allQuestions(model: ApplicationPageModelV1) {
  const questions: ApplicationQuestionV1[] = [];
  for (const frame of model.frames) questions.push(...frame.ungroupedQuestions);
  for (const form of model.forms) {
    for (const section of form.sections) questions.push(...section.questions);
  }
  return questions;
}

function QuestionState({
  question,
  control,
}: {
  question: ApplicationQuestionV1;
  control: ApplicationControlV1;
}) {
  const category = draftControlCategory({ question, control });
  if (category === "password") {
    return (
      <div className="field-callout manual-callout">
        <strong>Manual entry required in Chrome.</strong>
        <span>Ascent does not accept passwords.</span>
      </div>
    );
  }
  if (category === "manual-only") {
    return (
      <div className="field-callout manual-callout">
        <strong>Manual completion</strong>
        <span>
          This {describeControlType(control.controlType).toLowerCase()} must be
          completed in Chrome.
        </span>
      </div>
    );
  }
  if (category === "prohibited") {
    return (
      <div className="field-callout prohibited-callout">
        <strong>Unavailable to Ascent</strong>
        <span>This field cannot be planned or filled.</span>
      </div>
    );
  }
  return <Badge tone="positive">Editable</Badge>;
}

function TechnicalQuestionDetails({
  question,
}: {
  question: ApplicationQuestionV1;
}) {
  return (
    <details className="nested-details">
      <summary>Question technical details</summary>
      <dl className="technical-list">
        <div>
          <dt>Question ID</dt>
          <dd>
            <ModelIdentifier value={question.questionId} />
          </dd>
        </div>
        <div>
          <dt>Document order</dt>
          <dd>{question.order}</dd>
        </div>
        <div>
          <dt>Validation state</dt>
          <dd>{question.validationState}</dd>
        </div>
        <div>
          <dt>Question state</dt>
          <dd>
            {question.required ? "Required" : "Optional"} ·{" "}
            {question.disabled ? "disabled" : "enabled"} ·{" "}
            {question.readOnly ? "read-only" : "editable"} · existing answer{" "}
            {String(question.hasExistingAnswer)}
            {question.truncated ? " · metadata truncated" : ""}
          </dd>
        </div>
        <div>
          <dt>Question constraints</dt>
          <dd>
            {describeConstraints(question.constraints).join(" · ") ||
              "None observed"}
          </dd>
        </div>
        {question.controls.map((control) => (
          <div key={control.controlId}>
            <dt>
              {control.accessibleName ||
                describeControlType(control.controlType)}
            </dt>
            <dd>
              <ModelIdentifier value={control.controlId} /> · order{" "}
              {control.order} · {control.required ? "required" : "optional"} ·{" "}
              {control.disabled ? "disabled" : "enabled"} ·{" "}
              {control.readOnly ? "read-only" : "editable"} ·{" "}
              {control.multiple ? "multiple" : "single"} · existing answer{" "}
              {String(control.hasExistingAnswer)}
              {control.nativeType ? ` · native ${control.nativeType}` : ""}
              {control.autocomplete
                ? ` · autocomplete ${control.autocomplete}`
                : ""}
              {control.truncated ? " · options truncated" : ""}
              {` · constraints ${describeConstraints(control.constraints).join(" · ") || "none observed"}`}
              {control.options.length > 0
                ? ` · options ${control.options.map((option) => `${option.label || "Unnamed option"} (order ${option.order}${option.disabled ? ", disabled" : ""}, ID ${option.id})`).join("; ")}`
                : ""}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function QuestionCards({
  model,
  drafts,
  onChange,
}: {
  model: ApplicationPageModelV1;
  drafts: ReadonlyMap<string, ProposedAnswerV1>;
  onChange: (answer: ProposedAnswerV1 | null, controlId: string) => void;
}) {
  const questions = allQuestions(model);
  const bindings = listDraftControls(model);
  const bindingByControl = new Map(
    bindings.map((binding) => [binding.control.controlId, binding]),
  );

  if (questions.length === 0) {
    return (
      <p className="empty-state">
        No modeled questions are available on the currently captured page.
      </p>
    );
  }

  return (
    <div className="question-cards">
      {questions.map((question) => {
        const relevantExistingAnswer = describeExistingAnswer(
          question.hasExistingAnswer,
        );
        const constraints = describeConstraints(question.constraints);
        return (
          <article className="question-card" key={question.questionId}>
            <header className="question-heading">
              <div>
                <h3>{question.label || "Unlabelled question"}</h3>
                {question.description && <p>{question.description}</p>}
              </div>
              <Badge tone={question.required ? "warning" : "neutral"}>
                {question.required ? "Required" : "Optional"}
              </Badge>
            </header>

            {question.controls.map((control) => {
              const binding = bindingByControl.get(control.controlId)!;
              const category = draftControlCategory(binding);
              const draft = drafts.get(control.controlId);
              const label =
                question.label ||
                control.accessibleName ||
                "Unlabelled question";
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

              return (
                <div className="question-control" key={control.controlId}>
                  <div className="control-meta">
                    <span>{describeControlType(control.controlType)}</span>
                    <QuestionState question={question} control={control} />
                  </div>

                  {category === "supported" &&
                    control.controlType === "checkbox" &&
                    !control.multiple && (
                      <label className="draft-field checkbox-field">
                        <input
                          type="checkbox"
                          checked={
                            draft?.answer.type === "boolean"
                              ? draft.answer.value
                              : false
                          }
                          onChange={(event) =>
                            update({
                              type: "boolean",
                              value: event.target.checked,
                            })
                          }
                        />
                        <span>Proposed answer for {label}</span>
                      </label>
                    )}

                  {category === "supported" &&
                    control.options.length > 0 &&
                    (() => {
                      const multiple =
                        control.multiple ||
                        control.controlType === "checkbox-group";
                      const selected =
                        draft?.answer.type === "single-option"
                          ? [draft.answer.optionId]
                          : draft?.answer.type === "multi-option"
                            ? draft.answer.optionIds
                            : [];
                      return (
                        <label className="draft-field">
                          <span>Proposed answer</span>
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
                            {!multiple && (
                              <option value="">Select an option</option>
                            )}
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
                    })()}

                  {category === "supported" &&
                    control.controlType !== "checkbox" &&
                    control.options.length === 0 &&
                    (() => {
                      const value =
                        draft?.answer.type === "text" ? draft.answer.value : "";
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
                        <label className="draft-field">
                          <span>Proposed answer</span>
                          {control.controlType === "textarea" ? (
                            <textarea
                              value={value}
                              maxLength={Math.min(
                                control.constraints.maxLength ?? 5_000,
                                5_000,
                              )}
                              onChange={(event) =>
                                update({
                                  type: "text",
                                  value: event.target.value,
                                })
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
                                update({
                                  type: "text",
                                  value: event.target.value,
                                })
                              }
                            />
                          )}
                        </label>
                      );
                    })()}
                </div>
              );
            })}

            {(relevantExistingAnswer ||
              constraints.length > 0 ||
              question.validationMessages.length > 0 ||
              question.truncated) && (
              <div className="question-warnings">
                {relevantExistingAnswer && <p>{relevantExistingAnswer}</p>}
                {constraints.map((constraint) => (
                  <p key={constraint}>{constraint}</p>
                ))}
                {question.truncated && <p>Question metadata was truncated.</p>}
                {question.validationMessages.map((message) => (
                  <p key={message.messageId} data-severity={message.severity}>
                    {message.severity}: {message.text}
                  </p>
                ))}
              </div>
            )}
            <TechnicalQuestionDetails question={question} />
          </article>
        );
      })}
    </div>
  );
}

function ModelTechnicalDetails({ model }: { model: ApplicationPageModelV1 }) {
  const counts = countApplicationPageModel(model);
  const omitted = model.truncation.omitted;
  return (
    <div className="disclosure-stack">
      <details className="disclosure">
        <summary>Technical details</summary>
        <dl className="technical-list">
          <div>
            <dt>Sanitized requested URL</dt>
            <dd>{model.requestedUrl}</dd>
          </div>
          <div>
            <dt>Sanitized final URL</dt>
            <dd>{model.finalUrl}</dd>
          </div>
          <div>
            <dt>ATS evidence</dt>
            <dd>
              {model.atsEvidence.length
                ? model.atsEvidence.join(" · ")
                : "None observed"}
            </dd>
          </div>
          <div>
            <dt>Snapshot</dt>
            <dd>
              <ModelIdentifier value={model.snapshotId} />
            </dd>
          </div>
          <div>
            <dt>Page-instance ID</dt>
            <dd>
              <ModelIdentifier value={model.pageInstanceId} />
            </dd>
          </div>
          <div>
            <dt>Captured</dt>
            <dd>{new Date(model.capturedAt).toLocaleString()}</dd>
          </div>
          <div>
            <dt>Stabilization</dt>
            <dd>{model.stabilizationStatus}</dd>
          </div>
          <div>
            <dt>Truncation</dt>
            <dd>
              {model.truncation.truncated
                ? model.truncation.reasons.join(", ")
                : "Not truncated"}
            </dd>
          </div>
          {Object.entries(counts).map(([collection, count]) => (
            <div key={collection}>
              <dt>{collection}</dt>
              <dd>
                {count}
                {collection !== "requiredQuestions" &&
                omitted[collection as keyof typeof omitted] > 0
                  ? ` (+${omitted[collection as keyof typeof omitted]} omitted)`
                  : ""}
              </dd>
            </div>
          ))}
          {model.forms.map((form) => (
            <div key={form.formId}>
              <dt>{form.accessibleName || "Unnamed form"}</dt>
              <dd>
                Form <ModelIdentifier value={form.formId} /> · frame{" "}
                <ModelIdentifier value={form.frameId} /> · order {form.order} ·{" "}
                {form.visibleQuestionCount} visible questions ·{" "}
                {form.visibleControlCount} visible controls
                {form.truncated ? " · metadata truncated" : ""}
                {form.sections.map((section) => (
                  <span key={section.sectionId}>
                    {" "}
                    · Section {section.title || "Untitled"}{" "}
                    <ModelIdentifier value={section.sectionId} /> · order{" "}
                    {section.order}
                    {section.description
                      ? ` · description ${section.description}`
                      : ""}
                    {section.truncated ? " · metadata truncated" : ""}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      <details className="disclosure">
        <summary>Frame summaries ({model.frames.length})</summary>
        <ul className="technical-cards">
          {model.frames.map((frame) => (
            <li
              key={frame.frameId}
              data-warning={frame.warning ? true : undefined}
            >
              <strong>{frame.title || "Untitled frame"}</strong>
              <span>
                {frame.mainFrame ? "Main" : "Child"} frame ·{" "}
                {frame.sameOrigin ? "same origin" : "cross origin"} ·{" "}
                {frame.inspected ? "inspected" : "not inspected"}
              </span>
              {frame.url && <span>{frame.url}</span>}
              {frame.warning && <span>{frame.warning}</span>}
              <ModelIdentifier value={frame.frameId} />
            </li>
          ))}
        </ul>
      </details>

      <details className="disclosure">
        <summary>Raw observed actions ({model.actions.length})</summary>
        <p className="disclosure-note">
          Metadata only. These ATS actions cannot be activated here.
        </p>
        {model.actions.length === 0 ? (
          <p className="empty-state compact">No actions observed.</p>
        ) : (
          <ul className="technical-cards">
            {model.actions.map((action) => (
              <li
                className={action.dangerous ? "dangerous-action" : undefined}
                key={action.actionId}
              >
                <strong>{action.label || "Unnamed action"}</strong>
                <span>
                  {action.actionType} · order {action.order} ·{" "}
                  {action.disabled ? "disabled" : "enabled"}
                </span>
                {action.dangerous && (
                  <span className="warning-text">
                    Warning: Submit boundary. Read-only metadata; not clickable.
                  </span>
                )}
                <span>
                  Action <ModelIdentifier value={action.actionId} /> · frame{" "}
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
      </details>

      <details className="disclosure">
        <summary>Observed messages ({model.messages.length})</summary>
        {model.messages.length === 0 ? (
          <p className="empty-state compact">
            No status or validation messages observed.
          </p>
        ) : (
          <ul className="technical-cards">
            {model.messages.map((message) => (
              <li
                key={message.messageId}
                data-warning={
                  message.severity === "warning" ||
                  message.severity === "error" ||
                  undefined
                }
              >
                <strong>{message.severity}</strong>
                <span>{message.text}</span>
                <span>
                  Message <ModelIdentifier value={message.messageId} /> · frame{" "}
                  <ModelIdentifier value={message.frameId} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}

export function PageSummary({ model }: { model: ApplicationPageModelV1 }) {
  const counts = countApplicationPageModel(model);
  const notices = getApplicationPageModelPresentation(
    model.stabilizationStatus,
    model.truncation.truncated,
  );
  return (
    <section className="page-model" aria-labelledby="page-summary-heading">
      <div className="summary-heading">
        <div>
          <p className="eyebrow">Current-page capture</p>
          <h3 id="page-summary-heading">{model.title || "Untitled page"}</h3>
        </div>
        <Badge
          tone={model.stabilizationStatus === "stable" ? "positive" : "warning"}
        >
          {describeCaptureStatus(model.stabilizationStatus)}
        </Badge>
      </div>
      <dl className="metric-grid" aria-label="Current-page summary">
        <div>
          <dt>Probable ATS</dt>
          <dd>{model.probableAts}</dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd>{counts.questions}</dd>
        </div>
        <div>
          <dt>Controls</dt>
          <dd>{counts.controls}</dd>
        </div>
        <div>
          <dt>Actions</dt>
          <dd>{counts.actions}</dd>
        </div>
        <div>
          <dt>Required questions</dt>
          <dd>{counts.requiredQuestions}</dd>
        </div>
        <div>
          <dt>Snapshot</dt>
          <dd>
            <ModelIdentifier value={model.snapshotId} shorten />
          </dd>
        </div>
      </dl>
      {notices.some((notice) => notice.tone === "warning") && (
        <details className="disclosure model-warning">
          <summary>
            Model warnings (
            {notices.filter((notice) => notice.tone === "warning").length})
          </summary>
          {notices
            .filter((notice) => notice.tone === "warning")
            .map((notice) => (
              <p key={notice.kind}>
                <strong>{notice.title}.</strong> {notice.detail}
              </p>
            ))}
        </details>
      )}
      <ModelTechnicalDetails model={model} />
    </section>
  );
}

const PLAN_GROUPS: Array<{ disposition: FillPlanDisposition; title: string }> =
  [
    { disposition: "ready", title: "Ready" },
    { disposition: "needs-review", title: "Needs Review" },
    { disposition: "manual-only", title: "Manual Completion" },
    { disposition: "prohibited", title: "Prohibited" },
    { disposition: "invalid", title: "Invalid" },
  ];

export function FillPlanReview({ plan }: { plan: FillPlanV1 }) {
  const counts = [
    ["Ready", plan.counts.ready],
    ["Needs Review", plan.counts["needs-review"]],
    ["Manual-only", plan.counts["manual-only"]],
    ["Prohibited", plan.counts.prohibited],
    ["Invalid", plan.counts.invalid],
    ["Missing Required", plan.missingRequired.length],
  ] as const;

  return (
    <section className="fill-plan" aria-labelledby="fill-plan-heading">
      <div className="summary-heading">
        <div>
          <p className="eyebrow">Current-page plan status</p>
          <h3 id="fill-plan-heading">Current-page fill plan</h3>
        </div>
        <Badge
          tone={
            plan.status === "ready"
              ? "positive"
              : plan.status === "blocked" || plan.status === "invalid"
                ? "danger"
                : "warning"
          }
        >
          {describeFillPlanStatus(plan.status)}
        </Badge>
      </div>
      <p className="scope-notice">{CURRENT_PAGE_SCOPE_NOTICE}</p>
      <p className="dry-run-notice">{DRY_RUN_NOTICE}</p>
      <dl className="plan-counts" aria-label="Current-page plan counts">
        {counts.map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>

      {PLAN_GROUPS.map(({ disposition, title }) => {
        const entries = plan.entries.filter(
          (entry) => entry.disposition === disposition,
        );
        if (entries.length === 0) return null;
        return (
          <section
            className="plan-group"
            key={disposition}
            aria-labelledby={`plan-${disposition}`}
          >
            <div className="plan-group-heading">
              <h4 id={`plan-${disposition}`}>{title}</h4>
              <Badge>{entries.length}</Badge>
            </div>
            <ul className="plan-entry-list">
              {entries.map((entry) => (
                <li key={entry.planEntryId}>
                  <div className="plan-entry-heading">
                    <strong>
                      {entry.questionLabel || "Unlabelled question"}
                    </strong>
                    <Badge tone={entry.required ? "warning" : "neutral"}>
                      {entry.required ? "Required" : "Optional"}
                    </Badge>
                  </div>
                  <dl className="plan-entry-details">
                    <div>
                      <dt>Proposed answer</dt>
                      <dd>
                        {entry.review.text === null
                          ? "No review value available"
                          : `${entry.review.text}${entry.review.truncated ? "…" : ""}`}
                      </dd>
                    </div>
                    <div>
                      <dt>Disposition</dt>
                      <dd>{title}</dd>
                    </div>
                    <div>
                      <dt>Reason</dt>
                      <dd>
                        {entry.reasonCodes
                          .map(describeFillPlanReason)
                          .join(" · ")}
                      </dd>
                    </div>
                  </dl>
                  <details className="nested-details">
                    <summary>Entry technical details</summary>
                    <p>
                      <ModelIdentifier value={entry.planEntryId} /> ·{" "}
                      {entry.controlKind} · {entry.reasonCodes.join(", ")}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {plan.missingRequired.length > 0 && (
        <section className="plan-group" aria-labelledby="plan-missing-required">
          <div className="plan-group-heading">
            <h4 id="plan-missing-required">Missing Required</h4>
            <Badge tone="warning">{plan.missingRequired.length}</Badge>
          </div>
          <ul className="plan-entry-list">
            {plan.missingRequired.map((entry) => (
              <li key={`${entry.questionId}-${entry.controlId}`}>
                <div className="plan-entry-heading">
                  <strong>
                    {entry.questionLabel || "Unlabelled required question"}
                  </strong>
                  <Badge tone="warning">Required</Badge>
                </div>
                <p>{describeMissingRequiredReason(entry.reason)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(plan.warnings.length > 0 || plan.truncation.truncated) && (
        <details className="disclosure model-warning">
          <summary>Plan warnings and technical limits</summary>
          {plan.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          {plan.truncation.truncated && (
            <p>
              Plan output was truncated: {plan.truncation.omittedPlanEntries}{" "}
              entries, {plan.truncation.omittedMissingRequired} missing-required
              records, and {plan.truncation.omittedWarnings} warnings omitted.
            </p>
          )}
        </details>
      )}
    </section>
  );
}

export function BuildDiagnostics({
  version,
  buildCommit = __ASCENT_BUILD_COMMIT__,
}: {
  version: string;
  buildCommit?: string;
}) {
  return (
    <details className="disclosure build-diagnostics">
      <summary>Build diagnostics</summary>
      <dl className="technical-list">
        <div>
          <dt>Application package version</dt>
          <dd>{version}</dd>
        </div>
        <div>
          <dt>Git commit</dt>
          <dd>{buildCommit}</dd>
        </div>
        <div>
          <dt>Shared protocol version</dt>
          <dd>{AUTOMATION_PROTOCOL_VERSION}</dd>
        </div>
        <div>
          <dt>Application model version</dt>
          <dd>{APPLICATION_PAGE_MODEL_VERSION}</dd>
        </div>
        <div>
          <dt>Fill-plan version</dt>
          <dd>{FILL_PLAN_VERSION}</dd>
        </div>
      </dl>
    </details>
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
      if (!result.ok)
        setOperationalError(displayOperationalError(result.error));
      await refresh();
      if (result.ok) onSuccess?.(result.value);
    } catch {
      setOperationalError("The automation operation could not be completed.");
    } finally {
      setActionPending(false);
    }
  };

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
  const currentStage = currentWorkflowStage(
    shellState,
    applicationModel !== null,
    fillPlan !== null,
  );
  const canStart = canStartWorker(workerState);
  const canInitialize = canInitializeSession(workerState, session);
  const canLaunch = canLaunchBrowser(workerState, session, browser);
  const canInspect = canInspectUrl(
    workerState,
    session,
    browser,
    applicationUrl,
  );

  return (
    <main className="shell">
      <div className="shell-layout">
        <header className="product-header">
          <div>
            <p className="eyebrow">Auto-Applier development interface</p>
            <h1>{shellState?.metadata.name ?? "Ascent"}</h1>
            <p className="scope">
              Inspect and plan the currently captured application page.
            </p>
          </div>
          <Badge
            tone={
              connectionFailed
                ? "danger"
                : shellState?.mainProcessConnected
                  ? "positive"
                  : "warning"
            }
          >
            {connectionFailed
              ? "Main process unavailable"
              : shellState?.mainProcessConnected
                ? "Main process connected"
                : "Checking main process"}
          </Badge>
        </header>

        <SystemStatusHeader
          shellState={shellState}
          pageTitle={applicationModel?.title || undefined}
        />

        <StageCard
          stage="connect"
          number={1}
          title="Connect"
          description="Start the isolated worker, open a session, and connect Ascent to its dedicated Chrome profile."
          currentStage={currentStage}
        >
          <div className="connect-grid">
            <div className="connection-row">
              <div>
                <strong>Automation worker</strong>
                <span>{describeWorkerStatus(workerState).label}</span>
              </div>
              <button
                className={canStart ? "primary-action" : "secondary-action"}
                type="button"
                disabled={actionPending || !canStart}
                aria-describedby="worker-action-help"
                onClick={() =>
                  void runAction(window.ascent.startAutomationWorker)
                }
              >
                Start Worker
              </button>
              <button
                className="danger-action"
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
            </div>
            <div className="connection-row">
              <div>
                <strong>Automation session</strong>
                <span>{describeSessionStatus(session).label}</span>
              </div>
              <button
                className={
                  canInitialize ? "primary-action" : "secondary-action"
                }
                type="button"
                disabled={actionPending || !canInitialize}
                aria-describedby="session-action-help"
                onClick={() =>
                  void runAction(window.ascent.initializeAutomationSession)
                }
              >
                Initialize Session
              </button>
              <button
                className="danger-action"
                type="button"
                disabled={
                  actionPending || !canCloseSession(workerState, session)
                }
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
            <div className="connection-row">
              <div>
                <strong>Google Chrome</strong>
                <span>{describeChromeStatus(browser).label}</span>
              </div>
              <button
                className={canLaunch ? "primary-action" : "secondary-action"}
                type="button"
                disabled={actionPending || !canLaunch}
                aria-describedby="chrome-action-help"
                onClick={() => void runAction(window.ascent.launchBrowser)}
              >
                Launch Chrome
              </button>
              <button
                className="danger-action"
                type="button"
                disabled={
                  actionPending ||
                  !canCloseBrowser(workerState, session, browser)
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
          </div>
          <div className="disabled-help">
            <p id="worker-action-help">
              Start Worker is available while the worker is stopped or failed.
            </p>
            <p id="session-action-help">
              Initialize Session becomes available after the worker is ready.
            </p>
            <p id="chrome-action-help">
              Launch Chrome becomes available after the session is active.
            </p>
          </div>
        </StageCard>

        <StageCard
          stage="inspect"
          number={2}
          title="Inspect"
          description="Navigate the dedicated Chrome page to a sanitized HTTPS URL and capture its current structural model."
          currentStage={currentStage}
        >
          <label className="url-field" htmlFor="application-url">
            <span>Application URL</span>
            <input
              id="application-url"
              type="url"
              inputMode="url"
              value={applicationUrl}
              placeholder="https://example.com/apply"
              disabled={actionPending}
              aria-describedby="inspect-help"
              onChange={(event) => {
                setApplicationUrl(event.target.value);
                clearApplicationModel();
              }}
            />
          </label>
          <div className="inspect-actions">
            <button
              className="primary-action"
              type="button"
              disabled={actionPending || !canInspect}
              aria-describedby="inspect-help"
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
            <button
              className="secondary-action"
              type="button"
              disabled={
                actionPending ||
                !canCaptureApplicationPageModel(
                  workerState,
                  session,
                  browser,
                  applicationModel !== null,
                )
              }
              aria-describedby="refresh-help"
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
          <p className="disabled-help" id="inspect-help">
            Inspection requires a connected Chrome session and a valid HTTPS
            URL.
          </p>
          <p className="disabled-help" id="refresh-help">
            Refreshing replaces the current capture and clears its drafts and
            fill plan.
          </p>
          {applicationModel ? (
            <PageSummary model={applicationModel} />
          ) : (
            <p className="empty-state">
              No current-page model has been captured.
            </p>
          )}
        </StageCard>

        <StageCard
          stage="draft"
          number={3}
          title="Draft"
          description="Review modeled questions and enter proposed answers only for controls Ascent currently supports."
          currentStage={currentStage}
        >
          {applicationModel ? (
            <>
              <p className="section-note">
                Drafts remain in memory and are tied to this current page and
                snapshot. Editing a draft clears the generated plan.
              </p>
              <QuestionCards
                model={applicationModel}
                drafts={drafts}
                onChange={updateDraft}
              />
            </>
          ) : (
            <p className="empty-state">
              Capture a current-page model before drafting answers.
            </p>
          )}
        </StageCard>

        <StageCard
          stage="review-plan"
          number={4}
          title="Review Plan"
          description="Generate and review a non-executing plan for the currently captured page."
          currentStage={currentStage}
        >
          <button
            className="primary-action plan-action"
            type="button"
            disabled={actionPending || !applicationModel}
            aria-describedby="plan-action-help"
            onClick={() => {
              if (!applicationModel) return;
              void runAction(
                () =>
                  window.ascent.createCurrentPageFillPlan(
                    buildFillPlanRequest(applicationModel, drafts),
                  ),
                setFillPlan,
              );
            }}
          >
            Generate Fill Plan
          </button>
          <p className="disabled-help" id="plan-action-help">
            A captured current-page model is required. Generation does not
            change Chrome.
          </p>
          {fillPlan ? (
            <FillPlanReview plan={fillPlan} />
          ) : (
            <div className="plan-empty">
              <p className="scope-notice">{CURRENT_PAGE_SCOPE_NOTICE}</p>
              <p className="dry-run-notice">{DRY_RUN_NOTICE}</p>
              <p className="empty-state compact">
                No current-page fill plan has been generated.
              </p>
            </div>
          )}
        </StageCard>

        {(operationalError ?? shellState?.worker.error?.message) && (
          <p className="operational-error" role="status">
            {operationalError ?? shellState?.worker.error?.message}
          </p>
        )}

        <footer className="diagnostics-footer">
          <BuildDiagnostics
            version={shellState?.metadata.version ?? "unknown"}
          />
          <p>
            Development interface · No filling, traversal, approval, or
            submission behavior.
          </p>
        </footer>
      </div>
    </main>
  );
}
