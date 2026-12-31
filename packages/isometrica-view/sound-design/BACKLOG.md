# Backlog

Ranked by what the player hears most (how often × how much it is missing);
the owner's requests first. Format: `.claude/skills/sound-design/round.md`.

- **S8 The far north whistling** (the owner, 2026-12-09) - a polar
  storm's long whistles changing pitch, all around, over V9's wind - the
  `polar` zone only; realistic: nothing toony, noisy or "barrel". Done:
  round 14, V15 - A and C in turns, more the further north
  (`shared/gen/whistle.js`). Left: measure against a real polar recording
  once one can be fetched (knowledge/wind.md, Whistles). Size M.
- **S7 A police car's siren** (the owner, 2026-12-02) - police called out
  to a fire or a blast rush there with the siren going (client/responders;
  a fire engine has the same siren, by the owner's choice, 2026-12-07).
  Done: round 13, V14 - the two-tone horns (`shared/gen/siren.js`,
  `police/0`), bent as each car goes by by the distance model (V13). Not
  done: a yelp at junctions (not asked); no recording measured (hosts
  blocked). Size M.
- **S6 The cars' own sound** - the owner's request (2026-12-02): done -
  each car near the camera its engine, live (V11: round 10's C), its horn
  (V12: round 11's A), heard zoomed in, gone zooming out; the hum without
  horns, the sky's; bent coming and going by the distance model (V13:
  round 12's C, twice real). Left: heard in the game by the owner (how
  loud against the hum, MOTOR_LOUD; the engines following the cars). Size S.
- **S5 The farms' animals** (the owner, 2026-12-02) - done: the cows and
  sheep in sight moo and bleat (round 09's C, V10: `shared/gen/calls.js`,
  soundman animals). Left, if the owner asks: all three options were heard
  as "too electric, like a synth" - a voice less synthetic: measure real
  calls first (recordings' statistics, a host that serves them), then a
  physical model (a vocal-fold oscillator, a tube tract) or a richer
  source. Research: knowledge/animals.md. Size M.
- **S4 The wilds' wind** (the owner, 2026-12-02) - done: birds only over
  the green; the north and the desert their own wind and gusts (round 08's
  C, V9). Left: the wind by the weather (a storm harder and gustier there
  too), and whether a town in the snow hushes it. Size S.
- **S1 Live distance for every sound** - done (V7: round 05's B,
  `client/audio/distance.js`), the beds too since 2026-12-02 (the owner:
  "make same for other sounds"): the places and the town's hum through one
  voice - the hum as dull, but quieter zoomed in, fullest from the sky
  (S6). What moves bends (V13). Left: the beds were made far
  (`dsp.heard`/`put`: birds 35-220 m off, a ring in the trees) - remade dry
  and near, zoomed all the way in the birds would be close; and from the
  sky, a wind layer under it all as top-down games have
  (knowledge/spatial.md, Game of Thrones: Winter is Coming). Rounds, heard
  in the game. Size M.
- **S2 Burning buildings** - heard (V7), growing with the fire (V8: round
  07's C, four loops faded by how many windows' worth burns, up as it
  catches and down as it burns out). Still to come: things falling in
  (round 01's scatterer; its parts remade - none of round 01's were fire),
  the collapse; a building's size beyond its windows. Size M.
- **S3 House style in words** - STYLE.md has numbers; it needs the owner's
  words on what the game should sound like (references: games or films
  they like the sound of). Ask at the next verdict. Size S.
