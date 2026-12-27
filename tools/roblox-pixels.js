// Pixels as raw DEFLATE of red, green, blue, alpha, in base64, the form the Roblox scripts unpack.
// The old palette-run form is still decoded so a comparison can read sheets written before this change.
const zlib = require('zlib');
const bzip2 = require('./bzip2');

/** `px` holds w by h pixels of red, green, blue, alpha. Rarer colours take the nearest of the `colours` most common. */
function runs(px, w, h, colours) {
  const near = v => Math.min(255, Math.round(v / 10) * 10);
  const keys = [];
  const tally = new Map();
  for (let i = 0; i < w * h * 4; i += 4) {
    const a = px[i + 3] < 40 ? 0 : px[i + 3] < 180 ? 110 : 255;
    const key = a ? ((near(px[i]) << 16) | (near(px[i + 1]) << 8) | near(px[i + 2])) * 256 + a : 0;
    keys.push(key);
    tally.set(key, (tally.get(key) || 0) + 1);
  }
  const split = k => [Math.floor(k / 2 ** 24) & 255, Math.floor(k / 65536) & 255, Math.floor(k / 256) & 255, k % 256];
  const palette = [...tally].sort((a, b) => b[1] - a[1]).slice(0, colours).map(e => split(e[0])); // prettier-ignore
  const nearest = new Map();
  const out = [];
  for (const key of keys) {
    let c = nearest.get(key);
    if (c === undefined) {
      const want = split(key < 0 ? key + 2 ** 32 : key);
      const off = palette.map(p => p.reduce((sum, v, k) => sum + (v - want[k]) ** 2 * (k === 3 ? 9 : 1), 0));
      nearest.set(key, (c = off.indexOf(Math.min(...off))));
    }
    if (out.length && out[out.length - 2] === c && out[out.length - 1] < 255) out[out.length - 1]++;
    else out.push(c, 1);
  }
  return { palette: palette.flat(), text: Buffer.from(out).toString('base64') };
}

/** Lossless: original colours and alpha, compressed with raw DEFLATE (faster to unpack in Luau than bzip2). */
function deflate(px, w, h) {
  const bytes = w * h * 4;
  const raw =
    px instanceof Uint8Array ? Buffer.from(px.buffer, px.byteOffset, bytes) : Buffer.from(px).subarray(0, bytes);
  return { text: zlib.deflateRawSync(raw, { level: 9 }).toString('base64') };
}

function decode64(text) {
  return Buffer.from(text, 'base64');
}

/** Unpack a palette-run sheet (the old export). */
function decodeRuns(palette, text, w, h) {
  const packed = decode64(text);
  const out = Buffer.alloc(w * h * 4);
  let at = 0,
    half = false,
    color = 0;
  for (let i = 0; i < packed.length; i++) {
    const b = packed[i];
    if (half) {
      for (let n = 0; n < b && at < out.length; n++, at += 4) {
        out[at] = color & 255;
        out[at + 1] = (color >> 8) & 255;
        out[at + 2] = (color >> 16) & 255;
        out[at + 3] = (color >> 24) & 255;
      }
    } else {
      const p = b * 4;
      color = palette[p] + palette[p + 1] * 256 + palette[p + 2] * 65536 + palette[p + 3] * 16777216;
    }
    half = !half;
  }
  return out;
}

function decodeDeflate(text, w, h) {
  const packed = decode64(text);
  if (packed[0] === 0x42 && packed[1] === 0x5a && packed[2] === 0x68) {
    return bzip2.decode(packed, w * h * 4);
  }
  return zlib.inflateRawSync(packed, { maxOutputLength: w * h * 4 });
}

module.exports = { runs, deflate, decodeRuns, decodeDeflate, decode64 };
