# Round 03 - the space, live

Asked (V1): the space is not to be generated into the sounds but modulated
live, as games do reverb - "ofc we dont need hall, but the space. e.g.
further out sound sound a bit more muted and so on". Round 01's far
renders had a wind in them (its fire's own filtered-noise bed) and the
house reverb (`dsp.space`, a Schroeder) - both gone here.
Research: knowledge/spatial.md, "Round 03 research" (Kolarik et al.'s
review of distance cues; Unreal's attenuation, read in full; Resonance
Audio's direct / early / late; ISO 9613-1; urban street acoustics; Game of
Thrones: Winter is Coming and city builders on camera height).

Each option is Web Audio as the game would run it (`space.js`), rendered by
a real browser (`tools/live.mjs`, headless Chromium's OfflineAudioContext):
what is heard is the very code that would ship. Each plays the same dry
fire (round 02's B, `02-fire/out/B-near.wav`) through the game's zooms: from the sky (0.5), each zoom
step held 5 s (0.667, 1, 1.5, 2: all the way in), then back to the sky.

| option | direction                    | replicates                                                                    | listen for                                                                                                                                           |
| ------ | ---------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | as the engines do it         | Unreal's attenuation (Wwise's curves are the same idea)                       | far: dull and small (a low-pass to 1.5 kHz, a high-pass), narrowing to a point, more of a short soft reverb; in: dry and as wide as it is            |
| B      | outdoors, as physics has it  | ISO 9613-1 air; Zahorik's compressed distance; Resonance's early / late split | the town answering: a few separate, dull echoes off the buildings and a thin tail, the same all the way; the fire falling away from them as you rise |
| C      | the camera's height mixes it | top-down practice (GoT: Winter is Coming; city builders)                      | far: the sound glued into one dark, soft wash (a shared far bus: narrow, dull, compressed); in: dry, wide, untouched; a crossfade between the two    |

Level and highs (>2.5 kHz) at each zoom, dB against all the way in; width
(side over mid):

| option | 0.5 (sky)          | 0.667              | 1                | 1.5              | 2 (in)     |
| ------ | ------------------ | ------------------ | ---------------- | ---------------- | ---------- |
| A      | -10.1, -27.3, 0.46 | -8.9, -15.9, 0.40  | -5.7, -8.2, 0.32 | -3.6, -3.3, 0.47 | 0, 0, 0.46 |
| B      | -12.7, -27.8, 0.58 | -12.0, -15.4, 0.50 | -8.2, -9.3, 0.37 | -4.1, -4.8, 0.49 | 0, 0, 0.47 |
| C      | -10.8, -20.7, 0.54 | -10.0, -13.9, 0.54 | -5.5, -7.3, 0.51 | -2.6, -3.0, 0.50 | 0, 0, 0.45 |

All three fall about 10-13 dB from in to the sky, so they differ in the
kind of space, not in loudness. The physical air takes little until far
(4 dB at 8 kHz at 40 m; at 400 m 12 dB at 4 kHz): B is muted mostly from
the top zooms; A, as games do for readability, from the first step out.

Cost per sound playing: A and B a gain, two filters, a width (five gains),
a panner, a send; C a gain, a panner, two sends. Shared: one convolver (A),
eight delays and a convolver (B), a compressor and a convolver (C).

Not in yet, whichever is picked: a sound off the centre of the screen a
little farther and panned (the model takes `pan`; the renders keep the fire
in the middle); occlusion; the town's own beds (skyline, woods) moved onto
it - they bake in their distance today (BACKLOG S1).

Out of style: none measured; STYLE.md has no numbers for distance yet - the
pick sets them.
Verdict: V3 (LEDGER.md) - all rejected: caves and halls; volume and filters only.
