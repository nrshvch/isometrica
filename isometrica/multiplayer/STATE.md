# Multiplayer - state

Read first by `/multiplayer` (the root skill `multiplayer`). Under 60 lines:
history is the run log, a line a run. The owner's intent is `INTENT.md`, the
milestones `ROADMAP.md`, what is open `QUESTIONS.md`.

## In progress

Nobody. (A run writes here its step, its branch and the date, pushed before
it starts work, and clears it when it ends.)

## Seen

Seen at: `ef71777` (2026-12-01) - the code the program last caught up with.
Watches: `engine/engine`, `engine/docs/world.md`, `shared`, `isometrica/src`,
`isometrica/.claude/skills`, `isometrica/docs/world.md`, `city-sim/src`,
`city-sim/worker`, `city-sim/.claude/skills`, `city-sim/docs/multiplayer.md`,
`food-rider/src`.

## Now

M0 - the design - not started. The program is set up; no code of it yet.

## Next step

**01 - bearings and the design drafts** (M0). No code. Check
`knowledge/gaps.md` against HEAD; research the _blocks M1-M5_ R questions
(`QUESTIONS.md`), R0 first - what the engine owns, the transport and host
contract - then R9 (a world instance) and R10 (borders), as the owner's O1
and O4 answers lean on them. Write `engine/docs/multiplayer.md` (the
engine's generic part) and `isometrica/docs/multiplayer.md` (the world on
it, the game's part): options, a recommendation each, the steps for M1-M5.
Then put O3, O6 and O9 to the owner (`decide`) with the program's
recommendation.

## Waiting on the owner

- Open: O3, O6, O9 (block M1-M5), O2's remainder, O5, O7, O8. Decided
  2026-12-01: O1, O2, O4 (INTENT.md).
- This branch merged to main, so that a fresh session finds the program.

## Run log

- 2026-12-01 - setup: the intent taken in and checked against the code
  (`knowledge/gaps.md`), the program written (skill, state, roadmap,
  questions, `knowledge/approach.md` - why this way, and engine-perf
  reviewed). The environment's setup script now runs `npm ci`. No code.
- 2026-12-01 - setup, the owner's layering: the engine owns the generic
  multiplayer, transport-agnostic; isometrica builds its world on it. INTENT
  decision; ROADMAP M1 the engine's core (M2-M10 after it); R0; gaps.
- 2026-12-01 - setup, back from a vacation: every run catches up with the
  code before it works (skill, Coming back to it); notes and this state say
  where they looked (`Read at`/`Seen at`, `Watches`); status shows Freshness.
- 2026-12-01 - setup, the owner on O1, O2, O4: worlds pluggable per game
  (shared or a game's own), multiplayer first with an offline single city on
  a worker, nothing inside another city's borders. INTENT; M2, M4, M5's
  "done when" follow; new O9, R9 (a world instance), R10 (borders).
