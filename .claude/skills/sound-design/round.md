# Formats

## options.mjs

```js
import * as D from "../../../src/shared/gen/dsp.js";

export default {
  name: "fire", // seeds every option: D.seedOf(name + "/" + option)
  kind: "loop", // or "oneshot"
  rms: 0.12, // levelled to this before the distance model (STYLE.md)
  options: {
    A: {
      about: "one line: the direction, and whose technique",
      make: (rnd, secs, rate) => [left, right], // Float32Array each, dry
    },
  },
};
```

A **scene** (a sound that goes on and must not come round: a bed and
one-shots, played as the game will by `tools/scatter.mjs`):

```js
export default {
  name: "building-fire",
  kind: "scene",
  secs: 60, // how long the audition plays it
  rms: 0.12, // the beds together levelled to this; one-shots' gains are peaks over it
  options: {
    A: {
      about: "...",
      make: (rnd, rate) => ({
        beds: [{ loop: [left, right], sway: [0.8, 0.6], gain: 1 }], // or [L, R], or {grains, len, fade}; gain under the level: a near silence
        kinds: {
          pops: { pool: [mono or [L, R]...], every: [0.3, 2.6], gain: [0.3, 0.75], pitch: 3, pan: 0.6, avoid: 4 },
        },
      }),
    },
  },
};
```

A round about a sound itself takes `dry: true`: only `<option>-near.wav`,
as made. With `SOUND_REF=<a recording>` the audition adds each option's
likeness to it (`tools/texture.mjs`; the recording is measured, never used
or committed - only statistics are kept, as `reference.json`).

A sound that **follows the game's state** (a fire by how much burns, an
engine by its car's speed) has its own `render.mjs` in the round (07, 08):
the model a function of that state, run along a scripted scene the way
the game would (a drive, a street with a zoom from the sky), through the
distance model; its state machine (round 10's Gearbox) goes to `src/` with
the pick.

A **live** round (the space, anything the game does as it plays) is a
`space.js` of plain Web Audio exporting `MODELS`: name -> constructor
`(ctx, out)` with `.voice(source)` and `voice.set(d, pan, at)`;
`npm run sound:live -w isometrica-view -- <round>/space.js <dry.wav> <round>/out`
renders it in headless Chromium through the camera's zoom tour.

Dry and close: no reverb, no distance - the distance model adds them. A
loop is made seamless (`D.seamless`, or laid round with `D.lay(..., true)`).
Reuse `src/shared/gen/dsp.js`; a piece that would serve more than one sound
goes there once it is picked, not before.

## OPTIONS.md

```md
# Round NN - <what>

Asked: <the request, in the owner's words where there are any>
Research: knowledge/<file>.md (<the sources it rests on>)

| option | direction | replicates                   | listen for |
| ------ | --------- | ---------------------------- | ---------- |
| A      | ...       | Farnell Practical 11 / guess | ...        |

<the audition table; a scene's has `repeat` and `laid`>

Out of style: <a measure out of STYLE.md's ranges, and why, or "none">
Verdict: <empty until the owner gives it; then V<n> in LEDGER.md>
```

## LEDGER entry

```md
## V<n> - <date> - round NN <what>

Picked: <option, or the mix> | Rejected: <...>
Owner said: <their words, short>
Taste learned: <what goes into STYLE.md as _heard_>
Next: <another round from the pick | finished in <commit>>
```

## BACKLOG item

```md
- **S<n> <what>** - why (what the player hears or misses); research needed;
  size S/M/L; status.
```
