# Techniques: gain, trap, source

<!-- as-of: 2026-11-30 | external -->

From the web research of 2026-11-30 and the book. Each: what it is, the gain
claimed (and where), the trap, the status here. Status: _sourced_ (claimed by
the cited page), _measured_ (by the book), _inferred_ (general knowledge, not
checked this session). Nothing here is measured on this engine yet - the
LEDGER is where that happens.

## Doing nothing

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| Draw only when something changed (dirty flag) | the biggest power lever: idle → ~0 | a missed invalidation shows a stale frame | _inferred_ |
| Wake only when a frame is due (timer to the next due frame, then rAF) instead of rAF at the display rate | 2-5× fewer wakeups at a 30 fps cap | timer jitter in frame pacing | _inferred_ |
| dt from rAF timestamps | correct under Energy Saver's halved refresh | - | _sourced_: developer.chrome.com/blog/memory-and-energy-saver-mode |
| Pause on `visibilitychange` | no work hidden | timers still throttled, not stopped | _sourced_: developer.chrome.com/blog/timer-throttling-in-chrome-88 |
| Fewer pixels: dpr / render scale (dpr 2 → 1.5 is 44% fewer) | ∝ pixels for every screen pass | softer picture | _inferred_ |
| `powerPreference: 'low-power'` | integrated GPU on dual-GPU laptops | may be slower | _inferred_ |

## Sprites on WebGL2

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| Instancing: one quad + per-instance attributes | ~4× less upload than 4 vertices a sprite | filling the typed array on the CPU, not the transfer, is usually the cost | _sourced_: gamedev.net 680342 |
| One preallocated buffer + `bufferSubData` on dirty ranges | upload ∝ change | huge `bufferSubData` stalls reported (~100 ms) | _field-reported_: groups.google.com/g/webgl-dev-list |
| Orphaning with `bufferData(null)` | native GL trick | zero-fills in WebGL - not free | _sourced_: webgl-dev-list |
| Sort draws by program → texture → blend; VAOs | fewer validations and IPC | - | _sourced_: Bugzilla 1286265; emscripten.org/docs/optimizing/Optimizing-WebGL.html |
| Texture arrays instead of atlases | no bleeding, one bind | same size and format per layer | _inferred_ |
| UBO for per-frame constants (std140) | small | alignment rules | _inferred_ |
| Opaque cores front-to-back with depth, then transparent edges | early-Z cuts overdraw | `discard`/`gl_FragDepth` defeat early-Z; Adreno regression when done wrong | _sourced_: Arm Mali performance 7; Qualcomm forum |
| `invalidateFramebuffer` / clear at pass start | no tile reload on mobile | binding only to invalidate hurts on Mali | _sourced_: developers.meta.com loads-stores-passes; Arm Mali performance 2 |
| Half-float attributes | half the vertex bandwidth | precision | _inferred_ |
| Premultiplied alpha (`premultiplyAlpha: 'premultiply'`, blend ONE, ONE_MINUS_SRC_ALPHA) | no dark fringes, correct filtering when minified | every source must agree | _inferred_ |

## JavaScript and the CPU

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| Every field in the constructor, fixed order (monomorphic) | inline caches hit | subclassing and late fields break it | _sourced_: v8.dev/docs/hidden-classes; web.dev/articles/speed-v8 |
| Struct of arrays in typed arrays (Float32 for storage) | half the memory of doubles, cache-friendly loops | friendliness of the API: needs views | _sourced_ (same) |
| Small integers (SMIs), homogeneous arrays | no boxing | - | _sourced_ (same) |
| Pools, no closures in hot paths | no GC pauses | pool leaks | _inferred_ |
| Radix or counting sort on packed `Uint32` keys | 65k items well under 1 ms | key width | _measured_: book §1.3 |
| `TypedArray.prototype.sort()` without a comparator | native, no calls | - | _inferred_ |
| WASM SIMD for bulk transforms | pays from ~100k items | a second implementation to keep | _inferred_ |

## Threads

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| OffscreenCanvas + `transferControlToOffscreen`: render in a worker | main thread free for input | not less total work; input forwarded by hand | _sourced_: web.dev/articles/offscreen-canvas |
| SharedArrayBuffer + Atomics: the simulation in a worker | no copies, parallel | needs COOP/COEP (breaks embeds lacking CORP); `Atomics.wait` not on the main thread (`waitAsync`) | _inferred_ |
| Ping-pong two transferred typed arrays a frame (no SAB) | works without isolation | structured clone of anything else is O(size) and allocates | _inferred_ |
| `ImageBitmap` handed from a worker | decoding and composing off the main thread | upload still on the GPU thread | _inferred_; book §6.18 for why bitmaps |

## Larger structures

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| Spatial grid / implicit quadtree for culling and picking | cost ∝ visible cells, not loaded objects | moving objects re-bucketed | _inferred_; designed in `engine/docs/world.md` |
| Static content kept in GPU buffers, dynamic apart | upload ∝ moving things | free lists, fragmentation | _inferred_; `world.md` |
| Retained screen with dirty regions (scissor) | fragment work ∝ changed area while the camera is still | full-screen effects (lighting, weather) force full redraws unless rate-limited | _inferred_ |
| Impostors / cached chunk renders for far zoom | far zoom costs ∝ screen | memory (cheap), invalidation, pop between levels | _inferred_ |
| Mipmaps or generated LOD pictures for minified sprites | correct look and less bandwidth at screen resolution | crispness of pixel art | _inferred_ |
| WebGPU render bundles | 23.7 → 15.9 ms submission on 8,000 meshes | nothing when GPU-bound; state reset around a bundle | _sourced_: github.com/mrdoob/three.js/pull/28347; bugs.webkit.org 274992 |

## Measuring and power

| technique | gain | trap | source / status |
| --------- | ---- | ---- | --------------- |
| `EXT_disjoint_timer_query_webgl2` | GPU ms per pass | Chrome only; async; check disjoint | _sourced_: caniuse; Bugzilla 1328882 |
| WebGPU `timestamp-query` | GPU ms | 100 µs quantisation in Chrome without the dev flag | _sourced_: developer.chrome.com/blog/new-in-webgpu-120 |
| Perfetto / `--enable-gpu-benchmarking` | GPU-process detail | heavy to automate | _inferred_ |
| macOS `powermetrics --samplers tasks --show-process-gpu` | per-process energy | needs sudo | _sourced_: firefox-source-docs.mozilla.org/performance/power_profiling_overview.html |
| Intel RAPL (`mach power`, `/sys/class/powercap`) | package energy | machine-wide | _sourced_ (same); jhancock532.github.io notes |
