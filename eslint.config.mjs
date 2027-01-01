// ESLint for the whole repository: the recommended rules everywhere, and the
// way the packages may depend on each other - checked on every push (CI):
//
//   shared      <- imports from none of the others
//   world-sync  <- shared
//   engine      <- shared
//   terragen    <- shared
//   ground      <- terragen, shared
//   isometrica  <- ground, terragen, world-sync, shared
//   isometrica-view <- isometrica, engine, ground, terragen, world-sync, shared
//   city-sim-rules <- isometrica, shared
//   city-sim    <- every package
//   lab         <- every package; of city-sim-rules, its world
//   server      <- city-sim-rules, isometrica, world-sync, shared
//
// - no package imports an app, no app another; and inside isometrica-view, the view contract (packages/isometrica-view/docs/view.md):
// src/view imports no view (view3d, three) and nothing of the engine.
// The packages are imported by their names, never by a path (two copies of one
// would be two worlds); terragen and ground run where there is neither a
// browser nor node, city-sim-rules too; of terragen the ground's src takes the cliffs only.

import { readdirSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";

// What each package may not import, by name or by a relative path into it.
var ENGINE = "(^|/)engine(/|$)",
  ENGINE_BY_PATH = "^\\.\\.?/(.*/)?engine(/|$)",
  WORLD_SYNC = "(^|/)world-sync(/|$)",
  WORLD_SYNC_BY_PATH = "^\\.\\.?/(.*/)?world-sync(/|$)",
  // but isometrica's own folder of the name, src/shared/gen
  SHARED_BY_PATH = "^\\.\\.?/(.*/)?shared/(?!gen(/|$))",
  TERRAGEN = "(^|/)terragen(/|$)",
  TERRAGEN_BY_PATH = "^\\.\\.?/(.*/)?terragen(/|$)",
  // the package's insides, its folder from two folders down or more, and
  // through packages/: `./ground` and `../ground` may be a file beside
  GROUND_BY_PATH =
    "^\\.\\.?/(.*/)?ground/(src|fixtures)(/|$)|(^|/)packages/ground(/|$)|(^|/)\\.\\./(\\./)*\\.\\./(\\./)*ground(/|$)",
  // of a package's own files in its root, and wherever no file is so called
  GROUND_BESIDE = "(^|/)\\.\\./(\\./)*ground(/|$)",
  GROUND = "^ground(/|$)|" + GROUND_BESIDE,
  // the world, and what draws and plays it
  ISOMETRICA = "(^|/)isometrica(-view)?(/|$)",
  ISOMETRICA_VIEW = "(^|/)isometrica-view(/|$)",
  ISOMETRICA_BY_PATH = "^\\.\\.?/(.*/)?isometrica(-view)?(/|$)",
  RULES = "(^|/)city-sim-rules(/|$)",
  RULES_BY_PATH = "^\\.\\.?/(.*/)?city-sim-rules(/|$)",
  // its entries: what the economy is made of is its own, in the worlds of /world
  RULES_INSIDE =
    "^city-sim-rules/(?!(cityarea|prices|replacing|start|world|worth|tools/world)$)",
  // for tools and tests, in no page and no server
  RULES_TOOLS = "^city-sim-rules/tools(/|$)",
  // the lab's worlds are the game's, and nothing else of the game is the lab's
  RULES_BUT_WORLD = "^city-sim-rules(?!/world$)",
  // the economy's files, which were the world's: not its again, under any path
  // (src/core/rules.test.js holds that it has no number of it either)
  ECONOMY =
    "(^|/)(rules|worth|gatherreq|research(direction|state)|marketsrv|city(population|jobs|resources|stats)|laboratory)(\\.js)?$",
  // the city, which is the game's and on its way out (docs/restructure/CITY.md)
  CITY = "(^|/)city(srv|buildings|commands|roads|water|tilesparams)?(\\.js)?$",
  CITY_SIM = "(^|/)(apps|city-sim)(/|$)",
  LAB = "(^|/)(apps|lab)(/|$)",
  // its name, and its folder from another app's; a file of a package may be
  // called so too, so a package is refused it by the way through apps/
  SERVER = "^server(/|$)",
  SERVER_BESIDE = "(^|/)\\.\\./(\\./)*server(/|$)",
  APPS = [CITY_SIM, LAB, SERVER].join("|"),
  // the 3D view (packages/isometrica-view/src/view3d)
  VIEW3D = "(^|/)view3d(/|$)",
  THREE = "^three(/|$)",
  // names that are gone: events is shared's, and the bare name node's own,
  // which would be taken without a word; namespace is isometrica's own, two
  // the engine's, the last world-sync's
  GONE =
    "^(events|namespace|engine-three|engine-packages|reactive-property)(/|$)|^shared/(replica|shares|interest|schedule)(/|$)";

var ORDER =
  "Dependencies go shared <- world-sync, engine, terragen <- ground <- isometrica <- isometrica-view (from engine too) <- the apps; isometrica <- city-sim-rules <- city-sim, lab, server; each by its name (see CLAUDE.md, Packages).";

// no-restricted-imports for import and export ... from; no-restricted-syntax
// for require() - CommonJS tools - and import(), by a string or by a template
// literal with nothing put into it
function boundary(files, forbidden, who) {
  var regex = [
      ...forbidden,
      SHARED_BY_PATH,
      WORLD_SYNC_BY_PATH,
      ENGINE_BY_PATH,
      TERRAGEN_BY_PATH,
      GROUND_BY_PATH,
      ISOMETRICA_BY_PATH,
      RULES_BY_PATH,
      RULES_INSIDE,
      GONE,
    ].join("|"),
    message = who + " may not import this. " + ORDER,
    value = (at) => "[" + at + "=/" + regex.replace(/\//g, "\\u002F") + "/]";

  return {
    files: files,
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: regex, message: message }] },
      ],
      "no-restricted-syntax": [
        "error",
        ...[
          "CallExpression[callee.name='require'] > .arguments:first-child",
          "ImportExpression > .source",
        ].flatMap((named) => [
          { selector: named + value("value"), message: message },
          {
            selector:
              named +
              "[expressions.length=0] > TemplateElement" +
              value("value.cooked"),
            message: message,
          },
        ]),
      ],
    },
  };
}

// what a browser has and a server has not; node names some of it too, with no
// player's saves or browser behind them
var BROWSER_ONLY = Object.keys(globals.browser).filter(
  (name) =>
    !(name in globals.node) ||
    /^(localStorage|sessionStorage|Storage|navigator|Navigator)$/.test(name),
);

// a folder without a boundary below would be let import anything
var BOUND = [
    "apps/city-sim",
    "apps/lab",
    "apps/server",
    "packages/city-sim-rules",
    "packages/engine",
    "packages/ground",
    "packages/isometrica",
    "packages/isometrica-view",
    "packages/shared",
    "packages/terragen",
    "packages/world-sync",
  ],
  unbound = ["apps", "packages"]
    .flatMap((dir) =>
      readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => dir + "/" + entry.name),
    )
    .filter((dir) => !BOUND.includes(dir));

if (unbound.length)
  throw new Error("No boundary() in eslint.config.mjs for " + unbound);

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.wrangler/**",
      // other checkouts of this repo (git worktrees)
      "**/.claude/worktrees/**",
      "packages/isometrica/assets/**",
      // written by apps/city-sim/tools/genicons.js
      "apps/city-sim/src/ui/icons/**",
    ],
  },

  js.configs.recommended,

  // everything runs in the browser unless said otherwise below
  {
    files: ["**/*.{js,mjs,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
    },
  },

  // JSX: names used only in markup count as used
  {
    files: ["**/*.jsx"],
    plugins: { react: react },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: { "react/jsx-uses-vars": "error" },
  },

  // web workers, the Service Worker, the Cloudflare Workers
  {
    files: ["**/*.worker.js", "apps/lab/*/worker.js"],
    languageOptions: { globals: { ...globals.worker } },
  },
  {
    files: ["apps/city-sim/public/sw.js"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ["apps/city-sim/worker/**/*.js"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ["apps/server/src/**/*.js"],
    languageOptions: {
      globals: { ...globals.serviceworker, WebSocketPair: "readonly" },
    },
  },

  // node: tools, build configs, tests and benchmarks
  {
    files: [
      "**/tools/**/*.{js,mjs}",
      "**/vite.config.js",
      "eslint.config.mjs",
      "packages/shared/**/*.{test,bench}.js",
      "packages/world-sync/**/*.{test,bench}.js",
      "packages/engine/perf/**/*.mjs",
      "packages/isometrica-view/sound-design/rounds/**/*.mjs",
      "packages/engine/**/*.test.js",
      "packages/ground/fixtures/*",
      "packages/terragen/pins/*",
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  // a global the code really has: core/namespace.js makes window.Isometrica
  {
    files: [
      "packages/isometrica/src/**/*.js",
      "packages/isometrica-view/src/**/*.js",
    ],
    languageOptions: {
      globals: { Isometrica: "readonly" },
    },
  },
  {
    // put in by Vite's define (apps/city-sim/vite.config.js)
    files: ["apps/city-sim/src/**/*.{js,jsx}"],
    languageOptions: { globals: { __VERSION__: "readonly" } },
  },

  // of no platform: a global of a browser's or of node's is not there
  {
    files: [
      "packages/terragen/src/**",
      "packages/ground/src/**",
      "packages/city-sim-rules/src/**",
    ],
    languageOptions: {
      globals: Object.fromEntries(
        Object.keys({ ...globals.browser, ...globals.node })
          .filter((name) => !(name in globals.builtin))
          .map((name) => [name, "off"]),
      ),
    },
  },
  // the world runs on a server: what only a browser has is not there, nor
  // globalThis to ask it of
  {
    files: ["packages/isometrica/src/**"],
    rules: { "no-undef": ["error", { typeof: true }] },
    languageOptions: {
      globals: Object.fromEntries(
        BROWSER_ONLY.map((name) => [name, "off"]).concat([
          ["globalThis", "off"],
        ]),
      ),
    },
  },
  {
    files: ["packages/isometrica/src/core/namespace{,.test}.js"],
    languageOptions: { globals: { globalThis: "readonly" } },
  },
  // but its saves, the city's and the traffic's: they ask for these by typeof
  // and do without
  ...Object.entries({
    "core/persistence/citystore": ["localStorage"],
    "core/persistence/citysync": ["window", "document"],
    "core/persistence/citypersistence": ["window", "document"],
    "traffic/cars": ["window", "requestIdleCallback"],
  }).map(([file, names]) => ({
    files: ["packages/isometrica/src/" + file + ".js"],
    languageOptions: {
      globals: Object.fromEntries(names.map((name) => [name, "readonly"])),
    },
  })),
  // (terragen's lib asks globalThis for node's environment, if there is one)
  {
    files: ["packages/ground/src/**", "packages/city-sim-rules/src/**"],
    languageOptions: { globals: { globalThis: "off" } },
  },

  boundary(
    ["packages/shared/**"],
    [WORLD_SYNC, ENGINE, TERRAGEN, GROUND, ISOMETRICA, RULES, APPS],
    "shared",
  ),
  boundary(
    ["packages/world-sync/**"],
    [ENGINE, TERRAGEN, GROUND, ISOMETRICA, RULES, APPS, THREE],
    "world-sync",
  ),
  boundary(
    ["packages/engine/**"],
    [WORLD_SYNC, TERRAGEN, GROUND, ISOMETRICA, RULES, APPS],
    "engine",
  ),
  boundary(
    ["packages/terragen/**"],
    [WORLD_SYNC, ENGINE, GROUND, ISOMETRICA, RULES, APPS, THREE],
    "terragen",
  ),
  // (its tests take vitest and node's crypto too)
  {
    ...boundary(
      ["packages/terragen/src/**"],
      ["^(?!\\./|shared/)", "/\\.\\.(/|$)"],
      "terragen/src",
    ),
    ignores: ["packages/terragen/src/**/*.{test,bench}.js"],
  },
  boundary(
    ["packages/ground/**"],
    [WORLD_SYNC, ENGINE, ISOMETRICA, RULES, APPS, THREE],
    "ground",
  ),
  // (its tests stand on terragen's Earth, and take vitest and its fixtures)
  {
    ...boundary(
      ["packages/ground/src/**"],
      ["^(?!\\./|shared/|terragen/cliffs$)", "/\\.\\.(/|$)"],
      "ground/src",
    ),
    ignores: ["packages/ground/src/**/*.{test,bench}.js"],
  },
  boundary(
    ["packages/isometrica/**"],
    [ISOMETRICA_VIEW, ENGINE, THREE, RULES, ECONOMY, APPS],
    "isometrica",
  ),
  boundary(
    ["packages/isometrica/*.{js,mjs}"],
    [ISOMETRICA_VIEW, ENGINE, THREE, RULES, ECONOMY, APPS, GROUND_BESIDE],
    "isometrica",
  ),
  // the world is there without a city: its tests alone take it in, and the old
  // names (main)
  {
    ...boundary(
      ["packages/isometrica/src/**"],
      [ISOMETRICA_VIEW, ENGINE, THREE, RULES, ECONOMY, APPS, CITY],
      "the world (isometrica/src but its city)",
    ),
    ignores: [
      "packages/isometrica/src/core/city{,srv}.js",
      "packages/isometrica/src/core/city/**",
      "packages/isometrica/src/core/main.js",
      "packages/isometrica/src/**/*.test.js",
    ],
  },
  // and asks nobody: whose it is and what it costs is the game's, which adds
  // what it has to say (Logic). (The saves' list of them is of cities: citystore)
  {
    files: ["packages/isometrica/src/**"],
    ignores: [
      "packages/isometrica/src/core/city{,srv}.js",
      "packages/isometrica/src/core/city/**",
      "packages/isometrica/src/core/persistence/citystore.js",
      "packages/isometrica/src/**/*.test.js",
    ],
    rules: {
      "no-restricted-properties": [
        "error",
        ...["cities", "getCity", "rules"].map((property) => ({
          property: property,
          message:
            "The world asks no city and no rules (docs/restructure/CITY.md).",
        })),
      ],
    },
  },
  boundary(["packages/isometrica-view/**"], [RULES, APPS], "isometrica-view"),
  boundary(
    ["packages/isometrica-view/*.{js,mjs}"],
    [RULES, APPS, GROUND_BESIDE],
    "isometrica-view",
  ),
  boundary(
    ["packages/city-sim-rules/**"],
    [WORLD_SYNC, ENGINE, TERRAGEN, GROUND, ISOMETRICA_VIEW, THREE, APPS],
    "city-sim-rules",
  ),
  // (its tests take vitest and citygen)
  {
    ...boundary(
      ["packages/city-sim-rules/src/**"],
      ["^(?!\\./|shared/|isometrica/)", "/\\.\\.(/|$)"],
      "city-sim-rules/src",
    ),
    ignores: ["packages/city-sim-rules/src/**/*.{test,bench}.js"],
  },
  boundary(["apps/city-sim/**"], [LAB, SERVER, SERVER_BESIDE], "city-sim"),
  {
    ...boundary(
      ["apps/city-sim/{src,worker}/**"],
      [LAB, SERVER, SERVER_BESIDE, RULES_TOOLS],
      "city-sim/src",
    ),
    ignores: ["apps/city-sim/{src,worker}/**/*.{test,bench}.js"],
  },
  boundary(
    ["apps/lab/**"],
    [CITY_SIM, SERVER, SERVER_BESIDE, RULES_BUT_WORLD],
    "lab",
  ),
  boundary(
    ["apps/server/**"],
    [ISOMETRICA_VIEW, ENGINE, TERRAGEN, GROUND, THREE, CITY_SIM, LAB],
    "server",
  ),
  // (its tools take node, vite and Playwright)
  {
    ...boundary(
      ["apps/server/src/**"],
      [
        "^(?!\\./|(shared|world-sync|isometrica)/|city-sim-rules(/|$)|cloudflare:workers$)",
        "/\\.\\.(/|$)",
        RULES_TOOLS,
      ],
      "server/src",
    ),
    ignores: ["apps/server/src/**/*.{test,bench}.js"],
  },
  // the view contract and what is not the view's own: no view's code
  // (packages/isometrica-view/docs/view.md, Where things live)
  boundary(
    ["packages/isometrica-view/src/view/**"],
    [ENGINE, THREE, VIEW3D, RULES, APPS],
    "isometrica-view/src/view",
  ),
];
