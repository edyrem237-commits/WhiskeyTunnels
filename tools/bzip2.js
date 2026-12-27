// Small bzip2 decoder (buffer in, buffer out). Encoder is Python's bz2 via compress().
// Decoder is based on antimatter15/bzip2.js (micro-bunzip / MIT).
const { spawnSync } = require('child_process');

function bitsFrom(bytes) {
  let bit = 0,
    at = 0;
  const MASK = [0, 0x01, 0x03, 0x07, 0x0f, 0x1f, 0x3f, 0x7f, 0xff];
  return function bits(n) {
    let result = 0;
    while (n > 0) {
      const left = 8 - bit;
      if (n >= left) {
        result = (result << left) | (MASK[left] & bytes[at++]);
        bit = 0;
        n -= left;
      } else {
        result = (result << n) | ((bytes[at] & (MASK[n] << (8 - n - bit))) >> (8 - n - bit));
        bit += n;
        n = 0;
      }
    }
    return result >>> 0;
  };
}

function header(bits) {
  if (bits(24) !== 0x425a68) throw new Error('bzip2: no BZh magic');
  const i = bits(8) - 48;
  if (i < 1 || i > 9) throw new Error('bzip2: bad block size');
  return i;
}

function decompressBlock(bits, size) {
  const MAX_HUFCODE_BITS = 20;
  const MAX_SYMBOLS = 258;
  const SYMBOL_RUNA = 0;
  const SYMBOL_RUNB = 1;
  const GROUP_SIZE = 50;
  const bufsize = 100000 * size;

  let h = '';
  for (let i = 0; i < 6; i++) h += bits(8).toString(16).padStart(2, '0');
  if (h === '177245385090') return null;
  if (h !== '314159265359') throw new Error('bzip2: bad block magic ' + h);
  bits(32);
  if (bits(1)) throw new Error('bzip2: randomised blocks are not used');
  const origPtr = bits(24);
  if (origPtr > bufsize) throw new Error('bzip2: origPtr');

  const t0 = bits(16);
  const symToByte = new Uint8Array(256);
  let symTotal = 0;
  for (let i = 0; i < 16; i++) {
    if (t0 & (1 << (15 - i))) {
      const k = bits(16);
      for (let j = 0; j < 16; j++) {
        if (k & (1 << (15 - j))) symToByte[symTotal++] = 16 * i + j;
      }
    }
  }

  const groupCount = bits(3);
  if (groupCount < 2 || groupCount > 6) throw new Error('bzip2: groupCount');
  const nSelectors = bits(15);
  if (nSelectors === 0) throw new Error('bzip2: nSelectors');
  const mtfGroup = [];
  for (let i = 0; i < groupCount; i++) mtfGroup[i] = i;
  const selectors = new Uint8Array(nSelectors);
  for (let i = 0; i < nSelectors; i++) {
    let j = 0;
    while (bits(1)) {
      j++;
      if (j >= groupCount) throw new Error('bzip2: selector MTF');
    }
    const uc = mtfGroup[j];
    mtfGroup.splice(j, 1);
    mtfGroup.unshift(uc);
    selectors[i] = uc;
  }

  const nSym = symTotal + 2;
  const groups = [];
  for (let g = 0; g < groupCount; g++) {
    const length = new Uint8Array(MAX_SYMBOLS);
    let t = bits(5);
    for (let i = 0; i < nSym; i++) {
      for (;;) {
        if (t < 1 || t > MAX_HUFCODE_BITS) throw new Error('bzip2: huffman length');
        if (!bits(1)) break;
        t += bits(1) ? -1 : 1;
      }
      length[i] = t;
    }
    let minLen = length[0],
      maxLen = length[0];
    for (let i = 1; i < nSym; i++) {
      if (length[i] > maxLen) maxLen = length[i];
      else if (length[i] < minLen) minLen = length[i];
    }
    const permute = new Uint32Array(MAX_SYMBOLS);
    const limit = new Uint32Array(MAX_HUFCODE_BITS + 2);
    const base = new Uint32Array(MAX_HUFCODE_BITS + 2);
    const temp = new Uint32Array(MAX_HUFCODE_BITS + 2);
    let pp = 0;
    for (let i = minLen; i <= maxLen; i++) {
      for (let s = 0; s < nSym; s++) if (length[s] === i) permute[pp++] = s;
    }
    for (let i = 0; i < nSym; i++) temp[length[i]]++;
    pp = 0;
    let acc = 0;
    for (let i = minLen; i < maxLen; i++) {
      pp += temp[i];
      limit[i] = pp - 1;
      pp <<= 1;
      acc += temp[i];
      base[i + 1] = pp - acc;
    }
    limit[maxLen] = pp + temp[maxLen] - 1;
    base[minLen] = 0;
    groups[g] = { permute, limit, base, minLen, maxLen };
  }

  const byteCount = new Uint32Array(256);
  const mtfSymbol = new Uint8Array(256);
  for (let i = 0; i < 256; i++) mtfSymbol[i] = i;
  let runPos = 0,
    count = 0,
    groupLeft = 0,
    selector = 0,
    t = 0;
  const buf = new Uint32Array(bufsize);
  let huf = groups[0];
  while (true) {
    if (!groupLeft--) {
      groupLeft = GROUP_SIZE - 1;
      if (selector >= nSelectors) throw new Error('bzip2: selector overrun');
      huf = groups[selectors[selector++]];
    }
    let i = huf.minLen;
    let j = bits(i);
    while (j > huf.limit[i]) {
      i++;
      if (i > huf.maxLen) throw new Error('bzip2: huffman overrun');
      j = (j << 1) | bits(1);
    }
    j -= huf.base[i];
    if (j < 0 || j >= MAX_SYMBOLS) throw new Error('bzip2: symbol');
    const nextSym = huf.permute[j];
    if (nextSym === SYMBOL_RUNA || nextSym === SYMBOL_RUNB) {
      if (!runPos) {
        runPos = 1;
        t = 0;
      }
      t += nextSym === SYMBOL_RUNA ? runPos : 2 * runPos;
      runPos <<= 1;
      continue;
    }
    if (runPos) {
      runPos = 0;
      if (count + t >= bufsize) throw new Error('bzip2: run overflow');
      const uc = symToByte[mtfSymbol[0]];
      byteCount[uc] += t;
      while (t--) buf[count++] = uc;
    }
    if (nextSym > symTotal) break;
    if (count >= bufsize) throw new Error('bzip2: block overflow');
    i = nextSym - 1;
    const ucMtf = mtfSymbol[i];
    for (let k = i; k > 0; k--) mtfSymbol[k] = mtfSymbol[k - 1];
    mtfSymbol[0] = ucMtf;
    const uc = symToByte[ucMtf];
    byteCount[uc]++;
    buf[count++] = uc;
  }
  if (origPtr < 0 || origPtr >= count) throw new Error('bzip2: origPtr range');
  let j = 0;
  for (let i = 0; i < 256; i++) {
    const k = j + byteCount[i];
    byteCount[i] = j;
    j = k;
  }
  for (let i = 0; i < count; i++) {
    const uc = buf[i] & 0xff;
    buf[byteCount[uc]] |= i << 8;
    byteCount[uc]++;
  }
  let out = Buffer.alloc(Math.max(count * 2, 1024));
  let pos = count ? buf[origPtr] : 0;
  let current = pos & 0xff;
  pos >>>= 8;
  let run = -1;
  let left = count;
  let written = 0;
  while (left--) {
    const previous = current;
    pos = buf[pos];
    current = pos & 0xff;
    pos >>>= 8;
    let copies, outbyte;
    // run++ == 3 matches micro-bunzip: fourth repeat's next byte is the extra count.
    if (run++ === 3) {
      copies = current;
      outbyte = previous;
      current = -1;
    } else {
      copies = 1;
      outbyte = current;
    }
    while (copies--) {
      if (written >= out.length) {
        const bigger = Buffer.alloc(out.length * 2);
        out.copy(bigger);
        out = bigger;
      }
      out[written++] = outbyte;
    }
    if (current !== previous) run = 0;
  }
  return out.subarray(0, written);
}

function decode(bytes, destLen) {
  const bits = bitsFrom(bytes);
  const size = header(bits);
  const chunks = [];
  let total = 0;
  for (;;) {
    const chunk = decompressBlock(bits, size);
    if (!chunk) break;
    chunks.push(chunk);
    total += chunk.length;
    if (destLen && total >= destLen) break;
  }
  const out = Buffer.concat(chunks, total);
  if (destLen && out.length !== destLen) throw new Error(`bzip2: got ${out.length} bytes, want ${destLen}`);
  return destLen ? out.subarray(0, destLen) : out;
}

function compress(raw) {
  const r = spawnSync(
    'python3',
    ['-c', 'import sys,bz2; sys.stdout.buffer.write(bz2.compress(sys.stdin.buffer.read(),9))'],
    { input: raw, maxBuffer: 24 * 1024 * 1024 }
  );
  if (r.status !== 0) throw new Error('bz2 compress failed: ' + (r.stderr || Buffer.from('')).toString());
  return r.stdout;
}

module.exports = { decode, compress };
