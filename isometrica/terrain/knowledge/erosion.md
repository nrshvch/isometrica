# Erosion on a coarse macro grid (round 01, track A)

Status: research note. Several primary hosts were unreachable (see Sources), so
paper numbers (grid sizes, timings) for Cordonnier/Schott are NOT checked.

## The technique

- Stream power law: dh/dt = U - K A^m S^n (U uplift, A drainage area, S slope
  to the receiver; m/n ~ 0.4-0.5, n=1 is the usual game choice). Ridges where
  U is high, dendritic valleys where A is large. _inferred_ (standard form;
  papers' abstracts confirm the law and uplift-map input).
- Braun & Willett 2013: implicit (backward Euler) in time, O(n) in nodes, one
  receiver per node; Newton-Raphson only when n != 1. Needs the nodes in an
  order where each receiver comes before its donors. Large dt is stable, so
  tens of steps, not thousands. _sourced_ (Barnes 2018 describing B&W).
  With n=1 the update per node is h_i = (h_i + f*h_r)/(1+f), f = K dt A^m/dist.
  _inferred_ (my derivation, used in the benchmark below).
- Cordonnier 2016: user paints an uplift map; stream power gives a stream graph
  (elevation + flow) for the whole domain, extended from B&W to handle water
  leaving lakes; the graph is then turned into a DEM by blending landform
  kernels. _sourced_ (abstract). Schott 2023: same law, uplift as the thing
  you author, with a fast approximate drainage area + flow routing so it runs
  interactively. _sourced_ (abstract/README; no numbers read).
- Flow routing: D8 (steepest of 8) gives one receiver, needed for B&W; MFD
  spreads flow but breaks the single-receiver ordering. _sourced_ (Barnes).
- Depressions: fill with Priority-Flood: O(n) on integer heights, O(m log m)
  on floats, about 20 lines. Alternatives: ignore (erosion fixes them over
  time) or breach by cutting a channel. _sourced_ (Barnes 2016, 2018).
- Thermal erosion: move material to a lower neighbour when slope exceeds the
  talus angle; local, cheap, parallel. _inferred_ (not researched in this round).

## Cost (measured here, rough)

Node 24, Float64, my own single-file test: priority-flood (binary heap, eps)

- flood-tree receivers + accumulation + implicit update, per step:

* 512^2: ~73 ms/step. 1024^2: ~364 ms/step. _measured_ (scratch script, not
  in repo; the flood tree is not steepest descent, so real routing differs).
* So 50-100 steps: 512^2 ~4-7 s, 1024^2 ~18-36 s. Fine for a map made once;
  not per request. Steepest-descent routing + fill only on pits, and typed
  arrays reused, should cut it (the heap dominates). _inferred_
* Barnes 2018 (C++): 1000^2 in ~10 s total, 10,000^2 in 1200 s, for his runs
  (full parallel landscape-evolution runs, not one step). _sourced_

## Particle hydraulic erosion (Lague, Beyer)

- Drop a droplet, follow the gradient, carry sediment, erode/deposit.
  Hundreds of thousands of drops are needed: 70k "after" picture in Lague's
  README, 32,768 drops on 1024^2 in one port, 2M on 512^2 in another.
  _sourced_ (search snippets; Lague README).
- Why it doesn't scale: each drop is a local, order-dependent write to the
  heightmap; result depends on drop count/order; GPU ports lose writes to
  races; the cost is drops x path length, not cells. It sculpts gullies and
  slopes well but does NOT build a connected drainage network over long
  distances (no uplift balance, no large-scale ridges). _sourced_ for races
  and counts, _inferred_ for the rest.
- Use only as a polish pass on a small tile, if at all. _inferred_

## How it fits this world (65,536 tiles a side, heights per point on demand)

- Erosion is global (A flows from far uplands), so it cannot run per point.
  Run it ONCE on a macro grid; per point, sample it and add detail. _inferred_
- Macro size: 1024^2 = 64 tiles per cell, 512^2 = 128 tiles per cell. A
  river valley a few tiles wide is invisible at that scale; the macro map
  holds only the big drainage and ridge structure. _inferred_
- Integer steps: erode in floats on the macro map, quantise only at the end
  (per point: round(macro + detail)), or flat benches and stair-steps appear.
  _inferred_
- The rim is frozen and the middle hot: use the sea/edge as base level (B&W
  fixed boundary); uplift painted from the continent mask. _inferred_
- Store per macro cell: height, drainage area, receiver (or flow direction),
  maybe uplift. Drainage area is the key extra channel for the detail step.
  1024^2 x 3 Float32 = 12 MB. _inferred_

## Upsampling without losing valleys (amplification)

- Plain noise added to the interpolated height buries or cuts across valleys;
  carving needs to know where the river is. _inferred_
- Génevaux 2013 builds terrain from a river network + watersheds, combining
  procedural terrain with river patches by blend/carve operators, analytic and
  continuous (so heights are queryable per point). _sourced_ (abstract).
  Cordonnier 2016 likewise blends kernels guided by the stream graph. _sourced_
- Cheap version for us (all _inferred_): detail amplitude scaled by slope
  or by (1 - valley-ness) where valley-ness is a function of log drainage
  area, so channels stay smooth and ridges get rough; interpolate macro
  height with a smooth (bicubic) kernel; optionally add a narrow carve along
  the receiver line proportional to A^0.5.
  Cost per point: one bicubic sample (16 reads) + 2-3 noise octaves.
- Tile-based erosion (arXiv 2210.14496) uses a graph stream-power model with
  a height-constraint map for tile-based terrain; details not read. _sourced_
  (abstract only).

## Pitfalls

- Pits left in the macro map: lakes or flow dead-ends; fill first. Eps on
  flats or channels run in straight diagonals. _sourced_ (Barnes)
- D8 on a square grid: valleys align to 8 directions, look combed. Jitter
  the grid, warp the lookup, or add domain-warped noise. _inferred_
- Too-large K*dt or too-high uplift: everything is one deep canyon system;
  too low: bumpy noise left over. _inferred_
- Seams: macro map must be global (not per chunk), or neighbours disagree.
  _inferred_
- Macro heights are not integers; detail must be deterministic from (x, y)
  so any chunk reads the same value. _inferred_

## Not reached

- Cordonnier 2016 / Schott 2023 timing tables and grid sizes; Braun-Willett
  original; Hans Beyer text; Génevaux full paper. Next round: read them.

## Sources

- Barnes 2018, parallel landscape evolution (B&W, depressions, timings): https://arxiv.org/pdf/1803.02977
- Barnes et al., Priority-Flood: https://arxiv.org/abs/1511.04463
- Cordonnier 2016 (abstract via search): https://diglib.eg.org/handle/10.1111/cgf12820
- Schott 2023 code/README: https://github.com/H-Schott/StreamPowerErosion
- Génevaux 2013: https://hal.archives-ouvertes.fr/hal-01339224
- Lague: https://github.com/SebLague/Hydraulic-Erosion
- Tile-based erosion: https://arxiv.org/abs/2210.14496
- Blocked (not in allowed domains): hal.science, sciencedirect.com, www.cs.purdue.edu, h-schott.github.io, fastscape.org, ar5iv.labs.arxiv.org
