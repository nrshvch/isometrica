# Ledger

Every change the program adopts or rejects, with its numbers and its
drawbacks justified. Entries are `R<n>`, never renumbered; a later
measurement that corrects an entry is written into it ("Superseded: ...")
rather than in a new one. The format is `.claude/skills/engine-perf/brief.md`,
LEDGER entry.

### R1 - Engine packages as plain ES modules - adopted - 2026-12-01

- Priority / backlog: apparatus; step 01 (`95a1b7e`)
- Gain: C bytes shipped, build: city-sim JS 1 766 410 → 1 749 161 (gzip -9
  580 859 → 578 253); food-rider 1 562 437 → 1 544 830 (521 572 → 514 752).
  No frame change expected or measured (module form only).
- Drawbacks: the engine imports `events` by path (Node's own `events` takes
  the bare name); `Isometrica` hangs on `globalThis`; the rAF shim goes on at
  the first `new Game()`. V half-closed: test:traffic and test:cities output
  identical, the 16 namespace keys the same, both games run with no console
  errors - but `world:compare` not run (no Playwright on the machine).
- Why justified: owner's decision; Node can now drive the engine (step 02).
- Forecloses / enables: enables Node benches and per-module flags; the world
  branch's `pretest:*` engine builds must go when it merges.
- Off switch: revert `95a1b7e`.
