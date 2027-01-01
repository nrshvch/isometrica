/**
 * The game's economy (src/economy.js) loaded beside the world: by the loader the
 * world is (isometrica tools/coreloader), or there would be two worlds of it.
 * For the tools that play the game's towns, apps/server's too.
 *
 * @param server {ViteDevServer} coreloader's
 * @returns {Promise<Object>} `Logic` options rules
 */
import { fileURLToPath } from "node:url";

export async function rulesIn(server) {
  var file = fileURLToPath(import.meta.resolve("city-sim-rules/economy"));

  return (await server.ssrLoadModule("/@fs" + file)).default;
}
