#!/usr/bin/env node
/**
 * Synthesizes a seamless weather_rain loop: warm brown-noise bed, soft pink air,
 * sparse bandpassed patter, and slow level swells. Writes sounds/weather_rain-1.wav;
 * run ffmpeg to produce the MP3 the game loads.
 */
const { writeFileSync } = require('fs');
const { join } = require('path');

const RATE = 44100;
const LOOP_SECONDS = 12;
const PAD_SECONDS = 0.55;
const OUT = join(__dirname, '..', 'sounds', 'weather_rain-1.wav');

let seed = 77103;
const rand = () => {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280 - 0.5;
};

function brownNoise(n) {
  const out = new Float32Array(n);
  let v = 0;
  const leak = 0.9965;
  for (let i = 0; i < n; i++) {
    v = leak * v + (1 - leak) * rand();
    out[i] = v;
  }
  return out;
}

function pinkNoise(n) {
  const out = new Float32Array(n);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rand();
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

function lowpass(signal, hz) {
  const out = new Float32Array(signal.length);
  const c = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let lp = 0;
  for (let i = 0; i < signal.length; i++) {
    lp += c * (signal[i] - lp);
    out[i] = lp;
  }
  return out;
}

function addLayer(target, layer, gain, offset = 0) {
  for (let i = 0; i < target.length; i++) {
    const j = i - offset;
    if (j >= 0 && j < layer.length) target[i] += layer[j] * gain;
  }
}

function rainPatter(len, base, limit) {
  const bed = new Float32Array(len);
  const dropsPerSec = 42;
  let t = 0;
  while (t < LOOP_SECONDS) {
    const i = base + Math.floor(t * RATE);
    const hit = 0.012 + Math.random() * 0.028;
    const hitLen = Math.floor(hit * RATE);
    const cutoff = 900 + Math.random() * 2200;
    const c = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
    let lp = 0;
    for (let k = 0; k < hitLen && i + k < limit; k++) {
      lp += c * (rand() - lp);
      const env = Math.exp(-k / (hitLen * 0.35));
      bed[i + k] += lp * env * (0.08 + Math.random() * 0.12);
    }
    t += 1 / dropsPerSec + Math.random() * 0.035;
  }
  return bed;
}

const loopLen = Math.floor(LOOP_SECONDS * RATE);
const padLen = Math.floor(PAD_SECONDS * RATE);
const n = padLen * 2 + loopLen;
const loopStart = padLen;
const loopEnd = loopStart + loopLen;
const core = new Float32Array(loopLen);

const brown = lowpass(brownNoise(loopLen), 420);
const pink = lowpass(pinkNoise(loopLen), 1800);
addLayer(core, brown, 0.42, 0);
addLayer(core, pink, 0.14, 0);
addLayer(core, rainPatter(loopLen, 0, loopLen), 1);

for (let i = 0; i < loopLen; i++) {
  const t = i / RATE;
  const swell = 0.82 + 0.18 * Math.sin(t * 0.19 * Math.PI * 2 + 1.3) * Math.sin(t * 0.071 * Math.PI * 2 + 0.4);
  core[i] *= swell;
}

let peak = 0;
for (let i = 0; i < loopLen; i++) peak = Math.max(peak, Math.abs(core[i]));
const norm = peak > 0 ? 0.92 / peak : 1;
for (let i = 0; i < loopLen; i++) core[i] *= norm;

// Crossfade the tail into the head so loopStart matches loopEnd (game loops on padded bounds).
const x = Math.floor(RATE * 0.45);
for (let i = 0; i < x; i++) {
  const w = i / x;
  core[i] = core[i] * w + core[loopLen - x + i] * (1 - w);
}

const mix = new Float32Array(n);
for (let i = 0; i < loopLen; i++) mix[loopStart + i] = core[i];
for (let i = 0; i < padLen; i++) {
  mix[i] = core[loopLen - padLen + i];
  mix[loopEnd + i] = core[i];
}

const pcm = Buffer.alloc(n * 2);
for (let i = 0; i < n; i++) {
  const s = Math.max(-1, Math.min(1, mix[i]));
  pcm.writeInt16LE(Math.round(s * 32767 * 0.98), i * 2);
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);
writeFileSync(OUT, Buffer.concat([header, pcm]));
console.log('Wrote', OUT, `(${(n / RATE).toFixed(2)}s, loop ${LOOP_SECONDS}s)`);
