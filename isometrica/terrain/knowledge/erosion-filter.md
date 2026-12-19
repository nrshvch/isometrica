# Per-point erosion look: erosion filter, derivative-damped fBm (round 01)

Status: the researcher could not reach the blog (its fetch tool blocked
it); the main session then read Rune's article in full with curl
(https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html,
round 03) - the "Read" section below is _sourced_ from it. Our code
(rounds/03-massifs/gullies.mjs) is written from the article, not copied
(Rune's code is MPL-2.0; Clay John's CC BY-NC-SA).

## Read (round 03, the article)

- Stripes along the slope; cells (a pivot each, jittered like Worley) so a
  rotated stripe stays near its pivot; neighbouring cells' stripes blended
  (cos for height, sin for slope) - unaligned sines blend into a sine.
- Each octave's gully slopes are added to the slope the next octave
  follows, so small gullies branch off big ones.
- Peaks and valleys: the "fade" approach - stripes faded toward a target
  (-1 valley .. 1 peak, e.g. from altitude) where the slope is near zero;
  slope shaped by ease_out(t) = 1 - (1 - t)^2, not sqrt (folds).
- Stacked fading: each octave's faded result is the next's fade target,
  and a mask (opaque at this octave's ridges and creases) keeps smaller
  gullies off them. Normalised gullies (partial) for crisp lines.
- "Straight gullies": the next octave follows sign(sin), as if the sides
  were straight - clean branching, no curls.
- Pointy peaks: gully weight 0.5 with erosion strength doubled.
- Rounding of ridges and creases by an ease-in on the mask - sharp creases
  read as knife cuts (our owner said as much, round 03).

## 1. Runevision "Fast and Gorgeous Erosion Filter" (2023-2026)

- Emulates erosion without simulation: takes a base height AND its slope (gradient)
  at the point and adds gully/branch-like detail, per point, no neighbours.
  _sourced_ (search results: https://80.lv/articles/fast-terrain-erosion-filter-that-emulates-erosion-without-simulation)
- Lineage: clayjohn's 2018 "Eroded Terrain Noise" `erosion` function, refined by
  Fewes 2023; Rune's "Phacelle - Cheap Directional Noise" (Jan 2026) makes the
  stripe kernel cheaper than Phasor noise: simple version samples the input once,
  sampled version 16 times; simple one has abrupt discontinuities in the stripes.
  _sourced_ (https://blog.runevision.com/2026/03/ via search snippet)
- The stripe pattern alone can be a single-frequency gully mask; the crate exports
  `phacelle_noise` as the building block of `erosion_filter`. _sourced_
  (https://docs.rs/crate/bevy_erosion_filter/0.1.0)
- Constants of the C# port of the Fewes/clayjohn version (_sourced_,
  https://gist.github.com/runevision/c867c458f06284ad4c0f8aa3b974bc59): erosion
  tiles 4, octaves 5, gain 0.5, lacunarity 2, slope strength 3, branch strength 3,
  strength 0.04; base height tiles 3, octaves 3, amp 0.25, gain 0.1; erosion
  kernel loops i,j in -2..1 (16 cells), weight exp(-2 d^2... d=|pp|^2), freq 2*pi.
  Licence: most MIT, but the core `erosion` is CC BY-NC-SA 3.0 (clayjohn): do not
  copy it into the game; reimplement from the idea. _sourced_ (same page)
- Core idea (_inferred_, from memory): per cell, a random-offset point; a cosine
  stripe cos(2*pi*dot(pp, dir)) with dir = the (normalised) slope direction
  rotated 90 deg, so stripes run DOWNHILL; weight w = exp(-2*|pp|^2); sum over the
  16 nearby cells and divide by sum w. Also return the stripe's derivative
  (-sin * (pp+dir) * w) so the filter knows its own slope.
- Loop (_inferred_):
  ```
  h, g = base height, gradient          // from the macro/base noise
  a = 0.5; f = 1; sum = 0
  for o in 0..octaves:
    s = erosionKernel(p*f, perp(normalize(g)) )   // (stripe, d/dx, d/dy)
    sum += a * s.stripe * (1/(1+|g|*slopeStrength))   // slope-weighted
    g += a * s.deriv * branchStrength               // branches feed next octave
    a *= gain; f *= lacunarity
  h += strength * sum;   valleys smoothed by smoothstep on base height
  ```
  Feeding each octave's derivative into the direction for the next makes gullies
  branch and join: dendritic look from 5 octaves. _inferred_
- Cost: per octave 16 hashes + 16 exp + cos/sin: ~100-150 flops; 5 octaves ~ 600
  plus base fBm and its gradient. _inferred_ A few hundred ns in JS per point.

## 2. IQ derivative-damped fBm (iquilezles.org/articles/morenoise) - not fetched

- Noise returns value+analytic derivative; fBm accumulates the derivs d and
  divides each octave by (1 + dot(d,d)): steep areas get little fine detail, flat
  areas get more -> erosion-like smooth valleys, rough ridges. _inferred_
- Cost: one value-noise-with-derivative per octave (~1.5x plain noise). Looks like
  rounded hills with crinkled slopes; no true drainage lines, no sharp ridges.
  _inferred_
- Ridged variant: n = 1-|noise| (derivative sign flips) gives ridges but "parallel
  fins" if unwarped. _inferred_

## 3. Others (not researched, _inferred_)

- Ridged multifractal (Musgrave): weight each octave by the previous octave's
  signal; cheap, sharp ridges, no valleys network. Domain warp lightly (<0.3 of
  wavelength) to break fins.
- mapgen4 (Red Blob): macro river/elevation maps made once, noise on top; matches
  the macro-map plan in erosion.md.

## How it fits this world (all _inferred_)

- Needs base height AND gradient at a point: use analytic derivatives of the macro
  bicubic + low octaves (or finite differences, 2 extra samples). Filter then
  adds only the high-frequency gully layer: per point cost ~ base + 5 octaves.
- Seamless chunks: the filter is a pure function of (x, y, base), so no seams.
- Integer steps: filter in floats, round once at the end. Strength should be tied
  to world units (tiles), not unit-square units, or gullies are 0.5 tile wide.
- Gully wavelength should stay >= ~8 tiles (the lowest octave) or it aliases to
  noise on a tile grid; octave 5 at lacunarity 2 gives 1/16 of base, so base
  > = 128 tiles.
- Flat areas: dir from a tiny gradient is unstable; fade strength with slope.

## Pitfalls (_inferred_)

- Kernel is local (cells +-2): gully ends are abrupt; stripes of one octave look
  like parallel fins if the direction field is smooth over a large area.
- Does not carve a connected river network: pair with the macro erosion map.
- Licence of clayjohn's code (see above).

## Next

Allow iquilezles.org, blog.runevision.com, shadertoy.com; read the three, replace
the _inferred_ formulas, then prototype in `terrain/tools/`.
