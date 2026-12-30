# The owner's constraints

The owner's, not the program's. **No run edits this file** - not the retro
(SKILL §10), not a review, not a step. It changes only when the owner says
so, in their words, with the date. Decisions the owner takes along the way go
to `packages/engine/perf/STATE.md`, Decisions, the same way. Don't relitigate either.

- Engine work. Measured on the engine's own lightweight benches
  (`packages/engine/perf/bench`) - never in city-sim or food-rider, not on
  isometrica's benches.
- Both CPU and GPU measured. GPU effects only on a real GPU, by the owner's
  script. The container's GPU is software: its GPU timings are never used,
  and a GPU question that can't be answered here is not "optimised on the CPU
  instead" - that dilutes the results. Exact counts (pixels shaded, bytes uploaded, draw
  calls) are not timings and are valid anywhere.
- One script for the owner: `npm run perf:gpu` runs everything, writes its
  report into the repo and pushes it. The owner is busy: never ask for a
  second command or a choice of options.
- Every client has some GPU.
- The games keep working. Breaking engine changes are allowed; isometrica and
  the games adapt in the same step.
- The API games use stays friendly - objects, components, setters. Typed
  arrays are the engine's insides, never what a game is handed.
- The network is costly, memory is not: ship code, generate assets, cache.
- Learn first, broadly - many sources, not one - and look at every classic
  answer through the agentic lens (SKILL §4).
- Three major priorities at a time; flexible; look ahead before going deep;
  every drawback written down and justified.
- Mindful orchestration: scripts over chains of tool calls, state in files,
  not in context (SKILL §11).
- 2026-12-02 - "dont block the workflow or skip stuff simply because something
  is not installed or you need approval from me - just ask for permission to
  install stuff." A missing tool is installed (asking first), never a reason
  to skip a check.
