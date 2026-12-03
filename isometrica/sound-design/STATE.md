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
- 2026-12-02 - The beds go by the zoom as the fire does (one voice for the
  places and the town's hum); birds only over the green, the open north
  only wind, the desert some wind and silence. But the hum is the sky's:
  as dull, not quieter, from the sky; -9 dB zoomed in (HUM_IN).
- 2026-12-02 (V9, V10) - The north's and the desert's wind is round 08's
  C, plain, gusts live; the farms' animals call with round 09's C, for
  now (heard as synths, C the closest).
- 2026-12-02 (V11, V12) - The cars sound their own, heard zoomed in,
  almost none out: an engine each, live (round 10's C, `motors.js`) and
  horns (round 11's A, `horns.js`). The hum has no horns.
- 2026-12-03 (V13) - What moves bends after it is made, twice real: the
  distance model's (distance.js BEND, round 12's C), not a generator's.

## Next step

The owner hears in the game: the cars (S6: engines against the hum,
MOTOR_LOUD; the engines pull away over 2.5-4.5 s, the cars in about one;
the bend), the farms' animals (V10; S5's rest if they ask), the north's
and the desert's wind (V9), the fire against the hum (FIRE_LOUD). Then
S2's rest (things falling in); S1's beds near; S4's wind by weather.

## Research hosts (cloud sessions)

Allowed in the environment since 2026-12-01 (round 02): aspress.co.uk,
mitp-content-server.mit.edu, en.wikibooks.org, www.audiokinetic.com,
blog.audiokinetic.com, dev.epicgames.com, www.fmod.com,
www.gamedeveloper.com, mcdermottlab.mit.edu, arxiv.org,
www.asoundeffect.com, designingsound.org, resonance-audio.github.io,
webaudio.github.io. blog.audiokinetic.com still answers 403 (CloudFront);
sccode.org does not resolve (round 10). Not allowed: Wikimedia Commons
(recordings, round 09). GitHub outside this repo is out of scope. More:
ask the owner (the environment's network).

## Run log

- 2026-12-01 - setup; rounds 00-06 (the fire, the space, distance); V1-V6:
  the crackle, `fire.js`; V7: distance live.
- 2026-12-02 - Round 07; V8: the fire growing (fire.js ways, fireBlend).
- 2026-12-02 - Beds by the zoom, birds by the climate; round 08, V9: the
  wilds' wind (`wind.js`); round 09, V10: the animals (`calls.js`).
- 2026-12-02/03 - The cars: the hum without horns, the sky's; rounds 10
  (engines), 11 (horns) - V11 C, V12 A: `motors.js` (a worklet a car),
  `horns.js`; round 12 (the bend, a delay a voice) - V13 C. Merged with
  rounds 08-09, renumbered after them.
