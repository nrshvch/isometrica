import { defineConfig } from "vitest/config";

// an Earth takes seconds to make, longer where all the cores are busy
export default defineConfig({ test: { testTimeout: 60000 } });
