import { defineConfig } from "vitest/config";

// a busy machine takes its time: the tests are of what comes out, not of how fast
export default defineConfig({ test: { testTimeout: 60000 } });
