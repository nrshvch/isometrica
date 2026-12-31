/**
 * What a module takes in, all the way down, without running any of it: every
 * file its imports come to - import() too, whether it is ever reached or not,
 * and what new Worker(new URL("./it.js", import.meta.url)) starts or any
 * other such URL names - and every package taken from node_modules, by the
 * name it is asked for by. An import() or a Worker of what is only worked out
 * as it runs cannot be followed: it is told of as one (UNKNOWN), and is a
 * stranger wherever it is not allowed by name.
 * For test:core and the server's tests (apps/server): what runs on a server
 * holds no view.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");

// a file's path from the repository's root, whatever machine it is on
function named(id) {
  return path
    .relative(ROOT, fs.realpathSync(id.split("?")[0]))
    .split(path.sep)
    .join("/");
}

// what Vite's transform makes of import(...) and import.meta.url: real ones,
// not those in a comment
var DYNAMIC = /__vite_ssr_dynamic_import__\(\s*(?!["'])/,
  BESIDE =
    /\bnew\s+URL\(\s*(["'`])([^"'`$]+)\1\s*,\s*__vite_ssr_import_meta__\.url/g,
  WORKER =
    /\bnew\s+(?:Shared)?Worker\(\s*(?!new\s+URL\(\s*(["'`])[^"'`$]+\1\s*,\s*__vite_ssr_import_meta__\.url)/;

/** Before a file's name in a graph: it takes in what cannot be followed. */
export var UNKNOWN = "an import() or a Worker of what is only worked out, in ";

/**
 * @param server {ViteDevServer} coreloader's
 * @param files {string[]} absolute paths, where to start
 * @returns {Promise<Map<string, string>>} each file ("packages/shared/lru/
 *          index.js") or package ("three") -> what imports it first ("" for
 *          those started from)
 */
export async function graph(server, files) {
  var out = new Map(),
    // (a file outside the server's root by its whole path)
    next = files.map((file) => ["/@fs" + file, ""]);

  while (next.length > 0) {
    var [url, by] = next.pop(),
      local = /^(\/|\.)/.test(url),
      node = local
        ? await server.environments.ssr.moduleGraph.ensureEntryFromUrl(url)
        : null,
      name = local ? named(node.file) : url;

    if (out.has(name)) continue;
    out.set(name, by);
    // (a picture or the like named by a URL takes in nothing)
    if (!local || !/\.(m?js|json)(\?|$)/.test(url)) continue;

    var made = await server.environments.ssr.transformRequest(url);

    made.deps.concat(made.dynamicDeps).forEach((dep) => next.push([dep, name]));
    if (DYNAMIC.test(made.code) || WORKER.test(made.code))
      out.set(UNKNOWN + name, by);
    for (var [, , beside] of made.code.matchAll(BESIDE))
      next.push(["/@fs" + path.resolve(path.dirname(node.file), beside), name]);
  }

  return out;
}

/** What of a graph none of allowed matches: "three, by packages/...". */
export function strangers(graph, allowed) {
  return Array.from(graph)
    .filter((e) => !allowed.some((a) => a.test(e[0])))
    .map((e) => e[0] + (e[1] ? ", by " + e[1] : ""));
}

/**
 * What the world on a server may be made of (docs/restructure/PLAN.md): of
 * the ground its store alone, not the mesher, which is ground/mesh's.
 */
export var HEADLESS = [
  /^packages\/isometrica\/(src|package\.json)/,
  /^packages\/(shared|world-sync)\//,
  /^packages\/terragen\/src\//,
  /^packages\/ground\/src\/(?!drawn\.js|mesh\.js)/,
  /^simplex-noise$/,
];
