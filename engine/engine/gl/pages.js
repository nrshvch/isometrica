// The pages pictures are drawn from: the layers of one TEXTURE_2D_ARRAY,
// NEAREST, size by size, grown as more are needed (GLCore pages).

/**
 * @param core {GLCore}
 * @param size {number} how big a page is
 * @param max {number} and how many there can be
 */
function TexturePages(core, size, max) {
  this.gl = core.gl;
  this.size = size;
  this.max = max;
  //the texture, and how many pages it has room for
  this.texture = null;
  this.depth = 0;
}

var p = TexturePages.prototype;

/**
 * Makes room for at least n pages, keeping what is on those there are.
 */
p.grow = function (n) {
  var gl = this.gl,
    size = this.size,
    depth = Math.min(this.max, Math.max(n, this.depth * 2, 4)),
    old = this.texture,
    pages = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, pages);
  //LINEAR for MEAN's bilinear (smoothOut); every other read is texelFetch,
  //which no filter touches
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, size, size, depth);

  //what was on the old pages, onto the new ones, page by page - each by way
  //of a picture of its own, not a layer (held): copied straight from one
  //layer to another, some phones' GPUs (Adreno: glCopyTexSubImage3D reads
  //the first layer, whichever is asked for) put the first page onto every
  //other, and what was on those was drawn as pieces of whatever is on the
  //first. Blitted into it from its layer, copied out of it onto the new
  //one - the way round that WebRender found to work there
  if (old !== null) {
    var read = gl.createFramebuffer(),
      through = gl.createFramebuffer(),
      held = gl.createRenderbuffer(),
      drawing = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);

    gl.bindRenderbuffer(gl.RENDERBUFFER, held);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, through);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      held,
    );

    for (var i = 0; i < this.depth; i++) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
      gl.framebufferTextureLayer(
        gl.READ_FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        old,
        0,
        i,
      );
      gl.blitFramebuffer(
        0,
        0,
        size,
        size,
        0,
        0,
        size,
        size,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST,
      );
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, through);
      gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 0, 0, size, size);
    }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawing);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.deleteFramebuffer(read);
    gl.deleteFramebuffer(through);
    gl.deleteRenderbuffer(held);
    gl.deleteTexture(old);
  }

  this.texture = pages;
  this.depth = depth;
};

/**
 * A picture, w by h, into its slot at x, y on page: its pixels, not
 * premultiplied. The pages grow to take it.
 */
p.upload = function (page, x, y, w, h, pixels) {
  var gl = this.gl;

  if (page >= this.depth) this.grow(page + 1);

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texSubImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    x,
    y,
    page,
    w,
    h,
    1,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels,
  );
};

//the pages into texture unit 0, as prog's sampler "pages" (a pass's
//uniforms)
p.use = function (core, prog) {
  var gl = this.gl;

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
  gl.uniform1i(core.uniform(prog, "pages"), 0);
};

export default TexturePages;
