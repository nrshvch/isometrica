# Priorities

Exactly three, ranked by expected gain toward the goal ÷ cost, adjusted for
risk (SKILL §8). Re-ranked on every `review` and whenever a GPU run lands.
Term ids are `knowledge/cost-model.md`'s, candidates `BACKLOG.md`'s.

Re-ranked 2026-12-02 after the catch-up (the world branch on main) and the
owner's direction to lean on WebGL and question the depth sort
(`knowledge/depth-and-gl-core.md`). The old P3 (objects ∝ change) is
demoted: the world branch shrank the loaded set and took cars and smoke off
the tickers; its levers (B4, B6, B7) stay in the backlog as cheap ones,
taken when step 02's counts show them large.

Re-ranked again 2026-12-02 by the first G run (`knowledge/cost-model.md`,
end): zoomed out is the largest frame-time gap (z025 31 ms vs 2.2 at z1 in
Chromium, clears alone 14 ms), so pixels ∝ screen moves up to P2; the WebGL
core (enabler, no gain of its own) is P3. At 10k and zoom 1 CPU and GPU are
even (~2.2 ms), and overdraw is ~60 % of that GPU frame.

## P1 - Do nothing when nothing changes (T1, T2)

- Levers, in order: animated sprites change only on a frame change (B8),
  wake only when a frame is due + dt from rAF (B2), draw only when something
  changed (B1).
- Expected gain: still scenes 30 → 0 frames/s and H → 0 wakeups/s; moving at
  30 fps on a 120 Hz display 4× fewer wakeups. The largest battery lever.
  G: the browser's processes use 0.23 CPU s/s on a still scene today
  (Iris Xe, all three browsers) - the target is ~0.
- Drawbacks: a missed invalidation shows a stale frame - justified by a
  differential "always draw" mode hashed in CI; things that animate on their
  own (sea, weather, smoke, blinkers) must ask for frames - a small, explicit
  API (`requestFrame`).
- Gate: the still bench scene counts 0 frames after it settles and hashes
  equal in both modes; kill if isometrica's own animation keeps every real
  scene dirty and no rate limit fixes it.
- Look-ahead: independent of the GL core - runs first. Makes the lit pass
  rate-limitable (B10). Cheaper path to most of it: B2 alone is a few lines.
- Status: levers in behind flags, off until G (step 04, R4): the bench's
  still scene 0 frames, 0 wakeups. In the town something always asks
  (traffic, clouds, smoke every frame), so the game gains wakeDue's halving
  only; B13 in (step 06, R11): sources at the rate their change needs,
  the three flags on by default - a carless view 8-16 frames/s, cars on
  screen at the cap. Next: fires, roadworks, clearworks, lightbar sweep. G (R4): still 0.24-0.29 → ≤0.007
  CPU s/s in all three browsers; moving -17 % Chrome, -9 % Edge, +6 % Firefox.
  G 2026-12-08: still 0.002-0.004 s/s (target met); movers 60 wakeups/s
  (rAF + timer each frame) against 30 - the gap left.

## P2 - Pixels in proportion to the screen, not the zoom (P0, P1)

- Levers, in order: fixed backing store with zoom in the projection (B3),
  a pinch that zooms the camera on fixed-size targets (B16), per texel
  zoomed in and crisp at CSS pixels zoomed out, the engine enlarging onto
  the device's pixels, half-size sprites painted by the generators at
  ≤0.5 (B18, the owner's 2026-12-08 - replaces B14 and B17); zoomed
  out by octaves, supersampled (B19, R12 - replaces crisp out), then the lit
  pass cost (B10).
- Expected gain: every pixel pass ×1/z² → ×1: 4× at zoom 0.5, 16× at 0.25.
  The "no lag zoomed out" goal.
- Drawbacks: zoomed-out look changes in pixels - the owner agreed if it looks
  as good (Decisions); a device-size canvas and one present pass at every
  zoom; half paintings cost the worker ~1/4 of a full one.
- Gate: C pixel counts on a zoom sweep, a V side by side zoomed out, one G
  run; kill if minified pictures can't be made to look as good.
- Expected G: z05 10.9 → ~2.5 ms, z025 31 → ~2.5 ms in Chromium (every
  pass ∝ backing pixels, _measured_ shape; the minified sampling adds a
  little). The largest frame-time gain the program has.
- Look-ahead: the viewport half (`viewport.js`) and the bench sink go first,
  measured on the bench; isometrica's glview adapts its projection in the
  same step (CONSTRAINTS: the games keep working). Later the core (P3) owns
  the projection.
- Status: B3 in behind `screenPixels` (step 05, R5); B16 behind
  `pinchZoom` (05c, R7); B14 and B17 (R6, R8) tried and removed after the
  owner's preview; B18 in (05e-05f, R9-R10): `screenPixels` per texel in,
  crisp out, `halfSprites` painted at 0.5. Closed 2026-12-08: on by
  default after the owner's preview; G at P3's start. B10 goes to P3 (its
  passes are the core's). Halves removed 2026-12-08 (step 08, R13): the
  originals supersampled at every octave. G 2026-12-08: z05 9.85 → 3.90
  ms, z025 20.7 → 3.3 (dpr 1.25); zoom ≥ 1 at a fractional dpr +0.5 ms
  for the present (B21).

## P3 - The engine draws with WebGL: a standard deferred core (O2, P2, O3)

The owner's direction (2026-12-07, STATE): a standard deferred 3D pipeline
that can draw meshes later, nothing locked to the iso projection.

- Levers, in order: the engine's WebGL2 core - G-buffer of albedo, world
  normal, depth; position from the inverse view-projection; light volumes; a
  style pass (thirds, dither per texel) - isometrica's passes moved in,
  picture identical (B12); sprites as depth impostors with 3D bounds, the
  sun's shadow map from proxies, short contact shadows (B15); sprite data
  kept on the GPU, uploads ∝ change (B5); the z-buffer decides what is seen,
  opaque front to back, translucent after (B11); culling by bounds (B4).
- Expected gain: bytes uploaded 96·V → 96·M a frame; G-buffer pixels shaded
  ÷ the overdraw factor step 02 measures. The sort stays (<1 % of a frame)
  but flips for opaque - the owner's question answered with "partly".
- Drawbacks: B12 is a big move across the boundary - justified by the
  owner's decision and by making B5, B11 and B3 engine work measured on
  engine benches; B11 changes pixels where depth and order disagree -
  justified only if the diff render shows them fixed (decal bias, lamp
  heights) or agreed by the owner. Baked shadows are dropped and building
  fades dithered (owner, 2026-12-02); other fades drawn after the opaque.
- Gate: B12 - frame hashes and world fingerprint identical, else revert. B11
  - step 02's overdraw count says the waste is worth it (kill if mean
  coverage per covered pixel < ~1.3 at the bench and city scenes), then a G
  run on G-buffer ms.
- Look-ahead: after B11, impostors for far zoom and the lit pass at lower
  rate become pass-level changes. Locks in the pass API.
- Status: B12 done (step 09, R16: `engine/gl/`, every count, hash and
  the fingerprint equal); the owner (2026-12-08): the rest of the renderer
  too - B20 done (step 10, R17: `engine/render/`, all equal); next B5,
  B11 after a G run. G: sprite passes ~1.3 of ~2.2 GPU ms at 10k (Iris
  Xe), growing with the counted overdraw - B11's gain is real but the frame
  is CPU/GPU even at 10k, so B5 (CPU) and B11 (GPU) pay together.
