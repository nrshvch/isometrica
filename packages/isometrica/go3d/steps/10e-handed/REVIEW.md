# 10e-handed - review (commit 5d490d6)

**FAIL.** The mirror itself is put right, at the root: I ran the 2D game (8032b30^) beside 3D and the same lake lies the same way round in both (`review-lake-2d-3d.jpg`). Two things in the brief's scope are still wrong: the two-finger twist turns the world against the fingers, while the report and its check say with them; and stand-ins' doors ignore which way the core says a building faces.

## Findings, by weight

1. **Must fix: a twist turns the ground against the fingers.** Fingers 30 degrees clockwise: the right one ends at (587, 400), the ground that was under it at (584, 308). Seeds 9, 1, 14; `review-twist-against-fingers.jpg` (dots: the fingers). `view3d/input.js` onMove passes `-turn` and `Orbit#swing` negates it again. It did so before this step too, but REPORT says "the ground goes round with the fingers", and `play3d.mjs` ("two fingers turned turn", +45) now holds the wrong way in place.
   **2D's twist did not turn at all**: "They do not turn it: a drag from the edge of the screen does" (`client/cameracontrol.js`, onPinch). The gesture is 3D's own: the owner's to keep or drop.
2. **Must fix: a stand-in's door is on a random side.** `view3d/standin.js:259` `front = o.seed & 3`, the seed a hash of the tile; `buildings.js` building() never gets the rotation. Doors on the side `core/replacement.js` FACES says, within 60 tiles of the start: 15 of 61 (seed 9), 20 of 69 (1), 9 of 51 (14) - chance. The brief asks for "a door on its 2D side" and "a building's turn faces as the core says"; the check covers crofts only and the report does not say so. Thumbnails too: `review-thumbnail-doors.jpg`. Older than this step.
3. **Should fix: the night's light now stands behind the scene.** `sky.js` MOON_DIR is toward +x +y, the side the view used to open from. From yaw 225 the walls facing the viewer are all unlit and shadows come at the viewer (`review-night-opening.jpg`, right). The moon is 3D's own; the report does not mention it.
4. Lesser: `engine/three/orbit.js` (`hand`) and `thumbnail.js` (eye and sun) hold the mapping a second time, by hand. Right today.

## Checked and right

- 2D.md's facts are 2D's, read in its code; Q in the running 2D game lands on the side 2D.md calls yaw 315.
- Seeds 9, 1, 14 at tilt 30, px a tile: yaw 225 +x (17,-8) +y (-17,-8); 135 (17,9) (17,-8); 45 (-17,9) (17,9); 315 (-17,-8) (-17,9). A right drag turns as 2D's edge drag did; a pan stays within 4 px of the pointer.
- Cars in the right-hand lane, cab first. Emblems read forwards on both sides at levels 0-2.
- toScreen and ray agree on 25 tiles at 18 poses (seed 1). The ground tool's +x handle pulled two tiles at yaw 225, 45 and 315 took those tiles.
- The sun at 5d490d6 is 2D's formula and always on the viewer's side at the opening view: left at 5, lower left at 10, straight behind the viewer at 13:15, lower right at 17:30, right at 21:30. It stood behind the scene before because the view opened from the far side. Shadows, lit faces and the relief's shadow agree (`review-hill-light.jpg`).
- Clouds: 10 tiles of wind along +x moved the pattern 10 tiles east.
- Snow, shore, water, roads, trees near to far, 15 thumbnails, lab 3d and models pages: nothing seen inside-out. No triangle of buildings, trees or cars wound against its normal (seed 9's view); every lit mesh there is under the mirror.
- Goldens, flipped: city, detail and detail-near differ from the old at edges only (0.14-0.22% of pixels by over 40); box identical. play3d-ground is a new side, so not comparable.
- Yaw 45 poses in play3d, tools and pan3d see the same ground from the same side as before, mirrored: none looks at a wrong thing, but none is the side a player opens on.
- The root mirror is a sound base: three turns winding, normals and the shadow pass itself. The trap is whatever reads three's world space (custom shaders, decompose, billboards built from the camera's axes): through `space.js`. Nothing of the world hangs in `stage.scene`; only `lab/3d/round1` is outside, as the report says.

## Differences from 2D, for the owner

- The twist (1); the doors (2); a moon at all, and its side (3).
- No Q/E quarter turns, no T or satellite button (north up from above), no turning from the screen's edge, no settling on a side (in the ledger).
- 2D's pinch carried the map along and zoomed about the spot between the fingers; 3D's zooms about the middle and tilts. The ledger says "same".
- The view opens at tilt 45 (2D's 30). Thumbnails show a grey stand-in even for the croft, which has a model.

## Not checked

Rubble by eye (my demolish clicks did not go through), falling snow and rain (not drawn), a road's preview by its arrows, night on seeds 1 and 14, words over the city beyond the tool's price, frame rates, a real GPU.

## Round 2 (commit 5e82107)

**PASS.** The findings of round 1 are fixed, the owner's two decisions work, and nothing checked in round 1 broke. No must-fix.

Replayed on seeds 9, 1, 14 (1000x700):

- **Twist:** the ground goes with the fingers both ways: 30 degrees clockwise is yaw 225 to 195, back is 225 to 255, at tilts 30, 50, 85. At 85 the ground stays 0-5 px from the fingers; at 30 it is up to 27 px off, up the screen only (a circle on tilted ground is an ellipse). In the same gesture a spread of 1.6 is scale x1.6, the fingers up lowers the tilt, and with one finger lifted the other pans within 6 px.
- **Tilt:** a fresh start opens at 30, yaw 225. Turned, tilted to 48, zoomed, reloaded: tilt 48, yaw and scale the opening ones. Left at 90 it opens straight down and pans; left at the lowest, 30. Stored rubbish (NaN, 999, -40, empty) opens at 30, 90, 30, 30. `review2-kept-tilt.jpg`.
- **Moon:** at 23 h walls towards the viewer are lit and shadows fall up the screen, away. `review2-opening-night.jpg`.
- **Mapping:** `Orbit#apply` and the thumbnail go through `mirror`; `hand` is only the sign of "as seen".
- **Not broken, at tilt 30:** the axes at the four sides as in round 1; cars 43 of 43 on the right; 35 of 35 taps pick their tile; the ground tool's +y handle pulled two tiles took those two (`review2-tool-tilt30.jpg`). Crofts face as the core says, 101 of 101 (tilt 60). Emblems read forwards on both sides, levels 0-2.
- **Stand-ins' doors:** the builder's count holds: 44 of 44, 69 of 69, 50 of 50 drawn. Seed 9's other 17 had no door in the meshes drawn.
- **Croft's thumbnail:** its model, house at the -y end towards the eye, field behind (`review2-croft-thumbnail.jpg`).

Lesser, by weight:

1. REPORT is wrong that 2D kept nothing of the camera: "its side was not saved". 2D's save held the quarter turn and the tile looked at, and the game opened there (`client/cityman.js` keepTurns, keepView, openWhereLeft; ledger row "opens where the player left off": missing). The owner was not told this when asked about the tilt.
2. A twist at the lowest tilt creeps the tilt up: the fingers' middle wobbles, down counts, up is stopped by the cap. 30 degrees of twist gave 30 to 31.3. The opening tilt is now that cap and the tilt is kept, so it stays.
3. The tilt is kept 300 ms after the camera rests: a page closed sooner loses it (read in `session.js`, not tried).

Differences from 2D, for the owner: the city does not open where it was left, nor on the side it was left (1); the twist as a gesture; a moon at all.

Not checked: a real phone or GPU; rubble; rain and falling snow; a road's preview by its arrows; the suites (not rerun); 10c's own cliff findings.
