import path from "node:path";

export function getAscentBrowserProfilePath(userDataPath: string) {
  return path.join(userDataPath, "browser-profiles", "primary");
}

export function getGoogleChromeExecutablePath(platform = process.platform) {
  if (platform === "darwin") {
    return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  }
  if (platform === "win32") {
    return "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  }
  return "/usr/bin/google-chrome";
}
