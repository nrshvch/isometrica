# The sound system today (2026-12-01, at the setup)

How it works is the `sound` skill; this is what the program needs to know
about where it stands. Re-check on `review`.

- Heard in the game (QUIET): the town's hum (`skyline`) and the places
  (`woods`, `offshore`); bells and blasts when they happen. Music, thunder,
  horns are kept quiet. A burning building makes no sound.
- Distance today is gain only: each kind has a `near` factor from the zoom,
  0.5..2 (`client/audio/soundman.js`: places, skyline, bells, blasts, horns)
  and a pan across the screen. No live filter or reverb by distance, which is
  why things sound in the ears from the sky. The skyline alone has a live
  low-pass, by how busy the screen is, not by zoom.
- Buses: `this.buses.places`, `this.buses.events` (soundman). New voices go
  through `Soundman#play` (one-shots) and `#loop`.
- Everything is made in two workers the first time it is wanted
  (`maker.js`, `audio.worker.js`); a new generator must be in
  `shared/gen/sounds.js`'s list to be made there.
- Measures of every sound: STYLE.md's table.
