#!/usr/bin/env node
/**
 * Labeled FoW previews from dump-fow.luau (actual Vision.compute, not Studio).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const outDir = process.argv[2] || '/opt/cursor/artifacts';

function luauBin() {
  const candidates = [
    'luau',
    path.join(process.env.HOME || '', '.rokit/bin/luau'),
    '/home/ubuntu/.rokit/bin/luau',
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch {
      /* next */
    }
  }
  return execFileSync('bash', ['-lc', 'ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1'], {
    encoding: 'utf8',
  }).trim();
}

const dump = execFileSync(luauBin(), ['--codegen', 'dump-fow.luau'], {
  cwd: path.join(root, 'roblox/game'),
  encoding: 'utf8',
  maxBuffer: 2e6,
});

const cases = [];
let cur = null;
for (const line of dump.split('\n')) {
  const parts = line.trim().split(/\s+/);
  if (parts[0] === 'CASE' && parts[1]) {
    cur = { tag: parts[1], rows: [], range: '' };
    cases.push(cur);
  } else if (parts[0] === 'RANGE' && cur) {
    cur.range = parts.slice(1).join(' / ');
  } else if (parts[0] === 'END') {
    cur = null;
  } else if (cur && /^[.#]+$/.test(line.trim())) {
    cur.rows.push(line.trim());
  }
}
if (!cases.length) {
  throw new Error('dump-fow produced no CASE blocks');
}
const meta = {};
for (const line of dump.split('\n')) {
  const parts = line.trim().split(/\s+/);
  if (parts[0] === 'WINDOW' || parts[0] === 'STRIPS' || parts[0] === 'COVER_VIS' || parts[0] === 'COVER_HIDE') {
    meta[parts[0]] = parts[1];
  }
}
console.log(
  `fog window ${meta.WINDOW || '?'} tiles → ${meta.STRIPS || '?'} strips; vis cover ${meta.COVER_VIS} hide ${meta.COVER_HIDE}`
);

const titles = {
  day: 'Day — near circle + facing cone (east)',
  night: 'Night, no torch — vision shrinks',
  torch: 'Night + torch — circle widens, cone returns',
};
const captions = {
  day: 'Playable vis tiles stay fully clear. Lighting haze is behind the iso camera, not this overlay.',
  night: 'Unseen tiles are black. Enemies and HP bars hide unless the tile is vis.',
  torch: 'Key 3 / belt slot 3 toggles the torch. Not captured in Roblox Studio.',
};

function svgFor(c) {
  const cell = 8;
  const h = c.rows.length;
  const w = c.rows[0].length;
  const pad = 48;
  const title = titles[c.tag] || c.tag;
  const cap = captions[c.tag] || '';
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w * cell + 24}" height="${h * cell + pad + 36}" font-family="Georgia, serif">`,
    `<rect width="100%" height="100%" fill="#0c0e14"/>`,
    `<text x="12" y="22" fill="#f0ede4" font-size="15">${title}</text>`,
    `<text x="12" y="38" fill="#9aa08c" font-size="11">near/ahead ${c.range} · # vis  ·  . dark  ·  facing +x (right)  ·  not Studio</text>`,
  ];
  c.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const vis = row[x] === '#';
      const fill = vis ? '#c5cbb0' : '#040610';
      parts.push(
        `<rect x="${12 + x * cell}" y="${pad + y * cell}" width="${cell - 1}" height="${cell - 1}" fill="${fill}"/>`
      );
    }
  });
  parts.push(`<text x="12" y="${pad + h * cell + 22}" fill="#b8b4a8" font-size="11">${cap}</text>`);
  parts.push('</svg>');
  return parts.join('\n');
}

fs.mkdirSync(outDir, { recursive: true });
const files = [];
for (const c of cases) {
  const name = `fow-${c.tag}-not-studio.svg`;
  const dest = path.join(outDir, name);
  fs.writeFileSync(dest, svgFor(c));
  files.push(dest);
}

const side = cases
  .map(c => {
    const cell = 5;
    const h = c.rows.length;
    const w = c.rows[0].length;
    const gw = w * cell;
    const gh = h * cell;
    let g = `<g>`,
      x = 0;
    return { c, cell, w, h, gw, gh, g };
  })
  .map((info, i) => {
    const { c, cell, w, h, gw, gh } = info;
    const ox = 16 + i * (gw + 28);
    const oy = 56;
    const bits = [`<g transform="translate(${ox},${oy})">`];
    bits.push(`<text x="0" y="-12" fill="#f0ede4" font-size="13">${titles[c.tag] || c.tag}</text>`);
    c.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        bits.push(
          `<rect x="${x * cell}" y="${y * cell}" width="${cell - 0.5}" height="${cell - 0.5}" fill="${row[x] === '#' ? '#c5cbb0' : '#040610'}"/>`
        );
      }
    });
    bits.push('</g>');
    return { bits: bits.join('\n'), gw, gh };
  });

const totalW = 16 + side.length * (side[0].gw + 28);
const totalH = 56 + side[0].gh + 48;
const composite = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" font-family="Georgia, serif">`,
  `<rect width="100%" height="100%" fill="#12141a"/>`,
  `<text x="16" y="28" fill="#f0ede4" font-size="16">Spirit Tunnels FoW — from Vision.compute (not Roblox Studio)</text>`,
  side.map(s => s.bits).join('\n'),
  `<text x="16" y="${totalH - 16}" fill="#9aa08c" font-size="12">Bright = vis (playable). Black = unexplored. Lighting haze stays behind the isometric camera.</text>`,
  `</svg>`,
].join('\n');
const combo = path.join(outDir, 'fow-side-by-side-not-studio.svg');
fs.writeFileSync(combo, composite);
files.push(combo);
console.log(files.join('\n'));
