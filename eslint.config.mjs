// ESLint for the whole repository: the recommended rules everywhere, and the
// way the packages may depend on each other - checked on every push (CI):
//
//   shared      <- imports from none of the others
//   engine      <- shared
//   isometrica  <- engine, shared
//   city-sim    <- isometrica, engine, shared
//
// and inside isometrica, the view contract (isometrica/docs/view.md):
// src/view imports no view (view3d, three) and of the engine only events; and
// src/ground (the ground in three axes) is a library: of isometrica's only
// terragen's cliffs and shape.

import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";

// What each package may not import, by name or by a relative path into it.
// The engine's packages are imported by their own names as well.
var ENGINE =
    "^(engine|engine-three|events|namespace|reactive-property)(/|$)|(^|/)engine(/|$)",
  ISOMETRICA = "(^|/)isometrica(/|$)",
  CITY_SIM = "(^|/)city-sim(/|$)",
  // the 3D view (isometrica/src/view3d)
  VIEW3D = "(^|/)view3d(/|$)",
  THREE = "^three(/|$)",
  // the engine but its events, which the world fires (src/view's feed)
  ENGINE_NOT_EVENTS =
    "^(engine|engine-three|namespace|reactive-property)(/|$)|(^|/)engine(/|$)";

var ORDER =
  "Dependencies go shared <- engine <- isometrica <- the game (see CLAUDE.md, Code).";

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

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.wrangler/**",
      // other checkouts of this repo (git worktrees)
      "**/.claude/worktrees/**",
      "isometrica/assets/**",
      // written by city-sim/tools/genicons.js
      "city-sim/src/ui/icons/**",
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
    files: ["**/*.worker.js", "isometrica/lab/*/worker.js"],
    languageOptions: { globals: { ...globals.worker } },
  },
  {
    files: ["city-sim/public/sw.js"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ["city-sim/worker/**/*.js"],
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
      "shared/**/*.{test,bench}.js",
      "engine/perf/**/*.mjs",
      "isometrica/sound-design/rounds/**/*.mjs",
      "engine/**/*.test.js",
      "isometrica/src/ground/fixtures/*",
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  // a global the code really has: the engine's namespace() makes
  // window.Isometrica
  {
    files: ["isometrica/src/**/*.js"],
    languageOptions: {
      globals: { Isometrica: "readonly" },
    },
  },
  {
    // put in by Vite's define (city-sim/vite.config.js)
    files: ["city-sim/src/**/*.{js,jsx}"],
    languageOptions: { globals: { __VERSION__: "readonly" } },
  },

  boundary(["shared/**"], [ENGINE, ISOMETRICA, CITY_SIM], "shared"),
  boundary(["engine/**"], [ISOMETRICA, CITY_SIM], "engine"),
  boundary(["isometrica/**"], [CITY_SIM], "isometrica"),
  // the view contract and what is not the view's own: no view's code
  // (isometrica/docs/view.md, Where things live)
  boundary(
    ["isometrica/src/view/**"],
    [ENGINE_NOT_EVENTS, THREE, VIEW3D, CITY_SIM],
    "isometrica/src/view",
  ),
  // the ground's store and mesh: a package to be - its tests look at what the
  // core and the view make of the same ground
  {
    ...boundary(
      ["isometrica/src/ground/**"],
      [
        ENGINE,
        THREE,
        CITY_SIM,
        "^(?!\\.\\.?/|shared/)",
        "^\\.\\./(?!terragen/(cliffs|shape)\\.js$|\\.\\./)",
        "^\\.\\./\\.\\./",
      ],
      "isometrica/src/ground",
    ),
    ignores: [
      "isometrica/src/ground/**/*.{test,bench}.js",
      "isometrica/src/ground/fixtures/**",
    ],
  },
];
