# Plains: how much of a continent is flat, and where the mountains sit

Why: our continents look "like the Himalayas everywhere". Marks: _sourced_ = a
page I read says it; _inferred_ = my reasoning; _memory_ = textbook figure,
not checked. Gaps are named, not filled. Overlaps earth.md (Hypsometry).

## Shares of land (global)

- Meybeck et al. 2001 (15 relief classes, 30' cells): plains 33.2e6 km^2
  (roughness under 5 permille), mountains ~25% of land. _sourced_ via
  snippets, in earth.md. Highly dissected terrain (80-160 permille) is only
  5.8% of land. _sourced_ (snippet). Tibet and the Altiplano count as very
  high plateaus, not mountains. _sourced_
- Kapos/UNEP-WCMC "mountain" is broad: 26.4% of land (the ~24% quoted
  elsewhere), because it counts low-latitude hill country below 600 m;
  GMBA's narrower inventory is about half that area (13.8e6 km^2 of polygons
  = 83.7% of GMBA mountains, so ~16.5e6 km^2, ~11-12% of land). _sourced_
  (Koerner 2017 snippets; the 11-12% is my division by ~149e6 km^2).
- Kapos classes: 1 above 4500 m; 2 3500-4500; 3 2500-3500; 4 1500-2500 and
  slope over 2 deg; 5 1000-1500 and slope over 5 deg; 6 300-1000 and local
  range over 300 m. _sourced_ (earthmap help page, partial; 6 from memory).
  Area per class: NOT FOUND (table in the bioone Kapos/MRD papers, not
  readable here). Rule of thumb: high rugged mountain (2500 m+) ~8-11% of
  land. _memory_
- 2025 global flat/rugged map (slope under 1.5 deg flat cores): Asia has the
  least flat land of any continent, 59% of its area; N and S America are
  below the global average because of marginal chains; Peru is 40.5% flat,
  lowest of the top 30 countries. _sourced_ (ESSD 17, 4331). So even the
  worst continent is ~60% flat; per-continent table is Fig. 8, not read.
- Per-continent plains/hills/mountains split: NOT FOUND as numbers. _inferred_
  from the above: target roughly plains+lowlands 55-65%, hills/plateaus
  20-25%, high mountains 10-15% for Eurasia/Americas; Africa and Australia
  flatter (Australia: almost no high mountains). Treat as design target, +-10%.

## Where the mountains sit

- Young belts lie on plate margins: Andes (~7000 km long, 200-700 km wide),
  Cordillera/Rockies (4800 km, 100-700 km), Alpide belt (~15,000 km, Himalaya
  200-350 km wide). _memory_ (earth.md) A belt is thus ~5-15% of a
  continent's width; Himalaya-Tibet is the one case where a wide plateau
  sits well inland. _inferred_
- Interiors are cratons/platforms and plains: East European Plain ~4e6 km^2,
  mean elevation ~170 m, highest point 347 m (Valdai Hills; another source
  gives 480 m for the Bugulma upland). _sourced_ (Wikipedia). West Siberian
  Plain 2.6-2.7e6 km^2, 2500 km N-S by up to 1900 km E-W, over half below
  100 m, "exceedingly flat and featureless". _sourced_ (Wikipedia)
- Old inland ranges (Urals, Appalachians) are low: hills to ~2000 m. _memory_
- Plains reach the coast on passive margins (Atlantic and Arctic sides, Gulf
  coast) and are cut off on active margins (Andes, Pacific rim). _inferred_

## Plains' own small relief

- West Siberian Plain: a 50 m sea-level rise would flood everything from the
  Arctic to the Ob-Irtysh confluence, ~1500 km inland; Vasyugan bog 51,600
  km^2; rivers (Ob, Yenisei) flood vast areas in spring; many lakes in the
  interfluves. _sourced_ (Wikipedia). Rivers there meander and braid on
  almost no slope. _inferred_
- Local relief over 1-5 km of "tens of metres": NOT FOUND in a source; the
  Hammond/USGS landform papers define plains by local relief (classic cut-off
  ~30 m per 1 km window, _memory_). Treat as a target: plains local relief
  under ~30 m per km, ~10-50 m per 5 km. _inferred_

## Generators (quick check)

- Red Blob mapgen4: mountains are painted by the user, not derived from
  plates; the page does not mention tectonics. _sourced_ Plate-based
  generators put mountain ridges along convergent boundaries and leave the
  interior low. _memory_, not checked; Azgaar not checked.

## How it fits this world

- Height = a continent-scale mask from a macro map (made once, coarse, e.g.
  1024^2 cells of 64 tiles) that holds: distance from an "active margin"
  (not every coast), belt width ~5-15% of continent width, plus a few
  inland old ranges. Fine noise amplitude is multiplied by this mask, so
  interiors keep only ~10-50 m of relief. _inferred_
- Integer steps: at a 25 m step, plains relief of 10-50 m is 0-2 steps. A
  plain needs enough fractional height to show gentle slopes, or it quantises
  into flat terraces with one-step cliffs. _inferred_
- Cost: one mask lookup per grid point (bilinear on the macro map), then
  octave count scaled by the mask: plains need fewer octaves. _inferred_

## Pitfalls

- Uniform fBm amplitude everywhere gives "Himalayas everywhere": every
  tile has hills, no continent has a flat interior or a flat coast.
- Mask too hard: belts become straight walls; leave foothill ramps 100-300
  km wide (the Andes' east side) and let rivers cut through. _inferred_
- Plains with erosion noise only look like badlands; use river-fed lakes and
  wide meanders rather than ridge noise. _inferred_

## Sources

- [Meybeck et al. 2001](<https://doi.org/10.1659/0276-4741(2001)021[0034:ANTFMA]2.0.CO;2>) (snippets only)
- [Koerner et al. 2017, GMBA inventory](https://link.springer.com/10.1007/s00035-016-0182-6) (snippets only)
- [Kapos classes, EarthMap](https://help.earthmap.org/datasets/geophysical/kapos-mountain-classification)
- [Global flat and rugged terrain, ESSD 2025](https://essd.copernicus.org/articles/17/4331/2025/)
- [West Siberian Plain](https://en.wikipedia.org/wiki/West_Siberian_Plain), [East European Plain](https://en.wikipedia.org/wiki/East_European_Plain)
- [Red Blob mapgen4](https://www.redblobgames.com/maps/mapgen4/)
- Blocked/unreadable: pubs.usgs.gov (403), link.springer.com PDF (login redirect), bioone.org (empty).
