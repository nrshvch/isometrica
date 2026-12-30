# Animals: cows and sheep

Researched 2026-12-02 for round 09 (the farms' animals calling). Many
hosts were out of reach from the session (ecology.nottingham.ac.uk,
pmc.ncbi.nlm.nih.gov, figshare); what is marked _sourced_ was read, at
least as an abstract or a search summary.

## How a mammal calls (the source-filter model)

- **Moore et al. 2017, "A Biomimetic Vocalisation System for MiRo"**
  (arXiv 1705.05472, read): the larynx a sawtooth "to a first
  approximation", with aspiration noise for breathiness; the vocal tract
  three band-pass formants, Rn = (2n - (m + 1)) x c / 4L, m the mouth's
  opening (0 open, 1 closed), c the speed of sound in cm/s, L the tract's
  length in cm; a syllabic rate opening and closing the mouth; a rise-fall
  intonation by default. From body mass M (kg): F0 (kHz) = M^-0.4, and
  L = 3.15 + 11.53 log10 M (after Riede & Fitch). Two sets of vocal folds a
  little apart in pitch sound "robotic". _sourced_
- **Farnell, _Designing Sound_, Practical 29: Mammals** (the Pure Data
  patch, read; no prose, no values per animal): a cosine-shaped glottal
  pulse from a phasor, its width ("cord width") and ripple shaped, noise
  mixed in ("noisiness"); eight parallel band-passes whose centres climb by
  x1.414 from a tract base; one cosine rise-and-fall articulation envelope
  (0.25..0.75) moving F0 (base 5-300 Hz plus a range), the tract's base,
  length and resonance together; durations 100-3000 ms. No nasal. The
  audio names a cow among the creatures made with it. _sourced_

Worked out for the farm (the formulas, the masses a guess - a dairy cow
600 kg, a ewe 70 kg): _inferred_

| animal | F0 (M^-0.4) | L       | c/4L   | open: F1 / F2 / F3 / F4  | closed: F2 / F3 |
| ------ | ----------- | ------- | ------ | ------------------------ | --------------- |
| cow    | 77 Hz       | 35.2 cm | 249 Hz | 249 / 746 / 1243 / 1740  | 497 / 994       |
| sheep  | 183 Hz      | 24.4 cm | 359 Hz | 359 / 1076 / 1793 / 2510 | 717 / 1434      |

## Cows

- **Two calls** (Padilla de la Torre, Briefer, Reader & McElligott 2015,
  Appl. Anim. Behav. Sci. 163: 58-68, the abstract): low-frequency calls,
  mouth closed, F0 about 81 Hz - close by, to a calf; high-frequency
  calls, mouth open, F0 about 153 Hz (152.8 +- 3.1) - apart, louder. The
  closed call is the "mmm", the open the "moo". _sourced_
- **A review of cattle vocalisations** (Frontiers in Veterinary Science
  2025, 10.3389/fvets.2025.1549100, the search summary): open-mouth calls'
  formants 228-3181 Hz, about 1.2 s long. The 228 Hz floor is the c/4L of a
  35 cm tract above. _sourced_
- A moo starts with the mouth closed and opens: "mm-ooo", the pitch rising
  as it opens and falling at the end, often rough at its height. _inferred_
  (heard in recordings, not measured here)

## Sheep

- **High and low bleats**: high bleats with the mouth open (a ewe and her
  lamb apart, louder, higher F0); low bleats with the mouth closed (close
  by, quieter, lower F0). Lambs' F0 is higher than ewes' (Naekawa 2006).
  _sourced_ (search summaries)
- **The bleat's quaver**: its F0 modulated, as a vibrato; the modulation
  helps a listener hear the formants (Charlton, Taylor & Reby 2017, Current
  Biology, 10.1016/j.cub.2017.07.046). Its rate and depth were not read:
  about 8-12 Hz, a few % either way is a guess. _sourced_ (that it is
  there), _inferred_ (how much)
- A ewe's F0 of about 180 Hz is MiRo's formula for 70 kg; ewes' bleats
  heard in recordings sit about there to twice it. _inferred_

## For the game

- Calls are one-shots, scattered: a herd calls now and then, a cow every
  half minute to minutes, a flock more often; never the same one twice in
  a row (knowledge/variation.md). _inferred_
- Dry and close, as every generator's sound; the distance model makes them
  far. They come from the animals in sight (client/herds inView). _inferred_
