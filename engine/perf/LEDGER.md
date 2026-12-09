# Ledger

Every change the program adopts or rejects, with its numbers and its
drawbacks justified. Entries are `R<n>`, never renumbered; a later
measurement that corrects an entry is written into it ("Superseded: ...")
rather than in a new one. The format is `.claude/skills/engine-perf/brief.md`,
LEDGER entry.

### R1 - Engine packages as plain ES modules - adopted - 2026-12-01

- Priority / backlog: apparatus; step 01 (`95a1b7e`)
- Gain: C bytes shipped, build: city-sim JS 1 766 410 → 1 749 161 (gzip -9
  580 859 → 578 253); food-rider 1 562 437 → 1 544 830 (521 572 → 514 752).
  No frame change expected or measured (module form only).
- Drawbacks: the engine imports `events` by path (Node's own `events` takes
  the bare name); `Isometrica` hangs on `globalThis`; the rAF shim goes on at
  the first `new Game()`. V half-closed: test:traffic and test:cities output
  identical, the 16 namespace keys the same, both games run with no console
  errors. V closed 2026-12-02: `world:compare` 29e508b..95a1b7e IDENTICAL
  (every ground quad, 16 000 picks, the grid, three sides and above).
- Why justified: owner's decision; Node can now drive the engine (step 02).
- Forecloses / enables: enables Node benches and per-module flags; the world
  branch's `pretest:*` engine builds must go when it merges.
- Off switch: revert `95a1b7e`.

### R2 - The bench: counting context, scenes, `npm run perf`, baseline - adopted - 2026-12-02

- Priority / backlog: apparatus; step 02 (`9b87a55`)
- Gain: none on the frame - the ruler. Baseline C per drawn frame
  (`engine/perf/baseline.json`): still-10k wakeups 60/s, frames 30/s, cull
  10 001, collects 3 520, 330 KB up, 7.6 Mpx shaded, cover 2.87 / 65%
  z-rejectable; zoom z05 / z025 29.0 / 42.1 Mpx; big-100k cull 100 001, cover
  9.72 / 90%. Deterministic: counts and hashes equal over three runs.
- Drawbacks: the bench sink draws 6 calls, not isometrica's 8-16 (no ground
  map, stamp, shine, lamps, overlay); overdraw is rect coverage (an upper
  bound); some counters add once a call. U across processes varies 1.5-1.85×
  here: only A/B inside one run counts (measuring.md).
  V: `perf:check` with `world:compare` against main (`75b6b94`) IDENTICAL.
- Why justified: every later gain is a diff against it.
- Forecloses / enables: enables flags A/B, step 03's browser runs on the same
  scenes; adds `shared/hash`, `engine/engine/counters.js` and `flags.js`.
- Off switch: revert `9b87a55` (the counters are increments only).

### R3 - `npm run perf:gpu`: the bench on a real GPU - adopted - 2026-12-02

- Priority / backlog: apparatus; step 03 (`a501fea`)
- Gain: none on the frame - the G ruler. Proven in dev runs to the temp dir
  (disturbed, timings unused): Edge 158 (ANGLE, Iris Xe, D3D11) all ten
  scenes `--quick`; Firefox 161 two scenes (no timer query); a forced
  SwiftShader run failed as it must. Node counts and hashes unchanged.
- Drawbacks: Chrome was not installed - installed 2026-12-02 (owner's yes),
  its path then proven with `--quick` (Chrome 158, ANGLE Iris Xe D3D11); no full-length run yet (the owner's is the first); no power
  sampling; Windows thermal needs admin (recorded unavailable); macOS, Linux
  and Safari paths untested. The push went to the first remote; fixed to the
  GitHub one.
- Why justified: every G gate (P1 idle CPU, P2 G-buffer ms, P3 zoom) needs it.
- Forecloses / enables: enables G answers; opt-in timer queries in `glsink`.
- Superseded in part: Edge 158's launcher began handing off to a new
  process and exiting at once (2026-12-02); the run now follows the profile
  (`52df710`).
- Off switch: revert `a501fea`.


### R4 - Frames only when something changes (animFrames, wakeDue, idleSkip) - adopted behind flags, off until G - 2026-12-02

- Priority / backlog: P1; B8, B2, B1; step 04 (`524099b`)
- Gain: C (`npm run perf`, one process): still-10k all three flags 60 rAF +
  30 frames/s → 0 + 0 after settling (90/90 frames skipped); movers and anim
  wakeups 60 → 30 rAF/s (+30 timers); blink-10k 4 frames/s. animFrames alone:
  anim-10k-1k hashes equal to base. Real Chrome (`--quick`, temp, disturbed):
  still-10k 0 rAF, 0.007 CPU s/s vs 0.65 base; movers 29.9 rAF/s, even 33 ms.
- Drawbacks: a source that forgets to ask freezes under idleSkip - plain
  writes (text, opacity, layer, enabled) aren't changes; justified by the
  always-draw vs idleSkip differential in `npm run perf` (ok, 11 scenes).
  wakeDue's dt from rAF stamps moves movers' hashes (fractional dt) - time
  only, not a look change. Timer hops (≤30 ms, Windows runs long timers
  7-9 ms late) add wakeups. In isometrica something always asks (traffic,
  clouds, smoke, blinkers every frame - `world:frames`): idleSkip gains
  nothing in the game yet; wakeDue halves its rAFs. The brief's kill
  criterion half met: kept (cheap), reported plainly.
  V: `perf:check` clean, `world:compare` IDENTICAL with the flags off (as the
  games run); base counts and hashes equal to the baseline.
- Why justified: the still floor reached on the bench; a request-a-frame API
  (`Game#requestFrame/At/requestFrames`, isometrica's `client/frames.js`)
  every later rate limit (B10, B13) builds on.
- Forecloses / enables: enables rate-limiting isometrica's sources (B13) and
  the lit pass (B10). Default-on waits for the owner's G run (STATE).
- G (runs `2026-12-02-desktop-118bkp9` and `-2` for Edge, Iris Xe, the
  engine's own loop, 20 s, process CPU s/s, base → all three): still-10k
  Chrome 0.285 → 0.006, Edge 0.239 → 0.002, Firefox 0.278 → 0.007 (rAF 60 →
  0, frames 30 → 0); movers Chrome 0.248 → 0.205, Edge 0.257 → 0.234,
  Firefox 0.259 → 0.274 (rAF 60 → 30; timers 34, 32, 47/s - Firefox's timers
  wake more). Frame cost unchanged. Default-on goes with B13: in the game,
  play-tested, Firefox's timers looked at.
- Off switch: the flags (on by default since step 06, R11); revert `524099b`.

### R5 - Zoomed out, the screen's pixels (`screenPixels`) - adopted behind a flag, look accepted, off until G - 2026-12-07

- Priority / backlog: P2; B3; step 05 (`d62c9f5`)
- Gain: C (`npm run perf`, one process), Mpx shaded per drawn frame (clear /
  quads / lit), base → flag: z0667 4.60 / 14.60 / 2.30 → 2.05 / 6.50 / 1.02;
  z05 8.19 / 24.86 / 4.10 → 2.05 / 6.21 / 1.02; z0333 18.47 / 25.70 / 9.23 →
  2.05 / 2.86 / 1.02; z025 32.77 / 25.70 / 16.38 → 2.05 / 1.61 / 1.02 - every
  pass ∝ the screen. z1 and above: counts and hashes equal to base.
  G-preview (`perf:gpu --quick`, Chrome, disturbed, not a claim): z05 GPU
  10.5 → 3.2 ms, z0667 5.75 → 3.1 ms.
- Drawbacks: zoomed out the picture is crisp pixel art, not the browser's
  blur; the dither (lamp pools, shadows' edges, cloud edges, the sea) shows
  as a coarser screen-pixel pattern, strongest at night; the grid's lines a
  full screen pixel; the camera lands up to half a snap step (≤1 screen
  pixel) from where asked. Justified only if the owner says it looks as good
  (the side-by-side pictures, SwiftShader, `isometrica-step05` in the temp
  dir - their pairs at different game times, so light differs a little).
  The owner, 2026-12-07: "smoothing is gone, but its not necessarily bad.
  the cloud dithering is still crisp. its ok." - the look passes; G next.
  V: `perf:check` clean; `world:compare` IDENTICAL, and with the flag on
  (`fingerprint.mjs --engine=screenPixels`) IDENTICAL.
- Why justified: P0's 1/z² gone for every pass; the game's 0.5 and 0.667
  shade 4× and 2.25× fewer pixels, the turn's ~0.33 9×.
- Forecloses / enables: enables impostors far out and B10 at screen cost.
  Minified pictures: colour the mean of the covered opaque texels; edge,
  normal and height a pick (rendering skill, camera.md "Zoomed out").
- Off switch: the flag (default off); revert `d62c9f5`.

### R6 - Zoomed out, a pixel its texels' average (`mipSprites`, `texelLight`) - in behind flags, off until the owner's preview and G - 2026-12-07

- Priority / backlog: P2; B14; step 05b (`158ab46`)
- Gain: none on the frame by design - the look before step 05 at
  `screenPixels`' pixel cost. C (`npm run perf`, one process), zoom 0.5, Mpx
  clear / quads / lit: sP 2.05 / 6.21 / 1.02 → +mip 2.05 / 6.69 / 1.02 (quads
  padded half a pixel); texture fetches 34.1 → 16.4 Mtex (+texelLight 49.2,
  an upper bound). Zoom ≥ 1: counts and hashes equal base. G-preview (quick,
  Chrome, Iris Xe, disturbed, not a claim): z05 GPU 10.4 base, 3.1 sP, 4.6
  +mip, 5.2 +texel - mip costs ~1.5 ms more than predicted.
- Drawbacks: two levels per slot, +5/16 page memory, 0.16-0.43 ms CPU a slot
  at upload; pages pack looser (gap 4) with the flag; quads +6-12 % pixels;
  `mipSprites` must be on at load (levels made as pages are). No MSAA (the
  owner, until B11): thin details may still shimmer in a pan - the owner
  judges on the preview (`?engine=screenPixels,mipSprites,texelLight`).
  V: `perf:check` clean; `world:compare` IDENTICAL with the flags off and on.
- Why justified: the owner's per-texel rule at screen cost; levels the
  deferred core reuses as they are. `shared/pixels` gains `halve` (tests,
  bench).
- Forecloses / enables: B11's zoomed-out edges (MSAA or a sorted edge pass)
  start from these levels.
- Off switch: the flags (default off); revert `158ab46`.
- Superseded 2026-12-08: the owner's preview (no better than squashing,
  pages 1.5× fuller, `texelLight` costly by day) - both removed in step 05e
  (R9).

### R7 - A pinch zooms the camera, on fixed-size targets (`pinchZoom`) - in behind a flag, off until the owner's phone and G - 2026-12-07

- Priority / backlog: P2; B16; step 05c (`3559bb3`)
- Gain: C (`npm run perf`, scene `pinch-10k`: a sweep 0.4-2.4 and the
  settle, 60 frames) - target reallocations 416 base, 236 sP → 0 with
  `pinchZoom`; the canvas and every target the page's size, made on a resize
  only. G-preview (quick, Chrome, Iris Xe, not a claim): the sweep 26.3 base,
  6.4 sP+mip+texel, 4.2 ms a frame with `pinchZoom`.
- Drawbacks: zoomed in, one NEAREST copy of the page's pixels a frame (1.02
  Mpx) and one more page-sized target; mid-pinch below 1 uneven pixels, a
  slight shimmer, the dither may slip a pixel (owner: accepted mid-gesture).
  At 1.5 and 2 the night lamps' widest glow is blurred from a page-sized
  light map, so it may differ a little near the top and right edges - a
  known break of "zoom ≥ 1 pixel-exact" with the flag on, not yet fixed (the
  owner's call). The ≥ 1 proof is counted (countinggl's picture hash, the
  final copy left out), not rendered.
  V: `perf:check` clean; `world:compare` IDENTICAL with
  `screenPixels,mipSprites,texelLight,pinchZoom` on.
- Why justified: the owner's pinch; fixed targets and a final enlargement
  are what the deferred core keeps.
- Forecloses / enables: a free zoom later; P3's fixed targets.
- Off switch: the flag (default off); revert `3559bb3`.

### R8 - The device's pixels, never finer than a texel (`devicePixels`) - in behind a flag, off until the owner's preview and G - 2026-12-08

- Priority / backlog: P2; B17; step 05d (`9fd0bce`, rebased on main)
- Gain: the browser never resamples the frame. The canvas at device pixels
  (ResizeObserver's device size, else `devicePixelRatio`), re-read on a
  change; zoom × dpr < 1 drawn at device pixels (mip, texelLight there),
  ≥ 1 drawn per texel and enlarged by `present` - NEAREST by a whole
  number, sharp bilinear for a fraction. C (`npm run perf`, scenes
  `zoom-10k-z*-dpr*`, `pinch-10k-dpr2`): at dpr 1 the same pictures and
  counts; at dpr > 1 and zoom ≥ 1 the texel frame equal; pinch
  reallocations 0. G-preview (quick, Chrome, Iris Xe, not a claim): dpr 2
  zoom 0.667 GPU 8.3 → 6.4 ms, zoom 0.5 5.2 → 11.2 (4× the pixels).
- Fixed with it: at 0.667 with `mipSprites` the lit pass mixed level 0's
  "black is up" with level 1's stored normals - flat ground ~70° off, lamp
  pools cut and roads oddly lit (the owner's report); the normal is never
  sampled below level 1 (glview `meanWay`).
- Drawbacks: pixels shaded ∝ device pixels (dpr 3 zoom 0.5: 4× step 05's);
  one present pass where enlarged; hair lines a device pixel wide zoomed
  out; the smooth turn's overlay canvas still CSS-sized. The 1.5/2 lamp
  glow near the frame's edges with `pinchZoom` (R7) stands, now also at
  zoom 1 on dpr > 1. Pointer checked numerically, not by hand.
  V: `perf:check` clean after the rebase; `world:compare` IDENTICAL with
  all five flags on.
- Why justified: the owner's decision (2026-12-07); a 2x screen's cost was
  "accounted for".
- Forecloses / enables: P3's targets at device size.
- Off switch: the flag (default off); revert `9fd0bce`.

### R9 - Per-pixel shading at page pixels; half sprites zoomed out (`pixelLight`, `halfSprites`) - in behind flags, off until the owner's preview and G - 2026-12-08

- Priority / backlog: P2; B18; step 05e (`75905f1`)
- Gain: C (`npm run perf`, one process): zoom 0.5 Mpx shaded 28.96 →
  7.24 (sP+pL+hS); one shadow march a pixel (texelLight's four gone). Pages
  (`pages-10k-*`, a page model in the bench, not glview's allocator): zoom
  0.5 area 4153 → 1158 Kpx, upload 14 413 → 3 603 KB with `halfSprites`;
  zoom 1 equal (853 slots, 3640 Kpx). G-preview (quick, Chrome, Iris Xe, not
  a claim): z05 GPU 12.4 base, 3.4 sP, 2.7 pL, 3.1 hS - no GPU gain from hS.
- Drawbacks: zoomed in lit pixels ∝ the page (z2: 1.89 → 7.55 Mpx, 4×) -
  the owner's look; 1.5 sprites uneven (NEAREST); after a 1 → 0.5 → 1 sweep
  the variants stay until LRU evicts them (model: 4797 Kpx vs 4153); the
  shadows' off-screen margin capped at 2.5 frame pixels a city pixel (dP,
  high dpr, zoomed in); picks 98.5 % of full at ≤ 0.5 (coarser mask). Half
  at 0.667: 28 % of the area, same cost - full by default (`halfFrom` 2),
  the owner decides. The game checked headless (SwiftShader), not by hand.
  V: zoom 1 dpr 1 counts and hashes equal base; `perf:check` clean;
  `world:compare` IDENTICAL with sP+pL+hS+pZ and with + dP.
- Why justified: the owner's decision (2026-12-08) - the standard 3D-engine
  set; R6's mips and texel light removed, no dead flags (`?engine=` warns).
- Forecloses / enables: B11's AA on a crisp frame; P3's G-buffer at the
  frame's pixels; streaming a variant per level of detail.
- Off switch: the flags (default off); revert `75905f1`.
- Superseded 2026-12-08 by R10: the owner played it - per sprite pixel
  zoomed in, halves painted from the model; `pixelLight` and 05e's
  box-averaged halves removed in step 05f.

### R10 - Per texel in, crisp out; half sprites painted at 0.5 (`screenPixels`, `pinchZoom`, `halfSprites`) - in behind flags, off until the owner's preview and G - 2026-12-08

- Priority / backlog: P2; B18; step 05f (`7bd8a83`)
- Gain: C (`npm run perf`, one process, sP+pZ+hS): zoom 0.5 backing 4.10 →
  1.02 Mpx, shaded 1738 → 434 M a run; pages (`pages-10k-z05`, the bench's
  page model) area 4153 → 1158 Kpx, bytes 14.8 → 3.7 MB, 1002 half paints.
  Worker ms a picture, full / half (Node): stones 190 / 50, trees 32 / 8.2,
  buildings and terrain 0.6-4.5 / 0.2-1.5 - 0.22-0.48× for 0.25× the pixels.
- Drawbacks: the canvas at device pixels at every zoom, one present pass
  (z2 dpr 1: 113 → 175 M shaded a run; dpr 2-3 more); 1.5 and dpr 1.25
  enlarged sharp-bilinear; burnt composites and sub-pixel composites get no
  half; a stretched half for a moment on zoom-in; picks 98-98.6 % of full at
  ≤ 0.5 (edges). No G run; the game checked headless (SwiftShader).
  V: base equals `baseline.json`; zoom ≥ 1 (dpr 1-3) the texel pictures
  equal base, only the enlargement differs; `perf:check` clean;
  `world:compare` IDENTICAL with sP+pZ+hS and with sP+hS.
- Why justified: the owner's decisions (2026-12-08, the second and third);
  one granularity zoomed in, crisp zoomed out, pages a quarter at ≤ 0.5;
  `pixelLight`, `devicePixels`, COVERED, `shared/pixels` halve removed.
- Forecloses / enables: LOD paintings (0.25) by the same scale; P3's
  impostor LODs; B11's AA on a crisp frame.
- Off switch: the flags (default off); revert `7bd8a83`.
- Default on 2026-12-08 (P2 closed): the owner played it - "its ok", pinch
  and zoom work, dpr 1 only. No G run first: G at P3's start, base vs on.
  `Flags.defaults` (engine `flags.js`); a game starts from them, `?engine=a,b`
  exactly those, `?engine=` none, the debug panel keeps what it flipped.
  Off switch now: `?engine=` or the panel; the bench still starts all off.

### R11 - isometrica's sources ask the frames their change needs; animFrames, wakeDue, idleSkip on by default - adopted, the owner's play-test pending - 2026-12-08

- Priority / backlog: P1; B13; step 06 (`808a3cd`)
- Gain: C (`world:frames --gpu`, headless on the real GPU, frame counts,
  cap 20): town night 18.5 → 15 frames/s (daylight 18.5 → 1); carless view
  town 20 → 15.7, city 20 → 8.0; by source clouds 20 → 2.9, smoke 20 → 7,
  fog 20 → 5.6. Town and city by day, rain: at the cap - cars on screen
  move ~70 px/s. With idleSkip on, the game draws only what is asked (R4).
- Drawbacks: traffic needs the cap down to zoom ~0.4; a lightbar's sweep
  and many blinkers ask near every frame; clouds 3-20/s by the wind; a car
  seen standing is looked at every 250 ms (moves off up to 250 ms late), one
  off screen wakes the traffic when it could reach the screen (≤1 s); a
  source that forgets to ask freezes (R4). Engine: `Game#pace`; `dt` from
  the last frame while a rate stands. Lab benches keep every frame.
- Why justified: R4's G (still 0.24-0.29 → ≤0.007 CPU s/s) reaches the game
  only with its sources quiet; the rate rule (a pixel a frame, fps / k) is
  one place (`Frames.moves`) every later source uses.
- Forecloses / enables: the lit pass at a lower rate (B10); P3 on a loop
  that draws on change. Fires, roadworks, clearworks, the lightbar still
  every frame (next).
- Off switch: `?engine=screenPixels,pinchZoom,halfSprites` (the frame flags
  off) or the debug panel; revert `808a3cd`.


### R12 - Zoomed out by octaves: frames at a power of two, resampled (`octaveFrames`) - adopted, the owner's look pending - 2026-12-08

- Priority / backlog: P2 (the owner's look); B19; step 07 (`7a6018b`)
- Gain: V, the owner's ask - no shimmer mid-pinch (within an octave only the
  resample moves), antialiased zoomed out. Pictures at zoom ≥ 1, 0.5, 0.25
  equal at every dpr. No time gained by intent.
- Drawbacks: C, `npm run perf`, dpr 1: z0667 7.52 → 17.94 Mpx shaded
  (frame 2.25×, full sprites), z0333 3.88 → 9.75, pinch-10k 5.50 → 9.66;
  dpr 2 z0667 11.62 → 21.02; + a 3×3 full-canvas shrink pass. At dpr < 2
  targets 4× the area at every zoom, zoom 1 too (the light map's and
  stencil's clears cover all of it - unscissored). Dither smoothed (agreed).
  At ≤0.25 halves squashed 2:1 (bench only: the game stops at 0.4, the
  turn at 0.333) - kept by the owner ("Keep as built").
- Why justified: the owner's decision (STATE, 2026-12-08); P2 is closed and
  zoomed out was GPU-light (R5, R10), so the look is bought with headroom.
- Forecloses / enables: B11's post AA moot zoomed out; LOD paintings at
  0.25 slot in as an octave. Scissored clears and mips of the frame's share
  only (next, cheap).
- Off switch: `octaveFrames` off (`?engine=` without it, or the debug
  panel); revert `7a6018b`.

### R13 - Half sprites gone; zoomed out, the original supersampled (`halfSprites` removed, MEAN in `octaveFrames`) - adopted, the owner's phone test pending - 2026-12-08

- Priority / backlog: P2 (the owner's look); B18 superseded, B19; step 08 (`fff278d`)
- Gain: the owner's ask after a phone test - one full slot a sprite at every
  zoom: no worker repaint and no let-go/re-acquire on crossing 0.5 (the
  game 2 → 0.25 → 2: evictions 1048 → 0). V: z0.5 as 05f's halves, colours
  a touch softer; zoom > 0.5 and base IDENTICAL (world:compare).
- Drawbacks: page memory at ≤0.5 back to full slots (pages-10k-z05 ~3.6 →
  ~14.4 MB, R10's modelled); the sprite pass at u ≥ 2 up to 16 fetches a
  pixel (u 8+: 4×4 spread over the block). C/U not run - the owner tests on
  the device ("obviously perf will be down").
- Why justified: the owner's decision (STATE, 2026-12-08): halves "mess with
  cache, dont help much"; the network is costly, memory is not.
- Forecloses / enables: one sprite path at every zoom; LOD paintings only if
  G asks for them. `baseline.json` stale until `npm run perf -- --update`.
- Off switch: revert `fff278d` (halves back); `octaveFrames` off drops MEAN.
- 2026-12-08, the owner: "i played, all looks good. proceed"; baseline
  updated (`adea5d2`).

### R14 - Zoom 1 and out enlarged plain bilinear (`Viewport#smooth`) - adopted, then reverted (R15) - 2026-12-08

- Priority / backlog: P2 (the owner's look); after step 08, no step folder (`678fb6c`)
- Gain: V, the owner's ask - at zoom ≤1 on dpr > 1 the frame is stretched
  onto the device smooth, as the browser did before step 05, instead of
  NEAREST blocks / sharp bilinear. Zoom > 1 unchanged (crisp, as pre-05's
  `pixelated`). Checked in the game (dpr 1.25): z1, z0.5 bilinear, z0.667
  shrink, z1.5 sharp; no GL errors.
- Drawbacks: softer texels at 1× on phones (the point); a full-canvas
  bilinear pass where a NEAREST blit was (z1 at a whole dpr). Not measured.
- Why justified: the owner's decision (STATE, 2026-12-08).
- Off switch: revert `678fb6c`.

### R15 - Zoomed out drawn bigger and squashed: every texel down to minZoom, no halving - adopted - 2026-12-08

- Priority / backlog: P2 (the owner's look); B19 changed; R14 reverted
- Gain: V, the owner's - zoomed out the frame is u 1 (every texel, the
  camera's own pixels) down to `Viewport#minZoom` (1/3, the turn's lowest),
  squashed by SHRINK_FS (now ⌈1/k⌉+1 taps a side, 9 at most) or, on a phone
  at 0.5, enlarged ×1.5 - the detail before step 05 had. u 2+ (MEAN) only
  where the room can't take it. Checked in the game (dpr 1.25): z0.667,
  z0.5 u 1, frame 2× the page's at 0.5; no GL errors.
- Drawbacks: C/U not run (the owner tests). Targets made for 1/3 at every
  zoom - 9× the page's pixels at dpr 1 (1080p: 5760×3240), the light map's
  clear and mips over all of it, zoom 1 too; at 1/3 9× the pixels shaded
  and 16 fetches a device pixel in the shrink. `baseline.json` stale.
- Why justified: the owner's decision (STATE, 2026-12-08), "its worth it".
- Forecloses / enables: next cheap - scissor the light map's clear and
  mip only the frame's share (07's next), so zoom 1 stops paying for 1/3.
- Off switch: revert the commit; `minZoom` 0.5 gives 07's octaves back.
- 2026-12-08, the owner: `minZoom` 0.5 ("maybe we shouldnt need to
  supersample below 0.5x zoom - its an edge case anyways"): targets 4× the
  page's pixels at dpr 1 (1080p: 3840×2160), not 9×; under 0.5 (a pinch,
  the turn at dpr 1) u 2 with MEAN. A phone at dpr 3 stays u 1 at 1/3.
- 2026-12-08: the policy out of the Viewport (the owner's "keep it clean"):
  `engine/resolution.js` - `Resolution.texelDensity(minZoom)`, `.screen`
  (the engine's own, never more than the screen); a game hands one in as
  `Config.resolution` (isometrica's vkaria and the bench: 0.5). The engine
  keeps the mechanism (frame, targets, resample), the game the policy. C:
  zoom-10k-z05 base equals the baseline; octaves on, z05 u 1, z0333 u 2.

### R16 - The engine's WebGL2 core (`engine/gl/`), isometrica's passes as tables on it - adopted - 2026-12-08

- Priority / backlog: P3 / B12; step 09 (`3fa90fd`, `e965670`)
- Gain: none by design - C: every count and hash of all 33 scenes × base,
  flags, all equal to `baseline.json`; B/frame same (±7 B); glview's 5857
  scripted GL calls the same multiset; V: `world:compare` IDENTICAL, defaults
  and all off. U 0.58-0.91× with equal calls: the machine, not claimed.
- Drawbacks: `GLCore.draw` caches no state (a cache would change `switch`);
  xray binds its VAO before its depth state (same calls); glsink keeps its
  own present and lit pass; `trusting-sagan`'s `add()` hunk needs a hand
  rebase onto `InstanceStream.next`.
- Why justified: the owner's decision (2026-11-30, 2026-12-07); B5, B11, B15
  become engine work measured on engine benches.
- Forecloses / enables: locks in the pass API (a record, run as exactly its
  calls); enables B5 (the stream the core owns), B11 (the pass's depth
  state), B15 (a proxy or mesh pass into the same G-buffer).
- Off switch: revert `e965670` and `3fa90fd`.

### R17 - The whole renderer the engine's (`engine/render/`), isometrica hands in data - adopted - 2026-12-09

- Priority / backlog: P3 / B20; step 10 (`34587f6`, `1d2b092`, `a1d6660`,
  `4052920`); the owner's call (STATE, 2026-12-08)
- Gain: none by design - C: every count and hash of all 33 scenes × base,
  flags, all equal; six scripted renderer runs (clear, storm, fog, fixed,
  plain, turn) the same GL calls and shader text; V: `world:compare`
  IDENTICAL, defaults and all off. `isometrica/src`: no GL, no GLSL.
- Drawbacks: glsink and `gpu/page.js` keep stand-in shaders (their hashes
  are locked), so a renderer change is checked on the scripted harness, not
  by the bench's hashes; `OVERLAY_LIT` and the turn's mesh assume the side
  camera (the engine's, in `render/cameras.js`); the weather constants are
  the engine's `LOOK` baked into shader text, isometrica's values handed in.
- Why justified: the owner's line - isometrica is the tiles, sprites and the
  isometric world; B5, B11, B15 now touch engine files only.
- Forecloses / enables: locks in what isometrica hands in (records, numbers,
  a camera by name); enables B5, B11, B15 as engine steps. The branches that
  changed `glview.js` re-apply onto `render/`.
- Off switch: revert `4052920`..`34587f6`.

### R18 - Zoomed out at the page's CSS pixels, smoothed by the GPU's bilinear (`smoothOut`; `octaveFrames` off) - adopted, the owner's phone test pending - 2026-12-09

- Priority / backlog: P2 (the owner's look) / B23, B19 off by default
- Gain: the owner's - zoomed out the frame is the page's CSS pixels at any
  dpr (at 0.5: ¼ of R15's pixels, the targets the device's, not 4× the
  page's), each pixel's colour the GPU's bilinear of the sprite's texels
  (MEAN with `means` 0: at 0.5 the exact 2×2 mean), stretched onto the
  device plain bilinear (SHARP_FS with n 1). Zoom ≥ 1 unchanged.
  Checked in the cities lab (dpr 1): z1 means 1, z0.5 and z0.667 means 0;
  no GL errors. A real dpr 3 not checked (headless: the box is CSS size).
- Drawbacks: under 0.5 bilinear's 2×2 no longer covers a pixel (some
  aliasing, below the game's resting zooms); shape, normals, heights stay
  picked, so edges and their light shimmer a little mid-pinch (no octaves);
  soft at 0.667 on a phone (×3 of a CSS frame), sharp again at 1.
- Why justified: the owner's decision (STATE, 2026-12-09).
- Off switch: `?engine=screenPixels,pinchZoom,octaveFrames` gives R15
  back; without `smoothOut` the crisp path (05f).

### R19 - FXAA on the zoomed-out stretch (`fxaaOut`) - on trial, the owner's phone test pending - 2026-12-09

- Priority / backlog: P2 (the owner's look) / B24
- Gain: V - with `smoothOut`, the stretch onto the canvas is FXAA's
  (`FXAA_FS`, 3.11's quality steps, every read clamped to the frame):
  softer outlines, the dither calmer. Checked in the cities lab (dpr 1,
  z0.5, z0.667): no GL errors.
- Drawbacks: one pass at the frame's size, 9 reads and up to 16 more
  along an edge a pixel (first built at the device's pixels: 9× on a
  phone; moved before the stretch, into `aaTex`, the same day); at dpr 1
  the frame now goes through the screen's texture; no help mid-pinch (no
  history); softens pixel art a little (SUBPIX 0.75). The owner (dpr 1
  desktop): about as slow as octaves, bilinear alone "times" faster; not
  reproduced (SwiftShader, z0.5, 960×600: crisp 199 ms, bilinear 386,
  FXAA 606, octaves 1358 - CPU-emulated, ratios only).
- Why justified: the owner's ask, to compare against octaves on the phone.
- Off switch: `?engine=screenPixels,pinchZoom,smoothOut`.
