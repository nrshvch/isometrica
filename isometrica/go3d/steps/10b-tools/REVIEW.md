# 10b-tools - review (commit 42e5142)

**FAIL.** The tools, the grid and the buttons are ready for the owner; the hours are not. Three faults show when he uses them for what he asked ("test the shadows, especially the terrain shading").

Played on a production build, software GL, seeds 9 and 1, by mouse (1100x700, 1000x640) and touch (390x844). 2D compared by its code on `origin/main`, not run. The coordinator's test runs not repeated.

## Must fix

1. **Tree shadows stop at a hard straight edge at a low sun, zoomed out.** The shadow box is +-40 tiles round the point looked at (`view3d.js` SHADOW_MAX); the forest inside is near black, outside plainly lighter. Seed 9, (37905, 30260), Morning: tilt 90 scale 6 (`review-shadow-box-top.jpg`), yaw 45 tilt 55 scale 10 (`review-shadow-box.jpg`). Not noticed at scale 14 and 22, tilt 45; faint at ten o'clock. Fade the shadow towards the box's edge, or reach further.
2. **Clouds light the ground up at a low sun.** Under a cloud flat ground gets 0.3 of the sun and no cast shadows (`sky.js` lit, skyShade); a low sun gives it less. Flat grass, green 0-255, sunlit / clouded / in shadow: 10:00 100/66/42, Evening 59/62/42, 6:00 50/56/42, 21:00 38/42/36. "Cloud shadows" become pale blotches (`review-clouds-pale.jpg`) and wash out a mountain's dark side. 2D had the same formula (engine `shaders.js:946`) but no Evening button. A cloud should never brighten a pixel.
3. **The running cycle jumps once a second.** Sampled each frame for 9.5 s: 10 jumps about 1 s apart, still between. Worked out for a 2.5-tile tree at 7:00, a shadow's tip moves 0.3 tile a jump: 8 px at the opening zoom, about 30 at the nearest, all shadows at once. 2D went on smoothly between ticks (`client/lighting.js` 326-342).

## Change before he looks (small)

4. **Night is too dark zoomed out.** Open grass (10, 24, 14), in shadow (5, 11, 7); the far forest is almost one black (`review-night-far.jpg`). At the opening zoom and nearer it reads. Raise the moon and the night's sky light.

## Lesser

- Words over a selection: plain white, hard to read on pale roofs, covering handles; a road's "too steep" stands at the run's last tile by index, which can be the good end.
- After Done the new road goes red, "too steep", "Nothing of it can go up here" (`review-road-done.jpg`): the tool stays as in 2D, but it reads as a failure.
- Done under the mouse turns pale and looks disabled (`.bar-button:hover .well` beats `.go`); older CSS, not this step's.
- At Evening trees on a mountain's dark side are lit bright (no relief shadow). The grid all but vanishes at night.
- 2D's keys Q, E, T, N are not in 3D, nor were before this step; there was no keyboard zoom to break.

## Checked and good

- **Ground tool**: pull, move, turn and tilt then pull again, Raise repeated, refusals; flat, slope, shore, under trees and buildings. The tile picked at a tile's middle on screen was right 4,800 times of 4,800 (6 places, 8 turns, 4 tilts, scale 34). No z-fighting, floating or sinking seen. Touch pulls handles, pans off them; a pinch keeps the selection. Edge pan follows and stops.
- **Road tool**: level across a slope, a corner turned, built as previewed on its concrete, joined to the main road; "too steep", "occupied" seen. On water not tried.
- **Grid**: reads as a grid on grass, sand, snow, water; fades far out, no wash or moire in stills (motion not judged). Off kept over a reload.
- **Mountain** (36880, 29010), 172 steps high: sides plainly apart at Morning and Evening, but for 2.
- **Buttons** gone; HUD and menu fit a phone; no page errors. Default light takes the old path (`sun(STILL)`); not compared to the bit here.

## The builder's choices

- Relief's cast shadow left out: sound (about 85 tiles of shadow against an 80-tile box, so it would come and go with the camera). Shade from the heights, as its own step.
- Keep the handles, marks through buildings, preview colours, hours in the menu. Change the moon's strength (4).

# Round 2 (commit 3568847)

**PASS.** All four findings of round 1 are fixed, looked at in the running game (production build, software GL, seed 9, 1000x640, mouse), the old build beside the new one. One small fault came with the "after Done" change; mend it before the owner looks if there is time.

## Should fix (small)

- **After Done the selection is hidden but still takes the pointer.** The hint says "Tap the ground for the next", but a tap on the hidden run's own tiles does nothing, its refused, still empty end included. A drag that starts on a tile beside the new road pulls an unseen handle instead of panning: a red block sprang up and the map stood still. Repro: Road at (37797, 30115), pulled to 30109, Done; tap (37797, 30109); drag from (37798, 30111). `handling()` in `view/tools.js` does not know it is hidden. While it is, a tap should place it anywhere and a drag should pan. A tap elsewhere works.

## Round 1's findings

1. **Shadow box: fixed.** No edge at Morning and Evening from above at scale 6 and 7.3 (the furthest), at 55 degrees scale 10, nor at the lowest tilt (`review2-box-top.jpg`).
2. **Clouds: fixed.** Full cloud against none over a whole frame by the town, ten hours: no pixel's green up by more than 2. Flat grass, open/clouded: Noon 109/66, 10:00 100/66, 7:00 67/64, Evening 58/58. Cloud shadows read well by day, faintly at 7, and at Evening only on what faces the sun (`review2-clouds-evening.jpg`).
3. **Running day: fixed.** Once the sky lightens the light moves several times a tick (17 changes in 8 s, as many as software GL drew); deep in the night once a tick, the moon standing still. Held over a wood: 0 frames drawn in 5 s. Smoothness on a real GPU not seen.
4. **Night: fixed.** The wood reads far out and near, trees apart from ground (`review2-night-far.jpg`, `review2-night-town.jpg`). Open grass green 24 -> 39.

Lesser ones: words on their plate read on grass, earth and by night; "too steep" stands over the refused tiles (`review2-road-refused.jpg`); no red road after Done (`review2-road-done.jpg`); trees on the mountain's dark side are dark at Evening, a few by the crest still white (`review2-mount-evening.jpg`).

## Regressions looked for

- Shadows at 7:00, 10:00, 13:15 and 20:00, scales 10 to 90, old and new side by side: same sharpness by buildings, no acne, nothing standing off its shadow; far out they now reach the fog. Trees on slopes at noon: no odd dark ones.
- Ground tool: pulled by a corner, raised, quoted again, by day and night: as in round 1. Grid by day unchanged. Touch not played again. No page errors.

## Differences from 2D

- Cast shadows staying under a cloud: accept; it is what keeps a cloud from brightening.
- Brighter night: accept; there are no lamps.
- Selection hidden after Done: accept the look, with the fix above.
- The night grid is pale where the owner asked for "blackish": sensible, or it would vanish, but strong at the near zooms. Tell him.

Outside the step: the city's border line shows through the fog on the sky at the furthest zoom, lowest tilt (its material takes no fog).

## Round 2, the fix replayed (commit 284bdfe)

**The after-Done fault is fixed; PASS stands with nothing left to mend.** Production build, software GL, seed 9, 1000x640, mouse.

- (a) Road at (37797, 30115) pulled to 30109, Done, tap (37797, 30109): the selection is placed on that tile, shown with its handles and "too steep".
- (b) After Done on a second run, (37801, 30115) to 30111 (so not the first repro's own tiles): a drag from the tile beside it, (37802, 30113), pans the map (3 tiles), and so does one on the new road itself; nothing red, the selection stays hidden. A tap on a built tile then places it there: "occupied".
- (c) A shown road selection pulls by its handle and moves by its body, the camera still; the ground tool's too, before and after a Raise. No page errors.
