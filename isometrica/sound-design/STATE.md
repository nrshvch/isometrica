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
- 2026-12-01 (V6) - The fire is its crackle alone (round 06 A), finished.
- 2026-12-01 (V7) - Distance is round 05's B, live
  (`src/client/audio/distance.js`); burning buildings crackle in the game.

## Next step

The fire is heard in the game and the distance is live (V7). Next: the
owner hears it in the game or on the fire bench (zoom and sound in its
bar) - how loud a fire is against the hum (FIRE_LOUD, soundman), and the
crackle from the sky (-28 dB: it is mostly highs). Then S2's rest: busier
as more burns, things falling in; then S1's beds.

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

- 2026-12-01 - setup: the skill, this state, STYLE.md, `tools/`, seed
  knowledge, round 00. Round 01 (a building on fire, scenes; `scatter.mjs`).
- 2026-12-01 - V1: round 01 rejected (toony). Rounds 02 (fire against a
  real one; `texture.mjs`) and 03 (the space live; `live.mjs`).
- 2026-12-01 - V2, V3: 02 A's crackle; spaces heard as caves. Rounds 04
  (flames under it) and 05 (distance by volume and filters).
- 2026-12-01 - V4, V5: the crackle alone; every curve good. Round 06. V6:
  06 A finished into `src/shared/gen/fire.js`; `findings.md`.
- 2026-12-01 - V7: round 05's B picked; finished live
  (`client/audio/distance.js`) for fires, blasts, bells, horns; burning
  buildings crackle (soundman fires, Blaze#burns), the fire bench hears them.
