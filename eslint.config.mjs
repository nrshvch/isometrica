// ESLint for the whole repository: the recommended rules everywhere, and the
// way the packages may depend on each other - checked on every push (CI):
//
//   shared      <- imports from none of the others
//   engine      <- shared
//   isometrica  <- engine, shared
//   city-sim    <- isometrica, engine, shared
//   lab         <- isometrica, engine, shared
//
// - no package imports an app, no app another; and inside isometrica, the view contract (packages/isometrica/docs/view.md):
// src/view imports no view (view3d, three) and of the engine only events; and
// src/ground (the ground in three axes) is a library: of isometrica's only
// terragen's cliffs and shape.

import { readdirSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";

// What each package may not import, by name or by a relative path into it.
// The engine's packages are imported by their own names as well.
var ENGINE =
    "^(engine|engine-three|events|namespace|reactive-property)(/|$)|(^|/)engine(/|$)",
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
  "Dependencies go shared <- engine <- isometrica <- the apps (see CLAUDE.md, Packages).";

// no-restricted-imports for import and export ... from; no-restricted-syntax
// for require() - CommonJS tools - and import()
function boundary(files, forbidden, who) {
  var regex = forbidden.join("|"),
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
    "packages/isometrica",
    "packages/shared",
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
      "packages/isometrica/src/ground/fixtures/*",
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

  boundary(["packages/shared/**"], [ENGINE, ISOMETRICA, APPS], "shared"),
  boundary(["packages/engine/**"], [ISOMETRICA, APPS], "engine"),
  boundary(["packages/isometrica/**"], [APPS], "isometrica"),
  boundary(["apps/city-sim/**"], [LAB], "city-sim"),
  boundary(["apps/lab/**"], [CITY_SIM], "lab"),
  // the view contract and what is not the view's own: no view's code
  // (packages/isometrica/docs/view.md, Where things live)
  boundary(
    ["packages/isometrica/src/view/**"],
    [ENGINE_NOT_EVENTS, THREE, VIEW3D, APPS],
    "isometrica/src/view",
  ),
  // the ground's store and mesh: a package to be - its tests look at what the
  // core and the view make of the same ground
  {
    ...boundary(
      ["packages/isometrica/src/ground/**"],
      [
        ENGINE,
        THREE,
        APPS,
        "^(?!\\.\\.?/|shared/)",
        "^\\.\\./(?!terragen/(cliffs|shape)\\.js$|\\.\\./)",
        "^\\.\\./\\.\\./",
      ],
      "isometrica/src/ground",
    ),
    ignores: [
      "packages/isometrica/src/ground/**/*.{test,bench}.js",
      "packages/isometrica/src/ground/fixtures/**",
    ],
  },
];
