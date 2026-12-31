/**
 * The words over the buildings (2D's client/serviceman refresh): what one
 * goes without, in red, how far along one going up is ("40%") and a
 * storey more ("L3 40%"), in white - over the middle of its footprint, a
 * tile above the ground (a quarter of one over a site's pit) - for the
 * player's city's buildings in the view's sight, worked out again a tick,
 * put away while the overlays are hidden (view/hidden). Through a view's
 * label. See packages/isometrica-view/docs/view.md (Words).
 */
import { isCutAway } from "./pick";
import Events from "shared/events";
import Terrain from "isometrica/core/terrain";
import BuildingState from "isometrica/core/buildingstate";
import BuildingClassCode from "isometrica/data/classcode";
import Rotation from "isometrica/core/rotation";
import { wantOf, wordFor } from "isometrica/core/worth";

/** A warning is red; how far along a building going up is, white. */
export var WARNING = "rgb(255,64,64)",
  PROGRESS = "white",
  // how high over the ground, tiles: over a roof, and by a site's pit
  HEIGHT = 1,
  PIT_HEIGHT = 0.25,
  C = [0, 0, 0, 0];

var BOX = new Float64Array(4);

/**
 * What is written over building b of city, or null: {text, colour}.
 */
export function wordsOver(city, b) {
  var state = b.getState();

  // nothing is missed of one coming down
  if (b.demolishing) return null;
  if (state === BuildingState.underConstruction)
    return {
      text: Math.floor(b.getProgress() * 100) + "%",
      colour: PROGRESS,
    };
  if (b.upgrading !== undefined && b.upgrading())
    return {
      text:
        "L" + (b.level + 1) + " " + Math.floor(b.upgradeProgress() * 100) + "%",
      colour: PROGRESS,
    };
  // on fire, or burnt down: nothing more to want
  if (state === BuildingState.burning || state === BuildingState.ruin)
    return null;

  var missing = wantOf(city, b);

  return missing === null ? null : { text: wordFor(missing), colour: WARNING };
}

/**
 * @param world {{core, view}} the world and its view
 * @param hidden {Hidden} the overlays put away (view/hidden)
 * @param opacity {function(number): number} how see-through the building
 *   on a tile is drawn now (a word fades with its building: view/fade)
 */
export default function Labels(world, hidden, opacity) {
  var self = this;

  this.world = world;
  this.hidden = hidden;
  this.opacity = opacity;
  // the labels up, by key ("b" + the building's tile) -> {text, colour}
  this.shown = new Map();
  this._refresh = function () {
    self.refresh();
  };
  Events.on(world.core, world.core.events.tick, this._refresh);
  this.stop = hidden.on(this._refresh);
}

/** The words as they are now: put up, changed, taken away. */
Labels.prototype.refresh = function () {
  var w = this.world,
    view = w.view,
    city = w.core.cities.getCity(0),
    was = this.shown,
    now = new Map(),
    self = this;

  if (!view.label) return;
  if (city && !this.hidden.hidden) {
    var list = city.buildings.getBuildings(),
      box = view.footprint(BOX);

    for (var i = 0; i < list.length; i++) {
      var b = list[i],
        x = Terrain.extractX(b.tile),
        y = Terrain.extractY(b.tile);

      if (
        x < box[0] - 4 ||
        y < box[1] - 4 ||
        x > box[2] ||
        y > box[3] ||
        b.data.classCode === BuildingClassCode.road ||
        b.data.classCode === BuildingClassCode.tree
      )
        continue;

      // over one in a cave while one is in there, over none cut away with
      // its hill, on a floor over the cut or on top
      var under = Terrain.isUnder(b.tile),
        open = view.cutAt ? view.cutAt() : null,
        corners = self.world.core.terrain.tileCorners(b.tile, C);

      if (
        under
          ? open === null || Math.min.apply(null, corners) >= open.h
          : open !== null && isCutAway(open, x, y, corners)
      )
        continue;

      var words = wordsOver(city, b);

      if (words === null) continue;

      var key = "b" + b.tile,
        o = this.opacity(b.tile),
        old = was.get(key),
        site = b.getState() === BuildingState.underConstruction;

      now.set(key, { text: words.text, colour: words.colour, o: o, s: site });
      if (
        old === undefined ||
        old.text !== words.text ||
        old.colour !== words.colour ||
        old.o !== o ||
        old.s !== site
      )
        view.label(
          key,
          x + Rotation.sizeX(b.data, b.rotation) / 2,
          y + Rotation.sizeY(b.data, b.rotation) / 2,
          words.text,
          {
            colour: words.colour,
            h: under ? Math.max.apply(null, corners) : undefined,
            opacity: o,
            lift: site ? PIT_HEIGHT : HEIGHT,
          },
        );
    }
  }
  was.forEach(function (l, key) {
    if (!now.has(key)) self.world.view.label(key, 0, 0, null);
  });
  this.shown = now;
};

Labels.prototype.dispose = function () {
  Events.off(this.world.core, this.world.core.events.tick, this._refresh);
  this.stop();
};
