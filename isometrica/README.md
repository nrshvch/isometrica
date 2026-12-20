# isometrica

The world the game is played in (`city-sim`): the terrain, what stands
where - buildings, roads, the surfaces they stand on - the traffic on the
roads, the weather, the 3D view that draws it all, and the generators that
make every model and sound of it. It has no game of its own and no
screens: a game starts it up and puts its own over it.

- `src/core` - the world itself: terrain, the climate (`climate.js`, see the
  generators skill), buildings and roads, cities, the clock, saves.
- `src/view` - the view contract and what is kept over it: picking, the
  player's tools, where the world runs, the traffic (`traffic/`), the
  weather and wind as numbers (see `docs/view.md`).
- `src/view3d` - the 3D view on three.js (the go3d program; the 2D view
  was deleted in its step 08 and lives on in git history).
- `src/audio` - what the game plays when (see the sound skill).
- `src/shared/gen` - the generators: ground, roads, buildings, trees,
  vehicles, animals, stones, smoke as boxes and materials - everything
  there is to see (2D painted them into sprites; go3d makes models of
  them) - and the sounds and the music (`sounds.js`, `music.js`, see
  the sound skill), which share what they are made with (`dsp.js`).
- `src/data` - what can stand in the world, and Peepstown's save
  (`initialcity.js`).
- `src/citygen` - cities generated afresh out of a seed: a tiny town of
  Peepsville's size, a small town, a city of Peepstown's size or Peepsopolis, built up all of it somewhere in
  the world, as a save a game starts a new city on (`index.js` generate; see
  [generated cities](../city-sim/docs/cities.md#generated-cities); the
  engineering notes for working on it are the `citygen` Claude skill,
  `isometrica/.claude/skills/citygen`) - and the city bench to look at them on.
- `lab/` - pages to look at the world without a game: `npm run dev` here
  opens them all from `/` - the sounds and the music, Doppler, the woods
  map, the traffic testbed, the 3D lab and the view contract's page.
  `npm run build:lab` builds them into `lab/dist`, deployed to Cloudflare
  Workers (see the lab skill).

A game depends on it by path (`"isometrica": "file:../isometrica"`) and
imports its modules as `isometrica/<path under src>`, e.g.
`isometrica/view/host`, `isometrica/core/terrain`. It is drawn with
`engine-three` (`engine/three`).

### How each part works

Written down for working on it, as Claude skills in `.claude/skills/` - a
`SKILL.md` each, and the notes it points to:

- [buildings](.claude/skills/buildings/SKILL.md) - buildings and roads going
  up and coming down: building sites, clearing ground, roads being laid,
  surfaces, demolition, blasts, fire, ruins and rubble; and the city they
  make - its area and road network, people, jobs, water, saves.
- [citygen](.claude/skills/citygen/SKILL.md) - cities generated afresh.
- [traffic](.claude/skills/traffic/SKILL.md) - how the traffic drives: lanes,
  junctions, routes, one-way roads, roundabouts, buses; how many cars and
  why; the traffic testbed and `npm run test:traffic`.
- [rendering](.claude/skills/rendering/SKILL.md) - the weather and the
  wind as numbers, and where the drawing is now (the 3D view).
- [generators](.claude/skills/generators/SKILL.md) - buildings out of boxes,
  the ground and the climate's zones, trees, stones, roads, vehicles, the
  farms' animals, smoke.
- [sound](.claude/skills/sound/SKILL.md) - the sounds and the music, made
  from numbers, and what the game plays when.
  How the game should sound is worked on as a program, round by round (the
  root [sound-design](../.claude/skills/sound-design/SKILL.md) skill; its
  state, style and research in `sound-design/`).
- [lab](.claude/skills/lab/SKILL.md) - the lab's pages, how to
  add one, and how the lab is built and deployed.
