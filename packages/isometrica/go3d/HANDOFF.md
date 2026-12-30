# go3d - picking up in a new session

Read `STATE.md` (where it stands, what is in flight, what is next), the
last sections of `.claude/skills/go3d/CONSTRAINTS.md` (the owner's own
words, newest last: they win over anything older) and the skill; for
anything drawn, the checklists of the skill `modelling` too. This
file is how the work is run, learnt over the sessions so far.

## The loop for a step

1. A brief of at most ~60 lines in `steps/NN-slug/BRIEF.md`. Before it,
   for anything 2D did: an audit agent (read-only, no browsers) writes
   `2D.md` from 2D's code (`git show 8032b30^:<path>`, or `git worktree
add <dir> 8032b30^`) with paths and numbers. The brief says
   "replicate", and lists what the owner has changed since.
2. One builder agent per step, told not to commit. It writes REPORT.md
   and shots, runs every check, lists every difference from 2D.
3. The orchestrator commits and pushes, then re-runs every check itself
   (below) - a builder's table is not evidence.
4. The reviewer (`go3d-reviewer`; `go3d-model-verifier` for models)
   plays the result and writes REVIEW.md. On FAIL the findings go back to
   the same builder (SendMessage), and the same reviewer re-reviews.
   A PASS with a "should fix" is fixed and replayed before the owner
   hears of it.
5. A difference from 2D is never accepted by a builder, a reviewer or
   the orchestrator: it goes to the owner as a question. (10b's "cast
   shadows stay under a cloud" was let through as acceptable; the owner
   called it out.)
6. On PASS: STATE.md, the LEDGER's rows, CI green on the commit, then the
   owner is told what to try, what differs, what was not verified.
7. The owner's words go into CONSTRAINTS.md verbatim the turn they
   arrive, committed at once.

## Checks the orchestrator runs (4 cores, software GL)

`npm run lint`, `format:check`, `npm test`, `bench`, `build`,
`build:lab`, `test:3d`, `test:contract`, `test:core`, `test:cities`,
`test:traffic`, `test:shares`, `test:play3d -- --prod --jobs=4` (8-11
min), `test:pan3d` (10-11 min). Run in the background with a long limit
(an hour), one after another: two browser suites at once starve each
other and fail timing checks. Counts and main-thread ms are evidence;
frame rates are not. Never loosen a bound to pass without saying so in
STATE.md. `prettier --write` STATE.md and other docs before committing.

## Practical

- Push only to `claude/beautiful-pasteur-4f8cho`; no pull request unless
  asked. Commit: one-line subject in the repo's plain style, a body of at
  most five lines.
- Previews deploy by CI on push: the game
  `https://claude-beautiful-pasteur-4f8cho-dev.isometrica.workers.dev`,
  the lab
  `https://claude-beautiful-pasteur-4f8cho-isometrica-lab-dev.isometrica.workers.dev`.
  Check the runs with `gh api repos/nrshvch/isometrica/actions/runs`.
- One builder at a time in a checkout. A second step in parallel goes in
  a git worktree (the Agent tool's `isolation: worktree`), commits there,
  and is merged by the orchestrator; give the two steps different files.
  Read-only audits can run beside builders.
- Agents cut off by a usage limit are resumed with SendMessage, not
  restarted.
- Unpushed work dies with the container: commit and push whenever a
  builder hands back, before reviewing.
- Files denied for reading in `.claude/settings.json` stay unread, by
  agents too.
