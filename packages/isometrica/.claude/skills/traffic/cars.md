# The cars

## How many (`traffic/cars.js`)

A car for every four of the city's road tiles in the chunks drawn through
the day - the roads joining its buildings and out to its villages, not those
leading nowhere: the core's road networks (`core/networks.js`, `Logic#networks`;
the city's is city-sim-rules `cityroads.js`') - counted
against the cars in those chunks (agents.md) - more in the rush hours: about
one for every two and a half at eight in the morning and five in the evening.
A gravel lane counts for a quarter of a road and is a quarter as likely to be
set out from (GRAVEL_SHARE), so village lanes stay quiet. No network, no traffic.

## Why they are out (PURPOSES, CarScript#purpose)

Every car is out for a reason and only goes somewhere in the city - nothing
drives down a road that leads nowhere but to turn at its end. Mornings, light
cars set out from houses and are done at work; evenings the other way; the
rest of the day from one building to another; a few about the streets in the
small hours. A van calls from a house or shop to another; a cab from any
building to any other at any hour; a truck or lorry comes from anywhere into
the city; a police car goes about the streets. After the rush, light cars
more than the hour wants are done when they arrive.

## Called out (`core/responders.js`, `client/responders.js`)

The fire engines and the police called out to a fire or a blast are the
world's agents, not the traffic's: records in the core on its clock, as the
bulldozers are (`core/works.js`), stepped whether anybody looks or not, the
same for every player, saved with the world (buildings skill, core.md). The
client only draws them (below). The general rules this keeps are
`docs/decisions.md`.

- A call: a building of a network's owner (`core/networks.js` networkOf) on fire
  (core/fire `Fire.of`), looked for every second, or one blown up (`core/blast` explode, Responders#blast). The
  police pull in at a road by it (sceneRoad: one the road goes straight
  through, if one does).
- The fire engine: from the nearest of its owner's fire stations whose reach
  covers the call (data/civic `station`: `engines` 2, `reach` 32 tiles, as
  the crow flies) with an engine in and a way there by the network's roads -
  not one on an island (sendEngine). It sets out from its space on the
  apron (Responders#apronOf) and pulls in at the first road of its way by
  the building, short of the police's (postOn). None to be had: no engine,
  and what burns burns down.
- The police car: one put on a road of the network's 16-28 tiles off, out of
  sight there, picked by the world's chance - the same for everybody
  (sendPolice). The city's own police cars going about the streets are the
  traffic's, on each screen its own, so none of them can be the one sent.
- On their way they go at 1.8 times their pace, at the pace the roads are
  driven at then (core/congestion: all of it at night, less at the rush
  hours, the less the busier the network says it gets - of a city, the more people for
  its roads; `measured` is
  the seam for the pace of the traffic driven car by car, once every car is
  the world's). Each knows its way as it set out, and sees a road gone or
  made one way against it only three tiles ahead (wayOn): then it finds
  another way from there, or, none known, tries the next road toward the
  call, as anybody lost does (shared/route `toward`); nothing to try, it
  gives up and another is sent.
- There, the fire engine fights the fire once (core/fire `fight`): put out
  if what burns is still at half its health or more (`Fire.SAVE_FROM`),
  else it burns down and the engine stands by till it is out (Building
  REMAINS). The police car stands across the road, siren on: the road is
  shut both ways along it (core/closures, below). Put out, they stay an
  hour of the game's time after the last of them got there (OUT_STAY); at
  a blast, three (BLAST_STAY). Then the engine drives back into its space
  on the apron, and the police car drives off 8-14 tiles and is gone.
- Anything else can answer the same way: `Responders#dispatch` (name,
  start, tile) sends a kind of data/responders - by the roads, or straight
  over them (`roads: false`) - and one that fights fires fights it as an
  engine does (test:core sends such a kind).

### Drawn (`client/responders.js`)

- A record near the camera is drawn as a car of the traffic's
  (Carman#responder: a CarAgent and its Driver, its `responder` set)
  driving the record's way, kept up with it: faster the further it is
  behind, slower ahead (`band`), put where the record is when it is too far
  off (4 tiles out of sight, 12 in it). Siren going, the cars ahead of it
  pull over to the kerb a moment (makeWay, CarAgent#makeWay) - fire engines
  use the police's siren (sound skill, in-game.md). There it stands where
  its record stands (attend); the police car across the road (standAcross).
- A record gone (back in, driven off), its view drives the rest of its way
  and is gone at the end (finish): back on the apron, or off as a car done
  for the day is.
- A fire station in sight draws its engines at home, a picture each in its
  bay on the apron (data/civic `station.bays`, pixels of the picture as
  painted, each wholly on one tile of it), turned as the station is - gone
  while that engine is out (Responders#spotOut) or its view about. Each is
  drawn just after its tile's piece of the station (seat), so the house
  behind it never covers it nor it the house in front.

### A road shut (`core/closures.js`)

Which sides of a tile may not be driven across, and by whom - state, saved
with the world. Nobody knows a road is shut till it comes up to it: a car of
the traffic looks over the next three tiles of its way every second
(`Driver#tilesAhead`, `Closures#ahead`, `Driver.SHUT_SEEN`), and seeing one
remembers it a minute (`seenShut`, `Driver.SHUT_KEPT`) and goes another
way from where it is (reroute). Its routes keep out of the roads it
remembers (`Traffic.route` `shut`), and a tile in front of one is as good as
the end of a road to it: it turns round there if that is the way. No way
round, it turns back in front of it and about the roads a few tiles
(`Traffic.wander`), lost, and after a while is gone. test:traffic plays both
(road shut, shut, no way round).

## Done for the day

It does not vanish: it pulls in at the kerb at the end of its way - on a
straight bit a tile or two on if it would end in a junction or round a bend -
stands a moment, lamps off, and dissolves a pixel at a time (parkToLeave,
leave). A car that has waited a minute in a queue that does not move turns
off out of sight and is put on some other road - a queue behind a bus at its
stop waits for it.

## Keeping its way (findWay)

It drives by what it knows: a road changed further on it finds only as it
comes up to it. A road on its way pulled up, or made one way against it: it
finds another from where it is; a road shut, the same (above). Its road
pulled up from under it: it drives slowly off the edge straight to the
nearest road, hazards on, and on from there. Nowhere to go: it wanders the
roads it can reach, slowly, hazards on, till it finds its way - or after a
minute and a half lost it pulls in and is gone, as a car done for the day
is.

## Breaking down

Every so often: it pulls over to the kerb out of the way and stands smoking a
while, then pulls back out once the lane behind is clear. Only on a street,
clear of junctions, where it can pull over - until then it crawls on.

## Buses

A bus for every two stops loaded, none at night, each on a round of a few
stops near each other. A stop is a road with a shelter on each pavement
(`client/road.js` Road#isStop; painted by `shared/gen/roads.js`). The city a
new player starts on has a few stops; a city with none is given a few as it
is opened, on straight streets with something built along them.

## Roads: speed (`core/roadrules.js`) and cost

- Speed is the road's (paceOf, Driver#pace): asphalt its own, cobbles a
  tenth slower, gravel a tenth slower again.
- A tile of asphalt costs $1,000 to lay, cobbles 70% of that, gravel half
  (the rules' `costOf`; city-sim-rules `numbers.js` ROADS) - quoted and charged alike - and nothing
  to keep, so a town can reach its farms with lanes. Clicked, a road is ground
  like any other.

## Eight ways round

Cars are painted along x and y and half way between: how they cut a corner
turning at a junction, swing round to turn back, pull over to the kerb and
out, and pull out round a bus.
