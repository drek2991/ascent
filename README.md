# Ascent

Ascent is a desktop-first macOS job application assistant. The active product scope is the **Job Auto-Applier MVP**. Dashboard and job-tracking functionality are deferred to the later MLP portion and are not implemented in this scaffold.

M0-001 establishes the Electron application foundation only. Browser automation, Chrome launching, ATS behavior, submission, persistence, authentication, and dashboard functionality are not implemented.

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
- Future Playwright automation will run in a separate worker. M0-001 contains no Playwright dependency, browser launch code, worker process spawning, or command protocol; worker isolation and protocols belong to M0-002.
- Credentials, browser cookies, ATS sessions, and browser profiles must never be exposed to the renderer.
- Future dashboard compatibility must not cause dashboard functionality to enter the active Job Auto-Applier MVP scope.

The desktop window uses context isolation, sandboxing, disabled Node integration, enabled web security, restrictive development/production Content Security Policies, denied permission requests, blocked unexpected navigation, and denied new-window creation. No broad external URL-opening behavior exists.

## Current validation limits

The remote Linux LQCloud container can verify installation, compilation, linting, formatting, and tests without launching a GUI. Electron packaging can also run headlessly after the pinned platform runtime is available; this session's runtime download was blocked by the container network, so package assembly remains part of physical-Mac validation. A visible Electron launch and macOS-specific behavior are also pending on that Mac. Signing and notarization are not part of M0-001.

See [the approved architecture](docs/architecture.md) for the long-term system direction. The current code intentionally stops at the application shell: **browser automation has not been implemented in M0-001**.
