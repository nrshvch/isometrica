# 09 - the engine's WebGL2 core: adopt

Part 0 caught up the notes (`740e4d3`), Part 1 built `engine/gl/` with glview
on it (`3fa90fd`), Part 2 made the passes tables and moved `GLCanvas`
(`e965670`). The move is pure: every count, hash and fingerprint is equal.

| scene        | config                  | axis                   | before    | after             | Δ   |
| ------------ | ----------------------- | ---------------------- | --------- | ----------------- | --- |
| all 33       | base, flags, all (99)   | GL counts, hashes      | `740e4d3` | equal             | 0   |
| all 33       | base                    | B/frame                | baseline  | same (±7 B)       | 0   |
| glview calls | scripted frames         | 5857 GL calls          | Part 0    | same multiset     | 0   |
| fingerprint  | defaults / all off      | quads, picks, grid     | old build | IDENTICAL, both   | 0   |

- Core API:
  - `GLCore(GLCore.context(canvas, attrs))`: `program`, `uniform`,
    `attribute`, `bind`, `quad`, `texture2d`, `size`, `attach`,
    `depthStencil`, `drawBuffers`.
  - `pages(size, max)`, `stream(floats, n)` (`next`, `keep`, `upload`,
    `vao`), `timer()`.
  - `frame`: `fit`, `present`, `sizeScreen`, `clip`.
  - `GLCore.pass({...})` and `draw(pass, n)`.
  - `GLCore.Canvas(core, litTail, outputs)`, `GLCore.shaders`.
- Still isometrica's: the G-buffer, all of its shaders as whole strings
  (`OVERLAY_LIT` too), the targets, the pass tables and their uniforms,
  light and weather, begin's clears and `readHeights`. These are the
  world's look, and keeping them whole lets the branches' shader hunks
  apply.
  - `turner.js` is left as it is: its own context, no shared objects,
    pages or streams.
- Refs moved:
  - glview's context, timer, helpers, pages, stream, VAOs, present and
    geometry, and lighting's `unitOf`, all to `gl/*.js`.
  - The batch, stamp, particles and xray to `setPasses`
    (`glview:1384-1447`) and `draw` (`glcore.js:297-332`).
  - `client/glcanvas.js` to `gl/glcanvas.js`; the notes re-pointed.
- Drawbacks met: `trusting-sagan`'s `add()` hunk grows the buffer that
  `InstanceStream.next` now owns, so it needs a hand rebase. The branches'
  other conflicts predate this step.
- Surprises:
  - xray's VAO bind now precedes its depth state: the only reordering,
    with the same calls.
  - glsink keeps its own present, clears and lit pass, because its hashes
    lock their order.
  - U ran 0.58-0.91× on every scene. With equal calls that is the
    machine's state, so it is not claimed.
- Knowledge that no longer holds: the brief's "caches state and skips
  redundant calls" would change `switch` and the counts, so `draw` caches
  nothing.
- GPU questions: confirm with `perf:gpu -- --quick --no-push`:
  - `GPUTimer.poll` (QUERY_RESULT_AVAILABLE, GPU_DISJOINT_EXT).
  - `TexturePages.grow` (blitFramebuffer, copyTexSubImage3D).
  - The SHARP/SHRINK present.
- Next: B11 (the passes' depth state) or B5 (the stream kept on the GPU);
  a state cache in `draw` as its own measured step.
