# Cost model of a frame and of a second

<!-- as-of: 2a2afc7 | covers: engine/engine isometrica/src/client/glview.js isometrica/src/client/lighting.js -->

SKILL §7, derived 2026-12-01 from `audit-engine.md` and `audit-isometrica.md`
at `2a2afc7`. Every term _inferred_ until the apparatus counts it (C) and a
GPU run times it (G). N loaded objects, V visible, M moved or changed, T
tickers, A animated, F frames of an animation, P screen pixels at dpr 1, z
the camera zoom, H the display rate (60-144), R the frame cap (30).

## Time - how often anything runs

| term | today | driver | floor | gap at the goal's scales |
| ---- | ----- | ------ | ----- | ------------------------ |
| T1 wakeups/s | H (rAF every vsync, `game.js:38`, `:45-46`) | display | frames due; 0 when still | still: H → 0; moving: H → R (2-5×) |
| T2 frames/s drawn | R always (no idle skip, `game.js:49-58`) | the cap | frames with a change; 0 when still | still: 30 → 0 (every term below × 30/s) |
| T3 ticks/s | R × T (`world.js:381-399`) | tickers loaded | tickers due (rate per ticker, lower off screen) | ∝ off-screen tickers |

## Objects - per loaded, visible or changed thing, per frame

| term | today | floor | gap |
| ---- | ----- | ----- | --- |
| O1 cull + slot refresh | O(N) linear (`canvas2drenderer.js:251-327`) | O(cells on screen + V); O(M) with a still camera | N/V: 5-20× zoomed in, less zoomed out |
| O2 hand-over to GL | O(V): `collect` → 24 floats → `bufferData` whole per layer (`glview.js:1556`), 96 B a sprite | O(M) bytes with retained instance buffers, camera as a uniform | V/M: ~all static → 10-100× |
| O3 sort | O(V + 512·layers) radix every frame (`:363-421`) | O(M) re-inserts with a stable order | small (radix is cheap) |
| O4 tick | O(T × components) (`gameobject.js:217-221`) | O(T due) | ∝ T off screen |
| O5 compact | O(N) after any removal (`world.js:199-226`) | O(removed) | N under churn |
| O6 move | setter + invalidate + 3-call dispatch + 4×4 (`transformcomponent.js:192-196`) | a few typed-array writes + a dirty bit | constant factor ~5-10× |
| O7 animate | O(A × F), invalidate every tick (`animatedspriterenderer.js:30-45`) | O(A frame changes) | F× and every tick a slot refresh |
| O8 memory | ~9 heap objects a sprite object, polymorphic shapes | typed arrays per field | GC and IC misses ∝ N |

## Pixels - per screen pixel × passes (isometrica's GPU path)

| term | today | floor | gap |
| ---- | ----- | ----- | --- |
| P0 backing store | P / z² (`viewport.js:374-386`: CSS ÷ zoom) | P × dpr² (the screen's own pixels) | zoom 0.5: 4×; 0.25: 16× on every pass below |
| P1 lit pass | backing × 32-step march (`glview.js:640-680`) | screen pixels once; lower rate or resolution where it looks the same | ×(1/z²) plus the march |
| P2 G-buffer | sprite area × overdraw × 3-4 targets, no early-Z (`gl_FragDepth`, `discard`) | each pixel once per target | overdraw factor (unmeasured) |
| P3 clears | 4-5 screen-sized a frame | one per target that needs it | small, ∝ backing |
| P4 uploads of pictures | `texSubImage3D` ≤4 ms a frame, spikes on pan/zoom | new pictures only | already ∝ change |

## What it says

- **Still** (the battery case): T1 and T2 multiply everything else; the floor
  is zero frames. No other change saves as much power per line of code.
- **Zoomed out** (the lag case): P0 multiplies every pixel term by 1/z², and
  O1/O2 grow with what the view holds. P0 is one function in the engine.
- **Many objects**: O1 ∝ N, O2 ∝ V × 96 B, O4 ∝ T - the data-oriented terms,
  the costliest to change.
