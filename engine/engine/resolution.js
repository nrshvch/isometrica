// How big the frame is drawn zoomed out (engine flag octaveFrames): a
// policy the game hands the engine as Config.resolution, the mechanism -
// the frame, the targets, the resample onto the device - the Viewport's
// (skill rendering in isometrica, camera.md, Zoomed out).
import namespace from "namespace";

var Engine = namespace("Isometrica.Engine");

//the most a side of the targets is made (WebGL2 guarantees less, but every
//GPU in the field takes 8192)
var MAX_ROOM = 8192;

/**
 * A policy: drawn at the pictures' own texel density - a texel a frame
 * pixel (u 1) - down to minZoom, the frame bigger than the screen and
 * squashed onto it; under minZoom, or where the targets can't take it, a
 * power of two u of texels a frame pixel. minZoom 1: never bigger than the
 * screen.
 *
 * room(n, ratio): a side of the targets for n device pixels at ratio of
 * them a page pixel, made once on a resize. unit(e, device, w, h): the
 * frame's u at e device pixels a texel, the targets w by h.
 *
 * @param {number} minZoom
 * @return {{minZoom: number, room: function, unit: function}}
 */
function texelDensity(minZoom) {
  return {
    minZoom: minZoom,
    room: function (n, ratio) {
      return Math.max(n, Math.min(MAX_ROOM, Math.ceil(n / (minZoom * ratio)) + 2));
    },
    unit: function (e, device, w, h) {
      var u = 1;

      while (u < 64 && (Math.ceil(device[0] / (e * u)) > w || Math.ceil(device[1] / (e * u)) > h))
        u *= 2;

      return u;
    },
  };
}

var Resolution = {
  texelDensity: texelDensity,
  //the engine's own, with no Config.resolution: never more than the screen
  screen: texelDensity(1),
  MAX_ROOM: MAX_ROOM,
};

Engine.Resolution = Resolution;

export default Resolution;
