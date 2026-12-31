# isometrica-view

The world of [`isometrica`](../isometrica) drawn and heard: the 3D view, what
stands between a view and the world, the map of the world and the sound. It has
no game of its own and no screens, and the world runs without it.

- `src/view` - the view contract and what is kept over it: picking, the
  player's tools, where the world runs, the weather and wind as numbers (see
  `docs/view.md`).
- `src/view3d` - the 3D view on three.js (the go3d program; the 2D view
  was deleted in its step 08 and lives on in git history).
- `src/worldmap` - the map of the world, seen from above, on a canvas of its own
  (see the worldmap skill).
- `src/audio` - what the game plays when (see the sound skill).

A game depends on it by path (`"isometrica-view":
"file:../../packages/isometrica-view"`) and imports its modules as
`isometrica-view/<path under src>`, e.g. `isometrica-view/view/host`. It is
drawn with `engine/three` (`packages/engine`).

### How each part works

Written down for working on it, as Claude skills in `.claude/skills/` - a
`SKILL.md` each, and the notes it points to:

- [rendering](.claude/skills/rendering/SKILL.md) - the weather and the
  wind as numbers, and where the drawing is now (the 3D view).
- [worldmap](.claude/skills/worldmap/SKILL.md) - the map of the world: its tiles,
  levels, files, shader.
- [sound](.claude/skills/sound/SKILL.md) - the sounds and the music, made
  from numbers, and what the game plays when.
  How the game should sound is worked on as a program, round by round (the
  root [sound-design](../../.claude/skills/sound-design/SKILL.md) skill; its
  state, style and research in `sound-design/`).
