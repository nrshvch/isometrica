// The GPU's time, where the browser can tell it (GLCore timer): one
// TIME_ELAPSED query open at a time, tagged by whoever started it; the
// results come back frames later, in the order asked for.

/**
 * @param gl {WebGL2RenderingContext}
 */
function GPUTimer(gl) {
  this.gl = gl;
  //EXT_disjoint_timer_query_webgl2, null where there is none
  this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  //whether a query is open (start)
  this.open = false;
  //the queries waiting to come back, the tag each was started with, and
  //the ones come back, to be used again
  this.pending = [];
  this.tags = [];
  this.spare = [];
  //whether an interrupted query's time is read too (poll)
  this.readDisjoint = false;
}

var p = GPUTimer.prototype;

//what the GPU does from here on timed under tag (a number), the query
//open before closed
p.start = function (tag) {
  var gl = this.gl,
    q;

  this.stop();
  q = this.spare.length > 0 ? this.spare.pop() : gl.createQuery();
  gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
  this.pending.push(q);
  this.tags.push(tag);
  this.open = true;
};

//the query open, if any, closed
p.stop = function () {
  if (this.open) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
  this.open = false;
};

/**
 * Takes in what has come back, in the order started: fn(self, tag, ns,
 * disjoint) for each - disjoint if the GPU was interrupted meanwhile, its
 * time not to be trusted (and not read, ns -1, unless readDisjoint).
 * Returns whether it was.
 */
p.poll = function (fn, self) {
  var gl = this.gl,
    done = 0,
    disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT),
    q;

  while (done < this.pending.length) {
    q = this.pending[done];

    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;

    fn(
      self,
      this.tags[done],
      disjoint && !this.readDisjoint
        ? -1
        : gl.getQueryParameter(q, gl.QUERY_RESULT),
      disjoint,
    );
    this.spare.push(q);
    done++;
  }

  if (done > 0) {
    this.pending.splice(0, done);
    this.tags.splice(0, done);
  }

  return disjoint;
};

export default GPUTimer;
