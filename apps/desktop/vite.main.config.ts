import { builtinModules } from "node:module";
import { defineConfig } from "vite";

const nodeBuiltins = [
  "electron",
  ...builtinModules,
  ...builtinModules.map((moduleName) => `node:${moduleName}`),
];

export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: {
      entry: "src/main/index.ts",
      fileName: () => "main.js",
      formats: ["es"],
    },
    minify: true,
    outDir: ".vite/build",
    rollupOptions: {
      external: nodeBuiltins,
    },
    sourcemap: true,
  },
});
