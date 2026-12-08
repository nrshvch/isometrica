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
 * Uploads are real (texSubImage3D, counted by countinggl): a picture into
 * its place on glsink's atlas - every copy of a picture alike. Zoomed out
 * it is drawn from the same slot (glsink MEAN).
 */

//pixels painted at full size a frame at most
var BUDGET = 131072,
  GAP = 1,
  STEP = 8;

//what use() says to draw
export var NONE = -1,
  FULL = 0;

function slotArea(w, h) {
  return (w + GAP) * Math.ceil((h + GAP) / STEP) * STEP;
}

/**
 * @param gl the sink's context
 * @param pages its TEXTURE_2D_ARRAY of the atlas
 * @param atlas scenes.js atlas()
 * @param n how many pictures (sprite.key 0..n-1)
 */
export default function Pages(gl, pages, atlas, n) {
  this.gl = gl;
  this.pages = pages;
  this.entries = atlas.entries;
  this.byPlace = new Map();
  atlas.entries.forEach(function (e, i) {
    this.byPlace.set(e.u + "," + e.v, i);
  }, this);

  //a picture's slot: there (1) or not
  this.full = new Uint8Array(n);
  //this frame: the budget left, whether anything waited for it and whether
  //it painted
  this.left = BUDGET;
  this.behind = false;
  this.painted = false;
  //counts: slots and their area now; bytes uploaded since the scene started
  this.counts = {
    slots: 0,
    area: 0,
    bytes: 0,
  };
}

var p = Pages.prototype;

p.begin = function () {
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
 * What of sprite to draw this frame: FULL, or NONE - painting within the
 * budget what it takes.
 */
p.use = function (sprite) {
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
    this.upload({
      u: sprite.u,
      v: sprite.v,
      width: w,
      height: h,
      rgba: this.atlasRgba(sprite),
    });
  }

  return FULL;
};

//the full picture's pixels (the atlas entry's)
p.atlasRgba = function (sprite) {
  return this.entries[this.pictureOf(sprite)].rgba;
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
