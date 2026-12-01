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
- 2026-12-01 (V6, V7) - The fire is its crackle alone when small (round 06
  A), grown and roaring when big (round 07 C), following the fire's state,
  never a clock; the owner wires it into the game.

## Next step

The fire is finished (V7): `src/shared/gen/fire.js` ways 0-3 (one window
to a church) and `fireBlend(windows)`; the owner wires it into the game.
Open: round 05's distance curve (V5: all good), then S1. Then things
falling in (BACKLOG S2).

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

- 2026-12-01 - setup (the skill, state, style, tools, seed knowledge);
  rounds 00-01 (fire sketch; a building on fire as scenes: `scatter.mjs`,
  `repeat`). V1 rejected 01. Rounds 02 (fire measured against a real one:
  `texture.mjs`) and 03 (space, live: `live.mjs`).
- 2026-12-01 - V2: 02 A's crackle; V3: 03's spaces caves. Rounds 04 (the
  flames under the crackle), 05 (distance: volume and filters).
- 2026-12-01 - V4: the crackle, no noise under it; V5: every distance curve
  good. Round 06; V6: the crackle alone, finished as `fire.js` (fire/0);
  findings into the skill's `findings.md`.
- 2026-12-01 - The owner: fire/0 is a fireplace, not a church burning down.
  Round 07: the fire growing by windows ablaze - more places, bigger wood,
  bigger wood and a roar.
- 2026-12-01 - V7: round 07 C picked - the crackle grown and a roar under
  it; finished as fire.js's four ways and fireBlend, following the fire at
  any pace.
