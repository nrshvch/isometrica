# The screens

## Layout

The world is drawn under everything, as high as the window (`kit.jsx`
LayeredLayout); over it, kept to the middle of a wide screen (Container), the
top and the bottom bars. A screen (catalogue, city screen) is a card over the
world dimmed behind it, as high as the HUD leaves; its contents scroll under
its title. Cards: sky white by day, night blue once the world is drawn at
night, corners all but square, colour kept for meaning.

## Top (`world/Hud.jsx`)

The city's money (opens and closes the city screen) and what comes in a
tick; under it the city's name and population (back to the city); the time
(a sun, or a moon while the world is lit by night); the map; the menu - the
day and night going by with the clock or held (2D's switch, off to begin
with: ten in the morning) and under it the hour held by hand (Morning 7,
Noon 13.25, Evening 20, Night 1; pressed again it lets go), the grid over
the ground (on to begin with as 2D's, kept off if switched off),
the city's address at https://peeps.land shared or copied, the game put on
the home screen where the browser can (`install.js`), a new city (on empty
land, or generated
afresh: "New tiny town", "New random town", "New random city", "New
Peepsopolis" -
isometrica's citygen, `session.js` startGenerated, see
`docs/cities.md#generated-cities`), each under an id of its own, and the five
cities played most lately. On a phone the money and the time take the top,
the name and the buttons the line under it. W goes round the kinds of
weather, and back to the game's own.

## Bottom (`world/WorldHud.jsx`)

Where a thumb is: the bar of the world's buttons - the city, the catalogue, a
road, the ground, or those of the action going on, its tick faded while it
cannot be pressed - and over it a card of what to do, and over that a new
release ready (`UpdateReady.jsx`). A building tapped (nothing else going on):
the bar has only Upgrade (a block of flats or offices; faded while one goes
on, or at the top level), Replace, Demolish, Blow up and Fire up, and the
card says what it is and what it is worth (`city-sim-rules/worth`
describe) - how far along it is, its level and what the next costs, or how
far along the upgrade is, what it makes a tick, who lives or works in it,
what it goes without, its health - kept up to date; a tap anywhere else puts
it away.

## Tools

- Roads: gravel (the default), cobbles or asphalt toggled along the bottom
  while laying, the preview changing with it; toggled again, one way only,
  again the other way, again both ways (icons `-two`, `-one`, `-back`); the
  next road starts the way the last was laid, till the page is left. Laid
  over a lesser road it upgrades it, over one of the same or more it is
  turned down.
- Ground (isometrica-view `view/tools` shape, over `view/shaping`): tiles
  picked and pulled up or down by the ball over them, a tile alone by a
  corner's dot too, the ground round coming along as Smoothing is toggled;
  or cleared; priced over them,
  done with the tick, what was pulled dropped with the cross.
- Placing a building: the dice next to turning it picks another of the same
  kind for every footprint of the selection.
- Founding: with no city yet the bar's button opens the catalogue on
  everything; the first thing put down founds it, Done asks for its name
  (`Prompt.jsx`), $100,000 to start; the dice takes the camera to another
  spot for a town.

## The border (`city-sim-rules/cityarea`, `ui/hold.js` border)

One outline round the city's area along the tiles' edges (isometrica
`city-sim-rules cityroads` AREA), a highlight of the view's, drawn again when
the city's roads changed. (2D's border also showed the area a placing
would make, what stood apart, and town limit signs: not yet on 3D.)

## Catalogue (`catalogue/Catalogue.jsx`)

A card each: picture, cost, who lives and works there, what it needs and
gives. Order: what a game starts with (needing neither road nor water:
village houses, the old town, the water tower, the pump station, then
parks), then everything else, houses then shops, a tier at a time, cheaper
first. A card picked is built - back in the world, the selection up. Replace
(`/<id>/replace/<tile>`): only what covers the building's ground, turned one way
or another (isometrica `core/replacement`), each at what it would come to
with clearing included, its own kind among them for another look.

## Other screens

- `Splash.jsx`: "Denis Narushevich's Peepsland" - the maker small over the
  name, the name in Chakra Petch - on the night's blue, a bar of how far
  along (the view's `progress`: the ground in sight meshed; `hold.js`
  painting), the release or "dev" and the commit along the bottom
  (`vite.config.js`). Fades once it is all there, or after half a minute.
- `Welcome.jsx`: after a minute or more away, how long and what the city made
  meanwhile, under OK; what it made floats up over it once the splash goes.
- `city/CityScreen.jsx`: budget, people, services.
- `DebugPanel.jsx`: frames a second (counted by the page's frames), what
  the view drew last (draw calls, triangles: its `stats()`), the ground's
  chunks meshed of those wanted, the cars, the GPU's buffers, the heap - a
  few times a second; green easy on a phone, red too much (LIMITS).
- `WorldMap.jsx` (the HUD's map button): the world from above, north up, a
  sheet over the dimmed game that is all map. Its ground and what is built
  are isometrica-view's (`worldmap/`, its skill `worldmap`): Satellite, the
  ground as it is in the world, or Heights, a chart of them (kept in the
  browser). `mapoverlay.js` draws over it: the frame, a chart's black and
  white bar in round numbers of tiles, their figures on the map, the cities
  by their middles (City#center), the camera and a beam the way it looks
  (its yaw; north is always up). Dragged (it glides on), pinched
  or wheeled; + and - only where there is a mouse; the sight goes back to the
  camera; a tap puts the camera there; Esc or a tap off the sheet closes it.
  It never zooms out past the world's edges. It runs apart from React, a
  frame only when something changed.
