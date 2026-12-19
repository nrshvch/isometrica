# 03-census - what is kept, what is split, what is 2D only

Phase: P1 Model: mid - reading and counting, no design Branch:
claude/beautiful-pasteur-4f8cho

## Question

Where exactly does the seam between the kept world and the replaced 2D view
run, file by file - and which events cross it? Facts for `04-contract`;
no code changes.

## Read first

- `.claude/skills/go3d/SKILL.md` §2; `isometrica/go3d/INVENTORY.md`;
  `isometrica/go3d/ROADMAP.md` P1; `isometrica/CLAUDE.md` (the map).
- Files are large: grep imports and exports, read heads and ranges.

## Do

Write `isometrica/go3d/knowledge/seam.md` (as-of header; tables, terse):

1. Every file of `isometrica/src/client` (and `components/`,
   `gameObjects/`, `pathfinding/`, `audio/` as groups where uniform): size,
   one of **kept** (no screen, sprite or engine-render dependency),
   **split** (name the kept half and the 2D half, by function or line
   range), **2D** - with the evidence (what it imports from the engine,
   sprites, View, RenderLayer, Lighting).
2. Every file of `engine/engine`: kept / 2D, and who imports it.
3. What city-sim asks of the client and engine: every import and every call
   on `client.*`, `root.*`, the camera, `tileAt`, selectors, highlights -
   grouped into candidate contract methods, with file:line.
4. What the world (core, host, mirror) tells the client: how a building or
   road change, a car, a fire, the clock reach the views today.
5. The events census: every use of `events` / `on` / `once` / `emit` /
   `dispatch` and of `reactive-property` in `isometrica/src` and `city-sim/src` -
   counted per event name, who emits, who listens, how often it fires
   (per frame, per tick, per player action), whether it crosses the seam.
   List every `once` caller (the facade's `once` fires every time: say
   which callers would break if it were fixed).
6. Terragen: what `isometrica/src/terragen` and `client/groundahead.js`
   hand the client, and what in them is 2D-bound.
7. Open questions for the contract's designer, at most ten.

## Done means

`seam.md` exists, every `client/` file is in it, counts come from commands
(say which). Under 300 lines.

## Don't

- Change any code. Another agent is editing `shared/mesh`, `engine/three`,
  `isometrica/lab/3d`, `isometrica/tools/go3d`: ignore those in progress.
- Fetch, merge, commit or push.

## Report

`isometrica/go3d/steps/03-census/REPORT.md`, under 40 lines: the totals
(kept / split / 2D by files and KB), the five findings that most shape the
contract, the open questions.
