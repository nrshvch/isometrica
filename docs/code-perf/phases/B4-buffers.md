# B4 - buffers made, kept and held

**Why.** Old collections (5-21 ms) come every 2-6 s while ground streams
and free 1-4 MB of a 20 MB heap each: by typed arrays made and dropped, not
by bytes of objects - at rest, a 1 MB `Float32Array` made and dropped a
frame gives two in 20 s where there were none (REVIEW.md, 1; that the
streamed ones are the same is consistent, not proven). And the page holds
144 MB of typed arrays with a small town in sight: 35 MB of geometry three
keeps after it is uploaded, 26.5 MB the chunks kept (`shared/lru`), 12.6 MB
the shadow's fields, 25 MB terragen's world (again on the worker), 12.4 MB
the writers' working room - a weak device's memory.

**To do.** A chunk's buffers pooled and handed back to the worker, not made
anew; the copy on the processor let go after upload where nothing rewrites
it (three's `onUpload`); working room with a cap (rule 2); the world's
fields once (B3). Measured by T1's bytes of typed arrays made a frame and
MB held.

**Done when.** No old collection while panning over ground that is there,
and the MB held down, both in the ledger.
