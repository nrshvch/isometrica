import Burnt from "./burnt";
import Lighting from "./lighting";
import GLView from "./glview";
import Pixels from "shared/pixels";

//A picture as the renderers draw it: one or more parts, each a sprite on some
//sheet, laid over one another - a tile, or the tile with its shore on it, or
//a building out of its floors. Put together once, on a page of the canvas
//cache, the first time it is drawn, and drawn from there from then on.
//
//Renderers acquire it right before they draw it (engine SpriteRenderer does):
//that puts it on a page when it is not there - it may never have been, or
//been evicted for having gone undrawn - and marks it as drawn this frame, so
//that it stays. Its size is known from the start, so the renderers can cull
//it before it is ever drawn.
//
//Anything that changes from frame to frame is not put together here: a car's
//lamp is a CachedSprite of its own, drawn over the car's.

/**
 * @param sprites {SpriteCache} where the parts' sheets are loaded
 * @param key {string} what it is cached under
 * @param parts {{sheet: Object, frame: Object, x: number, y: number, clip:
 *        Object}[]} bottom first, each at x, y in the picture - only so much
 *        of it as clip says, {x, y, w, h} in it, where it says so
 */
function CachedSprite(sprites, key, parts, width, height) {
  this.sprites = sprites;
  this.key = key;
  this.parts = parts;
  this.width = width;
  this.height = height;

  //drawn from a page, always: there is nothing else to draw it from
  this.direct = false;

  //where it is while it is on a page, set by the canvas cache
  this.slot = -1;
  this.sourceImage = null;
  this.offsetX = 0;
  this.offsetY = 0;
  //zoomed out, its half-size variant (canvascache variant), and whether
  //its slot was let go of for it
  this.half = null;
  this.letGone = false;
}

/**
 * Makes it drawable from sourceImage at offsetX, offsetY this frame.
 *
 * @returns {boolean} false while a part's sheet is still loading - or when it
 *          finds no room left on the pages
 */
CachedSprite.prototype.acquire = function () {
  var cache = this.sprites.cache;

  if (this.slot >= 0) {
    cache.slotUsed[this.slot] = cache.clock.frame;
    return true;
  }

  if (this.parts.length === 0 || !this.ready()) return false;

  return cache.acquire(this);
};

/**
 * Keeps it on its page this frame without drawing it - for the frames of an
 * animation that are not the one showing.
 */
CachedSprite.prototype.keep = function () {
  var cache = this.sprites.cache;

  cache.keep(this);
  //and as it is drawn lit, where it is (see glQuad)
  if (this.deferred) cache.keep(this.deferred);
  if (this.night) cache.keep(this.night);
};

/**
 * Whether every part's sheet has loaded - asking for the ones that have not,
 * and holding on to the ones that have till the rest are in too (SpriteCache
 * want): asked every frame it is to be drawn, so what is drawn now is
 * painted first.
 */
CachedSprite.prototype.ready = function (half) {
  //its variant's: the parts' pictures painted at half scale
  if (half) return wantAll(this.sprites, this.parts, null, true);

  var ready = wantAll(this.sprites, this.parts, null);

  //burnt down, by how high every pixel of it stood (client/burnt): its
  //pictures to be lit, for that
  if (this.burnt)
    ready = wantAll(this.sprites, this.parts, "deferred") && ready;

  return ready;
};

/**
 * How high every pixel of a part stands over the ground, i, j across its
 * clip c (its picture to be lit of that, shared/gen/looks DEFERRED) - or null
 * for a part with no such picture.
 *
 * @returns {function(number, number): number|null}
 */
function heightsOf(sprites, part, c) {
  var own = sprites.lookSheet(part.sheet, "deferred"),
    image = own !== null ? own.image : null;

  if (image === null || !image.data) return null;

  var x0 = HIGH * part.frame.w + Math.round(c.x),
    y0 = Math.round(c.y);

  return function (i, j) {
    return image.data[((y0 + j) * image.width + x0 + i) * 4];
  };
}

//whether the sheets of all the parts, in a look (or as they are, null), are
//in - every one of them wanted this frame; half, those painted at half scale
//for its variant (halfPlace)
function wantAll(sprites, parts, look, half) {
  var ready = true;

  for (var i = 0; i < parts.length; i++) {
    var sheet = parts[i].sheet;

    if (look !== null) sheet = sprites.lookSheet(sheet, look) || sheet;
    if (half) sheet = halfSheet(sprites, parts[i], sheet);
    if (!sprites.want(sheet)) ready = false;
  }

  return ready;
}

/* --- Half-size variants ----------------------------------------------- */

//Zoomed out (canvascache Half) a sprite is drawn from a variant half as big,
//put together as the full one is out of its parts' pictures painted at half
//scale - the same model projected onto a picture half as big (shared/gen/
//scale), never the full one made smaller. A variant's pixel i is the full
//one's 2i and 2i + 1 (client/glview FETCH): a part put at an odd place has
//its picture painted on a grid a full pixel further left (or up), phase 1,
//for its pixels to land on the variant's. Skill generators, Painting at a
//scale; rendering, camera.md, Zoomed out.

//the sheet of part's, sheet (its own, or in a look), painted at half scale
//on the grid its place in the whole asks for
function halfSheet(sprites, part, sheet) {
  return sprites.halfSheet(
    sheet,
    (part.x - clipOf(part).x) & 1,
    (part.y - clipOf(part).y) & 1,
  );
}

/**
 * Where part goes in a variant, out: of its picture painted at half scale
 * (halfSheet), its clip's pixels - sx, sy, sw, sh, every one of them that
 * covers any of the clip - and dx, dy in the variant.
 */
function halfPlace(part, out) {
  var c = clipOf(part),
    px = (part.x - c.x) & 1,
    py = (part.y - c.y) & 1;

  out.sx = (c.x + px) >> 1;
  out.sy = (c.y + py) >> 1;
  out.sw = ((c.x + c.w + px + 1) >> 1) - out.sx;
  out.sh = ((c.y + c.h + py + 1) >> 1) - out.sy;
  out.dx = part.x >> 1;
  out.dy = part.y >> 1;

  return out;
}

//(where halfPlace and fullPlace put it)
var PLACE = { sx: 0, sy: 0, sw: 0, sh: 0, dx: 0, dy: 0 };

/**
 * Whether a sprite can have a variant: every part painted here, at a whole
 * pixel, nothing burnt (client/burnt works on the full one's pixels) - else
 * it is drawn from its full picture at every zoom.
 */
function halfable(sprite) {
  if (sprite._halfable !== undefined) return sprite._halfable;

  var ok = sprite.parts.length > 0 && !sprite.burnt && sprite.wholly === null;

  for (var i = 0; ok && i < sprite.parts.length; i++) {
    var part = sprite.parts[i],
      c = clipOf(part);

    ok =
      part.sheet.generated !== null &&
      (part.x | 0) === part.x &&
      (part.y | 0) === part.y &&
      (c.x | 0) === c.x &&
      (c.y | 0) === c.y &&
      (c.w | 0) === c.w &&
      (c.h | 0) === c.h;
  }

  return (sprite._halfable = ok);
}

CachedSprite.prototype._halfable = undefined;

/**
 * What of it is put on a page to be drawn (glQuad): drawn lit, its pictures
 * to be lit - and at night, its night's - where it has them; otherwise
 * itself. For having it ready ahead (client/preloader).
 */
CachedSprite.prototype.entries = function (lit, night) {
  if (!lit) return [this];

  var deferred = layersOf(this, "deferred"),
    out = [deferred !== null ? deferred : this];

  if (night) {
    var dark = layersOf(this, "night");

    if (dark !== null) out.push(dark);
  }

  return out;
};

//the sheets it is put together from
CachedSprite.prototype.sheets = function () {
  return this.parts.map(function (part) {
    return part.sheet;
  });
};

/**
 * Puts the parts together at x, y of pixels w wide - a slot of the canvas
 * cache.
 */
CachedSprite.prototype.paint = function (pixels, w, x, y, half) {
  if (half) return paintHalf(this, pixels, w, x, y);

  for (var i = 0; i < this.parts.length; i++) {
    var part = this.parts[i],
      f = part.frame,
      c = clipOf(part);

    //a painted picture used just now is the last to be let go of
    if (part.sheet.generated !== null) this.sprites.generator.use(part.sheet);

    //burnt down: a copy of it burnt on its own first, so as to leave what
    //it is put over alone (client/burnt) - charred, all of it at once once
    //it is all there (below)
    if (part.burnt && Burnt.partly(part.burnt).length > 0) {
      var own = {
        width: Math.round(c.w),
        height: Math.round(c.h),
        data: null,
      };

      own.data = new Uint8ClampedArray(own.width * own.height * 4);
      Pixels.over(
        own.data,
        own.width,
        part.sheet.image,
        f.x + c.x,
        f.y + c.y,
        c.w,
        c.h,
        0,
        0,
      );
      Burnt.burn(
        own.data,
        own.width,
        own.height,
        Burnt.partly(part.burnt),
        heightsOf(this.sprites, part, c),
      );
      Pixels.over(
        pixels,
        w,
        own,
        0,
        0,
        own.width,
        own.height,
        x + part.x,
        y + part.y,
      );
      continue;
    }

    Pixels.over(
      pixels,
      w,
      part.sheet.image,
      f.x + c.x,
      f.y + c.y,
      c.w,
      c.h,
      x + part.x,
      y + part.y,
    );
  }

  //charred: all of it, by how high every pixel of it stands -
  //its picture to be lit's heights of that, where it has one
  if (this.wholly !== null)
    Burnt.whole(
      pixels,
      w,
      x,
      y,
      this.width,
      this.height,
      this.wholly,
      layersOf(this, "deferred") === null ? null : heightsIn(this),
    );
};

//its variant, put together at x, y of pixels w wide out of its parts'
//pictures painted at half scale (halfPlace)
function paintHalf(self, pixels, w, x, y) {
  for (var i = 0; i < self.parts.length; i++) {
    var part = self.parts[i],
      sheet = halfSheet(self.sprites, part, part.sheet);

    self.sprites.generator.use(sheet);
    halfPlace(part, PLACE);
    Pixels.over(
      pixels,
      w,
      sheet.image,
      PLACE.sx,
      PLACE.sy,
      PLACE.sw,
      PLACE.sh,
      x + PLACE.dx,
      y + PLACE.dy,
    );
  }
}

/**
 * How many of its pixels stand at least min over the ground (heightsIn) -
 * how much of what it shows is something standing, not a yard, a garden -
 * or null while its pictures to be lit are not in.
 *
 * @param min {number} pixels
 * @returns {number|null}
 */
CachedSprite.prototype.standing = function (min) {
  if (layersOf(this, "deferred") === null) return 0;
  if (!wantAll(this.sprites, this.parts, "deferred")) return null;

  var h = heightsIn(this),
    n = 0;

  for (var j = 0; j < this.height; j++)
    for (var i = 0; i < this.width; i++) {
      var z = h(i, j);

      if (z !== null && z >= min) n++;
    }

  return n;
};

/**
 * How high every pixel i, j of what sprite is put together out of stands
 * over the ground - by its highest part there, its own heights lifted as it
 * is laid higher - or null where nothing of a part with heights is.
 *
 * @returns {function(number, number): number|null}
 */
function heightsIn(sprite) {
  var parts = sprite.parts,
    ground = -Infinity,
    laid = [],
    i;

  for (i = 0; i < parts.length; i++)
    ground = Math.max(ground, partFoot(parts[i]));

  for (i = 0; i < parts.length; i++) {
    var p = parts[i],
      c = clipOf(p),
      own = sprite.sprites.lookSheet(p.sheet, "deferred"),
      image = own !== null ? own.image : null;

    if (image !== null && image.data)
      laid.push({
        part: p,
        c: c,
        image: image,
        x0: HIGH * p.frame.w + Math.round(c.x),
        y0: Math.round(c.y),
        up: Math.max(0, p.up !== undefined ? p.up : ground - partFoot(p)),
      });
  }

  return function (i, j) {
    for (var k = laid.length - 1; k >= 0; k--) {
      var l = laid[k],
        pi = i - l.part.x,
        pj = j - l.part.y;

      if (pi < 0 || pj < 0 || pi >= l.c.w || pj >= l.c.h) continue;

      var o = ((l.y0 + pj) * l.image.width + l.x0 + pi) * 4;

      //nothing of it there: the one under it, if any
      if (l.image.data[o + 3] === 0) continue;

      return l.image.data[o] + l.up;
    }

    return null;
  };
}

//which wall a pixel i, j of a part is on, by which way it looks (its
//picture to be lit of that, shared/gen/looks normal): how far down the
//screen the wall goes a pixel across - 0.5 for one looking -x, left of the
//corner nearest, -0.5 for one looking -y, 0 for anything else (a roof, the
//ground) - by most of the pixels round it
function slopeAt(own, part, i, j) {
  var image = own.image,
    w = part.frame.w,
    left = 0,
    right = 0;

  for (var dj = -1; dj <= 1; dj++)
    for (var di = -1; di <= 1; di++) {
      var x = Math.round(i) + di,
        y = Math.round(j) + dj;

      if (x < 0 || y < 0 || x >= w || y >= image.height) continue;

      var o = (y * image.width + w + x) * 4;

      if (image.data[o + 3] === 0 || Math.abs(image.data[o + 2] - 128) > 40)
        continue;
      if (image.data[o] < 64) left++;
      else if (image.data[o + 1] < 64) right++;
    }

  return left > right ? 0.5 : right > left ? -0.5 : 0;
}

/**
 * Where its windows are - what of it shines at night (client/generatorcore
 * lightsOf), every part's where it is in it, lifted as it is laid higher:
 * {x, y, z, slope} each, x, y in it and z how high over the ground, pixels,
 * and slope which way the wall it is in goes (slopeAt) - for a building on
 * fire, its flames out of them (client/fires). Asked for its pictures for
 * the night, and to be lit, by day too, and null till they are in; none
 * for a picture with no such pictures.
 *
 * @returns {Object[]|null}
 */
CachedSprite.prototype.windows = function () {
  if (this._windows !== undefined) return this._windows;

  var sprites = this.sprites,
    parts = this.parts,
    ground = -Infinity,
    out = [],
    i;

  if (
    !parts.some(function (part) {
      return sprites.lookSheet(part.sheet, "night") !== null;
    })
  )
    return (this._windows = out);

  var night = wantAll(sprites, parts, "night"),
    lit = wantAll(sprites, parts, "deferred");

  if (!night || !lit) return null;

  for (i = 0; i < parts.length; i++)
    ground = Math.max(ground, partFoot(parts[i]));

  for (i = 0; i < parts.length; i++) {
    var part = parts[i],
      own = sprites.lookSheet(part.sheet, "night"),
      deferred = sprites.lookSheet(part.sheet, "deferred"),
      up = part.up !== undefined ? part.up : ground - partFoot(part);

    if (own === null || !own.lights || part.clip !== null) continue;

    for (var k = 0; k < own.lights.length; k += 8)
      out.push({
        x: part.x + own.lights[k],
        y: part.y + own.lights[k + 1],
        z: own.lights[k + 2] + Math.max(0, up),
        slope:
          deferred !== null && deferred.image && deferred.image.data
            ? slopeAt(deferred, part, own.lights[k], own.lights[k + 1])
            : 0,
      });
  }

  return (this._windows = out);
};

//how much of a part is drawn, and from where in it: all of it, but for a
//part clipped (SpriteCache#getComposite)
function clipOf(part) {
  return (
    part.clip || {
      x: 0,
      y: 0,
      w: part.frame.w,
      h: part.frame.h,
    }
  );
}

//where a part's foot is in the picture: as far down its own picture as its
//pivot - 0, for one that does not say - from where the part is put
function partFoot(part) {
  return part.y - clipOf(part).y + (part.frame.pivotY || 0);
}

/* --- Lit -------------------------------------------------------------- */

//how a picture is drawn into one of the pictures of the screen (client/
//glview): not at all, in black where it is, or from a picture of its own
var SKIP = GLView.SKIP,
  DARK_ = GLView.DARK,
  FROM = GLView.FROM;

//its pictures to be lit as it is drawn, side by side (shared/gen/looks
//DEFERRED): its colours, which way every pixel looks, and how high every
//pixel stands - and with that, how high it stands over the ground under
//every pixel, for the shadows the sun casts (see Layers finish)
var DEFERRED = 3,
  ALBEDO = 0,
  NORMAL = 1,
  HIGH = 2;

//its pictures for the night, side by side (shared/gen/looks NIGHT): what
//shines one way with the first of its lights on and with more of them, the
//same the other way, itself in black, how high every pixel stands, and the
//whole of it in white
var NIGHT = 7,
  DARK = 4,
  TALL = 5,
  WHOLE = 6;

//a half-size variant is drawn from its page + this (client/glview HALF)
var HALF = GLView.HALF;

//painted from straight above (SpriteCache#getTop)
CachedSprite.prototype.fromAbove = false;

//drawn as it is painted, lit, never lit as it is drawn (SpriteCache#
//getComposite plain)
CachedSprite.prototype.plain = false;

//burnt down, some part of it (SpriteCache#getComposite burnt, client/burnt)
CachedSprite.prototype.burnt = false;

//charred - what client/burnt does to all of it at once
//(wholly), made out - or null
CachedSprite.prototype.wholly = null;

//what it is painted as for the light to be worked out as it is drawn - its
//colours and the ways it looks side by side, and its pictures for the
//night - each put together when it is first wanted (see Layers), or null
//where no part of it can be painted so
CachedSprite.prototype.deferred = undefined;
CachedSprite.prototype.night = undefined;

/**
 * Where it is drawn from into each of the pictures of the screen (client/
 * glview add): d, from o on, four times over the page, x and y there and
 * how (SKIP, DARK, FROM) - into the colours, the ways things look, how high
 * things stand, and what shines. In a lit layer,
 * from its pictures to be lit; anywhere else, its picture as it is painted.
 * Where it has none of its own, it is drawn as it is with the colours, and in
 * black otherwise - which is looking up, standing on the ground, nothing
 * shining - so it still hides what is behind it.
 *
 * On flat ground (flat) nothing behind it needs hiding: what is black is not
 * drawn there - nor how high it stands, being on the ground, nor anything of
 * what shines.
 *
 * @param renderer {Object} what draws it, and with it whether what of it
 *        shines is lit at this hour (see Lighting shines)
 * @param lit {boolean} in a lit layer
 * @param night {boolean} with what shines, how high things stand and the
 *        light thrown round drawn too
 * @returns {boolean} false while there is nothing to draw yet
 */
CachedSprite.prototype.glQuad = function (renderer, flat, lit, night, d, o) {
  var layers = lit ? layersOf(this, "deferred") : null,
    cache = this.sprites.cache,
    //what it is drawn from in black, where its pictures for the night are not
    //in: the colours it is drawn from
    shape,
    from;

  //drawn lit, from its pictures to be lit only - nothing until they are in,
  //rather than its picture as it is painted in the meantime, painted only
  //to be put away again
  if (layers !== null) {
    from = drawn(layers, cache);
    if (from === null) return false;

    shape = from;
    put(d, o, from, ALBEDO, FROM);
    if (flat && (layers.sides & (1 << NORMAL)) === 0) skip(d, o + 4);
    else put(d, o + 4, from, NORMAL, FROM);
    //how high it stands - and over the ground, for the shadows - which on
    //flat ground is nothing
    if (flat) skip(d, o + 8);
    else put(d, o + 8, from, HIGH, FROM);
  } else {
    from = drawn(this, cache);
    if (from === null) return false;
    shape = from;
    put(d, o, from, 0, FROM);
    if (flat || !lit) {
      skip(d, o + 4);
      skip(d, o + 8);
    } else {
      put(d, o + 4, from, 0, DARK_);
      put(d, o + 8, from, 0, DARK_);
    }
  }

  if (!night || flat) {
    skip(d, o + 12);
    return true;
  }

  layers = layersOf(this, "night");
  from = layers !== null ? drawn(layers, cache) : null;
  if (from !== null) {
    var on = Lighting.shines(renderer),
      way = (renderer.variant === 1 ? 2 : 0) + on - 1;

    put(d, o + 12, from, on === 0 ? DARK : way, FROM);
  } else put(d, o + 12, shape, ALBEDO, DARK_);

  return true;
};

/**
 * What of entry (CachedSprite or Layers) is drawn this frame. Zoomed out
 * (canvascache half): its half-size variant - put together once its parts'
 * pictures painted at half scale are in and there is time and room, the
 * full one drawn meanwhile if it is on a page - and the full one let go of
 * once it is not drawn this frame. Else (or for one with no variant:
 * halfable) the full one - or while that waits to be painted again, the
 * variant, stretched. Null: nothing to draw yet.
 */
function drawn(entry, cache) {
  var frame = cache.clock.frame,
    half;

  if (
    cache.half &&
    halfable(entry.sprite !== undefined ? entry.sprite : entry)
  ) {
    half = cache.variant(entry);
    if (half.slot >= 0) cache.slotUsed[half.slot] = frame;
    else if (!entry.ready(half) || !cache.acquire(half))
      return entry.slot >= 0 && entry.acquire() ? entry : null;

    if (entry.slot >= 0 && cache.slotUsed[entry.slot] < frame)
      cache.letGo(entry);

    return half;
  }

  if (entry.acquire()) return entry;

  half = entry.half;
  if (half !== null && half.slot >= 0) {
    cache.slotUsed[half.slot] = frame;
    return half;
  }

  return null;
}

//what of entry was drawn last (drawn), without painting anything
function shown(entry, cache) {
  var half = entry.half;

  if (half !== null && half.slot >= 0 && (cache.half || entry.slot < 0))
    return half;

  return entry.slot >= 0 ? entry : null;
}

/**
 * Whether its pixel x, y is there to be seen, as the frame draws it (glQuad):
 * from its colours to be lit, drawn lit - lit, its layer one of the lit ones
 * - if it has them, or from itself - for what is under the pointer to be
 * told (client/components camerascript): zoomed out of its half-size
 * variant's, as drawn. Never put on a page for the asking: not on one, it is
 * not being drawn, and nothing of it is there.
 */
CachedSprite.prototype.hitAt = function (x, y, lit) {
  var layers = lit ? layersOf(this, "deferred") : null,
    cache = this.sprites.cache,
    from = shown(layers !== null ? layers : this, cache),
    k = from !== null && from.of !== undefined ? 1 : 0;

  if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
  if (from === null) return false;

  return (
    cache.alphaAt(
      from.sourceImage,
      from.offsetX + (x >> k),
      from.offsetY + (y >> k),
    ) > 0
  );
};

/**
 * The top of it, once its picture of how high it stands is drawn (topOf):
 * for the warning lights on anything tall (client/lighting beacons).
 */
CachedSprite.prototype.top = null;

/**
 * The lights of what shines of it at night (client/generatorcore lightsOf),
 * every part's moved to where it is in it, lifted as it is laid higher, and
 * lit the other way round where the part is: {x, y, z, color, ways} - where
 * it shines from in it, how high, its light 0..1, and how much of it with
 * the first lights on and with more, one way and the other. Null while its
 * pictures for the night are not drawn, or when nothing of it shines.
 */
CachedSprite.prototype.nightLights = function () {
  var layers = this.night;

  return layers &&
    (layers.slot >= 0 || (layers.half !== null && layers.half.slot >= 0))
    ? layers.lights
    : null;
};

//drawn from what is on a page: its picture k (of a Layers, or its variant,
//a Half: pitch apart) - a variant from its page + HALF
function put(d, o, from, k, how) {
  d[o] = from.of !== undefined ? from.sourceImage + HALF : from.sourceImage;
  d[o + 1] = k === 0 ? from.offsetX : from.offsetX + k * from.pitch;
  d[o + 2] = from.offsetY;
  d[o + 3] = how;
}

function skip(d, o) {
  d[o + 3] = SKIP;
}

//whether part i of a sprite is lit at night the other way round from the
//way the sprite is (see Layers paint) - by a toss of its own, the same every
//time for the same part in the same place
function swapped(part, i) {
  var h = i * 83492791;

  //by the part as it is, whichever side it is seen from - not where its
  //picture from this side lies in the whole, nor which side that is - so a
  //storey's windows are lit the same from every side
  var name = String(part.frame.sheet)
    .replace(/@top$/, "")
    .replace(/\/r[0-3]$/, "");

  for (var c = 0; c < name.length; c++)
    h = (Math.imul(h, 31) + name.charCodeAt(c)) | 0;

  return ((h >>> 7) & 1) === 1;
}

function layersOf(self, look) {
  if (self[look] !== undefined) return self[look];

  //drawn as it is painted, whatever its parts have (CachedSprite plain)
  if (self.plain) return (self[look] = null);

  var any = self.parts.some(function (part) {
    return self.sprites.lookSheet(part.sheet, look) !== null;
  });

  return (self[look] = any ? new Layers(self, look) : null);
}

/**
 * A picture put together the way it is to be drawn lit (shared/gen/isobox
 * setMode): its n pictures side by side - n its width over the sprite's - a
 * part painted out of boxes as its own n, any other in black where it has
 * no picture of its own: with the colours, it is as it is.
 */
function Layers(sprite, look) {
  this.sprite = sprite;
  this.look = look;
  this.n = look === "night" ? NIGHT : DEFERRED;
  //how far apart its pictures are
  this.pitch = sprite.width;
  this.width = this.pitch * this.n;
  this.height = sprite.height;
  //which of its n pictures have anything but black in them
  this.sides = 0;
  this.direct = false;
  this.slot = -1;
  this.sourceImage = null;
  this.offsetX = 0;
  this.offsetY = 0;
  this.half = null;
  this.letGone = false;
}

Layers.prototype.acquire = function () {
  var cache = this.sprite.sprites.cache;

  if (this.slot >= 0) {
    cache.slotUsed[this.slot] = cache.clock.frame;
    return true;
  }

  return this.ready() && cache.acquire(this);
};

//the sheets it is put together from: each part's own in its look, or the
//part as it is
Layers.prototype.sheets = function () {
  var sprites = this.sprite.sprites,
    look = this.look;

  return this.sprite.parts.map(function (part) {
    return sprites.lookSheet(part.sheet, look) || part.sheet;
  });
};

Layers.prototype.ready = function (half) {
  return wantAll(this.sprite.sprites, this.sprite.parts, this.look, half);
};

/**
 * Puts its n pictures together at x, y of pixels w wide - or for its variant
 * (half, a canvascache Half: half.pitch apart) out of its parts' pictures
 * painted at half scale (halfPlace).
 */
Layers.prototype.paint = function (pixels, w, x, y, half) {
  var sprites = this.sprite.sprites,
    parts = this.sprite.parts,
    P = half ? half.pitch : this.pitch,
    n = this.n,
    night = this.look === "night",
    //what shines of it at night, worked out of the variant's parts only
    //while it has none of the full one's
    lights = night && !(half && this.slot >= 0 && this.lights),
    //where the ground is in it: the foot of the lowest part - every part
    //laid higher than that stands as much higher (see lift)
    ground = -Infinity,
    i,
    k;

  this.sides = 0;
  if (lights) this.lights = null;

  //(a part that does not say where its foot is stands on the ground)
  for (i = 0; i < parts.length; i++)
    ground = Math.max(ground, partFoot(parts[i]));

  for (i = 0; i < parts.length; i++) {
    var part = parts[i],
      f = part.frame,
      c = clipOf(part),
      own = sprites.lookSheet(part.sheet, this.look),
      //what of its pictures is put where: as it is, or at half scale
      from = half ? halfPlace(part, PLACE) : fullPlace(part, c, PLACE),
      sheet = own !== null ? own : part.sheet;

    if (half) sheet = halfSheet(sprites, part, sheet);

    if (own !== null) {
      //how far apart its own n pictures are on its sheet
      var fw = half ? sheet.image.width / n : f.w;

      sprites.generator.use(sheet);
      this.sides |= sheet.sides;

      //for the night, a part lit the other way round from the rest now and
      //then - so that a storey that comes up again and again is not lit
      //alike every time
      var swap = night && swapped(part, i) ? 2 : 0;

      for (k = 0; k < n; k++)
        Pixels.over(
          pixels,
          w,
          sheet.image,
          (k < DARK ? k ^ swap : k) * fw + from.sx,
          from.sy,
          from.sw,
          from.sh,
          x + k * P + from.dx,
          y + from.dy,
        );

      //laid up on others as the parts say from above, where it is laid
      //no higher on the picture for it
      var up = part.up !== undefined ? part.up : ground - partFoot(part);

      if (night) {
        lift(pixels, w, sheet.image, fw, from, x + TALL * P, y, up);
        //a piece of one has none of its lights (at half scale, in the full
        //picture's pixels: generatorcore lightsOf)
        if (lights && sheet.lights && part.clip === null)
          this.addLights(sheet.lights, part, up, swap);
      } else lift(pixels, w, sheet.image, fw, from, x + HIGH * P, y, up, true);

      continue;
    }

    if (sheet.generated !== null) sprites.generator.use(sheet);

    //a part with no pictures of its own: as it is with the colours, and
    //black - looking up, on the ground, nothing shining - otherwise
    for (k = 0; k < n; k++) {
      var dx = x + k * P + from.dx,
        dy = y + from.dy,
        sx = (half ? 0 : f.x) + from.sx,
        sy = (half ? 0 : f.y) + from.sy;

      if (!night && k === ALBEDO) {
        Pixels.over(pixels, w, sheet.image, sx, sy, from.sw, from.sh, dx, dy);
        this.sides |= 1 << ALBEDO;
      } else
        Pixels.silhouette(
          pixels,
          w,
          sheet.image,
          sx,
          sy,
          from.sw,
          from.sh,
          dx,
          dy,
          0,
          0,
          0,
        );
    }
  }

  //charred, all of it at once - its colours, by how high every pixel of it
  //stands (client/burnt whole; never for a variant: halfable)
  var wholly = this.sprite.wholly;

  if (!half && !night && wholly !== null)
    Burnt.whole(
      pixels,
      w,
      x + ALBEDO * P,
      y,
      this.sprite.width,
      this.height,
      wholly,
      function (i, j) {
        var o = ((y + j) * w + x + HIGH * P + i) * 4;

        return pixels[o + 3] === 0 ? null : pixels[o];
      },
    );
};

/**
 * The lights of a part's pictures for the night (packed, generatorcore
 * lightsOf), among the whole's: where they are in it, as high as the part
 * is laid higher, and the ways it is lit swapped where the part's are.
 */
Layers.prototype.addLights = function (packed, part, up, swap) {
  var out = this.lights || (this.lights = []);

  up = up > 0 ? up : 0;

  for (var i = 0; i < packed.length; i += 8) {
    var c = packed[i + 3];

    out.push({
      x: part.x + packed[i],
      y: part.y + packed[i + 1],
      z: packed[i + 2] + up,
      color: [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255],
      ways: [
        packed[i + 4 + (0 ^ swap)],
        packed[i + 4 + (1 ^ swap)],
        packed[i + 4 + (2 ^ swap)],
        packed[i + 4 + (3 ^ swap)],
      ],
    });
  }
};

//where a part's clip goes in the whole, as halfPlace has it for a variant
function fullPlace(part, c, out) {
  out.sx = c.x;
  out.sy = c.y;
  out.sw = c.w;
  out.sh = c.h;
  out.dx = part.x;
  out.dy = part.y;

  return out;
}

/**
 * Lifts how high a part stands by up, where it was just drawn (from: what of
 * its picture where, fullPlace or halfPlace) in the picture of how high
 * things stand at x, y: the part as painted stands on its own foot, which is
 * up higher than the ground the whole stands on - added on, a unit a unit,
 * wherever the part is (its picture in white, by up / 255: the night's own,
 * fw apart, or its colours in white, deferred).
 */
function lift(pixels, w, image, fw, from, x, y, up, deferred) {
  if (!(up > 0)) return;

  Pixels.lighten(
    pixels,
    w,
    image,
    (deferred ? 0 : WHOLE * fw) + from.sx,
    from.sy,
    from.sw,
    from.sh,
    x + from.dx,
    y + from.dy,
    Math.min(1, up / 255),
  );
}

/**
 * The pixels of the deferred pictures painted (canvascache finish), w
 * across: under every pixel of how high it stands, how high it stands over
 * that bit of the ground - the most of what stands over it - in the green.
 * A pixel h high stands over the ground h pixels further down the picture,
 * a pixel a unit; a roof stands over all the ground the building does, a
 * wall over the ground at its foot. And in the blue, where what stands
 * highest over it stands clear of the ground - the jib of a crane, the
 * crown of a tree - how high its foot is (footOf); nothing where it stands
 * on the ground all the way up, as a wall does. Every pixel of it is then as
 * there as can be, the colours' own saying how much of it there is (client/
 * glview).
 */
Layers.prototype.finish = function (pixels, w, h, half) {
  if (this.look !== "deferred") return;

  //a variant's (half): its rows half as many a unit - a pixel's ray goes
  //through the full one's row 2j + 1 (client/glview FETCH)
  var W = half ? (this.sprite.width + 1) >> 1 : this.sprite.width,
    H = half ? (this.sprite.height + 1) >> 1 : this.sprite.height,
    x0 = HIGH * (half ? half.pitch : this.pitch),
    over = new Uint8Array(W * H),
    i,
    j,
    o,
    k;

  for (j = 0; j < H; j++)
    for (i = 0; i < W; i++) {
      o = (j * w + x0 + i) * 4;
      if (pixels[o + 3] === 0) continue;

      //seen from above, it stands over the ground right under it
      var high = pixels[o],
        at = this.sprite.fromAbove
          ? j
          : half
            ? j + ((high + 1) >> 1)
            : j + high;

      if (at < H && high > over[at * W + i]) over[at * W + i] = high;
    }

  //a slope going up away from the eye steps over a row of the ground now
  //and then: filled in from either side of it
  for (i = 0; i < W; i++)
    for (j = 1; j + 1 < H; j++) {
      k = j * W + i;
      if (over[k] === 0 && over[k - W] > 0 && over[k + W] > 0)
        over[k] = Math.min(over[k - W], over[k + W]);
    }

  //(of the full picture: of a variant's, where it has none yet)
  if (!half) this.sprite.top = topOf(pixels, w, x0, W, H, 1);
  else if (!this.sprite.top) this.sprite.top = topOf(pixels, w, x0, W, H, 2);

  //seen from above, nothing shows what is under what
  var foot = this.sprite.fromAbove
    ? null
    : footOf(pixels, w, x0, W, H, over, !!half);

  for (j = 0; j < H; j++)
    for (i = 0; i < W; i++) {
      o = (j * w + x0 + i) * 4;
      k = over[j * W + i];
      pixels[o + 1] = k;
      //and the foot of what stands clear of the ground - over what lifted
      //it added to the blue
      pixels[o + 2] = foot === null ? 0 : foot[j * W + i];
      if (k > 0 || pixels[o + 3] > 0) pixels[o + 3] = 255;
    }
};

//as low as what stands over the ground has to be for its foot to count
var LOW = 2;

/**
 * Under every bit of the ground in a picture of how high things stand (the
 * red of it, x0 across in pixels w wide) - over which `over` says how high
 * the most of it stands - the foot of that, where it stands clear of the
 * ground: 0 where it stands on it all the way up.
 *
 * What stands over a bit of the ground is on the line up the picture from
 * it, a pixel a unit up. Each point of that line is there where the picture
 * shows it - a pixel as high as the point is - or shows something in front
 * of it, higher; it is not where the picture shows something lower, from
 * behind it, or nothing at all: the ground behind the jib, the sky beside
 * the crown of a tree. Up from the ground as far as the line is there is
 * what stands on it; down from the top, as far as it is there, the foot of
 * what is highest - which, standing clear of what is under it, is all that
 * keeps the sun off up there.
 *
 * @returns {Uint8Array} W * H
 */
function footOf(pixels, w, x0, W, H, over, half) {
  var foot = new Uint8Array(W * H),
    i,
    g,
    z,
    b,
    top;

  //the row the point z high over the ground at row g is on - of a variant
  //(half), the row of the full one's 2g + 1 - z
  function row(g, z) {
    return half ? (2 * g + 1 - z) >> 1 : g - z;
  }

  //whether the point z high over the ground at g, i is there
  function there(i, g, z) {
    var o = (row(g, z) * w + x0 + i) * 4;

    return pixels[o + 3] > 0 && pixels[o] + 1 >= z;
  }

  for (g = 0; g < H; g++)
    for (i = 0; i < W; i++) {
      top = over[g * W + i];

      if (top <= LOW || row(g, top) < 0) continue;

      for (z = 0; z < top && there(i, g, z); z++);

      if (z >= top - 1) continue;

      for (b = top - 1; b > z && there(i, g, b); b--);

      foot[g * W + i] = Math.max(1, b + 1);
    }

  return foot;
}

/**
 * The top of a picture, from how high each pixel of it stands (the red of
 * its picture of that, x0 across in pixels w wide): how high its highest
 * pixel is, and where it is, x, y in it - and how much higher that stands
 * than all of the rest of it more than SPIKE_APART pixels away across: a
 * mast standing up off a roof, a lot; the top of a roof, none. Null for one
 * with nothing standing in it.
 *
 * @returns {{h: number, x: number, y: number, spike: number}|null}
 */
var SPIKE_APART = 3;

function topOf(pixels, w, x0, W, H, k) {
  var best = 0,
    rest = 0,
    at = null,
    i,
    j,
    o;

  for (j = 0; j < H; j++)
    for (i = 0; i < W; i++) {
      o = (j * w + x0 + i) * 4;
      if (pixels[o + 3] !== 0 && pixels[o] > best) {
        best = pixels[o];
        at = [i, j];
      }
    }

  if (at === null) return null;

  for (j = 0; j < H; j++)
    for (i = 0; i < W; i++) {
      o = (j * w + x0 + i) * 4;
      if (
        pixels[o + 3] !== 0 &&
        pixels[o] > rest &&
        Math.abs(i - at[0]) > SPIKE_APART
      )
        rest = pixels[o];
    }

  //where it is in the full picture's pixels (k: 2 for a variant's)
  return { h: best, x: at[0] * k, y: at[1] * k, spike: best - rest };
}

export default CachedSprite;
