---
name: gpu-test
description: Runs a build of a game on a real GPU (the owner's runner, a ThinkPad E590: Intel UHD 620, a Radeon RX 550X when asked for) from a cloud session - screenshots, frame times, camera pans and turns, what each part of a frame costs. Use on /gpu-test; whenever a change to how the world is drawn needs many pictures or its speed checked and the container has only software GL (optional for new work); when asked to test on the GPU or on the runner; and before and after any rendering optimization.
---

# Testing on a real GPU

A cloud session has no GPU: software GL draws 1-3 frames a second and ranks
variants backwards. The owner's machine takes jobs as a GitHub runner of the
private repository `nrshvch/isometrica-gpu-tests`: since 2026-12-29 a ThinkPad
E590, before that a ThinkPad X230 (Intel HD 4000), the NAS.

**What it is for (the owner's, 2026-12-29): pictures sooner than software GL
draws them here.** Optional: new work need not go there. Mouse scenarios
(`test:play3d`) stay here.

**For optimizing (the owner's, 2026-12-25): a steady 20 fps at least in every
scene** - 50 ms a frame, the camera moving. `3d-todo.md`, beside this file: the
3D view's numbers on the X230 and what to do about them; none to be trusted
from the E590 yet.

## Which GPU

| GPU            | How             | When                                                   |
| -------------- | --------------- | ------------------------------------------------------ |
| Intel UHD 620  | nothing to give | always, unless there is a reason                       |
| Radeon RX 550X | `--gpu=Radeon`  | its power is needed; the owner's other projects use it |

- Both are reached through Windows: Mesa's D3D12 in the runner's container.
  It takes the card whose name has `MESA_D3D12_DEFAULT_ADAPTER_NAME` in it:
  `Intel` in the container, `--gpu` puts another in its place for the browser.
- Headless Chromium draws on the processor unless told: `--enable-gpu
--ignore-gpu-blocklist --use-gl=angle --use-angle=gl-egl`, and no
  `--disable-gpu`. `shoot.mjs` gives them; the full Chromium, not its
  headless shell, which has no GPU. (`--enable-unsafe-swiftshader` beside them
  is Playwright's: it allows software, it does not choose it.)
- Every run prints what it drew on; look at it before anything else:
  `D3D12 (Intel(R) UHD Graphics 620)` or `D3D12 (Radeon (TM) RX 550X)`, then
  `flags:`, as the browser's processes really have them. SwiftShader or
  llvmpipe is the processor: such a run fails, `NO GPU`, and so does one that
  got another card than it asked for.

## A run

1. Attach `nrshvch/isometrica-gpu-tests` (the `add_repo` tool, access
   push) and clone it where the tool says, `/home/user/isometrica-gpu-tests`.
2. Build here, never on the runner: `npm run build:city-sim`.
3. From the clone:
   `node send.mjs /home/user/isometrica/apps/city-sim/dist <name> --shots=3d`.
   It pushes the build, waits its turn, prints a line a scene and leaves the
   pictures and `result.json` in `results/<name>-<4 letters>/`. In the
   background: `3d` takes about 5 minutes, and others may be before it. Cut
   off, it is taken up again with `node send.mjs --wait=<name>-<letters>`.
   Only to see that the runner works: `--shots=quick`, 2-4 minutes.
4. Look at the pictures (Read), not at the numbers alone, and check each is
   the scene meant - the city's name is in the corner.

Shots (`shots/<name>.json`; add a scene there, or a file for a task):

- `3d` - a town, a wood near and furthest, Peepsopolis; pans and turns.
- `3d-parts` - the same frame with trees, ground, buildings, shadows... off
  one at a time: what each costs. The first thing to run on a slow scene.
- `walls` - ground pulled by hand; `quick` - one scene, to try the runner.
- `2d` - the 2D game's first screen, a picture and its frame time.

A scene of one's own: a page's `ready` is asked in the page until it is true,
with the game at `window.world3d` (`core`, `view`), so it can build first and
say yes once that is drawn - `walls.json` pulls the ground so. A scene is a
camera: `scale`, `tilt`, `yaw`, `hour`, and `pan`, `turn` to be measured moving.

## Reading it

- `draw` - a frame drawn and waited for, processor and GPU, not held to 60
  Hz: the number to compare. `fps` is the screen's, 60 at most.
- `js worst` - the view's own frame on the page's thread at its longest: a
  hitch there is the page's; a long frame without it, something else's (the
  GPU, an upload, a worker's message handled).
- Compare a machine with itself, the same shots, before and after. Not
  with another machine, and not as what players get; `npm run perf:gpu`
  is the owner's own computer.
- On the E590 the Intel and the Radeon drew one scene in 163 and 142 ms
  (2026-12-29, both `DISTURBED`): hardly the GPU's own time.
- Between runs `draw` came out within 1-2% on the X230 (2026-12-25); on the
  E590 one scene read 63 and 174 ms, both runs `DISTURBED` (2026-12-29). The
  worst frames vary more: run twice before saying one is gone.
- Not smoothed (no MSAA) unless `--smooth`: the owner's, to spare the
  machine. Edges, and whatever is cut out by the pixel's samples (the 3D
  view's far spruces), are judged with `--smooth`; never compare a
  smoothed run with one that is not.
- A 404 in the errors is `/api`: there is no Worker behind the build.

## Several sessions at once

Any number may send; nothing is to be agreed first. There is one runner: the
runs wait in turn, none is cancelled, and `send.mjs` says whose are before
it. Each has a name of its own by its letters, so none overwrites another's.

The machine has other work too (two more runners, Windows itself), and that
does run beside a test. `DISTURBED` in the output says how much of the
processor others held just before and after it. Then the pictures, calls and triangles stand, the
times do not: the 2D game's frame read 33 and 50 ms so, 17 ms undisturbed.
Look at the pictures, and run again before trusting or reporting a time. Work
that came and went in the middle is not seen: a number out of line is run
again as well.

## Rules

- The runner stays on the private repository, never on `isometrica`: it is
  public, and a stranger's pull request would run on the owner's machine.
- Many scenes in one run rather than many runs: others are waiting.
- It is a small machine (the owner's, 2026-12-31): the RX 550X with 2 GB of
  video memory, 4 GB of RAM and 12 GB of swap, 2 processor cores. For runs of
  many pictures and, now and then, something else beside CI; nothing heavy.
  `checks.yml` stays on GitHub's own runners.
- A build's branch (`run/...`) is deleted by the run itself; `results/...`
  stay, for the owner to look at. Never delete another session's.
- Jobs ask for no label (`runs-on: self-hosted`): there is one runner.
- "waiting for the runner" for minutes: its machine is off, or the runner is
  stopped. The owner's to start.
- "NO GPU": Chromium fell back to software. The container lost `/dev/dri`
  or Mesa: the job's step "What of a GPU is here" tells. The owner's to fix.
- A generated city opens under an id of exactly 6 or 12 letters and digits;
  with any other the game quietly opens a new player's town.
