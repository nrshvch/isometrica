---
name: sound-design
description: The sound design program - each run is one round toward a game that sounds real, spacious and of one piece: research how it is done, make options in different directions, the owner picks, the pick is finished into the game. Use on /sound-design, when asked for a new sound, to improve or rework how the game sounds, for spatial or distance sound, or when the owner gives a verdict on a round's options.
---

# Sound design program

One intent: **the game sounds real, spacious and of one piece.** Every sound
made from numbers (never recorded), each in the house style, heard from
where the camera is: far, quiet and dull from the sky, close and full
zoomed all the way in.

This skill is the program. A run is one round: it continues from
`packages/isometrica-view/sound-design/STATE.md`, moves one thing one step, and ends by
making this skill better (§9). How the sound code works is the `sound`
skill (`packages/isometrica-view/.claude/skills/sound/`) - read it before touching code;
this one is the process.

## Invocation

`/sound-design [continue | verdict <round> <pick and notes> | review | <idea>]`

- nothing or `continue` - the next step in STATE.md.
- `verdict` - the owner heard a round: record it (LEDGER), then finish the
  pick or make the next round from it.
- `review` - measure every sound again, re-read `knowledge/`, re-rank the
  backlog, tidy STYLE.md.
- anything else - an idea or a request: into BACKLOG.md, then a round on it.

## 1. Constraints (the owner's - don't relitigate)

- **The owner's ears decide; the agent cannot hear.** A round never ends with
  one answer: it ends with **2-4 options, each a different direction or
  approach**, not small variations of one. Each has one line on what to
  listen for. The owner picks, mixes ("B's roar with C's gusts") or rejects.
- **Replicate the best known work before inventing.** Every new sound or
  technique starts from research (§3): how sound designers, game audio
  teams and the procedural-audio literature do it. An option is a faithful
  replication adapted to the house style, and says whose. Where nothing is
  found, the option says it is a guess.
- **Distance is applied live, not baked in.** Generators make sounds dry and
  close; the game puts them at a distance from the camera every frame: from
  the sky quieter and duller (the air takes the highs first), closer as it
  zooms in, and at the closest zoom no distance at all - by volume and
  filters only, no reverb or echoes (V3: the city is open). Every sound the
  game plays goes through it.
- One house style (`STYLE.md`): new sounds sit in it, measured, not guessed.
- The sound skill's "Must hold" holds: deterministic, seamless loops,
  pictures first, nothing before the first tap.
- Rounds in the program's folder; nothing reaches `src/` or the lab until the
  owner has picked it.

## 2. A round

1. Read STATE.md and only what the step needs (`knowledge/` by Grep).
2. **Research** (§3), unless `knowledge/` already covers it.
3. **Options** - `rounds/NN-slug/options.mjs`, format in `round.md`. 2-4
   directions; each names the technique it replicates.
4. **Audition** - `npm run sound:audition -w isometrica-view -- sound-design/rounds/NN-slug`
   renders every option dry-near and through the distance model (a loop:
   held far, swept in, held near; a one-shot: near and far; a scene - a
   bed and one-shots, scattered as the game will - a minute held far,
   swept in, held near, and its one-shots on their own) into
   `rounds/NN-slug/out/` and prints one table of measures.
   A sound that copies a real one (fire, rain, wind) is measured against a
   recording of it (`npm run sound:texture -w isometrica-view -- ref.wav
made.wav`): McDermott & Simoncelli's statistics. A diagnostic, not a
   gate - it finds what is wrong (a bed with no peaks, slow swells, a
   crackle at a pitch), but V2 heard the closest by it (18.6) as a river
   and picked one at 13. A tonal sound (a siren, a horn) has its pitch
   tracked through each option (`tools/pitch.mjs`): does it go where the
   research says.
5. **Check against STYLE.md** - loudness, balance, width, seam within the
   house ranges, or the difference argued in OPTIONS.md. A seam (a loop's,
   as made) over 3 is a click; a scene's `repeat` over 0.1, a standout moment coming round with
   its loop: fix them before the owner hears it.
6. **Present** - `rounds/NN-slug/OPTIONS.md` (format in `round.md`); send
   the .wav files to the owner (SendUserFile in a cloud session; else their
   paths), with the table and one line each. Then stop and wait.
7. On the **verdict**: a LEDGER entry (what was picked, why, what the owner
   said). Then either another round from the pick, or **finish** (§4).
8. Commit and push to the session's branch (the .wav files stay out).
9. Retro (§9). STATE.md: the next step, one run-log line.

## 3. Learning

Read `findings.md` (this folder) first - what the rounds have taught about
making sounds, verdict by verdict. Grep `packages/isometrica-view/sound-design/knowledge/`
next - nothing is researched twice.
Then, for what is missing:

- Procedural audio: Farnell's _Designing Sound_ (its Practicals - fire,
  rain, wind, water, engines, birds...), the procedural-audio literature,
  SIGGRAPH sound papers (e.g. Chadwick & James, fire).
- Game audio practice: Audiokinetic (Wwise) and FMOD docs and blogs,
  Unreal's and Unity's audio docs, GDC audio talks, Game Developer (ex
  Gamasutra) audio postmortems, A Sound Effect and Designing Sound
  interviews - especially top-down, strategy and city builders.
- Acoustics and psychoacoustics: distance cues, air absorption (ISO
  9613-1), reverberation, masking, loudness (LUFS, EBU R128).
- Web Audio: the spec, its nodes' costs, mobile Safari.

Notes are short, with sources, each marked _sourced_ (the cited page says
it), _inferred_ (general knowledge, not checked) or _heard_ (the owner's
verdict). Some hosts are blocked in the cloud sessions: STATE.md keeps the
list; note what could not be read and read it when it can.

## 4. Finishing a pick

Only what the owner picked, and as picked:

- The generator into `packages/isometrica/src/shared/gen/` (its own file, or `sounds.js` for a
  small one), named in the list so `gensounds`, the lab and the game make it.
- Into the game through `packages/isometrica-view/src/audio/soundman.js` and the distance model.
- The lab's sounds page plays it; a bench plays it in place where there is
  one (fire, explosion...).
- The `sound` skill updated (making.md, in-game.md) in the same commit, and
  STYLE.md's table gets its row (`npm run sound:measure -w isometrica-view`).
- lint, format:check and the checks of the code touched; for the game's
  code, `sound:bench` was the check (the 2D fire bench headless; deleted
  with the 2D view in go3d step 08 - until the game plays sound on 3D
  again, the round's own tools): the voices' gain and low-pass at each zoom, the places in
  each zone of the climate, no page errors. What only the game plays (the
  cars) is looked at in a game's build headless; a cloud container paints
  too slowly for `Soundman#painted` ever to be true there: the check sets
  it and the maker's `clear` to true (findings, Live).

## 5. The distance model

The game's `packages/isometrica-view/src/audio/distance.js` is the model (V7: round 05's
B): gain and a low-pass, from `d` 0 (closest zoom) to 1 (the sky), no
reverb (V3). `tools/distance.mjs` renders the same curve offline from it.
Why each: `knowledge/spatial.md`. A change to the model is a round; once
picked, into distance.js and spatial.md together.

## 6. Style

`STYLE.md` is the house style: in words (what the game sounds like) and in
numbers (ranges per kind of sound, from `sound:measure`). A pick that moves
the style updates it; a sound out of its ranges is argued or fixed.

## 7. Backlog and priorities

`BACKLOG.md`: ideas and requests, ranked by what the player hears most
(how often × how much it is missing). The owner's requests go first. Each
item: what, why, research needed, size.

## 8. Token discipline

- One script per question: `sound:audition` (render + measures),
  `sound:measure` (every sound in the game). Never read samples or wavs.
- Find with Grep; the big generator files in ranges.
- Research by search and fetched pages, summarised into `knowledge/` once.
- A round is presented in OPTIONS.md and a short chat message, not prose.

## 9. Retro - making this skill better

Every run ends here.

- What cost the most tokens or turns? Script it.
- Send the owner mp3 copies (`ffmpeg -b:a 256k`): a minute's wav is 10 MB.
- Look at a render before sending it: `ffmpeg -lavfi showspectrumpic`
  pictures (Read them), rms over time, a model's peaks against its notes -
  gears changing, a knock's band, a zoom's handover, a pitch off by 2x.
- Before building, measure the real thing (a recording's statistics) and
  what is wrong with the last round against it: V1 was "toony" because
  nothing was measured against reality.
- What did the owner's verdict teach about their taste? Into STYLE.md
  (_heard_), so the next round's options are closer.
- What did the research teach? Into `knowledge/`. What did a verdict teach
  about how a sound is made (what is heard as what)? Into `findings.md`.
- Which rule here was missing, wrong or ignored? Fix it here or in round.md.
- Prune: this skill under ~200 lines, STATE.md under 60.

## 10. Where things are

`packages/isometrica-view/sound-design/`:

- `STATE.md` - decisions, the next step, blocked hosts, the run log.
- `STYLE.md` - the house style and the measured table.
- `BACKLOG.md`, `LEDGER.md` (verdicts, `V<n>`), `knowledge/`.
- `rounds/NN-slug/` - `options.mjs`, `OPTIONS.md`, `out/` (not committed).
- `tools/` - `audition.mjs`, `measure.mjs`, `distance.mjs`, `scatter.mjs`
  (beds and one-shots as the game will play them live), `texture.mjs`
  (likeness to a real recording), `pitch.mjs` (a tone's pitch through
  each option), `live.mjs` (Web Audio rendered in a browser), `bench.mjs`
  (the game's sound on the fire bench, headless).
- `round.md` (this folder) - the formats; `findings.md` - what the rounds
  taught about making sounds.
