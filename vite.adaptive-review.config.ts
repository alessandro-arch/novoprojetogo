import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  publicDir: false,
  esbuild: { jsx: "automatic" },
  build: { outDir: "dist-adaptive-review", rollupOptions: { input: resolve(process.cwd(), "adaptive-review.html") } },
});
