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
- 2026-12-09 - Zoomed out: "we only go up to full screen resolution of
  DPR:1, we ignore high density screens. but we do apply bilinear ... some
  kind of native bilinear"; zoom 1 "as of now" (R14 had muddied it); "dont
  drop dpr support entirely". `smoothOut` on, `octaveFrames` off (B23,
  R18); supersedes R15's texel density zoomed out.
- 2026-12-09 - Bilinear "looks waay" worse than supersampled on dpr 1,
  worse still on the iPhone, power-of-two 0.5 too; "maybe AA?": FXAA on
  trial (`fxaaOut`, B24, R19) against octaves.

## Baseline and targets

C: `baseline.json` (R2). G: `runs/2026-12-08-desktop-118bkp9` (Iris Xe;
`knowledge/g-2026-12-08.md`).

| scene | term | now | target (priority) |
| --- | --- | --- | --- |
| still-10k | frames/s, wakeups/s; process CPU s/s | 0, 0; 0.002-0.004 (flags) | met (P1) |
| movers, anim | wakeups/s at 30 fps | 60 (rAF 30 + timers 30) | 30 (P1) |
| 10k | KB up; cover, z-rej; sprite GPU ms | 330; 2.87, 65%; 1.28 | ∝ changed; opaque ~1.0 (P3) |
| big-100k | main ms vs GPU ms | 9.9 vs 5.5 (CPU-bound) | ≤ GPU (P3: B5, B4) |

## In flight

- None. Multiplayer: M1, no code.

## Parallel work

- `claude/pensive-hawking-7qjowo`, `claude/trusting-sagan-yuxhnh`: shadow
  and sky looks in `glview.js`, `lighting.js` - small; 09 and 10 landed
  first and `glview.js` is gone: they re-apply onto `engine/render/`.

## Next step

11: B5, the sprite stream kept on the GPU, uploads ∝ change (C here; G
says 100k is CPU-bound). Then B11 (G-buffer ms in hand: sprites 61 % of the
GPU frame). Cheap ones: B21, P1's movers wakeups 60 → 30.

## GPU questions queued

- None. R11 (the game's process) is not the script's - the engine's loop
  answered it (still 0.002-0.004 s/s).

## Run log

- 12-01/02 setup, 01-04 (R2-R4), G re-ranked; 12-07/08 05-05f, P2 closed, 06, 07, 08 (halves gone); the owner's play-test ok, baseline updated, 09 (B12: `engine/gl/`), the owner's line, 10 (B20: `engine/render/`; all equal); G run 12-08 (P1 idle met, P2 ×2.5-6 zoomed out, 100k CPU-bound; B21).
