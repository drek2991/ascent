import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: "./",
  build: {
    outDir: ".vite/renderer/main_window",
  },
  plugins: [
    react(),
    {
      name: "ascent-content-security-policy",
      transformIndexHtml(html) {
        const connectSource =
          command === "serve"
            ? "connect-src 'self' ws://localhost:* http://localhost:*;"
            : "connect-src 'self';";

        return html.replace("__CSP_CONNECT_SRC__", connectSource);
      },
    },
  ],
}));
