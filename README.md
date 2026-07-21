# Ascent

Ascent is a desktop-first macOS job application assistant. The active product scope is the **Job Auto-Applier MVP**. Dashboard and job-tracking functionality are deferred to the later MLP portion and are not implemented in this scaffold.

M0-002 extends the Electron foundation with an isolated automation-worker process and command protocol. Browser automation, Chrome launching, ATS behavior, submission, persistence, authentication, and dashboard functionality are not implemented.

## Prerequisites

- Node.js 22.13.x (the current verified version is 22.13.1)
- npm 10.9.x (the current verified version is 10.9.2)
- macOS for later visible desktop validation; headless checks run on Linux

Dependencies are installed locally. Do not use global packages or `sudo`.

## Install

```bash
npm install
```

`package-lock.json` pins the complete dependency graph.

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

Build, typecheck, lint, format checking, and tests are suitable for the headless Linux container. `npm run dev` requires a display server and is therefore reserved for visible validation on a physical Mac or another graphical environment. `npm run package` additionally requires Electron's platform runtime download and is separate from the required headless build check.

## Repository structure

```text
apps/
  desktop/
    src/
      main/                 Electron main process
      preload/              Narrow contextBridge boundary
      renderer/             React application shell
    tests/                  Desktop boundary tests
packages/
  shared/
    src/                    Shared IPC contracts and types
    tests/                  Contract tests
  automation-worker/
    src/                    Compilable worker placeholder
    tests/                  Placeholder boundary tests
docs/                       Approved product documentation
team/roles/                 Role responsibilities
```

## Architecture and trust boundaries

- The **renderer** contains untrusted UI code. It has no direct Electron, Node.js, filesystem, shell, child-process, environment-variable, or browser-session access.
- The **preload** script exposes only the typed `window.ascent` API through `contextBridge`.
- The **main process** owns privileged desktop operations and registers an explicit IPC channel allowlist.
- Future Playwright automation will run in the separate worker established by M0-002. The worker currently has no Playwright dependency, browser launch code, ATS behavior, or process-management authority outside Electron main.
- Credentials, browser cookies, ATS sessions, and browser profiles must never be exposed to the renderer.
- Future dashboard compatibility must not cause dashboard functionality to enter the active Job Auto-Applier MVP scope.

The desktop window uses context isolation, sandboxing, disabled Node integration, enabled web security, restrictive development/production Content Security Policies, denied permission requests, blocked unexpected navigation, and denied new-window creation. No broad external URL-opening behavior exists.

## Automation worker boundary

Electron main is the only process allowed to create, stop, restart, or communicate with the automation worker. It uses a fixed bundled entrypoint, an allowlisted environment, correlated command timeouts, graceful shutdown with forced termination fallback, and safe lifecycle states: `stopped`, `starting`, `ready`, `stopping`, and `failed`. Worker failure rejects pending commands without terminating the desktop application. The packaged Electron executable runs this fixed child entry in Node mode; no renderer input can choose the executable, path, arguments, or environment.

The worker protocol has fixed version `1`. Commands carry a unique command ID, issue time, expected revision, command type, and typed payload. Responses return the command ID, status, current revision, and either a typed result or structured error. Unsupported versions are rejected rather than upgraded.

Worker revision starts at `0`. `session:initialize` and `session:close` require the exact current revision and increment it once on success. `worker:ping` and `session:get-status` are read-only. Accepted responses are cached by command ID: exact duplicates return the original result without re-execution, while conflicting reuse returns `COMMAND_ID_CONFLICT`. The cache is an in-memory FIFO limited to 100 entries, so idempotency is limited to retained entries in the current worker process.

The current command set is deliberately limited to:

- `worker:ping`
- `session:initialize`
- `session:get-status`
- `session:close`

The renderer receives only explicit start, stop, worker-status, session-initialize, session-status, and session-close capabilities. It receives no process ID, child handle, stack trace, environment data, raw worker message, executable path, or generic command bridge.

`npm run test` builds the shared and worker artifacts, then runs protocol, runtime, real child-process, lifecycle-controller, renderer-boundary, and M0-001 regression tests. M0-003 will add separately approved browser behavior; M0-002 includes no Playwright or browser automation.

## Current validation limits

The remote Linux LQCloud container can verify installation, compilation, the real Node worker boundary, linting, formatting, and tests without launching a GUI. Electron packaging can also run headlessly after the pinned platform runtime is available; this environment still lacks that runtime, so package assembly remains part of physical-Mac validation. A visible Electron launch, main/preload integration, worker controls, and macOS-specific shutdown behavior are pending on that Mac. Signing and notarization are not part of M0-002.

See [the approved architecture](docs/architecture.md) for the long-term system direction. The current code intentionally stops at process isolation and a minimal in-memory session protocol: **Playwright and browser automation remain unimplemented in M0-002**.
