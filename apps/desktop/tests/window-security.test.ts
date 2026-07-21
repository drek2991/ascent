import { describe, expect, it, vi } from "vitest";
import {
  isAllowedRendererUrl,
  secureWebContents,
} from "../src/main/window-security";

describe("renderer navigation controls", () => {
  it("allows only the exact configured renderer URL", () => {
    const rendererUrl = "http://localhost:5173/";

    expect(isAllowedRendererUrl(rendererUrl, rendererUrl)).toBe(true);
    expect(
      isAllowedRendererUrl("http://localhost:5173/other", rendererUrl),
    ).toBe(false);
    expect(isAllowedRendererUrl("https://example.com", rendererUrl)).toBe(
      false,
    );
    expect(isAllowedRendererUrl("not a url", rendererUrl)).toBe(false);
  });

  it("denies new windows and prevents unexpected navigation", () => {
    const listeners = new Map<string, (event: never, url: string) => void>();
    const webContents = {
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(
        (event: string, listener: (event: never, url: string) => void) => {
          listeners.set(event, listener);
        },
      ),
    };

    secureWebContents(webContents, "file:///ascent/index.html");

    const windowHandler = webContents.setWindowOpenHandler.mock.calls[0]?.[0];
    expect(windowHandler?.({ url: "https://example.com" })).toEqual({
      action: "deny",
    });

    const preventDefault = vi.fn();
    listeners.get("will-navigate")?.(
      { preventDefault } as never,
      "https://example.com",
    );
    expect(preventDefault).toHaveBeenCalledOnce();
  });
});
