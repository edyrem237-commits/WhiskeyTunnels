// Times Luau Pixels.bunzip vs Pixels.inflate on the same pixels, with and without --codegen.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const { decodeDeflate } = require('./roblox-pixels');

const ROOT = path.join(__dirname, '../roblox/game');
const DATA = path.join(ROOT, 'src/shared/data');
const OUT = path.join(ROOT, 'benchdata');

function loadSheet(n) {
  const meta = fs.readFileSync(path.join(DATA, `Sheet${n}.luau`), 'utf8');
  const w = +/width = (\d+)/.exec(meta)[1];
  const h = +/height = (\d+)/.exec(meta)[1];
  const parts = +/parts = (\d+)/.exec(meta)[1];
  let b64 = '';
  for (let k = 1; k <= parts; k++) {
    const t = fs.readFileSync(path.join(DATA, `Sheet${n}Part${k}.luau`), 'utf8');
    b64 += [...t.matchAll(/"([^"]+)"/g)].map(m => m[1]).join('');
  }
  const px = decodeDeflate(b64, w, h);
  const bz = Buffer.from(b64, 'base64');
  const def = zlib.deflateRawSync(px, { level: 9 });
  return { n, w, h, px, bz, def };
}

function writeLuau(name, text) {
  fs.writeFileSync(path.join(OUT, name + '.luau'), '--!strict\n' + text + '\n');
}

function chunk64(buf) {
  const t = buf.toString('base64');
  return t.match(/.{1,160000}/g) || [t];
}

function writeCodec(prefix, s, codec, packed) {
  const parts = chunk64(packed);
  const codecLit = codec ? `"${codec}"` : 'nil';
  writeLuau(prefix + s.n, `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length}, codec = ${codecLit} }`);
  parts.forEach((t, k) => {
    const lines = t.match(/.{1,4000}/g) || [t];
    writeLuau(prefix + s.n + 'Part' + (k + 1), `return table.concat({\n${lines.map(l => `\t"${l}",`).join('\n')}\n})`);
  });
}

const atlas = fs.readFileSync(path.join(DATA, 'Atlas.luau'), 'utf8');
const sheets = +/sheets = (\d+)/.exec(atlas)[1];
const core = +/coreSheets = (\d+)/.exec(atlas)[1];
console.log('loading', sheets, 'sheets, core', core);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const all = [];
for (let n = 1; n <= sheets; n++) {
  const s = loadSheet(n);
  writeCodec('Bz', s, 'bz', s.bz);
  writeCodec('Def', s, null, s.def);
  all.push(s);
  process.stdout.write(`  ${n}/${sheets} bz ${s.bz.length} def ${s.def.length}\n`);
}

const boot = all.filter(s => s.n <= core);
const rest = all.filter(s => s.n > core);
const sum = rows => rows.reduce((a, s) => a + s.px.length, 0);
console.log(
  'payload boot',
  (sum(boot) / 1e6).toFixed(1),
  'MB pixels; rest',
  (sum(rest) / 1e6).toFixed(1),
  'MB; bz',
  (all.reduce((a, s) => a + s.bz.length, 0) / 1e6).toFixed(2),
  'MB; def',
  (all.reduce((a, s) => a + s.def.length, 0) / 1e6).toFixed(2),
  'MB'
);

const lua = [
  '--!strict',
  'local Pixels = require("./src/shared/Pixels")',
  'local here = "./benchdata"',
  '',
  'local function unpack(prefix: string, n: number): (number, number)',
  '	local sheet: Pixels.Sheet = (require :: any)(here .. "/" .. prefix .. n)',
  '	local t0 = os.clock()',
  '	local px = Pixels.unpack(sheet, function(part: number)',
  '		return (require :: any)(here .. "/" .. prefix .. n .. "Part" .. part)',
  '	end)',
  '	local dt = os.clock() - t0',
  '	assert(buffer.len(px) == sheet.width * sheet.height * 4)',
  '	return dt, buffer.len(px)',
  'end',
  '',
  'local function run(prefix: string, fromN: number, toN: number): (number, number)',
  '	local t, bytes = 0.0, 0',
  '	for n = fromN, toN do',
  '		local dt, nb = unpack(prefix, n)',
  '		t += dt',
  '		bytes += nb',
  '	end',
  '	return t, bytes',
  'end',
  '',
  `local CORE, SHEETS = ${core}, ${sheets}`,
  'print("codec", "range", "ms", "MB", "MB/s")',
  'local function row(codec: string, range: string, t: number, bytes: number)',
  '	print(codec, range, string.format("%.1f", t * 1000), string.format("%.2f", bytes / 1e6), string.format("%.2f", bytes / 1e6 / t))',
  'end',
  'do local t, b = run("Bz", 1, CORE); row("bz", "boot1-" .. CORE, t, b) end',
  'do local t, b = run("Def", 1, CORE); row("def", "boot1-" .. CORE, t, b) end',
  'do local t, b = run("Bz", CORE + 1, SHEETS); row("bz", "play" .. (CORE + 1) .. "-" .. SHEETS, t, b) end',
  'do local t, b = run("Def", CORE + 1, SHEETS); row("def", "play" .. (CORE + 1) .. "-" .. SHEETS, t, b) end',
  'for _, n in { 1, 5, 40, 53, 61, 67 } do',
  '	local tb, bb = unpack("Bz", n)',
  '	local td, bd = unpack("Def", n)',
  '	row("bz", "s" .. n, tb, bb)',
  '	row("def", "s" .. n, td, bd)',
  'end',
  '',
].join('\n');
fs.writeFileSync(path.join(ROOT, 'bench-decode.luau'), lua);

function luau(codegen) {
  const args = codegen ? ['--codegen', 'bench-decode.luau'] : ['bench-decode.luau'];
  const r = spawnSync('luau', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 4e6, timeout: 600000 });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(r.status || 1);
  }
  return (r.stdout || '') + (r.stderr || '');
}

console.log('\n=== luau (no codegen) ===');
console.log(luau(false));
console.log('=== luau --codegen ===');
console.log(luau(true));
