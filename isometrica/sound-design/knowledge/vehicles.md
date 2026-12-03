# Vehicles: engines and horns

Researched 2026-12-02 for rounds 10 (engines) and 11 (horns). Status:
_sourced_, _inferred_, _heard_.

## What an engine sounds like

- A four-stroke engine fires each cylinder once every two turns of the
  crank: the firing rate is rpm × cylinders / 120 (a four at 800 rpm: 27
  Hz; at 2500: 83 Hz; a six at 600: 30 Hz). The half orders (rpm / 120 ×
  k) come from each cylinder firing a little differently - the engine's
  lumpiness. _inferred_ (Doerfler & Wyse take f0 = rpm / 120 as the
  cycle's rate - _sourced_)
- At low rpm each combustion is heard as its own event; higher, they blend
  into a harmonic tone. _sourced_ (Doerfler & Wyse 2026, informal listening)
- Diesel (compression ignition) burns with a sharp pressure rise: its
  combustion noise - the clatter - is 1-3 kHz (a coherent band at 2-3 kHz
  tied to combustion in one study), and dominates at part load and low
  speed, i.e. idling and pottering in town. A petrol engine's combustion
  noise was 25 dBA or more below a diesel's at 2000 rpm; at full load the
  two are alike, at low load the petrol far quieter. _sourced_ (IOA,
  Anderton; SAE 590127; Broatch et al.)
- Typical engines (_inferred_): a light petrol car, a four of 1-1.6 l,
  idling ~800 rpm, 1500-3000 in town; a van, a diesel four of 2-2.5 l,
  turbo, idling ~780, 1200-2500; a bus or a lorry, a diesel six of 7-13 l,
  idling 550-650, 900-1900, a turbo's whine on load. Exhaust pipes 3-5 m:
  open pipe resonances c/2L with hot gas (c ~ 500 m/s) at 50-85 Hz.
- Load (the engine pulling) is its own parameter beside rpm: on throttle
  rhythmic bursts, off throttle (overrun) steadier and duller. _sourced_
  (Wwise loop-based engine series: rpm, load, throttle; Doerfler & Wyse:
  throttle and overrun regimes)

## How it is made

- **Games** mostly play loops recorded at steady rpm (idle, 1000, 2000...)
  crossfaded and pitched by rpm (Wwise blend containers; FMOD AudioMotors
  finds the cycle's crossfade points), or granular synthesis from a
  recorded ramp (REV, Wwise). Pitched loops are "muddy at low rpm and
  chipmunk at high" when one loop is stretched too far. _sourced_
  (Audiokinetic loop-based car engine parts 1-2; designingsound.org 2014,
  Project CARS / Forza / REV)
- **Farnell, _Designing Sound_ ch. 45, "Cars"** (the SuperCollider port on
  Wikibooks, read): the four-stroke cycle a phasor (0-30 Hz); four
  cylinders each a pulse 1/(1+(k·cos 2π(p−i/4))²), k from 22 (slow,
  sharp) to 7 (fast); each cylinder's phase and sharpness jittered by
  noise low-passed at 20 Hz; a parabola once a cycle (15 ms late); three
  "overtones" - the phasor ×16, ×8, ×4 wrapped, past a threshold made into
  parabolic chirps; all into a ring of four delays (8, 20, 12, 28 ms;
  feedback 0.35) whose lengths warp within each cycle with the engine's
  speed - the exhaust as a non-linear waveguide; out through two 200 Hz
  high-passes, the cylinders added under. Mix: cylinders 0.8, parabola
  2.7, waveguide 1. _sourced_ (en.wikibooks.org, Designing Sound in
  SuperCollider/Cars; sccode.org's copy unreachable)
- **Physically informed** (Baldan, Lachambre, Delle Monache, Boussard
  2015, procedural and cheap, in GeneCars - not read); **Doerfler & Wyse
  2026** (pulse-train synthesis, read): per cylinder a pressure-release
  envelope (1−e^(−αφ))·e^(−βφ) on a harmonic burst whose phase is bent
  (φ^ν, a downward sweep - hot gas), firing order and per-cylinder timing
  offsets (up to ±40° crank), turbulence noise gated by load; the banks
  through Karplus-Strong resonators (manifolds) summed into one shared
  resonator (the pipe). No numbers given for the delays. _sourced_
- **Order synthesis** (automotive sound quality and active sound design):
  the engine's orders as partials at k × rpm / 120 with an order spectrum,
  plus noise; _inferred_ (not read this round).

## Horns

- Electric horns: a diaphragm driven by an electromagnet through its own
  contact breaker; a pair a minor third apart, ~500 and 405-420 Hz
  (trumpet: HELLA TE20 400/500 Hz; disc: HELLA Compact 350/420 Hz). A horn
  is a set of harmonics of its note; car and train horns often sound two
  or three notes together. _sourced_ (Wikipedia, Vehicle horn; HELLA
  datasheets; UMD signal-analysis appendix)
- Air horns (lorries, buses in some places): a reed or diaphragm on
  compressed air through long trumpets, lower, often a chord. _inferred_

## Sources

- https://en.wikibooks.org/wiki/Designing_Sound_in_SuperCollider/Cars
- https://arxiv.org/html/2603.09391 (Doerfler & Wyse, PTR)
- https://www.ioa.org.uk/system/files/publications/D%20ANDERTON%20I.C.%20ENGINE%20COMBUSTION%20NOISE%20AND%20METHODS%20FOR%20ITS%20REDUCTION.pdf
- https://saemobilus.sae.org/papers/origins-diesel-engine-noise-590127
- https://riunet.upv.es/bitstream/10251/153837/3/ (Broatch et al.)
- https://www.audiokinetic.com/en/loop-based-car-engine-design-with-wwise-part-2
- https://designingsound.org/2014/08/11/vehicle-engine-design-project-cars-forza-motorsport-5-and-rev/
- https://wikipedia.com/wiki/Vehicle_horn ;
  https://www.hella.com/horns/assets/documents/1942_KI_TE20_TE22_HELLA_EN.pdf ;
  https://www.hella.com/MicroSite/horns/pdf/Compact_Horn.pdf
- Not read: Baldan et al. 2015 (core.ac.uk/download/53578982.pdf), the
  PTR project page and dataset, sccode.org (DNS fails here).
