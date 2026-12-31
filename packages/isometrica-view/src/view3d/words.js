/**
 * Words over the city on 3D, drawn as 2D drew them (its TextRenderer:
 * "bold 16px Courier New", a black stroke 4 wide with round joins under
 * the fill, centred) on a 2D canvas over the view's, placed by its
 * toScreen: labels that stay (a price tag, what a building goes without,
 * a city's name) and words that float up and are gone (a cost, an error,
 * income: 2D's EvaporatingText - 16 world units a second for 1800 ms, no
 * fade). Sizes are 2D's frame pixels, at the zoom the ground is drawn at
 * (view/frame.js wordZoom). Drawn again only when the camera moved, a word
 * came or went, or one is floating. See packages/isometrica-view/docs/view.md.
 */
import { FRAME_TILE, wordZoom } from "../view/frame";
import { STEP } from "./ground";

/** 2D's words: the font's size and the stroke's width, frame pixels. */
export var FONT_PX = 16,
  STROKE_PX = 4,
  FONT = '"Courier New", Courier, monospace',
  // how long a floating word lasts, ms; how fast it rises, steps a second
  // (2D: 16 world units, a tile 32 root 2 of them)
  FLOAT_MS = 1800,
  RISE = 16 / FRAME_TILE / STEP;

var OUT = new Float64Array(3),
  WHITE = "white";

/** @param parent {HTMLElement} the view's canvas's container */
export default function Words(parent) {
  var canvas = document.createElement("canvas");

  canvas.className = "view3d-words";
  canvas.style.cssText =
    "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none";
  parent.appendChild(canvas);
  this.canvas = canvas;
  this.ctx = canvas.getContext("2d");
  this.ratio = 1;
  // by key: {x, y, h, text, colour, opacity}; the floating ones as they came
  this.labels = new Map();
  this.floating = [];
  this.dirty = false;
  // what was drawn last (list), for tests
  this.drawn = [];
  // how many times it was drawn
  this.draws = 0;
}

/** The canvas's size, CSS px, and the device's pixels a CSS px. */
Words.prototype.resize = function (width, height, ratio) {
  this.ratio = ratio || 1;
  this.canvas.width = Math.round(width * this.ratio);
  this.canvas.height = Math.round(height * this.ratio);
  this.dirty = true;
};

/**
 * A label that stays at x, y, h (tiles, steps) under key, until unlabel.
 * style: {colour (CSS; white), opacity (1), size (1: the font's)}.
 */
Words.prototype.label = function (key, x, y, h, text, style) {
  var l = this.labels.get(key);

  if (l === undefined) {
    l = {};
    this.labels.set(key, l);
  }
  l.key = key;
  l.x = x;
  l.y = y;
  l.h = h;
  l.text = text;
  l.colour = (style && style.colour) || WHITE;
  l.opacity = style && style.opacity !== undefined ? style.opacity : 1;
  l.size = (style && style.size) || 1;
  this.dirty = true;
};

Words.prototype.unlabel = function (key) {
  if (this.labels.delete(key)) this.dirty = true;
};

/** Words that float up from x, y, h and are gone in FLOAT_MS. */
Words.prototype.say = function (x, y, h, text, colour) {
  this.floating.push({
    key: null,
    x: x,
    y: y,
    h: h,
    text: text,
    size: 1,
    colour: colour || WHITE,
    opacity: 1,
    at: performance.now(),
  });
  this.dirty = true;
};

/** Whether it wants drawing every frame (a word is floating). */
Words.prototype.active = function () {
  return this.floating.length > 0;
};

// the font and the stroke for words of a size
function sized(self, size, zoom) {
  self.size = size;
  self.ctx.font = "bold " + FONT_PX * zoom * size + "px " + FONT;
  self.ctx.lineWidth = STROKE_PX * zoom * size;
}

function put(self, view, w, h, zoom) {
  var s = view.toScreen(w.x, w.y, h, OUT),
    ctx = self.ctx;

  if (!(s[2] > 0) || s[0] < -200 || s[0] > view.width + 200) return;
  if (w.size !== self.size) sized(self, w.size, zoom);
  ctx.globalAlpha = w.opacity;
  ctx.strokeText(w.text, s[0], s[1]);
  ctx.fillStyle = w.colour;
  ctx.fillText(w.text, s[0], s[1]);
  self.drawn.push({
    key: w.key,
    text: w.text,
    colour: w.colour,
    opacity: w.opacity,
    x: s[0],
    y: s[1],
    px: FONT_PX * zoom * w.size,
  });
}

/**
 * Every word drawn where view's camera puts it now (scale: pixels a tile
 * at the point looked at), the floating ones as far up as they have got.
 */
Words.prototype.draw = function (view, scale, now) {
  var ctx = this.ctx,
    zoom = wordZoom(scale),
    self = this,
    i;

  for (i = this.floating.length - 1; i >= 0; i--)
    if (now - this.floating[i].at > FLOAT_MS) this.floating.splice(i, 1);

  this.drawn.length = 0;
  this.draws++;
  this.dirty = false;
  ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  if (this.labels.size === 0 && this.floating.length === 0) return;
  sized(this, 1, zoom);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "black";
  this.labels.forEach(function (l) {
    put(self, view, l, l.h, zoom);
  });
  for (i = 0; i < this.floating.length; i++) {
    var w = this.floating[i];

    put(this, view, w, w.h + (RISE * (now - w.at)) / 1000, zoom);
  }
  ctx.globalAlpha = 1;
};

/** How many there are: labels and floating, for tests. */
Words.prototype.count = function () {
  return this.labels.size + this.floating.length;
};

Words.prototype.dispose = function () {
  this.canvas.remove();
  this.labels.clear();
  this.floating = [];
};
