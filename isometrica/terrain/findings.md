# What the rounds taught about making terrain

Short, one finding each, with the round or verdict it came from.

- Round 00: today's noise made no 2-step neighbour in ~1 M points, but
  only because it is tuned small; nothing enforces it. The new model
  stops relying on that: heights are free, a shaping pass turns them into
  slopes (up to 2 steps), transitions and cliffs.
- Round 01: a top-down map at a tile a pixel cannot show a mountain: judge
  relief in the game's proportions (`tools/iso.mjs`). There a tile is ~3.5
  steps wide, so 70 steps over 100+ tiles is a swell; a range needs
  ~100-200 steps over 50-100 tiles - tall land on screen (track B).
- Round 01: fbm's spread is ~0.25, not 1: amplitudes set as if it were 1
  left the world 78% flat. Measure relief world-wide (now in measure).
- Round 01: erosion on a 128-tile macro grid does not show and raises the
  passes; valleys belong to the detail scale (rivers' track).
- Round 01: island arcs added before the shelves' blur vanish; add sharp
  features after smoothing.
