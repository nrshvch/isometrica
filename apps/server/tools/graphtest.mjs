/**
 * npm test (-w server) - what the server is made of, its imports followed all
 * the way down: the world and the city's rules, and no view, no three, not
 * the ground's mesher. Exits 1 if anything else is among them.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loader } from "isometrica/tools/coreloader";
import { HEADLESS, graph, strangers } from "isometrica/tools/modulegraph";

var here = path.dirname(fileURLToPath(import.meta.url)),
  server = await loader(),
  modules = await graph(server, [path.join(here, "../src/index.js")]),
  strange = strangers(
    modules,
    HEADLESS.concat([
      /^apps\/server\/src\//,
      /^packages\/city-sim-rules\/src\//,
      /^cloudflare:workers$/,
    ]),
  ),
  // (a graph that stopped at the door would hold nothing strange either)
  whole = [
    "apps/server/src/shares.js",
    "packages/city-sim-rules/src/index.js",
    "packages/city-sim-rules/src/world.js",
    "packages/city-sim-rules/src/economy.js",
    "packages/isometrica/src/core/share.js",
    "packages/ground/src/store.js",
    "packages/world-sync/replica/index.js",
  ].every((file) => modules.has(file));

await server.close();
console.log(
  (strange.length || !whole ? "FAIL " : "ok   ") +
    "the server loads no view, no three and no mesher: " +
    modules.size +
    " modules" +
    (strange.length ? ", among them " + strange.join("; ") : "") +
    (whole ? "" : ", its world not among them"),
);
process.exit(strange.length || !whole ? 1 : 0);
