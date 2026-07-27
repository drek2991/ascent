import { builtinModules } from "node:module";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: true,
    lib: {
      entry: "src/worker.ts",
      fileName: () => "automation-worker.cjs",
      formats: ["cjs"],
    },
    minify: true,
    outDir: "dist",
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
