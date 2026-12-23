---
name: rendering
description: The world's weather and wind as numbers by the clock (src/view/weather.js, src/view/wind.js), what is left of 2D's lighting on this branch, and where the drawing lives now - the 3D view (src/view3d, docs/view.md, the go3d program). Load before changing weather or wind, or to find where something is drawn.
---

# Rendering

The world is drawn by the 3D view, `src/view3d/` behind the view contract
(`docs/view.md`; how it is laid out and what it costs: `go3d/knowledge/
threejs.md`; the program: root skill `go3d`). The 2D renderer, its light
(sun by the hour, night lamps, windows, beacons, shadows), smoke, the
camera's quarter turns and the ground's sprite chunks were deleted with the
2D view (go3d step 08); they live on in git history and the 2D branches,
to be redone on 3D (go3d ROADMAP: light by the hour and weather). Redone
since (step 09d; `go3d/knowledge/threejs.md`, The ground and the light):
2D's daytime light and the north's, the clouds' shadows, snow and ice,
in `view3d/sky.js` and `view3d/ground.js`; the hours (step 10b: the day
going by with the clock or held at an hour, night by a moon's light:
weather.md, The hours); a cloud taking the sun's direct light by its thickness (what is cast
under it fading with it) and falling where the sun puts it, the relief's own shadow (step 10c: weather.md,
Clouds and what is cast, The relief's shadow).

## Where

- `src/view/weather.js` - the weather from the game's clock alone
  (`Weather.at`, KINDS, WEATHER, LIGHTNING): read by `src/audio` (thunder,
  the music's weather).
- `src/view/wind.js` - one wind over the city by the world's clock
  (`Wind(now, out)`, `Wind.factor`, `Wind.strength`).

## Must hold

- Everything goes by the game's clock (weather by a hash of when it is), so
  it is the same whenever the game is opened at that time. Nothing of it is
  saved.

## More

- [weather.md](weather.md) - the weather and the wind, and what the north
  did to the light on 2D.
