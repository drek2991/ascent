import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { readBuildCommit } from "./build-metadata";

export default defineConfig(({ command }) => ({
  base: "./",
  build: {
    outDir: ".vite/renderer/main_window",
  },
  define: {
    __ASCENT_BUILD_COMMIT__: JSON.stringify(readBuildCommit()),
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
