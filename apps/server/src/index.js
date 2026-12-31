/**
 * The world's server (never deployed yet): /api/worlds/*, the world a share to
 * a Durable Object (./shares), and anything else handed on to the game's own
 * Worker - its build, its saves - bound here as GAME (wrangler.jsonc). See
 * apps/server/.claude/skills/server.
 */
import { WorldShare, handleShares } from "./shares.js";

export { WorldShare };

export default {
  async fetch(request, env) {
    var url = new URL(request.url);

    if (url.pathname.startsWith("/api/worlds/"))
      return handleShares(request, env, url);

    return env.GAME.fetch(request);
  },
};
