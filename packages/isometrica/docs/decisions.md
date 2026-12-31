# Decisions: how the world's agents and its traffic are built

General decisions the owner made while the fire engines and police were
built (2026-12-07). They hold for whatever comes next that is like them:
firemen, a fire helicopter, ambulances, a tow truck, roadworks shutting a
lane, a player's own car. How each part works is in its skill, not here
(traffic cars.md, Called out; buildings coming-down.md, Fire). The owner's
own words are in `multiplayer/INTENT.md` (Decisions).

## The world decides, the same for every player

- What the world does is decided in the core, headless and deterministic
  (the world's clock, its seeded chance, names that last), so every player
  watching a city sees the same thing. A client draws it; it never decides
  it. This is a requirement, not a nicety: every car is an agent, and some
  of them may be other players' cars, driven by them.
- So the fire engines and police are records of the core
  (`core/responders.js`), stepped whether anybody looks or not, saved with
  the world - the way the bulldozers are (`core/works.js`). A fire out of
  sight is answered all the same.

## Agents, not logic spread round the code

- Each thing that acts is an agent with its own state and its own steps -
  a fire station, a fire engine, a police car - not branches in a manager.
  The client's view of one is a view: it follows its record and draws it.
- What can be acted on has a hook of its own, and whatever acts uses it: a
  fire is fought through `core/fire.js` (`Fire.of`, `fight`), whoever
  fights it - an engine's crew today, firemen or a helicopter later. A kind
  is a row (`data/responders.js`: keeps to the roads or not, fights fires,
  shuts the road); `Responders#dispatch` sends any of them.
- What changes for everybody is state, not a side effect: a road shut is a
  row of `core/closures.js` (which sides, by whom), saved; what drives reads
  it as it comes to it. Nothing is broadcast to the traffic.

## Driving by what you know

- Nobody knows the roads ahead better than a real driver would. A driver
  drives by the way it knew when it set out (its memory); it finds a road
  shut, pulled up or made one way only when it comes up to it - a few tiles
  ahead - and changes its way there. Remembered a while, a road shut is
  kept out of after.
- Roads can be built, pulled up or shut at any moment. A car adjusts then
  and there: another way from where it is; none, it turns round in front
  of what is shut, as at the end of a road (a dead end is somewhere to turn
  round); none at all, it feels its way toward where it is going, and in
  the end gives up and goes - it is never stuck to be taken off by a timer.
- The same holds for the world's agents in the core (`wayOn`, `findAgain`,
  `shared/route` `toward`) and for the traffic on screen (`traffic/cars`
  findWay, `Traffic.route` with the roads it knows are shut,
  `Traffic.wander`), and the traffic testbed plays it (test:traffic).

## Where nobody watches

- Out of sight, simpler is fine, but something still happens there: the
  world's cars drive the roads at the pace the roads are driven at then
  (`core/congestion.js`: the time of day, how many people a city has for
  its roads) rather than car by car.
- Where at least one player watches, the true traffic model should count
  instead - once every car is the world's agent. `Congestion#measured` is
  the seam for it: the pace measured where the traffic is driven in full.
  Until then the traffic on each screen is that page's own, and it makes
  way for the world's cars (pulls over for a siren) rather than holding
  them up.

## The choices made for this feature

- A fire engine comes only from a fire station of the city's whose reach
  covers the fire, as the crow flies, and only if there is a road from it
  there (not from an island). In time - what burns at half its health or
  more - it puts the fire out; later, or with none to come, the building
  burns down, and an engine there stands by till it is out.
- A fire station keeps two engines, standing on the parking spaces of its
  apron while they are in.
- The police: the city's police cars go about the streets, and that is
  enough for now. One called out comes from out of sight; while the
  traffic is each page's own, the world puts its own on a road some way
  off (16-28 tiles) rather than taking one of the cars on a screen.
- The police car stands across the road with its siren on, and the road
  is shut to the traffic both ways; the fire engine has the police car's
  siren.

## The ground (2026-12-29)

How it works is in `packages/isometrica-view/docs/view.md` (The ground in three axes).

- One store in three axes for rock and air, floors and everything; every edit
  lives in it. The limits there were came from keeping heights only.
- The generator's height map stays the base and nothing is kept for untouched
  ground: the world is far too big to store.
- The mesher and its coarse, even, faceted triangles stay, and untouched ground
  comes out triangle for triangle: the owner likes how it looks.
- Every vertex is snapped to the grid, on walls, floors and ceilings too: tile
  corners across, whole steps up. No smoothing, no simplifying.
- A layer of rock has its lower bound in it and not its upper one, and edits
  are whole steps: so a roof one step thick holds.
- Round shapes have the ground's own angles: 1-4 steps a tile, steeper by
  quarters of a tile sideways, the same mirrored overhead. Brushes have a
  whole radius and their middle on a tile's corner: off it they come out uneven.
- Digging never raises a corner.
- The cliffs' carving is on every wall, dug ones too: one rock, one look.
- Cells to build on are a layer over the ground, not how it is stored.
- Nothing narrower than a tile or thinner than a step: accepted.
- A tunnel is part of the ground, with no mesh of its own and no rule of how
  much rock must be left over it but that there is some.
