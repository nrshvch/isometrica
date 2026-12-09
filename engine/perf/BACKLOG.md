# Backlog

Candidate gains, found by SKILL §7 (cost model → waste → floor → gap; the model
is `knowledge/cost-model.md`, its term ids used here). The format is
`.claude/skills/engine-perf/brief.md`, BACKLOG candidate. A candidate leaves the
backlog by becoming a lever of a priority, or by being rejected (then a LEDGER
entry says why). Every expected gain is _inferred_ until C/G measure it.

### B1 - Draw only when something changed

- Cost term: time - T2, every frame at the cap whether or not anything changed.
- Waste today: `game.js:49-58` runs tick → render every capped frame.
- Floor: 0 frames/s still; a frame only when the world, the camera, a renderer
  or a self-animating thing (sea, weather, blinkers) asks for one.
- Levers: dirty flag from `world.invalidate` + camera + an explicit
  `requestFrame()` for things animating on their own / agentic: a debug
  "always draw" mode that hashes both paths frame by frame (a differential test
  for missed invalidations) in CI.
- Expected gain: still scenes: frames 30 → 0/s, so every O and P term × 0.
- Cost / risk: medium / a missed invalidation shows a stale frame.
- Drawbacks: every game-side thing that changes on its own must say so.
- Forecloses / enables: enables B2's zero-wakeup idle; makes P1 rate-limiting
  possible (lighting only when the light changes).
- Axis: C (frames, ticks still), V (hash both modes), G (process CPU s/s idle);
  spike: a still scene, count frames with the flag.

### B2 - Wake only when a frame is due; dt from rAF

- Cost term: time - T1, rAF at H to draw at R.
- Waste today: `game.js:38` asks for rAF before deciding; `time.js:40-50` uses
  `Date.now()`.
- Floor: one wakeup per drawn frame; none when still.
- Levers: `setTimeout` to the next due frame, then one rAF / rAF timestamp dt.
- Expected gain: moving at 30 fps on 120 Hz: wakeups 120 → 30/s (4×).
- Cost / risk: low / timer jitter in frame pacing (measure pacing in G).
- Drawbacks: frame timing no longer phase-locked to vsync between frames.
- Axis: C (wakeups), G (process CPU, pacing); spike: count rAF callbacks.

### B3 - Pixels in proportion to the screen, not the zoom

- Cost term: pixels - P0 multiplies every pass by 1/z².
- Waste today: `viewport.js:374-386` sizes the backing store CSS ÷ zoom, the
  page shrinks it; finer than the screen shows.
- Floor: the screen's own pixels (CSS × dpr), at every zoom.
- Levers: fixed backing store, zoom in the projection; minified pictures from
  mipmaps of the texture array or generated half/quarter pictures / agentic:
  generate every LOD of every picture (the generators are ours), pick per
  device by measuring.
- Expected gain: zoom 0.5: 4× fewer pixels on G-buffer, lit pass, clears;
  0.25: 16×.
- Cost / risk: medium / the zoomed-out look (owner: may differ in pixels if it
  looks as good); crosses into glview (decided: the engine may take it over).
- Drawbacks: mipmaps cost 1/3 more texture memory (memory is cheap); a
  shader path for minified sampling.
- Forecloses / enables: enables zoomed-out impostors (B9) at screen cost.
- Axis: C (pixels shaded per pass), V (look zoomed out), G; spike: the counts
  of a zoom sweep, then one G run.

### B4 - Cull by a spatial index

- 2026-12-02: smaller gap now - the world branch made the loaded set the view
  plus a near ring; `shared/spatial` and `shared/draw`'s `Visible` exist to
  integrate (`knowledge/audit-isometrica.md`). Measure N/V before choosing.
- Target (from STATE, 2026-12-08): big-100k main 8.9 ms → ~V-bound.

- Cost term: objects - O1, linear over N per viewport per frame; picking too.
- Waste today: `canvas2drenderer.js:251-327`, `:512-581`.
- Floor: cells on screen + V; nothing with a still camera and no movers.
- Levers: uniform grid on the iso plane, objects bucketed by their bounds,
  movers re-bucketed on move / agentic: property tests against the linear cull
  (same visible set on random scenes), both paths behind a flag.
- Expected gain: visited objects N → V + cells (5-20× at city scale zoomed in).
- Cost / risk: medium / tall sprites spanning cells, movers' bookkeeping.
- Axis: C (objects visited), U; spike: scene with N ≫ V.
- 2026-12-09, from `nrshvch/sub3d` `Canvas2dRenderer.js` (its roughCull,
  exactCull): once bounds are 3D (B15, meshes), the per-object test after
  the cells is two-tier - a bounding sphere against the six planes of the
  view-projection (Gribb-Hartmann), then the box's 8 corners' outcodes
  ANDed - for any camera; the screen-rect test stays the fast path for the
  ortho one. Its cull is linear over objects and its retrieve allocates
  and walks the hierarchy every frame: nothing to take for O(N).

### B5 - Retained instance buffers

- Cost term: objects - O2, every visible sprite re-collected and re-uploaded.
- Waste today: `spriterenderer.js:176-179` → `glview.js:1512`, `:1556`.
- Floor: bytes ∝ changed sprites; camera moves change a uniform only.
- Levers: instance data in world units kept on the GPU per chunk/layer,
  `bufferSubData` dirty ranges, free lists / agentic: rewrite the hand-over
  into the data-oriented shape, migrate every renderer at once.
- Expected gain: bytes uploaded per still-camera frame 96·V → 96·M.
- Cost / risk: high / takes over glview's batching; order within a layer.
- Drawbacks: fragmentation, a second ordering structure.
- Axis: C (bytes, calls), U, G; spike: count bytes for a pan with M = 0.

### B6 - Tickers at their own rate

- 2026-12-02: cars and smoke no longer tick as game objects (traffic by
  tier, smoke from source and time); `shared/schedule` exists to integrate.

- Cost term: objects - O4, every ticker every frame.
- Levers: per-ticker rate and tiers (on screen, near, far), time-sliced;
  game objects without tick never registered.
- Expected gain: ticks ∝ due, not loaded.
- Cost / risk: medium / semantics of dt for slowed tickers (API change).
- Axis: C (ticks/frame), U.

### B7 - Removal without a full compact

- Cost term: objects - O5, O(N) after any removal (`world.js:199-226`).
- Levers: swap-remove or a free list; order kept by sort keys, not by index.
- Expected gain: churn scenes O(N) → O(removed) a frame. Cost / risk: low.
- Axis: C (slots touched), U.

### B8 - Animated sprites invalidate on frame change only

- Cost term: objects - O7 (`animatedspriterenderer.js:19`, `:30-45`).
- Levers: step by dt and `speed`, `setSprite` only when the frame changes, no
  loop over all frames. Needed by B1 (else animations keep the world dirty
  every frame). Cost / risk: low; fixes the ignored `speed`.
- Axis: C (invalidations/frame), V.

### B9 - Lighter moves and objects (data-oriented transforms)

- Cost term: objects - O6, O8; also the one-level propagation bug
  (`transformcomponent.js:44-48`).
- Levers: transforms as typed arrays per field, objects as views; dispatch
  only when listened to / agentic: rewrite the scene store whole
  (`engine/docs/world.md`).
- Expected gain: constant factor on moves, memory ∝ N. Cost / risk: high.
- Axis: U, C (allocations).

### B10 - Lighting and G-buffer pixel cost

- Cost term: pixels - P1, P2 (isometrica's passes, the engine's once glview is
  taken over).
- Levers: lit pass at a lower rate or resolution when it looks the same;
  opaque cores front-to-back with depth for early-Z; fewer targets.
- Cost / risk: high / looks; G-only questions. After B3.

### B11 - The z-buffer decides what is seen; opaque front to back

- Cost term: pixels - P2 overdraw (G-buffer fill with early-Z off) and O3.
- Today: painter's order by one key an object (`canvas2drenderer.js`,
  `depthAxes·position`), `depthFunc(ALWAYS)` with per-pixel `gl_FragDepth`
  from height maps, `discard` - early-Z off, every covered pixel shaded.
- Floor: each screen pixel shaded once per target for opaque pictures.
- Levers: depth test on the per-pixel depth (truer than the sort -
  `knowledge/depth-and-gl-core.md`); opaque front to back with a depth
  pre-pass (`EQUAL`) or `EXT_conservative_depth` where present; translucent
  pixels (fades, baked shadows) after, back to front, no depth write; decals
  and flat ties by a bias / agentic: a differential render (painter's vs
  z-buffer, ids per pixel) counting changed pixels, every variant measured.
- Expected gain: G-buffer pixels shaded ÷ overdraw factor (unmeasured -
  step 02 counts it). The sort itself is <1 % of a frame (0.16 ms at 20k,
  _measured_ in Node): keeping it costs nothing, it flips for opaque.
- Cost / risk: high / picture changes where depth and order disagree (decals,
  car lamps on unheighted pictures). Owner, 2026-12-02: baked shadows in tree
  and stone pictures are dropped (first lever: every generated picture
  opaque); a building's runtime fade dithered, not blended (owner,
  2026-12-02). Other runtime fades (cars leaving, clearing works) are blended
  until decided: drawn after the opaque, back to front, depth tested, not
  written.
- Enables: retiring the per-tile building pieces that work around the sort.
- Edges zoomed out once opaque goes front to back: partial coverage can't be
  blended there - MSAA with alpha-to-coverage, or edge pixels in a sorted
  pass; the owner put MSAA off until here (2026-12-07); B14's levels serve
  either.
- Axis: C (overdraw, rejected pixels), V (diff render), G (G-buffer ms).

### B12 - The engine's WebGL2 core (done, R16, step 09)

- Cost term: enabler for O2 (B5), P2 (B11), P0 (B3); decided by the owner
  (STATE, 2026-11-30) and the direction of 2026-12-02.
- Today: no WebGL in the engine; `Config.gl` is isometrica's `Lighting` over
  `glview.js`.
- Levers: a `GLCore` in the engine - context, timer queries, texture-array
  pages, instance stream with a declared layout, render targets with one
  depth-stencil, passes `{target, program, blend, depth, outputs, uniforms}`
  - isometrica's G-buffer, shine, stamp, xray, particles, lamps and lit pass
  registered as passes (`knowledge/depth-and-gl-core.md`, part 5) / agentic:
  move every pass at once, frame hashes and the world fingerprint identical.
- Expected gain: none by itself; makes B5, B11, B3 engine work, measured on
  the engine's benches.
- Cost / risk: high / a big move across the boundary; Adreno workaround and
  timer queries must move intact.
- Axis: V (identical picture), C (identical command counts).

### B13 - Fewer frames asked for by isometrica's own sources

- Cost term: time - T2 in the game: with step 04's flags on, a still town is
  still drawn 30/s - traffic, clouds, smoke, blinkers and lightbars ask every
  frame (`world:frames`, step 04); the sea, beacons, the clock and painting
  ~1-2/s.
- Levers: clouds and daylight at a rate (`requestFrames`, `weatherSky` caps
  dt at 0.1 s), smoke by its particles' speed, traffic quiet with no car on
  screen, painting only while it paints.
- Expected gain: frames/s in a still town 30 → the cars' need; 0 zoomed in on
  a carless street. _inferred_ - `world:frames` measures it.
- Cost / risk: low each / a source too slow looks steppy (V side by side).
- Axis: C (`world:frames` per source), V, G (process CPU s/s in the game).

### B14 - Zoomed-out sprites and light averaged per texel

- Cost term: pixels - P2's look at minification, after B3 (`screenPixels`):
  a silhouette is a pick, so thin details (fences, poles) break up or vanish;
  the dither is a screen-pixel pattern. The owner (2026-12-07): per texel at
  every zoom - zoomed out a pixel shows its texels' average.
- Levers: mip levels of the texture pages (2 are enough: zooms ≥ 0.333),
  gutters between pictures so levels don't bleed; colour averaged with alpha
  as coverage, normals averaged and renormalised, per-texel depth the nearest
  to the camera - never averaged; in the sorted, alpha-blended G-buffer pass
  colour and normal blend by coverage, depth's output a pick (alpha 0 or 1);
  the lit pass takes the per-texel dither's expected value over the pixel's
  texels, shadow edges by a few taps over them. No MSAA (owner, 2026-12-07)
  until B11.
- Expected gain: none on time (~the cost of `screenPixels`, _inferred_); the
  look before step 05 at ~1/3 of its cost.
- Cost / risk: low-medium / thin details may still shimmer in motion without
  MSAA; zoom ≥ 1 must stay identical (levels off there).
- Axis: V (pictures at one game time: before step 05, screenPixels, B14), C
  (level bytes), G (z05, z0667 GPU ms).

### B15 - Sprites as depth impostors with bounds; the sun's shadow map

- Cost term: P1's march (pixels × 32 steps, a margin off screen) and O1 (the
  cull visits every loaded object); the owner's direction (2026-12-07).
- Levers: a sprite writes albedo, world normal and depth (its quad's depth +
  the texel's offset, from today's heights); its game object carries 3D
  bounds in typed arrays (a box or a few - isobox gives buildings theirs; a
  tree a cone on a cylinder; a car a box): culling (B4), the sun's shadow map
  drawn from the boxes (one map: the camera is orthographic), short contact
  shadows marched in the depth buffer for detail; picking may stay a read.
- Expected gain: shadows ∝ objects, not pixels × steps; the same at every
  zoom; off-screen casters free. _inferred_.
- Cost / risk: high / shadows follow the boxes, not the painted outline - a
  look change the owner judges by pictures.
- Axis: V (pictures), C (shadow-map draws), G (lit ms).

### B16 - A pinch zooms the camera, on fixed-size targets

- Cost term: pixels - P0 and the targets' size following the zoom; the
  owner (2026-12-07): a pinch changes the camera's zoom itself, not the
  page's scale of a frame drawn at a step; let go, it settles on the nearest
  step (`cameracontrol.js` onPinch, show, onPinchEnd).
- Waste / need: today a pinch draws at the step under the fingers and the
  page scales it; zooming the camera every move would resize the canvas and
  every GPU target a frame (`Viewport#setSize`) - reallocations mid-gesture.
- Levers: targets the size of the screen, allocated on resize only; zoomed in
  the frame drawn into a viewport of the camera's pixels and enlarged
  NEAREST onto the canvas (dynamic resolution - shading stays per texel),
  zoomed out `screenPixels` with mip levels; any zoom, not only p/q; the
  camera on whole frame pixels mid-gesture; settled, exactly today's steps.
- Expected gain: no reallocation in a pinch; a pinch's frames at screen cost
  (_inferred_). Zoom ≥ 1 at a step pixel-exact as before.
- Cost / risk: medium / uneven pixels and slight shimmer between steps,
  during the gesture only; the pointer and picking at any zoom.
- Axis: C (reallocations and pixels in a pinch sweep), V (hashes at the
  steps), G (frame ms mid-pinch); the owner's phone on the preview.

### B17 - The screen's physical pixels, never finer than a texel

- Cost term: pixels - P0's floor is CSS × dpr (B3), but step 05 drew at CSS
  pixels: on a dpr > 1 screen the browser enlarged the frame and smoothed it
  - the owner saw it blurry zoomed out (2026-12-07). Zoom ≥ 1 is also
  enlarged smoothly at zoom 1 on dpr > 1 (`imageRendering` pixelated only
  over 1), softening pixel art.
- Levers: the frame at the coarser of the texel grid and the device's
  pixels (`devicePixelRatio`, re-read when it changes); the texel grid
  enlarged onto the device's pixels by the renderer - NEAREST by a whole
  number, "sharp bilinear" for a fraction (dpr 1.25, 3 at 0.5); mip level
  by texels per device pixel; light and dither per texel, averaged only
  where a texel is under a device pixel (`texelLight`).
- Expected gain: none on time by intent (owner: a 2× phone was made for its
  pixels); the look sharp at every zoom and dpr. Costs: dpr 2 zoomed out as
  before step 05; desktops at dpr ≤ 1.25 keep most of step 05's saving.
- Axis: V (the owner on the preview, a phone and a desktop), C (pixels per
  pass by dpr), G.

### B18 - Per texel in, crisp out; half sprites painted at 0.5 (halves removed, R13, step 08)

- Cost term: pixels and page memory - the owner's preview of B14/B17 and
  their play (2026-12-08, STATE): mips no better than squashing, pages
  1.5× fuller, `texelLight` costly by day; per-pixel light zoomed in (05e)
  felt "censored" against coarse sprites; device pixels lag.
- Levers: zoom ≥ 1 the frame on the texel grid - light, shadows, dither per
  sprite pixel - enlarged once by zoom × dpr onto a device-pixel canvas
  (NEAREST whole, sharp bilinear a fraction); zoom < 1 at CSS pixels,
  sprites squashed NEAREST from the full-size slot (no mean), light and
  dither per screen pixel, enlarged by dpr; nothing per zoom sub-step. At
  ≤0.5 half-size sprites painted by the generators at 0.5 scale (the same
  model), four to an original slot, the original released there and
  painted again on zoom-in (the half stretched meanwhile) - simplified
  texture streaming. `mipSprites`, `texelLight`, `devicePixels` removed.
- Expected gain: zoom ≤0.5 page area and bytes up ~1/4 (05e's model: 4153
  → 1158 Kpx, 14.4 → 3.6 MB); half paints ~1/4 of the worker's rays; one
  shadow march a pixel; zoomed out pixels ∝ CSS, not device.
- Cost / risk: high / every generator painting at a scale; the page cache
  (quarter slots, release, eviction, the swap on zoom-in).
- Drawbacks: zoom 1.5 enlarged sharp-bilinear; a moment of a stretched half
  on zoom-in; hand-drawn-only pictures get no half.
- Forecloses / enables: B11's AA on a crisp frame; LOD paintings (0.25)
  and P3's impostor LODs.
- Axis: C (slots, area, bytes up, half paints), V (zoom ≥ 1 dpr 1 hashes
  equal base), G (frame and GPU ms at 0.5-2), the owner's look.

### B19 - Zoomed out by octaves: frames at a power of two, resampled

- Cost term: pixels and the look - crisp zoomed out (B18) is aliased: edges
  stair-step, thin detail drops out, and mid-pinch the NEAREST pick of a
  texel changes with every zoom change (shimmer; camera.md, Any zoom). The
  owner (2026-12-08): "we need the supersampled variants".
- Levers: below zoom 1 the frame's unit u (the city's pixels a frame
  pixel) a power of two, `u = 2^floor(log2(1/zoom))`: 1 between 0.5 and 1
  (full sprites), 2 from 0.5 (half sprites, the LOD, only where they can be
  supersampled - the owner), 4 from 0.25 (halves squashed 2:1 exact); the
  frame resampled onto the device by `zoom × u × ratio`, in (0.5, 1] × the
  ratio: a shrink by an area filter (new), an enlarge on dpr > 1 (exists).
  Within an octave the frame's content is fixed, only the resample moves:
  no shimmer, antialiased. The camera on whole frame pixels (snap u).
- Expected gain: none on time by intent - frame pixels vs CSS × (1 /
  (zoom × u))², 1-4× between octaves (0.667: 2.25×); exact 0.5 and 0.25 as
  now; + one full-canvas resample pass where ≠ 1.
- Cost / risk: medium / targets up to 2× the device per axis on dpr 1
  (resize only); everything reading `scale`, `snap`, `unit`.
- Drawbacks: up to 4× the pixels shaded just above an octave; the dither
  smoothed (agreed).
- Forecloses / enables: B11's post AA mostly moot zoomed out; LOD 0.25
  paintings slot straight in as an octave.
- Axis: C (pixels per pass by zoom, bytes), V (hashes at 0.5, 0.25 and ≥ 1
  equal), G (frame and GPU ms through a pinch), the owner's look.

### B20 - The whole renderer the engine's; isometrica hands in what to draw (done, R17, step 10)

- Cost term: enabler, as B12 - the owner (STATE, 2026-12-08): isometrica is
  the tiles, sprites and the isometric world, "not the buffers".
- Today (after 09): `engine/gl/` has the generic core; isometrica's
  `glview.js` still holds the G-buffer, every shader (sprite, xray, stamp,
  lamps, lit with fog, clouds, the shadow march), targets and pass tables;
  `lighting.js` the `Config.gl` plug-in round its world logic; `turner.js`
  the smooth turn's own GL context.
- Levers: the engine's deferred renderer with the lighting model as inputs
  (sun, ambient, lamps, weather terms, the style pass's numbers); the camera
  handed in as data; isometrica keeps when and where (hours, lamps, beacons,
  weather state, the turn's timing) / agentic: all at once, identity-gated.
- Expected gain: none by itself; B5, B11, B15 then touch engine files only.
- Cost / risk: high / the turn's mesh and the projection's GLSL are the
  hard parts; the isometric bits handed in must stay data, not shader text.
- Axis: C, V (identical).

### B21 - Zoom ≥ 1 at a fractional dpr: the present costs +0.5 ms

- Cost term: pixels - with `screenPixels` the frame is enlarged onto the
  device's pixels by a fraction (sharp bilinear) at dpr 1.25: z1 2.19 →
  2.72 ms sustained, GPU 2.13 → 2.83 (G 2026-12-08, Chrome/Edge, Iris Xe);
  none at whole dprs. _measured_
- Floor: the browser's own stretch (base) - ~0 extra.
- Levers: present by a NEAREST blit when the enlarge is ≥ 2; the sharp
  pass only on the fraction's edge texels; or the canvas at CSS pixels at
  zoom ≥ 1 (the browser stretches, as base) - each a picture question.
- Expected gain: ~0.5 ms a frame at zoom ≥ 1 on fractional-dpr laptops.
- Cost / risk: low / the owner's look of 05 (R14/R15 history) - a diff and
  the owner's eye first.
- Axis: G (present GPU ms), V.

### B22 - Lights and shadow casters culled by their reach, not one margin

- Cost term: objects and pixels - every sprite within `Config.cullMargin`
  (the shadow march's reach, `render/deferred.js` `shadowMargin`) on all
  four sides is collected and drawn into the G-buffer, for what its shadow
  or light does to the screen (`lighting.js:233`, `canvas2drenderer.js:248`).
- Waste today: casters on the side away from the sun can't shadow the
  screen; a frame of 1920×1200 padded on every side draws ~10-20 % more
  sprite area than one padded towards the sun only. _inferred_ - count it.
- Floor: the screen, plus casters within reach up-sun, plus lights whose
  range sphere meets the view.
- Levers: the pad one-sided, along the sun's screen direction (zero at
  night); lights as their own list culled by range in the same loop, as
  sub3d's roughCull does (`out_lightsIndexBuffer`) / agentic: the diff
  render proves identical pixels on the screen's area.
- Expected gain: Mpx shaded and collects ~10-20 % at 10k; more on wide
  screens; less work for B15's shadow map later (casters by the light's
  frustum).
- Cost / risk: low / a shadow or a lamp's glow cut at the edge if the
  reach is wrong - V must be identical inside the screen.
- Axis: C (Mpx shaded, collect), V; spike: count margin sprites per scene.

### B23 - Zoomed out at the page's CSS pixels, smoothed bilinear (done, R18)

- The owner (STATE, 2026-12-09): zoomed out no more pixels than the page's
  CSS ones whatever the dpr, the GPU's bilinear for the sprites' colours
  and for the stretch onto the device; zoom 1 and in untouched. Flag
  `smoothOut`; `octaveFrames` kept, off by default.

### B24 - FXAA on the zoomed-out stretch (on trial, R19)

- The owner (STATE, 2026-12-09): `smoothOut` looked worse than octaves on
  dpr 1 and the phone; "maybe AA?" - FXAA, `fxaaOut`, for a phone test.
