# What the rounds taught about making terrain

Short, one finding each, with the round or verdict it came from.

- Round 00: today's noise made no 2-step neighbour in ~1 M points, but
  only because it is tuned small; nothing enforces it. The new model
  stops relying on that: heights are free, a shaping pass turns them into
  slopes (up to 2 steps), transitions and cliffs.
