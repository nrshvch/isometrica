# Grown towns (tiny and small town)

`SIZES.tiny` and `SIZES.town` have `grow: true`: the town is grown where it
is asked, on the land as it lies - a plain, a hillside, a hilltop, a valley,
the snowy north - not moved to the flattest land and not bulldozed flat.
The laid-out hamlet and village (layouts.md) still run when a layout of
theirs is asked for (`generate({layout})`, the bench's layout menu).

## Site

`index.js siteAt`: the dry tile nearest `near` within `spread` (40), clear
of the y seam; nothing scored. The window is square, `2·R·margin` with
`R = max(rx, ry)` (town 80 x 80, tiny 42 x 42).

## The lie of the land (`lie.js`, shared/relief)

On the planning grid, typed arrays, once (~1 ms):

- `points` - grid point heights, `(w+1)·(h+1)`, kept in step with every
  cut and fill the growth makes.
- `relief` - per tile `spread` (highest corner less lowest), `mid`, `gx`,
  `gy` (shared/relief `measure`).
- `position` - `mid` less the mean within `0.8 R` (summed-area table): + on
  tops and ridges, - in valleys.
- `benches` - tiles of spread <= 1 with a quarter of the tiles within 2
  steeper than 2: terraces on a slope.
- `toWater` - tiles to the nearest water (BFS, 30 at most).

Read over the disc of radius R round the middle: `range` (90th less 10th
percentile of `mid`), `steep` (mean spread), `top` (mean `position` within
R/4), `water` share, `axis` (x or y, whichever the ground changes least
along), `cold` (core/climate zone arctic or polar).

Character: `plain` (range <= 4 and steep < 0.8), else `hilltop` (top >
0.2·range), `valley` (top < -0.2·range), else `hillside`. Modifiers:
`waterside` (4-60 % water), `cold`. Shown as `plan.village.layout` (e.g.
"hillside, north").

## Growth (`grow.js`)

An agent builds the town the way a player would, a step at a time, each
step recorded in `plan.steps` (`{road: [tiles]}` or `{building: id}`):

1. Main street: the roadable tile nearest the middle, then both ways along
   `axis`, `main·R` long (town 0.75, tiny 0.9), asphalt or gravel, paved in
   the middle.
2. Loop till the people (`villageBeds + min(needBeds, jobs)`, town
   450-850, tiny 30-70) are reached and jobs are not short:
   - fewer than `open` lots offered (town 8, tiny 4), or now and then
     after 6 buildings: a road (below);
   - else the best lot is taken from a shared/frontier `Frontier`
     (Gumbel-max draw, temperature 0.6) and built on.
3. `water.js`, `balance.js` as for the other sizes.

A lot is a free tile beside a road, and the side its road is on. Its score
(`lotScore`): -3·distance/R (x1.6 in the cold: huddled), +0.4 a building
within 2 (clustering, rescored as they go up), -0.7 a step of spread over
1; the character's: hilltop +2.5·position/range, valley -1.5·position/range,
hillside +0.6 on a bench, waterside +0.8 within 3 of water; -4 per R past
1.2·R. What goes up on it: the civic list first while the lot is within
`EDGE_RING` (church, town hall 60 %, market or shop, shop), a farm
(`village` 2x2/3x2/2x3, not in the cold) past 0.8 R now and then, else the
zone's palette (village.js `PALETTES`: centre <= 6, edge <= 11, village) -
homes only while jobs are short.

A road (`growRoad`): up to 14 starts drawn from the road tiles (a dead end
going on, or a side of a flat tile; on the plain only a block, 6, from the
next side street), each routed to a target `length` on, bent sideways by up
to `lateral·length`, by A* (shared/route) over (tile, heading): no tile
beside another road, never beside itself, a step of height only going
straight, at most 0.75 of a step on a turn. Cost per tile by character
(`CHARACTERS`: turn, grade per step of height, near roads, far out): the
plain pays 6 a turn and lays straight blocks; hills pay 5 a step of height
and 1.2 a turn, so streets follow the contours and climb in switchbacks.
Each is scored by the lots along it less its earthworks, plus chance; the
best that can be dug is laid.

## On the ground as it is

- A road tile is flat or a ramp a step up or down where it runs straight
  (`roadAlong`); its corners are cut or filled into `[surface - 1,
surface]`, 2 steps at most a point, the surfaces set as it is laid (no
  `grade.js`; `plan.graded.unmet` is the check that they meet).
- A building stands on a platform: its corners into `[top - 1, top]` for
  the top that moves least, 2 steps at most a point (`platform`).
- Points under roads and buildings are locked: later earthworks may not
  move them (`Ground#shape` refuses).
- `Ground#shape` drags the points round within `leeway`: a step on the
  noise's ground, `max(MAX_SLOPE, as steep as it was)` on Terragen's - so a
  cut is a terrace with a bank, not a hillside flattened.
- No road or building on a tile steeper than 4 (cliff) or with a corner
  at or under 0 (water, shore).

## Testing

`npm run test:cities` runs the sizes on the noise's ground, then `--terragen`:
the grown sizes at a spot of each character (`TERRAGEN_SPOTS` in
`tools/citytest.mjs`, picked off the Earth as it was; a new Earth changes
what they are). Pictures: a plan drawn from `plan.lie.points`, `plan.roads`,
`plan.standing()` and `plan.steps` (a step's prefix is the town then).
