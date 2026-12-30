import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// "events" is the engine's, not node's own of the same name
export default defineConfig({
  resolve: {
    alias: {
      events: fileURLToPath(
        new URL("../engine/events/main.js", import.meta.url),
      ),
    },
  },
});
