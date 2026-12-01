# Variation: nothing comes round

How games keep a sound that goes on from sounding looped. Researched
2026-12-01 (search summaries; fmod.com and gamedeveloper.com blocked -
STATE.md). Status: _sourced_, _inferred_, _heard_.

## What the trade does

- **Prominent sounds out of the loop**, as one-shots the engine randomises;
  a short loop with a noticeable feature is heard as fake. _sourced_
  (Freesound forum, Splice, Unity's Tiny Ambience)
- **FMOD's scatterer instrument**: a playlist spawned at a random wait
  between a min and a max (start to start, whether or not the last one has
  finished), each at a random distance and direction from the emitter,
  volume and pitch randomised per spawn; "perfect for ambience" (crickets in
  a field). _sourced_ (FMOD docs, via search)
- **Avoid repeating last N**: Wwise random containers ("avoid repeating
  last x played"), Unity's Audio Random Container (the same, e.g. 2).
  _sourced_ (Audiokinetic Q&A, Unity docs)
- **Eon Altar's ambience**: groups of one-shots at random places and random
  waits (5-10 s in the demo), over beds. _sourced_ (Game Developer, via
  search; page blocked)
- **Loop length** about 10-30 s for a bed. _sourced_ (Splice)
- **Coprime layers** (the cicada principle): loops of 11 and 13 s line up
  only after 143 s; it delays the repeat, it does not remove it. _sourced_
  (forum posts, Zapsplat: layer loops of differing lengths)
- **Grains**: a texture stitched from pieces of a longer take (Chadwick &
  James's texture synthesis for fire's detail; random-offset playback).
  _sourced_ for fire (knowledge/fire.md), _inferred_ as a bed in a game.

## What we measured (round 01)

- What comes round in a bed is what stands out in it: crackle louder than
  the flames, and slow swells (the flames breathing) baked in. A dense,
  even texture going round is not what an ear catches. _inferred_
- `repeat` (audition, scenes): onsets over 6 dB in 10 ms above 1 kHz, and
  how many come again one loop later. A's bed with soft even crackle 0.00;
  the same with crackle 2.5 times louder 0.92 alone, 0.61 under the
  one-shots. Not yet checked against the owner's ears. _inferred_
- So: a loop holds an even texture; its slow swells are put on live (a
  random walk of its gain, `sway` in `tools/scatter.mjs`, setTargetAtTime
  in the game); anything that stands out is a one-shot, scattered live.
  _inferred_
- Asked by the owner: no looped, repetitive feel (round 01). _heard_

## Sources

- https://www.fmod.com/docs/studio/working-with-instruments.html (unread: blocked)
- https://www.gamedeveloper.com/audio/video-game-audio---under-the-hood---eon-altar-ambience-system (unread: blocked)
- https://splice.com/blog/audio-soundscape-for-video-games
- https://freesound.org/forum/off-topic/43134
- https://zapsplat.com/the-secret-of-looping-no-one-told-me-for-ages
- https://docs.unity3d.com/Manual/AudioRandomContainer-UI.html
- https://blog.audiokinetic.com/qa/8949/how-can-i-avoid-repetition-from-different-containers
- https://javier-zumer.squarespace.com/blog/2022/9/24/how-to-create-a-scatterer-instrument-in-wwise
