# Multiplayer - state

Read first by `/multiplayer` (the root skill `multiplayer`). Under 60 lines:
history is the run log, a line a run. The owner's intent is `INTENT.md`, the
milestones `ROADMAP.md`, what is open `QUESTIONS.md`.

## In progress

Nobody. (A run writes here its step, its branch and the date, pushed before
it starts work, and clears it when it ends.)

## Seen

Seen at: `9622889` (2026-12-01) - the code the program last caught up with.
Watches: `engine/engine`, `packages/engine/docs/world.md`, `shared`, `packages/world-sync`, `packages/isometrica/src`,
`packages/isometrica/.claude/skills`, `packages/isometrica/docs/world.md`, `apps/city-sim/src`,
`apps/city-sim/worker`, `apps/city-sim/.claude/skills`, `apps/city-sim/docs/multiplayer.md`,
`food-rider/src`.

## Now

M0 - the design - not started. The program is set up; no code of it yet.

## Next step

**01 - bearings and the design drafts** (M0). No code. Check
`knowledge/gaps.md` against HEAD; research the _blocks M1-M5_ R questions
(`QUESTIONS.md`): R0 first - what the engine owns, the transport and host
contract - then R9 (a world instance), R10 (borders) and R7 (Cloudflare), on
which the owner's answers lean. Write `packages/engine/docs/multiplayer.md` (the
engine's generic part) and `packages/isometrica/docs/multiplayer.md` (the world on
it, the game's part): options, a recommendation each, the steps for M1-M5.
Then ask the owner to look over the designs, and R10's migration mechanism
if it changes how the game plays.

The generic part's package is `packages/world-sync` since 2026-12-30 (the
owner's word; the skill says so): its design goes there, not to the engine's.

## Waiting on the owner

- No owner question blocks M1-M5: O1-O4, O6, O9 decided (INTENT.md). Open,
  not blocking: O5, O7, O8.
- This branch merged to main, so that a fresh session finds the program.

## Run log

- 2026-12-01 - setup (one session, branch `claude/lucid-noether-3mfucw-2`,
  its pull request to main): the intent checked against the code (`knowledge/gaps.md`) and
  the program written - skill, state, roadmap, questions, `approach.md`
  (engine-perf as the example). The owner's layering (the engine owns the
  generic, transport-agnostic part); every run catching up first, the
  program reviewing on its own (Advice); O1-O4, O6, O9 decided, so M2, M4,
  M5, M7 follow, M11 sketched, R7, R9, R10 for the program; what is built
  outside the borders nobody's at once, earning nothing. The
  environment's setup script runs `npm ci`. No code of the world changed.
- 2026-12-01 - rebased on main (`78b2fa6`): caught up - the engine is plain
  ES modules from source (engine-perf's step 01), so the notes on how it is
  built were wrong and are fixed; `Seen` moved to `9622889`.
