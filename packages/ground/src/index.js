/**
 * The ground in three axes: what is kept of it, shaped, dug and heaped in it.
 * No mesher is loaded by it - that is ground/mesh - and no core, view or three
 * is known here: it is handed what it needs.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
export { ball, box, slab } from "./shapes.js";
export { DUG, STEP, TOP, middleOf } from "./spans.js";
export { DIG, FILL, Ground, HEAP } from "./store.js";
