# Priorities

Exactly three, ranked by expected gain toward the goal ÷ cost, adjusted for
risk (SKILL §8). Re-ranked on every `review` and whenever a GPU run lands.
Term ids are `knowledge/cost-model.md`'s, candidates `BACKLOG.md`'s.

## P1 - Do nothing when nothing changes (T1, T2)

- Levers, in order: animated sprites change only on a frame change (B8),
  wake only when a frame is due + dt from rAF (B2), draw only when something
  changed (B1).
- Expected gain: still scenes 30 → 0 frames/s and H → 0 wakeups/s; moving at
  30 fps on a 120 Hz display 4× fewer wakeups. The largest battery lever.
- Drawbacks: a missed invalidation shows a stale frame - justified by a
  differential "always draw" mode hashed in CI; things that animate on their
  own must ask for frames - a small, explicit API (`requestFrame`).
- Gate: the still bench scene counts 0 frames after it settles and hashes
  equal in both modes; kill if isometrica's own animation (sea, weather)
  keeps every real scene dirty and no rate limit fixes it.
- Look-ahead: next, lighting redrawn only when light changes (B10), retained
  buffers (B5) make a moving-camera frame cheap too. Locks in an
  invalidation API every renderer must honour. Cheaper path to most of it:
  B2 alone (wakeups) is a few lines.
- Status: not started - after the apparatus (step 01-02).

## P2 - Pixels in proportion to the screen, not the zoom (P0)

- Levers, in order: fixed backing store with zoom in the projection (B3),
  mipmapped or generated LOD pictures for minification, then the lit pass
  and G-buffer cost (B10).
- Expected gain: every pixel pass ×1/z² → ×1: 4× at zoom 0.5, 16× at 0.25.
  The "no lag zoomed out" goal.
- Drawbacks: zoomed-out look changes in pixels - the owner agreed if it looks
  as good (Decisions); +1/3 texture memory for mips - memory is cheap; work
  in glview - its generic core may move into the engine (Decisions).
- Gate: C pixel counts on a zoom sweep, a V side by side zoomed out, one G
  run; kill if minified pictures can't be made to look as good.
- Look-ahead: makes impostors for far zoom cheap to add; P1's idle makes the
  lit pass rate-limitable. Locks in a screen-resolution render target.
- Status: not started.

## P3 - Objects in proportion to change and to the screen (O1, O2, O4, O5)

- Levers, in order: removal without a full compact (B7, cheap), spatial
  cull (B4), tickers at their own rate (B6), retained instance buffers (B5).
  B4 and B6 integrate the world branch's `shared/spatial`, `shared/draw` and
  `shared/schedule` once it is merged (STATE.md, Parallel work) - not built
  again here.
- Expected gain: visited objects N → V + cells; bytes uploaded 96·V → 96·M;
  ticks ∝ due. The "very many objects" goal.
- Drawbacks: bookkeeping for movers and buffers; API change for tick rates -
  justified only where C shows the term dominating at the target N.
- Gate: per lever, a C count at N = 10k/100k against its floor; kill a lever
  whose U gain is under ~20% at the target N.
- Look-ahead: B5 needs the glview core in the engine (same move as P2); B9
  (data-oriented transforms) is the deep version - only if U shows O6/O8
  dominating after these.
- Status: not started.
