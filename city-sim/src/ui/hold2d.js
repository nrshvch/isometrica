/**
 * What the screens do with the 2D view that the view contract leaves to
 * each view (isometrica docs/view.md, Deliberately not in the contract):
 * its zoom steps and their label, the view from above, the splash's
 * painting, a building's picture, the camera home. Moved here as it was in
 * Hud, Splash and Preview; loaded with the 2D client, never on ?view=3d.
 * Deleted with the 2D view. See city-sim/.claude/skills/ui/SKILL.md.
 */
import Events from "events";
import WorldView from "isometrica/client/view";
import CameraControl from "isometrica/client/cameracontrol";
import Data from "isometrica/data/buildings";

export var kind = "2d";

/**
 * From above or not, and the zoom: all that the camera moving changes of
 * what the HUD shows.
 */
export function seen(client) {
  var camera = client.camera && client.camera.camera,
    turner = client.cameraControl && client.cameraControl.turner,
    //while the world turns, the zoom it turns at - the camera is zoomed out
    //meanwhile for pictures of it (isometrica client/turner) - as its step,
    //1x the furthest out to 5x the closest in (client/cameracontrol ZOOMS)
    zoom = camera
      ? turner && turner.active
        ? turner.zoom
        : camera.zoom
      : null;

  return {
    top: WorldView.top(),
    zoom: zoom === null ? "" : CameraControl.zoomStep(zoom) + "x",
  };
}

/** A zoom step in (1) or out (-1). */
export function zoomStep(client, dir) {
  if (client.cameraControl) client.cameraControl.zoomStep(dir);
}

/** The view from above, or back. */
export function toggleTop(client) {
  if (client.setTopView) client.setTopView(!WorldView.top());
}

/** The camera gliding back to the player's city. */
export function home(client) {
  if (client.cityman) client.cityman.locate(client.player.city(), true);
}

/**
 * The HUD told what changes it beyond the camera (the session's onCamera):
 * a turn or the view from above (all of it read again), the viewport
 * resized by a zoom (the view alone). Returns what stops it.
 */
export function watch(client, update, moved) {
  var camera = client.camera && client.camera.camera,
    viewport = camera && camera.viewport,
    viewed = Events.on(WorldView, WorldView.events.change, update),
    //and zoomed, which draws the world at another size (engine
    //CameraComponent setZoom)
    resized = viewport
      ? Events.on(viewport, viewport.events.resize, moved)
      : null;

  return function () {
    Events.off(WorldView, WorldView.events.change, viewed);
    if (resized !== null) Events.off(viewport, viewport.events.resize, resized);
  };
}

//how many frames the world must have been drawn, and for how many in a row
//all of it must have been there, before it is taken as drawn - not for
//longer: the cars coming on screen as they drive ask for pictures of their
//own all the while - and how long it is waited for at most, ms
var FRAMES = 3,
  SETTLED = 2,
  MOST_MS = 30000;

/**
 * How far the pictures of what is on screen are along, 0 to 1, from when the
 * world is up - and whether it is drawn as it should be: report(share,
 * drawn) a frame until it is. Returns what stops it.
 */
export function painting(client, report) {
  var time = client.game.time,
    //what was painted before the world went up is not what it waits for
    from = client.sprites.progress().painted,
    frame = time.frame,
    start = performance.now(),
    //the frame all of it was there from
    since = null,
    share = 0,
    raf;

  function look() {
    var p = client.sprites.progress(),
      done = p.painted - from,
      t = performance.now();

    //what is wanted grows as more of the world comes in: the bar never
    //goes back
    if (done + p.waiting > 0)
      share = Math.max(share, done / (done + p.waiting));

    if (time.frame - frame >= FRAMES && p.shown) {
      if (since === null) since = time.frame;
    } else since = null;

    if (
      (since !== null && time.frame - since >= SETTLED) ||
      t - start >= MOST_MS
    ) {
      report(1, true);
      return;
    }

    report(share, false);
    raf = requestAnimationFrame(look);
  }

  raf = requestAnimationFrame(look);

  return function () {
    cancelAnimationFrame(raf);
  };
}

/**
 * The picture of a building as it is painted (the view's thumbnail: client/
 * compoundbuilding preview), or null while nothing can be painted.
 *
 * @returns {Promise<string>|null}
 */
export function thumbnail(client, view, code) {
  var data = Data[code],
    sprites = client && client.sprites;

  if (!data || !data.compound || !sprites || !sprites.generator) return null;

  return view.thumbnail(code);
}
