# Why a program, and how it is run

Why multiplayer is worked on as a program - a skill and state files, a short
session at a time - what it took from `engine-perf` and from Anthropic's
harness for long-running agents, and when not to use it. Written at setup,
2026-12-01.

## Why

- The work is weeks long and spans every package: the engine's generic
  multiplayer, `shared/` libraries, isometrica's world on them, a server that
  is no game's, and city-sim's screens. One session would run out of context long before the end, and the
  owner does not want one long session.
- The repository has done this already, by hand: isometrica's
  `docs/world.md` went step by step (nine steps, each measured before and
  after), how each works written into the package skills once built, the
  design keeping only what is still to come. The program keeps that and adds
  what lets a fresh session pick it up: state, a roadmap with evidence, open
  questions, and a status that is quick to ask for.

## Back from a vacation

The owner's idea (INTENT.md): the program can be run at any time, so what it
knows may be out of date - like a developer back from a vacation, it keeps
what it knows in mind and looks at the code before trusting it. How:

- Everything the program writes about the code says where it looked: a
  commit with its date (`Read at`, STATE.md `Seen at`) and the paths it
  rests on (`Watches`). Cloud checkouts are shallow and branches may be
  squashed when merged, so the date is the fallback when the commit is not
  in the history.
- The status script turns that into Freshness: per note, the commits on its
  paths since, the files they touched. Cheap enough for every status.
- Every iteration catches up before it works, in proportion to what moved;
  `review` catches up on everything. Status only says a catch-up is due.
- The code wins a disagreement, except over the owner's decisions: those go
  back to the owner.

## From Anthropic's harness for long-running agents

"Effective harnesses for long-running agents" (Anthropic Engineering,
2025-11-26) - _field-reported_, an agent building a web app over many
context windows:

- A progress file and git history read at the start of every session;
  "getting bearings" before new work, and a basic end-to-end check first.
- A fixed list of features, each failing until shown to pass. Agents change
  only whether one passes - "It is unacceptable to remove or edit tests".
- One feature a session. Trying to do too much left work
  "half-implemented and undocumented".
- Failure modes: declaring victory early, leaving the environment broken,
  marking things done without testing them end to end, time lost working out
  how to run the app.

Taken here: STATE.md and the run log; the roadmap's "done when" fixed, only
Status and Evidence changed by a run, done only with a named passing test;
one step a run; bearings first (status, `npm ci` if it is missing - it was
missing in the setup session); end-to-end tests over the real protocol.

## engine-perf, reviewed

The root skill `engine-perf` (main, `2a2afc7`), not run yet. What holds, and
what this program does differently:

- **Holds**: a skill at the root, so any session can call it; the owner's
  decisions written down and not argued again; briefs and reports with word
  limits; scripts instead of chains of tool calls; knowledge kept once, with
  sources and marked measured or inferred; a retro that improves the skill.
- **State has to reach main, and the skill does not say how.** A run commits
  to its session's branch; a fresh session starts from main and finds the
  state as it was before. The setup session showed it: its branch had none of
  `engine-perf`, which was on main only. Here: `npm run multiplayer:status`
  reads every remote branch for program state main does not have, and every
  run ends by telling the owner what to merge (O7 settles how).
- **No read-only status.** Asking "how is it going" can start an iteration.
  Here `status` is a mode of its own and the default for a question; it
  changes nothing.
- **The owner's constraints are inside the skill the retro edits** (its §1).
  Here they are in `INTENT.md`, which a run only adds the owner's own
  decisions to; the retro changes the procedure, in a commit of its own.
- **Two sessions can take the same step.** Here a run writes "In progress"
  into STATE.md and pushes it first, and status shows it from any branch.
- **Knowledge goes stale on branches it never saw.** Its audit of isometrica
  was made at `e47e0d1`; 22 commits of the world's work (the worker, the
  shares, draw lists, rings) were on another branch, so parts of it - "no
  simulation worker" - stop being true once that is merged. Here every
  knowledge note says the commit it was read at, and `review` checks it
  again.
- **A subagent for every step.** That was the owner's choice for engine-perf
  and keeps the orchestrator's context small. Here the session itself is
  fresh every run, so a step is done in it by default; subagents for
  research in parallel, for a build whose reading would flood the session,
  and for an independent review of a diff (the private key and permissions
  most of all).

engine-perf was the owner's example for this program, nothing more: the
program does not change it.

## When not to use it

- A bug, a small change, anything off the roadmap: an ordinary session. If it
  touches the program's ground, say so in the next run's bearings.
- When a step would take longer to brief than to do, do it and write the
  report - the ceremony is for the next session, not for show.
- If the owner wants a milestone done in one long session, the state files
  still record it; the program does not insist on itself.

## The risks of running it this way

- The state files drift from the code. Countered by evidence for every
  "done" and by `review`.
- A skill that improves itself can grow and wander. Countered by size limits
  and by keeping the owner's intent out of its reach.
- Decisions made by the program on research alone can be wrong quietly.
  Each is written into the design with its reasons, for the owner to
  overrule.
