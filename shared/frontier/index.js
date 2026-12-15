/**
 * A frontier to grow from: candidates numbered 0..n, each offered with a
 * score, the best taken first - its score plus a seeded Gumbel draw times
 * a temperature, so taking the best is drawing in proportion to
 * exp(score / temperature) (0: always the best). Offering a candidate again
 * replaces it; dropping it makes its old entry stale, skipped when taken.
 *
 *   var f = Frontier(n, random.next, 0.5);
 *   f.offer(id, score); f.drop(id); f.has(id); f.score(id);
 *   f.take() -> the id drawn, no longer offered; -1 when none is
 *   f.size -> how many are offered
 */
import { Heap } from "../typed/index.js";

export function Frontier(n, next, temperature) {
  var heap = Heap(Math.max(16, n)),
    version = new Float64Array(n),
    scores = new Float64Array(n),
    live = new Uint8Array(n),
    count = 0,
    t = temperature || 0;

  //a standard Gumbel draw: -log(-log(u)), u in (0, 1)
  function gumbel() {
    var u = next();

    if (u <= 0) u = 1e-12;
    else if (u >= 1) u = 1 - 1e-12;

    return -Math.log(-Math.log(u));
  }

  function drop(id) {
    if (live[id] === 0) return;

    live[id] = 0;
    version[id]++;
    count--;
  }

  function offer(id, score) {
    drop(id);

    live[id] = 1;
    scores[id] = score;
    count++;
    //the heap is least first: the key negated; the value the id and the
    //version it was offered at, to tell a stale entry by
    heap.push(-(score + (t > 0 ? t * gumbel() : 0)), version[id] * n + id);
  }

  function take() {
    while (heap.size > 0) {
      var value = heap.pop(),
        id = value % n,
        v = (value - id) / n;

      if (live[id] === 1 && version[id] === v) {
        drop(id);
        return id;
      }
    }

    return -1;
  }

  function clear() {
    for (var id = 0; id < n; id++) if (live[id] === 1) drop(id);
    heap.clear();
  }

  return {
    get size() {
      return count;
    },
    offer: offer,
    drop: drop,
    take: take,
    clear: clear,
    has: function (id) {
      return live[id] === 1;
    },
    score: function (id) {
      return live[id] === 1 ? scores[id] : -Infinity;
    },
  };
}
