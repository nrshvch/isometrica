// A stream of instances (GLCore stream): floats each, in one Float32Array
// grown by doubling, uploaded to its buffer as a range and drawn through
// vertex arrays laid out as the plug-in declares.

/**
 * @param core {GLCore}
 * @param floats {number} an instance's
 * @param capacity {number} instances there is room for, to start with
 */
function InstanceStream(core, floats, capacity) {
  this.core = core;
  this.floats = floats;
  this.buffer = core.gl.createBuffer();
  this.data = new Float32Array(floats * capacity);
  //instances kept so far (keep)
  this.count = 0;
}

var p = InstanceStream.prototype;

//where the next instance's floats start in data - room made for it
p.next = function () {
  var n = this.floats;

  if ((this.count + 1) * n > this.data.length) {
    var more = new Float32Array(Math.max(this.data.length * 2, n));

    more.set(this.data);
    this.data = more;
  }

  return this.count * n;
};

//the instance just filled in at next is kept
p.keep = function () {
  this.count++;
};

//n instances from from into the buffer, re-specified (STREAM_DRAW) - of
//data, or of another array of the same layout
p.upload = function (from, n, data) {
  var gl = this.core.gl;

  gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    data || this.data,
    gl.STREAM_DRAW,
    from * this.floats,
    n * this.floats,
  );
};

/**
 * A vertex array of prog drawing this stream: the quad's corners (stride
 * bytes apart, GLCore quad), then a step an instance each of layout's
 * attributes, [name, floats, byte offset], in that order. Left bound.
 */
p.vao = function (prog, layout, stride) {
  var core = this.core,
    gl = core.gl,
    vao = gl.createVertexArray(),
    bytes = this.floats * 4;

  gl.bindVertexArray(vao);
  core.attribute(prog, "corner", core.quad(), 2, stride, 0, 0);
  for (var i = 0; i < layout.length; i++)
    core.attribute(
      prog,
      layout[i][0],
      this.buffer,
      layout[i][1],
      bytes,
      layout[i][2],
      1,
    );

  return vao;
};

export default InstanceStream;
