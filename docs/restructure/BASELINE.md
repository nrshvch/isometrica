# Baseline at 7008b60 (2026-12-30)

**The line to compare to is `7884983`**, where play3d was made green; what it
changed against the tables below (measured at `7008b60`):

- play3d --prod: 252 ok, 0 FAIL here, 1497 s. CI's own run: see PLAN.md, phase 0.
- unit tests of isometrica: 593 (two new).
- test:3d: the goldens `sea.png` and `tunnel.png` rewritten (0.08% of the
  pixels: sun in a carved cliff's hollows, a tile further into the tunnel);
  `--ground=old` fails its tunnel by the same, and goes in phase 1.
- Builds: the view's chunks differ; take the lists again before the move.

`logs/`, `bundles/`, `repo/`, `../ci.log` were the audit's own and are not
kept here.

Own clone (`repo/`, `npm ci`), Node **22.24.0** here; the repo's `.nvmrc` and CI use 24. 4 cores shared with another agent (load about 3-4): **every duration is rough**. Run by `run-baseline.sh <repo> <logdir>`; logs in `logs/baseline/`, exit codes and seconds in `logs/baseline/summary.tsv`.
D = deterministic, to be compared. N = noisy (timings).

| check              | command                                                  | result                                 | s          | counts                                                                                 | kind, fingerprint                                                                                                                 |
| ------------------ | -------------------------------------------------------- | -------------------------------------- | ---------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| lint               | npm run lint                                             | pass                                   | 5.9        | 0 messages                                                                             | D (but see audit 0.6: globs that match nothing are green too)                                                                     |
| formatting         | npm run format:check                                     | pass                                   | 14.7       |                                                                                        | D                                                                                                                                 |
| unit, shared       | npm test -w shared                                       | pass                                   | 4.4        | 30 files, 300 tests                                                                    | D, names 8f59e933611913f0                                                                                                         |
| unit, engine       | npm test -w engine-packages                              | pass                                   | 0.7        | 4 files, 53 tests (three 33, events 10, reactive-property 7, namespace 3)              | D, names 3ad5b83c4899f5f2                                                                                                         |
| unit, isometrica   | npm test -w isometrica                                   | pass                                   | 42.8       | 56 files, 591 tests: core 53, ground 66, terragen 13, view 119, view3d 333, worldmap 7 | D, names 63c93852777bb4e1                                                                                                         |
| bench, shared      | npm run bench -w shared                                  | pass                                   | 181        | 30 files, 37                                                                           | N; no bounds                                                                                                                      |
| bench, isometrica  | npm run bench -w isometrica                              | pass                                   | 28         | 1 file, 2                                                                              | N; a chunk with a cliff: new 11.7 ms mean, old 21.2                                                                               |
| core               | npm run test:core                                        | pass                                   | 4.3        | 18 ok                                                                                  | D without "n ms": save d0f12b7db6c72a66 (27031 bytes) twice; protocol 07c3adee2a56916f (27007), 4329 frames; log a72bf21f16fc086d |
| cities             | npm run test:cities                                      | pass                                   | 7.8        | 48 ok                                                                                  | D without "n ms": log 66bc2771ae426144                                                                                            |
| traffic            | npm run test:traffic                                     | pass                                   | 2.4        | 11 ok                                                                                  | D without "[n ms]": log 3fcd52a1fbfd97cf                                                                                          |
| shares             | npm run test:shares                                      | pass                                   | 2.0        | 8 ok                                                                                   | D without "n ms": records 8123d61fc0236110 twice; log b53ab080957e85a0                                                            |
| worldmap           | npm run map:world -w isometrica -- --check               | pass                                   | 5.7        | 1                                                                                      | D: 1-24f19041. Not in CI                                                                                                          |
| 3D pictures        | npm run test:3d                                          | pass                                   | 38         | 15 ok                                                                                  | D on one machine: 10 pictures equal the goldens to the byte here (the check itself allows a tolerance); calls/triangles below     |
| 3D, old ground     | npm run test:3d -- --ground=old                          | pass                                   | 39         | 10 ok                                                                                  | D; goes with the old ground. Not in CI                                                                                            |
| view contract      | npm run test:contract                                    | pass                                   | 81         | 32 ok                                                                                  | D: the ok lines                                                                                                                   |
| build, game        | npm run build:city-sim                                   | pass                                   | 5.8        | 351 modules, 55 files                                                                  | D with GITHUB_SHA set: below                                                                                                      |
| build, lab         | npm run build:lab                                        | pass                                   | 5.3        | 330 modules, 37 files                                                                  | D: below                                                                                                                          |
| Worker bundles     | wrangler deploy --dry-run --env="" / production / shares | pass                                   | few        | 5.14 / 5.14 / 727.85 KiB                                                               | D: `bundles/`; nothing was deployed                                                                                               |
| pan                | npm run test:pan3d                                       | **FAIL**                               | 857        | 19 ok, 3 failed                                                                        | N for ms, D for counts: below. Not in CI                                                                                          |
| pan, production    | npm run test:pan3d -- --prod                             | **FAIL**                               | 826        | 19 ok, 3 failed                                                                        | the same three                                                                                                                    |
| server             | npm run test:server -w city-sim                          | **FAIL**                               | -          | see below                                                                              | needs `npm run dev:shares -w city-sim` running. Not in CI                                                                         |
| play3d             | npm run test:play3d -- --prod                            | **not run here** (as asked); red in CI | 3467 there | see below                                                                              | mixed                                                                                                                             |
| multiplayer:status | npm run multiplayer:status                               | runs                                   | 0.2        | a report, no check                                                                     | -                                                                                                                                 |

Core, cities, traffic and shares were run twice here and compared: the same but for the milliseconds. "log" is sha256 of the log without lines starting `>`, empty lines and `n ms` (first 16). CI's log on Node 24 prints the same save, protocol and share hashes, and the two city lines compared are equal: Node 22 and 24 agree.
Test names: `tests-print.mjs` over vitest's json (file name + test name, no directories: comparable after a move); lists in `logs/tests-*.txt`. A moved test keeps its line; a lost one shows.

## Red before anything was moved

**pan3d**, bounds on the ground's ms a frame, on a shared software-GL machine: not evidence of a regression, nor of health.

- dev: FAIL zoom out and in: the ground's part of a frame p99 39.8 ms, worst 48.6 ms (bounds 18, 32: 47 stand-ins put up)
- dev: FAIL pan far, out: the ground's part of a frame p99 24.4 ms, worst 25.5 ms (bounds 18, 32: 276 stand-ins put up)
- dev: FAIL pan far, back: the ground's part of a frame p99 18.8 ms, worst 18.8 ms (bounds 18, 32: 164 stand-ins put up)
- prod: FAIL zoom out and in: the ground's part of a frame p99 30.7 ms, worst 50.2 ms (bounds 18, 32: 47 stand-ins put up)
- prod: FAIL pan far, out: the ground's part of a frame p99 40.3 ms, worst 48.4 ms (bounds 18, 32: 276 stand-ins put up)
- prod: FAIL pan far, back: the ground's part of a frame p99 25.8 ms, worst 52.6 ms (bounds 18, 32: 164 stand-ins put up)
  Counts, the same in both runs: bytes held 76.5, 76.7, 78.2, 85.5, 89.2 MB; chunks meshed 79, 51, 101, 270, 261; stand-ins 21, 0, 47, 276, 164; chunks from the cache 49 of 51; furthest zoom 91 calls, 504698 triangles. (Terragen blocks handed in differ by one in the last phase, 27 and 26: they depend on time.)

**test:server**: run alone it is refused (nothing at :8787). With `dev:shares` up it passes "two pages on the same city", then hangs until killed: the tool's `free()` (servertest.mjs:71) skips terrain type 1, which is grass (terraintype.js: water 0, grass 1, shore 2), finds no tile and orders a road at -1; the share throws "Invalid tiles -1 and -1", nobody answers. In a scratch copy with that test turned to water it still got no answer in 280 s, the share refusing the roads. Its pages are not seeded, so the town differs every run (a town by a shore may get further).
Behind it, the bigger fact, by `diag-server.mjs <repo> <query> 5` (one page, 12 roads round the town):

| address    | the page's copy | checks against the world that came out wrong                            |
| ---------- | --------------- | ----------------------------------------------------------------------- |
| plain      | 12 built        | 0                                                                       |
| ?worker=on | 12 built        | 14 (`mirror.diverged`)                                                  |
| ?server=on | 12 built        | 28; the Worker's log: `tileError 4` (CANT_BUILD_ON_WATER) for each road |

The page's ground is Terragen's, the worker's and the server's the noise's (audit 0.2).

**play3d --prod**, from CI's log of this commit (`../ci.log`, run of 2026-12-30, exit 1, 3466.8 s, 3 of the parts failed): 248 ok, 4 FAIL.

| part    | ok  | FAIL                                                                                     |
| ------- | --- | ---------------------------------------------------------------------------------------- |
| seed 9  | 176 | sunlit cliff falsely shaded: 41 of 450 lit points, at 37095,29334 (bound 3%)             |
| seed 1  | 36  | the same: 23 of 555, at 31866,22299; near town 48 calls > 46 at yaw 0 (587452 triangles) |
| seed 14 | 36  | the same: 343 of 3681, at 41319,16305                                                    |

Compare by check name and count, and by L4's counts. Everything else in checks.yml was green in that run (lint to contract).

## The world's fingerprint

`node terragen-print.mjs <folder of earth.js, ground.js> [seeds]`: sha256 (16 hex) of the raw typed arrays, no Vite, no core; change only the folder after the move. D: run twice for seeds 1 and 9, and under Node 24.24 for 1, 9, 14: the same.
coarse: height as Float64 at 512×512 points, 128 tiles apart, the whole world. fine: height, 4 windows of 192×192 tiles at 31979,27187; 35088,32832; 14544,45936; 45168,40272. blocks: `workBlock` Int16, 8×8 blocks at each. water: `water`/`dry` over the fine windows (seeds 2 and 7 the same: probably none there).

```
seed 1  coarse e1b06c1633b30618  fine ee68261c2775d0aa  blocks 00ebaabd67ac4e3b  water f34685ef2edebef9  land 23.02%
seed 2  coarse b42d675dd7703124  fine ce1940b4015d202d  blocks 7b8b59dd7e5b8f28  water 8123c216413f82bb  land 23.03%
seed 3  coarse fe578f5440339130  fine 49e275ce281bab12  blocks 19adcaddb4278a44  water 80c5b8006bda4f7b  land 23.04%
seed 7  coarse 8885081ff9cd3c5b  fine 63be5acc3b17aee2  blocks 63d0d7dcd369ab88  water 8123c216413f82bb  land 23.05%
seed 9  coarse 1cd417fbfbf09492  fine 1cc0b1882ab76186  blocks 803e4d270ff52ec0  water 80b20440c6d09850  land 23.26%
seed 14  coarse 847b1fd6037554ee  fine eda1d6f121a518a7  blocks 646853a2da7ebb12  water 976a5c24236ab04e  land 23.05%
default seed (the game's) 1
```

**These are Earth seeds.** The game, the lab and the workers always make Earth 1; play3d's 9, 1, 14 seed `Math.random`, which picks a start on Earth 1. Seed 1's row is the map players have; the others prove the generator.

`node world-print.mjs <repo>` (through the core; paths in its `P` change with the move):

```
corners, the noise (no useGround: the core on a worker, a server): 16f10d3ab968ec2d  first tile 1,1,1,1
corners, Terragen seed 1 (the page): 8fd83b297302bbc4  first tile -6,-6,-6,-6
corners that differ: 484736 of 524288
startSpot(Random(1)) 37771,30105 zone temperate
startSpot(Random(2)) 30478,21605 zone temperate
startSpot(Random(3)) 33070,19701 zone temperate
startSpot(Random(7)) 38005,28668 zone temperate
startSpot(Random(9)) 27879,16863 zone temperate
startSpot(Random(14)) 32598,20315 zone temperate
```

(startSpot with `Random(n)` straight from shared/random: not the towns play3d's seeds open on.)

## The 3D scenes' ground

`go3d/goldens/ground.json` holds the triangles' hashes; triangles written out by the run (`logs/3d-print.txt`):

```
bd1e905492953887 cliff.triangles.txt
b177931cbe61a84f sea.triangles.txt
c408d15be48e77aa shaped.triangles.txt
81a5240d65f49fbb tunnel.triangles.txt

ok   box calls=3 tris=26
ok   city calls=69 tris=57816
ok   detail calls=27 tris=87552
ok   detail-near calls=27 tris=740228
ok   sea calls=16 tris=65660
ok   cliff calls=9 tris=49999
ok   sea's ground cast=11088
ok   shaped calls=8 tris=45168
ok   shaped's ground cast=10257
ok   cliff-low-sun calls=10 tris=54658
ok   cliff's ground cast=10151
ok   tunnel calls=10 tris=47892
ok   tunnel-inside calls=11 tris=47894
ok   tunnel's ground cast=10271
ok   emblem left: off the emblem 9541, off its flip 15239; right: off the emblem 9541, off its flip 15239
```

## Builds

`./dist-print.sh <dist>` lists size, sha256, path. City: `GITHUB_SHA=0000000 npx vite build --outDir X` (the version on the splash is the commit: without it index.html's chunk names change every commit). Built twice each: the same to the byte.
A move may change chunk names, hashes and bytes for no reason of substance (module order, names Rollup derives from paths). Compare first the set of files without their hashes, their sizes (within a few bytes), and the .worldmap, font and icon files to the byte.

dist city: 55 files, 8911070 bytes, list 525c7e1f38fe0725 (whole list: logs/dist-city-1.txt)

```
   124995 68a45348904f ./assets/128-512-0-0-CMJD34db.worldmap
    10613 5c6ba6e036d3 ./assets/16-1024-0-0-CgWrI-UP.worldmap
   319503 75dd015f06da ./assets/16-1024-0-1-CjTLFY3H.worldmap
   258436 45dd51e48f06 ./assets/16-1024-0-2-uXw82Yoh.worldmap
    23407 46ff40e3566c ./assets/16-1024-0-3-BP_WjGYk.worldmap
   299319 86962108a2ba ./assets/16-1024-1-0-C19eBCH8.worldmap
   689278 57a0d03c8f52 ./assets/16-1024-1-1-BI7zFcmF.worldmap
   487510 adafde968080 ./assets/16-1024-1-2-BkmcQomj.worldmap
   222471 5d4382d00f77 ./assets/16-1024-1-3-IRa2SPVM.worldmap
   213187 12854e7bd0ed ./assets/16-1024-2-0-Bq4-kZkL.worldmap
   651638 132c8855d35a ./assets/16-1024-2-1-DSB7T1JH.worldmap
   661647 e644a6b32f65 ./assets/16-1024-2-2-CkGJAsKp.worldmap
   367294 2277708da241 ./assets/16-1024-2-3-Cr4hFphU.worldmap
     5245 8e15d4038b76 ./assets/16-1024-3-0-DaBFPOzR.worldmap
   117068 e9ba9b2d2129 ./assets/16-1024-3-1-B3Xe3mKM.worldmap
   131013 edd7adb99847 ./assets/16-1024-3-2-omP273TJ.worldmap
     6682 f629426867b8 ./assets/16-1024-3-3-6RwzHoee.worldmap
   417712 1fca3a326e11 ./assets/32-1024-0-0-Bf5Y-Ey0.worldmap
   318748 622d14384071 ./assets/32-1024-0-1-jU6gQTJx.worldmap
   320113 d34d31bf0758 ./assets/32-1024-1-0-Cdi1N8o1.worldmap
   374155 251870cd6c83 ./assets/32-1024-1-1-C9CmoYP9.worldmap
      936 8cffa12d708f ./assets/ground-CGvdR6u1.js
  1068800 59081cc4f880 ./assets/hold-DnJLhQUU.js
    15511 bb4522f63e66 ./assets/host-6KdBRDSH.js
    41032 d2130ae4ecab ./assets/index-B6-fuSop.css
    26669 03c81a65148c ./assets/index-BoOzw6qH.js
   512142 f9af31ec9450 ./assets/index-DSO_K27R.js
    43395 bb8f970b6d6d ./assets/index-DVP9Ljby.js
   219236 c02b3b082512 ./assets/logic-C9XRLdve.js
      397 e8b045f7870e ./assets/main-BcgXzJak.js
    83094 e97ed5fa47c5 ./assets/map.worker-BAEgUKvA.js
   298848 17422248020b ./assets/server.worker-B5reLGeJ.js
     3346 a73c2c51d181 ./assets/surface-CwvDC5Aa.js
   225135 4c84642e9956 ./assets/world.worker-CN4zhV8k.js
    27160 71b506db36a0 ./icons/apple-touch-icon.png
    30220 d06527d93855 ./icons/icon-192.png
    16849 e09877a8e089 ./icons/icon-512.png
    27476 350f1a04fdf8 ./icons/maskable-192.png
    26707 a420163f1fb7 ./icons/maskable-512.png
     1467 f7d1a459c8cc ./index.html
    12364 ec05743114ff ./logo.png
      873 efae24f7e2fb ./manifest.webmanifest
     5331 47ba51e5c9cc ./sw.js
```

dist lab: 37 files, 2415694 bytes, list bd6a66cfac36f34a (whole list: logs/dist-lab-1.txt)

```
      953 4c837f064e19 ./3d.html
   115745 27f56d7f769f ./assets/3d-CXlqFAzh.js
    11987 8cbdda206505 ./assets/bed-Bw_D_VpD.js
    34029 d7e787c7c1e8 ./assets/closures-DPzxn5zh.js
     8672 4a73779a9a8c ./assets/contract-taYvRUzt.js
   903429 110f4249a609 ./assets/detail-lwn6F5iU.js
     6913 9b2b1f7403ea ./assets/doppler-D82COuVm.js
    31297 720ce585f9fc ./assets/ground-DNJBHhi8.js
      873 c00f5c709ed7 ./assets/index-BG4oZg8s.js
     2392 6dbf3991d313 ./assets/kit-J1oE3dAr.js
     8318 ca086250d045 ./assets/models-JCX-6g3L.js
      711 d2a328404214 ./assets/modulepreload-polyfill-B5Qt9EMX.js
     6629 d9a17c0cc823 ./assets/music-Dtalz75r.js
    15060 652f5651a909 ./assets/pages-Ch6hxw1z.css
   225054 cdd1aa153e88 ./assets/pages-D5YzYgVb.js
   298823 ae3f7e2cdfce ./assets/server.worker-C4HMoem2.js
     2879 5f6ed39de554 ./assets/sounds-BPGml41f.js
    48669 05b9701dda25 ./assets/sounds-yNS36E-c.js
    51281 36f7525007bf ./assets/terrain-Cklpg2Cd.js
    27253 0160389dd708 ./assets/traffic-G-Ut4Jg9.js
     1684 5658a91b9d69 ./assets/trees-CA4kH2u8.js
   264025 25341dbe09e9 ./assets/trees-CQXGRA8D.js
    79138 f9aaefd46942 ./assets/view3d-CD7gMyt0.js
     6460 74cb9b611ad9 ./assets/wake-CLo1rsXt.js
     6405 748505d618c8 ./assets/woods-BklhibMB.js
     3651 29816beb0de4 ./assets/woods-DhDGjIYO.js
    19250 2497b2078f1c ./assets/worker-CRsrp5M1.js
   225118 e3d82260d0b3 ./assets/world.worker-DXzhKTI9.js
     1322 f41b2d348824 ./contract.html
      798 eb81609adcb8 ./doppler.html
     1317 5543c62f5034 ./ground.html
      570 68ca3d620b0b ./index.html
     1723 6fdf7d078127 ./models.html
      716 78b0ae05ea8c ./music.html
      795 fb20925b6f73 ./sounds.html
      882 8c7bbc316aa6 ./traffic.html
      873 a3b91af79a79 ./woods.html
```

Worker bundles (sha256, 16): dev index.js 5c7c44864b70d224, shares world.js 238dcc482c6cb7d5 (paths in comments: will change).

## Not run, and why

- `test:play3d` (any form): asked not to; its state is CI's.
- `test:pan3d` on a real GPU, the gpu-test skill: no such machine here.
- Deploy workflows, `wrangler deploy`/`preview`: outward-facing. Only dry runs.
- `dev:*`, `generate:*`, `map:climate`, `map:world` without --check, `terrain:measure`, `sound:*`, tools/go3d/{measure,turntable,handed}: tools that write files or serve, no pass or fail. `isometrica/tools/genmusic.js` and `gensounds.js` load by `require` and were not tried.
- `npm run format` writes; only `format:check` was run.

## After phase 6 (2026-12-31)

What of the above is no longer so, and why. Node 22 here, 4 cores.

**pan3d.** The three red were this container's, busy at the time: alone on it,
`7008b60` and `8a5bdd52` pass all 22 as they were, twice each by turns. Counts:
the same in all four but for one chunk in 261. The ground's ms a frame, the five
phases' means summed, in the brief form run by turns, four each: `7008b60`
5.8, 6.0, 5.8, 6.1; `8a5bdd52` 6.0, 5.4, 5.8, 5.6; all of the page's script but
the draw 28.1 on average and 25.7. Nothing got slower.

| what             | was                                                  | is                                                                                                                                                                                                                                                                               |
| ---------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| counts           | printed                                              | held for seed 9 with the camera at rest: 17 stops, each till all has come. Chunks meshed on the way 176, wanted 385, the ground's meshes 385 and their triangles 1972330, exactly; all the triangles drawn within a hundredth; none held that is not wanted                      |
| counts in motion | printed                                              | told, but the most chunks wanted (held). What is meshed, put up as a stand-in, back from the kept or handed in goes by who is faster, the worker or the frames                                                                                                                   |
| the ground, ms   | a phase's p99 12, worst 24; with stand-ins 18 and 32 | told. A phase's p99 was 0.6 to 7.5 and its worst 8 to 18 on a quiet machine, 29 on two of its cores: one pause of the process is all of it                                                                                                                                       |
| the ground, work | -                                                    | the five phases' means together at most 11 yards in brief, 8 whole, a yard a fixed piece of arithmetic timed beside every frame; over it, all of it once more on a fresh page, and the less counts: 4.4 to 4.9 whole, 5.7 to 7.3 in brief, 6.2 to 9.9 beside four other programs |
| bytes            | 96 MB in motion                                      | 96 MB at rest (79 there); in motion told: up to 96.1 where frames are long, for what was let go is held a frame more                                                                                                                                                             |
| holes            | none at 45 tiles a second, 5% of the view at 90      | 2% of the view, the mean of the frames, in motion and in drags of 12 frames: a processor four times slower leaves one chunk out now and then                                                                                                                                     |
| pixels drawn     | all                                                  | a fifth each way, but in the drags looked at for sky                                                                                                                                                                                                                             |

The first form of it (`404eec3d`) held the counts in motion, within 4 or 6 in
100, by runs on this machine alone. They are a race: CI's first run, its frames
longer beside its worker, meshed 111 chunks for 73 and was red. Every run now
was made plain, with frames 500 ms longer, with workers 150 ms late, on a
processor four times slower and beside four other programs: three times each in
brief, all green, and whole once each of the first four.

Shown to fail: one chunk in eight drawn twice, one in four never let go (at
rest); no stand-in for one chunk in five (holes); the ground's work twice as
long (13.3 yards, the less of two). What passes: work less than about 1.7 times
as dear with the same counts at rest; a hole in one far frame of a drag's 12 (2%
of the view is allowed, the mean of the frames); and the worker that meshes
three times slower: its time is not the page's, and what comes late is told,
not held.

**test:server** passes, in about 100 s. That it stopped at -1
was the tool's fault; behind it are five of the server's and the page's own
(`apps/server/.claude/skills/server/SKILL.md`, Known wrong). That the two pages
opened on two shares (219688 and 222728 in the log here) was one of them: the
second page brings a first town of its own.

**test:core --size=town --seed=4 --hours=24** failed because 24 hours are 288 s
of its clock and the last command goes at 320 s: never sent, never
answered; and an upgrade takes 50 s of it more.
Under 32 hours is refused now.
