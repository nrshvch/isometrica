# 10c-light - the owner's three faults in the light

The owner looked at 10b's hours (CONSTRAINTS.md, last section: read his
words first). Three things, all in the light; nothing else.

## 1. A cloud's shadow hides the shadows under it (as 2D)

10b's review fix made cast shadows stay under a cloud. That was an
improvisation and is wrong: 2D hid them on purpose. Find how 2D did it
(the 2D view is deleted on this branch: `git log`/`git show` for
`client/lighting.js`, the shadow and cloud code, the rendering skill's
history) and write what it did in the report before changing anything.
Then: under a full cloud no tree's or building's cast shadow is seen;
at a cloud's edge they fade with the cloud. Round 1's fault must stay
fixed: open ground under a cloud is never brighter than with no cloud,
at any hour. (A shadowed pixel coming up to the cloud's level is what
hiding means, and is fine.) Keep play3d's "a cloud never brightens" and
add "no cast shadow under a full cloud".

## 2. A cloud's shadow falls by the sun

Clouds stand at a height in the sky; their shadow on the ground is
where the sun's ray through the cloud lands, so it slides as the sun
goes round, far at a low sun, under the cloud at noon. Pick a cloud
height that reads well (say so), project the cloud field along the sun's
direction in `sky.js` and the shader, on relief too (a point's own
height counts). By night the moon's direction, if cloud shadows show at
all. The wind still drifts them. Unit test: the offset by hour and north.

## 3. A mountain casts its shadow

The shadow map reaches too short for relief (10b's report: shadows of
~85 tiles against a box of 80; now 150 but relief is not in it at far
levels - check). Today a tree on a crest throws its shadow far onto lit
ground while the mountain throws none, so the tree seems to hang. Wanted:
the relief itself shades the ground, trees, buildings, roads and cars
behind it, moving with the hour, to the fog, at every zoom; a tree's
shadow inside the mountain's is not seen; no acne on slopes facing the
sun at a grazing angle, no light leaking at chunk edges or under skirts.
Design is yours; weigh at least: the ground's chunks (a coarse level) in
a second, wide shadow map; shade from the heights (a horizon angle or a
short ray march over a height texture in the shader); shade baked per
chunk by hour on the worker. Costs count (`knowledge/world-costs.md`,
pan3d's bounds): measure calls, triangles, main-thread ms before and
after; the day running must not re-mesh the world. Stand-in chunks must
not pop in light when the real chunk comes.

## Verify

Shots in this folder (jpg): a mountain with trees on its crest at
Morning, 10:00, Evening and Night, near and far; a cloud over a wood at
Noon and Evening; one cloud at three hours showing its shadow slide.
play3d checks for 1 and 3 (a pixel behind a mountain at a low sun darker
than the same ground at noon by more than the slope's own shading
gives; find a place on seed 9). Unit tests for the numbers. Docs:
`docs/view.md`, the rendering skill's weather.md, CLAUDE.md lines made
wrong. REPORT.md: 2D's behaviour as found, design and why, costs, what
differs from 2D (list every difference: the owner decides, not you),
what is not verified.
