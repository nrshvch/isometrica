/**
 * The 3D view's gestures on its canvas: a drag pans (and is the Input's
 * drag), a right or shift drag turns and tilts, the wheel zooms; two
 * fingers pinch to zoom, twist to turn and move up or down together to
 * tilt (together: what both go the same way - a twist or a pinch, the
 * fingers going opposite ways, tilts nothing); a tap is the Input's click (two quick taps, doubleTap); a drag
 * the Input's dragStart answers true to is its alone, the camera still but
 * at the canvas's edge, where it moves on under the drag. The camera
 * is the view's (view3d.js), the rest goes to the Input it was handed.
 * See packages/isometrica-view/docs/view.md (Deliberately not in the contract).
 */

// how far a pointer goes before it drags, CSS px: mouse, finger; and two
// taps closer in time and place than these are a double tap
var DRAG_MOUSE = 6,
  DRAG_TOUCH = 10,
  DOUBLE_MS = 300,
  DOUBLE_PX = 24,
  // a drag the Input holds (a selection moved or pulled) brought within
  // EDGE px of the canvas's edge moves the camera on under it, EDGE_SPEED
  // px a second at the very edge (2D's client/areaselector edgePan)
  EDGE = 36,
  EDGE_SPEED = 420;

/**
 * @param element {HTMLElement} the canvas
 * @param camera {{pan(dx, dy), turn(dx, dy), pinchStart(),
 *   pinch(scale, dyaw, tilt), zoom(factor)}} the view's camera moves, in
 *   CSS px and degrees; pinch's tilt is from where pinchStart found it
 * @param input {function(): ?Object} the Input now (contract setInput)
 * @returns {function(): void} stops listening
 */
export default function gestures(element, camera, input) {
  // pointers down: id, x, y - two at most
  var ids = [-1, -1],
    xs = [0, 0],
    ys = [0, 0],
    down = 0,
    startX = 0,
    startY = 0,
    dragging = false,
    turning = false,
    touch = false,
    // two fingers: the last distance and angle, and where each came down
    span = 0,
    angle = 0,
    fromY = [0, 0],
    // the Input took this drag (its dragStart said true): no pan
    held = false,
    lastTap = -1e9,
    tapX = 0,
    tapY = 0;

  // the held drag at the canvas's edge: the camera moved on a frame at a
  // time, the drag told again where the finger is over the new ground
  var edging = 0,
    edgeAt = 0;

  function edgeWay(v, size) {
    return v < EDGE
      ? (v - EDGE) / EDGE
      : v > size - EDGE
        ? (v - size + EDGE) / EDGE
        : 0;
  }

  function edge(now) {
    edging = 0;
    if (!held || down !== 1) return;

    var wx = Math.max(-1, Math.min(1, edgeWay(xs[0], element.clientWidth))),
      wy = Math.max(-1, Math.min(1, edgeWay(ys[0], element.clientHeight)));

    if (wx === 0 && wy === 0) return;

    var dt = Math.min(0.1, Math.max(0, (now - edgeAt) / 1000));

    edgeAt = now;
    camera.pan(-wx * EDGE_SPEED * dt, -wy * EDGE_SPEED * dt);
    call("drag", xs[0], ys[0], 0, 0);
    edging = requestAnimationFrame(edge);
  }

  function edgeStart() {
    if (edging !== 0) return;
    edgeAt = performance.now();
    edging = requestAnimationFrame(edge);
  }

  function call(name, a, b, c, d) {
    var i = input();

    if (i !== null && typeof i[name] === "function") return i[name](a, b, c, d);
  }

  function slot(id) {
    return ids[0] === id ? 0 : ids[1] === id ? 1 : -1;
  }

  function two() {
    var dx = xs[1] - xs[0],
      dy = ys[1] - ys[0];

    span = Math.sqrt(dx * dx + dy * dy) || 1;
    angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  // how far up or down the two fingers have gone together since they came
  // down, px: the less of the two where they go the same way, nothing
  // where they do not (a twist, a pinch)
  function together() {
    var a = ys[0] - fromY[0],
      b = ys[1] - fromY[1];

    return a * b <= 0 ? 0 : a > 0 ? Math.min(a, b) : Math.max(a, b);
  }

  function onDown(e) {
    var s = ids[0] === -1 ? 0 : ids[1] === -1 ? 1 : -1;

    if (s < 0) return;
    ids[s] = e.pointerId;
    xs[s] = e.offsetX;
    ys[s] = e.offsetY;
    down++;
    element.setPointerCapture(e.pointerId);
    if (down === 1) {
      startX = e.offsetX;
      startY = e.offsetY;
      dragging = false;
      touch = e.pointerType === "touch";
      turning = e.button === 2 || e.shiftKey;
    } else {
      // a second finger: no tap, no drag of the first going on
      if (dragging && !turning) call("dragEnd", xs[0], ys[0]);
      held = false;
      dragging = true;
      turning = false;
      two();
      fromY[0] = ys[0];
      fromY[1] = ys[1];
      camera.pinchStart();
    }
  }

  function onMove(e) {
    var s = slot(e.pointerId);

    call("move", e.offsetX, e.offsetY);
    if (s < 0) return;

    var dx = e.offsetX - xs[s],
      dy = e.offsetY - ys[s];

    xs[s] = e.offsetX;
    ys[s] = e.offsetY;

    if (down === 2) {
      var wasSpan = span,
        wasAngle = angle,
        turn;

      two();
      turn = angle - wasAngle;
      if (turn > 180) turn -= 360;
      if (turn < -180) turn += 360;
      // the ground round with the fingers (Orbit#swing: as seen, clockwise)
      camera.pinch(span / wasSpan, turn, together() * 0.3);
      return;
    }

    if (!dragging) {
      var mx = e.offsetX - startX,
        my = e.offsetY - startY;

      if (Math.sqrt(mx * mx + my * my) <= (touch ? DRAG_TOUCH : DRAG_MOUSE))
        return;
      dragging = true;
      // all of the way since it came down, none of it lost
      dx = mx;
      dy = my;
      held = !turning && call("dragStart", startX, startY) === true;
    }

    if (turning) camera.turn(dx, dy);
    else {
      if (!held) camera.pan(dx, dy);
      if (call("drag", e.offsetX, e.offsetY, dx, dy) !== false && held)
        edgeStart();
    }
  }

  function onUp(e) {
    var s = slot(e.pointerId);

    if (s < 0) return;
    ids[s] = -1;
    down--;
    if (down > 0) {
      // one finger left: it starts a fresh drag where it is
      var o = 1 - s;

      ids[0] = ids[o];
      xs[0] = xs[o];
      ys[0] = ys[o];
      ids[1] = -1;
      startX = xs[0];
      startY = ys[0];
      dragging = true;
      held = false;
      return;
    }
    if (dragging) {
      if (!turning) call("dragEnd", e.offsetX, e.offsetY);
      held = false;
      return;
    }

    var now = performance.now(),
      tx = e.offsetX - tapX,
      ty = e.offsetY - tapY;

    if (
      touch &&
      now - lastTap <= DOUBLE_MS &&
      Math.sqrt(tx * tx + ty * ty) <= DOUBLE_PX
    ) {
      lastTap = -1e9;
      call("doubleTap", e.offsetX, e.offsetY);
    } else {
      lastTap = now;
      tapX = e.offsetX;
      tapY = e.offsetY;
      call("click", e.offsetX, e.offsetY);
    }
  }

  function onWheel(e) {
    e.preventDefault();
    camera.zoom(Math.exp(e.deltaY * 0.001));
  }

  function onMenu(e) {
    e.preventDefault();
  }

  element.addEventListener("pointerdown", onDown);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onUp);
  element.addEventListener("pointercancel", onUp);
  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("contextmenu", onMenu);

  return function () {
    cancelAnimationFrame(edging);
    element.removeEventListener("pointerdown", onDown);
    element.removeEventListener("pointermove", onMove);
    element.removeEventListener("pointerup", onUp);
    element.removeEventListener("pointercancel", onUp);
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("contextmenu", onMenu);
  };
}
