/**
 * The game's worlds and their cities (src/world.js), loaded beside the core:
 * by the loader the core is (isometrica tools/coreloader), or there would be two
 * of it. For the tools that play the game's towns, apps/server's too.
 *
 * @param server {ViteDevServer} coreloader's
 * @returns {Promise<{newWorld: function(Object): Logic, citiesOf:
 *          function(Logic): CityService}>}
 */
import { fileURLToPath } from "node:url";

export function gameIn(server) {
  var file = fileURLToPath(import.meta.resolve("city-sim-rules/world"));

  return server.ssrLoadModule("/@fs" + file);
}
