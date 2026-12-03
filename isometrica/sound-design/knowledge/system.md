# The sound system today (2026-12-01, at the setup; 2026-12-02/03, V11-V13)

How it works is the `sound` skill; this is what the program needs to know
about where it stands. Re-check on `review`.

- Heard in the game (QUIET): the town's hum (`skyline`) and the places
  (`woods`, `offshore`); bells and blasts when they happen; buildings on
  fire, the loudest four (V7); the cars near the middle, zoomed in - an
  engine each, live (eight, an AudioWorklet: V11), and their horns (V12), bent going by (V13).
  Music and thunder are kept quiet.
- Distance (V7): fires, blasts, bells, horns and engines through
  `client/audio/distance.js` (the cars also faded out zooming out, `close`) - gain and low-pass by the zoom, live while
  they play. The beds (places, skyline) keep a gain-only `near` by zoom -
  the places louder zoomed in, the skyline quieter (2026-12-02: the hum is
  the sky's, HUM_IN); the skyline also its live low-pass by how busy the
  screen is, and no horns in it since rounds 10/11.
- Buses: `this.buses.places`, `this.buses.events` (soundman), into a
  limiter. New voices go through `Soundman#play` (one-shots) and `#loop`;
  a sound made live is a worklet (`motor.worklet.js`, bundled by Vite).
- Everything is made in two workers the first time it is wanted
  (`maker.js`, `audio.worker.js`); a new generator must be in
  `shared/gen/sounds.js`'s list to be made there.
- Measures of every sound: STYLE.md's table.
