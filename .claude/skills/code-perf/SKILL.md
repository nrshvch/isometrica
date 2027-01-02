---
name: code-perf
description: The code performance program - the whole repository written to one standard that spares memory and the processor (nothing allocated in hot code, data in typed arrays, results written where the caller says, no function made in a function), applied a phase at a time by what it saves, held by lint and by measurement. Use on /code-perf; when asked to optimise memory, allocations, garbage collection, micro-freezes or CPU of the code itself, to audit how the code is written, or to take the next phase; `/code-perf status` is read-only. Not the GPU, assets, levels of detail or frame rate - those are other work. State in docs/code-perf/.
---

# The code performance program

One goal, the owner's: **code that spares memory and the processor, written
one way everywhere** - no garbage in what runs often, data in typed arrays,
memory made once and grown, whole numbers by bits, out early - and **kept
that way mechanically**, so that a refactor cannot bring the old ways back.
The model is the owner's `Canvas2dRenderer.js` (sub3d); it is a model, not
the limit.

What it is not, in the owner's words: nothing of what is drawn changes - "ни
на 1 пиксель". No frame rate cut, no resolution, no asset, no level of
detail: "чисто процедуральная оптимизация самого кода и работы с памятью".
The GPU is a phase of some other program.

The files:

- `standard.md` (here) - how code is written and why: the three kinds of
  code, the rules, the marks. Read it before writing or reviewing anything.
- `docs/code-perf/AUDIT.md` - what the code is made of, what a frame
  allocates, the main problems.
- `docs/code-perf/STATE.md` - the phases, whose each is, where each stands,
  the run log. **Start here.**
- `docs/code-perf/REVIEW.md` - the independent review of the first
  session's conclusions: what the long frames are made of, measured.
- `docs/code-perf/phases/<id>-slug.md` - a phase's brief: why, whose files,
  what was measured, what to do, what holds it, done when. Three tracks:
  T the yardsticks, B the bottlenecks, A the standard held.
- `docs/code-perf/LEDGER.md` - every measurement that moved, by commit.

## Invocation

- `/code-perf status` - read STATE.md and the ledger, say where it stands.
  Changes nothing.
- `/code-perf` - take the next phase that is open (STATE.md's order), or go
  on with the one this branch is on.
- `/code-perf <id>` - that phase (`T1`, `B1`..`B9`, `A1`..`A4`).

## A run

A fresh session knows nothing of the last one. STATE.md and the phase's
brief are what it has; the code is what is true - a function named in a
brief may have moved.

1. **Take it.** Read `standard.md`, STATE.md, the phase's brief. Work on a
   branch of this phase alone, cut from the program's branch (STATE.md names
   it): the session's own branch, or `claude/code-perf-<id>-slug`. Write the
   branch and the date into the phase's row in STATE.md first, so two
   sessions do not take one phase.
2. **Measure before.** The brief says with what; where the tool does not
   exist yet, the phase's first work is to make it. Keep the output beside
   you (the scratchpad), the numbers for the ledger. Never start from a
   count of constructs: a count says where to look. For B, time on the
   page's thread at `--slow=4` comes before bytes (`REVIEW.md`, 4).
3. **Change the worst first**, a function or a few at a time, by the
   standard. Mark what now passes `@hot`. Lint after each
   (`npx eslint <files>`); the package's unit tests when a group is done -
   not the long browser tests after every edit.
4. **Measure after**, the same way. What did not move is put back or
   explained.
5. **Verify** what the brief's "Held by" names, and always: `npm run lint`,
   `npm run format:check`, `npm test`, and `npm run test:same3d` against the
   commit the phase started from when the view or the world it shows could
   be touched. A pin, a hash, a golden or a budget is never rewritten to
   pass: a picture that differs is a bug in the change.
6. **Have it checked.** Before the owner is told anything is done, an agent
   that did not write the change reads the diff against the standard and
   the brief - behaviour the same? every waiver with a true reason? - and
   runs what it doubts. Its findings are fixed or answered.
7. **Leave it for the next.** The ledger's row, the phase's row in STATE.md
   (done, or what is left and why), the run log, the brief if what it says
   is no longer so. One commit a change that stands alone, the repository's
   style. Push the phase's branch; no pull request unless the owner asks.

## Rules

- Behaviour is the same, to the byte where a test holds it by value. The
  traffic draws from `Math.random`: one draw more or less moves every car
  after it, and `test:same3d` will say so.
- Two phases do not edit one file at once: a phase keeps to the files its
  brief names, and what it finds in another's it writes into that brief.
- A waiver (`// alloc:`, `// cold:`) says why in words that are true; lint
  is never switched off for a line, a file or a rule.
- What cannot be held mechanically is not yet done: a phase that finds a
  new way to go wrong adds it to the lint rule or to a measured budget
  (phases T1, A1).
- Where it is three.js's own, leave it and say so (`standard.md`, What is
  not ours).
- The slow tests are for the end of a group of changes. A real GPU
  (`/gpu-test`) is for a last look at frame times, not for the loop.

## Tools

- `npm run test:alloc3d` - the game in headless Chromium, V8's sampling
  profiler: bytes a frame by who allocated, collections and their pauses, a
  phase at rest and five moving. `-- --brief`, `--phase=<name>`,
  `--stacks=<n>` the ways there, `--libs` three's and React's functions too,
  `--json=<file>`, `--check` against its budget. About a minute a phase.
- `npm run test:same3d -- --out=<dir>` on one tree, `-- --against=<dir>` on
  another: eight stops of the game's camera held to the same bytes. Two
  minutes a tree. The other tree is a `git worktree` with its own
  `npm install`.
- `npm run code-perf:scan` - the counts (`-- --files=<n>`, `--area=<name>`).
- `hot/no-alloc`, `npm run test:lint-rules`.
