/**
 * The game's world as it is made (src/world.js newWorld), loaded beside the core:
 * by the loader the core is (isometrica tools/coreloader), or there would be two
 * of it. For the tools that play the game's towns, apps/server's too.
 *
 * @param server {ViteDevServer} coreloader's
 * @returns {Promise<function(Object): Logic>}
 */
import { fileURLToPath } from "node:url";

export async function makerIn(server) {
  var file = fileURLToPath(import.meta.resolve("city-sim-rules/world"));

  return (await server.ssrLoadModule("/@fs" + file)).newWorld;
}
