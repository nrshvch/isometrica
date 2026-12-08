/**
 * The bench's model of isometrica's sprite pages (client/canvascache,
 * cachedsprite drawn; skill engine-perf, measuring.md): what a scene with
 * `pages` (scenes.js) puts on them and when, for glsink to draw from and the
 * bench to count. isometrica's cache can't be imported here (the engine
 * doesn't import isometrica), so a model: a slot a picture (sprite.key),
 * its area as canvascache rounds it - a pixel of gap, shelves 8 high - and
 * no page limit, nothing evicted. A frame paints at most BUDGET pixels at
 * full size (canvascache budget, in pixels not ms); what has no slot yet
 * waits (not drawn), and the frame asks for the next (glsink end) - as
 * does one that painted, so the last frame drawn is one without uploads,
 * hashed as drawing always would (run.mjs differential).
 *
 * Zoomed out with halfSprites (half): a picture is drawn from its half-size
 * variant - its model painted at half scale (scenes.js paint; isometrica's
 * generators in their worker, counted: halfPaints), put on its page within
 * the budget at its own quarter of the pixels, uploaded at a quarter of the
 * bytes - the full one drawn meanwhile if it is on a page, and let go of
 * once the variant is drawn in its place; zoomed in, the full one painted
 * again (counted), the variant drawn stretched until it is.
 *
 * Uploads are real (texSubImage3D, counted by countinggl): a full picture
 * into its place on glsink's atlas, a variant into its picture's half
 * there (painted once) - every copy of a picture alike.
 */
import { paint } from "./scenes.js";

//pixels painted at full size a frame at most
var BUDGET = 131072,
  GAP = 1,
  STEP = 8;

//what use() says to draw
export var NONE = -1,
  FULL = 0,
  HALF = 1;

function slotArea(w, h) {
  return (w + GAP) * Math.ceil((h + GAP) / STEP) * STEP;
}

/**
 * @param gl the sink's context
 * @param pages its TEXTURE_2D_ARRAY of the atlas
 * @param atlas scenes.js atlas() - its pictures get their half's place
 * @param n how many pictures (sprite.key 0..n-1)
 */
export default function Pages(gl, pages, atlas, n) {
  var top = 0,
    x = 0;

  this.gl = gl;
  this.pages = pages;
  this.entries = atlas.entries;
  //each of the atlas' pictures painted at half scale, in a row under them all
  atlas.entries.forEach(function (e) {
    top = Math.max(top, e.v + e.height);
  });
  this.halves = atlas.entries.map(function (e, n) {
    var w = (e.width + 1) >> 1,
      h = (e.height + 1) >> 1,
      rgba = paint(n, e.width, e.height, 0.5, new Uint8Array(w * h * 4)),
      at = { u: x, v: top, width: w, height: h, rgba: rgba };

    x += w + GAP;

    return at;
  });
  this.byPlace = new Map();
  atlas.entries.forEach(function (e, i) {
    this.byPlace.set(e.u + "," + e.v, i);
  }, this);

  //a picture's slots: there (1) or not, the frame each was last drawn, and
  //whether the full one was let go of for its variant
  this.full = new Uint8Array(n);
  this.half = new Uint8Array(n);
  this.fullUsed = new Int32Array(n).fill(-1);
  this.letGone = new Uint8Array(n);
  //this frame: its number, whether variants are drawn, the budget left,
  //whether anything waited for it and whether it painted
  this.frame = 0;
  this.halfMode = false;
  this.left = BUDGET;
  this.behind = false;
  this.painted = false;
  //counts: slots and their area now; since the scene started, bytes
  //uploaded, variants made, full ones let go of and painted again, and
  //pictures painted at half scale for the variants
  this.counts = {
    slots: 0,
    area: 0,
    bytes: 0,
    made: 0,
    letGone: 0,
    repainted: 0,
    halfPaints: 0,
  };
}

var p = Pages.prototype;

p.begin = function (half) {
  this.frame++;
  this.halfMode = half;
  this.left = BUDGET;
  this.behind = false;
  this.painted = false;
};

//the atlas' picture sprite is drawn from (its full place there)
p.pictureOf = function (sprite) {
  if (sprite.picture === undefined)
    sprite.picture = this.byPlace.get(sprite.u + "," + sprite.v);

  return sprite.picture;
};

/**
 * What of sprite to draw this frame: FULL, HALF (its variant, from
 * halfOf), or NONE - painting within the budget what it takes.
 */
p.use = function (sprite) {
  var k = sprite.key,
    w = sprite.width,
    h = sprite.height,
    c = this.counts;

  if (this.halfMode) {
    if (this.half[k] === 0) {
      //its picture painted at half scale (in the worker), put on its page:
      //its own pixels against the budget - the full one meanwhile, if it
      //is on its page, else nothing
      var hw = (w + 1) >> 1,
        hh = (h + 1) >> 1;

      if (this.left < hw * hh) {
        this.behind = true;
        return this.full[k] === 1 ? this.useFull(sprite) : NONE;
      }
      this.left -= hw * hh;
      this.half[k] = 1;
      c.slots++;
      c.area += slotArea(hw, hh);
      c.made++;
      c.halfPaints++;
      this.upload(this.halves[this.pictureOf(sprite)]);
    }
    //the full one let go of, not drawn this frame
    if (this.full[k] === 1 && this.fullUsed[k] < this.frame) {
      this.full[k] = 0;
      this.letGone[k] = 1;
      c.slots--;
      c.area -= slotArea(w, h);
      c.letGone++;
    }

    return HALF;
  }

  var drawn = this.useFull(sprite);

  //waiting to be painted again: the variant meanwhile, stretched
  return drawn === NONE && this.half[k] === 1 ? HALF : drawn;
};

p.useFull = function (sprite) {
  var k = sprite.key,
    w = sprite.width,
    h = sprite.height,
    c = this.counts;

  if (this.full[k] === 0) {
    if (this.left < w * h) {
      this.behind = true;
      return NONE;
    }
    this.left -= w * h;
    this.full[k] = 1;
    c.slots++;
    c.area += slotArea(w, h);
    if (this.letGone[k] === 1) {
      this.letGone[k] = 0;
      c.repainted++;
    }
    this.upload({
      u: sprite.u,
      v: sprite.v,
      width: w,
      height: h,
      rgba: this.atlasRgba(sprite),
    });
  }
  this.fullUsed[k] = this.frame;

  return FULL;
};

//the full picture's pixels (the atlas entry's)
p.atlasRgba = function (sprite) {
  return this.entries[this.pictureOf(sprite)].rgba;
};

//where sprite's variant is on the atlas
p.halfOf = function (sprite) {
  return this.halves[this.pictureOf(sprite)];
};

p.upload = function (at) {
  var gl = this.gl;

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.texSubImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    at.u,
    at.v,
    0,
    at.width,
    at.height,
    1,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    at.rgba,
  );
  this.counts.bytes += at.width * at.height * 4;
  this.painted = true;
};
