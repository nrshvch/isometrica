/**
 * The game as the world's view asks it (isometrica-view view/tools `play`): whose
 * a building is, what an order would come to, what is said over a building, how
 * far a tower waters. The view knows no city and no price. What the screens hear
 * of the view (placing, inspecting) is theirs to add.
 */
import CityWater from "isometrica/core/city/citywater";
import Resource from "isometrica/core/resourcecode";

/**
 * @param cities {CityService} a world's (world.js citiesOf)
 * @returns {Object} the calls below
 */
export function playOf(cities) {
  // the player's: the first there was
  function mine() {
    return cities.getCity(0);
  }

  return {
    /** What the player's orders go by (a command's `city`), or null before. */
    mine: function () {
      return mine() ? mine().id() : null;
    },

    /** And those on a building, or null for nobody's. */
    ownerOf: function (building) {
      var city = cities.of(building);

      return city === null ? null : city.id();
    },

    /** Every building of the player's, or none. */
    standing: function () {
      return mine() ? mine().buildings.getBuildings() : [];
    },

    /**
     * What each of a selection would cost and whether it can go up: in the
     * player's city, or as the first of it (CityBuildings#quoteSelection).
     */
    quoteBuild: function (code, tiles, rotation, looks) {
      return mine()
        ? mine().buildingService.quoteSelection(code, tiles, rotation, looks)
        : cities.quoteFounding(code, tiles, rotation);
    },

    /** What clearing tiles would come to (City#quoteClear). */
    quoteClear: function (tiles) {
      return mine().quoteClear(tiles);
    },

    /** And shaping them (City#quoteTerraform). */
    quoteGround: function (tiles, direction, moves) {
      return mine().quoteTerraform(tiles, direction, moves);
    },

    /** The money a building of code costs, 0 for none. */
    costOf: function (code) {
      return cities.rules.costOf(code)[Resource.money] || 0;
    },

    /** What a building of the player's goes without, in words, or null. */
    wantOf: function (building) {
      var want = cities.rules.want(mine(), building);

      return want === null ? null : cities.rules.wordFor(want);
    },

    /** How far one of code waters, tiles: 0 for what is no tower. */
    reachOf: function (code) {
      return CityWater.radius(code);
    },

    /** The tiles one of code standing on tile would. */
    watered: function (code, tile) {
      return CityWater.coverage(tile, CityWater.radius(code));
    },
  };
}
