# Round 04's account (moved from STATE.md, 2026-12-15)

Round 04 (gentle, V5), in rounds/03-massifs/ (a.mjs on 02-cliffs/world.mjs
and massif.mjs; variant.mjs a bench, its options from env). Done: trough
walls only under a mountain; riverbeds; five continents kept apart (gap 14,
grow 0.2 apart from land 0.24: 30% of the disc, largest 60%); sides bent at
2,500 tiles (bigWarp); mesas only in warm dry country; snow by climate,
lying by shade and hollows (iso); no needles/pits; sea cliffs that wander;
the shore eased, coves; archipelagos; escarpments rarer and uneven;
meandering gullies and walls; iso at MAX 3 with walls under 4 relaxed;
massifs no steeper than 2 a tile from the sea (shoreSlope). Gates 1-2 of
round 04: 3/3.5/4.5/3, 3.5/3.5/4.5/3.5. Since gate 2: river valleys in
the low country (o.valleys, two networks), coves at 45 tiles, beaches
that vary (shoreVary), sea cliffs more often (cliffFrom 0.12); iso relax
0.8/24 iterations (1-2 walls 582 -> 209 on the arctic coast), snow and
rock eased in at their edges. Since gate 3: rivers drawn as water on the main
valleys (riverAt, iso's water), the low country rising from its valleys
to divides (up to o.downs 20 on rolling downs; the isotropic swell only in
hill country), sea cliffs 8+ steps or none (cliffMin). Since gate 4: hill country from
the erosion filter over a smooth swell (o.hills in a.mjs), the shore's
step eased (smoothShore), iso relaxes walls under 5. Since gate 5: drainage routed on a 64-tile grid
(drainage.mjs, o.drain): valleys and rivers from the distance to routed
channels, rivers wider with flow. Since gate 6: rivers as trees (no X, wandering
flats, curves, mouths at the coast), foothills without walls (wallFrom
90), hill gullies that wander, bluffs varied and eased, sand only on
shores, mesas only in the warm middle (mesaWithin 6000). Since gate 7: rills
cut as V's down the smallest routed channels (o.rills 3.5), spurs and
hollows at 50 tiles between them (o.knobs 5), rivers into the foothills
(belt 0.3) and down the troughs' floors, bluffs varied at 45 tiles and
dropping to a beach at river mouths, no trough wall or deep gully on a
foothill (wallFrom 130, gullyFrom 140). Since gate 8: mountain
gullies half as deep (8 steps: no toothed blocks on steep flanks), gentle
slopes gathered into 3-step drops with flats between (o.benches), water
routed over the coast heightOf has (rivers into the drowned gullies'
inlets, no canals across headlands; o.mouth 0.85), valleys ranked by
reach where two meet (no seam where the nearest river changes). Since gate 9:
benches only in patches of hill country (~400 tiles, drops of 2-5 steps,
none on downs, cut by the rills); an escarpment's plateau lifts all its
land, so a gully dipping under the sea there is a valley, not a drowned
inlet with a 13-step bluff round it (the water routed the same); sea
bluffs vary more at 45 tiles; gentle-cliffs back at 33920,28096. Since gate 10: sea
cliffs Dover or none (cliffMin 12, cliffLow 12, cliffFrom 0.02 - more
cliffed coast, all of it tall), mountain gullies 7 (no 6+ walls on the
massif), the spurs and the valleys' rise without fine octaves. Since gate 11:
sea cliffs one long face, the land behind easing down inland (cliffTilt
150, the cliff's switches eased); a renderer option for the owner, one-
or three-corner tiles lit at half (lighting-corner.png: today | half) -
the game's ground lighting, not changed without the owner. Since gate 12:
hill country's knobs follow the drainage (spurs between the rills,
hollows along them - no domes); the escarpment's edge bent at 2200 tiles,
not 700 (fronts, not lobes); a sea cliff's minimum height and its 45-tile
variation at the shore only, its tilt after them - no ring or knolls
behind it. Owner, 2026-12-15: the look OK, the world map very nice; wants
detail - plains with a bit of noise as in the game now, mountain slopes
less clean; then: the grain's pattern showed, and rather than bumps, noise
on the steps' edges. Since: the steps' edges dithered (o.dither in
heightOf's quant: contours ragged, no lumps), rock texture on the massifs
only. The owner asked to see mesas and fjords: mesas widened (mesaFrom,
mesaInland - before, the only mesa country lay under a massif), fjords
added (a.mjs fjord: a massif's troughs drowned up to ~1,500 tiles in);
gentle-mesas, gentle-fjord, gentle-fjord-arctic. Then: fjords walled -
rock 18-30 steps straight from the water, the mountain above; the dither's
scale: the owner picked C, 12 tiles (dither-scales.png). Open next: inland
water - lakes, mountain rivers, waterfalls (round 05, proposed). Lighting: the owner keeps the game's (2026-12-15) - the game lights the ground well; sheets drawn without --corner, and the terrain program doesn't touch lighting. Open: belts 30 (22 averaged; target
3-6), lowland contour rings (see findings), a light comb on long flanks.
Sheets: world-r04-islands, gentle-range, gentle-coast, gentle-lowland,
gentle-cliffs, gentle-hills, gentle-downs, gentle-mouth,
gentle-foothills, gentle-massif, gentle-river.
