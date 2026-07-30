# Ascent

Ascent is a desktop-first macOS job application assistant. The active product scope is the **Job Auto-Applier MVP**. Dashboard and job-tracking functionality are deferred to the later MLP portion.

M0-006 upgrades the read-only application model and dry-run fill plan to version 2 for the **current stabilized ATS view**. It adds opaque logical-view identity, strict required/optional/unspecified evidence, composite questions, custom-control semantics, structural file metadata, semantic sections and repeatable records, bounded Workday enhancements, sensitive-answer policy, and conservative Review/Submit-boundary classification. The four Connect, Inspect, Draft, and Review Plan stages remain non-executing: M0-006 does not fill, click, upload, traverse, approve, or submit in Chrome.

## Prerequisites

- Node.js 22.13.1, pinned by `.nvmrc`
- npm 10.9.x
- Installed branded Google Chrome on macOS for visible browser use
- A physical Mac for Electron and Chrome smoke testing; normal verification runs headlessly on Linux without Chrome

Dependencies are installed locally. Do not use global packages or `sudo`, and do not change the machine-level Node installation automatically.

## Physical-Mac setup

```bash
nvm use
npm ci
```

`nvm use` selects Node 22.13.1 from the root `.nvmrc`. `npm ci` installs the exact dependency graph in `package-lock.json`.

## Commands

```bash
npm run dev          # Start Electron development mode; requires a graphical environment
npm run build        # Compile every workspace and desktop Vite bundle
npm run package      # Package Electron after its platform runtime is available
npm run typecheck    # Strict TypeScript checks across every workspace
npm run lint         # ESLint checks across the repository
npm run format       # Apply Prettier formatting
npm run format:check # Verify formatting
npm run test         # Run focused Vitest checks
```

Required Linux verification, which does not launch Electron or Chrome:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run build
npm run test
npm audit --omit=dev
```

Focused M0-006 model, identity, policy, Workday, planner, and desktop-boundary tests:

```bash
npm run test -- packages/shared/tests/application-page-model.test.ts packages/shared/tests/fill-plan.test.ts packages/shared/tests/automation-protocol.test.ts packages/automation-worker/tests/application-model.test.ts packages/automation-worker/tests/application-page-extraction.test.ts packages/automation-worker/tests/application-view-identity.test.ts packages/automation-worker/tests/answer-policy.test.ts packages/automation-worker/tests/workday-application-enhancements.test.ts packages/automation-worker/tests/fill-planner.test.ts packages/automation-worker/tests/runtime.test.ts apps/desktop/tests/ipc.test.ts apps/desktop/tests/shell.test.ts apps/desktop/tests/renderer-presentation.test.tsx
```

Physical-Mac smoke testing:

```bash
nvm use
npm ci
npm run dev
```

For M0-005, use the accepted HP Workday Create Account page. Start the worker and session, launch Chrome, inspect the URL, and wait for or refresh to the stable four-question model. Enter a synthetic email proposal in Ascent, do not enter either password, optionally propose the terms checkbox as true, and explicitly select **Generate Fill Plan**. Confirm the revision is unchanged; email is ready; both required passwords appear only in Missing Required as manual Chrome entry; the Prohibited plan-entry group is empty; the overall status is `needs-review`; terms is ready only when proposed; Create Account and the honeypot are absent; and Chrome fields remain unchanged. Edit the email and confirm the plan disappears, regenerate and confirm a new plan ID, refresh the model and confirm drafts and plan clear, then close Chrome, the session, and the worker. This corrected M0-005 physical macOS smoke test passed before M0-005A implementation began.

For M0-005A, repeat that flow and confirm the four visible workflow stages, compact Worker/Session/Chrome/Revision status header, current-page summary, Required and Optional badges, separate Editable/Manual completion/Unavailable/Prohibited states, and the **Current-page plan status** wording. Passwords must say **Manual entry required in Chrome. Ascent does not accept passwords.** and no password draft input may exist. The plan must show compact disposition counts, hide empty group bodies, and display both the full current-page scope disclaimer and full dry-run notice. Use the keyboard to operate all controls and the native Technical details, Frame summaries, Raw observed actions, Observed messages, model/plan warning, entry details, and Build diagnostics disclosures. At the 720-pixel minimum window width, long questions and URLs must wrap with no horizontal scrolling. Confirm Submit remains warning-styled metadata with no interactive control and Chrome remains unchanged.

For M0-006, run the twelve-view physical-Mac procedure and value-free final Review category benchmark in [the Workday coverage ledger](docs/m0-006-workday-coverage.md). Confirm same-document Workday step changes rotate the application-view ID, answer/value-only changes do not, stale/uncertain status clears displayed models/drafts/plans, Review or Submit-boundary views are always review-required, and no page mutation occurs. The initial implementation truthfully leaves these Mac outcomes `not run`; acceptance requires the documented documentation-only ledger closeout commit.

Open **Build diagnostics** and confirm the application package, automation protocol, application model, and fill-plan versions. M0-006 must display application model 2 and fill plan 2 while the automation protocol remains 1. The Git commit is collected only at compile time using a bounded fixed Git invocation and should match `git rev-parse --short=12 HEAD` for the tested build; if Git metadata was unavailable during the build, it safely displays `unknown`. No Git command runs in the packaged application.

## Repository structure

```text
apps/
  desktop/
    src/
      main/                 Electron main process and trusted browser configuration
      preload/              Narrow contextBridge boundary
      renderer/             Minimal worker and inspection controls
    tests/                  Desktop boundary and controller tests
packages/
  shared/
    src/                    Versioned protocol, IPC contracts, and page-model schema
    tests/                  Contract and page-model validation tests
  automation-worker/
    src/                    Playwright lifecycle and read-only page/form inspection
    tests/                  Runtime, browser, inspection, model, and process tests
docs/                       Approved product documentation
team/roles/                 Role responsibilities
```

## Architecture and trust boundaries

The renderer is untrusted and has no direct Electron, Node.js, filesystem, shell, child-process, environment-variable, Playwright, cookie, storage, profile, or browser-session access. Preload exposes only typed semantic methods. Electron main owns the worker lifecycle and computes trusted browser configuration. Browser automation remains inside the separate worker process.

The desktop window retains context isolation, sandboxing, disabled Node integration, enabled web security, restrictive development and production Content Security Policies, denied permission requests, blocked unexpected navigation, and denied new-window creation. No broad external URL-opening behavior exists.

The renderer receives no generic worker or Playwright bridge. It cannot choose a browser executable, profile directory, launch arguments, headers, scripts, cookies, or storage operations. Renderer-facing errors are controlled and do not include raw Playwright stacks, process IDs, executable paths, or profile paths.

## Google Chrome and Playwright

The automation worker depends on `playwright-core`; it does not install or download Playwright Chromium. On the approved macOS platform it launches branded Google Chrome from its standard application path, visibly and with bounded launch timing. There is no fallback to Chromium, Safari, Firefox, Edge, or another browser. If Google Chrome is unavailable or cannot launch, the worker returns a structured, sanitized error and remains isolated from the renderer and main process.

Linux build and unit-test verification uses test doubles and does not require Google Chrome. The real visible integration is intentionally a physical-Mac smoke test.

## Dedicated Ascent browser profile

Electron main derives the stable profile directory from its application-data location:

```text
<Electron userData>/browser-profiles/primary
```

The worker creates the directory before launch and uses Playwright's persistent-context API. It is never deleted or reset automatically. Only one active context may use it at a time. Ascent never points Chrome at the user's default or normal personal profile because doing so could expose personal sessions, cookies, history, credentials, extensions, and profile locks to automation. The profile path and its contents never cross into the renderer.

## Browser lifecycle

The worker reports `closed`, `launching`, `ready`, `navigating`, `closing`, or `failed`. Chrome launches only after the worker is ready and an automation session is active, and only after the user selects **Launch Chrome**. Duplicate commands are idempotent and cannot create multiple contexts. Closing an already closed browser is safe. Closing a session and stopping the worker both attempt to close the persistent context. Unexpected context closure becomes `failed`; the user may explicitly launch a new context, and there is no automatic restart loop.

Browser launch, initial navigation, inspection, controller command handling, and shutdown all use bounded timeouts. Navigation waits for `domcontentloaded`, not network idle, because ATS pages can maintain long-lived background connections. A recoverable navigation failure leaves the context available for another explicit inspection.

## URL validation

Normal product use accepts only absolute HTTPS URLs. HTTP is enabled only in automated tests for local fixtures and is visibly identified by the inspection's `secure` field. Empty, malformed, overlong, credential-bearing, relative, `file:`, `javascript:`, `data:`, `blob:`, `about:`, `chrome:`, `chrome-extension:`, and custom-protocol URLs are rejected. The renderer can supply only the URL string.

Before navigation, the worker resolves every available IPv4 and IPv6 address through the operating-system resolver and requires every result to be globally routable. DNS failure, empty results, loopback, private-use, link-local, unspecified, multicast, carrier-grade NAT, reserved or special-purpose, documentation/test, IPv6 unique-local, site-local, and private IPv4-mapped IPv6 destinations are rejected. Main-document redirect requests receive the same validation before they are allowed to continue. After the response, the worker also checks Playwright's actual connected server address before collecting or returning a snapshot. DNS records and connected addresses never cross into renderer APIs or normal logs.

Snapshots include bounded requested and final URLs with credentials, query strings, and fragments removed so tokens and personal query data do not cross into the renderer. Popups and unrequested pages are closed. Download acceptance is disabled and download events are cancelled. No external browser is opened.

## Read-only inspection output

Inspection navigates the active page without clicking, typing, selecting, uploading, submitting, or advancing an application workflow. It returns one in-memory, bounded structural snapshot with:

- requested and final URL, title, timestamp, navigation outcome, optional main-document HTTP status, and secure/non-secure indicator;
- form, visible field, visible button, and visible link counts;
- a conservative list of top-level visible headings;
- bounded visible field descriptors containing only a generated snapshot ID, category, input type, accessible name or label, required, disabled, read-only, and autocomplete metadata;
- probable ATS classification and concise evidence;
- current worker revision.

The captured application model carries the same sanitized requested/final URL pair and conservative ATS hint directly, so renderer model capture does not need to retain or merge the preceding inspection snapshot.

The worker does not return field values, hidden inputs, password contents, cookies, local storage, browser history, profile contents, full HTML, full page text, arbitrary attributes, tokens, request bodies, screenshots, or uploads. Inspection content is kept only in the current renderer/worker memory and is not persisted.

Probable ATS classification is a non-authoritative hint: `workday`, `greenhouse`, or `unknown`. It uses requested/final hostnames and limited stable structural markers. Unknown sites remain inspectable. No Workday or Greenhouse adapter or ATS-specific execution exists in M0-004.

## Current-view application model V2

M0-006 defines `ApplicationPageModelV2` with `applicationPageModelVersion: 2` as an ATS-neutral structural observation of the current stabilized logical view. It carries sanitized requested/final URLs, page-instance/snapshot/application-view identities, identity reliability, probable ATS evidence, conservative page purpose, semantic summaries, flat reference-validated frames/forms/sections/collections/records/questions/actions/messages, and exact bounded truncation counts. Questions retain requirement state and fixed evidence, answer policy, composite controls and semantic parts, choice cardinality, interaction mode, structural file capability, safe option selection state, and visible wording-truncation metadata. Workday annotations run only after authorized Workday classification and exact allowlisted marker association; unknown ATS pages always use generic rules.

The public `pageInstanceId` remains stable across repeated captures and same-document History API or fragment navigation for one main document. It rotates on reload, true new-document navigation, page/context closure, or browser-state reset. Every newly executed capture receives a fresh public `snapshotId`; exact replay of the same command ID returns the cached original `snapshotId`. All frame, form, section, question, control, option, action, and message IDs are opaque, snapshot-local identities that must not be reused across captures.

The worker keeps only an in-memory metadata registry for the latest successful snapshot: session ID, internal navigation generation, target ID and type, `snapshotId`, `pageInstanceId`, and opaque frame association. Replacement is atomic, and the registry is cleared before capture and whenever navigation, page, context, or browser state invalidates it. It never stores Playwright `ElementHandle`, `Locator`, `Frame`, or `Page` objects, selectors, XPath, DOM paths, raw DOM IDs, ordinals, or serialized resolution recipes.

Capture is read-only: it does not click, type, select, upload, focus, navigate, or submit. `page:get-application-model` requires an active session and ready inspected page, uses `expectedRevision: null`, and does not advance the worker revision. Exact duplicate command IDs return the cached response without recapture; a new command ID creates a fresh snapshot at the same revision.

Before extraction, the worker observes relevant DOM mutations for up to 8 seconds within one 12-second overall capture budget. Meaningful filtered application structure must be observed for at least 1.5 seconds and remain mutation-quiet for 500 ms before the model is `stable`; a genuinely empty, titled static document can become `stable` only after 3 seconds. Readiness is derived from eligible application forms, answer controls, and application-scoped actions after excluding navigation, headers, footers, global utilities, and cookie/privacy chrome. The worker never waits for network idle, and relevant mutations reset only the quiet period, not either absolute deadline. Accessible same-origin frames that appear during observation join the mutation lifecycle.

At the observation deadline, meaningful structure that never settled produces a bounded `timed-out` model, while an apparent unhydrated or structureless shell produces `incomplete`. The renderer presents both as warnings with one explicit **Refresh Model** action and never describes them as complete; it does not refresh or recapture automatically. `truncation` remains independent and reports only limit-based omissions, so a stable model may be truncated and a warning-status model may be untruncated. Exhausting the overall budget remains a hard timeout. New-document navigation before or during capture fails with a controlled page-change error instead of returning mixed state. Schema text and collections have fixed global and per-parent limits; overflow is safely omitted and reported by collection in `truncation.reasons` and exact `truncation.omitted` counts.

The main frame and accessible same-origin child frames are inspected. Frame summaries identify the main frame, accessibility and inspection outcome, sanitized URL, truncation, and controlled warnings. Cross-origin children are represented only by sanitized frame metadata and are marked inaccessible and uninspected; their forms, controls, actions, and messages are never collected. Inaccessible same-origin frames are likewise summarized without content.

Questions and controls expose richer read-only structural metadata: document-relative order, required/disabled/read-only state, existing-answer presence, validation state, multiple-value behavior, native control type, autocomplete, bounded option metadata, and non-sensitive length/numeric/step/pattern-presence constraints. Eligibility is evaluated before collection limits. Visibility checks include relevant ancestors, hidden/inert/ARIA and computed-style state, geometry, clipping, and clear off-canvas placement without requiring vertical viewport intersection for normal below-fold content. Collapsed zero-area CSS clip regions are excluded even when the transformed bounding rectangle remains positive; visually hidden native controls remain eligible when a visible, semantically associated label or operable custom-control proxy represents them. Other suspicious structural hiding without a credible human-facing path is excluded using combined evidence rather than honeypot wording alone. Form and page summaries report corrected structural counts. Actions include expanded semantic classifications and structural associations. A submit action is always marked as dangerous metadata; observed actions remain non-interactive and cannot cross the final submission boundary.

The model never includes entered values, selected/checked state, file paths or contents, password, one-time-code, payment-card, SSN, taxpayer, credential, passcode, or similarly sensitive controls. It also excludes cookies, storage, sessions, raw HTML, arbitrary page text and attributes, query strings, fragments, and credentials in URLs. Help, validation, warning, and page-message content is represented by generic presence indicators so arbitrary page text and personal data do not cross the worker boundary; severity and structural association remain available. All model and registry data remains in worker memory only.

## Current-view answer drafts and dry-run fill plans

The renderer keeps explicitly entered draft answers only in local React memory. Drafts use a strict union: exact text, boolean, one opaque option ID, or a unique bounded list of opaque option IDs. Raw option values are never execution targets. Drafts are grouped by logical question and bind to the active page instance, application view, and snapshot. They clear when inspection/refresh starts or fails, the worker/session/Chrome closes, the browser status reports stale/uncertain/different view identity, or other accepted invalidation occurs. Editing any draft invalidates the displayed plan. Drafts and plans are never persisted.

`FillPlanV2` has independent `fillPlanVersion: 2` and `scope: "current-view"`. One plan entry represents one logical question with ordered per-control review components. Only positively required questions enter Missing Required; unanswered unspecified requirements are review-required rather than silently optional. Partial composites, incomplete wording, partial models, Review views, Submit boundaries, and zero-answer-control views cannot produce unqualified readiness. File controls remain manual-only, and no file/path proposal type exists. Plan generation remains explicitly user-triggered and the exact dry-run notice states that it does not enter answers, navigate, activate ATS actions, or submit anything.

Future-execution readiness is limited to compatible text, email, phone, URL, number, date, month, time, textarea, standalone checkbox, known single/multiple choices, and comboboxes with complete structural options. Structural length, numeric range, and machine-readable date/month/time constraints are checked. Unknown targets, stale page or snapshot identities, mismatched question/control/option associations, incompatible answer kinds, duplicate choices, and hard limits fail with controlled errors.

Passwords and SSN or explicit national-identification fields are protected: Ascent never accepts or displays their answer values. A protected field without a proposal creates no plan entry. When required and unresolved, it appears only in Missing Required as manual Chrome completion and makes the plan `needs-review`; an optional unanswered protected field does not affect readiness. An adversarially supplied protected proposal produces a value-free prohibited entry and a `blocked` plan. File uploads, rich-text editors, unknown controls, structurally ambiguous controls, and optionless or truncated choice controls are manual-only. Disabled and read-only controls are prohibited only when proposed, never expose proposed review values, and cannot be future-executable; required disabled or read-only questions without proposals remain reported as unavailable for automated completion without blocking the plan. Hidden or suppressed non-human controls remain excluded by model capture, and observed actions are never answer-plan entries.

Required answer-bearing controls without a valid executable proposal are reported separately. Passwords use `PASSWORD_MANUAL_ENTRY_REQUIRED`, and other protected-identification fields use `PROTECTED_FIELD_MANUAL_ENTRY_REQUIRED`. `hasExistingAnswer: true` may satisfy the report, `false` does not, and `unknown` remains review-required without implying that the field is empty. Existing values are never read or inferred. Optional unanswered controls do not prevent readiness, and required actions are not questions.

The `page:create-fill-plan` worker command requires an active session, ready loaded page, and current metadata-only registry. It uses `expectedRevision: null`, does not navigate, inspect values, invoke Playwright interaction methods, mutate page or browser storage, focus or blur controls, or increment the worker revision. Exact command-ID replay returns the original plan; a new command ID produces a new plan ID; conflicting reuse is rejected. Plans are invalid after navigation/reload, model replacement, browser/session/worker closure, or any draft edit. No execute-plan command exists; fill execution remains deferred to a separately approved milestone.

Hard limits are 250 proposals, 5,000 text characters per answer, 100 selected options per answer, 500 total selected options, 250 plan entries, 250 missing-required entries, 50 warnings, 10 reason codes per entry, and 500 displayed review characters. Inputs over hard limits are rejected rather than silently dropped.

## Protocol and revision behavior

Protocol version remains `1`. The explicit browser commands are:

- `browser:launch`
- `browser:get-status`
- `page:inspect-url`
- `page:get-application-model`
- `page:create-fill-plan`
- `browser:close`

Launch, URL inspection, and a browser close that changes state require the exact current revision and increment it once on success. URL inspection is read-only with respect to application fields but is revision-mutating because it changes the active browser page. Application-model capture, fill-plan generation, and browser/session status commands do not increment revision. Exact duplicate command IDs return the cached response without re-execution; conflicting command-ID reuse and stale revisions return structured errors. The in-memory command cache remains FIFO and bounded to 100 entries for the current worker process.

Unexpected Chrome closure changes browser lifecycle to `failed` without incrementing worker revision because it is an external event, not an accepted protocol command. The next correlated status response reports the same revision and failed lifecycle. A later explicit close from `failed` normalizes the browser to `closed` and increments once; an explicit relaunch may also recover.

## Current limitations

All automation/session state, command-ID cache entries, inspection snapshots, application page models, view-identity mappings, target metadata, answer drafts, fill plans, and browser lifecycle status are in memory. Only the dedicated Chrome profile persists across application restarts. Packaging, signing, and notarization are not part of this milestone. The physical-Mac Workday walkthrough and documentation-only ledger closeout remain required before M0-006 acceptance.

M0-006 intentionally does **not** implement browser form filling or editing, clicks or selection, application traversal, back/next execution, uploads, password or SSN handling, multi-view accumulation, persistence, profile matching or answer generation, review reconciliation, application-wide completeness/readiness, approval, submission, dashboard/SaaS work, generic IPC, renderer selectors/locators/DOM references, or M0-007 work.

See [the approved architecture](docs/architecture.md) for the long-term system direction.
