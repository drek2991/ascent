import type { AscentApi } from "@ascent/shared";

declare global {
  interface Window {
    ascent: AscentApi;
  }
}

export {};
