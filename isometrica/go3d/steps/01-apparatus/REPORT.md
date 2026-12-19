# 01-apparatus - report

Result: done - three.js 0.187.0 in, lab page, golden harness and L1 tests work;
CI gets the five test scripts. Nothing committed.

What changed:

- `engine/three/` (`engine-three`: package.json, main.js, stage.js) - Stage:
  WebGLRenderer + scene + perspective camera, render() on demand, info() counts.
  `isometrica/package.json` depends on it (file:), three pinned exact in engine/three.
- `isometrica/lab/3d.html`, `lab/3d/main.js`, `lab/3d/scenes.js` - lit box on a
  ground; `?scene=&still=1&t=`; added to `lab/vite.config.js` and `ui/pages.js`.
- `isometrica/tools/go3d/{run,compare,scenes}.mjs` - vite dev server on port 0,
  page.mjs launch (SwiftShader), 640x400 dpr 1, own PNG comparer (pngjs, channel
  tol 8, <0.05% pixels), diff to git-ignored `go3d/out/`, info + console-error
  asserts. `go3d/goldens/box.png`, `go3d/.gitignore`.
- Tests (Vitest, 28 + 1 expected fail): `engine/events/events.test.js`,
  `engine/namespace/namespace.test.js`, `engine/reactive-property/*.test.js`,
  `engine/engine/{time,coroutine}.test.js`. `engine/package.json` test script.
- `package.json` (`test:3d`, `test` = shared + engine), `eslint.config.mjs`
  (engine-three in the ENGINE boundary regex; engine tests get node globals),
  `.github/workflows/checks.yml`, root `CLAUDE.md`, lab skill.

Evidence:

- `npm run test:3d`: `ok   box calls=3 tris=26`, 1 s. Three runs plus three
  `--update` runs: golden md5 identical every time (12c8d9e7...) - byte-stable.
- Colour 0xc0502f -> 0x2f50c0: FAIL "picture differs: 7.076% of pixels", exit 1,
  actual/diff PNGs written; reverted, passes again.
- lint clean; format:check clean; `npm test` 28 passed | 1 expected fail;
  `npm run build:lab` ok (17 s), `lab/dist/assets/3d-*.js` 522 KB, 130 KB gzip
  (three + the engine's Game module graph). `npm run perf`: "counts and hashes
  equal" on every scene, 51 s.
- Non-still page on the engine loop: 73 frames in 2.5 s, no errors.
- CI times here: test:core 4 s, test:shares 2 s, test:traffic 2 s, test:cities
  6 s, test:3d 1 s (+ Playwright/Chromium install in CI) - all added.

Surprises:

- `Game` works without the 2D renderer being started, but its constructor still
  builds Graphics + canvas2drenderer, so the page bundles the 2D module graph;
  I replace `game.graphics.render` with the stage's. Default flags draw only
  frames asked for, so animated scenes call `game.requestFrames("3d", 30)`.
- Known existing bug, pinned as `it.fails` in events.test.js: the emitter
  facade's `EventEmmiter.prototype.once` passes a 5th arg `RawEvents.on` ignores,
  so it fires every time. Not fixed (kept code, not asked).
- engine/ is in .prettierignore, so engine tests are not format-checked.
- Root `test:3d` forwards args (`npm run test:3d -- --update`).

Not done / follow-ups:

- The CI 3D step (`npm install -g playwright`, `playwright install --with-deps
chromium`) was not run here; page.mjs falls back to the global install.
- Goldens come from this container's SwiftShader; a different Chromium build in
  CI may need a looser tolerance.
- Fix or delete the `once` bug in the facade (step owner's call).
- Stage has no resize/orbit/pool bookkeeping tests yet (no L1 for engine/three).
