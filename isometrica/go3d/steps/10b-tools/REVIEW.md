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
