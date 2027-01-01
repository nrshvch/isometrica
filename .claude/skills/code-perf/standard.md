# The standard: how code is written here, and why

What the processor and the collector are spared, by how the code is written.
The model is the owner's `Canvas2dRenderer.js` (sub3d): every buffer made once
and grown when it is too small, results written where the caller says, no
function made inside a function, whole numbers by bit operations, a loop left
as early as it can be. It is a model, not the limit.

Nothing here is about what is drawn: no asset, level of detail, frame rate or
resolution is touched in its name, and a change made for it draws the same
pixels (`npm run test:same3d`).

## Why

- **Garbage is paid for later, all at once.** What a frame allocates is
  collected in a pause - a fraction of a millisecond for the young, ten and
  more for the old - that lands in some other frame. A frame that allocates
  nothing is never stopped for it.
- **A burst is a freeze.** 12 MB made in one call (a farm's house painted
  anew to ask for its pens, every 700 ms, till `a2b4b9f`) is a frame lost
  whatever the mean says.
- **The compiler is helped by plain code.** V8 makes fast code of a function
  that sees the same shapes and the same kinds of number every time, is small
  enough to be put inline, and has no closure to make. What it cannot put
  inline it calls with its numbers boxed: a fraction passed to a function, or
  returned by one, is 12 bytes of heap unless both ends are compiled as one.
- **Memory next to memory.** A typed array read in order is in the cache; a
  list of objects is a pointer followed for each.

## Three kinds of code

How often a function runs says what it may do. Say which it is when writing
it; mark the first kind.

|          | runs                                                                                                         | may allocate                                                       | is                                     |
| -------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------- |
| **hot**  | every frame, every tick, or once for each of many (a car, an animal, a tile of a chunk, a vertex, a message) | nothing                                                            | marked `@hot`, held by lint            |
| **warm** | once for a chunk built, a model first seen, a gesture's event, a tick's own work done once                   | a fixed few objects a call - never some for each item it goes over | written by the rules below, not marked |
| **cold** | once a session or at a click: loading, generating a city, a screen opened, tools, tests                      | what reads best                                                    | written to be read                     |

A cold function called from a hot one is either not cold or is behind a
test that is seldom true - and says so (`// cold: <why>`).

## The rules for hot code

1. **Nothing is made.** No object or array literal, no `new`, no function or
   arrow inside, no string put together, no spread or rest, no `arguments`,
   no array handed back by a method (`map`, `filter`, `slice`, `concat`,
   `Object.keys`, `split`...), no `for...of` / `for...in`, no
   `JSON.stringify`.
2. **Memory is made once and grown.** What a function works in is made at
   the module's or the object's start, at a guessed size; when it is too
   small it is made again larger (doubled) and the old copied over, and never
   made smaller. The growing is the one place `new` stands, under
   `// alloc: <why>`.
3. **Results go where the caller says.** A function that gives more than one
   number writes them into an array it was handed (`out`), or into the
   module's scratch, and gives back nothing or a count - never a fresh pair.
   `view.getCamera(CAM)`, `terrain.tileCorners(tile, CORNERS)`.
4. **Data is columns, not objects.** What many things share is a typed array
   a field, indexed by the thing (`shared/typed` Store, `shared/records`);
   the loop goes over the columns. An object or a class is a view of one row,
   made where it is seldom needed. `isometrica/src/traffic/cars.js` is the
   model.
5. **A count and a stamp, not a clearing.** A list is emptied by setting its
   count to 0; a set of "seen this time" is a column of stamps held against
   the time's number - neither is filled with zeros nor made anew.
6. **Keys are numbers.** A tile is `(y << 16) ^ x`, a pair of small numbers
   one number; never `x + "," + y`. A Map or Set is asked by whole numbers
   (a fraction as a key is boxed to be looked up).
7. **Whole numbers by bits.** `| 0`, `>> n`, `<< n`, `& mask`, `>>> 0`
   where the value is a whole number in range; flags as bits of one number
   (`mask &= code`), a test of many at once as one `&`.
8. **Out early.** What rules most cases out is tested first and leaves
   (`continue`, `return`); the costly test is last.
9. **One shape.** An object of a kind has the same fields, set in the same
   order in its constructor, and a field keeps its kind (never a number
   here, `null` or a string there; a fraction column is a `Float64Array`,
   not a list that is sometimes whole numbers). A function is called with the
   same kinds of thing every time.
10. **Loops by index.** `for (var i = 0; i < n; i++)`, the length and the
    arrays it reads taken into locals before it. A Map's or Set's
    `forEach` with a function made once at the module's level is allowed
    (what it is told goes through the module: see `walled` in
    `view3d/view3d.js`); made in place, it is a function a call.
11. **Fractions across a call.** Where a hot function hands fractions to
    another that is not put inline (it shows as a function's own bytes in
    `test:alloc3d`), they go through a `Float64Array` of the module's, as
    `AT` in `view3d/view3d.js`. Only where measured: it costs the reading.
12. **Nothing kept that thrashes.** A cache has room for what is asked of it
    in turn, or is not a cache: what is read every frame is kept for good,
    by key (`pensOf` in `shared/gen/houses.js`).

Warm code keeps rules 2-6 and 12 for what it does **for each item**: one
writer, one set of scratch arrays a build, none a tile. Cold code keeps 9
and 12.

## How it looks

The repository's own style, which the standard keeps (the scan finds no
exception worth the name: 8163 `var`, no `let` or `const`; 1117 prototype
methods, 3 classes):

- `var`, declared at the function's head or where first set; function
  declarations and `Name.prototype.method = function`; no classes, no arrow
  functions in `packages/` (`ground`'s and `terragen`'s 79 are to go as their
  files are worked on).
- Scratch at the module's level is named in capitals and says what it holds:
  `var CORNERS = [0, 0, 0, 0]`, `var AT = new Float64Array(3)`.
- A parameter written into is `out` (or `out<What>`), last but for options.
- A function that gives back a count and writes the rest says so in its
  comment.

```js
// not this: a pair made a call, a string made to look it up
function edge(road, dir) {
  return [SIDE_OF[dir[0] + "," + dir[1]], road.width / 2];
}

// this: whole numbers in, a number out, the rest where the caller says
// @hot every frame, a car
function edge(road, dx, dy, out) {
  out[0] = SIDE[(dy + 1) * 3 + dx + 1];
  out[1] = road.width * 0.5;
}
```

## The marks, and what holds them

- `@hot <when>` at the start of a line of the comment over a function: lint
  rule `hot/no-alloc` (`tools/eslint/hot.mjs`, tests `npm run
test:lint-rules`) fails on anything of rule 1 inside it, and on a call to a
  function of the same file that is not marked too.
- `// alloc: <why>` over a statement: it allocates and is meant to (the
  growing of rule 2, a thing's first time). `// cold: <why>` over a
  statement: the call in it is seldom made. Both say why in words, and are
  read at review: a waiver with no reason is a finding.
- A mark with no function under it fails lint.
- What lint cannot see - a call into another file, a method of another
  object, a fraction boxed - is seen by measuring: `npm run test:alloc3d`
  (bytes a frame by who allocated, the collections and their pauses;
  `-- --check` against its budget).
- New hot code is marked when written. Old code is marked as its phase
  reaches it (`docs/code-perf/STATE.md`): a mark is put on a function only
  once it passes.

## What is not ours

three.js allocates about 19 KB a frame of its own in `render` (uniforms
copied, a `for...of` a program in `countLightProbeGrids`, the render lists'
sort). It is left: three is not patched. What made it more - the shadow
pass looking its depth program up again at every switch between plain and
instanced meshes, 9 KB a frame - was ours to stop (`engine/three`
`InstancePool`: a depth material of its own by kind).
