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
windows cracking and bursting. Waiting for the owner.

## Sources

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
- https://www.asoundeffect.com/burning-house-sound-effects/
