import { builtinModules } from "node:module";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    copyPublicDir: false,
    emptyOutDir: false,
    lib: {
      entry: "src/automation-worker-entry.ts",
      fileName: () => "automation-worker.cjs",
      formats: ["cjs"],
    },
    minify: true,
    outDir: ".vite/build",
    rollupOptions: {
      external: [
        ...builtinModules,
        ...builtinModules.map((moduleName) => `node:${moduleName}`),
        "playwright-core",
      ],
    },
    sourcemap: true,
  },
});
