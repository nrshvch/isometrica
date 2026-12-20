/**
 * Picks tiles without taking the map away from the player - any shape of them,
 * made of whole footprints of what is being placed (single tiles for roads and
 * for shaping the ground).
 *
 * The selection starts out on the tile in the middle of the screen, and stays
 * put while the map is panned - a drag anywhere else still pans it, and a tap
 * on a building still shows what it is doing, so the spot can be looked for
 * with the selection already up. On a phone there is no cursor to follow and
 * no telling a pan from a pick until the finger moves, so the selection is
 * never drawn out by dragging:
 *
 *  - dragging the selection moves it, held by the tile it was grabbed at, so
 *    it follows the finger rather than jumping under it
 *  - tapping bare ground puts it there instead, back down to one footprint
 *  - the tiles around it are handles, each with an arrow pointing the way it
 *    resizes. One off the end of a row or a column pulls that row or column
 *    alone, out or in - and pulled in past its other end, on out that way, no
 *    lifting the finger to turn round. So the selection takes any shape, as
 *    long as it stays in one piece: pulled in, a row or a column stops at the
 *    footprint that would cut the rest off
 *  - laying roads, a row or column pulled off to the side as well as along -
 *    out, in, or in past its far end - runs to where the finger is along it,
 *    turns the corner there and heads for the finger
 *  - where more than one row or column ends at the same tile - inside a U, in
 *    the crook of an L - the handle there is a square, and pulls whichever of
 *    them the finger goes along
 *  - while it is a whole rectangle, there is a handle off each of its corners
 *    as well, a square too, that pulls both of the sides meeting there the
 *    same way. Any other shape has no corners to pull, and nor do roads -
 *    they are laid a line at a time
 *  - dragged - moved or pulled by a handle - up to the edge of the screen,
 *    the map moves along under it that way, for as long as the finger stays
 *    there, so it can go on past what was in sight (see edgePan)
 *
 * It turns round along with the buildings on it - see AreaSelector#rotate.
 */
import RenderLayer from "./renderlayer";
import Config from "./config";
import WorldCamera from "./components/camerascript";
import Events from "events";
import Core from "../core/main";
import * as glMatrix from "gl-matrix";
import ServiceMan from "./serviceman";
import Selection, { MOVE } from "../view/selection";

var Terrain = Core.Terrain;

/**
 * The ground tile at a point on screen (client/terrain tileAt), and whether a
 * building being placed was hit there - picking hands back anything it can
 * hit, the see-through preview of what is about to be built included.
 */
function pick(me, screenX, screenY) {
  var gos = me._cam.pickGameObject(screenX, screenY),
    r = { tile: me._terrain.tileAt(me._cam, screenX, screenY), preview: false },
    sprite;

  for (var i = 0; i < gos.length; i++) {
    //text - a city's name, a "no water" over a house - has no sprite to
    //read a layer off
    sprite = gos[i].spriteRenderer;

    if (sprite !== undefined && sprite.layer === RenderLayer.previewLayer)
      r.preview = true;
  }

  //the drawn tile only says roughly where - the one under the finger is the
  //one the selection is drawn on there
  if (r.tile !== -1) r.tile = outlineAt(me, r.tile, screenX, screenY);

  return r;
}

//how many tiles out from the drawn one under the finger the outlined one may
//be - the sea bottom can lie that deep under the surface
var OUTLINE_REACH = 16;

var cornerBuffer = new Float32Array(3);

//the grid points round the tile drawn under the finger, as outlineAt
//projects them: where each is on the screen and how near, both at the
//height of the ground and flat at the water's surface - and the pick it was
//last projected for. Kept from one pick to the next, nothing allocated for
//any of them
var SIDE = 2 * OUTLINE_REACH + 2,
  projectedX = new Float64Array(SIDE * SIDE * 2),
  projectedY = new Float64Array(SIDE * SIDE * 2),
  projectedZ = new Float64Array(SIDE * SIDE * 2),
  projectedFor = new Int32Array(SIDE * SIDE * 2),
  picked = 0;

/**
 * The tile whose outline is under screenX, screenY - found near tile, the
 * ground tile drawn there. The selection is drawn the way the tiles' outlines
 * are (see TileHiliteScript): on the ground, and under water on the bottom
 * when it is shaping the ground - so it is told apart from the water drawn
 * over it by where the ground lies, not by the water's surface, which the
 * finger would otherwise be on a good way off from the outlines the deeper
 * the bottom is. Where outlines are drawn over one another, on a hillside, it
 * is the one in front.
 */
function outlineAt(me, tile, screenX, screenY) {
  var terrain = me.root.core.world.terrain,
    m = me._cam.gameObject.camera.getWorldToScreen(),
    ts = Config.tileSize,
    zStep = Config.tileZStep,
    x0 = Terrain.extractX(tile),
    y0 = Terrain.extractY(tile),
    best = tile,
    bestDepth = Infinity,
    flat,
    a,
    b,
    c,
    d,
    x,
    y,
    depth;

  //this pick's grid points, each projected once (projected)
  picked++;

  //where grid point gx, gy is in projected - on the screen at the height of
  //the ground there, or flat at the water's surface - projected the first
  //time it is asked for
  function corner(gx, gy, flat) {
    var i =
      ((gx - x0 + OUTLINE_REACH) * SIDE + (gy - y0 + OUTLINE_REACH)) * 2 +
      (flat ? 1 : 0);

    if (projectedFor[i] !== picked) {
      cornerBuffer[0] = (gx - 0.5) * ts;
      cornerBuffer[1] = flat ? 0 : terrain.getGridPointHeight(gx, gy) * zStep;
      cornerBuffer[2] = (gy - 0.5) * ts;
      glMatrix.vec3.transformMat4(cornerBuffer, cornerBuffer, m);
      projectedX[i] = cornerBuffer[0];
      projectedY[i] = cornerBuffer[1];
      projectedZ[i] = cornerBuffer[2];
      projectedFor[i] = picked;
    }

    return i;
  }

  for (x = x0 - OUTLINE_REACH; x <= x0 + OUTLINE_REACH; x++) {
    for (y = y0 - OUTLINE_REACH; y <= y0 + OUTLINE_REACH; y++) {
      //water is outlined flat at its surface, unless it is the bottom
      //that is being picked
      flat =
        !me._underwater &&
        terrain.getTerrainType(x, y) === Core.TerrainType.water;

      a = corner(x, y, flat);
      b = corner(x, y + 1, flat);
      c = corner(x + 1, y + 1, flat);
      d = corner(x + 1, y, flat);

      if (!inside(a, b, c, d, screenX, screenY)) continue;

      depth = projectedZ[a] + projectedZ[b] + projectedZ[c] + projectedZ[d];

      if (depth < bestDepth) {
        bestDepth = depth;
        best = Terrain.convertToIndex(x, y);
      }
    }
  }

  return best;
}

/**
 * Whether x, y is inside the outline of grid points a, b, c, d on screen
 * (projected), by how many of its edges a line from it crosses.
 */
function inside(a, b, c, d, x, y) {
  return (
    ((crosses(a, d, x, y) !== crosses(b, a, x, y)) !== crosses(c, b, x, y)) !==
    crosses(d, c, x, y)
  );
}

//whether a line from x, y going right crosses the edge from grid point i
//to grid point j
function crosses(i, j, x, y) {
  var ax = projectedX[i],
    ay = projectedY[i],
    bx = projectedX[j],
    by = projectedY[j];

  return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax;
}

/**
 * The tile in the middle of the screen, which is where the camera looks at
 * the ground - worked out from where the camera is when nothing is drawn
 * there to pick.
 */
function centerTile(me) {
  var cam = me._cam,
    viewport = cam.gameObject.camera.viewport,
    tile =
      viewport === null
        ? -1
        : pick(me, viewport.width / 2, viewport.height / 2).tile,
    pos;

  if (tile !== -1) return tile;

  pos = cam.gameObject.transform.getPosition();

  return Terrain.convertToIndex(
    Math.round(pos[0] / Config.tileSize),
    Math.round(pos[2] / Config.tileSize),
  );
}

/**
 * Whether tile x, y is in the selection (view/selection).
 */
function contains(me, x, y) {
  return me._model.contains(x, y);
}

/**
 * A handle is its arrow or square alone - the tile it is on is outlined, if at
 * all, by whoever uses the selector.
 */
function drawHandles(me) {
  var hiliteMan = me.root.hiliteMan,
    handles = me.handles(),
    data = [],
    only,
    arrow,
    i;

  for (i = 0; i < handles.length; i++) {
    //one that pulls one way only is an arrow that way, and one that
    //pulls both ways - a corner, or a tile more than one row or column
    //ends at - is a square
    only = handles[i].options.length === 1 ? handles[i].options[0] : null;
    arrow = only !== null && (only.dx === 0 || only.dy === 0);

    data.push({
      x: Terrain.extractX(handles[i].tile),
      y: Terrain.extractY(handles[i].tile),
      underwater: me._underwater,
      arrow: arrow ? [only.dx, only.dy] : null,
      square: !arrow,
    });
  }

  hiliteMan.disable(me._handleTokens);
  me._handleTokens = hiliteMan.hilite(data);
}

/**
 * Makes cells, laid from tile ox, oy on, the selection (view/selection),
 * and tells whoever is listening if that is anything new.
 */
function select(changed, me) {
  if (!changed) return;

  drawHandles(me);
  Events.fire(me, events.change);
}

function onDragStart(sender, e, me) {
  //from the edge of the screen it turns the world instead (client/
  //cameracontrol)
  var control = me.root.cameraControl;

  if (control && control.atEdge(e.gameViewportX)) return;

  var hit = pick(me, e.gameViewportX, e.gameViewportY),
    x,
    y,
    handle;

  if (hit.tile === -1 && !hit.preview) return;

  x = Terrain.extractX(hit.tile);
  y = Terrain.extractY(hit.tile);
  handle = hit.tile === -1 ? null : me._model.handles[hit.tile] || null;

  //what is drawn on top is what gets dragged: the building being placed
  //stands over the handles behind it, and grabbing it by the roof is
  //grabbing it all the same
  if (hit.preview) handle = null;
  else if (handle === null && !contains(me, x, y)) return;

  //no tile under the roof that was grabbed - it is held by where the
  //selection is instead, and moves once the finger is over the ground
  if (hit.tile === -1) {
    x = me._model.ox;
    y = me._model.oy;
  }

  me._drag = me._model.grab(x, y, handle);
  me._drag.screenX = e.gameViewportX;
  me._drag.screenY = e.gameViewportY;
  //where the finger is now, and the frame the map is next moved along
  //at while that is near the edge of the screen (edgePan)
  me._drag.at = [e.gameViewportX, e.gameViewportY];
  me._drag.frame = 0;
  me._drag.time = null;

  //the map stays where it is while the selection is being moved about on it
  me._camLocked = me._cam.lock();
  me._cam.lock(true);
}

function onDrag(sender, param, me) {
  var drag = me._drag;

  if (drag === null) return;

  drag.at = [param.e.gameViewportX, param.e.gameViewportY];
  dragTo(me, drag.at[0], drag.at[1]);
  edgePan(me);
}

//how near the edge of the screen the finger has to be for the map to move
//along under what it drags, page pixels; how fast it moves with the finger
//right at the edge, page pixels a second - slower the further in it is
var EDGE_PAN = 48,
  EDGE_PAN_SPEED = 720;

//how far in from the edge of the screen the tile under the finger is picked
//at the furthest out, viewport pixels - half a tile across
var PICK_IN = 32;

/**
 * How fast the map is to move along under the finger at x, y, viewport pixels
 * a second either way - towards the middle of the screen, from whichever edge
 * it is near, so that what is past that edge comes into sight - or null when
 * it is nowhere near any.
 */
function edgeSpeed(me, x, y) {
  var viewport = me._cam.gameObject.camera.viewport;

  if (viewport === null) return null;

  var zoom = me._cam.zoom(),
    vx = edgeWay(x * zoom, viewport.width * zoom),
    vy = edgeWay(y * zoom, viewport.height * zoom);

  if (vx === 0 && vy === 0) return null;

  return [(vx * EDGE_PAN_SPEED) / zoom, (vy * EDGE_PAN_SPEED) / zoom];
}

/**
 * Which way and how much of the way to full speed the map moves for the
 * finger at at, page pixels, on a screen size of them across: away from the
 * edge it is near, the more the nearer.
 */
function edgeWay(at, size) {
  if (at < EDGE_PAN) return Math.min(1, (EDGE_PAN - at) / EDGE_PAN);

  if (at > size - EDGE_PAN)
    return -Math.min(1, (at - size + EDGE_PAN) / EDGE_PAN);

  return 0;
}

/**
 * With the finger dragging the selection near the edge of the screen, moves
 * the map along under it a frame at a time, and the selection with it -
 * moved or pulled to wherever the finger is over by then - until the finger
 * goes back in from the edge or lets go. Not a map the selection was given
 * held still (WorldCamera#lock).
 */
function edgePan(me) {
  var drag = me._drag;

  if (drag.frame !== 0 || me._camLocked) return;

  if (edgeSpeed(me, drag.at[0], drag.at[1]) === null) {
    drag.time = null;
    return;
  }

  drag.frame = requestAnimationFrame(function step(now) {
    var cam = me._cam,
      speed = edgeSpeed(me, drag.at[0], drag.at[1]),
      //a frame missed - the tab away - is not made up for all at once
      dt =
        drag.time === null ? 1 / 60 : Math.min(0.1, (now - drag.time) / 1000);

    drag.frame = 0;

    //let go meanwhile, or back in from the edge
    if (me._drag !== drag || speed === null) {
      drag.time = null;
      return;
    }

    drag.time = now;

    cam.lock(false);
    cam.pan(speed[0] * dt, speed[1] * dt);
    cam.lock(true);

    dragTo(me, drag.at[0], drag.at[1]);
    drag.frame = requestAnimationFrame(step);
  });
}

/**
 * The selection moved, or pulled by the handle held, to the finger at
 * screenX, screenY.
 */
function dragTo(me, screenX, screenY) {
  var drag = me._drag,
    viewport = me._cam.gameObject.camera.viewport,
    tile =
      viewport === null
        ? -1
        : //a tile no more than half on the screen is not there to
          //pick (WorldCamera#pickGameObject) - right at its edge, the
          //one a little way in is taken
          pick(
            me,
            Math.max(PICK_IN, Math.min(viewport.width - PICK_IN, screenX)),
            Math.max(PICK_IN, Math.min(viewport.height - PICK_IN, screenY)),
          ).tile;

  //off the edge of the drawn map - it stays where it last was
  if (tile === -1) return;

  if (drag.mode !== MOVE && drag.handle === null) {
    drag.handle = choose(
      me,
      drag.options,
      screenX - drag.screenX,
      screenY - drag.screenY,
    );

    if (drag.handle === null) return;
  }

  select(
    me._model.dragTo(drag, Terrain.extractX(tile), Terrain.extractY(tile)),
    me,
  );
}

/**
 * Which of options a handle pulls (view/selection choose), from how far the
 * finger has gone on screen, turned into steps along the tiles' x and y the
 * way the camera sees the ground.
 */
function choose(me, options, screenX, screenY) {
  var m = me._cam.gameObject.camera.getWorldToScreen(),
    det = m[0] * m[9] - m[8] * m[1];

  return me._model.choose(
    options,
    (screenX * m[9] - m[8] * screenY) / det / Config.tileSize,
    (m[0] * screenY - screenX * m[1]) / det / Config.tileSize,
  );
}

function onDragEnd(sender, e, me) {
  if (me._drag === null) return;

  cancelAnimationFrame(me._drag.frame);
  me._drag = null;
  me._cam.lock(me._camLocked);
}

/**
 * A single footprint about tile - in the middle of it, as near as whole tiles
 * allow.
 */
function placeAt(me, tile, force) {
  select(me._model.placeAt(tile, force), me);
}

/**
 * Whether what was tapped at x, y - over tile - is a road: its sprite, or the
 * ground it lies on.
 */
function roadAt(root, x, y, tile) {
  var building = root.buildman.pickBuilding(x, y);

  if (building === null) building = root.core.buildings.get(tile);

  return (
    building !== null &&
    building !== undefined &&
    building.data.classCode === Core.BuildingClassCode.road
  );
}

/**
 * A tap on anything with something to show for it - a house, a tower - shows
 * it, the same as it does outside of any action, and one on a city's name
 * shows its city hall. One on the selection, or on what is being placed on
 * it, does nothing. A tap anywhere else on the ground puts the selection
 * there, back down to one footprint - and, laying roads, so does one on a
 * road, which is ground to lay one on rather than one to look at.
 */
function onClick(sender, e, me) {
  var x = e.gameViewportX,
    y = e.gameViewportY,
    root = me.root,
    hit;

  //the name is what was tapped, not the ground behind it
  if (root.cityman.pickCity(x, y) !== null) {
    root.serviceman.inspect(x, y);
    return;
  }

  hit = pick(me, x, y);

  //shaping the ground, a building tapped is the ground it stands on
  if (me._pickBuildings && !hit.preview) {
    var building = root.buildman.pickBuilding(x, y);

    if (building === null && hit.tile !== -1)
      building = root.core.buildings.get(hit.tile);
    if (building !== null && building !== undefined) {
      me.selectTiles(ServiceMan.footprint(building));
      return;
    }
  }

  if (hit.preview || hit.tile === -1) return;

  //what was being looked at put away, as a tap on bare ground puts it
  if (me._roadsAsGround && roadAt(root, x, y, hit.tile)) {
    root.serviceman.hideCoverage();
    root.serviceman.hideInfo();
  } else if (root.serviceman.inspect(x, y)) return;

  if (!contains(me, Terrain.extractX(hit.tile), Terrain.extractY(hit.tile)))
    placeAt(me, hit.tile);
}

//data is [host, event, subscription] - Events.off needs all three, a bare
//subscription is not enough to find what it was subscribed to
function onDispose(sender, args, data) {
  Events.off(data[0], data[1], data[2]);
}

var events = {
  change: 0,
  dispose: 1,
};

/**
 * @param root {Vkaria}
 * @param [options] {Object}
 *        stepX, stepY - the footprint the selection is kept a multiple of,
 *                       1 by 1 when left out
 *        underwater   - the handles lie on the ground under water rather
 *                       than on its surface
 *        turns        - a row or column pulled off to the side as well as
 *                       along turns the corner towards the finger - for
 *                       laying roads
 *        corners      - false to leave out the handles off a rectangle's
 *                       corners
 *        resizable    - false for a selection of one footprint only: no
 *                       handles, it can only be dragged about or tapped
 *                       somewhere else
 *        buildings    - a building tapped selects the tiles it stands on,
 *                       rather than showing what it is doing - for shaping
 *                       the ground, where it is the ground that is wanted
 *        roads        - a road tapped is ground: the selection put there,
 *                       rather than what the road is shown - for laying
 *                       roads, over the ones there or along them
 * @constructor
 */
function AreaSelector(root, options) {
  options = options || {};

  this.root = root;
  this._terrain = root.terrain;
  //where it is and its shape, the same for every view (view/selection)
  this._model = new Selection(options);
  this._underwater = options.underwater === true;
  this._pickBuildings = options.buildings === true;
  this._roadsAsGround = options.roads === true;
  this._handleTokens = [];
  this._drag = null;
  this._camLocked = false;

  var cam = (this._cam = root.camera.cameraScript);

  var dss = Events.on(
    cam,
    WorldCamera.events.inputDragStart,
    onDragStart,
    this,
  );
  var ds = Events.on(cam, WorldCamera.events.inputDrag, onDrag, this);
  var des = Events.on(cam, WorldCamera.events.inputDragEnd, onDragEnd, this);
  var cs = Events.on(cam, WorldCamera.events.inputClick, onClick, this);

  Events.once(this, events.dispose, onDispose, [
    cam,
    WorldCamera.events.inputDragStart,
    dss,
  ]);
  Events.once(this, events.dispose, onDispose, [
    cam,
    WorldCamera.events.inputDrag,
    ds,
  ]);
  Events.once(this, events.dispose, onDispose, [
    cam,
    WorldCamera.events.inputDragEnd,
    des,
  ]);
  Events.once(this, events.dispose, onDispose, [
    cam,
    WorldCamera.events.inputClick,
    cs,
  ]);

  //nobody is listening yet, but the handles are drawn all the same
  placeAt(this, centerTile(this), true);
}
AreaSelector.events = events;

/**
 * Makes these tiles the selection - in one piece, as a building's footprint
 * is - for a selection of single tiles.
 *
 * @param tiles {number[]}
 */
AreaSelector.prototype.selectTiles = function (tiles) {
  select(this._model.selectTiles(tiles), this);
};

/**
 * Turns the whole selection round the way a building is turned - flipped over
 * so that x is y and y is x, each footprint along with it: so many buildings
 * across by so many deep become as many across as there were deep, and a 3 by
 * 4 selection comes out 4 by 3. It turns about its middle, as near as whole
 * tiles allow, and turned back it is right where it was.
 */
AreaSelector.prototype.rotate = function () {
  //told even when it comes out the same - what is placed on it is turned
  select(this._model.rotate(), this);
};

/**
 * Draws the handles again and tells whoever is listening that the selection
 * changed, for when it is the ground under it that moved.
 */
AreaSelector.prototype.refresh = function () {
  var m = this._model;

  select(m.select(m.ox, m.oy, m.cells, true), this);
};

/**
 * Where each footprint of the selection starts - its least x and y - in the
 * order a build of it goes through them.
 *
 * @returns {number[]}
 */
AreaSelector.prototype.anchors = function () {
  return this._model.anchors();
};

/**
 * Every tile of the selection.
 *
 * @returns {number[]}
 */
AreaSelector.prototype.tiles = function () {
  return this._model.tiles();
};

/**
 * The least and greatest x and y of the selection's tiles.
 *
 * @returns {{x0: number, y0: number, x1: number, y1: number}}
 */
AreaSelector.prototype.bounds = function () {
  return this._model.bounds();
};

/**
 * Every handle, the tile it is on, and every footprint it pulls at and which
 * way - more than one where rows or columns end at the same tile.
 *
 * @returns {{tile: number, options: {i: number, j: number, dx: number, dy: number}[]}[]}
 */
AreaSelector.prototype.handles = function () {
  return this._model.handleList();
};

AreaSelector.prototype.dispose = function () {
  //let go of the map if it goes while something is being dragged
  onDragEnd(this._cam, null, this);

  this.root.hiliteMan.disable(this._handleTokens);
  this._handleTokens = [];

  Events.fire(this, events.dispose);
};

export default AreaSelector;
