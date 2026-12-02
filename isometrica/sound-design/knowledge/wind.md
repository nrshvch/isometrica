# Wind

Researched 2026-12-02 for round 08 (the open north and the desert).

## Farnell, _Designing Sound_, Practical 18: Wind (Pure Data, read)

The page has the patches, no prose: "a section of wind with several objects
in the scene like doorways, trees and thin wires. Wind direction is within
stereo image." _sourced_ (aspress.co.uk/sd/practical18.html)

- **The wind's strength** W, 0..1, drives everything: a 0.1 Hz cosine
  (0..0.5) for the slow rise and fall; a gust, noise through two 0.5 Hz
  low-passes, times 50, its depth growing with the slow part; a squall,
  noise through two 3 Hz low-passes, times 20, only while the slow part is
  over 0.4 (bursts of ~3 s). W = clip(slow + gust + squall). _sourced_
- **Each object hears W late** (delwrite~, vd~ at 0-3000 ms): the same
  gust reaches the buildings, the doorways, the wires, the leaves one after
  another. _sourced_ (the patch), the reading _inferred_
- **Buildings / the base wind**: white noise, band-pass 800 Hz Q 1, times
  (W + 0.2) x 0.3, a one-zero filter tilting it by W. _sourced_
- **Howls, wires**: white noise through band-passes of Q 60 - one at
  1000 + 1000 W, as loud as 2 W^2 (0.9 s late); one at 600 + 400 W, as loud
  as 1.2 (W + 0.12)^2 (0.1-0.5 s late). Pitched whistles gliding up with
  the wind. _sourced_
- **Doorways**: noise through band-passes of Q 40 at 200 and 400 Hz,
  loudest at a middling W (a bump between 0.25-0.5, 0.35-0.6) and
  amplitude-modulated at 20-230 Hz: a door's flutter. _sourced_
- **Tree leaves**: white noise over a threshold that falls as the wind
  rises (1 - 0.4 L), what is over it kept - sparse ticks, denser the harder
  it blows - high-passed at 200, low-passed at 4000, 3 s late. _sourced_

## A real wind, measured

McDermott & Simoncelli's texture examples, "Wind whistling" (CSE-48, the
original, 7 s, mono, 20 kHz; mcdermottlab.mit.edu/texture_examples), only
measured (`tools/texture.mjs`):

- Spectrum: most at 250-450 Hz; steep under 200 Hz (-14 at 67 Hz, ^0.3
  compressed units: ~-45 dB); falling ~4 dB an octave to 1.5 kHz, then fast
  (another ~-40 dB by 8 kHz). Low/mid/high 39/60/2. The recording's own
  band-limit (20 kHz) shapes the top bands: not the wind. _measured_
- Steady: every band's envelope near Gaussian (kurtosis ~3, cv2 0.04), the
  bands moving together only a little (0.24), the level swelling 2-3 dB
  over seconds; no peaks, no grain. _measured_
- Fitted (round 08 C): octaves of pink noise between a 24 dB/oct high-pass
  at 200 Hz and a 12 dB/oct low-pass at 600 Hz opening with the wind:
  spectrum likeness 12 dB, all 6. Octave levels alone cannot reach it (the
  fit runs away): the edges are what makes it. _measured_

## What the wind carries

- **Sand (saltation)**: grains hitting a microphone are a high-frequency
  signal; field methods count saltation in a band near 8 kHz, filtering the
  lower wind out. Sand lifts only past a wind speed, and stops below
  another. _sourced_ (summaries: edepot.wur.nl/279359, arxiv 1609.08707,
  1610.10059)
- **Booming dunes**: a slipping dune hums at 50-400 Hz (one field study:
  70-105 Hz and a harmonic) - rare; not a desert's everyday sound.
  _sourced_ (summaries)
- **Tundra recordings** (library notes): snow blown across open tundra,
  "delicate and intimate, with faint, distant tonal winds"; storms gusty and
  close with blowing snow coming and going; a quiet tundra with "little to
  no audible wind". Katabatic wind at 120 km/h whistles. _sourced_
  (asoundeffect.com library pages, summaries)

## Heard

- Round 08 (V9): C, the wind fitted to the recording, for the north and
  the desert both - over Farnell's (whistles; sand ticking) and the game's
  woosh (a hiss of snow, of sand). Plain wind, nothing in it. _heard_

## Sources

- https://aspress.co.uk/sd/practical18.html (Farnell's patches, read)
- https://mcdermottlab.mit.edu/texture_examples/index.html (the wind, measured)
- https://edepot.wur.nl/279359, https://arxiv.org/pdf/1609.08707,
  https://arxiv.org/pdf/1610.10059 (saltation, summaries)
- https://core.ac.uk/download/35280068.pdf (booming dunes, summary)
- https://www.asoundeffect.com/?p=393685,
  https://www.asoundeffect.com/wp-content/uploads/2021/09/Arctic-Wind-Metadata.pdf
  (tundra and arctic wind libraries, summaries)
