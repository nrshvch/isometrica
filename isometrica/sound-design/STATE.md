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

## Next step

The owner's verdict on round 01 (fire, `rounds/01-building-fire`): a LEDGER
entry, then another round or finish it - a live scatterer and sway in
soundman (as `tools/scatter.mjs`), the fire's loudness from how much burns,
and S1's distance chain for the space. Otherwise BACKLOG's top item.

## Blocked hosts (cloud sessions)

Not reachable on 2026-12-01: `mitp-content-server.mit.edu` (Farnell's
companion site), `blog.audiokinetic.com`, `www.fmod.com`,
`www.gamedeveloper.com`, `www.cs.princeton.edu` (proxy 403, and no DNS for
the web-fetch agent). Search results still summarise
them; ask the owner to allow them where a round needs the full text.

## Run log

- 2026-12-01 - setup: the skill, this state, STYLE.md's measured table,
  `tools/` (audition, measure, distance), seed knowledge (spatial, fire,
  the system today), round 00 (fire sketch, three options, not yet judged).
- 2026-12-01 - round 01, a building on fire: three scenes (small bits
  falling; timbers going; no loop, windows). New tools: `scatter.mjs` (beds,
  sway, grains, one-shots as the game will play them), audition's scenes,
  `-parts`, `repeat`, seams measured round the join.
