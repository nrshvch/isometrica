# Sound design program - state

Read first by `/sound-design` (`.claude/skills/sound-design/SKILL.md`).
Under 60 lines: history goes to the run log, one line a run.

## Decisions (the owner's)

- 2026-12-01 - A round ends with 2-4 options in different directions; the
  owner picks. The agent replicates known good work before guessing.
- 2026-12-01 - Distance is live, from the camera: far and spacious from the
  sky, closer zooming in, none at the closest zoom. Generators make sounds
  dry. A skill in this repo, not a separate agent or repo.
- 2026-12-01 (V1-V3) - Realism above all, deep research before options.
  Distance by volume and filters only - no reverb, echoes or wash.
- 2026-12-01 (V6-V8) - The fire is its crackle, grown with a roar under it
  by how much burns (`fire.js`, `fireBlend`); distance is round 05's B,
  live (`src/client/audio/distance.js`).
- 2026-12-02 (V9, V10) - The cars sound their own, heard zoomed in, almost
  none zoomed out: an engine each, live (round 08's C, `motors.js`) - petrol,
  a small diesel, a big one - and horns (round 09's A, `horns.js`). The
  town's hum loses its horns and is the sky's (soundman HUM_IN).
- 2026-12-03 - What moves bends, after the sound is made: a general
  mechanism in the distance model (distance.js BEND), not in generators.

## Next step

Round 10 (the bend: A real from the camera, B real from the street - in
the game until then - C twice real) waits for the verdict. The owner hears
the cars in the game (S4: engines against the hum,
MOTOR_LOUD; the engines following the cars - they pull away over 2.5-4.5 s,
the cars in about one) and the fire (V8: FIRE_LOUD; a building's size
beyond its windows); then S2's rest (things falling in), S1's beds.

## Research hosts (cloud sessions)

Allowed in the environment since 2026-12-01 (round 02): aspress.co.uk,
mitp-content-server.mit.edu, en.wikibooks.org, www.audiokinetic.com,
blog.audiokinetic.com, dev.epicgames.com, www.fmod.com,
www.gamedeveloper.com, mcdermottlab.mit.edu, arxiv.org,
www.asoundeffect.com, designingsound.org, resonance-audio.github.io,
webaudio.github.io. blog.audiokinetic.com still answers 403 (CloudFront);
sccode.org does not resolve (round 08). GitHub outside this repo is out of
the session's scope. More: ask the owner (the environment's network).

## Run log

- 2026-12-01 - setup; rounds 01-03 (V1: 01 toony; V2, V3: 02 A's crackle,
  spaces heard as caves); rounds 04, 05 (V4, V5); 06 (V6: finished,
  `fire.js`); V7: round 05's B live, burning buildings crackle.
- 2026-12-02 - Round 07 (the fire growing); V8: C, finished as fire.js's
  four ways and fireBlend, in the game: up as it catches, down as it dies.
- 2026-12-02 - Asked: the cars' own engines and horns; the hum without
  horns, the sky's - done (skyline.js, soundman HUM_IN). Research
  (knowledge/vehicles.md); rounds 08 (engines, own render.mjs: drives and
  a street zoomed in from the sky) and 09 (horns).
- 2026-12-02 - V9 (08: C), V10 (09: A) finished: motors.js and a worklet a
  car (the eight nearest the middle), horns.js by kind; checked headless.
- 2026-12-03 - Asked: do the cars bend going by? Hardly; the bend made the
  distance model's (a delay a voice), round 10 out (A/B/C, own bend.mjs).
