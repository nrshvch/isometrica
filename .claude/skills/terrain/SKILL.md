---
name: terrain
description: The terrain program - each run is one round toward a world shaped like the real one, still in tiles - continents, archipelagos, plains, hills and mountains, cliffs, the poles' ice - researched, measured, reviewed and approved by the owner before it reaches the game. Use on /terrain, when asked about terrain or landscape generation, continents, islands, mountains, cliffs, slopes or height steps, 3D terrain, or when the owner gives a verdict on a round's options. `/terrain status` is read-only.
---

# Terrain program

One intent: **a world as varied and believable as the real one, still in
tiles.** Continents and archipelagos, plains, hills and mountains, cliffs
where the land breaks, the poles' ice - each part of the world looking
different, as any part of the real world does.

This skill is the process. A run continues from `packages/isometrica/terrain/STATE.md`,
moves one thing one step, and ends by making this skill better (§9). The
direction is `packages/isometrica/terrain/CONCEPT.md`; how the ground works today is
`knowledge/current.md` there and the `generators` skill (ground.md).

## Invocation

`/terrain [continue | status | verdict <round> <pick and notes> | review | <idea>]`

- nothing or `continue` - the next step in STATE.md.
- `status` - read-only: STATE.md's next step and decisions, the open
  questions in CONCEPT.md, in a few lines.
- `verdict` - the owner looked at a round: a LEDGER entry, then finish the
  pick or make the next round from it.
- `review` - measure the game and the last picks again, re-read
  `knowledge/`, re-rank BACKLOG, prune CONCEPT.md.
- anything else - an idea or a request: into BACKLOG.md, then a round on it.

## 1. Constraints (the owner's - don't relitigate)

- **The owner's eyes decide.** A round ends with **2-4 options in
  different directions** (not small variations of one), each a picture and
  its numbers, each with one line on what to look at. The owner picks,
  mixes or rejects. Nothing reaches `src/` until picked.
- **Research before inventing.** Every technique starts from how it is done
  (§3): the literature, the games that did it. An option says whose it
  replicates, or that it is a guess.
- **Measured, looked at, reviewed.** Every option goes through
  `terrain:measure` and the reviewer (§4) before the owner sees it. No
  tuning of noise by eye alone: say what the numbers should be, then hit them.
- **A general solution.** Not tied to a game: the generator and the
  height model are generic `shared/` libraries (a seed and parameters
  in, heights and cliffs out); isometrica is the first application, its
  climate and tiles the integration. Nothing of a game in either.
- **Designed and playtested before the owner sees it.** Every option and
  every design (a model, its rules, a concept) passes the
  `terrain-reviewer` (§4) first; the owner gets what survived it.
- **Concepts before code.** The design phase ends in concept sheets,
  the agents' stand-in for concept art: a picture made from data (a world
  map, a cross-section through a cliff and its transitional slopes, a
  tile mock-up at the game's zoom) and a paragraph of the idea. The owner
  approves the concept; then it is implemented. The only art made by hand
  in code is what the tiles need (cliff faces).
- **Still tiles.** Whatever the ground becomes, it is a grid of tiles a
  player builds on; the look stays the game's pixel art.
- **Heights on demand.** The world is 65,536 tiles a side and never
  generated whole: any grid point's height is worked out where it is asked
  (`core/terrain` calcZ), from at most a small macro map made once.
- **Flexible model, constrained rules.** The height model may allow what
  looks wrong (wells, needles); rules on top forbid it (e.g. no pit deeper
  than 3). The rules are numbers the owner sets.
- **No regressions.** Saves and the hand-made starting cities may break
  (accepted: generated towns replace them); nothing else may. A finished
  pick passes the root CLAUDE.md's checks (`perf:check` went with the 2D
  view in go3d step 08) and the checks of what it touches.
- Rounds live in `packages/isometrica/terrain/`; demos go to lab pages.

## 2. A round

1. Read STATE.md and only what the step needs (`knowledge/` by Grep).
2. **Research** (§3) unless `knowledge/` covers it.
3. **Options** - `rounds/NN-slug/`: a source module per option
   (`a.mjs`, `b.mjs`..., default export `{ height(x, y) }`, format in
   `round.md`), small and deterministic. A track that is not a height
   field (cliff drawing, 3D ground) makes pictures its own way, says how in
   OPTIONS.md, and still gives numbers.
4. **Measure and see** - relief is judged in the game's proportions
   (`node terrain/tools/iso.mjs --source ... --at x,y`), never from a
   top-down window alone (findings, round 01). Measure: `npm run terrain:measure -w isometrica -- --source
terrain/rounds/NN-slug/a.mjs --out terrain/out/NN-a` for each, and the
   game's (`--out terrain/out/game`) to compare: world and window
   pictures, one table. Check against the targets in CONCEPT.md.
5. **Review and playtest** (§4) - the `terrain-reviewer`, fresh
   context. Nothing reaches the owner rated under 4 on believable and
   varied: fix and review again, up to three times, then present what
   stands with the verdict as it is, in OPTIONS.md. A source that matters
   is blocked: ask the owner to allow its host with update_environment (a
   button they press; they do) rather than lean on snippets.
6. **Present** - `rounds/NN-slug/OPTIONS.md` (format in `round.md`); send
   the owner the pictures (SendUserFile, one card a round: a contact sheet
   when there are many - `ffmpeg`/pngjs tile them), the table, one line
   each. Then stop and wait.
7. On the **verdict**: LEDGER entry; another round, or **finish** (§5).
8. Commit and push to the session's branch (`terrain/out/` is not committed;
   a picture the owner picked is copied into the round folder, small).
9. Retro (§9). STATE.md: the next step, one run-log line.

## 3. Learning

`findings.md` first (what rounds taught), then Grep `knowledge/` -
nothing is researched twice. For what is missing, the `terrain-researcher`
agent: it reads pages in its own context and writes one note into
`knowledge/`, returning a few lines - the page dumps never reach the main
session. One agent per question, several in one turn when independent.
Where to look:

- World shape: plate tectonics generators (Viitanen; Cortial et al.
  "Procedural Tectonic Planets"), Red Blob Games (mapgen2/4), Amit Patel's
  noise pages, domain warping (Quilez), Martin O'Leary's "Generating
  fantasy maps", erosion (stream power, Cordonnier et al.; hydraulic
  erosion), Dwarf Fortress / Azgaar's world generators.
- The real Earth's statistics: land share, hypsometry, landmass and island
  size laws (Korcak), coast fractal dimension, mountain belts.
- Tiled terrain in games: Transport Tycoon/OpenTTD (slopes, foundations),
  Locomotion, RollerCoaster Tycoon/OpenRCT2 (per-tile corners, walls),
  SimCity 2000/4, Factorio's cliffs, Cities: Skylines, Timberborn, Dwarf
  Fortress.
- 3D terrain under pixel art: heightfield meshes in deferred renderers,
  isometric 3D-to-pixel pipelines (t3ssel8r, Dead Cells' 3D-to-2D),
  clipmaps/CDLOD.

Notes short, with sources, each claim marked _sourced_, _inferred_ (not
checked) or _seen_ (the owner's verdict). Blocked hosts: STATE.md keeps them.

## 4. Review - the designer who playtests

Run it on Fable (`model: "fable"`) at the gate before the owner and for
design reviews (at its usage limit, on the session's model, said in
OPTIONS.md) - judgment is where quality is won; researchers stay on
their own model. Measure real places first (`tools/real.mjs`) so it
judges against the Earth, not taste.

`terrain-reviewer` (`.claude/agents/`) is a game designer of tiled
worlds, with a fresh context: it never saw the making, so it sees what the
owner will. It does not only look - it **tests**: runs `terrain:measure`
on windows and seeds of its own choosing, zooms into what looks wrong,
tries the rules on the worst cases (a pit, a needle, a cliff by a coast),
asks where a city, a railway, a harbour would go. Give it the round's
question, the option sources, the picture and measures paths. It returns
a verdict per option (rubric in `round.md`) and the one fix that matters
most. It reviews designs the same way (CONCEPT.md changes, the height
model and its rules: what a player can do with them, what breaks), and at
a finish the diff (regressions, rules, perf). It is not the owner: its
"no" makes the lead fix or argue, its "yes" is not a pick. Skip it only
for a sketch the owner asked to see raw.

## 5. Finishing a pick

Only what the owner picked, as picked, in steps that each leave the game
working:

- Into `core/terrain` (and what reads heights: surface, roads, foundations,
  citygen, traffic, the client's ground) - generic parts as `shared/`
  libraries with tests and a bench (root CLAUDE.md). The heights themselves
  are `packages/terragen`, pinned by hash: its `CLAUDE.md` says what to
  write anew when the world is meant to change (the pins, `map:world`, the
  ground's fixtures, the pictures).
- A lab page shows it (skill `lab`); the owner sees it in the game before
  it is called done.
- `test:core`, `test:cities`, `test:traffic`, `test:3d`, `test:play3d`,
  lint, format (`perf:check` and `world:fingerprint` were 2D's, deleted
  in go3d step 08).
- The `generators` skill (ground.md), `knowledge/current.md` and
  CONCEPT.md updated in the same commit.

## 6. Tracks

CONCEPT.md holds them; one round moves one track. Today: **A** world shape
(continents, archipelagos, relief regions), **B** height model (2-step
slopes, cliffs, constraints, visibility), **C** 3D ground (parked: when
the sprite ground gets costly, weigh 3D against it - CONCEPT.md),
**D** the poles (ice sheet, icebergs,
grey rock) - after A and B.

## 7. Backlog

`BACKLOG.md`: ideas and requests, the owner's first, then by what the
player sees most. Each: what, why, track, research needed, size.

## 8. Token discipline

- One script per question: `terrain:measure` (pictures + numbers). Read
  the pictures it writes (small ones: `--px 512`), never dump heights.
- Research and review in agents (§3, §4); their answers short.
- The big ground files (`shared/gen/terrain.js` 58 KB, `client/terrain.js`)
  in ranges round a Grep.
- A round is OPTIONS.md and a short chat message, not prose.

## 9. Retro

Every run ends here: what cost the most turns (script it); what the
verdict taught about the owner's taste (CONCEPT.md, _seen_); what the
research taught (`knowledge/`), what a round taught about making terrain
(`findings.md`); which rule here was missing or wrong (fix it). Prune:
this skill under ~200 lines, STATE.md under 60.

## 10. Where things are

`packages/terragen/`: the generator in the game;
`packages/isometrica/src/land` puts the world on it.
`packages/isometrica/terrain/`: `STATE.md` (decisions, next step, run log),
`CONCEPT.md` (the direction, tracks, targets, open questions),
`BACKLOG.md`, `LEDGER.md` (verdicts `V<n>`), `round.md` (formats, the
review rubric), `findings.md`, `knowledge/`, `rounds/NN-slug/`,
`tools/measure.mjs` (maps and numbers), `tools/real.mjs` (a real place
as a source: the ground truth), `tools/shape.mjs` (the height model's
shaping pass), `tools/find.mjs` (a spot per landform), `tools/iso.mjs` (a stretch in
the game's isometric proportions: the concept sheets; with `--water 1
--streams 1` it prints the courses' measures - rising links, filled
ground, in a crease), `tools/startwater.mjs` (how far starts and land
are from water), `tools/relief.mjs` (a map of relief classes and
their shares per continent: how mountainous the world is), `out/` (not committed).
