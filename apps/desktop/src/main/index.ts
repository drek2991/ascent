import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { AutomationWorkerController } from "./automation-worker-controller";
import {
  getAscentBrowserProfilePath,
  getGoogleChromeExecutablePath,
} from "./browser-configuration";
import { registerApplicationIpc } from "./ipc";
import { secureWindow } from "./window-security";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

let applicationIpcRegistered = false;
let shutdownInProgress = false;
let automationWorker: AutomationWorkerController | undefined;

function getRendererLocation() {
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) return MAIN_WINDOW_VITE_DEV_SERVER_URL;
  return new URL(
    path.posix.join("../renderer", MAIN_WINDOW_VITE_NAME, "index.html"),
    import.meta.url,
  ).toString();
}

async function createWindow() {
  const rendererLocation = getRendererLocation();
  const mainWindow = new BrowserWindow({
    width: 960,
    height: 820,
    minWidth: 720,
    minHeight: 620,
    show: false,
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  secureWindow(mainWindow, rendererLocation);
  mainWindow.once("ready-to-show", () => mainWindow.show());
  await mainWindow.loadURL(rendererLocation);
}

app.whenReady().then(async () => {
  automationWorker = new AutomationWorkerController({
    workerPath: path.join(import.meta.dirname, "automation-worker.cjs"),
    browserProfilePath: getAscentBrowserProfilePath(app.getPath("userData")),
    chromeExecutablePath: getGoogleChromeExecutablePath(),
  });
  if (!applicationIpcRegistered) {
    registerApplicationIpc(ipcMain, automationWorker);
    applicationIpcRegistered = true;
  }
  await createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on("before-quit", (event) => {
  if (shutdownInProgress) return;
  event.preventDefault();
  shutdownInProgress = true;
  void (automationWorker?.stop() ?? Promise.resolve()).finally(() =>
    app.quit(),
  );
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
