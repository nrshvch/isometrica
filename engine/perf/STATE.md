# Engine performance program - state

Read first by `/engine-perf`. Under 60 lines; history in the run log.

## Decisions (the owner's)

- 2026-11-30 - Steps run as subagents (`steps/NN-slug/`). The GPU script
  commits and pushes its run. ES modules; the engine may take glview's core.
- 2026-11-30 - Zoom ≥1 pixel-exact; zoomed out may differ if as good.
- 2026-12-02 - "Leverage webgl"; depth sort the program's call (B11); baked
  shadows go; a building's fade runtime only, "dithered".
- 2026-12-07 - A pinch zooms the camera itself; let go, it settles (05c).
- 2026-12-07 - Per texel, device pixels (05b, 05d): superseded. A standard
  deferred 3D pipeline, meshes later, not locked to the iso projection:
  sprites depth impostors, 3D bounds, the sun's shadow map from proxies.
- 2026-12-08 - After the preview (mips no better than squashing; pages fill
  1.5× faster; `texelLight` costly by day): crisp, no supersampling, texel
  averaging or mipmaps (MSAA or post AA later, B11); frames at CSS pixels,
  the engine enlarging onto the device's (NEAREST whole, sharp bilinear a
  fraction). Sprites from the full-size slot, nothing per zoom sub-step; at
  ≤0.5 half variants on the fly, four to a slot, originals released (B18).
- 2026-12-08 - Half variants "project same model onto smaller size
  sprite", never downscaled. Drop `mipSprites`, `texelLight` entirely ("dont
  worry about old links") and `devicePixels` ("it lags heavily").
- 2026-12-08 - Playing more: zoomed in "consistent granularity" - light,
  shadows, dither per sprite pixel (coarse sprites with pixel-space shadows
  feel "censored"); zoomed out "crispines, not the smoothness": sprites
  "squash smaller without any blur, just use the initial sprites", dither
  "per screen pixel"; the exception, 0.5x sprites from isoboxes at ≤0.5,
  "in a way that keeps memory happy".

## Baseline and targets

C: `baseline.json` (R2). G: `runs/2026-12-01-desktop-118bkp9` (Iris Xe;
`cost-model.md`, end). Targets per drawn frame (G in Chromium):

| scene | term | now | target (priority) |
| --- | --- | --- | --- |
| still-10k | frames/s, wakeups/s; process CPU s/s | 30, 60; 0.23 | 0, 0; 0.006 with flags (P1) |
| movers, anim | wakeups/s at 30 fps | 60 (120 at 120 Hz) | 30 (P1) |
| 10k | KB up; cover, z-rej; sprite GPU ms | 330; 2.87, 65%; 1.3 | ∝ changed; opaque ~1.0 (P3) |
| zoom z05, z025 | Mpx shaded; ms | 29.0, 42.1; 10.9, 31 | 7.2, 2.6 flag on (R5); ~2.5 (P2) |
| big-100k | main ms | 8.9 | ~V-bound (backlog B4) |

## In flight

- 05f-half-paint - engine-perf - 2026-12-08. Multiplayer: M1, no code.

## Next step

Step 05f (B18): per texel in, crisp out, half sprites painted at 0.5.

## GPU questions queued

- P2: zoom 0.5-2, pinch-10k, dpr 1.25 and 2: frame, GPU ms, base vs 05f's.

## Run log

- 2026-12-01/02 - setup, steps 01-04 (R2-R4); G re-ranked. 2026-12-07/08 -
  steps 05-05e (R5-R9): pinch; per texel, then per pixel.
