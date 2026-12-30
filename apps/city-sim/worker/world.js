/**
 * The city builder's Worker with the world on the server (the "shares"
 * environment of wrangler.jsonc, never deployed by the workflow): as
 * ./index.js - the build, the saves - and /api/worlds/*, the world a share
 * to a Durable Object (./shares). See apps/city-sim/.claude/skills/ui/server.md.
 */
import { CitySaves, handleSaves } from "./saves.js";
import { WorldShare, handleShares } from "./shares.js";

export { CitySaves, WorldShare };

export default {
  async fetch(request, env) {
    var url = new URL(request.url);

    if (url.pathname.startsWith("/api/worlds/"))
      return handleShares(request, env, url);
    if (url.pathname.startsWith("/api/")) return handleSaves(request, env, url);

    return env.ASSETS.fetch(request);
  },
};
