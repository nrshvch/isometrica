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
- 2026-12-02 - The cars sound their own: an engine each (petrol for light
  cars; a small diesel for vans, a big one for buses and lorries), in
  stereo, heard zoomed in, almost none zoomed out; a horn now and then, a
  long one in a jam. The town's hum loses its horns and is the sky's:
  louder zoomed out, quieter in (done: skyline, soundman HUM_IN).

## Next step

Rounds 08 (engines: A Farnell's, B pulses through pipes, C grains of gas)
and 09 (horns: A the hum's, B a machine) wait for the owner's verdicts.
Then finish the picks: the engine model in `src/shared/gen/` run live in
an AudioWorklet (and in node for the lab), a voice a car near the middle
(at most eight), its gearbox from the car's speed (round 08 `engines.mjs`
Gearbox, `render.mjs` the scene); the horns through soundman's `horns()`,
un-quieted. Also waiting: the owner hears the fire in the game (V8: how
loud against the hum, FIRE_LOUD; a building's size beyond its windows);
then S2's rest (things falling in), S1's beds.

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
