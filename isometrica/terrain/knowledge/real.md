# The real Earth in our tiles (round 02, 2026-12-14)

`tools/real.mjs` lays a place's elevation (Terrain Tiles, terrarium PNGs,
zoom 12: a pixel ~26-38 m) at the world's middle, a pixel a tile, 9 m a
step (a tile ~3.5 steps wide: the game's proportions at ~30 m a tile).
`terrain:measure --source terrain/tools/real.mjs` and `iso.mjs` take it
like any option (`TERRAIN_REAL=alps|dover|monument|drakensberg|fjord|plains`
or `lat,lon`). Host: s3.amazonaws.com (allowed). Data: SRTM, ETOPO and
others; attribution per the Terrain Tiles' terms before anything ships.

Measured, a 512-tile window, edges between grid points (_measured_):

| Place          | steps 0/1/2/3+ | relief f/r/h/m (32-tile cells) |
| -------------- | -------------- | ------------------------------ |
| Alps (Zermatt) | 36/43/14/7%    | 0/0/0/100%                     |
| Drakensberg    | 43/40/12/4%    | 0/0/3/97%                      |
| Sognefjord     | 62/32/6/0%     | 0/1/9/91%                      |
| Monument V.    | 84/13/1/2%     | 2/30/34/35%                    |
| Dover          | 85/14/1/0%     | 0/37/30/33%                    |
| Paris basin    | 94/6/0/0%      | 33/40/26/1%                    |

- Real mountains at this scale break into many small walls (the Alps'
  window: 5,760 wall faces in 128²): how walls are drawn matters as much
  as where they are.
- A 30 m DEM smooths the sheerest cliffs (Dover's chalk is under a tile
  wide): sea cliffs and mesas need the generator's own sharpness.
- Relief targets per landform come from here, not from guesses.

## At city-sim's scale (2026-12-14, owner: "pick the scale with city-sim in mind")

City-sim's buildings set the scale (`tools/scale.mjs`): a tile ~10 m, a
step ~2 m (isobox: a tile 32 units, a storey 12 px, a step 8 px). `real.mjs`
now resamples to it. Steps 0/1/2/3+, the window w0 (_measured_):

| Place          | steps 0/1/2/3+ | highest, steps |
| -------------- | -------------- | -------------- |
| Alps (Zermatt) | 18/30/21/31%   | ~2,000         |
| Drakensberg    | 25/42/21/11%   | ~1,150         |
| Sognefjord     | 37/54/8/1%     | ~560           |
| Monument V.    | 69/23/4/4%     | ~1,000         |
| Dover          | 76/20/3/1%     | ~60            |
| Paris basin    | 86/14/0/0%     | ~70            |

- At true scale real mountains are a third wall and 2,000 steps (16,000
  px) high: the world cannot be the Earth at 1:1 in height. Either relief
  is compressed (a step worth more metres high up), or the map's landforms
  are smaller than the Earth's - the owner's call, see CONCEPT Scale.
- Horizontally the world (65,536 tiles) is ~655 km: continents are already
  ~60x smaller than the Earth's; a massif is ~10-40 km, a cliff 2-3 tiles
  is 20-30 m of run - "tens of steps in 2-3 tiles" is a real cliff.
