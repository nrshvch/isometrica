/**
 * The ground in three axes: what is kept of it, dug and heaped in it, and its
 * mesh. No core, no view, no three in it: it is handed what it needs.
 * See packages/isometrica/docs/view.md (The ground in three axes).
 */
export { DIG, FILL, Ground, HEAP } from "./store.js";
export { ball, box, slab } from "./shapes.js";
export { STEP } from "./spans.js";
export { broken } from "./field.js";
export { crownAt, meshOf } from "./mesh.js";
export { daylight } from "./light.js";
