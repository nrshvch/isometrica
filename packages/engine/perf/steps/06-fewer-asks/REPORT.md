# 06 - Sources ask the frames their change needs; P1's flags on: adopt (owner's play-test pending)

`Frames.moves` (pixels a second × viewport `scale`, or steps a second, as fps / k): daylight, clouds, fog, smoke. Traffic paces itself (`Game#pace`) by the fastest car on screen. animFrames, wakeDue, idleSkip on by default. Where cars move frames stay at the cap: cars go ~70 px/s.

| scene (`world:frames --gpu`, cap 20) | config          | axis     | before | after | Δ                         |
| ------------------------------------ | --------------- | -------- | ------ | ----- | ------------------------- |
| town day                             | six / defaults  | frames/s | 20     | 20    | clouds 20→2.9, smoke 20→7 |
| town night                           | "               | frames/s | 18.5   | 15    | daylight 18.5→1           |
| town rain                            | "               | frames/s | 20     | 20    | fog 20→5.6                |
| town out 0.5                         | "               | frames/s | 15     | 20    | GPU-bound before          |
| town wild (no car)                   | "               | frames/s | 20     | 15.7  | clouds 14 (wind)          |
| city day, night, rain                | "               | frames/s | 20     | 20    | 104 cars' blinkers ~20    |
| city wild (no car)                   | "               | frames/s | 20     | 8.0   | clouds 5, sea 2, core 2   |

- Drawbacks met: traffic needs the cap down to zoom ~0.4; a police car's sweeping lightbar and many cars' blinkers ask near every frame; clouds 3-20/s by the wind, so a carless view is not near 0 by day. A car seen standing is looked at every 250 ms (moves off up to 250 ms late); one off screen wakes the traffic when it could reach the screen (1 s at most); the traffic's clock goes by `time.gone` (≤1 s). Lab benches keep every frame (`requestFrames("bench", Infinity)`) and their speed via `tickAt`.
- Surprises: SwiftShader draws ~2 frames/s, so every source saturates: `frames.mjs` gained a modelled "wants" and `--gpu` (headless on the real GPU, frame counts only). A standing rate beside a one-off lost `dt` (from `dueAt`): fixed, no `still` while a rate stands. `npm run perf` hashes equal; `world:compare` HEAD~1..HEAD ok; `perf:check` clean.
- Knowledge that no longer holds: `knowledge/cost-model.md` "flags off by default"; LEDGER R4 "off until G"; traffic `agents.md` "FULL every frame" (fixed here).
- Owner's play-test: cloud shadows drifting at 3-10 frames/s; chimney smoke at 7-10; dawn and dusk light (1/s at least); fog banks; cars moving off from a stop, or appearing at the screen's edge; the lab's benches (speed, sites, bulldozers); food-rider's courier and UI with idleSkip.
- GPU questions: process CPU s/s, still town day and night, carless view, before/after, Chrome, Edge, Firefox.
- Next: the lightbar's sweep at its switches; blinkers in shared phase; smoke's fade; fires, roadworks, clearworks still every frame.
