# Sound design program - state

Read first by `/sound-design` (`.claude/skills/sound-design/SKILL.md`).
Under 60 lines: history goes to the run log, one line a run.

## Decisions (the owner's)

- 2026-12-01 - A round ends with 2-4 options in different directions; the
  owner picks. The agent replicates known good work before guessing.
- 2026-12-01 - Distance is live, from the camera: far and spacious from the
  sky, closer zooming in, none at the closest zoom. Generators make sounds
  dry. A skill in this repo, not a separate agent or repo.
- 2026-12-01 (V1-V8) - Realism above all, research first. Distance by
  volume and filters only (round 05's B, live: `client/audio/distance.js`).
  The fire is its crackle, grown with a roar by how much burns (`fire.js`).
- 2026-12-02 - The beds go by the zoom as the fire does (one voice);
  birds only over the green, the north only wind, the desert some wind and
  silence. The hum is the sky's: as dull from the sky; -9 dB zoomed in.
- 2026-12-02 (V9, V10) - The wilds' wind is round 08's C, plain, gusts
  live; the animals call with round 09's C (heard as synths, the closest).
- 2026-12-02 (V11, V12) - The cars sound their own, heard zoomed in,
  almost none out: an engine each, live (round 10's C, `motors.js`) and
  horns (round 11's A, `horns.js`). The hum has no horns.
- 2026-12-03 (V13, V14) - What moves bends after it is made, twice real:
  the distance model's (distance.js BEND, round 12's C), not a generator's.
  The police siren is round 13's B, the two-tone horns, bent so too.

## Next step

Round 14's verdict (the far north's whistles, S8). Then the owner hears in
the game: the siren (V14, SIREN_LOUD), the cars (S6,
MOTOR_LOUD; the bend), the
animals (V10), the wind (V9), the fire (FIRE_LOUD). Then S2's rest; S1's
beds near; S4's wind by weather.

## Research hosts (cloud sessions)

Allowed in the environment since 2026-12-01 (round 02): aspress.co.uk,
mitp-content-server.mit.edu, en.wikibooks.org, www.audiokinetic.com,
blog.audiokinetic.com, dev.epicgames.com, www.fmod.com,
www.gamedeveloper.com, mcdermottlab.mit.edu, arxiv.org,
www.asoundeffect.com, designingsound.org, resonance-audio.github.io,
webaudio.github.io. blog.audiokinetic.com still answers 403 (CloudFront);
sccode.org does not resolve (round 10). Not allowed: Wikimedia Commons
(recordings, round 09); en/de.wikipedia.org, www.ojp.gov,
wiki.airraidsirens.net, www.mikrocontroller.net (round 13, siren.md).
Added 2026-12-09 (round 14), not yet read: qmro.qmul.ac.uk,
napier-repository.worktribe.com, core.ac.uk, freesound.org (+cdn). GitHub
outside this repo is out of scope. More: ask the owner.

## Run log

- 2026-12-01/02 - setup; rounds 00-07 (the fire, the space, distance);
  V1-V8: `fire.js`, distance live. Beds by the zoom, birds by the climate;
  round 08, V9 (`wind.js`); round 09, V10: the animals (`calls.js`).
- 2026-12-02/03 - The cars: the hum without horns, the sky's; rounds 10
  (engines), 11 (horns) - V11 C, V12 A: `motors.js` (a worklet a car),
  `horns.js`; round 12 (the bend, a delay a voice) - V13 C. Merged with
  rounds 08-09, renumbered after them.
- 2026-12-02/03 - S7: police called out with a siren; round 13 (siren.md,
  four options), V14: B, `siren.js` (`police/0`), bent as the cars are.
- 2026-12-09 - S8: round 14, the far north's whistles (aeolian tones, 3
  options); research from search summaries (hosts allowed, not fetched).
