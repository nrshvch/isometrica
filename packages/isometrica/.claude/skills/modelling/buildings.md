# Buildings

How it works: `generators` models.md (boxes to a model, levels, rows,
ruins). Converted so far: the village's six farms. Stand-in buildings get
no work: the next building is converted, not its stand-in polished (the
owner).

## Checklist, besides the common one

- [ ] **No lot plate** (the owner, 2026-12-25, not built yet: the farms
      still have theirs). A building stands on the world's own ground. If
      its ground should differ, the tile's ground changes - earth on
      grass, grass on sand - and runs softly into its neighbours, as
      bulldozed earth does (`chunkmesh.js` `earthOf`, the ground's map of
      kinds). See go3d/TODO.md, Farms.
- [ ] Windows, doors, shutters, beams lie in the wall: paint, not boxes.
- [ ] The ridge is a low cap following both slopes, not a board on edge.
- [ ] A tree in the yard keeps its trunk at every level and in every
      state; a crown never hangs over a cut trunk (2D left a pixel of air
      there, 3D shows it).
- [ ] Fields: rows as boxes only at the first level, then in the shader.
      Look at 45, 60, 80 and 100 tiles for stripes and dots, at pixel
      ratio 1: it is worse there than at 2. The field keeps its own gold,
      not the lawn mixed in.
- [ ] On a sloped lot: what shows under and round it (most lots stand on a
      raised foundation: 33 of 38 farms in seed 9's town).
- [ ] The line round it when looked at follows the lot's edge at the
      height it stands at, and hides behind the house, not across it.
- [ ] A tap picks what is drawn: test taps on roofs and barns at tilt 30,
      not only the tile's middle.
- [ ] Stages: footings, frame and scaffold, finished, burnt (three ways),
      rubble as a heap in stubs of walls, not flat coloured slabs.
- [ ] Soot and dust on everything of a ruin, its roof and lot too.
- [ ] Every layout and design looked at, not one; the level check takes
      many lots of three towns, the worst among them, not the clearest.
- [ ] Budget: `models.test.js`, 1000 / 650 / 120 triangles a tile of
      footprint. Farms are already about half of a near town chunk.
