# Engine performance program - state

Read first by `/engine-perf`. Under 60 lines besides Decisions (the owner's,
never pruned); history in the run log.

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
- 2026-12-08 - 05f: "its ok", pinch and zoom work; "just keep dpr=1". P2
  on; then B13, P3 (G first). Big-city page eviction: "another story".
- 2026-12-08 - Zoomed out "edgy", "pixel shimer" mid-pinch: "we need the
  supersampled variants. it just looks and feels better"; "0.5x sprites are
  basically a LOD sprites ... only on steps where supersampling is possible,
  its from 1x and below ... for zoom 2x we still use the original sprites";
  "its okay if dithering smoothouts a bit". "p2 is done". Supersedes "crisp,
  no supersampling" (B19, 07). The squashed band at ≤0.25: "Keep as built".
- 2026-12-08 - After testing on a smartphone: "ditch 0.5x sprite generation.
  it messes with cache, doesnt help much, and instead we should just use
  supersampling of original sprite for every zoomout level"; device pixels:
  "leave device pixels alone". Supersedes the half variants (B18, 05f; 08).
- 2026-12-08 - 1x "looks to crispy, while before step 5 it looked the best
  and smooth": the enlarge onto the device plain bilinear at zoom ≤1, as the
  browser stretched it - "Only bilinear" (the octave still by zoom alone; R14).
- 2026-12-08 - "if for zoomins we render smaller resolutino and stretch it,
  then for zoomout we render higher resolution and squash into viewport,
  thats it. no halving was intended and i aknowledge perf drop, but its
  worth it"; "bilinear is not needed anymore" (R14 reverted; R15). Then
  "maybe we shouldnt need to supersample below 0.5x zoom - its an edge case
  anyways": every texel down to 0.5 (`minZoom`), halves under it.
- 2026-12-08 - The play-test of 06 and 08: "i played, all looks good.
  proceed".
- 2026-12-08 - After 09: "why isometrica still holds anything rendering
  related? isometrica is jsut about the tiles, sprites and the isometric
  world, not the buffers - its the part of engine." The whole renderer is
  the engine's (B20, step 10); isometrica hands in what to draw.

## Baseline and targets

C: `baseline.json` (R2). G: `runs/2026-12-01-desktop-118bkp9` (Iris Xe).

| scene | term | now | target (priority) |
| --- | --- | --- | --- |
| still-10k | frames/s, wakeups/s; process CPU s/s | 30, 60; 0.23 | 0, 0; 0.006 with flags (P1) |
| movers, anim | wakeups/s at 30 fps | 60 (120 at 120 Hz) | 30 (P1) |
| 10k | KB up; cover, z-rej; sprite GPU ms | 330; 2.87, 65%; 1.3 | ∝ changed; opaque ~1.0 (P3) |

## In flight

- 10-renderer - engine-perf - 2026-12-08. Multiplayer: M1, no code.

## Parallel work

- `claude/pensive-hawking-7qjowo`, `claude/trusting-sagan-yuxhnh`: shadow
  and sky looks in `glview.js`, `lighting.js` - small; 09 landed first, so
  they rebase (`trusting-sagan`'s `add()` onto `InstanceStream.next`).

## Next step

10 (B20): the whole renderer into the engine - G-buffer, shaders, passes,
lighting model, the turn's GL - isometrica handing in data; all identical.
Then B5; B11 once G has G-buffer ms. The owner's G run (R11-R13, R16) asked.

## GPU questions queued

- R11: the game's process CPU s/s, still town day, night, carless; 3 browsers.
- R16: `GPUTimer.poll`, `TexturePages.grow` (blit, copyTexSubImage3D), the
  SHARP/SHRINK present - unchanged calls, confirm they still run.
- R12, R13: pinch 1 → 0.25, z0667, z0333, dpr 1, 2, octaveFrames off/on (MEAN at u ≥ 2, no halves); zoom 1 dpr 1.

## Run log

- 12-01/02 setup, 01-04 (R2-R4), G re-ranked; 12-07/08 05-05f, P2 closed, 06, 07, 08 (halves gone); the owner's play-test ok, baseline updated, 09 (B12: `engine/gl/`, all equal).
