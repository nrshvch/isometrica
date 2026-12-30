# Cost model of a frame and of a second

<!-- as-of: a1d6660 | covers: engine/engine isometrica/src/client/lighting.js -->

SKILL §7, derived 2026-12-01, caught up 2026-12-02 at `d0df700` (the world
branch on main; audits refreshed), at `adea5d2` (steps 04-08: frames on
change, the zoomed-out frame; refs re-pointed), after step 09 (the GL core:
glview's refs re-pointed), after step 10 (glview moved into the engine's
`render/`: its refs re-pointed there; "step 01" in a row is the
today it was derived at). Every term _inferred_ until the apparatus counts it (C) and a
GPU run times it (G). N loaded objects, V visible, M moved or changed, T
tickers, A animated, F frames of an animation, P screen pixels at dpr 1, z
the camera zoom, H the display rate (60-144), R the frame cap (30).

## Time - how often anything runs

| term | today | driver | floor | gap at the goal's scales |
| ---- | ----- | ------ | ----- | ------------------------ |
| T1 wakeups/s | step 01: H (rAF every vsync); now frames due only, a timer between (`wakeDue`, on by default, `game.js:142-196`) | display | frames due; 0 when still | still: H → 0; moving: H → R (2-5×) |
| T2 frames/s drawn | step 01: R always; now frames with a change or asked for (`idleSkip`, on by default, `game.js:235`) | the cap | frames with a change; 0 when still | still: 30 → 0 (every term below × 30/s) |
| T3 ticks/s | R × T (`world.js:426-504`) | tickers loaded | tickers due (rate per ticker, lower off screen) | ∝ off-screen tickers |

## Objects - per loaded, visible or changed thing, per frame

| term | today | floor | gap |
| ---- | ----- | ----- | --- |
| O1 cull + slot refresh | O(N) linear (`canvas2drenderer.js:251-327`) | O(cells on screen + V); O(M) with a still camera | N/V: 5-20× zoomed in, less zoomed out |
| O2 hand-over to GL | O(V): `collect` → 24 floats → `bufferData` whole per layer (`render/deferred.js:647`, `gl/stream.js:42-53`), 96 B a sprite | O(M) bytes with retained instance buffers, camera as a uniform | V/M: ~all static → 10-100× |
| O3 sort | O(V + 512·layers) radix every frame (`canvas2drenderer.js:362-420`), ~8.5 ns a sprite (_measured_, Node: 0.16 ms at 20k) | O(M) re-inserts with a stable order | <1 % of a frame - not worth a lever |
| O4 tick | O(T × components) (`gameobject.js`); cars by tier and smoke without tickers since the world branch | O(T due) | smaller; traffic's tile→driver index still ∝ awake cars |
| O5 compact | O(N) after any removal (`world.js:232-268`) | O(removed) | N under churn |
| O6 move | setter + invalidate + 3-call dispatch + 4×4 (`transformcomponent.js:285`) | a few typed-array writes + a dirty bit | constant factor ~5-10× |
| O7 animate | O(A × F), invalidate every tick (step 01; `animFrames` on by default: on frame changes) | O(A frame changes) | F× and every tick a slot refresh |
| O8 memory | ~9 heap objects a sprite object, polymorphic shapes | typed arrays per field | GC and IC misses ∝ N |

## Pixels - per screen pixel × passes (isometrica's GPU path)

| term | today | floor | gap |
| ---- | ----- | ----- | --- |
| P0 backing store | step 01: P / z² (CSS ÷ zoom); now the device's pixels at every zoom (`screenPixels`), zoomed out the frame u texels a pixel by octaves (`octaveFrames`, `viewport.js:600-660`), targets the policy's room, made on a resize only | P × dpr² (the screen's own pixels) | the frame ≤ the room (`Config.resolution`, ~2× the device's at 0.5) |
| P1 lit pass | backing × 32-step march (litFS shadowed, `render/shaders.js:537-565`) | screen pixels once; lower rate or resolution where it looks the same | ×(1/z²) plus the march |
| P2 G-buffer | sprite area × overdraw × 3 targets, no early-Z (`gl_FragDepth`, `discard`), + a particle batch | each opaque pixel once per target (B11) | overdraw factor (step 02 counts it) |
| P3 clears | 4-5 frame-sized a frame, within a scissor where the targets are bigger (begin, clear `render/deferred.js:381-401`) | one per target that needs it | small, ∝ backing |
| P4 uploads of pictures | `texSubImage3D` ≤4 ms a frame, spikes on pan/zoom | new pictures only | already ∝ change |

## What it says

- **Still** (the battery case): T1 and T2 multiply everything else; the floor
  is zero frames. No other change saves as much power per line of code.
- **Zoomed out** (the lag case): P0 multiplies every pixel term by 1/z², and
  O1/O2 grow with what the view holds. P0 is one function in the engine.
- **Many objects**: O1 ∝ N, O2 ∝ V × 96 B, O4 ∝ T - the data-oriented terms,
  the costliest to change.
- **The owner's depth question** (2026-12-02): the sort (O3) is cheap; the
  waste is P2's overdraw with early-Z off. WebGL's z-buffer is the lever for
  P2, not for O3 (`depth-and-gl-core.md`).
- **Counted** (step 02, R2, `baseline.json`): T1, T2, O1, O2 (96 B × V
  exactly), O3, O5 (100 removals → 6 340 slots moved), O7, P0 (1.02 / 4.10 /
  16.4 Mpx backing) and P2's overdraw (×2.9; ×9.7 at 100k) are _measured_ C
  now, none contradicted. big-100k's cull is ~60 ns an object (_inferred_
  from U), not a slot read.
- **Timed on a real GPU** (G, run `runs/2026-12-01-desktop-118bkp9`, Iris Xe,
  Chrome/Edge 158, Firefox 161, _measured_):
  - 10k at zoom 1: ~2.2 ms a frame, CPU (main 2.17) and GPU (2.16-2.40)
    even - pipelined, neither the bottleneck. GPU: clears 0.5, sprites 1.3
    (~60 %), lit 0.35.
  - Overdraw is GPU time: sprite ms grows with counted pixels shaded (×4.5
    vs ×3.8 at z05; ×3.3 vs ×3.8 at 100k).
  - Zoomed out is the biggest frame gap: z05 10.9 ms, z025 31 ms (×14) in
    Chromium; at z025 the clears alone are 14 ms - P0 multiplies every pass.
    Firefox: 5.8 and 9.1 ms.
  - 100k loaded (14k visible): CPU-bound, main 8.9 ms vs GPU 5.5 - the cull
    over every loaded object (O1) is the gap.
  - Still: rAF 60/s for 30 frames/s, main thread 64 ms/s, the browser's
    processes 0.23 CPU s/s (Chrome 0.235, Edge 0.229, Firefox 0.233) while
    nothing changes - P1's floor is ~0.
- **Frames only on change** (steps 04, 06; R4, R11; on by default): the bench's
  still scene reaches T1 = T2 = 0; moving, T1 = R. In the town T2 stays R -
  traffic, clouds, smoke and blinkers ask every frame (`world:frames`,
  _measured_ headless): the game's T2 floor is the cars' need (B13). Step
  06 (R11): clouds, daylight, fog, smoke at the rate that moves them a
  pixel a frame; traffic by the fastest car on screen (~70 px/s - at the
  cap down to zoom ~0.4); a carless view 8-16 frames/s, clouds by the wind
  the most (`world:frames --gpu`, _measured_ counts).
  G (R4, the engine's own loop, Iris Xe): still 0.24-0.29 → 0.002-0.007
  process CPU s/s in Chrome, Edge and Firefox; moving at 30 fps -17 %, -9 %,
  +6 % (Firefox wakes on 47 timers a second for 29 frames). _measured_.
