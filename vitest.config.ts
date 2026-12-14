import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // The data-integrity suite reads real dates (lastChecked not in the
    // future) — pin nothing, just keep output readable.
    reporters: ["default"],
  },
});
