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
- 2026-12-02 - The owner: the beds go by the zoom as the fire does (done:
  one voice for the places and the town's hum); birds only over the green,
  the open north only wind, the desert some wind and silence.
- 2026-12-02 (V9) - The wind of the north and the desert is round 08's C,
  fitted to a real one, plain; its gusts scattered live.

## Next step

The owner's verdict on round 09 (the farms' animals calling, S5). Then
the pick into `shared/gen` and the game (`client/herds` inView). Before it,
the owner hears in the game: the north's and the desert's wind (V9), the
beds by the zoom (quieter at the usual zoom than before: about 4-6 dB),
the fire against the hum (FIRE_LOUD). Then S2's rest (things falling in);
S1's beds remade near; S4's wind by the weather.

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

- 2026-12-01 - setup (skill, state, style, tools); rounds 00-06 (the fire,
  the space, distance); V1-V6: the crackle, `fire.js`; V7: distance live.
- 2026-12-02 - Round 07; V8: the fire growing (fire.js ways, fireBlend).
- 2026-12-02 - The owner's asks: beds by the zoom, birds by the climate (in
  the game; `sound:bench`). Round 08 (the wilds' wind, against a real wind;
  scatter takes stereo one-shots, `repeat` counts only what stands out).
  V9: C, finished as `shared/gen/wind.js` and soundman wilds (gusts live).
- 2026-12-02 - The owner's ask: live animals on the farms (silent, in the
  game); round 09 (a moo and a bleat: Farnell P29, MiRo, MiRo rough).
