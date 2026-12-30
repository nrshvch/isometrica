# The restructuring into packages and applications

The owner's aim: the code cut into visible pieces with tests round each, so
that work on one part cannot quietly shift another. All of it on the branch
`claude/packages`, from `claude/ground-3d` (`7008b60`).

- `AUDIT.md` - the import map and what stands in the way, at `7008b60`.
- `BASELINE.md` - every check and build and what it gave: what each phase
  must give again. `tools/` made both.

Status: **phase 0; phase 1 waits for the owner's word.** What is marked
_proposed_ is not decided yet.

## The target

```
package.json        the repo's management only
apps/
  city-sim/         the game's screens, its start, its saves Worker, deploy
  lab/              pages to look at and debug the packages
  server/           the world's server, on Cloudflare (from city-sim/worker)
packages/
  shared/           general utilities, many libraries in one package
  sync/             proposed: replica, shares, interest, schedule; later the
                    transport's interface and the entity
  engine/           the 3D engine on three.js; reactive-property
  terragen/         a seed -> the world's height map; knows no world
  ground/           the ground in three axes: its store and its mesh
  isometrica/       the world, headless (core, citygen, data, traffic, the
                    generators), and its look (view3d, view, worldmap, audio)
  city-rules/       the city builder's rules, headless, no screens
```

Who may import whom (lint; everything not listed is refused):

| package                   | from                                                 |
| ------------------------- | ---------------------------------------------------- |
| shared, `events` in it    | -                                                    |
| sync, terragen, engine    | shared                                               |
| ground                    | terragen, shared                                     |
| isometrica, headless part | ground, terragen, sync, shared                       |
| isometrica, the look      | the headless part and engine too                     |
| city-rules                | isometrica's headless part, shared                   |
| apps/server               | city-rules, isometrica's headless part, sync, shared |
| apps/city-sim             | every package                                        |
| apps/lab                  | every package but city-rules                         |

No package imports an app, no app another app. The generators
(`shared/gen`) are numbers without three, and the traffic needs the vehicles'
sizes from them: they are headless. The tools both apps' browser tests use
(`tools/world/page`, `go3d/compare`, `coreloader`) stay isometrica's, exported
by name; `play3d`'s golden and output go to `apps/city-sim`.

## Multiplayer: does the layout fit

The model wanted: one authoritative server for any game; what must be the
same for all is an entity with a record, sent to whoever is near; clients
send intents; ground and clouds come of seed and clock and are not sent.
**The layout fits; the code is not that model yet.** Read at `7008b60`:

- The world's truth is the headless core. `core/share` and `core/serve` with
  all they load: 98 modules, no three, no view.
- Frames carry commands and steps of time, not state: a client's copy plays
  the whole simulation again and is checked by a digest (`core/server.js`,
  `mirror.js`). Records sent by area of interest are to be written.
- `replica`, `shares`, `interest`, `schedule` know nothing of the world and
  import only `shared/typed`. `records` is about what to write to storage: it
  stays in `shared`.
- three.js is not the lab's alone: the game is drawn by `src/view3d`, on
  `engine-three` and `three`. The headless part is bounded by lint, inside
  one package: the core is clean of the view already.

To reserve now: `packages/sync`, `packages/city-rules`, `apps/server`, the
linted line between isometrica's headless part and its look, and the traffic
moved out of `src/view` into the headless part.

Where the server's code goes:

| now                                                          | then                 |
| ------------------------------------------------------------ | -------------------- |
| `core/{server,mirror,share,sharehub,shareclient,serve}.js`   | isometrica, headless |
| `view/host.js`, `view/server.worker.js`                      | isometrica, the look |
| `city-sim/worker/{world,shares}.js`, wrangler's env `shares` | `apps/server`        |
| `city-sim/worker/{index,saves}.js`                           | `apps/city-sim`      |

What counts as the city's rules: the tick's length, whether the city goes on
while the player is away, the city's area, the choice of a start. Screens:
`src/ui`, prompts, how money is written. The economy (prices, taxes, people,
jobs: `core/city*`, `core/config.js`, `data/`) is isometrica's today and tied
into building and ground: taking it out changes code, a phase of its own
after phase 6, _proposed_.

Found, for the multiplayer program, not work here:

- A world on a worker or a server stands on the old noise ground, not
  Terragen's: nothing there calls `useTerragen`. `?worker=on` and
  `?server=on` part from the page's world at the first roads. Neither is how
  the game is played.
- The ground is one for the whole process (`Terrain.useGround`): two worlds
  with different ground cannot live in one server.
- The traffic is stepped by the page alone, with `Math.random`: two players
  see different cars. The farms' animals and bears are the page's too, seeded.
- `view/walker.js` has a place, a floor and the pushing against a wall: the
  movement of a player's record, not the record - no id, heading or time.
- Nobody's rights are checked: whoever has a city's id commands it.
- `city-sim/worker/shares.js` repeats what `core/sharehub.js` does.

## Phases

One at a time: an agent does it, another that did not verifies it against
`BASELINE.md`, a difference is fixed or named to the owner. "The checks" are
CI's (`checks.yml`), both builds and the fingerprints.

### 0. Bearings

- [x] CI green before any move: run 52719069106 on `c54fd40`, play3d whole
- [x] Verified by another agent. The red was mostly the check's error (it
      judged tile edges, not the carved walls); the drawing's fault was small.
- [x] Audit and baseline
- [x] The layout for multiplayer
- [ ] The owner's word on this plan

Left from the CI fix, not seen in the game's views so far: further than the
cliff shadow map reaches (where the fog begins) a tunnel's mouth is lit about
two tiles in where it should be dark. No test covers it. `walls.mjs` alone
does not see the relief's shadow missing (another check of play3d does), and
counts few of the points it leaves out.

### 1. The move

1. The old ground's outputs its successor's tests compare to, frozen as
   hashes; then the old ground removed (AUDIT 4), by the owner's decision for this
   work: it ends his comparison left open in go3d step 17. Verified: the new ground's
   pictures and triangle hashes unchanged, every other test still there.
2. Folders moved with `git mv`: `apps/{city-sim,lab}`, `packages/{shared,
engine,isometrica}`; the workspaces, workflows, wrangler files, tools and
   documents after them. The world's test fixtures kept in the lab
   (`cities/check.js`, `trafficbed`) stay with isometrica.
3. What breaks without a word (AUDIT 0.6), each shown to work by breaking it
   on purpose: lint's boundaries, `.gitignore`'s skills, the denied files,
   `.prettierignore`, the workflows' paths, the test filters.
4. Dependencies declared where they are used (`three`, `shared`, `vitest`);
   `apps/lab` gets its `package.json` here, `build:lab` with it.

Verified: the checks; the lists of tests' names; the builds' files and sizes.

### 2. terragen

`index.js` (`useTerragen`, `startSpot`) goes to isometrica: the one cycle
between packages is gone. `shape.js` goes to the ground (phase 3), which
alone uses it with the core. Tests pin the Earth of seeds 1, 2, 3, 7, 9, 14
to the byte; seed 1 is the map players have. `map:world -- --check` into CI.
Verified: the fingerprints; lint refuses an import of the world.

### 3. ground

Its store and its mesh with an entry each, so that the core loads no mesher.
Its 13 imports of the core and view in tests cut, or those tests moved to
isometrica; the mocks by path checked to still take hold. Verified: the
scenes' triangles by hash; its tests run with isometrica absent.

### 4. The lab

`apps/lab` with its own wrangler file and skill. The runners that drive its
pages (`test:3d`, `test:contract`) go with it; `go3d/handed.mjs`, which drives
the game, to `apps/city-sim`. Verified: every
page opens without an error; the pictures; the build.

### 5. Engine, sync, shared, the rules, the server

1. `packages/engine` one package. `events` to `shared`, _proposed_: the
   headless core needs it, and by its bare name it clashes with node's own.
   `namespace` goes into isometrica, whose core and data alone use it.
2. `packages/sync` from the four libraries, their tests and benches.
3. Home-made utilities into `shared`, each with tests and a bench (AUDIT 9).
   Hashes are never merged: another hash is another world.
4. isometrica's headless part bounded by lint; the traffic moved into it.
5. `packages/city-rules`, used by the game and the server.
6. `apps/server`; the saved city it reads from the game's saves handed to it,
   not imported.

Verified: the checks; the game's Worker bundle the same; the server's bundle
without three; `test:server` as far as it went before.

### 6. Tests by boundary

Every package its own `npm test`, run alone. The gaps: `test:core`'s check
that the core loads no view looks for a folder long gone; `test:server` hangs
and `test:pan3d` is outside CI; the headless tests stand on the noise ground,
not the game's.

### 7. Deploys

The game and the lab deployed only when they or a package they depend on
changed. Verified by trial pushes: one that touches each, one that touches
neither.

## For the owner to decide

1. This layout, `packages/sync` in it: it changes "shared stays one package"
   and "the engine owns the generic multiplayer" (2026-12-01).
2. The economy left in isometrica now, a phase of its own after phase 6.
3. `events` into `shared` rather than the engine: without it the headless
   part cannot be kept from the engine.
