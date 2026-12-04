
// @lovable.dev/vite-tanstack-config already includes:
// TanStack devtools, tanstackStart, viteReact, tailwindcss,
// tsConfigPaths, nitro, environment injection, aliases,
// React/TanStack dedupe, error logger and sandbox detection.

import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Keep the existing SSR server entry.
    server: { entry: "server" },
  },

  vite: {
    build: {
      // Increase the chunk size warning threshold to 1 MB.
      chunkSizeWarningLimit: 1000,
    },
  },
});
