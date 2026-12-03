# Round 10 - the cars' own engines

Asked: "cars generate their own rumbling motor sound, some diesel for bus
and trucks with vans and petrol for cars. Two levels of engine
displacement for diesel (bus and trucks, and vans are smaller
displacement), and one variant of petrol for light cars. In stereo, heard
on zoom-in, almost none at zoom-out. Instead of simulation I want more
realistic sounds from cars."
Research: knowledge/vehicles.md (Farnell's ch. 45 "Cars", read in the
SuperCollider port; Doerfler & Wyse 2026, pulse trains through
Karplus-Strong pipes; diesel combustion noise, IOA and SAE papers; Wwise
and FMOD engine practice).

Three engines in each option: a light car's petrol four (1.4 l, idles
820 rpm, cruises 2300), a van's diesel four (2.3 l, 780, 1900), a bus's
or lorry's diesel six (9 l, 600, 1350). Each made a sample at a time from
how fast it turns and how hard it pulls, as the game would run it live for
each car near the camera: its speed through a gearbox (three gears in
town, a moment off the throttle at each change, down them braking, idling
standing), panned where it is on screen, its pitch a little higher coming
than going, through the distance model, and faded out zooming out - gone
from d 0.85, -15 dB at the usual zoom (d 0.5). At most eight heard, the
nearest the middle.

| option | direction                         | replicates                                                        | listen for                                                                                                                                                          |
| ------ | --------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | Farnell's engine                  | Farnell, _Designing Sound_ ch. 45 (fig. 45.8), its numbers kept   | the textbook procedural engine: smooth pulses into a ring of warping delays - tonal, a hum with a burble; its diesels differ only by pace and sharpness             |
| B      | pressure pulses through the pipes | Baldan et al. 2015; Doerfler & Wyse 2026 (pulses, Karplus-Strong) | each firing a slug of gas through a ringing pipe and silencer; the diesels' block clattering at each firing (1-3 kHz), most idling; a turbo's faint whistle pulling |
| C      | grains of gas                     | a guess, after the crackle (V6): the engine as its events         | rougher and throatier: each firing a burst of noise through the pipe's broad resonances, a push under it; a diesel's firings each start with a click                |

Files (mp3 copies sent; wav in `out/`):

- `<option>-drive` - the petrol car, the van, the lorry one after another,
  zoomed all the way in: idling 2.5 s, pulling away up through the gears,
  cruising, braking, idling - going across the screen as it does.
- `<option>-street` - a street as the game would play it: traffic both
  ways, a queue at a red light (8-17 s, 30-38 s), a bus at its stop; the
  camera in the sky 10 s (only the town's hum), zoomed in over 25 s, held
  close 15 s. Under it the hum as the game now plays it - no horns,
  quieter zoomed in (-9 dB all the way in, next to from the sky).

Measured (dry, mono, % of energy low/mid/high, crest):

| option | petrol idle | petrol cruise | van idle | lorry idle | lorry pulling | B's knock under its exhaust |
| ------ | ----------- | ------------- | -------- | ---------- | ------------- | --------------------------- |
| A      | 90/9/1, 8.3 | 69/28/3, 6.6  | 89/10/1  | 91/8/1     | 57/39/4       | -                           |
| B      | 48/47/5     | 47/46/7       | 43/50/6  | 40/50/9    | 26/65/9       | van -11 dB, lorry -8 idling |
| C      | 77/20/3     | 54/40/7       | 75/20/5  | 70/22/7    | 44/46/10      | -                           |

The street zoomed all the way in, cars only: rms -15 dB, crest 7-9,
width 0.23-0.24 (each car one point, panned). From the sky the street is
the hum alone (-26 dB); zooming in the hum goes down 9 dB and the cars
come up, ending 14-16 dB over it.

Out of style: none - the highs are under 11% (house: 30%). New for the
game: a voice a car, live; STYLE.md gets a row once picked.

Open, for the finish: the game's cars get to speed in about a second; the
engines here pull away over 2.5 s (car) to 4.5 s (lorry). Heard in the
game, the engine may follow a little behind the car.

Verdict: C (V11) - finished: `shared/gen/motors.js`, live in the game.
