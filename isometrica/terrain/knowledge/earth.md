# Earth's numbers (round 01, track A)

Targets for a generated Earth-like world. _sourced_ = a page I read says it;
_inferred_ = my reasoning; _memory_ = textbook figure I know but did not
re-check (host blocked), treat as +-10%. Wikipedia, wikiwand, bioone.org
(Meybeck paper), escholarship.org did not resolve from this session.

## Our world, for translation

Disc 65,536 tiles across, area 3.37e9 tiles^2. _inferred_: if the centre-to-rim
radius (32,768 tiles) stands for equator-to-pole (~10,000 km), 1 tile ~ 0.3 km
and the disc is ~60% of Earth's surface area (~3.1e8 km^2). All shares below
are fractions, so they hold at any scale; tile counts use disc area 3.37e9.
Ring climate: the disc has no east-west wrap, so "around the world" distances
become chords or ring arcs; a ring at radius r has circumference 2*pi*r,
shrinking to 0 at the hot centre.

## Land share

- Land is 29.2% (1931) or 29.05% (2012) of the surface; mean land elevation
  797 m (2012) to 871 m (1931) _sourced_ (arXiv 1810.08658 via search).
- Disc: ~29% land = ~0.98e9 tiles^2 (~31,000 x 31,000 tiles if one block).
  _inferred_. Polar rim: Antarctica is ~9.5% of land _memory_, so the frozen
  rim ring is natural land (a rim of ice-cap continent), not ocean.

## Continents and islands

- Afro-Eurasia ~57% of land _sourced_ (Afro-Eurasia article via search);
  Eurasia alone ~36% _sourced_ (robertlovespi blog); Americas together 28.5%
  _sourced_ (same blog).
- Per-continent shares of land _memory_: Eurasia 37%, Africa 20%, N America
  17%, S America 12%, Antarctica 9.5%, Australia 6%. Largest = ~37%; top 5 =
  ~95%; so islands and Australia-size leftovers hold ~5%.
- All islands (excluding continents, Greenland, Baffin; >0.01 km^2, 131,063 of
  them) total 7.27e6 km^2, ~1% of Earth's surface, ~5% of land _sourced_
  (arXiv 2512.16659; the 5% is my division). Largest there: New Guinea
  7.75e5 km^2 (~11% of island area, ~0.5% of land).
- Korcak law: N(>A) ~ A^-K, K ~ 0.65 (Mandelbrot 1975), the 2025 fit gets
  ~0.65 for 1 to 1e5 km^2 _sourced_. Regional spread 0.5 (African) to 0.75
  (Indonesian islands) _sourced_ (arXiv 1303.1610 via search). Note a flatter
  slope, 0.5, means more big islands. Mind the convention: K on counts, not
  the exceedance b = D/2.
- Disc: one-in-ten-largest-island rule: count ~ (A/Amin)^-0.65. With
  Amin = 1 km^2-equivalent (11 tiles^2), the count of islands above A is
  fixed by K; fit the constant to the ~5% island share. _inferred_

## Distances and oceans (all _memory_ / _inferred_, unchecked)

- Pacific ~19,800 km wide (Indonesia to Colombia) ~ 49% of the equatorial
  circumference 40,075 km; Atlantic ~2,850 to 6,500 km (Brazil-Africa narrow,
  N Atlantic wider); Indian ~ 6,000 to 10,000 km.
- Disc translation: the widest open water should be ~40-50% of a ring's
  circumference, i.e. a gap of roughly 0.4 of the diameter (26,000 tiles) at
  most, usual gaps between continents 0.05-0.15 of the diameter (3,300-9,800
  tiles). Land is contiguous Afro-Eurasia (~57%), which is the one big blob.

## Hypsometry

- Meybeck, Green, Vorosmarty 2001: mountains 33.3e6 km^2 = 25% of land (their
  own figure); plains 33.2e6, lowlands (0-200 m) 19.2e6, hills and platforms
  (200-500 m) 30.5e6, plateaus 16.8e6 km^2 _sourced_ (snippet; garbled in
  places, check against paper). Sum ~133e6 km^2 ice-free land, so:
  plains ~25%, lowlands ~14%, hills ~23%, plateaus ~13%, mountains ~25%.
  _inferred_ (division).
- Elevation bands, share of land _memory_: <200 m ~27%; 200-500 ~25%;
  500-1000 ~20%; 1000-2000 ~16%; >2000 ~11%; >4000 m ~2-3%. Median ~ 400-500 m,
  mean ~800 m (above, sourced), so the curve is skewed: many lowlands, a long
  thin tail of heights. Highest 8,849 m, ocean deepest ~ -10,935 m (memory).
- For integer steps: pick steps so the tail resolves; if a step is 25 m,
  Earth's land spans ~350 steps, mean ~32, shelf edge (-130 m) at -5. _inferred_

## Mountain belts (all _memory_, unchecked except the Alpide figure)

- Alpide belt (Java-Sumatra, Himalaya, Mediterranean, to the Atlantic) ~15,000
  km _sourced_ (worldatlas via search). Himalaya ~2,400 km long, 200-350 km wide.
  Andes ~7,000 km, 200-700 km wide (widest ~ 700 at the Altiplano). Rockies
  ~4,800 km, 100-700 km. Alps ~1,200 km, 150-250 km. Urals ~2,500 km.
- Count: ~5-6 major young belts: Andes, Cordillera (N America), Alpide chain
  (Alps-Caucasus-Zagros-Himalaya-SE Asia), Japan-Kuril-Kamchatka arc, the
  Great Dividing Range / NZ Alps, plus old ones (Urals, Appalachians, Scandes).
  Young belts sit on plate boundaries (subduction or collision), the Circum-
  Pacific and Alpide belts; old ones sit inside plates. _memory_
- Disc ratios: longest belt (Andes/Cordillera, ~15,000 km joined) ~ 0.4 of
  Earth's circumference ~ 0.7 of the disc diameter if scaled at 0.3 km/tile
  (50,000 tiles); widths 100-700 km = 330-2,300 tiles, so belts are wide and
  narrow-versus-long: aspect ~ 1:10 to 1:30. _inferred_

## Shelves

- Shelves cover ~7-8% of the ocean (27e6 km^2), mean width 65-80 km, break at
  120-140 m depth _sourced_ (Wikipedia, NatGeo, EBSCO via search).
- Disc: the sea surface within ~130 m depth is ~7% of ocean; width 65-80 km =
  ~200-270 tiles at 0.3 km/tile, but that is a mean, with wide shelves (Siberia,
  Sunda, ~1000+ km) and none off the Andes. _inferred_

## Coastline fractal dimension

- Richardson/Mandelbrot D: Britain west coast 1.25; Germany land border 1.15;
  Australia 1.13; South Africa 1.02 _sourced_ (Mandelbrot 1967, Science).
  Norway ~1.52 _sourced_ (popular article, weaker). No source found for a
  global average; ~1.2-1.25 is the common figure _memory_. Islands' perimeter
  vs area give D ~ 1.05 in the 2025 paper's fit (H 0.95) _sourced_ (derived by me).
- Disc: a generated coast should measure D ~ 1.1-1.25 by box counting between
  ~1 and ~1e3 tiles; D in [1.02, 1.5] is Earth-like variation. _inferred_

## Pitfalls

- A mean of 800 m with a median ~450 m: noise terrain with a symmetric height
  histogram looks like a Gaussian, not Earth's skewed one. _inferred_
- Land share, not tile share, drifts if the disc is fully land inside the
  rim: check the ring: a frozen-rim ice continent counts toward 29%.
- Korcak with K=1 (too steep) gives dust; K=0.5 gives few huge islands.
  Compare slopes on a log-log plot over 3+ decades. _inferred_

## Sources

- [Self-Affine Scaling of Earth's Islands](https://arxiv.org/abs/2512.16659)
- [Power-law of aggregate-size spectra](https://arxiv.org/pdf/1303.1610)
- [Meybeck et al. 2001, relief classes](<https://doi.org/10.1659/0276-4741(2001)021[0034:ANTFMA]2.0.CO;2>) (read via search snippet only)
- [Mandelbrot 1967, Coast of Britain](https://ui.adsabs.harvard.edu/abs/1967Sci...156..636M/abstract)
- [Atmospheric mass paper, land fraction and elevation](https://arxiv.org/pdf/1810.08658)
- [Continental shelf](https://education.nationalgeographic.org/resource/continental-shelf/)
- [Alpide belt](https://www.worldatlas.com/articles/what-is-the-alpide-belt.html)
