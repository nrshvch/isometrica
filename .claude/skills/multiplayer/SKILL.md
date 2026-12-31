---
name: multiplayer
description: The multiplayer program - many players in one shared isometrica world, each with a profile behind a private link and cities of their own; the generic, transport-agnostic part in packages/world-sync, isometrica's world built on it, any game on that. Use on /multiplayer; when asked how multiplayer or its roadmap is going, where it stands or what is left (status, read-only); or to continue, decide, or review it. State in packages/isometrica/multiplayer/.
---

# The multiplayer program

One goal, the owner's: **many players in one shared isometrica world**, each
a profile behind a private link, owning cities they found and name - built in
layers: **the engine** owns the generic multiplayer and stays abstract, any
transport handed to it; **isometrica** builds its huge world on it; city-sim
and games still to come build on that. The owner's words,
constraints and decisions: `packages/isometrica/multiplayer/INTENT.md`.
Since 2026-12-30 the generic part is a package of its own by the owner's word,
`packages/world-sync` (`docs/restructure/PLAN.md`, Decided by the owner; today
`replica`, `shares`, `interest`, `schedule`): where this program's files give it
to the engine, or put its design in `packages/engine/docs/`, read `world-sync`.
Read it once a run; never argue it again, never edit it except to add a
decision the owner has just given.

A run is short: it answers, or moves the program one step, and leaves the
state for the next fresh session. The files (`packages/isometrica/multiplayer/`):

- `STATE.md` - who is on it now, where it is, the next step, the run log.
- `ROADMAP.md` - milestones M0-M11: outcome, "done when", status, evidence.
- `QUESTIONS.md` - open: O for the owner, R for the program.
- `knowledge/` - what was found, each note with where it last looked.
- `steps/NN-slug/` - `BRIEF.md` and `REPORT.md` of a step.
- The designs, once M0 writes them, a layer each as `docs/world.md` is:
  `packages/engine/docs/multiplayer.md`, `packages/isometrica/docs/multiplayer.md`.

## Coming back to it

Every run comes back after time away - a day or months - with other sessions
and people having moved the code meanwhile. Like a developer back from a
vacation: still knowing the project, but not trusting that it stood still.

- What the program knows is the map to start from; the code is what is true.
  Believe the state enough to know where to look, and look.
- STATE.md `Seen` and every note and design say where they last looked -
  `Read at:` or `Seen at:` a commit (and its date: a shallow or squashed
  history may not have the commit) - and the paths they rest on
  (`Watches:`). `npm run multiplayer:status`, Freshness, lists what moved on
  those paths since.
- Never act on a remembered file:line, behaviour or decision without opening
  the code it stands on.
- When the code disagrees, it wins. Update the note (what changed, at which
  commit) and follow it through: a milestone whose evidence moved, a
  question the change answered or opened, a decision of the program's whose
  premise has gone, the next step.
- The owner's decisions (INTENT.md) do not go stale because the code moved.
  If the code now works against one, tell the owner; never quietly adapt.
- **The program decides itself when a run is a review** (the owner's wish).
  The status script's Advice says `review` past 30 commits on the watched
  paths or 30 days since `Seen`, or when something new appeared beyond them
  (a top-level folder, a workspace); the program also reviews when its own
  reading says the ground moved under it. It says why in the run log.

## Invocation

`/multiplayer [status | continue | decide | review | <focus>]`

- `status` - and **any question** about how it is going: read-only (below).
- nothing or `continue` - one iteration: the next step in STATE.md.
- `decide` - put the open owner questions to the owner and record answers.
- `review` - a catch-up over everything the program knows, then re-plan.
- anything else - a focus: it becomes the next step's question.

## Status (read-only)

1. `npm run multiplayer:status` - the board: in progress, now, next,
   **Freshness** (what moved in the code since the program last looked),
   milestones, open owner questions, and **program work on branches main has
   not got** (it fetches them; `-- --no-fetch` to skip).
2. Read only what the question needs: STATE.md, a milestone, a question.
   Where Freshness shows commits on what the answer rests on, read their
   subjects - and a changed skill, if short - enough to say whether it
   matters.
3. Answer in at most 250 words: where we are (milestone, last step, at which
   commit, on main or not), what is done and its evidence, what is next, what
   waits on the owner (questions, merges), risks - and how fresh that is
   ("caught up at X; since, N commits on Y, which likely matter because…").
   If the status script shows newer work on an unmerged branch, say that
   first - main is behind.

Change nothing, commit nothing: a catch-up or a review that is due (Advice)
is said to be due, and done by the next run. A "done" without evidence in ROADMAP.md is reported as
claimed, not done.

## One iteration

1. **Bearings.** `npm ci` if `node_modules` is missing.
   `npm run multiplayer:status`; if main has commits this branch lacks, say
   so - merge it only if the owner asks. Work on the session's branch only.
   Stop and tell the owner if: work for the next step sits on an unmerged
   branch (name it; do not do it again); another branch is "In progress"
   from the last three days; `npm run lint` or `npm test` fails on HEAD
   before you start.
2. **Catch up** (Coming back to it). For every entry of Freshness with
   commits since: read their subjects; for what bears on the program, the
   changed package skills first (they say how it works now), then the code
   in ranges. Reconcile: notes fixed (struck or rewritten, with the commit)
   and their `Read at` moved; done milestones whose ground moved have their
   evidence run again; QUESTIONS and the program's own answers rechecked;
   Next re-planned if it has to be; STATE.md `Seen` moved to HEAD. A run-log
   line says what moved and what the program now thinks differently. In
   proportion: a few commits take minutes. If Advice says `review`, or the
   ground under the next step was rewritten, this run becomes a `review` on
   its own - no need to ask - and the step waits for the next run.
3. **Claim.** STATE.md "In progress": the step, this branch, today. Commit
   and push it before the work.
4. **Pick.** STATE.md Next, or the focus given. If it rests on an open owner
   question, do not build on a guess: research it, lay out the options with a
   recommendation, ask (`decide`), and end the run there. An R question is
   the program's to settle - in the design, with its reasons.
5. **Brief.** `steps/NN-slug/BRIEF.md` from `templates.md`. Short; for a
   step of a few lines of change, the brief is a paragraph.
6. **Do.** In this session - it is fresh already. Subagents where they pay:
   read-only research in parallel; a build whose reading would flood this
   session (one general-purpose subagent, in the foreground, handed the
   brief); and an independent review of every diff that touches the private
   key, profiles or permissions.
7. **Verify.** `npm run lint`, `npm run format:check`, `npm test` (and
   `npm run bench` if `shared/` or `world-sync` changed), and the step's own end to end: the
   engine's own tests over an in-memory transport (once M1 makes them), the
   headless tests over the real protocol (`test:core`, `test:shares`, the
   multiplayer ones as they come), browsers where there are screens
   (`npm run test:server` with `dev:shares`, `apps/server`). Through `tail -n 40`.
8. **Write down.**
   - How it works → the skill of the package it is in (the engine's own,
     `packages/engine/.claude/skills/multiplayer/`, made once there is engine code;
     isometrica's `buildings` server.md and shares.md, or a skill of its
     own; city-sim's `ui`), and that package's `CLAUDE.md` map. Not into
     this program's files.
   - The designs keep only what is still to come, as `docs/world.md` does.
   - `REPORT.md`; ROADMAP Status and Evidence; QUESTIONS; STATE.md: clear
     In progress, write Now and Next, one run-log line.
   - A note or design written or checked this run: its `Read at` (commit
     and date) and `Watches` (the paths it rests on) set, so the next run
     knows what to look at again.
9. **Commit and push** to the session's branch: subject in the repository's
   plain style, a body of at most five lines. Then tell the owner what was
   done, what is next, what waits on them - and that this branch has to reach
   main for the next session to start from it (as O7 settles: a pull request
   only if the owner has said so).
10. **Retro**, short: what cost the most turns or tokens - a script? What rule
    here was missing, wrong or ignored? Fix this skill or `templates.md` in a
    commit of its own ("multiplayer skill: ..."). Never INTENT.md, never a
    milestone's "done when".

## Decide

Open owner questions from QUESTIONS.md, at most four at a time
(AskUserQuestion), each standing on its own: the question, the evidence, the
options, the program's recommendation first. Write each answer into
INTENT.md Decisions, dated, in the owner's words; take it out of
QUESTIONS.md; change ROADMAP.md if it moves a milestone. Commit.

## Review

The catch-up over everything, not only what Freshness flags:

- Every note and design against HEAD: refs that moved, findings no longer
  true (say so, with the commit), `Watches` that miss what it now rests on -
  what Advice found new at the top among them.
- Every milestone marked done: its evidence run again; failing → `blocked`.
  The program's R answers: do their premises hold? The milestones' order and
  the next step, reasons in the run log. ROADMAP's "All along" check.
- Prune: STATE.md under 60 lines, this skill about 200 at most.

## Rules

- **Generic first, by layer.** What any multiplayer game needs is the
  engine's (its pure pieces `shared/` libraries, the engine putting them
  together). What is about the isometrica world - cities, their owners, what
  a player may do in it - is isometrica's, on the engine's parts. A game
  holds its rules and screens, in its own folder (root `CLAUDE.md`,
  Packages); city-sim's rules for multiplayer are its `docs/multiplayer.md`.
  The world server and its tests import no game.
- **The engine stays abstract.** No transport or host is built into it: a
  worker, a socket, Cloudflare, a Node server, a tunnel are handed in from
  outside. No vendor code in the engine, isometrica or `shared/`; a host
  adapter (today's Durable Object) lives at the edge and can be swapped.
- **The server decides.** Who sent a command, and which city they act as,
  come from the server's side of the connection, never from what the client
  says. Every client copy stays the world to the byte.
- **The private key is a credential.** Made with `crypto`, never
  `Math.random`; stored hashed; out of the address bar once read; never in a
  frame, a save, a directory, a log or a report.
- **Nothing breaks on the way.** New behaviour behind a flag, as `?server=on`
  is, until the owner decides otherwise; single player as O2 says.
- The repository's rules: data-oriented, tools first as tested and measured
  `shared/` libraries, checks clean - fix what lint finds.
- Evidence over claims: a "done when" is done when its test passes, named in
  ROADMAP.md with the commit.
- Unmeasured and unread things are said to be: _inferred_,
  _field-reported_.

## Token discipline

- `npm run multiplayer:status` before reading any of the state by hand.
- Big files in ranges round a Grep match; long output through `tail -n 40`.
- Reports: at most 400 words and one table, no pasted logs.
- Found once, written once in `knowledge/`; grep it before researching.
