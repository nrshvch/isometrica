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
`knowledge/gaps.md` against HEAD; research R0-R5 (`QUESTIONS.md`), R0 first:
what the engine owns, the transport and host contract. Write
`engine/docs/multiplayer.md` (the engine's generic part) and
`isometrica/docs/multiplayer.md` (the world on it, the game's part): options
for every _blocks M1-M5_ question, a recommendation each, the steps for
M1-M5. Then put O1-O4 and O6 to the owner (`decide`), each with its options
and what the program recommends.

## Waiting on the owner

- O1-O8 (`QUESTIONS.md`) - best answered after step 01 lays out the options.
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
