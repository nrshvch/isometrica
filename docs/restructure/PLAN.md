# The restructuring into packages and applications

The owner's aim: the code cut into visible pieces with tests round each, so
that work on one part cannot quietly shift another. A branch a phase, each from
the last commit of the one before, to be merged as one chain:
`claude/packages` (phase 0, from `claude/ground-3d` at `7008b60`),
`claude/packages-1`, `-2` and on.

- `AUDIT.md` - the import map and what stands in the way, at `7008b60`.
- `BASELINE.md` - every check and build and what it gave: what each phase
  must give again. `tools/` made both.

Status: **phases 0 to 8 done** (8, the economy: `ECONOMY.md`). Next, by the owner's
word of 2027-01-01, a phase of its own on `claude/packages-9`: the city out of
the world, which knows no rules and is there for games to be built in
(`CITY.md`): **phase 9, by its design B, under way** (the owner's pick).

## The target

```
package.json        the repo's management only
apps/
  city-sim/         the game's screens, its start, its saves Worker, deploy
  lab/              pages to look at and debug the packages
  server/           the world's server, on Cloudflare (from city-sim/worker)
packages/
  shared/           general utilities, many libraries in one package
  world-sync/       a world kept the same on many machines: replica, shares,
                    interest, schedule; later the transport's interface and
                    the entity
  engine/           the 3D engine on three.js; reactive-property
  terragen/         a seed -> the world's height map; knows no world
  ground/           the ground in three axes: its store and its mesh
  isometrica/       the world, headless: core, citygen, data, traffic, the
                    generators. Runs on a server
  isometrica-view/  the world drawn and heard: view3d, view, worldmap, audio
  city-sim-rules/   the city builder's rules, headless, no screens: the
                    game and its server both use it
```

Who may import whom (lint; everything not listed is refused):

| package                      | from                                           |
| ---------------------------- | ---------------------------------------------- |
| shared, `events` in it       | -                                              |
| world-sync, terragen, engine | shared                                         |
| ground                       | terragen, shared                               |
| isometrica                   | ground, terragen, world-sync, shared           |
| isometrica-view              | isometrica, engine and what isometrica may     |
| city-sim-rules               | isometrica, shared                             |
| apps/server                  | city-sim-rules, isometrica, world-sync, shared |
| apps/city-sim                | every package                                  |
| apps/lab                     | every package; of city-sim-rules, its world    |

No package imports an app, no app another app. The generators
(`shared/gen`) are numbers without three, and the traffic needs the vehicles'
sizes from them: they are the world's, not its view's. The tools both apps' browser tests use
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
  `engine-three` and `three`. The world and its view are two packages: the
  core is clean of the view already.

To reserve now: `packages/world-sync`, `packages/city-sim-rules`,
`apps/server`, the world and its view as two packages, and the traffic moved
out of `src/view` into the world.

Where the server's code goes:

| now                                                          | then            |
| ------------------------------------------------------------ | --------------- |
| `core/{server,mirror,share,sharehub,shareclient,serve}.js`   | isometrica      |
| `view/host.js`                                               | isometrica-view |
| `city-sim/worker/{world,shares}.js`, wrangler's env `shares` | `apps/server`   |
| `city-sim/worker/{index,saves}.js`                           | `apps/city-sim` |

What counts as the city's rules: the tick's length, whether the city goes on
while the player is away, the city's area, the choice of a start. Screens:
`src/ui`, prompts, how money is written. The economy (prices, taxes, people,
jobs: `core/city*`, `core/config.js`, `data/`) is isometrica's today and tied
into building and ground: taking it out changes code, a phase of its own
after phase 6, into `city-sim-rules` (done: phase 8, `ECONOMY.md`).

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
- `apps/server/src/shares.js` repeats what `core/sharehub.js` does.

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
- [x] The owner's word on this plan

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

- [x] The old ground removed, checked by another agent. Its thirteen tests of
      cliffs run on the new ground now; the frozen prints round to 1/1024 of
      a tile, so a shift under half of that passes.
- [x] Moved, checked by another agent: the game's build the same to the byte
      but for a path in a comment; the same tests, dependencies and Workers.
- [x] Lint refuses to start with a folder in `apps/` or `packages/` that has
      no boundary.
- [x] CI: run 52770080880 on `a8800ff`. On the way a check of play3d was found
      to fail by chance on a slow machine, on commits of documents alone too: it
      counted the world's ticks past the save. Its bound is the same.

A push that touches the lab alone no longer deploys the game. Every push that
touches a package deploys both, until phase 7.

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

### 5. Engine, world-sync, shared, the view, the rules, the server

1. `packages/engine` one package. `events` to `shared`: the
   headless core needs it, and by its bare name it clashes with node's own.
   `namespace` goes into isometrica, whose core and data alone use it.
2. `packages/world-sync` from the four libraries, their tests and benches.
3. Home-made utilities into `shared`, each with tests and a bench (AUDIT 9).
   Hashes are never merged: another hash is another world.
4. `packages/isometrica-view` cut from isometrica; the traffic stays with the
   world.
5. `packages/city-sim-rules`, used by the game and the server.
6. `apps/server`; the saved city it reads from the game's saves handed to it,
   not imported.

Verified: the checks; the game's Worker bundle the same; the server's bundle
without three; `test:server` as far as it went before.

### 6. Tests by boundary

Every package its own `npm test`, run alone. Tests are added; the code they
are of does not change.

- [x] `npm run test:alone`: each package's tests, the world's headless ones too,
      with only what it may import and declares. In CI. The game and the lab
      have none to run so: theirs are in a browser.
- [x] The world and the server load no view, no three, no mesher: every import
      followed to the last (`test:core`, `npm test -w server`).
- [x] The test tools refuse a scene, a size, a name or a flag they do not know,
      and `test:3d` a golden without its scene.
- [x] The gaps the verifiers of phases 2 to 5 found by small breaks: world-sync,
      `events`, reactive-property, `engine/three`, the rivers' edges, the rules'
      area; the generators' seeds and what they make, by value.
- [x] The headless tests on the ground players stand on too, Terragen's Earth:
      `npm run test:earth`, in CI; twelve cities, what comes of each by value.
- [x] `test:server` tries what it means to and cannot hang; it runs the server
      itself, in CI. What is wrong with the server it tells as `known wrong`.
- [x] `test:pan3d` holds what is the same on any machine: what is meshed and
      held with the camera at rest, holes in motion, the ground's time against
      a yardstick; its brief form in CI. Nothing got slower since `7008b60`
      (`BASELINE.md`, After phase 6).
- [x] What the first half left: every file of the world loads in node; the walk
      over imports follows a Worker's file and tells of an `import()` it cannot;
      an app with no row in `test:alone`; the cars and their atlas by value.

Old faults, there before the restructuring and left for after it (the owner's
word, Decided 6), each held as it is by a test unless it says otherwise:

- The world: on the Earth 6 of 40 first towns, as the game draws them, and 2 of
  40 cities have roads side by side that do not meet, so that the traffic
  cannot get everywhere, the same at `7008b60` (skill `citygen`, Not right yet;
  three held by `test:earth`). On the noise none of 48.
- The server, five things: `apps/server`'s skill, Known wrong. All but one are
  held by `test:server`.
- Two more, each a test marked `it.fails` till it is put right: an event
  fired again by one of its listeners passes the next one over (`shared/events`);
  a property given another to hold still follows the one it held before
  (`engine/reactive-property`: `unsubscribe` takes nothing off).

Left in the tests and notes:

- Of 26 small breaks of the ground, the slopes and the generator the verifier
  made, ten were caught by no test. Five are now (`core/slopes.test.js`: the
  shore, a tile past the steepest, a road's surface by the sea, the way a ramp
  is driven, who crews ground cleared over a share's edge). Five are not:
  `grade` not trying the lower of two levels (`citygen/grade.js`); how much of
  the land a levelling may drag, 380 for 400 (`citygen/ground.js` `MAX_DRAG`);
  sites taken on land a step steeper (`roughFits`); how much a pump is drawn to
  the water (`citygen/water.js`); and heights rounded down (`terragen/ground`),
  which breaks nothing: they are whole.
- `packages/isometrica/multiplayer/knowledge/gaps.md` names files as they lay at
  the commit it was read at (`city-sim/worker/shares.js` for one): by that
  program's own rules it moves them itself, all at once, when it catches up.

### 7. Deploys

The game and the lab deployed only when they or a package they depend on
changed. Verified by trial pushes: one that touches each, one that touches
neither.

- [x] Each workflow's `paths` leave out what is of no build: notes, tests,
      benches, tools, the programs' folders, and of the lab `city-sim-rules`.
      Everything else of `packages/` deploys both, a new package too.
- [x] `npm run test:deploys`, in CI: each app tested and built again, and its
      Workers, without what its `paths` leave out, to the same bytes.
- [x] `checks.yml` in jobs side by side, play3d's in six by seed and part, each
      part held to be played once; a step that fails hides no other. A push stops the checks of the one before it on its
      branch, but on main.
- [x] Trial pushes: each app, a package of both, the rules, notes and a test.

Not seen: a push to main and a tag (unchanged but for the paths, which GitHub
does not look at for tags). GitHub looks at the first 3,000 files of a push
only: after one larger, start the deploys by hand.

## Decided by the owner (2026-12-30)

1. `shared` is one package, for small utilities that do not deserve their
   own, `events` among them. The generic multiplayer is a package of its own,
   `world-sync` (on 2026-12-01 it was to be the engine's).
2. The city builder's rules are `city-sim-rules`, shared by the game and its
   server; the economy joins them in a phase of its own after 6.
3. The old ground goes in phase 1.
4. isometrica as one package or more: left to us. Two, the world and its
   view, rather than a line inside one. The traffic is no third: it stands on
   the core's roads, and the server is to run it.
5. A branch a phase.
6. (2026-12-31) The result is to be the same as before the restructuring, old
   faults included: one that was there before is not put right now, a new one
   is. The old ones known are listed under phase 6.
