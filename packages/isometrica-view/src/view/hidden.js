/**
 * The tap that puts the overlays away (2D's client/serviceman
 * toggleLabels): a tap on nothing, with nothing looked at and no tool up,
 * hides the words over the buildings, the cities' names, the grid and the
 * city's border - the town on its own, for a picture - and they come back
 * with the next such tap, a tap on a building, a tool starting, or a press
 * on anything of the page that is not the world. Moving about - dragging,
 * zooming, turning - brings nothing back. Not saved. The state and its
 * rules; who draws what listens (on).
 */
export default function Hidden() {
  this.hidden = false;
  // for good (2D's quiet: a game where the city is only the scene)
  this.forGood = false;
  this.listeners = [];
}

function set(self, hidden) {
  if (self.hidden === hidden) return;
  self.hidden = hidden;
  for (var i = 0; i < self.listeners.length; i++) self.listeners[i](hidden);
}

/** fn(hidden) told on every change; returns what stops it. */
Hidden.prototype.on = function (fn) {
  var list = this.listeners;

  list.push(fn);

  return function () {
    var i = list.indexOf(fn);

    if (i >= 0) list.splice(i, 1);
  };
};

/** Back, unless hidden for good. */
Hidden.prototype.show = function () {
  if (!this.forGood) set(this, false);
};

/**
 * A tap on the world. onSomething: it landed on what there is something
 * to show for (a building, a city's name); looking: a building was looked
 * at when it came; busy: a tool owns the world (the tap is the tool's).
 */
Hidden.prototype.tap = function (onSomething, looking, busy) {
  if (busy || this.forGood) return;
  if (onSomething) set(this, false);
  else if (!looking) set(this, !this.hidden);
};

/** A tool took the world over (busy) or let it go. */
Hidden.prototype.busy = function (busy) {
  if (busy) this.show();
};

/** A press on anything of the page that is not the world. */
Hidden.prototype.press = function () {
  this.show();
};

/** Hidden for good. */
Hidden.prototype.quiet = function () {
  set(this, true);
  this.forGood = true;
};
