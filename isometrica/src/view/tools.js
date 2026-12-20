/**
 * The player's tools on any view, through the contract alone: placing what
 * the catalogue puts up and laying roads (a selection of footprints,
 * view/selection, dragged and pulled by its handles; green and red under
 * it; quoted and sent as view/orders), founding the city with the first,
 * looking at a building and what its buttons do (demolish, blow up, fire,
 * upgrade, replace). The 3D view's tools (go3d step 06); the 2D view keeps
 * client/buildman's, which shares view/orders and view/selection with
 * these. They talk to the game's screens through the ui it was handed, as
 * buildman does (worldScreen, showActionControls, showPrompt).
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

var Terrain = Core.Terrain,
  TileIterator = Core.TileIterator;

var RAY = new Float64Array(6),
  HIT = new Float64Array(4),
  HANDLE = { fill: "rgba(255,255,255,0.35)", border: "rgba(255,255,255,0.9)" },
  LOOKED_AT = { border: "rgba(255,230,120,1)", outline: true };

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
  // what was said over the world last (P8 floats it), for tests
  this.words = [];
  this.looked = null;
  this.lookedToken = 0;
}

// the tile under screen point sx, sy and where on it (HIT x, y), or -1
function tileAt(self, sx, sy) {
  var w = self.world;

  return castRay(w.view.ray(sx, sy, RAY), w.core.terrain, HIT);
}

function say(self, tile, text) {
  self.words.push({ tile: tile, text: text });
  if (self.words.length > 16) self.words.shift();
}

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
    // a type's variant by the selection's slot, kept while it is dragged
    variants = Object.create(null),
    sel = new Selection({
      stepX: data.sizeX,
      stepY: data.sizeY,
      turns: isRoad,
      corners: !isRoad,
    }),
    drag = null,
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
        }),
      );
    if (blocked.length > 0)
      tokens.push(
        view.highlight(blocked, {
          fill: Orders.HILITE.blockedFill,
          border: Orders.HILITE.blockedBorder,
        }),
      );

    var handles = sel.handleList().map(function (h) {
      return h.tile;
    });

    if (handles.length > 0) tokens.push(view.highlight(handles, HANDLE));
    if (w.play && w.play.placing)
      w.play.placing({ code: code, anchors: anchors, sizeX: sx, sizeY: sy });

    var cost = 0;

    quotes.forEach(function (q) {
      if (q.error === ErrorCode.NONE) cost += q.cost || 0;
    });
    worldScreen.showHint(
      Orders.founding(core)
        ? "What goes up first founds the city - drag it where it should be!"
        : ok.length > 0
          ? "Drag to place, pull the white tiles to resize! $" +
            Math.round(cost)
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

  function submit(anchors) {
    Orders.build(
      core,
      w.host,
      code,
      anchors,
      rotation,
      anchors.map(variantAt),
      looks(anchors),
      undefined,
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
    if (w.play && w.play.placing) w.play.placing(null);
    if (w.view.setGrid) w.view.setGrid(false);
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
    submit(anchors);
    // a variant that went up is gone from its slot: the next is another
    anchors.forEach(function (t) {
      if (core.world.buildings.get(t)) delete variants[slot(t)];
    });
    update();
  };
  controls.onDiscard = leave;

  this.active = {
    code: code,
    selection: sel,
    leave: leave,
    click: function (tile) {
      if (tile < 0) return;
      if (!sel.contains(Terrain.extractX(tile), Terrain.extractY(tile)))
        if (sel.placeAt(tile)) update();
    },
    dragStart: function (tile) {
      if (tile < 0) return false;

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

  // the grid while placing; the selection in the middle of the screen
  if (view.setGrid) view.setGrid(true);

  var r = view.ray(view.width / 2, view.height / 2, RAY),
    middle = castRay(r, core.terrain, HIT),
    c = view.getCamera({});

  sel.placeAt(
    middle >= 0
      ? middle
      : Terrain.convertToIndex(Math.floor(c.x), Math.floor(c.y)),
    true,
  );
  update();
};

/** Whatever tool is going on, left. */
Tools.prototype.leave = function () {
  if (this.active !== null) this.active.leave();
};
