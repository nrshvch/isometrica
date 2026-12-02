# Browsers and GPUs: facts that bite

<!-- as-of: 2026-11-30 | external -->

Gathered 2026-11-30 from the book (`book.md`, § refs to its README) and web
research (`research.md`). Marked: _measured_ (by the book, on its fixtures),
_sourced_ (a cited page), _inferred_ (not checked this session).

## Chromium

- Skia Ganesh merges convex fills itself, looking back ~10 ops; merged
  non-convex paths ~26× per fill; `closePath()` is O(N²) building multi-subpath
  paths (460× at 8k); `clearRect` ~190× cheaper than `fillRect` (Firefox:
  equal) - book §3.1, _measured_.
- Skia Graphite (default on Apple Silicon since July 2025) reorders opaque
  draws with a depth buffer; `globalAlpha < 1` or `rgba` fills lose it - book
  §3.3, _measured_.
- Headless Chrome falls back to SwiftShader; a real GPU needs headed, or
  `--enable-gpu --use-angle=vulkan --headless=new` on Linux - _sourced_
  (Chromium docs: using-gpu-hardware-in-headless-chrome). `--use-angle`, not
  `--use-gl`.
- `--disable-gpu-vsync --disable-frame-rate-limit`: unreliable in recent
  Chrome - _field-reported_ (Babylon forum).
- Energy Saver halves the refresh rate: dt from rAF timestamps, never assumed
  - _sourced_ (Chrome blog, memory-and-energy-saver-mode).
- Hidden tabs: no rAF, timers throttled heavily - _sourced_ (Chrome 88 timer
  throttling).
- A rAF asked for from a timer while the compositor is still awake (a
  refresh after a frame) runs at once, stamped with the refresh already
  gone; once it sleeps, at the next refresh - step 04, _measured_ (Chrome
  158, Windows, 60 Hz).
- On Windows a timer of 32 ms or more fires by the 15.6 ms system tick (7-9
  ms late seen), a shorter one to the ms - step 04, _measured_; Chromium's
  high-resolution timer threshold.
- `EXT_disjoint_timer_query_webgl2` on desktop - _sourced_ (caniuse).
  `measureUserAgentSpecificMemory` Chromium-only, needs cross-origin
  isolation.

## Firefox

- Canvas2d acceleration demotes per canvas, permanently (only a new element
  resets it); 10 profiled frames, miss ratio 0.66, fallback 0.3; any readback,
  `ctx.filter` or `difference` fails the frame - book §3.2, _measured_.
- Canvases under 128 px are never accelerated; at most 200 accelerated
  canvases a page; a 4 MB vertex buffer shared by all - book §3.2, _measured_.
  Matters for anything built from many small canvases.
- Thousands of small fills stay accelerated yet run 3.3-4.4× slower than
  software - book §6.17, _measured_.
- No `EXT_disjoint_timer_query_webgl2` (bug 1328882) - _sourced_.
- WebGPU: Windows 141, Apple Silicon 145 (all macOS 147), Linux Nightly only,
  Android behind a flag - _sourced_ (gpuweb implementation-status wiki,
  October 2026).

## Safari / WebKit

- CoreGraphics backend builds a new `CGPattern` per pattern fill (pattern
  sprites 108-169× `drawImage`); no demotion, no acceleration indicator;
  `<img>` its cheapest `drawImage` source - book §3.4, §4.13, _measured_.
- A background tab gets no rAF: a run hangs unless watched - book, _measured_.
- WebGPU in Safari 26 (macOS, iOS, iPadOS) - _sourced_.
- No WebGL timer queries - _inferred_.

## WebGL2 in general

- Each draw call costs more than native GL (validation, IPC to the GPU
  process): sort by program, texture, blend; VAOs - _sourced_ (Bugzilla
  1286265, Emscripten optimising-WebGL).
- `bufferData(null)` orphaning zero-fills in WebGL - not free; prefer one big
  preallocated buffer and `bufferSubData`; very large `bufferSubData` calls
  have stalled up to ~100 ms - _field-reported_ (webgl-dev-list). No
  persistent mapping in WebGL.
- Writing `gl_FragDepth` or using `discard` disables early-Z - _inferred_
  (standard GPU behaviour); one Adreno got slower with a careless depth
  pre-pass - _field-reported_ (Qualcomm forum).
- Texture arrays: no bleed, ≥256 layers, one size and format for all layers;
  atlases need gutters - _inferred_ / book §4.13.

## Tile-based (mobile) GPUs

- Clear or `invalidateFramebuffer` at the start of each pass, or the GPU
  loads the last frame from memory; don't bind a framebuffer only to
  invalidate it (harmful on Mali) - _sourced_ (Meta, Arm "Mali performance 2",
  Bugzilla 1694788).
- 2D on tilers: opaque cores front-to-back with depth writes, then
  transparent edges back-to-front with depth test only - _sourced_ (Arm "Mali
  performance 7").
- `desynchronized` WebGL needs `preserveDrawingBuffer`, costly on tilers -
  _sourced_ (Chrome blog, desynchronized).

## WebGPU vs WebGL2

- Available almost everywhere by late 2026 (above), but three.js measured its
  WebGPU renderer at ~2× the per-draw CPU of WebGL on many meshes -
  _field-reported_. Render bundles cut submission CPU (23.7 → 15.9 ms on
  8,000 meshes, three.js PR 28347) and nothing when GPU-bound.
- Compute culling with indirect draws pays from ~100k instances - _inferred_.
