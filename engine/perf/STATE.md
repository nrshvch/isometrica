# Engine performance program - state

Read first by `/engine-perf`. Under 60 lines; history in the run log.

## Decisions (the owner's)

- 2026-11-30 - Steps run as subagents of the orchestrating session, handing
  off through `steps/NN-slug/BRIEF.md` and `REPORT.md`.
- 2026-11-30 - The GPU script commits its run folder and pushes it to the
  current branch itself (`--no-push` to skip).
- 2026-11-30 - The engine may take over a generic WebGL2 core (today
  isometrica's `client/glview.js`), its lighting plugged in as passes.
- 2026-11-30 - Zoom ≥1 stays pixel-exact. Zoomed out, the picture may differ
  in pixels as long as it looks as good.
- 2026-11-30 - r.js goes: the engine's packages become plain ES modules.
- 2026-12-01 - No run until `claude/lucid-noether-3mfucw-2` was on main
  (merged 2026-12-02); only knowledge and the skill went to main before it.
- 2026-12-02 - Direction, the owner's words: "we should leverage webgl and
  i'm not really sure if we need depth sorting anymore - maybe i'm wrong."
  The order of work is the program's call. Tested, not assumed (B11).
- 2026-12-02 - Baked shadows in pictures go: "baked shadows should go away
  and can be dropped, we only today rely on dynamic shadow or none" (trees'
  and stones' `SHADOW_ALPHA`, `isometrica/src/shared/gen/`). A building's
  transparency stays runtime only, never baked (`opacity` → shader alpha).
- 2026-12-02 - "fade of buildings should also be dithered" - a building's
  runtime fade becomes the on/off dither, not blended alpha.
- 2026-12-07 - `screenPixels`' look accepted: "smoothing is gone, but its not
  necessarily bad. the cloud dithering is still crisp. its ok."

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

`screenPixels` on by default once G times it (R5, look accepted); then B13
(P1: the town's sources ask less, default-on) or P3 (the GL core).

## GPU questions queued

- P2 (R5): z0667, z05, z0333, z025 sustained and GPU ms, base vs screenPixels.

## Run log

- 2026-12-01 - setup, first run: P1-P3, step 01; paused for the world branch.
- 2026-12-02 - caught up; steps 02-04 (R2-R4); G re-ranked P2, P3; P1 flags in.
- 2026-12-07 - step 05 (R5): screenPixels behind a flag; the owner: look ok.
