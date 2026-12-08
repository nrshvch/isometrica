/**
 * The grid a picture is painted on (catalog createPainter, a request's
 * scale): at 1 a pixel a pixel of the picture as describe() has it; at 0.5
 * the same model projected onto a picture half as big - its pixel i's middle
 * at (i + 0.5) / scale of the full picture's pixels, less phase (0 or 1: the
 * grid a full pixel further left, or up, for a part put together at an odd
 * place - client/cachedsprite). Skill generators, Painting at a scale.
 */
var scale = 1,
  phaseX_ = 0,
  phaseY_ = 0;

export function setScale(s, px, py) {
  scale = s || 1;
  phaseX_ = px || 0;
  phaseY_ = py || 0;
}

export function getScale() {
  return scale;
}

//how far left, and up, of the full picture's the grid starts
export function phaseX() {
  return phaseX_;
}

export function phaseY() {
  return phaseY_;
}

//how many pixels across, and down, a picture n of the full one's is
export function sizeX(n) {
  return Math.ceil((n + phaseX_) * scale);
}

export function sizeY(n) {
  return Math.ceil((n + phaseY_) * scale);
}

//where the middle of pixel i across, and down, is in the full picture's
export function atX(i) {
  return (i + 0.5) / scale - phaseX_;
}

export function atY(j) {
  return (j + 0.5) / scale - phaseY_;
}

//what a painter caches per grid is cached under this
export function key() {
  return scale === 1 ? "" : scale + ":" + phaseX_ + phaseY_;
}
