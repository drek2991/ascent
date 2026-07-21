import type { BrowserWindow, HandlerDetails, WebContents } from "electron";

interface NavigationEvent {
  preventDefault(): void;
}

interface WebContentsSecurityTarget {
  setWindowOpenHandler(
    handler: (details: HandlerDetails) => { action: "deny" },
  ): void;
  on(
    event: "will-navigate",
    listener: (event: NavigationEvent, url: string) => void,
  ): void;
}

export function isAllowedRendererUrl(targetUrl: string, rendererUrl: string) {
  try {
    const target = new URL(targetUrl);
    const renderer = new URL(rendererUrl);

    if (target.protocol !== renderer.protocol) {
      return false;
    }

    return target.href === renderer.href;
  } catch {
    return false;
  }
}

export function secureWebContents(
  webContents: WebContentsSecurityTarget,
  rendererUrl: string,
) {
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  webContents.on("will-navigate", (event, url) => {
    if (!isAllowedRendererUrl(url, rendererUrl)) {
      event.preventDefault();
    }
  });
}

export function secureWindow(window: BrowserWindow, rendererUrl: string) {
  secureWebContents(window.webContents as WebContents, rendererUrl);
  window.webContents.session.setPermissionCheckHandler(() => false);
  window.webContents.session.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
}
