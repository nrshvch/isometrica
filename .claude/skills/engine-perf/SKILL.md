---
name: engine-perf
description: The engine performance program - each run is one iteration toward the best frame rate at scale and the longest battery life (least CPU, GPU, wakeups and bytes per frame). Use on /engine-perf, when asked to improve, measure or profile the engine's performance, or when a GPU run's results land in packages/engine/perf/runs. A question about how the program is going is `/engine-perf status` - read-only, never an iteration.
---

# Engine performance program

**Paused, and why:** the 2D engine it measured (`engine/engine`, the
deferred renderer) and its bench, GPU script, baseline and runs are deleted
with the 2D view (go3d step 08, the owner: "drop all the stuff we don't
need"); `packages/engine/perf/` keeps its history. The 3D view's performance is the
go3d program's for now.

One intent: **absolute performance of the engine** (`engine/`). The best
rendering frame rate and the longest battery life - the least CPU load, the
least GPU load, the fewest actions of any kind, per frame and per second. The
aim is a game that scales: very many objects on screen, no lag when zoomed
out, no battery drained quickly.

This skill is the program. A run is one iteration: it continues from
`packages/engine/perf/STATE.md`, moves the program one step, and ends by making this
skill better (§10). You orchestrate; subagents do the steps.

**Coming back to a moving codebase.** The program may be run at any time,
after days or weeks in which the code moved on. Run it like a developer back
from a vacation: still knows the project and keeps its own state and
knowledge in mind, but takes nothing in them as current until the code says
so. Knowledge is a prior, not the truth: each run looks at the code it acts
on, and updates what it knew where the code moved.

**First, always:** `node packages/engine/perf/status.mjs`. It fetches, finds the
newest state (a session may have started from main or an old branch), and
says whether this checkout is behind it, what is in flight, how far the code
under each knowledge note has moved since it was written, and what unmerged
work touches the program's files (§9a).

## Invocation

`/engine-perf [status | continue | gpu | review | <focus>]`

- `status` - read-only: run `status.mjs`, answer in a few lines (where it
  stands, what is in flight, what waits on the owner). No claim, no commit,
  no subagent. Any question about the program ("how's it going?") is this.
- nothing or `continue` - the next step in STATE.md.
- `gpu` - a GPU run was pushed: pull, read its REPORT.md, settle the queued
  questions.
- `review` - learn again, re-derive the cost model, re-rank the priorities.
- anything else - a focus: it becomes the next step's question.

## 1. Constraints (the owner's - don't relitigate)

In `CONSTRAINTS.md` beside this file - read it every run. It and STATE.md's
Decisions are the owner's: no run edits them except to add what the owner
said, in their words, dated.

## 2. What the brief left open, and the program's answer

- **Baseline and targets** - the first iteration measures a baseline and sets
  targets per scene in STATE.md; revised as numbers come.
- **Battery** - no single measure everywhere, so proxies: CPU seconds per
  second of the renderer and GPU processes, GPU busy time, frames drawn and
  wakeups per second while nothing changes; real power where the OS gives it
  without a prompt.
- **Noise** - A/B inside one build: every optimisation behind a flag, old and
  new run interleaved in one session. ±10% is noise on Chromium. The run
  records battery or mains, and the thermal state.
- **The picture** - every change checked against frame hashes of the benches,
  and for the games against isometrica's world fingerprint compare. A changed
  picture is a regression unless the owner agreed.
- **The boundary** - all rendering is the engine's (`engine/gl`,
  `engine/render`; STATE Decisions, 2026-12-08): isometrica hands in data
  (pictures, a camera, lights, weather, tuning numbers), never GL or GLSL.
  A gain needing world knowledge asks isometrica for more data.
- **Parallel work** in the repo (culling, for one) - `status.mjs` lists the
  unmerged branches touching the program's files; STATE.md, Parallel work,
  says what each means for the priorities. A lever that another branch is
  building waits for it, or integrates it - never a second version.
- **Mobile GPUs** (tilers) - the GPU script's server also shows a LAN URL a
  phone can open; mobile results are welcome, not required.
- **When to stop** - each cost term is compared to its floor (§7); near the
  floor, move on.

## 3. Learning

Before choosing, and again in every `review`. Grep `packages/engine/perf/knowledge/`
first - nothing is researched twice, but nothing is trusted unchecked
either. Every note starts with `<!-- as-of: <commit> | covers: <paths> -->`
(or `<date> | external`); `status.mjs` counts the commits since on those
paths. Before a note is acted on: if what it covers moved, read the diff and
the code, then rewrite what changed in the note and move its as-of - a
catch-up, not a fresh audit. External facts older than ~6 months are
re-checked at their source.

- The book `nrshvch/3d-with-canvas2d`: measurement discipline (§2, §8), CPU
  rules (§1, §7), images and sprites (§4.13, §6.18-6.19). Digest:
  `knowledge/book.md`.
- Browser engines: Chromium GPU and Skia, ANGLE, Gecko/WebRender, WebKit -
  their docs and bug trackers.
- V8: hidden classes, elements kinds, GC, typed arrays.
- GPU vendors' guides (Arm, Qualcomm, Apple, Intel, NVIDIA): bandwidth,
  overdraw, tile-based GPUs.
- The WebGL2 and WebGPU specs and their best practices.
- Game-engine practice: data-oriented design, render graphs, retained GPU
  buffers, LOD and impostors, dirty regions, job systems and workers.
- Power: Chrome's energy work, macOS `powermetrics`, Intel RAPL.
- This codebase: the per-frame path end to end, and what runs when nothing
  changes.

Findings are short notes with sources and file:line refs, each marked
_measured_, _inferred_ or _field-reported_.

## 4. The agentic lens

Industry practice is shaped by what a team of people can afford. Here effort
is cheap; attention, measurement and correctness are not. For each candidate,
ask what was skipped only because of the hours:

- migrating every call site at once instead of keeping a compatibility layer;
- old and new paths side by side behind flags, with differential tests, until
  the numbers decide;
- exhaustive parameter sweeps; per-device settings chosen at startup by
  measuring, never by user agent;
- generated variants - specialised loops or shaders per case, assets at every
  level of detail;
- hand-written kernels (WASM SIMD) with a JS fallback where the numbers say
  so;
- exhaustive invalidation and property tests for every cache;
- rewriting a subsystem into its data-oriented shape rather than patching it.

And the reverse: effort is not a gain. A big rewrite still has to beat its
alternatives on the numbers and justify its drawbacks.

## 5. Measuring

Detail in `measuring.md`. Every number names its axis, scene, config and run.

- **C - counts**, exact, anywhere: draw calls, state switches, bytes uploaded,
  pixels shaded per pass, objects visited, ticks, frames and wakeups during a
  still period, allocations. Node, against a counting WebGL2 context.
  Deterministic, so baselines are committed and checked in CI.
- **U - upstream CPU**, here, for A/B only: the engine's own JS against that
  inert context, min of N. The only legitimate CPU timer.
- **G - real GPU**, the owner's script: sustained frame time with vsync
  overloaded, GPU ms by timer query where there is one, main-thread busy, OS
  CPU time of the renderer and GPU processes, idle cost, power where
  available.
- **V - visual**: frame hashes and diffs; the games' fingerprint compare.

Rules:

- Never a CPU timer around real GL calls - the work is deferred to the GPU
  and the timer ranks strategies backwards.
- Min for CPU work; sustained wall time for frames; never the median rAF
  interval.
- Scenes are the engine's own: synthetic, generated (no assets shipped), set
  by N, zoom, motion, churn, idleness, viewport and dpr, each with an id.
- Count, then predict, then time: the counts model says what a change should
  save; G confirms.
- Record negative results.

The GPU script (`packages/engine/perf/gpu/`, step 03; improved by later ones): one
command, no arguments. It builds what it needs, serves the benches, finds the
installed Chrome, Edge, Firefox and Safari, launches each headed with real-GPU
settings, runs every scene and every flag config interleaved, records the
machine, GPU, browsers and power source, writes
`packages/engine/perf/runs/<date>-<machine>/` (`env.json`, `<browser>.json`,
`REPORT.md` - with the answers to the questions queued in STATE.md), then
commits and pushes that folder (`--no-push` skips the push).

## 6. Guidelines for the code

- Data-oriented: one typed array per field, hot loops over arrays, objects as
  views of the data (root CLAUDE.md, Code).
- Zero allocation per frame: preallocate, grow by doubling, epoch-tagged
  scratch instead of clearing; no closures, `arguments`, `delete`,
  `forEach`/`map` or comparator sorts on hot paths; radix or counting sort on
  integer keys.
- Monomorphic shapes: every field set in the constructor, in a fixed order.
- Work in proportion to change - dirty flags and ranges, event-driven updates.
- Work in proportion to the screen - not to the world, not to the zoom.
- Move only what changed, CPU to GPU and memory to CPU; fewer switches,
  batching, persistent buffers.
- Do nothing when nothing changes - no frame, no tick, no wakeup.
- Spread load over time: budgets per frame, background work time-sliced,
  workers where they really cut main-thread or total work.
- An optimisation that can fail on some GPU or browser measures its own rate
  and falls back.
- Generic parts are `shared/` libraries with tests and a benchmark; the
  engine integrates them.

## 7. Finding the gains

Before picking anything:

1. **Cost model** - split a frame, and a second, into _time_ (how often
   things run), _objects_ (per loaded, visible or changed thing) and _pixels_
   (per screen pixel × passes). For each term: what drives it (N loaded, N
   visible, N changed, zoom, screen, dpr) and how it grows.
2. **Waste** - work that doesn't change the output: frames drawn when nothing
   changed, things recomputed or re-uploaded unchanged, things processed but
   never seen, pixels shaded hidden or finer than the screen.
3. **Floor** - for each term, the least the frame could possibly do.
4. **Gap** - current minus floor, at the scales the goal names (many objects,
   zoomed out, idle). The biggest gaps are the candidates.
5. **Candidate** in `packages/engine/perf/BACKLOG.md`: its levers (industry and
   agentic), expected gain from the counts model, cost, risk, drawbacks, what
   it forecloses or enables, its axis, the cheapest spike that would test it.

## 8. Priorities

- **Exactly three** major priorities, in `packages/engine/perf/PRIORITIES.md`, ranked
  by expected gain toward the goal ÷ cost, adjusted for risk. A cheap,
  low-risk lever of a lower priority may run first.
- Each: thesis (the cost term it attacks), levers in order, expected gain,
  drawbacks each with its justification, a gate (spike and kill criterion),
  and its look-ahead.
- **Look ahead before going deep**: what are the next three levers after this
  one, and does this one make them easier or harder? Is there a cheaper path
  to most of the gain? What does it lock in?
- Flexible: re-rank on every `review` and whenever a G run lands; demote a
  priority that reaches its floor or fails its gate.

## 9. One iteration

1. **Catch up** - `status.mjs`, then STATE.md, only what the next step
   needs. Work on the program branch (§9a). For the notes, cost-model terms,
   backlog candidates and priorities the step leans on: where their code
   moved (or parallel work lands on it), read it and update them first. A
   priority the code made moot or harder is re-ranked before it is picked.
2. **Pick** - the argument decides the mode; otherwise the next step in STATE.
   Until there is a baseline, the step is the apparatus (benches, counting
   context, GPU script, baseline).
3. **Claim, then brief** - STATE.md, In flight: `NN-slug - <branch> -
<date>`, committed and pushed to the program branch before any work. A
   rejected push means someone moved first: fetch, re-read, re-pick. Then
   `packages/engine/perf/steps/NN-slug/BRIEF.md` from `brief.md`: goal,
   scope, constraints, look-ahead note, acceptance numbers, commands, report
   format.
   A move gated on identity asks for no change of calls: a state cache or a
   reorder is a step of its own, measured (09's brief asked for both).
4. **Dispatch** - one general-purpose subagent per step, in the foreground.
   Read-only research may fan out in parallel. A subagent cut off (a usage
   limit) is resumed with SendMessage, its edits in the tree - never anew.
5. **Verify** - the check script; read only the step's REPORT.md.
6. **Gate** - adopt (flag on; a LEDGER entry: gain with axis and run,
   drawbacks, why justified, what it forecloses, the off switch) or revert
   (a LEDGER negative).
7. **GPU** - queue GPU questions in STATE.md. When they are worth a run, ask
   the owner for one `npm run perf:gpu`; carry on CPU-side meanwhile.
8. Commit and push to the program branch (§9a); clear the claim.
9. **Retro** (§10).
10. STATE.md: the next step, one run-log line.

## 9a. The program branch and claims

- The program's truth is the branch `engine-perf` on GitHub (the remote
  `status.mjs` finds). Every run starts from it, whatever the session started
  from: `git switch engine-perf && git pull`, or in a worktree session a
  branch from `<remote>/engine-perf`, pushed back with `git push <remote>
HEAD:engine-perf`. Fast-forward only; never force.
- Main gets the program by pull requests from `engine-perf`, opened when a
  step is adopted; the owner merges. Skill and state fixes may go to main on
  their own, small, so fresh sessions see them sooner.
- One claim at a time in STATE.md, In flight. A claim whose branch has had no
  commit for 48 hours is stale: the next run may take it, saying so in the
  run log. Never two subagents on one step.

## 10. Retro - making this skill better

Every run ends here.

- What cost the most tokens or turns? Could a script have done it? Write it.
- Which rule here was missing, wrong or ignored? Fix it, here or in
  `measuring.md` - never in `CONSTRAINTS.md` or STATE.md's Decisions.
- What did the run learn? Into `knowledge/`, marked measured or inferred;
  every note it re-checked gets its as-of moved to this commit.
- Do the priorities still rank the same? Update PRIORITIES.md.
- Prune what is stale: this skill stays under ~300 lines, STATE.md under 60
  besides Decisions (the owner's words are never pruned or moved).

## 11. Token discipline

- One script per question, not a chain of tool calls: `npm run perf` prints
  one C/U table and its diff against `packages/engine/perf/baseline.json`
  (`--scene=`, `--flags=`, `--update`); `npm run perf:check` runs lint,
  format, tests, the builds, `test:traffic`, `test:cities`, the bench's
  counts and hashes and the fingerprint compare, and prints one summary.
- Long output through `tail -n 40`; find with Grep, read big files in ranges.
- Subagent reports: at most 400 words and one table, no pasted logs.
- Findings into `knowledge/`, never derived twice.

## 12. Where things are

- `CONSTRAINTS.md` (beside this file) - the owner's; not edited by runs.
- `packages/engine/perf/status.mjs` - read-only: where the program stands.
- `packages/engine/perf/STATE.md` - decisions, baseline and targets, in flight,
  parallel work, the next step, queued GPU questions, the run log.
- `packages/engine/perf/PRIORITIES.md`, `BACKLOG.md`, `LEDGER.md`, `knowledge/`,
  `steps/`.
- `packages/engine/perf/bench/` (step 02): `countinggl.js` (the counting WebGL2
  context), `glsink.js` (the bench's `Config.gl`, the renderer's shape;
  not the renderer itself - a change there is checked on a scripted harness),
  `scenes.js`, `harness.mjs` (fake clock, rAF, DOM), `run.mjs`;
  `packages/engine/perf/baseline.json`. The engine's `counters.js` and `flags.js`.
- `packages/engine/perf/gpu/` (step 03): `run.mjs` (`npm run perf:gpu`), `page.js`
  (the scenes through `glsink` on real WebGL2), `server.mjs` (lease,
  watchdog, CPU samples), `browsers.mjs`, `machine.mjs`, `report.mjs`.
- `packages/engine/perf/runs/` - written by the owner's GPU script.
