/**
 * The city builder: the city is the player's to found, build, lay roads in
 * and shape the ground under - and where the city the delivery game is
 * played in is built, to be handed over to it (ui/city export).
 * What the page is, for the world it is played in (ui/session) - what the
 * game's server has to know too, its tick and the rest, is the rules'
 * (packages/city-sim-rules).
 */
export default {
  name: "builder",
  //where its cities are kept on the server, the game's own Worker
  //(worker/saves) - for the city to open anywhere by its address
  api: "/api",
  //where it is played for good: a city's address is this and its id, the
  //one shared from the HUD (ui/world/Hud)
  url: "https://peeps.land",

  //no hand-made city to start on: the world is Terragen's (isometrica
  //land), and a new player starts on a town generated on its land
  //(ui/session)

  //and a city generated afresh, built up, somewhere new - out of a seed
  //(citygen), loaded only when one is to be started on
  generator: function () {
    return import("isometrica/citygen/index");
  },
};
