/**
 * A small file of a picture of numbers - bytes, a few channels a pixel -
 * lossless: every channel apart, the first `smooth` of them each byte less
 * what its neighbours say it should be (left + under - under left; the rest
 * are kinds of things, which say nothing), deflated by the platform. Exact
 * on every browser, as a picture read back through a canvas is not.
 *
 *   var bytes = await pack(data, width, channels, smooth);   // Uint8Array
 *   var data = await unpack(bytes, width, channels, smooth); // as it was
 */
export function filter(data, width, channels, smooth) {
  var n = data.length / channels,
    out = new Uint8Array(data.length);

  for (var c = 0; c < channels; c++)
    for (var k = 0; k < n; k++) {
      if (c >= smooth) {
        out[c * n + k] = data[k * channels + c];
        continue;
      }

      var i = k % width,
        o = k * channels + c,
        left = i > 0 ? data[o - channels] : 0,
        under = k >= width ? data[o - width * channels] : 0,
        corner = i > 0 && k >= width ? data[o - (width + 1) * channels] : 0;

      out[c * n + k] = data[o] - (left + under - corner);
    }

  return out;
}

export function unfilter(bytes, width, channels, smooth) {
  var n = bytes.length / channels,
    rows = n / width,
    row = width * channels,
    out = new Uint8Array(bytes.length);

  for (var c = 0; c < channels; c++) {
    var from = c * n;

    if (c >= smooth) {
      for (var k = 0; k < n; k++) out[k * channels + c] = bytes[from++];
      continue;
    }

    for (var j = 0; j < rows; j++) {
      // the sum of the row so far is what left - corner comes to
      var sum = 0,
        o = j * row + c;

      for (var i = 0; i < width; i++, o += channels) {
        sum += bytes[from++];
        out[o] = sum + (j > 0 ? out[o - row] : 0);
      }
    }
  }

  return out;
}

async function through(bytes, stream) {
  var body = new Response(bytes).body.pipeThrough(stream);

  return new Uint8Array(await new Response(body).arrayBuffer());
}

export function pack(data, width, channels, smooth) {
  return through(
    filter(data, width, channels, smooth),
    new CompressionStream("deflate-raw"),
  );
}

export async function unpack(bytes, width, channels, smooth) {
  return unfilter(
    await through(bytes, new DecompressionStream("deflate-raw")),
    width,
    channels,
    smooth,
  );
}
