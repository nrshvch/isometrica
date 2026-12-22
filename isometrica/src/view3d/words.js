/**
 * Words over the city on 3D, as DOM over the canvas placed by the view's
 * toScreen: labels that stay (a city's name) and words that float up and
 * fade (a cost, an error, income) - the floating a CSS animation, so a
 * still camera costs no script at all; placed again only when the camera
 * moved or a word came (View3D frame). See isometrica/docs/view.md.
 */

// how long a floating word lasts, ms; how far it rises, CSS px
var FLOAT_MS = 2000,
  RISE = 36,
  STYLE_ID = "view3d-words";

var OUT = new Float64Array(3);

function style() {
  if (document.getElementById(STYLE_ID)) return;

  var s = document.createElement("style");

  s.id = STYLE_ID;
  s.textContent =
    "@keyframes view3d-float{from{opacity:1;translate:0 0}" +
    "to{opacity:0;translate:0 -" +
    RISE +
    "px}}" +
    ".view3d-word{position:absolute;left:0;top:0;white-space:nowrap;" +
    "font:600 13px system-ui,sans-serif;color:#fff;pointer-events:none;" +
    "text-shadow:0 1px 2px rgba(0,0,0,.8);will-change:transform}" +
    // a tool's words over its selection: on a dark plate, to read on pale
    // roofs and snow, and stood clear of the handles under them
    ".view3d-word.plate{margin-top:-14px;padding:2px 8px;border-radius:7px;" +
    "background:rgba(16,20,26,.84);box-shadow:0 0 0 1px rgba(255,255,255,.14);" +
    "text-shadow:none}" +
    ".view3d-word.float{animation:view3d-float " +
    FLOAT_MS +
    "ms ease-out forwards}";
  document.head.appendChild(s);
}

/** @param parent {HTMLElement} the canvas's container */
export default function Words(parent) {
  style();
  this.layer = document.createElement("div");
  this.layer.style.cssText =
    "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  parent.appendChild(this.layer);
  // by key: {el, x, y, h}; and the floating ones, in the order they came
  this.labels = new Map();
  this.floating = [];
  this.dirty = false;
}

function make(self, text, colour, cls) {
  var el = document.createElement("div");

  el.className = "view3d-word" + (cls ? " " + cls : "");
  el.textContent = text;
  if (colour) el.style.color = colour;
  self.layer.appendChild(el);

  return el;
}

/**
 * A label that stays at x, y, h (tiles, steps) under key, until unlabel;
 * plate: on a dark plate (a tool's words).
 */
Words.prototype.label = function (key, x, y, h, text, plate) {
  var l = this.labels.get(key);

  if (l === undefined) {
    l = { el: make(this, text, null, plate ? "plate" : ""), x: x, y: y, h: h };
    this.labels.set(key, l);
  }
  l.el.textContent = text;
  l.x = x;
  l.y = y;
  l.h = h;
  this.dirty = true;
};

Words.prototype.unlabel = function (key) {
  var l = this.labels.get(key);

  if (l === undefined) return;
  l.el.remove();
  this.labels.delete(key);
};

/** Words that float up from x, y, h and are gone in FLOAT_MS. */
Words.prototype.say = function (x, y, h, text, colour) {
  var self = this,
    w = { el: make(this, text, colour, "float"), x: x, y: y, h: h };

  this.floating.push(w);
  w.el.addEventListener("animationend", function () {
    w.el.remove();
    self.floating.splice(self.floating.indexOf(w), 1);
  });
  this.dirty = true;
};

function put(view, w) {
  var s = view.toScreen(w.x, w.y, w.h, OUT),
    shown = s[2] > 0 && s[0] > -200 && s[0] < view.width + 200;

  w.el.style.display = shown ? "" : "none";
  if (shown)
    w.el.style.transform =
      "translate(" +
      Math.round(s[0]) +
      "px," +
      Math.round(s[1]) +
      "px) translate(-50%,-100%)";
}

/** Every word placed again where view's camera puts it now. */
Words.prototype.place = function (view) {
  this.labels.forEach(function (l) {
    put(view, l);
  });
  for (var i = 0; i < this.floating.length; i++) put(view, this.floating[i]);
  this.dirty = false;
};

/** How many there are: labels and floating, for tests. */
Words.prototype.count = function () {
  return this.labels.size + this.floating.length;
};

Words.prototype.dispose = function () {
  this.layer.remove();
  this.labels.clear();
  this.floating = [];
};
