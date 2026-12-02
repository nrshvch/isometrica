# Making the sounds and the music

After Andy Farnell's Designing Sound: look at what makes a sound - what
moves, what it moves through, how far it carries - and build a small model of
that, not a copy of a recording; a model is a few dozen lines, a knob turned
makes a variation. The pieces are every synthesis book's (Curtis Roads' The
Computer Music Tutorial).

## The cartoon ones (`shared/gen/sounds.js`)

A little toony on purpose, like the pixels:

- `thunder` - overhead, near, far off, a double strike: the crack (many short
  N-shaped waves from along the bolt), then the sky burping (trains of low
  pulses slowing under rumbling noise, later and softer from further along),
  the long roll under them.
- `horn` - beep, beep-beep, a little car's meep-meep, a bus's honk: two notes
  a third apart, squarish, through the horn's ring, each bending up into tune,
  a slap back off the buildings.
- `siren` - wail, yelp, two-tone nee-naw through a loudspeaker horn; loops,
  its pitch tuned so a whole number of cycles goes into every turn.
- `forest` - birdsong, and a breezier one: gusts, leaves rustling, chirps,
  trills, a two-note whistle, a warble, near and far.
- `sea` - calm, and rough with gulls: a swell rising, the break, the wash
  fizzing back, over the surf further out.
- `city` - day and night: traffic's roar coming and going, cars whooshing
  by, a hum, now and then a horn; quieter at night.
- `gulls` - crying and laughing: a breeze off the sea, the herring gull's
  long call.

## The real ones

- `skyline` (`skyline.js`) - day, rush hour, night: a real city heard from
  high above (the way Pizza Tycoon's city map hummed). The roar of the whole
  town an octave at a time, each wandering, falling off above 250 Hz, the top
  soaked up by the air; cars, lorries and buses rising out of it over seconds
  and sinking back (tyres, cylinders firing, a bus through its gears, its
  brakes hissing, back off the buildings); the wind up there; all in the
  long ring of the streets (an eight-line FDN). No horns: the cars near the
  camera sound their own (`motor`, `carhorn`). 36-second loops, two to six
  seconds each to make.
- `woods` and `offshore` (`country.js`) - the country from above, as real as
  the skyline: the air and the leaves soft and smooth, rising and falling,
  no tone or grain; what stands out far off, duller the further, ringing
  round about (`dsp.js` ring). `woods` by day: a breath in the treetops,
  leaves fluttering, and birds each its own song from where it sits, over and
  over - chaffinch, great tit (tea-cher), blackbird, robin, wren, wood pigeon,
  a woodpecker drumming - each a pure whistle sweeping fast (the syrinx).
  By night crickets near and far on their own beats and a tawny owl.
  `offshore`: a breeze and a gale over the sea, no waves (the sea on screen
  is calm). 36-second loops, one to three seconds each to make.
- `bells` (`bells.js`) - the old town's small church: one small bell, rung
  for a service (swung, a stroke about a second, coming up and dying down)
  or tolled (a few slow strokes). Its partials as founders name them - hum
  (faint), prime, tierce, quint, nominal and up - each two close together
  beating (its warble), soon quiet, a little ringing off the houses. Not a
  loop: played now and then.
- `blast` (`blast.js`) - a building blown up heard a hundred or two metres
  back, from above: the crack (a cluster of sharp fronts milliseconds apart,
  clipping - a snap, not a sonic boom), the fireball's roar (turbulent,
  crackling, its top closing as it cools), the building breaking (crunching
  grit, then a deep rumble of floors coming down), what it throws (gravel,
  glass, a lump landing), and the town round it (early reflections off the
  streets, then the town's ring), the top taken off by the air. Two kinds,
  one picked at random each time: TNT, or a ripple of demolition charges and
  then it going; neither over two seconds. Each knows `at`, when into it the
  building goes up, so the game starts it that long before the pieces fly.
- `fire` (`fire.js`) - a fire by how big it is, four loops the game
  fades between as it grows and dies: `crackle` (one window), `a room`, `a
house`, `a church` ablaze. Small, the wood's crackle and nothing else: no
  flame bed or hiss (any noise there is heard as wind or as noise -
  sound-design V2, V4). Broadband clicks of noise (steam and gas breaking
  out of the cells: a click in every band at once, never ringing at a
  pitch), each crackle a short run of them, clustered as a real fire's are
  (a Hawkes process: each makes more likely for 400 ms), most small and a
  few big (Pareto; a big one reaching lower), some with a breath of steam
  after, over a sizzle of tiny ones; all paced by the flames' flutter
  (log-normal, up to 14 Hz), which is not heard. Its numbers were fitted
  to a real fire's statistics (sound-design rounds 02, 06). Bigger, the
  crackle grows - six times busier, more big cracks, reaching down to
  280 Hz (timbers, not twigs), longer runs, wider - and a roar rises under
  it: under 120 Hz, as loud as the crackle is busy, surging at a
  building's puffing (about every 2 s), its lows outweighing the highs at
  a church (round 07, V8). Each way levelled as the hum (which rounds the
  biggest cracks off a little, as picked); `LOUD` is how much quieter each
  truly is, and `fireBlend(windows)` the four gains for a fire with so many
  windows' worth ablaze: the two nearest its size, at equal power, a
  church at 24 windows or more, the crackle going out under one - so the
  sound follows the fire at its own pace, holds as long as it burns and
  falls back as it dies (in-game.md). 36 s (crackle) and 24 s loops, about
  half a second each to make; about 38 MB as floats, all four.
- `motor` (`motors.js`) - the cars' engines, made a sample at a time from
  rpm and load, live in the game (in-game.md): a light car's petrol four,
  a van's small diesel four, a bus's or lorry's big diesel six. Each firing
  a grain of noise - the gas rushing out, a 0.7 ms rise and a few ms' fall,
  longer the bigger the engine - through the exhaust's three broad
  resonances (fixed in Hz, so the pitch moves through them), the pulse's
  push under it; a diesel's each starting with a click (its combustion,
  1-3 kHz, most idling). No oscillator: the pitch is the firings' rhythm,
  each cylinder a little early or late, no two alike (sound-design round
  08's C, V9). `Gearbox`: from the car's speed to rpm and load - up three
  gears pulling away, no faster than the engine pulls, off the throttle at
  each change, down them braking, idling standing. `MOTORS` has each
  engine's numbers; `loud` makes cruising as loud as the hum. The lab's
  `motor/0-2` is a drive: idling, pulling away, cruising, braking, idle.
- `carhorn` (`horns.js`) - each kind's horn, pressed four ways (a tap,
  beep-beep, leaning on it 1.6-2.4 s, tap-tap-and-lean): a light car's two
  trumpets a minor third apart (405/500 Hz), a van's disc horn (420), a
  bus's low pair (300/360), a lorry's air horns, a chord (196/247/294). The
  diaphragm's clicks at each note through the trumpet's resonance (a disc
  brighter, air lower), bending up into tune, soft-clipped (round 09's A,
  V10: the horn the hum had). `carhorn/<kind*4+press>`, `carhornWay`.

`forest`, `sea`, `city`, `gulls`, `skyline`, `woods`, `offshore`, `fire`
and `siren` loop; the rest play once (`motor` is a drive for the lab; the
game makes it live).

## The music (`shared/gen/music.js`)

- Slow, light, a little smoky jazz - a New York trio after hours: a Rhodes
  comping, an upright bass, brushes and a ride, and a lead that says a few
  things and leaves room.
- A piece per place - `town` (jazz guitar), `city` (muted trumpet by day, sax
  by night), `outside` (flute by day, vibraphone by night) - by `day` and by
  `night` (slower, darker keys, sparser, strings, a bigger room; the bass in
  two). Each three ways for the weather: `clear`; `rain` (lazy: half the
  notes, held, laid back, the bass on the roots, a slow brush swirl, dulled,
  tape wobble and record crackle; quieter); `storm` (picked up: the bass
  walking hard with dead notes, a busy ride, crashes and a tom fill every
  eight bars, Rhodes stabbing the offbeats, strings shivering, fills between
  phrases; louder).
- After the books: a standard's harmony (ii-V-Is, turnarounds, a backdoor
  cadence, modal pieces for the open country) in 32-bar AABA; the Rhodes in
  rootless voicings (3rd, 7th, 9th, 13th) moving as little as they can,
  comping on the Charleston and off the beat (Levine, The Jazz Piano Book);
  the bass walking - root on the downbeat, chord tones and steps, a half step
  into the next root (Friedland, Building Walking Bass Lines); the melody a
  motif stated, answered, restated over new chords and brought home on a long
  note, landing on chord tones on the strong beats (Levine, The Jazz Theory
  Book; Nierhaus, Algorithmic Composition).
- The instruments: the Rhodes Chowning's FM with the click of its tine; bass
  and guitar Karplus-Strong plucked strings; horns saws through formants; the
  vibraphone inharmonic bars and a motor's tremolo; the cymbals six square
  waves at odd ratios, as the old drum machines made theirs.
