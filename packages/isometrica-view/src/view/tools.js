/**
 * The player's tools on any view, through the contract alone: placing what
 * the catalogue puts up and laying roads (a selection of footprints,
 * view/selection, dragged and pulled by its handles; green and red under
 * it; quoted and sent as view/orders), founding the city with the first,
 * looking at a building and what its buttons do (demolish, blow up, fire,
 * upgrade, replace), shaping the ground (view/shaping). The view's tools (go3d step 06). They talk to the game's screens through the ui it was handed, as
 * the 2D buildman did (worldScreen, showActionControls, showPrompt).
 * What they draw over the world is 2D's (go3d step 10d): the marks'
 * colours and widths, the ghost of what is placed, a price tag over every
 * footprint, the buildings round a selection fading, a water tower's
 * reach, the words over the buildings (view/labels) and the tap that puts
 * the overlays away (view/hidden).
 * See packages/isometrica-view/docs/view.md (Tools) and the buildings skill.
 */
import Events from "shared/events";
import Core from "isometrica/core/main";
import BuildingState from "isometrica/core/buildingstate";
import BuildingClassCode from "isometrica/data/classcode";
import BuildingData from "isometrica/data/buildings";
import { variantOf } from "isometrica/core/sites";
import ErrorCode from "isometrica/core/errorcode";
import Replacement from "isometrica/core/replacement";
import Rotation from "isometrica/core/rotation";
import { cornersOf } from "./outline";
import Selection, { RESIZE } from "./selection";
import { WALL } from "shared/tileray";
import { castRay, NOTHING } from "./pick";
import Level from "./level";
import * as Orders from "./orders";
import { handleMarks, handlesOf, touched } from "./handles";
import Plane from "./plane";
import * as Shaping from "./shaping";
import * as RoadPlan from "./roadplan";
import Surface from "isometrica/core/surface";
import Hidden from "./hidden";
import Labels from "./labels";
import { fadeAround } from "./fade";
import { castSolids } from "./solids";

var Terrain = Core.Terrain,
  TileIterator = Core.TileIterator;

var RAY = new Float64Array(6),
  // (7 long: the side of a wall met, and what it is seen from)
  HIT = new Float64Array(7),
  SCREEN = new Float64Array(3),
  // 2D's marks, in its frame's pixels (view/frame.js). A selection's
  // tiles: a line 2 wide round each (client/buildman updateHilite)
  WIDTH = 2,
  // a handle: its arrow or square alone, white (client/areaselector)
  HANDLE = { fill: "none", border: "none", marker: "rgb(255,255,255)" },
  // the building looked at: a white line round its footprint, on the
  // tiles' edges (client/serviceman outlineFootprint)
  LOOKED_AT = {
    border: "rgb(255,255,255)",
    outline: true,
    lot: true,
    width: 2,
  },
  LOOKED_COVERED = Object.assign({ layer: "covered" }, LOOKED_AT),
  // what a water tower waters (components/tileareaborderrenderer's own
  // look, client/serviceman showCoverage)
  REACH = {
    fill: "rgba(0,160,255,0.35)",
    border: "rgba(0,192,255,0.9)",
    outline: true,
    width: 2,
    dash: [6, 4],
    inset: 3,
  },
  // how see-through what is being placed is drawn: one that would go up,
  // one that could not (client/buildman PREVIEW_OPACITY)
  PREVIEW = 0.75,
  PREVIEW_BLOCKED = 0.35,
  // words' colours: a cost, a refusal and a price tag (2D's showText,
  // createTag), a tag for what cannot be paid or done, income (showIncome)
  COST = "rgb(255,64,64)",
  GREY = "rgb(160,160,160)",
  INCOME = "rgb(96,224,96)";

/**
 * @param world {{core, host, view, ui, play}} the world (core/logic), where
 *   it runs (view/host), its view (view/contract), the game's screens'
 *   ui (gameScreen()) and the game's part. Its play answers what the world
 *   does not know - mine, ownerOf, standing, quoteBuild, quoteClear,
 *   quoteGround, costOf, wantOf, reachOf, watered (city-sim-rules play.js) -
 *   and may listen to what is done: placing, inspecting
 */
export default function Tools(world) {
  this.world = world;
  // the tool going on (placing), or null: looking at buildings
  this.active = null;
  this.lastRoad = { material: "gravel", way: "two" };
  // what the ground was last shaped with (shape)
  this.lastShape = "shape";
  // whether the ground round comes along (shape)
  this.smooth = true;
  // what was said over the world last (floated by the view), for tests
  this.words = [];
  // a road's run as it would be laid ({tiles, surfaces}), for tests
  this.planned = null;
  this.looked = null;
  this.lookedTokens = [];
  // the price tags up over a tool's selection: [{tile, text, grey}]
  this.tags = [];
  // how many corners' heights are up (measure); whether they are to be
  // (setNumbers: for debugging, off)
  this.heights = 0;
  this.numbers = false;
  // the tiles whose buildings are drawn see-through, and how (view/fade)
  this.faded = new Map();
  // the overlays put away by a tap on nothing (view/hidden), and the
  // words over the buildings (view/labels)
  this.hidden = new Hidden();

  var self = this;

  this.labels = new Labels(world, this.hidden, function (tile) {
    var o = self.faded.get(tile);

    return o === undefined ? 1 : o;
  });

  var core = world.core;

  // each tick the building looked at is let go of once it is gone -
  // bulldozed, burnt down, blown up (2D serviceman refreshInfo)
  this._tick = function () {
    if (
      self.looked !== null &&
      core.buildingService.get(self.looked.tile) !== self.looked
    )
      self.inspect(null);
    // money came, or somebody else changed the ground, under a pull
    if (self.active !== null && self.active.shaping) self.active.requote();
  };
  Events.on(core, core.events.tick, this._tick);
  // what went up floats what it cost over its middle; a site from a tile
  // up, clear of how far along it is (2D buildman showConstructionCost)
  this._built = function (sender, b) {
    var cost =
      b.expense !== undefined ? b.expense : world.play.costOf(b.buildingCode);

    if (!cost) return;
    say(
      self,
      b.tile,
      "-$" + money(cost),
      b,
      b.data.classCode !== BuildingClassCode.road &&
        b.getState() === BuildingState.underConstruction
        ? 1
        : 0,
    );
  };
  Events.on(core.buildings, core.buildings.events.buildingBuilt, this._built);
}

/** Its listening to the world ended. */
Tools.prototype.dispose = function () {
  var core = this.world.core;

  Events.off(core, core.events.tick, this._tick);
  Events.off(core.buildings, core.buildings.events.buildingBuilt, this._built);
  this.labels.dispose();
};

// "1,234": money as 2D wrote it (numeral's "0,0")
function money(amount) {
  return Math.round(amount).toLocaleString("en-US");
}

// how high the floor of a cell under the ground is, steps - of the ground,
// undefined: the view knows
function heightAt(terrain, cell) {
  return Terrain.isUnder(cell)
    ? Math.max.apply(null, cornersOf(terrain, cell, true, [0, 0, 0, 0]))
    : undefined;
}

// the height of a tile's highest corner, on this ground
function highest(terrain, tile) {
  return Math.max.apply(null, cornersOf(terrain, tile, false, [0, 0, 0, 0]));
}

// price tags over footprints, by a view that can (View3D label): list
// [{tile, sizeX, sizeY, text, grey}], in the place of those up; kept for
// tests (tags). 2D's buildman createTag: a tile over the ground
function tag(self, list) {
  var view = self.world.view,
    was = self.tags.length;

  self.tags = list.map(function (t) {
    return { tile: t.tile, text: t.text, grey: t.grey === true };
  });
  if (!view.label) return;
  for (var i = 0; i < Math.max(was, list.length); i++) {
    var t = list[i];

    if (t === undefined) view.label("tag" + i, 0, 0, null);
    else
      view.label(
        "tag" + i,
        Terrain.extractX(t.tile) + t.sizeX / 2,
        Terrain.extractY(t.tile) + t.sizeY / 2,
        t.text,
        {
          colour: t.grey ? GREY : COST,
          h:
            t.h === undefined ? heightAt(self.world.core.terrain, t.tile) : t.h,
        },
      );
  }
}

// how high each corner is while the ground is shaped (Shaping.heights): white
// as the picked ground, HIGHER and LOWER than it; in the place of those up
function measure(self, list, ground) {
  var view = self.world.view,
    was = self.heights;

  self.heights = list.length;
  if (!view.label) return;
  for (var i = 0; i < Math.max(was, list.length); i++) {
    var c = list[i];

    if (c === undefined) view.label("high" + i, 0, 0, null);
    else
      view.label("high" + i, c.x, c.y, String(c.h), {
        colour: c.over > 0 ? HIGHER : c.over < 0 ? LOWER : "white",
        size: 0.75,
        lift: 0.1,
        // (on ground that is not there yet)
        h: ground && ground !== self.world.core.terrain ? c.h : undefined,
      });
  }
}

// the buildings round tiles drawn see-through, so that a tower in front
// of the selection does not hide it (view/fade; null: all solid again)
function fade(self, tiles) {
  var view = self.world.view,
    was = self.faded.size;

  self.faded =
    tiles === null
      ? new Map()
      : fadeAround(self.world.core.buildingService, tiles);
  if (was === 0 && self.faded.size === 0) return;
  if (view.fade) view.fade(self.faded);
  // the words over them fade with them
  self.labels.refresh();
}

// a tool took the world over: what was put away comes back, what was
// looked at is let go (2D serviceman onBusyChange)
function busy(self) {
  self.inspect(null);
  self.hidden.busy(true);
}

// the tile under screen point sx, sy and where on it (HIT x, y), or -1; on
// the ground as a tool shows it would be, while it does
function tileAt(self, sx, sy) {
  var w = self.world,
    shown = (self.active !== null && self.active.ground) || w.core.terrain;

  return castRay(w.view.ray(sx, sy, RAY), shown, HIT, cutOf(w));
}

function cutOf(w) {
  return w.view.cutAt ? w.view.cutAt() : null;
}

// words over tile - over the middle of building `over`'s footprint where
// they are about one (2D buildman placeOverArea) - `lift` tiles up, floated
// by a view that can (View3D say), kept for tests
function say(self, tile, text, over, lift) {
  var view = self.world.view,
    sx = over ? Rotation.sizeX(over.data, over.rotation) : 1,
    sy = over ? Rotation.sizeY(over.data, over.rotation) : 1,
    at = over ? over.tile : tile;

  self.words.push({ tile: tile, text: text });
  if (self.words.length > 16) self.words.shift();
  if (view.say && tile !== -1)
    view.say(
      Terrain.extractX(at) + sx / 2,
      Terrain.extractY(at) + sy / 2,
      text,
      /^\+\$/.test(text) ? INCOME : COST,
      lift || 0,
      heightAt(self.world.core.terrain, at),
    );
}

/** Income floated over tile (the game's: a city's takings). */
Tools.prototype.income = function (tile, amount) {
  say(this, tile, "+$" + money(amount));
};

// whether there is anything to show for a building clicked: not for a
// tree or a road, nor before it has a city (2D serviceman hasInfo) - but a
// water tower's reach always
function shows(play, building) {
  var c = building.data.classCode;

  return (
    play.reachOf(building.buildingCode) > 0 ||
    (c !== BuildingClassCode.tree &&
      c !== BuildingClassCode.road &&
      play.ownerOf(building) !== null)
  );
}

/**
 * A tap: the tool's, or a building looked at - the same one again, or
 * anything else, lets it go - and on nothing, with nothing looked at, the
 * overlays put away or brought back (2D serviceman onClick).
 */
Tools.prototype.click = function (sx, sy) {
  var tile = tileAt(this, sx, sy);

  if (this.active !== null) {
    this.active.click(tile, sx, sy);
    return;
  }

  // what is drawn under the tap, as 2D picked by the sprite: a building
  // the ray lands on before the ground (view/solids), else what stands on
  // the ground's tile
  var looking = this.looked !== null,
    core = this.world.core,
    play = this.world.play,
    told = function (b) {
      return shows(play, b);
    },
    b =
      castSolids(
        core,
        RAY,
        HIT[3] === NOTHING ? Infinity : HIT[2],
        told,
        cutOf(this.world),
      ) || (tile === -1 ? null : core.buildingService.get(tile)),
    shown = b !== null && told(b);

  this.inspect(shown && b !== this.looked ? b : null);
  this.hidden.tap(shown, looking, false);
};

Tools.prototype.dragStart = function (sx, sy) {
  return (
    this.active !== null && this.active.dragStart(tileAt(this, sx, sy), sx, sy)
  );
};

Tools.prototype.drag = function (sx, sy) {
  if (this.active !== null)
    return this.active.drag(tileAt(this, sx, sy), sx, sy);
};

Tools.prototype.dragEnd = function () {
  if (this.active !== null) this.active.dragEnd();
};

/**
 * The building looked at (null: none): a white line round its lot over
 * its neighbours and under the building itself, a water tower's reach
 * under the line; its buttons up (the game's inspecting). 2D drew the
 * building once more over its neighbours - a sprite; a 3D copy over
 * everything brought its foundation's walls across the road.
 */
Tools.prototype.inspect = function (building, noReach) {
  var w = this.world,
    view = w.view,
    keep =
      building && building.data.classCode !== BuildingClassCode.road
        ? building
        : null;

  this.lookedTokens.forEach(function (t) {
    view.unhighlight(t);
  });
  this.lookedTokens = [];
  if (view.ghost) view.ghost("looked", null);
  this.looked = keep;
  if (keep !== null) {
    if (w.play.reachOf(keep.buildingCode) > 0 && !noReach)
      this.lookedTokens.push(
        view.highlight(w.play.watered(keep.buildingCode, keep.tile), REACH),
      );
    // the line round its lot, the building itself covering what of it
    // lies behind (2D drew the building once more over the line, and both
    // over the neighbours): its depth alone drawn for the line to be
    // tested against. Nothing finished to cover it with of a site, nor of
    // a block a storey more is going up on (2D serviceman raise)
    var covers =
      view.ghost !== undefined &&
      keep.getState() === BuildingState.ready &&
      !(keep.upgrading !== undefined && keep.upgrading());

    if (covers)
      view.ghost("looked", [
        {
          tile: keep.tile,
          code: keep.buildingCode,
          rotation: keep.rotation,
          level: keep.level,
          surface: keep.surface,
          look: keep.look,
          opacity: 0,
        },
      ]);
    this.lookedTokens.push(
      view.highlight(tilesOf(keep), covers ? LOOKED_COVERED : LOOKED_AT),
    );
  }
  if (w.play.inspecting) w.play.inspecting(keep);
};

/** The building looked at, or null (2D serviceman's inspected). */
Tools.prototype.inspected = function () {
  return this.looked;
};

function tilesOf(building) {
  var iter = building.occupiedTiles(),
    out = [];

  while (!iter.done) out.push(TileIterator.next(iter));

  return out;
}

// an order sent: done(result) and anything looked at let go
function send(self, command, done) {
  self.inspect(null);
  self.world.host.command(command, done);
}

/** Clears the building on tile away (view/orders clearOf). */
Tools.prototype.demolish = function (tile) {
  var self = this,
    b = this.world.core.buildingService.get(tile),
    order = Orders.clearOf(this.world.core, this.world.play, tile);

  if (order.error !== ErrorCode.NONE) {
    say(this, tile, Orders.errorText[order.error] || "can't clear", b);
    return order.error;
  }
  send(this, order.command, function (result) {
    if (result && result.cost > 0)
      say(self, tile, "-$" + money(result.cost), b);
  });

  return ErrorCode.NONE;
};

// an order on the building on tile: command made of whose it is, or the
// error. keep: it stays looked at, as it is now (2D serviceman reinspect)
function act(self, tile, make, keep) {
  var t = Orders.target(self.world.core, self.world.play, tile);

  if (t.error !== ErrorCode.NONE) {
    say(self, tile, Orders.errorText[t.error]);
    return t.error;
  }
  var command = make(t);

  //being demolished: the bulldozers' alone (core/blast)
  if (command === null) {
    say(self, tile, Orders.errorText[ErrorCode.BEING_CLEARED]);
    return ErrorCode.BEING_CLEARED;
  }
  if (!keep) self.inspect(null);
  self.world.host.command(command, function (result) {
    var error = Orders.errorOf(result);

    if (error !== ErrorCode.NONE)
      say(self, tile, Orders.errorText[error] || "can't do that");
    else if (keep) keep(result, t.building);
  });

  return ErrorCode.NONE;
}

// the building looked at shown again as it is now: without the reach it
// no longer has (on fire), its buttons made again
function reinspect(self) {
  var b = self.looked;

  if (b === null) return;
  self.inspect(null);
  self.inspect(b, true);
}

/** Blows up the building on tile (the "explode" command). */
Tools.prototype.explode = function (tile) {
  return act(this, tile, function (t) {
    if (t.building.demolishing) return null;

    return { type: "explode", city: t.owner, tile: t.building.tile };
  });
};

/** Sets the building on tile on fire; it stays looked at (2D fireUp). */
Tools.prototype.fireUp = function (tile) {
  var self = this;

  return act(
    this,
    tile,
    function (t) {
      return { type: "fire", city: t.owner, tile: tile };
    },
    function () {
      reinspect(self);
    },
  );
};

/**
 * A storey more on the block on tile: what it cost floats up over it, and
 * it stays looked at (2D buildman upgrade).
 */
Tools.prototype.upgrade = function (tile) {
  var self = this,
    b = this.world.core.buildingService.get(tile),
    owner = b !== null ? this.world.play.ownerOf(b) : null;

  if (owner === null) {
    say(this, tile, Orders.errorText[ErrorCode.CANT_UPGRADE]);
    return ErrorCode.CANT_UPGRADE;
  }
  this.world.host.command(
    { type: "upgrade", city: owner, tile: tile },
    function (result) {
      var error = Orders.errorOf(result);

      if (error !== ErrorCode.NONE)
        say(self, tile, Orders.errorText[error] || "can't upgrade");
      else {
        if (result && result.cost > 0)
          say(self, tile, "-$" + money(result.cost), b);
        reinspect(self);
      }
    },
  );

  return ErrorCode.NONE;
};

/**
 * Code up in the place of the building on tile, turned to fit
 * (core/replacement turnFor), a variant of it (looks: the view's own).
 */
Tools.prototype.replace = function (tile, code) {
  var core = this.world.core,
    t = Orders.target(core, this.world.play, tile);

  if (t.error !== ErrorCode.NONE) return t.error;

  var rotation = Replacement.turnFor(core, code, t.building);

  if (rotation < 0) {
    say(this, tile, Orders.errorText[ErrorCode.WRONG_FOOTPRINT]);
    return ErrorCode.WRONG_FOOTPRINT;
  }
  send(this, {
    type: "replace",
    city: t.owner,
    tile: t.building.tile,
    code: variantOf(parseInt(code, 10)),
    rotation: rotation,
  });

  return ErrorCode.NONE;
};

/**
 * Puts the player to placing code: a selection in the middle of the screen
 * to drag about and pull by its handles, green where it would go up and
 * red where not, until they confirm (it stays, for the next) or leave.
 *
 * @param [options] {{material, way}} a road's (buildman build)
 */
Tools.prototype.build = function (code, options) {
  if (this.active !== null) this.active.leave();
  busy(this);

  var self = this,
    w = this.world,
    core = w.core,
    play = w.play,
    view = w.view,
    gameScreen = w.ui.gameScreen(),
    worldScreen = gameScreen.worldScreen(),
    data = BuildingData[code],
    // what a tower of this kind would water (0: not one)
    waterRadius = play.reachOf(code),
    isRoad = data.classCode === BuildingClassCode.road,
    material = (options && options.material) || this.lastRoad.material,
    way = !isRoad ? "two" : (options && options.way) || this.lastRoad.way,
    rotation = 0,
    turn = 0,
    start = -1,
    tokens = [],
    // Done just sent an order: update() once
    ordered = false,
    // and since then the selection is out of sight, until update() again
    out = false,
    // a type's variant by the selection's slot, kept while it is dragged
    variants = Object.create(null),
    sel = new Selection({
      stepX: data.sizeX,
      stepY: data.sizeY,
      turns: isRoad,
      corners: !isRoad,
    }),
    // the floor it is on: the ground, or a tunnel's (view/level)
    level = new Level(core.terrain, function () {
      return cutOf(w);
    }),
    // its handles as they lie (view/handles)
    handles = [],
    controls;

  // where each footprint starts, on that floor
  function anchorsOf() {
    return level.cells(sel.anchors());
  }

  function oneWay() {
    return isRoad && way !== "two";
  }

  function slot(tile) {
    return (
      Math.round((Terrain.extractX(tile) - sel.ox) / sel.stepX) +
      "," +
      Math.round((Terrain.extractY(tile) - sel.oy) / sel.stepY)
    );
  }

  function variantAt(tile) {
    var s = slot(tile);

    if (variants[s] === undefined) variants[s] = variantOf(code);

    return variants[s];
  }

  function looks(anchors) {
    if (!isRoad) return anchors.map(() => null);

    var ways = oneWay()
      ? Orders.flowOf(
          anchors,
          start,
          turn,
          way,
          function (t) {
            var b = core.buildingService.get(t);

            return b !== null && b.data.classCode === BuildingClassCode.road
              ? b
              : null;
          },
          beside,
        )
      : null;

    return anchors.map(function (t) {
      var look = { material: material };

      if (ways !== null && ways[t] !== undefined) look.way = ways[t];

      return look;
    });
  }

  function beside(tile, side) {
    return core.terrain.beside(tile, side);
  }

  function quote(anchors) {
    return play.quoteBuild(
      code,
      anchors,
      rotation,
      isRoad ? looks(anchors) : undefined,
    );
  }

  // what is drawn over the world beside the marks, gone: the ghosts, the
  // price tags, the buildings faded, the game's border as it would be
  function clear() {
    tag(self, []);
    fade(self, null);
    if (view.ghost) view.ghost("placing", null);
    self.planned = null;
    if (play.placing) play.placing(null);
  }

  function update() {
    var anchors = anchorsOf();

    // just ordered: the selection out of sight until it is touched again -
    // quoted over what it has just put there it stood red, "too steep",
    // as if the order had failed
    out = ordered;
    if (ordered) {
      ordered = false;
      tokens.forEach(function (t) {
        view.unhighlight(t);
      });
      tokens = [];
      clear();
      self.quotes = [];
      worldScreen.showHint("Ordered! Tap the ground for the next, or leave.");
      return;
    }

    if (oneWay() && anchors.length === 1) start = anchors[0];

    var quotes = quote(anchors),
      ok = [],
      blocked = [],
      good = Object.create(null),
      sx = Rotation.sizeX(data, rotation),
      sy = Rotation.sizeY(data, rotation);

    quotes.forEach(function (q) {
      if (q.error !== ErrorCode.NONE) return;
      for (var y = 0; y < sy; y++)
        for (var x = 0; x < sx; x++)
          good[Terrain.tileOf(Terrain.off(q.tile, x, y))] = true;
    });
    sel.tiles().forEach(function (t) {
      (good[Terrain.tileOf(t)] === true ? ok : blocked).push(level.cell(t));
    });
    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
    // green under what would go up, red under what would not: a line
    // round every tile and a tint (2D buildman updateHilite)
    if (ok.length > 0)
      tokens.push(
        view.highlight(ok, {
          fill: Orders.HILITE.fill,
          border: Orders.HILITE.border,
          width: WIDTH,
        }),
      );
    if (blocked.length > 0)
      tokens.push(
        view.highlight(blocked, {
          fill: Orders.HILITE.blockedFill,
          border: Orders.HILITE.blockedBorder,
          width: WIDTH,
        }),
      );
    // so that a tower in front of the selection does not hide it
    fade(self, level.cells(sel.tiles()));

    // what is being placed as it would stand, see-through: fainter where
    // it could not go up (2D buildman previewBuildings, previewRoads)
    var ghosts = [],
      can = Object.create(null);

    quotes.forEach(function (q) {
      can[q.tile] = q.error === ErrorCode.NONE;
    });
    self.planned = null;
    if (isRoad && !Orders.founding(play)) {
      // a road's run where it will lie: each new tile's planned surface -
      // level across a slope, a ramp up one - its pieces joined to each
      // other and the roads there
      var surfaces = planned(anchors, quotes),
        ways = oneWay() ? looks(anchors) : null,
        laid = anchors.filter(function (t, i) {
          return surfaces[i] !== undefined;
        });

      self.planned = { tiles: laid, surfaces: surfaces.filter(Boolean) };
      anchors.forEach(function (t, i) {
        if (can[t] === undefined || !core.terrain.hasCell(t)) return;

        var surface = surfaces[i],
          any;

        // one that cannot go down is shown on its own, as it would be laid
        if (surface === undefined) {
          any = RoadPlan.surfaces(core.terrain, t);
          surface = any.length > 0 ? any[0] : Surface.ground(core.terrain, t);
        }
        ghosts.push({
          tile: t,
          opacity: can[t] ? PREVIEW : PREVIEW_BLOCKED,
          road: {
            surface: surface,
            material: material,
            way: ways !== null && ways[i].way !== undefined ? ways[i].way : -1,
            joins: surfaces[i] !== undefined,
          },
        });
      });
    } else if (!isRoad)
      anchors.forEach(function (t) {
        if (!core.terrain.hasCell(t)) return;
        ghosts.push({
          tile: t,
          code: variantAt(t),
          rotation: rotation,
          opacity: can[t] ? PREVIEW : PREVIEW_BLOCKED,
        });
      });
    if (view.ghost) view.ghost("placing", ghosts);

    // on the plane of the tile each is beside: a road's as it will lie, on
    // its concrete
    handles = handlesOf(sel, function (t) {
      var i = self.planned === null ? -1 : self.planned.tiles.indexOf(t);

      return i !== -1
        ? self.planned.surfaces[i]
        : cornersOf(core.terrain, level.cell(t), false, [0, 0, 0, 0]);
    });
    if (handles.length > 0) {
      var marks = handleMarks(handles);

      tokens.push(
        view.highlight(marks.tiles, Object.assign(marks.style, HANDLE)),
      );
    }
    // what these towers would water, outlined as a tower's reach is
    if (waterRadius > 0)
      tokens.push(
        view.highlight(
          anchors.reduce(function (all, t) {
            return all.concat(play.watered(code, t));
          }, []),
          REACH,
        ),
      );
    if (play.placing)
      play.placing({ code: code, anchors: anchors, sizeX: sx, sizeY: sy });

    var cost = 0;

    // a price tag over every footprint that costs anything, as a submit
    // would charge it - grey where it cannot go up (2D updatePriceTags)
    tag(
      self,
      quotes
        .filter(function (q) {
          return q.cost > 0;
        })
        .map(function (q) {
          return {
            tile: q.tile,
            sizeX: sx,
            sizeY: sy,
            text: "-$" + money(q.cost),
            grey: q.error !== ErrorCode.NONE,
          };
        }),
    );
    quotes.forEach(function (q) {
      if (q.error === ErrorCode.NONE) cost += q.cost || 0;
    });
    worldScreen.showHint(
      Orders.founding(play)
        ? "What goes up first founds the city - drag it where it should be!"
        : ok.length === 0
          ? "Nothing of it can go up here - drag it elsewhere!"
          : // a one-way road: the way it goes (2D buildman showHint)
            !oneWay()
            ? "Drag to place, pull the arrows to resize! $" + money(cost)
            : (way === "one"
                ? "One way, as dragged - tap the road again to flip it! $"
                : "One way, flipped - tap the road again for both ways! $") +
              money(cost),
    );
    self.quotes = quotes;
  }

  function found(anchors) {
    var quotes = quote(anchors),
      tile = null;

    for (var i = 0; i < quotes.length; i++)
      if (quotes[i].error === ErrorCode.NONE) {
        tile = quotes[i].tile;
        break;
      }
    if (tile === null) {
      say(
        self,
        anchors[0],
        Orders.errorText[quotes.length ? quotes[0].error : -1] || "can't build",
      );
      return;
    }
    gameScreen.showPrompt(
      "Give city a name!",
      function (name) {
        Orders.found(w.host, tile, name, function (city) {
          if (city) submit(anchors);
        });
        leave();
      },
      "Peepsville",
      function () {
        if (gameScreen.hidePrompt) gameScreen.hidePrompt();
      },
    );
  }

  // a run of road laid as it best goes together and with the roads there
  // (roadplan.js): each tile's surface - those turned down for want of
  // money too, as they would be laid with it
  function planned(anchors, quotes) {
    var surfaces = RoadPlan.plan(
      core.terrain,
      function (t) {
        return RoadPlan.surfaceAt(core, t);
      },
      (quotes || quote(anchors))
        .filter(function (q) {
          return (
            q.error === ErrorCode.NONE || q.error === ErrorCode.NOT_ENOUGH_RES
          );
        })
        .map(function (q) {
          return q.tile;
        }),
      anchors,
    );

    return anchors.map(function (t) {
      return surfaces[t];
    });
  }

  function submit(anchors) {
    Orders.build(
      core,
      w.host,
      play,
      code,
      anchors,
      rotation,
      anchors.map(variantAt),
      looks(anchors),
      isRoad ? planned(anchors) : undefined,
      function (tile, text) {
        say(self, tile, text);
      },
    );
  }

  function leave() {
    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
    clear();
    self.active = null;
    gameScreen.showWorld();
    worldScreen.hideHint();
  }

  function roadTools() {
    controls.tools(
      Orders.ROAD_TOOLS.map(function (tool) {
        var on = tool.material === material;

        return {
          icon: on ? tool[way] : tool.off,
          on: on,
          action: function () {
            if (tool.material === material) way = Orders.NEXT_WAY[way];
            else {
              material = tool.material;
              way = "two";
            }
            self.lastRoad = { material: material, way: way };
            roadTools();
            update();
          },
        };
      }),
    );
  }

  controls = gameScreen.showActionControls();
  if (isRoad && controls.tools) roadTools();
  controls.canRotate(!isRoad && data.canRotate !== false);
  if (controls.canShuffle) controls.canShuffle(false);
  controls.onRotate = function () {
    rotation = Rotation.next(rotation);
    sel.rotate();
    update();
  };
  controls.onSubmit = function () {
    var anchors = anchorsOf();

    if (Orders.founding(play)) {
      found(anchors);
      return;
    }
    // whether any of it can go up: then it is ordered (update)
    ordered = (self.quotes || []).some(function (q) {
      return q.error === ErrorCode.NONE;
    });
    submit(anchors);
    // a variant that went up is gone from its slot: the next is another
    anchors.forEach(function (t) {
      if (core.world.buildings.get(t)) delete variants[slot(t)];
    });
    update();
  };
  controls.onDiscard = leave;

  this.active = Object.assign(
    handling(
      sel,
      update,
      function () {
        return out;
      },
      level,
      function (sx, sy) {
        return touched(view, handles, sx, sy);
      },
      core.terrain,
    ),
    {
      code: code,
      selection: sel,
      update: update,
      handles: function () {
        return handles;
      },
      leave: leave,
    },
  );

  // the selection in the middle of the screen
  sel.placeAt(middle(w, level), true);
  update();
};

// the tile in the middle of the screen (or under the camera's point), and
// level at what is there
function middle(w, level) {
  var view = w.view,
    r = view.ray(view.width / 2, view.height / 2, RAY),
    tile = castRay(r, w.core.terrain, HIT, cutOf(w)),
    c = view.getCamera({});

  var tap = level.tap(tile, HIT);

  if (tap !== null) {
    level.h = tap.h;
    level.into = tap.into;
  }

  return tap !== null
    ? tap.tile
    : Terrain.convertToIndex(Math.floor(c.x), Math.floor(c.y));
}

// a tool's pointer over a selection: a tap off it moves it there - on the
// floor tapped - a drag on it moves it, on a handle pulls it, both over the
// floor it is on; update() on every change
// hidden(): whether the selection is out of sight (the build tool's after
// Done) - then a tap anywhere puts it there, and no drag is its own (the
// camera's: an unseen handle is not pulled)
// level: the floor (view/level), for a pointer castRay left in RAY and HIT
// handleAt(sx, sy): the handle there as it is drawn (view/handles touched);
// without it a handle is its tile. ground: the core's, for a handle's drag
export function handling(sel, update, hidden, level, handleAt, ground) {
  var drag = null,
    plane = new Plane();

  // the tile under the pointer at the selection's level, or at height h:
  // what it lies over or in, rock too
  function at(cell, h) {
    if (level && level.h !== null) return level.through(RAY, HIT, h);

    return cell === -1 ? -1 : Terrain.tileOf(cell);
  }

  function has(tile) {
    return sel.contains(Terrain.extractX(tile), Terrain.extractY(tile));
  }

  // where a handle dragged over the ground is: the tile under the pointer -
  // but over a wall not before it is off the handle, which lies on the plane
  // of the tile it is beside, over that ground
  function over(cell) {
    var tile = cell === -1 ? -1 : Terrain.tileOf(cell),
      x = HIT[0],
      y = HIT[1];

    if (tile !== -1 && plane.reaches(ground, tile)) {
      if (HIT[3] !== WALL) return tile;
      // the wall under the edge it is dragged over, found as the tile on top
      tile = -1;
    }

    var on = plane.through(RAY, HIT, plane.h);

    if (tile === -1 || drag === null || on === drag.on) return on;
    HIT[0] = x;
    HIT[1] = y;

    return tile;
  }

  // handle h (view/handles) taken hold of; from where the pointer is, not
  // the handle's tile: it may lie over other ground
  function pulled(h, cell) {
    var free = !level || level.h === null,
      from;

    drag = null;
    if (free) plane.sit(ground, h.by);
    from = free ? over(cell) : at(cell);
    if (from === -1) from = h.tile;
    var x = HIT[0],
      y = HIT[1];

    var d = sel.grab(Terrain.extractX(from), Terrain.extractY(from), h);

    d.over = free;
    d.on = free ? plane.through(RAY, HIT, plane.h) : -1;
    d.fx = x;
    d.fy = y;

    return d;
  }

  return {
    click: function (cell) {
      var tap = level
        ? level.tap(cell, HIT)
        : cell === -1
          ? null
          : { tile: cell, h: null, cell: cell };

      if (tap === null) return;

      var out = hidden && hidden();

      if (
        !out &&
        has(tap.tile) &&
        (!level || level.cell(tap.tile) === tap.cell)
      )
        return;
      if (level) {
        level.h = tap.h;
        level.into = tap.into;
      }
      if (sel.placeAt(tap.tile, !!level) || out) update();
    },
    dragStart: function (cell, sx, sy) {
      if (hidden && hidden()) return false;

      if (handleAt) {
        var on = handleAt(sx, sy),
          seen = at(cell);

        if (on !== null && (on.off === 0 || seen === -1 || !has(seen))) {
          drag = pulled(on.at, cell);

          return true;
        }
      }

      // what is touched: a block's face, over the floor its handles lie on
      var tap = level && level.h !== null ? level.tap(cell, HIT) : null,
        x = HIT[0],
        y = HIT[1],
        h = HIT[5],
        tile = at(cell),
        handle = (!handleAt && tile !== -1 && sel.handles[tile]) || null;

      if (handle === null && tap !== null && has(tap.tile)) {
        tile = tap.tile;
        HIT[0] = x;
        HIT[1] = y;
      } else {
        h = undefined;
        if (tile === -1 || (handle === null && !has(tile))) return false;
      }
      drag = sel.grab(Terrain.extractX(tile), Terrain.extractY(tile), handle);
      drag.fx = HIT[0];
      drag.fy = HIT[1];
      // dragged over at the height it was taken by
      drag.h = h;

      return true;
    },
    drag: function (cell) {
      var tile = drag === null ? -1 : drag.over ? over(cell) : at(cell, drag.h);

      if (tile === -1) return;
      if (drag.mode === RESIZE && drag.handle === null) {
        drag.handle = sel.choose(
          drag.options,
          HIT[0] - drag.fx,
          HIT[1] - drag.fy,
        );
        if (drag.handle === null) return;
      }
      if (sel.dragTo(drag, Terrain.extractX(tile), Terrain.extractY(tile)))
        update();
    },
    dragEnd: function () {
      drag = null;
    },
  };
}

// the corners' heights over and under the picked ground's
var HIGHER = "#ffd75e",
  LOWER = "#7fd4ff";

// the rings round picked ground, nearest first: no tint, a dashed line a
// pixel wide round each tile, fading outwards; the picked tiles a solid
// white line 2 wide; all on the sea's bed, where it is shaped (2D:
// city-sim terrainman hiliteData)
var RINGS = [0.45, 0.25, 0.1].map(function (alpha) {
    return {
      fill: "none",
      border: "rgba(255,255,255," + alpha + ")",
      width: 1,
      dash: [4, 4],
      underwater: true,
    };
  }),
  PICKED = {
    fill: "none",
    border: "rgba(255,255,255,1)",
    width: WIDTH,
    underwater: true,
  },
  // ground that would come along: as it would lie
  MOVED = {
    fill: "rgba(255,215,94,0.3)",
    border: "rgba(255,215,94,0.9)",
    width: 1,
    underwater: true,
  },
  WALLED = {
    fill: "rgba(255,215,94,0.14)",
    border: "rgba(255,215,94,0.9)",
    width: 1,
  },
  // picked, but over a wall from the rest (view/plane): nothing is done there
  ROCK = {
    fill: Orders.HILITE.blockedFill,
    border: Orders.HILITE.blockedBorder,
    width: WIDTH,
  },
  // how far from a corner's dot or the ball it is still taken hold of, px, and that as a share
  // of the way to the cell's middle, for a small cell; and the least for the
  // ball, whatever it is over
  GRIP = 26,
  GRIP_SHARE = 0.6,
  BALL_LEAST = 12,
  // the ball's height over the picked ground, steps: clear of the handles
  // behind it from the opening tilt
  BALL_OVER = 8,
  // the least the finger goes for a step, px: from above a step has no
  // height on the screen
  LEAST_PULL = 10;

/**
 * Puts the player to shaping the ground (view/shaping): tiles picked in the
 * middle of the screen - or under the building looked at. The pointer takes
 * them over the ground; the ball over them pulls them up or down, all at
 * once, and one tile alone has a dot on each corner, pulled by itself.
 * Those gone into a cliff (view/plane) are red, and left out.
 * What was pulled is shown as it would be and quoted all the while, done
 * with the tick, dropped with the cross - which leaves when there is
 * nothing to drop. The ground is drawn again from the Feed.
 *
 * @param [mode] {string} "shape" or "clear"
 */
Tools.prototype.shape = function (mode) {
  if (this.active !== null) this.active.leave();

  var self = this,
    w = this.world,
    core = w.core,
    view = w.view,
    focused = this.looked,
    gameScreen = w.ui.gameScreen(),
    worldScreen = gameScreen.worldScreen(),
    sel = new Selection(),
    plane = new Plane(),
    tokens = [],
    pending = mode || this.lastShape,
    // what was pulled and is not done yet (Shaping.pull)
    pulled = [],
    // the picked tiles on the plane, and those not; all as they are shown,
    // {tile, top}, and the handles (view/handles)
    on = [],
    off = [],
    lies = [],
    handles = [],
    // the selection's drag going on (Selection#grab), or null
    drag = null,
    // the pull going on: {corner (-1: all), y, step, by}, or null
    hold = null,
    // a command is out, not answered yet: nothing is pulled meanwhile
    sent = false,
    controls,
    active;

  busy(this);

  // other tiles are picked: what was pulled of the last is let go
  function picked() {
    pulled = [];
    update();
  }

  // the picked tile's corners, if it is one alone
  function points() {
    if (pending === "clear" || sel.tiles().length !== 1 || on.length !== 1)
      return [];

    return active.ground.tileCorners(on[0], [0, 0, 0, 0]).map(function (h, k) {
      return {
        x: Terrain.extractX(on[0]) + (k & 1),
        y: Terrain.extractY(on[0]) + (k >> 1),
        h: h,
      };
    });
  }

  // the ball the height of all of it is pulled by, over the middle of its
  // box; or null
  function ball() {
    if (pending === "clear" || on.length === 0) return null;

    var b = sel.bounds();

    return {
      x: (b.x0 + b.x1 + 1) / 2,
      y: (b.y0 + b.y1 + 1) / 2,
      h: BALL_OVER + top(),
    };
  }

  // how high the picked ground goes
  function top() {
    return on.reduce(function (h, tile) {
      return Math.max(h, highest(active.ground, tile));
    }, -Infinity);
  }

  function screen(x, y, h) {
    return Array.from(view.toScreen(x, y, h, SCREEN));
  }

  // what is pulled at screen point sx, sy: all of it by the ball (-1), a
  // corner by its dot, or null
  function gripAt(sx, sy) {
    var all = ball(),
      best = null,
      near = GRIP;

    if (all === null) return null;

    // the middle of the ground, left to move it by
    var at = points(),
      m = screen(
        all.x,
        all.y,
        at.length > 0
          ? (at[0].h + at[1].h + at[2].h + at[3].h) / 4
          : all.h - BALL_OVER,
      );

    function look(p, corner, least) {
      var s = screen(p.x, p.y, p.h),
        d = Math.hypot(s[0] - sx, s[1] - sy),
        room = Math.hypot(s[0] - m[0], s[1] - m[1]) * GRIP_SHARE;

      if (d < near && d < Math.max(least, room)) {
        near = d;
        best = corner;
      }
    }

    look(all, -1, BALL_LEAST);
    // (on the ball as it is drawn: the ball's)
    if (best === -1 && near < BALL_LEAST) return best;
    at.forEach(function (p, k) {
      look(p, k, 0);
    });
    // nearer a handle's middle than the dot: the handle's
    if (
      best !== null &&
      handles.some(function (h) {
        var s = screen(
          Terrain.extractX(h.tile) + 0.5,
          Terrain.extractY(h.tile) + 0.5,
          (h.top[0] + h.top[1] + h.top[2] + h.top[3]) / 4,
        );

        return Math.hypot(s[0] - sx, s[1] - sy) < near;
      })
    )
      return null;

    return best;
  }

  // how far up the screen a step is at the picked ground, px
  function stepPx() {
    var b = ball(),
      h = b.h - BALL_OVER;

    return Math.max(
      LEAST_PULL,
      screen(b.x, b.y, h)[1] - screen(b.x, b.y, h + 1)[1],
    );
  }

  function pull(corner, by) {
    if (by === 0 || sent) return;
    pulled = Shaping.pull(pulled, corner, by);
    update();
  }

  function mark(tiles, style) {
    if (tiles.length > 0)
      tokens.push(
        view.highlight(tiles, Object.assign({ ground: active.ground }, style)),
      );
  }

  function unmark() {
    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
  }

  function update() {
    // what is worked on, by the ground as it is; and how it all lies, as it
    // would be
    on = plane.split(core.terrain, sel.tiles()).on;

    var founded = w.play.mine() !== null,
      q =
        !founded ||
        on.length === 0 ||
        (pending !== "clear" && pulled.length === 0)
          ? null
          : Shaping.quote(w.play, pending, on, pulled, self.smooth),
      plan = Shaping.planned(core.terrain, on, pulled, self.smooth, q),
      // what is in the way: the ground is torn there
      held = (q && q.held) || new Set(),
      ring = Shaping.rings(sel.tiles()),
      byRing = [[], [], []],
      marks,
      tops,
      grounded;

    active.ground = plan.ground;
    plane.sit(plan.ground, plane.seat);
    off = sel.tiles().filter(function (tile) {
      return on.indexOf(tile) === -1;
    });
    tops = plane.lying(plan.ground, on, off);
    lies = sel.tiles().map(function (tile) {
      return {
        tile: tile,
        top: tops.get(tile) || cornersOf(plan.ground, tile, true, [0, 0, 0, 0]),
      };
    });
    handles = handlesOf(sel, function (tile) {
      return lies.find(function (l) {
        return l.tile === tile;
      }).top;
    });
    grounded = plane.round(plan.ground, on, Object.keys(ring).map(Number));

    unmark();
    // (without smoothing nothing round is touched, nor marked)
    if (self.smooth || pending === "clear")
      grounded.forEach(function (t) {
        byRing[ring[t] - 1].push(t);
      });
    byRing.forEach(function (list, i) {
      mark(list, RINGS[i]);
    });
    mark(plan.tiles, MOVED);
    // from the ground there was to the one there will be: round all that goes
    // alone, or where it is torn off what is in the way
    var walls = Shaping.sides(
      core.terrain,
      plan.ground,
      plan.tiles,
      self.smooth ? held : null,
    );

    if (walls.length > 0) mark(on, Object.assign({ sides: walls }, WALLED));
    mark(on, PICKED);
    mark(
      off,
      Object.assign(
        {
          tops: off.map(function (tile) {
            return tops.get(tile);
          }),
        },
        ROCK,
      ),
    );

    measure(
      self,
      self.numbers
        ? Shaping.heights(
            plan.ground,
            on,
            Object.fromEntries(
              Array.from(grounded, function (t) {
                return [t, ring[t]];
              }),
            ),
          )
        : [],
      plan.ground,
    );

    marks = handleMarks(handles);
    mark(marks.tiles, Object.assign(marks.style, HANDLE));
    if (ball() !== null)
      mark(on, Object.assign({ dots: points(), ball: ball() }, HANDLE));
    // so that a tower in front of the picked ground does not hide it
    fade(self, sel.tiles());
    self.quote = null;
    if (!founded) {
      worldScreen.showHint("Found a city first!");
      controls.canSubmit(false);
      return;
    }
    if (q === null) {
      tag(self, []);
      worldScreen.showHint(
        on.length === 0
          ? "There is rock here - drag it back out"
          : points().length > 0
            ? "Drag the ball up or down, or a corner by its dot"
            : "Drag the ball up or down",
      );
      controls.canSubmit(false);
      return;
    }

    var price = "$" + money(q.cost || 0),
      reason = Shaping.errorText[q.error] || "can't do that",
      question = Shaping.question(pending);

    mark(q.blocked || Shaping.torn(plan.tiles, on, held), ROCK);

    // over the picked ground's box: what it comes to (grey when it cannot
    // be paid), or why not (2D terrainman updateQuote)
    var where = Shaping.areaOf(sel.bounds()),
      priced =
        q.error === ErrorCode.NONE || q.error === ErrorCode.NOT_ENOUGH_RES;

    tag(self, [
      {
        tile: where.tile,
        sizeX: where.sizeX,
        sizeY: where.sizeY,
        text: priced ? "-$" + money(q.cost || 0) : reason,
        grey: q.error !== ErrorCode.NONE,
        // clear of the ball
        h: top() + (ball() === null ? 0 : BALL_OVER + 1),
      },
    ]);
    worldScreen.showHint(
      q.error === ErrorCode.NONE
        ? question + " for " + price + "?"
        : q.error === ErrorCode.NOT_ENOUGH_RES
          ? "You cannot afford " + price + " for this!"
          : "You cannot " + question.toLowerCase() + " - " + reason + "!",
    );
    self.quote = q;
    controls.canSubmit(q.error === ErrorCode.NONE && !sent);
  }

  // the toggles between the cross and the tick: clearing instead of shaping,
  // and whether the ground round comes along (which ends the clearing)
  function showTools() {
    function set(mode, smooth) {
      pending = self.lastShape = mode;
      self.smooth = smooth;
      if (pending === "clear") pulled = [];
      showTools();
      update();
    }

    if (controls.tools)
      controls.tools([
        {
          icon: "clear",
          on: pending === "clear",
          action: function () {
            set(pending === "clear" ? "shape" : "clear", self.smooth);
          },
        },
        {
          icon: "slope",
          on: self.smooth,
          action: function () {
            set("shape", !self.smooth);
          },
        },
      ]);
  }

  function leave() {
    unmark();
    tag(self, []);
    measure(self, []);
    fade(self, null);
    self.active = null;
    gameScreen.showWorld();
    worldScreen.hideHint();
  }

  controls = gameScreen.showActionControls();
  controls.canRotate(false);
  if (controls.canShuffle) controls.canShuffle(false);
  // done, what is picked stays picked, to be pulled on
  controls.onSubmit = function () {
    var owner = w.play.mine(),
      place = Shaping.areaOf(sel.bounds()).tile,
      moves = pulled;

    if (
      owner === null ||
      sent ||
      on.length === 0 ||
      (pending !== "clear" && moves.length === 0)
    )
      return;
    sent = true;
    controls.canSubmit(false);
    w.host.command(
      Shaping.command(owner, pending, on, moves, self.smooth),
      function (result) {
        var failed = result && result.error ? result.error : ErrorCode.NONE;

        sent = false;

        if (failed !== ErrorCode.NONE)
          say(
            self,
            result.tile === undefined ? place : result.tile,
            Shaping.errorText[failed] || "can't do that",
          );
        else {
          if (result && result.cost > 0)
            say(self, place, "-$" + money(result.cost));
          if (pulled === moves) pulled = [];
        }
        if (self.active === active) update();
      },
    );
  };
  controls.onDiscard = function () {
    if (pulled.length > 0) picked();
    else leave();
  };

  // the ground's top alone: a floor under it, seen through a mouth, is not
  // the tool's
  function surface(cell) {
    return cell === -1 || Terrain.isUnder(cell) ? -1 : cell;
  }

  this.active = active = {
    shaping: true,
    selection: sel,
    plane: plane,
    leave: leave,
    update: update,
    requote: function () {
      if (pulled.length === 0 || hold !== null || sent || self.quote === null)
        return;

      var q = Shaping.quote(w.play, pending, on, pulled, self.smooth);

      if (q.error !== self.quote.error || q.cost !== self.quote.cost) update();
    },
    // as it is shown: what a tap lands on (tileAt)
    ground: core.terrain,
    // (what was pulled, what is in the rock, where the ball and the handles
    // are, and to pull without a pointer: for tests)
    pulled: function () {
      return pulled;
    },
    off: function () {
      return off;
    },
    ball: ball,
    handles: function () {
      return handles;
    },
    pull: pull,
    // a tap off all of it takes it there, onto the plane tapped
    click: function (cell, sx, sy) {
      var tapped;

      cell = surface(cell);
      if (
        cell === -1 ||
        on.indexOf(cell) !== -1 ||
        gripAt(sx, sy) !== null ||
        touched(view, lies, sx, sy) !== null ||
        // on a handle, not on the ground it lies over
        ((tapped = touched(view, handles, sx, sy)) !== null &&
          tapped.at.tile !== cell)
      )
        return;
      plane.sit(core.terrain, cell);
      sel.placeAt(cell, true);
      picked();
    },
    dragStart: function (cell, sx, sy) {
      var corner = gripAt(sx, sy);

      hold = drag = null;
      if (corner !== null) {
        hold = { corner: corner, y: sy, step: stepPx(), by: 0 };

        return true;
      }

      var body = touched(view, lies, sx, sy),
        handle = touched(view, handles, sx, sy);

      if (body !== null && (handle === null || body.off < handle.off))
        handle = null;
      else if (handle === null) return false;

      // from where the pointer is on the plane
      var from = plane.at(core.terrain, surface(cell), RAY, HIT, false);

      if (from === -1) from = (handle || body).at.tile;
      drag = sel.grab(
        Terrain.extractX(from),
        Terrain.extractY(from),
        handle === null ? null : handle.at,
      );
      drag.fx = HIT[0];
      drag.fy = HIT[1];

      return true;
    },
    drag: function (cell, sx, sy) {
      if (hold !== null) {
        var by = Math.round((hold.y - sy) / hold.step) || 0;

        pull(hold.corner, by - hold.by);
        hold.by = by;

        return false;
      }
      if (drag === null) return;

      var tile = plane.at(
        core.terrain,
        surface(cell),
        RAY,
        HIT,
        drag.mode !== RESIZE,
      );

      if (tile === -1) return;
      if (drag.mode === RESIZE && drag.handle === null) {
        drag.handle = sel.choose(
          drag.options,
          HIT[0] - drag.fx,
          HIT[1] - drag.fy,
        );
        if (drag.handle === null) return;
      }
      if (sel.dragTo(drag, Terrain.extractX(tile), Terrain.extractY(tile)))
        picked();
    },
    dragEnd: function () {
      hold = drag = null;
    },
  };
  showTools();
  if (focused !== null && !Terrain.isUnder(focused.tile))
    sel.selectTiles(tilesOf(focused));
  else sel.placeAt(middle(w, new Level(core.terrain, () => cutOf(w))), true);
  plane.sit(core.terrain, sel.tiles()[0]);
  update();
};

/** The ground's heights in numbers while it is shaped, or not. */
Tools.prototype.setNumbers = function (on) {
  if (this.numbers === on) return;
  this.numbers = on;
  if (this.active !== null && this.active.shaping) this.active.update();
};

/** Whatever tool is going on, left. */
Tools.prototype.leave = function () {
  if (this.active !== null) this.active.leave();
};
