# Engine performance program - state

Read first by `/engine-perf`. Under 60 lines; history in the run log.

## Decisions (the owner's)

- 2026-11-30 - Steps run as subagents (`steps/NN-slug/BRIEF.md`, `REPORT.md`).
  The GPU script commits and pushes its run folder (`--no-push` to skip).
  r.js goes: plain ES modules. The engine may take over glview's WebGL2 core.
- 2026-11-30 - Zoom ≥1 stays pixel-exact. Zoomed out, the picture may differ
  in pixels as long as it looks as good.
- 2026-12-02 - Direction, the owner's words: "we should leverage webgl and
  i'm not really sure if we need depth sorting anymore - maybe i'm wrong."
  The order of work is the program's call. Tested, not assumed (B11).
- 2026-12-02 - Baked shadows in pictures go: "baked shadows should go away
  and can be dropped, we only today rely on dynamic shadow or none" (trees'
  and stones' `SHADOW_ALPHA`, `isometrica/src/shared/gen/`). A building's
  transparency stays runtime only, never baked (`opacity` → shader alpha).
- 2026-12-02 - "fade of buildings should also be dithered" - a building's
  runtime fade becomes the on/off dither, not blended alpha.
- 2026-12-07 - `screenPixels`' look accepted ("its ok"), then refined:
  shading and dither per texel at every zoom, "for consistency and
  simplicity" - zoomed out a pixel shows its texels' average (05b, mip
  levels; MSAA skipped until the z-buffer change, B11).
- 2026-12-07 - A standard deferred 3D pipeline, able to draw meshes later and
  not locked to the iso projection (iso is the camera and the pictures):
  sprites are depth impostors (albedo, world normal, per-texel depth), their
  game objects get 3D bounds - culling, the sun's shadow map from proxies.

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

None. Multiplayer plans an engine core (its M1, no code).

## Next step

The owner tries 05b on the preview (R6: `?engine=screenPixels,mipSprites,
texelLight`, zoom < 1); a G run; then zoomed out on by default, then P3.

## GPU questions queued

- P2 (R5, R6): z0667, z05, z0333 frame and GPU ms - base, sP, +mip, +texel.

## Run log

- 2026-12-01/02 - setup, step 01; caught up; steps 02-04 (R2-R4); G re-ranked.
- 2026-12-07 - step 05 (R5): screenPixels behind a flag; the owner: look ok.
- 2026-12-07 - step 05b (R6): mip levels, the dither's average; owner's preview.
