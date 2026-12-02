# Fire

Researched 2026-12-01 (search summaries; Farnell's companion site was
blocked - STATE.md). Status: _sourced_, _inferred_, _heard_.

## Farnell, _Designing Sound_, Practical 11: Fire

- Three parts: **lapping** - the combustion of gases in the air, the sound
  of the flames themselves; **crackling** - small explosions from stresses in
  the fuel; **hissing** - outgassing, trapped vapour let out. _sourced_
  (a student's write-up of the practical; the MIT Press companion lists Pure
  Data patches for each, several tries at hissing and lapping).
- Lapping built from white noise through several filters, a band-pass for
  the resonant pressure sound; one replicator found Farnell's hissing "too
  violent" as written. _sourced_ (same write-up)
- From memory, to check against the patches: crackle as very short noise
  bursts through a randomised band-pass, their rate driven by a slow random
  process; hiss as high-passed noise times a sparse envelope (low-passed
  noise raised to a power, so only peaks come through); lapping as
  low-passed noise with a resonant band, its level pulsing. _inferred_

## Farnell's patches, read (aspress.co.uk, Practical 11)

- One white noise feeds all three parts ("factor common noise"); mixed
  crackles 0.2, hissing 0.3, lapping 0.6. _sourced_
- Crackles: the noise through a 1 Hz low-pass, its level (`env~`, dB)
  watched; whenever it falls in a 1 dB window (50-51) a crackle: a line 1
  to 0 over 0-29 ms, squared, on the noise through a band-pass of Q 1 at
  1.5-16 kHz (the same random number sets length and pitch). Wide, not
  pitched; clumped, as the slow level hovers in and out of the window.
  _sourced_
- Hissing: noise high-passed at 1 kHz times (10 x the 1 Hz-low-passed
  noise)^4 x 600 - sparse swells. _sourced_
- Lapping: noise through a band-pass at 30 Hz, Q 5, x 100, high-passed at
  25 Hz, clipped at +-0.9, high-passed again: a low, flapping putter from
  the clipping, not a wind-like roar. _sourced_
- A whole fire: several generators through band-passes at 600, 1200, 2600
  Hz and a high-pass at 1 kHz. _sourced_
- Measured against a real fire (below), his rendered fire (`p11/fire.wav`)
  is 3.2 dB like - its sparsity is wrong (-4). _measured_

## A real fire, measured (round 02)

McDermott & Simoncelli's example (`mcdermottlab.mit.edu/texture_examples`,
"Fire", 5.7 s at 20 kHz) - measured by `tools/texture.mjs`, the recording
not kept. _measured_

- Spectrum: a low hump flat from 67 to 150 Hz, -6..-9 dB at 200-380 Hz, a
  step down to -16..-20 dB by 450-750 Hz, then flat at -20..-25 dB up to
  9 kHz. The flames low, the crackle a flat broadband floor.
- Sparsity: envelopes near Gaussian below 1 kHz (kurtosis 3-5); very peaky
  from 1.4 to 9 kHz (kurtosis 8-19): the crackle.
- Correlation: neighbouring bands 0.5 low, 0.8 high (a crackle is in all
  the bands at once), 0.35 eight bands apart. The flames and the crackle
  rise together a little (0.21 lows to highs, 0.37 mids to highs).
- Modulation: almost none slow (0.5-1 Hz: 0.007, 0.028 of the variance) -
  a real fire does not breathe in gusts; the flames' bands move most at
  4-16 Hz (lapping), the crackle's at 32-64 Hz (runs of clicks over
  15-30 ms).
- What it rules out: round 01's bed was Gaussian (kurtosis 3) with slow
  swells (0.094 at 0.5 Hz) - the wind the owner heard; its crackle rang at
  a pitch (Q ~13) where a real one is broadband - the "toy knocks".

## Likeness to the real fire (`tools/texture.mjs`, dB, more is closer)

| sound                                  | spectrum | sparsity | correlation | modulation | all  |
| -------------------------------------- | -------- | -------- | ----------- | ---------- | ---- |
| McDermott & Simoncelli, all statistics | 35.4     | 15.9     | 17.0        | 14.6       | 20.7 |
| theirs, marginals only                 | 28.1     | 15.0     | 1.0         | 7.8        | 13.0 |
| theirs, spectrum only                  | 15.4     | 1.7      | 0.3         | 4.1        | 5.4  |
| Farnell's P11 render                   | 14.4     | -4.0     | 0.5         | 2.0        | 3.2  |
| round 01 A, B, C                       | 11-13    | 4.5      | 7.5-8.2     | 4          | 7    |
| round 02 A (physical, fitted)          | 20       | 9        | 11          | 12         | 13.0 |
| round 02 B (texture)                   | 33       | 11       | 14          | 16         | 18.6 |

Their paper: listeners took the all-statistics syntheses for the real
thing; without the correlations, fire lost its character. _sourced_

## The physics

- Crackle: water and sap in the wood's cells turn to steam, the pressure
  breaks the cell walls or forces out through their pores; wetter wood is
  noisier. _sourced_ (The Conversation, Inside Science)
- The flames' own sound (combustion noise): one broad hump; for open,
  non-premixed flames (a wood fire) below 100 Hz, premixed ones higher;
  above it falls as f^-10/3 to f^-4 measured. _sourced_ (Rajaram &
  Lieuwen; NASA reports; summaries)
- Puffing: a flame's tongues shed at f = 1.5 / sqrt(D) Hz (Cetegen &
  Ahmed; a review fits 1.68 D^-0.5): a few cm across, 7-10 Hz; a 0.5 m
  fire 2 Hz; a house 0.7 Hz. _sourced_
- Procedural fire is hard: Nemisindo's fire model scored "slight
  resemblance" (40/100) to real ones in a 2026 MUSHRA test. _sourced_

## A fire's size (round 07)

- Combustion noise grows with the heat: total sound from flames scales with
  the heat release rate (some work: acoustic power as its square); broad,
  random-phase, peaks typically under 500 Hz; the peak tied to the flame's
  length (a Strouhal scaling: bigger flames, lower). _sourced_ (combustion
  noise reviews, summaries)
- Wildfires: crackling broadband and impulsive, about 3-12 kHz; the ratio
  of low- to high-frequency energy grows with intensity - about 1.15 for an
  incipient surface fire, 65 for an intense crown fire; a fire raises
  200-500 Hz over the background; a big prescribed burn gives infrasound,
  2-90 Hz, from its active front. _sourced_ (Viegas et al.; a WSN
  classification paper; Applied Acoustics 2025 - summaries)
- A burning house as recorded (Pole Position's Burning House Library, from
  inside and round about): fire "at various intensity", random debris as it
  falls apart; libraries describe big fires as a roar with crackling wood
  and louder pops as beams go. _sourced_ (A Sound Effect, read)
- Chimney fires are heard as "a freight train or a low-flying airplane" -
  air rushing up the flue to feed it. _sourced_
- Games scale fire with layers faded by an intensity parameter (a Wwise
  blend container, FMOD's parameter sheets); Farnell's whole fire is
  several of his fires through different filters at once. _sourced_ (Wwise
  docs, summaries; Farnell's patch, read)
- N independent sources: +10 log N dB, wider. _inferred_ (physics)
- Puffing at a building's size (1.5 / sqrt(D)): 10 m, about 0.5 Hz.
  _sourced_ (Cetegen & Ahmed)

## Chadwick & James, "Animating Fire with Sound" (SIGGRAPH 2011)

- Two bands: a low-frequency flame sound from a combustion model driven by
  the flame simulation, and the high-frequency crackle added by bandwidth
  extension - spectral, or texture synthesis from recorded flames. The
  simulated signal alone sounds dull. _sourced_
- A power-law exponent shapes the high tail: larger is darker (less
  crackle), smaller brighter. _sourced_ (dougjam.github.io demo)
- Code released (Matlab bandwidth extension, C++ texture synthesis).
  Follow-up: Liu & Yu 2015 (_Virtual Reality_), wavelet detail added to a
  low-frequency simulation. _sourced_
- For us: the split - a slow-moving low body plus statistically driven
  detail on top - is the same as Farnell's and fits a loop. _inferred_

## Things falling: Cook's PhISEM

- Many small objects colliding at random: the system's energy decays
  exponentially (faster with more damping); collisions are a Poisson
  process whose likelihood follows the energy left; each is a short,
  exponentially decaying burst of white noise, the system's resonances
  biquad filters. Per sample: two random numbers, two exponential decays,
  a biquad or more. Extends to "any system with multiple independent
  semi-random sound-producing objects". _sourced_ (Cook & Lakatos, WASPAA
  2003; McGill PhISM notes; STK Shakers)
- For debris: each collision's resonance from its size (most small, high
  and short; a few big, low and ringing), a thud first, a big piece or two
  bouncing to rest. _inferred_ (round 01 `kit.mjs` debris)
- Heavier models exist - Zheng & James's fracture sound (modal synthesis,
  proxy soundbanks), acceleration noise for the transients; Raghuvanshi et
  al.'s impact synthesis shipped in Crackdown 2. _sourced_ (abstracts)

## Timber under load: stick-slip

- Farnell's Practical 9, a creaking door (Pure Data patch): a wooden
  formant filter over a tapping source, then the stick-slip motion from the
  applied force. _sourced_ (Wikibooks SuperCollider port)
- van den Doel's JASS: static friction proportional to the pressing force,
  dynamic zero; pressed harder it sticks longer, so it creaks lower.
  _sourced_ (UBC JASS demo)

## A burning house, as recorded

- Mics inside the house catch the rubble and debris coming down as it
  collapses; fire libraries are layered - a fire bed, debris and collapse
  hits, creaks and groans of wood and metal. _sourced_ (A Sound Effect,
  burning house; fire library write-ups)

## Round 00 (sketch, 2026-12-01)

Three options made from memory before the program
(`rounds/00-fire-sketch`): A woody campfire, B a house going (breathing
roar, crackle bursts, timber snaps), C a blaze (gusting roar, dense crackle,
collapse thuds). Measured: crackle-heavy A has 17% above 2.5 kHz, B and C
2-3% (darker, roar-led); all are as wide as noise gets (independent left
and right, ~0.9) - wider than a point source should be from afar, which the
distance model narrows. **Not seamless** (seam 5-32, measured round the
join): round 01 lays the crackle round the loop and fades the body's end
into its start. Owner heard them; no verdict, superseded by round 01.

## Round 01 (2026-12-01)

Three scenes (`rounds/01-building-fire`): A small things falling inside,
B the timbers going (groans, cracks, heavy falls), C no loop at all and
windows cracking and bursting. Rejected (V1): "toony", a wind in it.

## Round 02 (2026-12-01)

The burning only (`rounds/02-fire`): A physical (combustion noise,
lapping flutter, crackle runs Hawkes-clustered and coupled to the flames,
a sizzle, a hiss) fitted to the real fire by a search over its numbers -
it stops at 13-14 dB: the model misses something; B McDermott &
Simoncelli's statistics drawn by a Gaussian copula - 18.6; C a torch, B's
statistics moved as a smaller flame's (hump up 4 bands, flutter 1.6 times
faster, wood 8 dB down). What the fit taught (_measured_): a real fire's
crackle starts above 1.4 kHz (below it, plain noise); a dense sizzle of
tiny clicks lies under the bigger ones; flames and crackle rise together.
Heard (V2): A best - "the cracking is good" - but its flames a wind; B and
C (textures) running water. _heard_

## Round 04 (2026-12-01)

Round 02 A's crackle kept; its flames at half (A), as Farnell's lapping
putter at a quarter (B), or none - only puffs of flame as big cracks flare
(C). Heard (V4): the crackle good in every one; A a wind, B a general
noise, C very good but for its bassy puffs. _heard_

## Round 06 (2026-12-01)

The crackle alone (A); with light puffs, no bass (B); flaring and calming
(C). Its crest is 13-17. Heard (V6): A picked, the simplest; B "a hammer
on a metal sheet in a room behind a metal wall". _heard_ Finished as
`src/shared/gen/fire.js` (`fire/0`).

## Round 07 (2026-12-01)

The fire growing with how many windows burn, one to a church's 40: A more
places (fire/0 as up to eight voices), B bigger wood (the crackle busier,
bigger, lower - four loops faded), C B and a roar under 120 Hz moving with
the crackle. Heard (V8): C best, A good, B bad - the roar made the
church. _heard_ Finished as `fire.js` ways 0-3 and `fireBlend(windows)`, and into the
game (soundman fires, burn): on the fire bench the church's sound rose to
the church loop as its windows caught (20 of 22 ablaze), fell back through
the house and the room as they burnt out and it came down, and went out
with the embers. Windows are no measure of size: a church has 22, a
bungalow 23, the old town's big blocks over 120 - the top set at 24.

## Sources

- https://aspress.co.uk/sd/practical11.html (Farnell's patches, read)
- https://mcdermottlab.mit.edu/texture_examples/index.html (the fire, measured)
- https://mcdermottlab.mit.edu/papers/McDermott_Simoncelli_2011_sound_texture_synthesis.pdf
- https://arxiv.org/pdf/1803.10400 (puffing, 1.5/sqrt(D))
- https://www.cambridge.org/core/product/identifier/S0022112009990681/type/journal_article (Rajaram & Lieuwen)
- https://theconversation.com/curious-kids-why-does-wood-crackle-in-a-fire-126346
- https://arxiv.org/pdf/2606.00629 (QuAP: Nemisindo fire rated)

- https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/8375/designing_sound.zip/practical11.html (unread: blocked)
- https://elifia-muthia.github.io/computational-sound/hw3/main.html
- https://www.cs.cornell.edu/projects/Sound/fire/ and
  https://research.cs.cornell.edu/Sound/fire/FireSound2011.pdf
- https://dougjam.github.io/demos/fire-texture-synthesis/,
  https://dougjam.github.io/demos/fire-bandwidth-extension/
- https://link.springer.com/doi/10.1007/s10055-015-0271-7 (Liu & Yu 2015)
- https://www.cs.princeton.edu/courses/archive/spr05/cos598E/bib/CookWASPAAFinal03.pdf,
  https://caml.music.mcgill.ca/~gary/618/week12/phism.html,
  https://www.cs.princeton.edu/~prc/ChucKU/PerryCookPhysicalModelingGameSoundCon2014.pdf (unread: blocked)
- https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/8375/designing_sound.zip/practical09.html (unread: blocked),
  https://en.wikibooks.org/wiki/Designing_Sound_in_SuperCollider/Creaking_door,
  https://www.cs.ubc.ca/~kvdoel/jass/creaking/creaking.html
- https://www.cs.cornell.edu/projects/FractureSound/
- https://www.asoundeffect.com/burning-house-sound-effects/,
  https://www.asoundeffect.com/sound-library/burning-house-library/ (read)
- https://www.researchgate.net/publication/252301298_Acoustic_characterization_of_a_forest_fire_event
- https://www.researchgate.net/publication/315633580_An_algorithm_of_the_wildfire_classification_by_its_acoustic_emission_spectrum_using_Wireless_Sensor_Networks
- http://web.stanford.edu/group/ihmegroup/cgi-bin/MatthiasIhme/wp-content/papercite-data/pdf/ihme2017combustion.pdf
- https://blackseametalworks.com/blogs/news/the-sounds-and-signs-of-a-chimney-fire-and-how-to-react-fast
- https://www.audiokinetic.com/learn/videos/GV05BtSlpSw/ (blend containers)
