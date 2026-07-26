import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = resolve(import.meta.dirname, "src");

export default defineConfig({
  root,
  publicDir: resolve(import.meta.dirname, "public"),
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    sourcemap: true,
    target: "chrome116",
    rollupOptions: {
      input: {
        serviceWorker: resolve(root, "background/service-worker.ts"),
        content: resolve(root, "content/content.ts"),
        visionWorker: resolve(root, "offscreen/vision-worker.ts"),
        offscreen: resolve(root, "offscreen/index.html"),
        onboarding: resolve(root, "onboarding/index.html"),
        options: resolve(root, "options/index.html"),
        sidepanel: resolve(root, "sidepanel/index.html")
      },
      output: {
        entryFileNames: (chunkInfo) => {
          const stableEntries: Record<string, string> = {
            serviceWorker: "service-worker.js",
            content: "content.js",
            visionWorker: "vision-worker.js"
          };

          return stableEntries[chunkInfo.name] ?? "assets/[name]-[hash].js";
        },
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    }
  }
});
