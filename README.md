# Ascent

Ascent is a desktop-first macOS job application assistant. The active product scope is the **Job Auto-Applier MVP**. Dashboard and job-tracking functionality are deferred to the later MLP portion.

M0-003 adds explicit installed-Google-Chrome lifecycle control and bounded, read-only URL inspection to the separate automation worker established by M0-002. Filling, application traversal, ATS-specific execution, review, approval, submission, persistence, authentication, and dashboard functionality remain unimplemented.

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

Physical-Mac smoke testing:

```bash
nvm use
npm ci
npm run dev
```

In the application, start the worker, initialize the session, explicitly launch Chrome, inspect `https://example.com`, request browser status, close Chrome, close the session, and stop the worker. Chrome never launches automatically. Confirm the revision advances once for launch, inspection, browser close, and session close, while status requests leave it unchanged.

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
    src/                    Versioned protocol, IPC contracts, and sanitized result types
    tests/                  Contract tests
  automation-worker/
    src/                    Playwright Chrome lifecycle and read-only inspection
    tests/                  Runtime, browser, inspection, and child-process tests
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

The worker does not return field values, hidden inputs, password contents, cookies, local storage, browser history, profile contents, full HTML, full page text, arbitrary attributes, tokens, request bodies, screenshots, or uploads. Inspection content is kept only in the current renderer/worker memory and is not persisted.

Probable ATS classification is a non-authoritative hint: `workday`, `greenhouse`, or `unknown`. It uses requested/final hostnames and limited stable structural markers. Unknown sites remain inspectable. No Workday or Greenhouse adapter or ATS-specific execution exists in M0-003.

## Protocol and revision behavior

Protocol version remains `1`. The explicit browser commands are:

- `browser:launch`
- `browser:get-status`
- `page:inspect-url`
- `browser:close`

Launch, URL inspection, and a browser close that changes state require the exact current revision and increment it once on success. Inspection is read-only with respect to application fields but is revision-mutating because it changes the active browser page. Browser and session status commands do not increment revision. Exact duplicate command IDs return the cached response without re-execution; conflicting command-ID reuse and stale revisions return structured errors. The in-memory command cache remains FIFO and bounded to 100 entries for the current worker process.

Unexpected Chrome closure changes browser lifecycle to `failed` without incrementing worker revision because it is an external event, not an accepted protocol command. The next correlated status response reports the same revision and failed lifecycle. A later explicit close from `failed` normalizes the browser to `closed` and increments once; an explicit relaunch may also recover.

## Current limitations

All automation/session state, command-id cache entries, inspection snapshots, and browser lifecycle status are in memory. Only the dedicated Chrome profile persists across application restarts. Packaging, signing, and notarization are not part of this milestone. Physical-Mac Electron and visible Chrome smoke verification remains pending after the branch is pushed.

M0-003 intentionally does **not** implement form filling, field editing, application traversal, back/next workflows, uploads, authentication management, application records, local review, approval, submission, dashboard functionality, ATS adapters, AI APIs, cloud services, or application-content persistence.

See [the approved architecture](docs/architecture.md) for the long-term system direction.
