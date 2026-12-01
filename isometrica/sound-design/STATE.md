# Sound design program - state

Read first by `/sound-design` (`.claude/skills/sound-design/SKILL.md`).
Under 60 lines: history goes to the run log, one line a run.

## Decisions (the owner's)

- 2026-12-01 - A round ends with 2-4 options in different directions; the
  owner picks. The agent replicates known good work before guessing.
- 2026-12-01 - Distance is live, from the camera: far and spacious from the
  sky, closer zooming in, none at the closest zoom. Generators make sounds
  dry. A skill in this repo, not a separate agent or repo.
- 2026-12-01 - Burning buildings get a sound (BACKLOG S2), in its own session.
- 2026-12-01 (V1) - Fire: the burning first, as a game's torch or fireplace;
  falls and collapses later. The space is modulated live (Web Audio), not
  made into the sounds. Realism above all, and deep research before options.
- 2026-12-01 (V2, V3) - The fire is round 02 A's crackle; its flame bed down.
  Distance by volume and filters only - no reverb, echoes or wash.

## Next step

The owner's verdict on round 06 (the crackle alone: `rounds/06-crackle`)
and their choice of round 05's distance curves (V5: all good). Then finish
both: the crackle into `src/shared/gen`, played by soundman for burning
buildings (its level by its peaks, how busy by how much burns), and the
distance live for every sound (S1). Then things falling in.

## Research hosts (cloud sessions)

Allowed in the environment since 2026-12-01 (round 02): aspress.co.uk,
mitp-content-server.mit.edu, en.wikibooks.org, www.audiokinetic.com,
blog.audiokinetic.com, dev.epicgames.com, www.fmod.com,
www.gamedeveloper.com, mcdermottlab.mit.edu, arxiv.org,
www.asoundeffect.com, designingsound.org, resonance-audio.github.io,
webaudio.github.io. blog.audiokinetic.com still answers 403 (CloudFront).
GitHub outside this repo is out of the session's scope. More: ask the owner
(the environment's network settings).

## Run log

- 2026-12-01 - setup: the skill, this state, STYLE.md's measured table,
  `tools/` (audition, measure, distance), seed knowledge (spatial, fire,
  the system today), round 00 (fire sketch, three options, not yet judged).
- 2026-12-01 - round 01, a building on fire: three scenes (small bits
  falling; timbers going; no loop, windows). New tools: `scatter.mjs` (beds,
  sway, grains, one-shots as the game will play them), audition's scenes,
  `-parts`, `repeat`, seams measured round the join.
- 2026-12-01 - V1: round 01 rejected (toony, wind). Rounds 02 (fire, the
  burning only, measured against a real fire) and 03 (the space, live Web
  Audio). New tools: `texture.mjs` (likeness to a recording, McDermott &
  Simoncelli's statistics), `live.mjs` (Web Audio in headless Chromium).

- 2026-12-01 - V2: round 02 A's crackle picked, flames heard as wind; the
  textures as water. V3: round 03's spaces heard as caves. Rounds 04 (the
  flames under A's crackle) and 05 (distance: volume and filters only).
- 2026-12-01 - V4: the crackle good in every sample, any noise under it
  not. V5: every distance curve good. Round 06: the crackle alone, with
  light puffs, or flaring.
