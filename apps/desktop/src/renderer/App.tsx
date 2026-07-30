import { useCallback, useEffect, useRef, useState } from "react";
import {
  APPLICATION_PAGE_MODEL_VERSION,
  AUTOMATION_PROTOCOL_VERSION,
  FILL_PLAN_VERSION,
  type ApplicationControlV2,
  type ApplicationPageModelV2,
  type ApplicationQuestionV2,
  type ApplicationStructuralConstraintsV2,
  type AutomationProtocolError,
  type FillPlanDispositionV2,
  type FillPlanV2,
  type ProposedAnswerValueV2,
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

const closedBrowser = {
  lifecycleState: "closed" as const,
  contextActive: false,
  pageAvailable: false,
  revision: 0,
  capturedApplicationViewStatus: "none" as const,
  capturedApplicationViewId: null,
};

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
  const browser = shellState?.browser ?? closedBrowser;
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

function describeConstraints(constraints: ApplicationStructuralConstraintsV2) {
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
  ].filter((item): item is string => item !== null);
}
function requirementLabel(question: ApplicationQuestionV2) {
  return question.requirementState === "required"
    ? "Required"
    : question.requirementState === "optional"
      ? "Optional"
      : "Requirement Unspecified";
}
function policyLabel(question: ApplicationQuestionV2) {
  return question.answerPolicy.policy
    .split("-")
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(" ");
}
function QuestionState({
  question,
  control,
}: {
  question: ApplicationQuestionV2;
  control: ApplicationControlV2;
}) {
  const category = draftControlCategory({ question, control });
  if (category === "password")
    return (
      <div className="field-callout manual-callout">
        <strong>Manual entry required in Chrome.</strong>
        <span>Ascent does not accept passwords.</span>
      </div>
    );
  if (category === "manual-only")
    return (
      <div className="field-callout manual-callout">
        <strong>Manual completion</strong>
        <span>
          This {describeControlType(control.controlType).toLowerCase()} must be
          completed in Chrome.
        </span>
      </div>
    );
  if (category === "prohibited")
    return (
      <div className="field-callout prohibited-callout">
        <strong>Unavailable to Ascent</strong>
        <span>This field cannot be planned or filled.</span>
      </div>
    );
  return <Badge tone="positive">Editable</Badge>;
}

function Wording({
  value,
}: {
  value: { text: string; truncated: boolean; originalLength: number };
}) {
  return (
    <>
      {value.text}
      {value.truncated && (
        <span className="warning-text">
          {" "}
          — Incomplete wording ({value.originalLength} characters originally)
        </span>
      )}
    </>
  );
}

function TechnicalQuestionDetails({
  question,
}: {
  question: ApplicationQuestionV2;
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
          <dd>{question.documentOrder}</dd>
        </div>
        <div>
          <dt>Composition</dt>
          <dd>{question.composition}</dd>
        </div>
        <div>
          <dt>Requirement evidence</dt>
          <dd>
            {question.requirementEvidence
              .map((item) => item.ruleId)
              .join(" · ") || "None observed"}
          </dd>
        </div>
        <div>
          <dt>Answer policy</dt>
          <dd>
            {question.answerPolicy.policy} ·{" "}
            {question.answerPolicy.evidence
              .map((item) => item.ruleId)
              .join(" · ") || "no fixed evidence"}
          </dd>
        </div>
        <div>
          <dt>Validation state</dt>
          <dd>{question.validationState}</dd>
        </div>
        {question.controls.map((control) => (
          <div key={control.controlId}>
            <dt>
              {control.accessibleName.text ||
                describeControlType(control.controlType)}
            </dt>
            <dd>
              <ModelIdentifier value={control.controlId} /> · order{" "}
              {control.order} · {control.semanticPart ?? "no semantic part"} ·{" "}
              {control.interactionMode} · {control.requirementState} · existing
              answer {String(control.hasExistingAnswer)} · cardinality{" "}
              {control.choiceCardinality ?? "not applicable"} · constraints{" "}
              {describeConstraints(control.constraints).join(" · ") ||
                "none observed"}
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
  model: ApplicationPageModelV2;
  drafts: ReadonlyMap<string, ProposedAnswerValueV2>;
  onChange: (answer: ProposedAnswerValueV2 | null, controlId: string) => void;
}) {
  if (model.questions.length === 0)
    return (
      <p className="empty-state">
        No modeled questions are available on the currently captured view.
      </p>
    );
  const sectionById = new Map(
    model.sections.map((section) => [section.sectionId, section]),
  );
  const recordById = new Map(
    model.repeatableRecords.map((record) => [record.recordId, record]),
  );
  return (
    <div className="question-cards">
      {[...model.questions]
        .sort((a, b) => a.documentOrder - b.documentOrder)
        .map((question) => (
          <article className="question-card" key={question.questionId}>
            <header className="question-heading">
              <div>
                {question.sectionId && (
                  <p className="eyebrow">
                    {sectionById.get(question.sectionId)?.title.text ||
                      "Section"}
                    {question.recordId
                      ? ` · ${recordById.get(question.recordId)?.label.text || "Record"}`
                      : ""}
                  </p>
                )}
                <h3>
                  <Wording value={question.label} />
                </h3>
                {question.description && (
                  <p>
                    <Wording value={question.description} />
                  </p>
                )}
              </div>
              <div className="badge-stack">
                <Badge
                  tone={
                    question.requirementState === "required"
                      ? "warning"
                      : "neutral"
                  }
                >
                  {requirementLabel(question)}
                </Badge>
                <Badge>{policyLabel(question)}</Badge>
                {question.composition === "composite" && (
                  <Badge>Composite</Badge>
                )}
              </div>
            </header>
            {question.controls.map((control) => {
              const category = draftControlCategory({ question, control });
              const draft = drafts.get(control.controlId);
              const label = control.semanticPart
                ? control.semanticPart.replaceAll("-", " ")
                : control.accessibleName.text || question.label.text;
              const update = (answer: ProposedAnswerValueV2 | null) =>
                onChange(answer, control.controlId);
              const multiple = control.choiceCardinality === "multiple";
              return (
                <div className="question-control" key={control.controlId}>
                  <div className="control-meta">
                    <span>
                      {label} · {describeControlType(control.controlType)}
                    </span>
                    <QuestionState question={question} control={control} />
                  </div>
                  {control.choiceCardinality && (
                    <p className="section-note">
                      {control.choiceCardinality === "single"
                        ? "Single choice"
                        : control.choiceCardinality === "multiple"
                          ? "Multiple choice"
                          : "Cardinality unknown"}
                    </p>
                  )}
                  {control.controlType === "file" && control.fileUpload && (
                    <div className="field-callout manual-callout">
                      <strong>Manual file upload</strong>
                      <span>
                        Accepted:{" "}
                        {control.fileUpload.acceptedTypes.join(", ") ||
                          "not specified"}{" "}
                        ·{" "}
                        {control.fileUpload.multiple
                          ? "multiple files"
                          : "single file"}{" "}
                        · existing file {control.fileUpload.existingFileState}
                      </span>
                    </div>
                  )}
                  {category === "supported" &&
                    control.controlType === "checkbox" &&
                    control.options.length === 0 && (
                      <label className="draft-field checkbox-field">
                        <input
                          type="checkbox"
                          checked={
                            draft?.type === "boolean" ? draft.value : false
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
                  {category === "supported" && control.options.length > 0 && (
                    <label className="draft-field">
                      <span>Proposed answer</span>
                      <select
                        multiple={multiple}
                        value={
                          draft?.type === "single-option"
                            ? [draft.optionId]
                            : draft?.type === "multi-option"
                              ? draft.optionIds
                              : []
                        }
                        onChange={(event) => {
                          const ids = Array.from(
                            event.target.selectedOptions,
                            (option) => option.value,
                          );
                          if (ids.length === 0) update(null);
                          else
                            update(
                              multiple
                                ? { type: "multi-option", optionIds: ids }
                                : { type: "single-option", optionId: ids[0]! },
                            );
                        }}
                      >
                        {!multiple && (
                          <option value="">Select an option</option>
                        )}
                        {control.options.map((option) => (
                          <option
                            key={option.optionId}
                            value={option.optionId}
                            disabled={option.disabled}
                          >
                            {option.label.text || "Unnamed option"}
                            {option.label.truncated
                              ? " — incomplete wording"
                              : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {category === "supported" &&
                    control.controlType !== "checkbox" &&
                    control.options.length === 0 &&
                    (() => {
                      const value = draft?.type === "text" ? draft.value : "";
                      const type =
                        control.controlType === "telephone"
                          ? "tel"
                          : [
                                "email",
                                "url",
                                "date",
                                "month",
                                "time",
                                "number",
                              ].includes(control.controlType)
                            ? control.controlType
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
                              type={type}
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
            {(question.truncated || question.validationMessages.length > 0) && (
              <div className="question-warnings">
                {question.truncated && (
                  <p>Incomplete wording or structure requires review.</p>
                )}
                {question.validationMessages.map((message) => (
                  <p key={message.messageId} data-severity={message.severity}>
                    {message.severity}: {message.text.text}
                    {message.text.truncated ? " — incomplete wording" : ""}
                  </p>
                ))}
              </div>
            )}
            <TechnicalQuestionDetails question={question} />
          </article>
        ))}
    </div>
  );
}

function ModelTechnicalDetails({ model }: { model: ApplicationPageModelV2 }) {
  const counts = countApplicationPageModel(model);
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
            <dt>Application-view ID</dt>
            <dd>
              <ModelIdentifier value={model.applicationViewId} />
            </dd>
          </div>
          <div>
            <dt>Identity reliability</dt>
            <dd>{model.identityReliability}</dd>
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
            <dt>Purpose evidence</dt>
            <dd>
              {model.pagePurposeEvidence
                .map((item) => item.ruleId)
                .join(" · ") || "None observed"}
            </dd>
          </div>
          <div>
            <dt>ATS evidence</dt>
            <dd>{model.atsEvidence.join(" · ") || "None observed"}</dd>
          </div>
          <div>
            <dt>Truncation</dt>
            <dd>
              {model.truncation.truncated
                ? model.truncation.reasons
                    .map(
                      (reason) =>
                        `${reason} (+${model.truncation.omitted[reason]} omitted)`,
                    )
                    .join(" · ")
                : "Not truncated"}
            </dd>
          </div>
          {Object.entries(counts).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details className="disclosure">
        <summary>Semantic structure</summary>
        <ul className="technical-cards">
          {model.sections.map((section) => (
            <li key={section.sectionId}>
              <strong>
                <Wording value={section.title} />
              </strong>
              <span>
                {section.questionIds.length} questions ·{" "}
                {section.collectionIds.length} repeatable collections
              </span>
            </li>
          ))}
          {model.repeatableCollections.map((collection) => (
            <li key={collection.collectionId}>
              <strong>
                <Wording value={collection.label} />
              </strong>
              <span>
                {collection.recordIds.length} records · Add Another{" "}
                {collection.addActionId ? "linked" : "not linked"}
              </span>
            </li>
          ))}
        </ul>
      </details>
      <details className="disclosure">
        <summary>Observed actions ({model.actions.length})</summary>
        <p className="disclosure-note">
          Metadata only. These ATS actions cannot be activated here.
        </p>
        <ul className="technical-cards">
          {model.actions.map((action) => (
            <li
              key={action.actionId}
              className={action.dangerous ? "dangerous-action" : undefined}
            >
              <strong>
                <Wording value={action.label} />
              </strong>
              <span>
                {action.actionKind} · {action.disabled ? "disabled" : "enabled"}
              </span>
              {action.dangerous && (
                <span className="warning-text">
                  Warning: Submit boundary. Read-only metadata; not clickable.
                </span>
              )}
            </li>
          ))}
        </ul>
      </details>
      <details className="disclosure">
        <summary>Frame summaries ({model.frames.length})</summary>
        <ul className="technical-cards">
          {model.frames.map((frame) => (
            <li
              key={frame.frameId}
              data-warning={frame.warning ? true : undefined}
            >
              <strong>
                <Wording value={frame.title} />
              </strong>
              <span>
                {frame.mainFrame ? "Main" : "Child"} frame ·{" "}
                {frame.sameOrigin ? "same origin" : "cross origin"} ·{" "}
                {frame.inspected ? "inspected" : "not inspected"}
              </span>
              {frame.warning && (
                <span>
                  <Wording value={frame.warning} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function PageSummary({ model }: { model: ApplicationPageModelV2 }) {
  const notices = getApplicationPageModelPresentation(
    model.stabilizationStatus,
    model.truncation.truncated,
  );
  return (
    <section className="page-model" aria-labelledby="page-summary-heading">
      <div className="summary-heading">
        <div>
          <p className="eyebrow">
            {model.truncation.truncated
              ? "Partial current-view capture"
              : "Current-view capture"}
          </p>
          <h3 id="page-summary-heading">
            <Wording value={model.title} />
          </h3>
        </div>
        <Badge
          tone={
            model.identityReliability === "reliable" &&
            model.stabilizationStatus === "stable"
              ? "positive"
              : "warning"
          }
        >
          {describeCaptureStatus(model.stabilizationStatus)}
        </Badge>
      </div>
      {(model.pagePurpose === "review" ||
        model.pagePurpose === "review-submit-boundary" ||
        model.actions.some((action) => action.dangerous)) && (
        <p className="dry-run-notice">
          <strong>Review required.</strong> This view contains Review or
          Submit-boundary evidence. No application completeness, approval, or
          submission readiness is implied.
        </p>
      )}
      <dl className="metric-grid" aria-label="Current-view summary">
        <div>
          <dt>Probable ATS</dt>
          <dd>{model.probableAts}</dd>
        </div>
        <div>
          <dt>Page purpose</dt>
          <dd>{model.pagePurpose}</dd>
        </div>
        <div>
          <dt>View identity</dt>
          <dd>
            <ModelIdentifier value={model.applicationViewId} shorten />
          </dd>
        </div>
        <div>
          <dt>Sections</dt>
          <dd>{model.summary.sections}</dd>
        </div>
        <div>
          <dt>Collections / records</dt>
          <dd>
            {model.summary.repeatableCollections} /{" "}
            {model.summary.repeatableRecords}
          </dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd>{model.summary.questions}</dd>
        </div>
        <div>
          <dt>Required / optional / unspecified</dt>
          <dd>
            {model.summary.requiredQuestions} /{" "}
            {model.summary.optionalQuestions} /{" "}
            {model.summary.unspecifiedQuestions}
          </dd>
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

const PLAN_GROUPS: Array<{
  disposition: FillPlanDispositionV2;
  title: string;
}> = [
  { disposition: "ready", title: "Ready" },
  { disposition: "needs-review", title: "Needs Review" },
  { disposition: "manual-only", title: "Manual Completion" },
  { disposition: "prohibited", title: "Prohibited" },
  { disposition: "invalid", title: "Invalid" },
];
export function FillPlanReview({ plan }: { plan: FillPlanV2 }) {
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
          <p className="eyebrow">Current-view plan status</p>
          <h3 id="fill-plan-heading">Current-view fill plan</h3>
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
      {plan.viewReviewReasons.length > 0 && (
        <p className="dry-run-notice">
          <strong>Review required:</strong> {plan.viewReviewReasons.join(" · ")}
        </p>
      )}
      <dl className="plan-counts" aria-label="Current-view plan counts">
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
        if (!entries.length) return null;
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
                    <Badge
                      tone={
                        entry.requirementState === "required"
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {entry.requirementState === "unspecified"
                        ? "Requirement Unspecified"
                        : entry.requirementState}
                    </Badge>
                  </div>
                  <p>
                    {entry.reasonCodes.map(describeFillPlanReason).join(" · ")}
                  </p>
                  <ul>
                    {entry.controls.map((control) => (
                      <li key={control.controlId}>
                        {control.semanticPart ??
                          describeControlType(control.controlType)}
                        : {control.review.text ?? "No review value available"}
                        {control.review.truncated ? "…" : ""}
                      </li>
                    ))}
                  </ul>
                  <details className="nested-details">
                    <summary>Entry technical details</summary>
                    <p>
                      <ModelIdentifier value={entry.planEntryId} /> · policy{" "}
                      {entry.answerPolicy} · {entry.reasonCodes.join(", ")}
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
              <li key={entry.questionId}>
                <div className="plan-entry-heading">
                  <strong>
                    {entry.questionLabel || "Unlabelled required question"}
                  </strong>
                  <Badge tone="warning">Required</Badge>
                </div>
                <p>{describeMissingRequiredReason(entry.reason)}</p>
                <p>
                  Unresolved controls:{" "}
                  {entry.unresolvedControlIds.map(shortenModelId).join(", ")}
                </p>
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
    useState<ApplicationPageModelV2 | null>(null);
  const [drafts, setDrafts] = useState<Map<string, ProposedAnswerValueV2>>(
    new Map(),
  );
  const [fillPlan, setFillPlan] = useState<FillPlanV2 | null>(null);
  const shellStateRef = useRef<ShellState | null>(null);
  const applicationModelRef = useRef<ApplicationPageModelV2 | null>(null);
  const clearDraftsAndPlan = () => {
    setDrafts(new Map());
    setFillPlan(null);
  };
  const clearApplicationModel = () => {
    applicationModelRef.current = null;
    setApplicationModel(null);
    clearDraftsAndPlan();
  };
  const replaceApplicationModel = (model: ApplicationPageModelV2) => {
    clearDraftsAndPlan();
    applicationModelRef.current = model;
    setApplicationModel(model);
  };
  const updateDraft = (
    answer: ProposedAnswerValueV2 | null,
    controlId: string,
  ) => {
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
    if (
      shouldClearApplicationPageModel(
        shellStateRef.current,
        state,
        applicationModelRef.current,
      )
    )
      clearApplicationModel();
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
    const timer = window.setInterval(
      () =>
        void refresh().catch(() => {
          setConnectionFailed(true);
          clearApplicationModel();
        }),
      2_000,
    );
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
  const browser = shellState?.browser ?? closedBrowser;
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
              Inspect and plan the currently captured application view.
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
          pageTitle={applicationModel?.title.text}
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
        </StageCard>
        <StageCard
          stage="inspect"
          number={2}
          title="Inspect"
          description="Navigate the dedicated Chrome page to a sanitized HTTPS URL and capture its current structural view."
          currentStage={currentStage}
        >
          <label className="url-field" htmlFor="application-url">
            <span>Application URL</span>
            <input
              id="application-url"
              type="url"
              inputMode="url"
              value={applicationUrl}
              placeholder="https://example.test/apply"
              disabled={actionPending}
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
          {applicationModel ? (
            <PageSummary model={applicationModel} />
          ) : (
            <p className="empty-state">
              No current-view model has been captured.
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
                Drafts remain in memory and are tied to this current view and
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
              Capture a current-view model before drafting answers.
            </p>
          )}
        </StageCard>
        <StageCard
          stage="review-plan"
          number={4}
          title="Review Plan"
          description="Generate and review a non-executing plan for the currently captured view."
          currentStage={currentStage}
        >
          <button
            className="primary-action plan-action"
            type="button"
            disabled={
              actionPending ||
              !applicationModel ||
              applicationModel.identityReliability !== "reliable"
            }
            onClick={() => {
              if (applicationModel)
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
          {fillPlan ? (
            <FillPlanReview plan={fillPlan} />
          ) : (
            <div className="plan-empty">
              <p className="scope-notice">{CURRENT_PAGE_SCOPE_NOTICE}</p>
              <p className="dry-run-notice">{DRY_RUN_NOTICE}</p>
              <p className="empty-state compact">
                No current-view fill plan has been generated.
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
