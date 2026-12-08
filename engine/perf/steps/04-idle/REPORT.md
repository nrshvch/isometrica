# 04 - Do nothing when nothing changes: adopt (flags off until G)

animFrames, wakeDue, idleSkip behind flags; `requestFrame`/`At`/`requestFrames`; isometrica's sources through `client/frames.js`; a differential in `npm run perf` (ok, 11 scenes). Still costs nothing, moving wakes 30/s not 60. Baseline only added `engine.frameRequests`, `timers`, blink-10k.

| scene         | config     | rAF+timers/s | frames/s | inval/frame | hashes                     |
| ------------- | ---------- | ------------ | -------- | ----------- | -------------------------- |
| still-10k     | base       | 60+0         | 30       | 0           | = baseline                 |
| still-10k     | wakeDue    | 30+30        | 30       | 0           | = base                     |
| still-10k     | all three  | 0+0          | 0        | -           | diff ok, 90/90 skipped     |
| movers-10k-1k | all three  | 30+30        | 30       | 1000        | ≠ base (fractional dt); ok |
| anim-10k-1k   | animFrames | 60+0         | 30       | 1000        | = base                     |
| anim-10k-1k   | all three  | 30+30        | 30       | 1000        | diff ok                    |
| blink-10k     | all three  | 4+6          | 4        | 0.5         | diff ok, 78/90 skipped     |

Real Chrome (`--quick`, temp): still-10k all three 0 rAF, CPU 0.007 s/s (base 0.65); movers 29.9 rAF, 32.6 timers, 29.9 frames/s, even 33 ms.

Isometrica's need (`world:frames`, town, camera still, headless at ~2.5 frames/s): every frame by day clouds, smoke, traffic (11 cars, changes the world each frame), blinkers, lightbars; night adds daylight, rain fog and rain. On their own clocks: sea 2.2/s, beacons 1.7–2.1/s, coreclock 2.0/s (changes 1.0/s), painting 1.2–1.6/s. Zoomed out: all, every frame. So in the game something always asks: idleSkip saves nothing yet; wakeDue halves the rAFs.

- Drawbacks met: a source that forgets to ask freezes under idleSkip (plain writes - text, opacity, layer, enabled - aren't changes); the preloader works only in drawn frames; worker/server hosts rely on mirror invalidations; wakeDue's dt from rAF stamps moves movers' hashes slightly; timer hops add wakeups.
- Surprises: Chrome runs a timer's rAF at once, stamped with the gone refresh, while its compositor is awake - 60 rAF/s until counted as the next refresh. Windows fires timers of 32 ms or more 7–9 ms late: waits hop by 30 ms. Base U 1.6× the baseline across processes, ~1.0× within: noise.
- Knowledge that no longer holds: `audit-engine.md` "No idle skip", "rAF at display rate" - only with flags off; `browsers.md` gained both measured notes.
- GPU questions: process CPU and power, still and movers with `IDLE_FLAGS`; timer+rAF against two rAFs; Edge `--quick` exited at once here, not investigated.
- Next: rate-limit clouds (`weatherSky` caps dt at 0.1 s), daylight, smoke, painting; traffic quiet with no car on screen; the owner's G decides default-on.
