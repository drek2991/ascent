---
name: verify
summary: Verify the Electron shell and automation worker in headless Linux.
---

# Verify Ascent desktop and worker boundary

1. Run `npm run build` to produce `.vite/build/main.js`, `.vite/build/preload.js`, `.vite/build/automation-worker.cjs`, and `.vite/renderer/main_window/`.
2. Drive the real `AutomationWorkerController` against the built worker artifact from a short temporary TypeScript harness bundled with Vite. Capture the child PID and parent PID, then start, ping, initialize a session, read status, close the session, and stop. Verify revisions `0 → 1 → 2` and graceful child exit.
3. Copy the built renderer to a fresh `/tmp/ascent-runtime-*` directory. Inject a synthetic `mock-preload.js` before the renderer module; expose only the eight explicit methods declared by `AscentApi`.
4. Serve the copied renderer with `python3 -m http.server` on an unused loopback port.
5. Because this container runs as root, run `/usr/bin/chromium --headless` through `runuser -u nobody` with a fresh owned `--user-data-dir`. Capture `--dump-dom` output.
6. Verify the DOM shows Ascent, Job Auto-Applier MVP, Ready, Connected, worker state, revision, session state, four explicit controls, and the browser-automation-not-implemented notice.
7. Probe an unavailable worker and an operation failure; verify invalid controls are disabled and only the sanitized error reaches the rendered DOM.

The synthetic preload is necessary because the container has no GUI/display server and may lack Electron's platform runtime. The real Node child-process harness verifies main-controller-to-worker behavior. Real preload-to-main IPC, app shutdown, and visible macOS behavior remain pending physical-Mac validation.
