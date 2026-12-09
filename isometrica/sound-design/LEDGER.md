# Ledger

The owner's verdicts on rounds, `V<n>`, never renumbered. Format:
`.claude/skills/sound-design/round.md`, LEDGER entry. What a verdict teaches
about the owner's taste goes on into STYLE.md.

Round 00 (fire sketch) was heard by the owner but not judged: the program
was set up first.

## V1 - 2026-12-01 - round 01 a building on fire

Picked: none | Rejected: A, B, C
Owner said: the parts "don't sound like fire at all"; the options are
"vague, toony, unrealistic, cheaply made". Narrow it: the burning itself
first, as a game's torch or fireplace sounds - falls and collapses later.
Zoomed in, a wind-like sound "reused from our existing sounds", which always
felt off. The space is not to be generated but modulated live, as games do
reverb - not a hall, the space: farther off, a bit more muted, and so on.
Learn both deeply; options more thought through.
Taste learned: realism over everything - a sound must be recognisable as
the real thing on its own; filtered-noise beds read as wind, resonant noise
bursts as toy knocks; depth of research shows.
Next: round 02 (fire, burning only) and round 03 (the space, live).

## V2 - 2026-12-01 - round 02 a fire burning

Picked: A, its crackle | Rejected: B, C
Owner said: A is best of all, the cracking is good, but the flame sounds
more like a wind - at least halve it. B sounds like a river flowing; C like
water flowing and wind.
Taste learned: the crackle as discrete broadband clicks, clustered, is
right. A continuous noise bed reads as wind or water, however its
statistics are matched: B was the closest to a real fire by measure (18.6)
and heard as a river. The likeness measure is a diagnostic, not a gate.
Next: round 04 - A's crackle kept, its flames turned down or made of
something else.

## V3 - 2026-12-01 - round 03 the space, live

Picked: none | Rejected: A, B, C
Owner said: every one sounds like a cave or a hall, no distance feeling.
No reverb, no cave, no echo - the city is not enclosed. Play with volume
and filters: at a distance some frequencies fall silent faster than
others, and distance lowers the volume.
Taste learned: distance is level and the air's loss of the highs, nothing
added; a reverb or echoes of any kind is heard as an enclosed place.
Next: round 05 - volume and filters only, three curves.

## V4 - 2026-12-01 - round 04 the fire's flames

Picked: the crackle (in every option) | Rejected: A, B; C nearly
Owner said: the crackle is good in every sample. A still has the wind-like
noise; B is better but a random general noise, not like fire; C very good
but for its bassy puffs. "We could leave just the crackle, without this
noise pattern added, and it should be enough, unless you have other
ideas."
Taste learned: no noise bed of any kind under the crackle - however
shaped (rush, putter), it is heard as wind or as noise. The crackle alone
carries a fire.
Next: round 06 - the crackle alone; with light puffs (no bass); or its
heat flaring and calming. Then finish.

## V5 - 2026-12-01 - round 05 distance by volume and filters

Picked: all good ("the distance effect is good in every sample") - which
one to finish is the owner's to say.
Owner said: the distance effect is good in every sample.
Taste learned: distance as level and the air's loss of the highs, nothing
added, is right; how strong is a detail.
Next: the owner's choice of curve (A physics, B games, C smaller), then
finish it live for every sound (S1).

## V6 - 2026-12-01 - round 06 the crackle alone

Picked: A | Rejected: B; C not taken
Owner said: B is bad - like someone hitting a hammer on a metal sheet in a
room behind a metal wall. A is best so far, since it is the simplest:
proceed with it; add it to isometrica's lab, registered amongst the other
sounds; the owner wires it into the game in another session. The findings
on making sounds go into the sound-design skill.
Taste learned: the simplest that is right; a band of noise in the mids
with a soft attack is a muffled metallic knock, not a breath.
Next: finished - `src/shared/gen/fire.js` (`fire/0`, "crackle"), in the
lab's sounds page through the list; findings in
`.claude/skills/sound-design/findings.md`. The distance curve (V5) still to
choose; the game's wiring the owner's.

## V7 - 2026-12-01 - the distance curve, and the fire in the game

Picked: round 05's B (the air, as games have it) | Not taken: A, C
Owner said: add the fire's crackle to buildings on fire; distance applied
live, the volume and the frequencies changing as the player zooms out.
Asked which of round 05's curves, all heard as good (V5): B.
Taste learned: a distance that reads at a glance, duller from the first
step out, over the physics; the cheapest of the three, a filter a voice.
Next: finished - `src/client/audio/distance.js` (fires, blasts, bells,
horns, live), fires in soundman, the fire bench heard. Then the fire's
size heard as how busy it crackles, and things falling in.

## V8 - 2026-12-02 - round 07 the fire growing

Picked: C | Rejected: B; A good
Owner said: A is good, B bad, C is best - stick with C. Not blended for
its own sake: the burning has to advance over a burning in the game,
which can take any length of time.
Taste learned: a big fire is its crackle grown and a deep roar under it
(under 120 Hz, moving with the crackle, surging at a building's pace) -
heard as best where every flat noise bed was wind (V2, V4); the crackle
grown alone (B) is not enough. The sound follows the fire's state, never a
clock.
Next: finished - `fire.js` ways 0-3 (one window, a room, a house, a
church) and `fireBlend(windows)`, how loud each is for a fire so big; and
into the game in place of V7's one crackle (the owner asked): up as the
fire catches, back down as it burns out.

## V9 - 2026-12-02 - round 08 the wind of the open north and the desert

Picked: C for the north and the desert | Not taken: A (Farnell's, howling;
sand ticking), B (the game's woosh, snow and sand hissing)
Owner said: "C north is best. and C for desert too."
Taste learned: a wind as plain as a real one - fitted to a recording's
spectrum, nothing in it but the wind - over a model's whistles and over a
hiss of what it blows. The closest by the measure (likeness 6, spectrum 12)
was the one heard as best.
Next: finished - `shared/gen/wind.js` (`wind/0-1` beds, `gust/0-15`,
`WIND`), into the game in place of the sea's wind over snow and sand
(soundman wilds: the gusts scattered live through the beds' voice).

## V10 - 2026-12-03 - round 09 the farms' animals calling

Picked: C, for now | Not taken: A (Farnell's creature), B (MiRo, clean)
Owner said: "all three sound too electric like a synth, the C is most
closest. You can integrate C for now, ill see if i want improve the sound
later"
Taste learned: a voice made from numbers is heard as a synth; roughness
(jitter, shimmer, a subharmonic, breath) moves it closest to an animal.
Next: finished - `shared/gen/calls.js` (`moo/0-7`, `baa/0-7`, the round's
C sample for sample), soundman animals from `herds.inView`. A better voice
later, if the owner asks (BACKLOG S5).

## V11 - 2026-12-02 - round 10 the cars' own engines

Picked: C | Not taken: A, B
Owner said: "C engines".
Taste learned: an engine heard as its events - each firing a grain of gas
through the pipe's broad resonances, a diesel's starting with a click -
over the textbook's tonal hum (A) and the ringing pipes (B): rough over
smooth, as the fire's crackle (V6). Nothing ringing at a pitch, again.
Next: finished - `shared/gen/motors.js` (motor, Gearbox, MOTORS), live in
the game an AudioWorklet a car (`client/audio/motor.worklet.js`), the
eight nearest the middle; `motor/0-2` a drive in the lab.

## V12 - 2026-12-02 - round 11 the cars' horns

Picked: A | Not taken: B
Owner said: "A horns".
Taste learned: the horn the hum had - clean, a little buzzy, cutting
through (38-46% highs: a short warning may be bright) - over the
diaphragm's rougher machine. Kept as heard, out of the highs' rule.
Next: finished - `shared/gen/horns.js` (`carhorn/0-15`: four kinds, four
presses), each kind its own in the game, a jam leant on, a toot going by.

## V13 - 2026-12-03 - round 12 the bend, coming and going

Picked: C | Not taken: A (real, from the camera), B (real, from the street)
Owner said: the resulting sound "bent all together, like a general
mechanism, a postprocess, rather than baked in generating"; then "go with
C".
Taste learned: a car going by is to be heard going by - twice real, as
games do (2.8 semitones at 50 km/h, most of it in 1.6 s), over the
physics from the camera (hardly felt) or from the street.
Next: finished - `BEND.more` 2 (distance.js); the engines and horns bend
through it, the camera's moving never.

## V14 - 2026-12-03 - round 13 a police car's siren

Picked: B, the two-tone horns, bent as the car goes by | Not taken: A-wail
and A-yelp (the electronic siren), C (the motor siren)
Owner said: "go with siten B, and add that bending" (the Doppler offered);
then the bend "like a postprocess generic mechanism suitable for every
other sound, not baked into sound generator".
Taste learned: the European two-tone horns over the American wail and the
old motor siren - the plainest, least shrill of them (crest 1.5, 17% over
2.5 kHz); the bend is the distance model's for everything that moves (V13).
Next: finished - `shared/gen/siren.js` (`police/0`), soundman sirens in
place of the cartoon `siren/0`, each car's voice bent as the engines'
(distance.js BEND). No yelp: not asked for.

## V15 - 2026-12-09 - round 14 the far north's storm whistling

Picked: A and C, taken in turns | Rejected: B (lines singing)
Owner said: "b is bad. a and c is very good, i cannot decide on one
specific, so you could keep them both and use interminently. as player
approaches total north, the sound should pickup progresively. this is only
ambient sound that should be there, and its same for ice and ground areas."
Taste learned: whistles that glide with the wind (aeolian tones, a narrow
band each) are real; a line holding a pitch and stepping between modes -
the most tonal - is not. Over the plain wind, nothing else.
Next: finished - `shared/gen/whistle.js` (`whistle/0-1`, `squall/0-15`,
`POLAR`); soundman: the far north by how far in (core/climate heat, -27 to
-45 °C), its two kinds in turns, frozen sea the cold's land, not the sea.

## V16 - 2026-12-09 - the owner's notes: quieter close sounds, a steadier bend

Owner said: engines too loud - at 5x as now at 4x; at 3x mostly the
town's hum, sirens still breaking in; cows and sheep barely at 3x, not at
1x; no whoosh as cars pass; police sirens bend with the car's speed.
Done: engines heard a zoom step further off (distance.js `further`),
animals faded out by d 0.75, the skyline's vehicles without their tyres'
rush, the bend held steady (at most 20 m/s, followed 0.35 s, jumps put
there at once); `lab/doppler.html` to hear it.
