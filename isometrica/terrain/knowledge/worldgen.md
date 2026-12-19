# Earth-like continents and mountain belts (round 01, track A)

Status: page fetches were all blocked (see Blocked); only search-result
snippets were readable. _sourced_ = a snippet said it. _inferred_ = my
reasoning or recall of the literature, NOT checked on the page. Treat
every number below as unverified until a fetch is allowed.

## Our constraint (all three techniques split the same way)

Heights per grid point on demand; 65,536 tiles a side; a macro map made
once (512^2-1024^2 cells, 64-128 tiles a cell = 262k-1M cells, 0.25-1 MB
as Int8/Int16) plus per-point detail noise. _inferred_ The macro map
holds what needs a global view (where land is, plate boundaries, range
axes, distance to them); the detail adds what is local (ridges,
foothills, 1-step bumps). Macro is bilinear/bicubic-sampled per point;
detail must be a pure function of (x, y) and macro values. Existing
`calcZ` has no macro layer at all (see current.md). _sourced_ (current.md)

## 1. Plate-tectonic generators

How: pick plate seeds (Voronoi, often jittered, 8-30 plates), give each a
type (continental/oceanic) and a velocity; at each boundary cell compute
the relative velocity along the boundary normal. Converging: continent vs
continent gives a wide range (Himalaya); ocean under continent gives a
coastal range plus trench (Andes); ocean vs ocean gives an island arc.
Diverging: rift valley or new ocean. Sliding: transform fault, little
relief. Uplift falls off with distance from the boundary. _inferred_

- Cortial et al. 2019: replaces physical simulation with a procedural
  method that approximates subduction and collision to deform the
  lithosphere, continental and oceanic crust, evolves interactively and
  triggers events such as rifting. _sourced_ (abstract via search). A
  follow-up, "Real-time hyper-amplification of planets" (2020), adds a
  controlled subdivision to give landforms at finer scales. _sourced_
  Their planets are moved crust samples on a sphere, stepped over many
  time steps (tens of millions of years); cost is a precompute of
  seconds to minutes. _inferred_
- Undiscovered Worlds: mountains are not just high ground; the map stores
  ridge direction too. Himalaya-style ranges start where continents
  overlap and meander chains across them; Andes-style are harder, so it
  reshapes continents and runs a chain between two coast points. Four
  planet types (small continents, large continents, oceanic,
  non-tectonic). _sourced_ GPL-3.0 code (cannot copy into our repo
  without care). _sourced_
- Azgaar: heightmap from templates or painted blobs, not true tectonics;
  Viitanen thesis: Voronoi plates with boundary-uplift by relative
  motion. _inferred_ (not read)
- mapgen4 does not simulate plates: elevation comes from a painted
  constraint plus distance fields from jittered mountain points, since
  plain noise "doesn't match hand-drawn maps"; noise added after. _sourced_

Cost: Voronoi + boundary classification + distance field over a 1024^2
grid is a few hundred ms once in JS (jump-flood or BFS distance).
_inferred_ Full Cortial-style time stepping is far heavier; skip it.

Fit: do a "tectonics-lite" once on the macro grid: plates, boundary
types, uplift = f(relative speed) * kernel(distance), plus a continent
mask from plate type. Store height, ridge direction, and distance to
axis per cell. _inferred_ Rings of climate (hot middle, frozen rim) are
independent of plates; do not tie plates to rings. _inferred_

Goes wrong: straight Voronoi edges as ranges (polygonal coasts and
ranges, visible 120-degree junctions); one uniform range height; every
boundary a range, so the land is a net of walls; plates all the same size;
ranges that ignore coasts so a subduction range sits inland of nothing;
continents too round. Fix: warp the boundary lines with noise
(section 2) and vary velocity per plate. _inferred_

## 2. Domain-warped fBm, continent masks, ridged multifractal

How: fBm = sum of octaves, amplitude x gain, frequency x lacunarity
(typ. 2.0, gain 0.5, 4-8 octaves). Domain warp (Quilez): evaluate
f(p + fbm(p + fbm(p))), i.e. offset the lookup by another noise; one
level costs 2x, two levels 3x the octaves. _inferred_ (iquilezles.org
blocked). Continent mask: low-frequency fBm (wavelength about the
continent size) thresholded or smoothstepped, so land is 30-40% and
coasts are fractal. Ridged multifractal (Musgrave): signal = (1 -
|n|)^2, each octave weighted by the previous octave's signal, so detail
only grows on ridges, valleys stay smooth. _inferred_

Split: continent mask + warp offsets at macro (low octaves, sampled from
the grid, free per point); upper octaves of ridged noise at detail,
about 4-6 octaves per point, each a simplex lookup. Cost per grid point
about 6-10 noise calls; 2 levels of warp at the macro scale cost nothing
per point. _inferred_ Heights are integers: quantize last
(`floor(h * 16)`) and keep the 1-step neighbour rule. _sourced_
(current.md: the existing noise already keeps neighbours within 1 step)

Goes wrong: ridged noise alone gives chaotic spikes everywhere with no
range structure, same height anywhere; fBm alone gives blobs with no
belts; heavy warp makes swirls and "marbled" coasts; mask threshold at
a flat level gives coasts of tiny islands and lakes; ridge creases show
as sharp V-lines and, at integer steps, as terraces. _inferred_

## 3. Massifs with foothills, not cones or walls

How: shape the range envelope at macro, then add ridges inside it.

- Envelope: height = peak * profile(d / halfwidth), d = distance to the
  range axis; use a wide soft profile (smoothstep or cosine, half-width
  3-10 macro cells) so the range is 200-1000 tiles wide, not one cell.
  Distance fields from jittered points make distinct peaks (mapgen4),
  _sourced_; use many peaks along a line plus noise-varied axis, not one.
- Foothills: a second, lower, broader tier: height of the envelope
  raised to a power (about 1.5-2) so the base is wide and low.
- Detail: ridged noise amplitude scaled by the envelope, so ridges
  grow with altitude and foothills stay rolling. Orient ridges along the
  stored ridge direction (anisotropic noise) so crests run parallel to
  the belt. Optionally erode: uplift + stream-power erosion makes
  dendritic valleys (Cordonnier et al. 2016, uplift and fluvial erosion;
  _sourced_ abstract), but erosion needs a whole grid, so run it only on
  the macro map. _inferred_
- Vary: peak height by segment (noise on the axis), gaps and saddles
  (passes), spurs branching off at angles. _inferred_

Goes wrong: lone cones (point sources, radial profile); thin walls (a
1-cell axis at macro, so the belt is narrower than detail wavelength);
a plateau (envelope clamped); cliffs where macro cells meet (bilinear
creases; use bicubic or smooth the macro map); ranges that end in a
cliff at the plate end (fade uplift along the axis). _inferred_

## Open questions for the owner / next round

- Measure the macro build time at 1024^2 and per-point cost of 6 octaves
  in Node, then pick the cell size (64 vs 128 tiles).
- Whether ranges should be baked into the macro grid as height or kept as
  an envelope + ridge direction (the latter keeps detail in control).

## Sources

- [Cortial et al. 2019, Procedural Tectonic Planets (abstract)](https://diglib.eg.org/handle/10.1111/cgf13614)
- [Cordonnier et al. 2016, uplift + erosion (PDF)](https://www.cs.purdue.edu/homes/bbenes/papers/Cordonier16CGF.pdf)
- [mapgen4 elevation post](https://simblob.blogspot.com/2018/08/mapgen4-elevation.html)
- [mapgen4](https://www.redblobgames.com/maps/mapgen4/), [terrain from noise](https://www.redblobgames.com/maps/terrain-from-noise/)
- [Undiscovered Worlds blog](https://undiscoveredworlds.blogspot.com/2020), [code](https://github.com/fegennari/Undiscovered_Worlds)
- [Quilez, domain warping](https://iquilezles.org/articles/warp/) (not read)

## Blocked

hal.science, www.redblobgames.com, simblob.blogspot.com,
undiscoveredworlds.blogspot.com, iquilezles.org, diglib.eg.org,
www.cs.purdue.edu: all "ENOTFOUND" (not in the session's allowed network
domains). WebSearch worked; its snippets are the only checked source.
