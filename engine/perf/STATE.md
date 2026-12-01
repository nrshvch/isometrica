# Engine performance program - state

Read first by `/engine-perf`. Under 60 lines; history in the run log.

## Decisions (the owner's)

- 2026-11-30 - Steps run as subagents of the orchestrating session, handing
  off through `steps/NN-slug/BRIEF.md` and `REPORT.md`.
- 2026-11-30 - The GPU script commits its run folder and pushes it to the
  current branch itself (`--no-push` to skip).
- 2026-11-30 - The engine may take over a generic WebGL2 core (today
  isometrica's `client/glview.js`), isometrica's lighting plugging in as
  passes.
- 2026-11-30 - Zoom ≥1 stays pixel-exact. Zoomed out, the picture may differ
  in pixels as long as it looks as good.
- 2026-11-30 - r.js goes: the engine's packages become plain ES modules.
- 2026-12-01 - No run until `claude/lucid-noether-3mfucw-2` is merged into
  main: merging the program's changes and that branch's together would be a
  nightmare. Only the knowledge and the skill go to main before it.
- 2026-12-02 - Direction, the owner's words: "we should leverage webgl and
  i'm not really sure if we need depth sorting anymore - maybe i'm wrong."
  The order of work is the program's call. Tested, not assumed (B11).
- 2026-12-02 - Baked shadows in pictures go: "baked shadows should go away
  and can be dropped, we only today rely on dynamic shadow or none" (trees'
  `SHADOW_ALPHA` 0.12, stones' 0.3 in `isometrica/src/shared/gen/`). A
  building's transparency stays runtime only, never baked (it is today:
  `opacity` → the shader's alpha).
- 2026-12-02 - "fade of buildings should also be dithered" - a building's
  runtime fade becomes the on/off dither, not blended alpha.

## Baseline and targets

C: `baseline.json` (R2). G: `runs/2026-12-01-desktop-118bkp9` (Iris Xe;
`cost-model.md`, end). Targets per drawn frame (G in Chromium):

| scene | term | now | target (priority) |
| --- | --- | --- | --- |
| still-10k | frames/s, wakeups/s; process CPU s/s | 30, 60; 0.23 | 0, 0; ~0 (P1) |
| movers, anim | wakeups/s at 30 fps | 60 (120 at 120 Hz) | 30 (P1) |
| 10k | KB up; cover, z-rej; sprite GPU ms | 330; 2.87, 65%; 1.3 | ∝ changed; opaque ~1.0 (P3) |
| zoom z05, z025 | Mpx shaded; ms | 29.0, 42.1; 10.9, 31 | ~7.6; ~2.5 (P2) |
| big-100k | main ms | 8.9 | ~V-bound (backlog B4) |

## In flight

- 04-idle - `engine-perf` - 2026-12-02. Nothing unmerged; multiplayer plans
  an engine core (its M1, no code).

## Next step

Step 04 - P1: animated sprites change only on a frame change (B8), wake only
when a frame is due (B2), then draw only when something changed (B1).

## GPU questions queued

None. Answered by the first run (`cost-model.md`, end).

## Run log

- 2026-12-01 - setup, first run: P1-P3, step 01; paused for the world branch.
- 2026-12-02 - caught up, steps 02-03 (R2, R3), the owner's G run; re-ranked:
  P2 pixels ∝ screen, P3 the WebGL core.
