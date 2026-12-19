# Round formats and the review rubric

## A round's folder: `rounds/NN-slug/`

- `a.mjs`, `b.mjs`, ... - one option each. Default export:
  `{ name, replicates, height(x, y) }`: `height` the grid point's height
  in steps (<= 0 water), deterministic, cheap (it is called ~1.3 M times
  by `terrain:measure`; the game calls it per grid point). A macro map is
  built once at import, its size and build time said in OPTIONS.md.
  Shared helpers in `rounds/NN-slug/lib.mjs`; nothing from `src/` changed.
- `OPTIONS.md` - below.
- The pictures the owner picked, copied small (`--px 512`); the rest
  stays in `terrain/out/` (not committed).

## OPTIONS.md

```
# Round NN - <question>

Track: A|B|C|D. Research: knowledge/<notes>.

| Option | Replicates | land | largest | top5 | region sd | relief f/r/h/m | max |
| game   | -          | ...                                                   |
| A ...  | <whose>    | ...                                                   |

## A - <name>
<two lines: the idea, whose it is>. Look at: <one line>.
Reviewer: <its verdict in one line>. Cost: <macro map size, ms to build>.

## Asked of the owner
<the choice to make, in one or two lines>
```

## The review rubric (`terrain-reviewer`)

- **Believable** 1-5: 1 noise texture; 3 plausible from afar, giveaways up
  close; 5 could be a real place.
- **Varied** 1-5: 1 one texture everywhere; 3 some regions differ; 5
  continents, seas, ranges, plains and island chains each of its own.
- **Playable** (tested, not guessed): enough flat-ish land near coasts and in valleys for
  cities; nothing the tile ground cannot draw (or the cliffs it makes are
  where cliffs belong).
- **Targets**: CONCEPT.md's table.
- Giveaways to look for: repetition, round blobs, the same island
  everywhere, straight or grid-aligned coasts, uniform noise grain, ranges
  that go nowhere, mountains in the sea, plains with no rivers' logic, lone cones
  where a massif belongs, peaks without snow.
