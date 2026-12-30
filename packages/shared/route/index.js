/**
 * Ways over a graph of numbered nodes known only through callbacks: the
 * cheapest from one node to another (A*), and - where no way is known - the
 * next node to try toward a goal, for whatever finds its way as it goes.
 *
 *   var r = Router();
 *   r.find(start, end, graph, out) -> out: start..end; empty for no way
 *   r.toward(at, end, graph, avoid) -> the next node to try, or -1
 *
 * graph: {next(node, out) -> out: the nodes a step on from node; cost(a, b):
 * more than 0; h(node, end): never more than the cost left; limit: how many
 * nodes a search looks at, at most (Infinity if left out)}. Nodes are
 * numbers 0 .. 2^52. Nothing is allocated per node but in the router's own
 * tables, which it keeps between searches.
 */
import { Heap, NumMap } from "../typed/index.js";

export function Router(capacity) {
  var size = Math.max(capacity || 256, 16),
    heap = Heap(size),
    g = NumMap(size),
    parent = NumMap(size),
    done = NumMap(size),
    steps = [];

  /**
   * The cheapest way from start to end, both in it - just start when they
   * are the same; out emptied when there is none within graph.limit.
   */
  function find(start, end, graph, out) {
    var limit = graph.limit === undefined ? Infinity : graph.limit,
      looked = 0;

    out.length = 0;
    if (start === end) {
      out.push(start);
      return out;
    }

    heap.clear();
    g.clear();
    parent.clear();
    done.clear();
    g.set(start, 0);
    heap.push(graph.h(start, end), start);

    while (heap.size > 0 && looked < limit) {
      var node = heap.pop();

      if (done.has(node)) continue;
      done.set(node, 1);
      looked++;

      if (node === end) {
        for (var at = end; at !== start; at = parent.get(at)) out.push(at);
        out.push(start);
        out.reverse();
        return out;
      }

      var base = g.get(node);

      steps.length = 0;
      graph.next(node, steps);

      for (var i = 0; i < steps.length; i++) {
        var to = steps[i];

        if (done.has(to)) continue;

        var cost = base + graph.cost(node, to);

        if (cost < g.get(to, Infinity)) {
          g.set(to, cost);
          parent.set(to, node);
          heap.push(cost + graph.h(to, end), to);
        }
      }
    }

    return out;
  }

  /**
   * Where to go next from at, not knowing a way to end: the node a step on
   * nearest it by graph.h, not one of avoid (a Set, or anything with has -
   * where it has been, what it found shut); -1 when every way on is.
   */
  function toward(at, end, graph, avoid) {
    var best = -1,
      most = Infinity;

    steps.length = 0;
    graph.next(at, steps);

    for (var i = 0; i < steps.length; i++) {
      var to = steps[i];

      if (avoid && avoid.has(to)) continue;

      var d = graph.h(to, end);

      if (d < most) {
        most = d;
        best = to;
      }
    }

    return best;
  }

  return { find: find, toward: toward };
}
