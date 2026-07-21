---
name: verify
summary: Verify the Electron shell in the headless Linux container.
---

# Verify Ascent desktop scaffold

1. Run `npm run build` to produce `.vite/build/main.js`, `.vite/build/preload.js`, and `.vite/renderer/main_window/`.
2. Copy the built renderer to a fresh `/tmp/ascent-runtime-*` directory. Inject a synthetic `mock-preload.js` before the renderer module; it must expose only `getApplicationMetadata` and `healthCheck` on `window.ascent`.
3. Serve the copied renderer with `python3 -m http.server` on an unused loopback port.
4. Because this container runs as root, run `/usr/bin/chromium --headless` through `runuser -u nobody` with a fresh, `nobody`-owned `--user-data-dir`. Capture `--dump-dom` output.
5. Verify the DOM shows Ascent, Job Auto-Applier MVP, Ready, Connected, and the browser-automation-not-implemented notice.
6. Probe the failure path with both synthetic API methods rejecting; verify the shell renders Unavailable without losing the scope or notice.

The synthetic preload is necessary because the container cannot download Electron's platform runtime reliably and has no GUI/display server. It verifies the built renderer at its browser surface, but full main/preload IPC integration and visible macOS behavior remain pending physical-Mac validation.
