// ESLint for the whole repository: the recommended rules everywhere, and the
// way the packages may depend on each other - checked on every push (CI):
//
//   shared      <- imports from none of the others
//   engine      <- shared
//   terragen    <- shared
//   ground      <- terragen, shared
//   isometrica  <- ground, terragen, engine, shared
//   city-sim    <- isometrica, ground, terragen, engine, shared
//   lab         <- isometrica, ground, terragen, engine, shared
//
// - no package imports an app, no app another; and inside isometrica, the view contract (packages/isometrica/docs/view.md):
// src/view imports no view (view3d, three) and of the engine only events.
// terragen and ground are imported by their names, never by a path (two copies
// of one would be two worlds), and run where there is neither a browser nor
// node; of terragen the ground's src takes the cliffs only.

import { readdirSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";

// What each package may not import, by name or by a relative path into it.
// The engine's packages are imported by their own names as well.
var ENGINE =
    "^(engine|engine-three|events|namespace|reactive-property)(/|$)|(^|/)engine(/|$)",
  TERRAGEN = "(^|/)terragen(/|$)",
  TERRAGEN_BY_PATH = "^\\.\\.?/(.*/)?terragen(/|$)",
  // the package's insides, its folder from two folders down or more, and
  // through packages/: `./ground` and `../ground` may be a file beside
  GROUND_BY_PATH =
    "^\\.\\.?/(.*/)?ground/(src|fixtures)(/|$)|(^|/)packages/ground(/|$)|(^|/)\\.\\./(\\./)*\\.\\./(\\./)*ground(/|$)",
  // of a package's own files in its root, and wherever no file is so called
  GROUND_BESIDE = "(^|/)\\.\\./(\\./)*ground(/|$)",
  GROUND = "^ground(/|$)|" + GROUND_BESIDE,
  ISOMETRICA = "(^|/)isometrica(/|$)",
  CITY_SIM = "(^|/)(apps|city-sim)(/|$)",
  LAB = "(^|/)(apps|lab)(/|$)",
  APPS = CITY_SIM + "|" + LAB,
  // the 3D view (packages/isometrica/src/view3d)
  VIEW3D = "(^|/)view3d(/|$)",
  THREE = "^three(/|$)",
  // the engine but its events, which the world fires (src/view's feed)
  ENGINE_NOT_EVENTS =
    "^(engine|engine-three|namespace|reactive-property)(/|$)|(^|/)engine(/|$)";

var ORDER =
  "Dependencies go shared <- engine, terragen <- ground <- isometrica <- the apps, each by its name (see CLAUDE.md, Packages).";

// no-restricted-imports for import and export ... from; no-restricted-syntax
// for require() - CommonJS tools - and import()
function boundary(files, forbidden, who) {
  var regex = [...forbidden, TERRAGEN_BY_PATH, GROUND_BY_PATH].join("|"),
    message = who + " may not import this. " + ORDER;

  return {
    files: files,
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: regex, message: message }] },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='require'] > Literal.arguments:first-child[value=/" +
            regex.replace(/\//g, "\\u002F") +
            "/]",
          message: message,
        },
        {
          selector:
            "ImportExpression > Literal.source[value=/" +
            regex.replace(/\//g, "\\u002F") +
            "/]",
          message: message,
        },
      ],
    },
  };
}

// a folder without a boundary below would be let import anything
var BOUND = [
    "apps/city-sim",
    "apps/lab",
    "packages/engine",
    "packages/ground",
    "packages/isometrica",
    "packages/shared",
    "packages/terragen",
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

  // web workers, the Service Worker, the Cloudflare Worker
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
      "packages/engine/perf/**/*.mjs",
      "packages/isometrica/sound-design/rounds/**/*.mjs",
      "packages/engine/**/*.test.js",
      "packages/ground/fixtures/*",
      "packages/terragen/pins/*",
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  // a global the code really has: the engine's namespace() makes
  // window.Isometrica
  {
    files: ["packages/isometrica/src/**/*.js"],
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
    files: ["packages/terragen/src/**", "packages/ground/src/**"],
    languageOptions: {
      globals: Object.fromEntries(
        Object.keys({ ...globals.browser, ...globals.node })
          .filter((name) => !(name in globals.builtin))
          .map((name) => [name, "off"]),
      ),
    },
  },

  boundary(
    ["packages/shared/**"],
    [ENGINE, TERRAGEN, GROUND, ISOMETRICA, APPS],
    "shared",
  ),
  boundary(
    ["packages/engine/**"],
    [TERRAGEN, GROUND, ISOMETRICA, APPS],
    "engine",
  ),
  boundary(
    ["packages/terragen/**"],
    [ENGINE, GROUND, ISOMETRICA, APPS, THREE],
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
  boundary(["packages/ground/**"], [ENGINE, ISOMETRICA, APPS, THREE], "ground"),
  // (its tests stand on terragen's Earth, and take vitest and its fixtures)
  {
    ...boundary(
      ["packages/ground/src/**"],
      ["^(?!\\./|shared/|terragen/cliffs$)", "/\\.\\.(/|$)"],
      "ground/src",
    ),
    ignores: ["packages/ground/src/**/*.{test,bench}.js"],
  },
  boundary(["packages/isometrica/**"], [APPS], "isometrica"),
  boundary(
    ["packages/isometrica/*.{js,mjs}"],
    [APPS, GROUND_BESIDE],
    "isometrica",
  ),
  boundary(["apps/city-sim/**"], [LAB], "city-sim"),
  boundary(["apps/lab/**"], [CITY_SIM], "lab"),
  // the view contract and what is not the view's own: no view's code
  // (packages/isometrica/docs/view.md, Where things live)
  boundary(
    ["packages/isometrica/src/view/**"],
    [ENGINE_NOT_EVENTS, THREE, VIEW3D, APPS],
    "isometrica/src/view",
  ),
];
