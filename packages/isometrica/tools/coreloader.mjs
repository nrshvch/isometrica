/**
 * The core loaded in node, through Vite's module loader, with nothing of a
 * browser: for the headless tools, here, in city-sim-rules (test:core) and in
 * apps/server.
 */
import { createServer } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

var here = path.dirname(fileURLToPath(import.meta.url));

export function loader() {
  return createServer({
    root: path.join(here, ".."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
}
