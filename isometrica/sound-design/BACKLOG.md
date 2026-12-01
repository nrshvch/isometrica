# Backlog

Ranked by what the player hears most (how often × how much it is missing);
the owner's requests first. Format: `.claude/skills/sound-design/round.md`.

- **S1 Live distance for every sound** - round 03 rejected (V3: caves);
  round 05 (volume and filters only), waiting. The owner's ask: from the sky the
  city sounds far and spacious, not in the ears; closer zooming in; none at
  the closest zoom. Today only the gain follows zoom (`knowledge/system.md`).
  A small chain per voice (gain, low-pass, width, pan) and one shared reverb
  send, driven by `d` from zoom and place on screen, matching
  `tools/distance.mjs`. Options: two or three `d` mappings and reverb
  characters to hear in the game (a lab page or bench to compare them). Also
  check which sounds bake in their own room (blast, bells, `dsp.heard`/`put`
  in skyline and country) and decide per sound. Size L. Owner's request.
- **S2 Burning buildings** - a fire burns silently (`client/fires.js`). The
  crackle is made (V6: `src/shared/gen/fire.js`, `fire/0`; rounds 01-06);
  the owner wires it into the game. Round 07: how it grows with how much
  burns (the owner: a church burning down is not a fireplace), waiting.
  Still to come: many fires as a few
  near voices and the rest quieter (voice limiting), then things falling in
  (round 01's scatterer; its parts remade - none of round 01's were fire).
  Size M.
- **S3 House style in words** - STYLE.md has numbers; it needs the owner's
  words on what the game should sound like (references: games or films
  they like the sound of). Ask at the next verdict. Size S.
