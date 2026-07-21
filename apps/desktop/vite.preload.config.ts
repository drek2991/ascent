import { builtinModules } from "node:module";
import { defineConfig } from "vite";

const nodeBuiltins = [
  "electron",
  ...builtinModules,
  ...builtinModules.map((moduleName) => `node:${moduleName}`),
];

export default defineConfig({
  build: {
    copyPublicDir: false,
    emptyOutDir: false,
    minify: true,
    outDir: ".vite/build",
    rollupOptions: {
      external: nodeBuiltins,
      input: "src/preload/index.ts",
      output: {
        entryFileNames: "preload.js",
        format: "cjs",
        inlineDynamicImports: true,
      },
    },
    sourcemap: true,
  },
});
