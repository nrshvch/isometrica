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
- Round 02: tuning noise by eye went round in circles (fins, cakes,
  stairs). Measure the real place first (`tools/real.mjs`,
  knowledge/real.md), then build to its numbers.
- Round 02: continents from plates grown into clusters (cratons apart, an
  ocean plate kept between) differ by seed; one-blob-plus-a-ring was a
  template the reviewer spotted at once. Land share is of the disc (18%
  of the square), or the shelves surface and everything joins.
- Round 02: features that break the land (sea cliffs, escarpments,
  mesas) belong where the geology puts them: stretches of a coast with
  coves, an escarpment set back along the coast, buttes in a field - not
  wherever a noise crosses a threshold.
- Round 03: at city-sim's scale (10 m a tile, 2 m a step) the real Alps
  are 2,000 steps high and break at every tile: speckle, not cliffs. Real
  places look like mountains with landforms ~6x smaller than the Earth's
  (60 m of ground a tile) and relief ~6x compressed above 150 m - slopes
  as real, peaks ~400 steps.
- Round 03: walls read as cliffs when a slope's excess is gathered into
  bands (`shape.mjs` breakSlopes: benches at `keep` a tile, a wall every
  ~24 steps): the fjord's sides and the Alps' faces came out as rock
  bands; 12-step bands were still stripes. Local (a 7x7 window), so it
  works on heights made on demand.
- Round 03 (owner): contour bands look weird (terraces, rice paddies);
  1-2 step walls look like Minecraft; TTD's mountains are too pyramid-
  like; the fjord's walls (tall, continuous, along the water) look good.
  The real Alps at 60 m a tile, relief /10 above 150 m (~140 steps over
  220 tiles; target-alps.png) read right.
- Round 03: a sustained slope over 2 a tile must go into walls; no
  smoothing pass removes them (relaxSmall only moves them). So flanks are
  built at <= 2 a tile and walls are placed by landform - valley sides,
  coasts, escarpments, cirques: tall (6+, best 10+), long (12+ tiles), a
  floor at the foot and a bench at the brow (the reviewer, Fable).
- Round 03: a steady slope of 3-4 steps a tile under MAX 2 draws as a
  checkerboard of 1-step walls - the "minecrafty" look. Letting slopes
  stretch to 3 (rock and scree, not drivable) halves the short walls and
  the real Alps read like a relief model (`max2-max3.png`). Shapes: 85 ->
  231 a tile shape set; painted, so cheap. Gully creases rounded
  (gullies.mjs round, norm) - sharp ones read as knife cuts (owner).
- Round 04: gentle lowland cut to whole steps draws its 1-step edges as
  contour rings (a 2% grade at 10 m tiles and 2 m steps: an edge every ~10
  tiles). Knolls of 2-5 steps at 35-70 tiles only shuffle the rings; it is
  the honest look of rolling ground in steps (TTD's too). Left for the
  owner's eye rather than paid for in town land.
- Round 04: the land share and the plate clusters' size are separate
  knobs (`land` the sea level, `grow` the clusters): raising one budget
  for both merged the continents (largest 65 -> 94%). A wider gap between
  clusters (14 cells) keeps them apart at 30% of the disc.
- Round 04: walls under 4 steps relaxed into slopes (iso --minwall 4, at
  MAX 3) take 1-2 step walls on a range from 3,396 to 224 and keep the
  tall ones; massifs capped at 2 steps a tile from the sea end the blocky
  coastal faces (shoreSlope, from b / |grad b|).
- Round 04: lowland rings become river terraces when the land drains: a
  winding network (zero lines of a warped noise, two scales) cut 2-6 steps
  with flat floors turns the 1-step edges to run along the valleys (the
  reviewer's mechanism; gentle-lowland.png).
- Round 04: per-tile classes (snow, rock) draw stair edges on diagonals;
  blending over a band of height and slope with a little noise reads as
  snow lying, not pixels. Relaxing small walls to max - 0.8 (not 0.5)
  keeps rounding from bringing back 1-step notches.
- Round 04: the zero lines of noise make valley networks of loops, not
  trees: far from a main river the side network rings its hills (g4-c).
  Rivers drawn as water and land rising from them read right (gentle-
  lowland); true dendritic drainage needs flow routing or the erosion
  filter on the low country - the next step if the loops stay visible.
- Round 04: hill country from an isotropic multi-octave swell is a moiré
  hash of 1-step edges; a smooth swell (600 tiles, 4 octaves) with the
  erosion filter's gullies running down it - steered by its gradient in
  0.12-steps-a-tile units, since hills are gentler than the filter's 0.3
  threshold - gives ridges and branching valleys (gentle-hills.png).
- Round 04: the low-land step (base 0 -> 1 at the coast) made the shore's
  ease two thirds done at the water: a 3-4 step rim along every beach.
  Eased in (smoothShore), the shore climbs from the sand; sea cliffs at 8+
  steps or none read as headlands (gentle-cliffs.png).
- Round 04: water routed once over the land's broad shape (a priority
  flood on a 64-tile grid from the sea, flow summed downstream;
  drainage.mjs) gives valleys that branch like trees and rivers that
  widen downstream and run to the sea - the noise networks' loops gone.
  Built at import (~5 s); a point asks for its nearest channel segment
  (7x7 cells), meandered by a 22-tile warp.
- Round 04: drainage's own artefacts, each a giveaway: diagonal links
  that cross (an X of rivers), straight channels off flats routed in heap
  order (random tie-breaks and a stronger routing jitter), segments drawn
  straight (Catmull-Rom through the centres), mouths across a bay (ended
  half way to the sea cell), and a seam where the query's window moves
  (reach past the widest profile).
- Round 04: a hard "8 steps or none" on the sea-cliff lift walls in the
  lifted ground inland too (pads); eased over the lift's own size it
  keeps the bluffs and loses the pads.
- Round 04: smooth country stepped in tiles draws its contours as rings;
  V's down the smallest routed channels alone don't break them (64+ tiles
  apart) - spurs and hollows of a few steps at ~50 tiles between them do.
  A "gorge" in the foothills was a trough's rock wall on a low mountain,
  not erosion: walls only from 130 steps up read as fjords, not worms.
- Round 04: walls in a gentle range came from gullies, not the troughs:
  on flanks near 3 a tile, gullies 16 steps deep break the face into
  per-tile teeth; at 8 there are none. A rule easing walls shorter than a
  run (tried) does nothing: on steep ground every wall joins one group.
- Water routed on a coarse grid must see the coast the heights have, or
  rivers cross inlets as canals; and a valley's profile must be picked by
  its reach, not by the nearest channel, or a big river's wide valley
  takes over in a step where the two meet.
- Round 04: a lift added only where the ground is above the sea draws a
  bluff round every hollow that dips under it - right for sea cliffs, wrong
  for a plateau's: an escarpment lifts all its land.
- Round 04: a 1-step contour running diagonally across the tiles draws as
  a dotted chain - tiles with one corner raised, each lit as its own
  diamond. That is the per-tile corner model, not noise; fewer octaves
  don't change it. A low sea cliff (3-8 steps) along a diagonal shore
  draws as per-tile teeth; a tall one (12+) reads as a face.
- Round 04: a land-shape term that varies in 2D (a noise gate, a snap to
  a minimum height) closes rings wherever it fades inland: a sea cliff's
  ring and knolls behind it came from cliffMin's snap and the bluff's
  45-tile variation acting inland, not from the escarpment. Shape a coast
  feature at the shore; inland let it only fade. Highs taken from the
  drainage (distance to the rills) make spurs; noise highs make domes.
- Round 04: detail on gentle ground reads best as noise under the step,
  added before rounding (the contours' edges ragged), not as lumps added
  after: lumps of a step read as a pattern at once. A scan for a landform
  must apply every gate the generator does (mesas: the massif's `away`):
  the only mesa country lay under a massif, so the world had none.
- Round 04: the owner keeps the game's ground lighting: the terrain
  program shapes the ground and leaves its lighting to the game. Judge
  sheets as iso draws them by default (no --corner).
- Round 05: the owner left the streams out (2026-12-15): even routed
  over the ground, they read as climbing and running across the slope -
  routed over the unrounded ground plus roughness but drawn on the steps,
  pits filled (a course climbs a sill out), then slid sideways and
  meandered on purpose. From a hill, water goes straight down the
  shortest way. The reviewer passed them by eye: a drawn line needs a
  measure (does it ever rise on the drawn ground? how far off the fall
  line?) before it reaches the owner. Kept: wide rivers, lakes, tarns.
- Round 07: why round 05's streams climbed - the raw ground is full of
  closed basins (the erosion filter's creases close at their ends; up to
  20 steps deep): on the massif sheet 62% of stream links ran through
  filled pits, so water crossed dry basins and up their sides. Basins of
  1.5+ steps as ponds and lakes full to their lip, shallower sills cut
  through (breaching), no slide or meander: 2% rising, 93% in a crease
  (from 29% and 31%). Measure courses (`iso` prints them), never by eye.
- Round 07: the game starts cities away from water on purpose (startSpot
  wants land all round at 120 tiles) and draws only the sea: median 449
  tiles to the sea, water on the first screen (~45 tiles at zoom 0.5) at
  10% of starts (`tools/startwater.mjs`).
- Round 08: the game's land measured 14/20/27/39% flat/rolling/hilly/
  mountain (32-tile cells) - the brief's "Himalayas everywhere". Two
  sources, about equal: belts and the hill field (convergent edges
  between a continent's own plates, everywhere inside it; hills from a
  7,000-tile fbm over half the land), and the low country's own detail
  (downs 20, knobs 5: with no belt and no hills still 15% mountain, 26%
  hilly). Plains need both cut. A belt scaled to 0.15 leaves a flat
  plain where a massif stood; at 0.32 it stands as low old ridges (the
  Urals). The rivers' reach (riverFlow) also sets their width: 3-5 drew
  20-tile slabs over 5-7% of the land - more water must come from thin
  streams, not a lower riverFlow. Macro-map edits (opt.post) cannot bend
  a line finer than its 128-tile cells. `tools/relief.mjs` maps it.
