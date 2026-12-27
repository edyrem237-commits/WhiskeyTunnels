// Pixels as palette numbers in runs (colour, length) in base64, the form the Roblox scripts unpack.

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
module.exports = { runs };
