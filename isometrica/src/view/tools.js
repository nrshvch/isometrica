/**
 * The player's tools on any view, through the contract alone: placing what
 * the catalogue puts up and laying roads (a selection of footprints,
 * view/selection, dragged and pulled by its handles; green and red under
 * it; quoted and sent as view/orders), founding the city with the first,
 * looking at a building and what its buttons do (demolish, blow up, fire,
 * upgrade, replace), shaping the ground (view/shaping). The view's tools (go3d step 06). They talk to the game's screens through the ui it was handed, as
 * the 2D buildman did (worldScreen, showActionControls, showPrompt).
 * See isometrica/docs/view.md (Tools) and the buildings skill.
 */
import Core from "../core/main";
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import CityBuildings from "../core/city/citybuildings";
import ErrorCode from "../core/errorcode";
import Replacement from "../core/replacement";
import Rotation from "../core/rotation";
import Selection, { RESIZE } from "./selection";
import { castRay } from "./pick";
import * as Orders from "./orders";
import * as Shaping from "./shaping";
import * as RoadPlan from "./roadplan";

var Terrain = Core.Terrain,
  TileIterator = Core.TileIterator;

var RAY = new Float64Array(6),
  HIT = new Float64Array(4),
  // a mark's border, tiles wide; how much of a mark shows through what
  // stands over it (a building, a tree, a hill)
  LINE = 0.06,
  THROUGH = 0.45,
  // a handle: its tile faintly, its arrow or square white (markers)
  HANDLE = {
    fill: "rgba(255,255,255,0.14)",
    border: "rgba(255,255,255,0.55)",
    marker: "rgb(255,255,255)",
    width: LINE / 2,
    through: THROUGH,
  },
  // a road's planned surface while dragged, by what it is laid in, and
  // the concrete under it where it stands over the ground
  PLANNED = {
    gravel: "rgba(176,160,132,0.85)",
    cobbles: "rgba(140,138,134,0.85)",
    asphalt: "rgba(74,76,84,0.85)",
  },
  CONCRETE = "rgba(186,184,176,0.9)",
  LOOKED_AT = { border: "rgba(255,230,120,1)", outline: true },
  // words' colours: income (2D buildman showIncome's), a refusal
  INCOME = "rgb(96,224,96)",
  ERROR = "rgb(255,170,150)";

/**
 * @param world {{core, host, view, ui, play}} the world (core/logic), where
 *   it runs (view/host), its view (view/contract), the game's screens'
 *   ui (gameScreen()) and the game's part (play: placing, inspecting)
 */
export default function Tools(world) {
  this.world = world;
  // the tool going on (placing), or null: looking at buildings
  this.active = null;
  this.lastRoad = { material: "gravel", way: "two" };
  // what the ground was last shaped with (shape)
  this.lastShape = "clear";
  // what was said over the world last (floated by the view), for tests
  this.words = [];
  // the words over the tool's selection now (note), a road's run as it
  // would be laid ({tiles, surfaces}), for tests
  this.noted = null;
  this.planned = null;
  this.looked = null;
  this.lookedToken = 0;
}

// the tile under screen point sx, sy and where on it (HIT x, y), or -1
function tileAt(self, sx, sy) {
  var w = self.world;

  return castRay(w.view.ray(sx, sy, RAY), w.core.terrain, HIT);
}

/**
 * A selection's handles as a highlight: each on its tile, an arrow the way
 * it pulls or, pulling more than one way (a corner, a tile more than one
 * row ends at), a square - as 2D's client/areaselector drew them.
 */
export function handleMarks(sel) {
  var list = sel.handleList();

  return {
    tiles: list.map(function (h) {
      return h.tile;
    }),
    markers: list.map(function (h) {
      var only = h.options.length === 1 ? h.options[0] : null;

      return only !== null && (only.dx === 0 || only.dy === 0)
        ? [only.dx, only.dy]
        : 0;
    }),
  };
}

function handleStyle(markers) {
  return Object.assign({ markers: markers }, HANDLE);
}

// words over tile, floated by a view that can (View3D say), kept for tests
function say(self, tile, text) {
  var view = self.world.view;

  self.words.push({ tile: tile, text: text });
  if (self.words.length > 16) self.words.shift();
  if (view.say && tile >= 0)
    view.say(
      Terrain.extractX(tile) + 0.5,
      Terrain.extractY(tile) + 0.5,
      text,
      /^\+\$/.test(text) ? INCOME : /^-\$/.test(text) ? null : ERROR,
    );
}

// words that stay over tile while a tool is up (its cost, why not), by a
// view that can (View3D label); text null: gone. Kept for tests (noted)
function note(self, tile, text) {
  var view = self.world.view;

  self.noted = text === null || text === "" ? null : { tile: tile, text: text };
  if (view.label)
    view.label(
      "tool",
      Terrain.extractX(Math.max(0, tile)) + 0.5,
      Terrain.extractY(Math.max(0, tile)) + 0.5,
      self.noted === null ? null : text,
      true,
    );
}

/** Income floated over tile (the game's: a city's takings). */
Tools.prototype.income = function (tile, amount) {
  say(this, tile, "+$" + Math.round(amount).toLocaleString("en-US"));
};

/** A tap: the tool's, or a building looked at (or let go). */
Tools.prototype.click = function (sx, sy) {
  var tile = tileAt(this, sx, sy);

  if (this.active !== null) {
    this.active.click(tile);
    return;
  }
  this.inspect(tile < 0 ? null : this.world.core.buildingService.get(tile));
};

Tools.prototype.dragStart = function (sx, sy) {
  return this.active !== null && this.active.dragStart(tileAt(this, sx, sy));
};

Tools.prototype.drag = function (sx, sy) {
  if (this.active !== null) this.active.drag(tileAt(this, sx, sy));
};

Tools.prototype.dragEnd = function () {
  if (this.active !== null) this.active.dragEnd();
};

/** The building looked at (null: none), outlined, its buttons up. */
Tools.prototype.inspect = function (building) {
  var w = this.world,
    keep =
      building && building.data.classCode !== BuildingClassCode.road
        ? building
        : null;

  if (this.lookedToken) w.view.unhighlight(this.lookedToken);
  this.lookedToken = 0;
  this.looked = keep;
  if (keep !== null)
    this.lookedToken = w.view.highlight(tilesOf(keep), LOOKED_AT);
  if (w.play && w.play.inspecting) w.play.inspecting(keep);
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
    order = Orders.clearOf(this.world.core, tile);

  if (order.error !== ErrorCode.NONE) {
    say(this, tile, Orders.errorText[order.error] || "can't clear");
    return order.error;
  }
  send(this, order.command, function (result) {
    if (result && result.cost > 0) say(self, tile, "-$" + result.cost);
  });

  return ErrorCode.NONE;
};

// an order on the building on tile: command made of its city, or the error
function act(self, tile, make) {
  var t = Orders.target(self.world.core, tile);

  if (t.error !== ErrorCode.NONE) {
    say(self, tile, Orders.errorText[t.error]);
    return t.error;
  }
  var command = make(t);

  //being demolished: the bulldozers' alone (core/city explode)
  if (command === null) {
    say(self, tile, Orders.errorText[ErrorCode.BEING_CLEARED]);
    return ErrorCode.BEING_CLEARED;
  }
  send(self, command, function (result) {
    var error = Orders.errorOf(result);

    if (error !== ErrorCode.NONE)
      say(self, tile, Orders.errorText[error] || "can't do that");
  });

  return ErrorCode.NONE;
}

/** Blows up the building on tile (the "explode" command). */
Tools.prototype.explode = function (tile) {
  return act(this, tile, function (t) {
    if (t.building.demolishing) return null;

    return { type: "explode", city: t.city.id(), tile: t.building.tile };
  });
};

/** Sets the building on tile on fire. */
Tools.prototype.fireUp = function (tile) {
  return act(this, tile, function (t) {
    return { type: "fire", city: t.city.id(), tile: tile };
  });
};

/** A storey more on the block on tile. */
Tools.prototype.upgrade = function (tile) {
  var b = this.world.core.buildingService.get(tile),
    city = b !== null ? b.getCity() : null;

  if (!city) return ErrorCode.CANT_UPGRADE;
  send(this, { type: "upgrade", city: city.id(), tile: tile });

  return ErrorCode.NONE;
};

/**
 * Code up in the place of the building on tile, turned to fit
 * (core/replacement turnFor), a variant of it (looks: the view's own).
 */
Tools.prototype.replace = function (tile, code) {
  var core = this.world.core,
    t = Orders.target(core, tile);

  if (t.error !== ErrorCode.NONE) return t.error;

  var rotation = Replacement.turnFor(core, code, t.building);

  if (rotation < 0) {
    say(this, tile, Orders.errorText[ErrorCode.WRONG_FOOTPRINT]);
    return ErrorCode.WRONG_FOOTPRINT;
  }
  send(this, {
    type: "replace",
    city: t.city.id(),
    tile: t.building.tile,
    code: CityBuildings.variantOf(parseInt(code, 10)),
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
  this.inspect(null);

  var self = this,
    w = this.world,
    core = w.core,
    view = w.view,
    gameScreen = w.ui.gameScreen(),
    worldScreen = gameScreen.worldScreen(),
    data = BuildingData[code],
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
    controls;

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

    if (variants[s] === undefined) variants[s] = CityBuildings.variantOf(code);

    return variants[s];
  }

  function looks(anchors) {
    if (!isRoad) return anchors.map(() => null);

    var ways = oneWay()
      ? Orders.flowOf(anchors, start, turn, way, function (t) {
          var b = core.buildingService.get(t);

          return b !== null && b.data.classCode === BuildingClassCode.road
            ? b
            : null;
        })
      : null;

    return anchors.map(function (t) {
      var look = { material: material };

      if (ways !== null && ways[t] !== undefined) look.way = ways[t];

      return look;
    });
  }

  function quote(anchors) {
    return Orders.founding(core)
      ? Orders.quoteOf(core, code, anchors, rotation)
      : Orders.quoteOf(
          core,
          code,
          anchors,
          rotation,
          isRoad ? looks(anchors) : undefined,
        );
  }

  function update() {
    var anchors = sel.anchors();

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
      note(self, -1, null);
      self.planned = null;
      self.quotes = [];
      if (w.play && w.play.placing) w.play.placing(null);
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
        for (var x = 0; x < sx; x++) good[q.tile + x + y * Terrain.dy] = true;
    });
    sel.tiles().forEach(function (t) {
      (good[t] === true ? ok : blocked).push(t);
    });
    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
    if (ok.length > 0)
      tokens.push(
        view.highlight(ok, {
          fill: Orders.HILITE.fill,
          border: Orders.HILITE.border,
          width: LINE,
          through: THROUGH,
        }),
      );
    if (blocked.length > 0)
      tokens.push(
        view.highlight(blocked, {
          fill: Orders.HILITE.blockedFill,
          border: Orders.HILITE.blockedBorder,
          width: LINE,
          through: THROUGH,
        }),
      );

    // a road's run where it will lie: each new tile's planned surface -
    // level across a slope, a ramp up one - on its concrete
    self.planned = null;
    if (isRoad && !Orders.founding(core)) {
      var surfaces = planned(anchors, quotes),
        laid = anchors.filter(function (t, i) {
          return surfaces[i] !== undefined;
        });

      self.planned = { tiles: laid, surfaces: surfaces.filter(Boolean) };
      if (laid.length > 0)
        tokens.push(
          view.highlight(laid, {
            surfaces: self.planned.surfaces,
            fill: PLANNED[material] || PLANNED.asphalt,
            wall: CONCRETE,
            border: Orders.HILITE.border,
            width: LINE,
            through: THROUGH,
          }),
        );
    }

    var handles = handleMarks(sel);

    if (handles.tiles.length > 0)
      tokens.push(view.highlight(handles.tiles, handleStyle(handles.markers)));
    if (w.play && w.play.placing)
      w.play.placing({ code: code, anchors: anchors, sizeX: sx, sizeY: sy });

    var cost = 0,
      refused = "",
      // the anchors the world will not have, in the run's order
      bad = [];

    quotes.forEach(function (q) {
      if (q.error === ErrorCode.NONE) cost += q.cost || 0;
      else {
        bad.push(q.tile);
        if (refused === "")
          refused = Orders.errorText[q.error] || "can't build";
      }
    });
    // what the world would not even quote (the ground, something in the
    // way): its own reason for the first of them (the core's test)
    if (refused === "" && quotes.length < anchors.length) {
      var quoted = Object.create(null);

      quotes.forEach(function (q) {
        quoted[q.tile] = true;
      });
      for (var a = 0; a < anchors.length; a++)
        if (quoted[anchors[a]] !== true) {
          bad.push(anchors[a]);
          if (refused === "")
            refused =
              Orders.errorText[
                core.buildingService.test(code, anchors[a], rotation)
              ] || "can't build";
        }
    }
    // over the selection: what it comes to, and why some of it cannot go -
    // that over the middle one of those that cannot
    note(
      self,
      bad.length > 0 ? bad[bad.length >> 1] : anchors[anchors.length - 1],
      (ok.length > 0 ? "$" + Math.round(cost) : "") +
        (ok.length > 0 && refused ? " · " : "") +
        refused,
    );
    worldScreen.showHint(
      Orders.founding(core)
        ? "What goes up first founds the city - drag it where it should be!"
        : ok.length > 0
          ? "Drag to place, pull the arrows to resize! $" + Math.round(cost)
          : "Nothing of it can go up here - drag it elsewhere!",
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
    note(self, -1, null);
    self.planned = null;
    if (w.play && w.play.placing) w.play.placing(null);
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
    var anchors = sel.anchors();

    if (Orders.founding(core)) {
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
    handling(sel, update, function () {
      return out;
    }),
    {
      code: code,
      selection: sel,
      leave: leave,
    },
  );

  // the selection in the middle of the screen
  sel.placeAt(middle(w), true);
  update();
};

// the tile in the middle of the screen (or under the camera's point)
function middle(w) {
  var view = w.view,
    r = view.ray(view.width / 2, view.height / 2, RAY),
    tile = castRay(r, w.core.terrain, HIT),
    c = view.getCamera({});

  return tile >= 0
    ? tile
    : Terrain.convertToIndex(Math.floor(c.x), Math.floor(c.y));
}

// a tool's pointer over a selection: a tap off it moves it there, a drag
// on it moves it, on a handle pulls it; update() on every change
// hidden(): whether the selection is out of sight (the build tool's after
// Done) - then a tap anywhere puts it there, and no drag is its own (the
// camera's: an unseen handle is not pulled)
export function handling(sel, update, hidden) {
  var drag = null;

  return {
    click: function (tile) {
      if (tile < 0) return;
      if (hidden && hidden()) {
        sel.placeAt(tile);
        update();
      } else if (!sel.contains(Terrain.extractX(tile), Terrain.extractY(tile)))
        if (sel.placeAt(tile)) update();
    },
    dragStart: function (tile) {
      if (tile < 0 || (hidden && hidden())) return false;

      var x = Terrain.extractX(tile),
        y = Terrain.extractY(tile),
        handle = sel.handles[tile] || null;

      if (handle === null && !sel.contains(x, y)) return false;
      drag = sel.grab(x, y, handle);
      drag.fx = HIT[0];
      drag.fy = HIT[1];

      return true;
    },
    drag: function (tile) {
      if (drag === null || tile < 0) return;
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

// the rings round picked ground, nearest first (2D: city-sim terrainman)
var RINGS = [
    { fill: "rgba(0,0,0,0)", border: "rgba(255,255,255,0.45)" },
    { fill: "rgba(0,0,0,0)", border: "rgba(255,255,255,0.25)" },
    { fill: "rgba(0,0,0,0)", border: "rgba(255,255,255,0.1)" },
  ],
  PICKED = {
    fill: "rgba(255,255,255,0.22)",
    border: "rgba(255,255,255,1)",
    width: LINE,
    through: THROUGH,
  };

/**
 * Puts the player to shaping the ground (view/shaping): tiles picked in
 * the middle of the screen - or under the building looked at - dragged and
 * pulled by their handles, ringed round; cleared, raised or lowered as
 * toggled, quoted all the while, done with the tick as often as liked,
 * until they leave. The ground and what stands on it are drawn again from
 * the Feed.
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
    tokens = [],
    pending = mode || this.lastShape,
    controls;

  this.inspect(null);

  function city() {
    return core.cities.getCity(0);
  }

  function mark(tiles, style) {
    if (tiles.length > 0) tokens.push(view.highlight(tiles, style));
  }

  function update() {
    var tiles = sel.tiles(),
      ring = Shaping.rings(tiles),
      byRing = [[], [], []],
      c = city();

    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
    for (var t in ring) byRing[ring[t] - 1].push(+t);
    byRing.forEach(function (list, i) {
      mark(list, RINGS[i]);
    });
    mark(tiles, PICKED);

    var handles = handleMarks(sel);

    mark(handles.tiles, handleStyle(handles.markers));
    if (!c) {
      worldScreen.showHint("Found a city first!");
      controls.canSubmit(false);
      return;
    }

    var q = Shaping.quote(c, pending, tiles),
      price = "$" + Math.round(q.cost || 0),
      reason = Shaping.errorText[q.error] || "can't do that",
      question = Shaping.QUESTIONS[pending];

    if (q.blocked !== undefined)
      mark(q.blocked, {
        fill: Orders.HILITE.blockedFill,
        border: Orders.HILITE.blockedBorder,
        width: LINE,
        through: THROUGH,
      });
    // over the picked ground: what it comes to, or why not
    note(
      self,
      tiles[tiles.length - 1],
      q.error === ErrorCode.NONE || q.error === ErrorCode.NOT_ENOUGH_RES
        ? price
        : reason,
    );
    worldScreen.showHint(
      q.error === ErrorCode.NONE
        ? question + " for " + price + "?"
        : q.error === ErrorCode.NOT_ENOUGH_RES
          ? "You cannot afford " + price + " for this!"
          : "You cannot " + question.toLowerCase() + " - " + reason + "!",
    );
    self.quote = q;
    controls.canSubmit(q.error === ErrorCode.NONE);
  }

  function toggle(m) {
    pending = self.lastShape = m;
    if (controls.tools)
      controls.tools(
        Shaping.TOOLS.map(function (tool) {
          return {
            icon: tool.icon,
            on: tool.mode === m,
            action: function () {
              toggle(tool.mode);
            },
          };
        }),
      );
    update();
  }

  function leave() {
    tokens.forEach(function (t) {
      view.unhighlight(t);
    });
    tokens = [];
    note(self, -1, null);
    self.active = null;
    gameScreen.showWorld();
    worldScreen.hideHint();
  }

  controls = gameScreen.showActionControls();
  controls.canRotate(false);
  if (controls.canShuffle) controls.canShuffle(false);
  // done, what is picked stays picked, quoted afresh: one more step is one
  // more tap away
  controls.onSubmit = function () {
    var c = city(),
      tiles = sel.tiles(),
      area = Shaping.areaOf(sel.bounds());

    if (!c) return;
    w.host.command(Shaping.command(c, pending, tiles), function (result) {
      if (
        result &&
        result.error !== undefined &&
        result.error !== ErrorCode.NONE
      )
        say(
          self,
          result.tile === undefined ? area.tile : result.tile,
          Shaping.errorText[result.error] || "can't do that",
        );
      else if (result && result.cost > 0)
        say(self, area.tile, "-$" + result.cost);
      update();
    });
  };
  controls.onDiscard = leave;

  this.active = Object.assign(handling(sel, update), {
    shaping: true,
    selection: sel,
    leave: leave,
  });
  if (focused !== null) sel.selectTiles(tilesOf(focused));
  else sel.placeAt(middle(w), true);
  toggle(pending);
};

/** Whatever tool is going on, left. */
Tools.prototype.leave = function () {
  if (this.active !== null) this.active.leave();
};
