// Generated Roblox data must be valid Luau literals (no JavaScript `undefined`).
//   node tools/check-roblox-data.js
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DIR = path.join(__dirname, '../roblox/game/src/shared/data');
const BAD = /\bundefined\b/;
let errors = 0;

for (const name of fs.readdirSync(DIR)) {
  if (!name.endsWith('.luau')) continue;
  const text = fs.readFileSync(path.join(DIR, name), 'utf8');
  if (BAD.test(text)) {
    console.error('ERROR roblox/game/src/shared/data/' + name + ' contains undeclared identifier `undefined`');
    errors += 1;
  }
}

const GAME = path.join(__dirname, '../roblox/game');
function readSrc(rel) {
  return fs.readFileSync(path.join(GAME, rel), 'utf8');
}
function mustNotRequireGame(rel) {
  const text = readSrc(rel);
  if (/\brequire\s*\(\s*["']\.\/Game["']\s*\)/.test(text) || /\brequire\s*\(\s*Shared\.Game\s*\)/.test(text)) {
    console.error('ERROR ' + rel + ' must not require Game (client must not compile the sim)');
    errors += 1;
  }
}
function walkLuau(relDir, skip) {
  const abs = path.join(GAME, relDir);
  for (const name of fs.readdirSync(abs)) {
    const rel = relDir + '/' + name;
    const full = path.join(abs, name);
    if (fs.statSync(full).isDirectory()) {
      walkLuau(rel, skip);
    } else if (name.endsWith('.luau') && !skip.has(name)) {
      mustNotRequireGame(rel);
    }
  }
}
walkLuau('src/client', new Set());
walkLuau('src/shared', new Set(['Game.luau']));

const client = readSrc('src/client/init.client.luau');
if (/\bbootFail\b/.test(client) || /\bBoot\.start\b/.test(client) || /\bfunction need\b/.test(client)) {
  console.error('ERROR init.client.luau must use the 3452920 load path, not Boot.start/need/bootFail');
  errors += 1;
}
if (!/follow\(0\)[\s\S]*Hud\.loading\("Loading"\)[\s\S]*pcall\(Panels\.load/.test(client)) {
  console.error('ERROR init.client.luau must follow(0) then Hud.loading then pcall(Panels.load)');
  errors += 1;
}
if (
  !/InputEnded:Connect\(function\(input\)[\s\S]{0,1500}?hold\(what, false\)[\s\S]{0,800}?end\)\nUserInputService\.WindowFocusReleased/.test(
    client
  )
) {
  console.error('ERROR init.client.luau InputEnded:Connect must close with end) — a bare end fails compile');
  errors += 1;
}
const playStart = readSrc('src/shared/PlayStart.luau');
if (!/\bCLIENT_SAFE\b/.test(playStart)) {
  console.error('ERROR PlayStart.luau must export CLIENT_SAFE');
  errors += 1;
}

// Roblox and the luau CLI share a 200-local-register limit per function
// (0612e53c blew init.client.luau by adding the 200th chunk local).
// -O2 is Studio's live compile. Every client and server script is compiled
// so a register overflow fails this check instead of the published client.
function compileLuau(rel, expectRoblox) {
  const r = spawnSync('luau', ['-O2', '--codegen', rel], { encoding: 'utf8', cwd: GAME, maxBuffer: 8e6 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (
    /Expected '\)'/.test(out) ||
    /Malformed/.test(out) ||
    /Out of (local )?registers/i.test(out) ||
    /too many local/i.test(out) ||
    /SyntaxError/i.test(out)
  ) {
    console.error('ERROR ' + rel + ' failed to compile (Roblox 200-register limit):\n' + out.slice(0, 600));
    errors += 1;
    return;
  }
  if (expectRoblox && !/GetService|attempt to index nil/.test(out)) {
    console.error('ERROR ' + rel + ' unexpected luau result:\n' + out.slice(0, 600));
    errors += 1;
  }
}
function compileTree(relDir, skip, skipData) {
  const abs = path.join(GAME, relDir);
  if (!fs.existsSync(abs)) {
    console.error('ERROR missing ' + relDir);
    errors += 1;
    return 0;
  }
  let n = 0;
  for (const name of fs.readdirSync(abs)) {
    const rel = relDir + '/' + name;
    const full = path.join(abs, name);
    if (fs.statSync(full).isDirectory()) {
      n += compileTree(rel, skip, skipData);
    } else if (name.endsWith('.luau') && !skip.has(rel) && !(skipData && rel.includes('/data/'))) {
      const entry = rel === 'src/client/init.client.luau' || rel === 'src/server/init.server.luau';
      compileLuau(rel, entry);
      n += 1;
    }
  }
  return n;
}
const clientN = compileTree('src/client', new Set(), false);
const serverN = compileTree('src/server', new Set(), false);
compileTree('src/shared', new Set(), true);
if (clientN < 1 || serverN < 1) {
  console.error('ERROR expected client and server scripts to compile, got client=' + clientN + ' server=' + serverN);
  errors += 1;
}

function grab(src, re, label) {
  const m = src.match(re);
  if (!m) {
    console.error('ERROR ' + label + ' not found');
    errors += 1;
    return null;
  }
  return m.slice(1).map(Number);
}
// The web code keeps fallbacks, and data/defaults.json `abilities` overrides them.
const fallbackAxe = grab(
  fs.readFileSync(path.join(__dirname, '../js/44-abilities.js'), 'utf8'),
  /throwingAxe:\s*Object\.assign\(\{\s*cooldown:\s*([\d.]+),\s*range:\s*([\d.]+),\s*speed:\s*([\d.]+),\s*damage:\s*([\d.]+)\s*\}/,
  'js/44-abilities.js ABIL.throwingAxe'
);
const setAxe = (require('../data/defaults.json').abilities || {}).throwingAxe || {};
const webAxe = fallbackAxe && ['cooldown', 'range', 'speed', 'damage'].map((k, n) => setAxe[k] ?? fallbackAxe[n]);
const numText = fs.readFileSync(path.join(DIR, 'Numbers.luau'), 'utf8');
const numAxe = grab(
  numText,
  /throwingAxe = \{\s*cooldown = ([\d.]+),\s*range = ([\d.]+),\s*speed = ([\d.]+),\s*damage = ([\d.]+),/,
  'Numbers.luau companions.throwingAxe'
);
if (webAxe && numAxe && webAxe.join() !== numAxe.join()) {
  console.error('ERROR throwingAxe drifted: web ' + webAxe.join(',') + ' Numbers ' + numAxe.join(','));
  errors += 1;
}
const companionSrc = readSrc('src/shared/Companion.luau');
if (/AXE = \{\s*cooldown = 8/.test(companionSrc)) {
  console.error('ERROR Companion.luau still has a hand-typed throwingAxe table; use Numbers.companions.throwingAxe');
  errors += 1;
}
if (!/C :: any\)\.throwingAxe/.test(companionSrc) && !/C\.throwingAxe/.test(companionSrc)) {
  console.error('ERROR Companion.luau must read throwingAxe from Numbers.companions');
  errors += 1;
}
const distM = numText.match(/aiDist = \{([\s\S]*?)\n\t\t\},/);
if (!distM) {
  console.error('ERROR Numbers.luau companions.aiDist missing (from data/defaults.json alternateStats.aiDist)');
  errors += 1;
} else {
  const want = { carpenter: 'close', bowman: 'mid', nun: 'far', mage_musketeer: 'far', glyph_engineer: 'far' };
  for (const [id, d] of Object.entries(want)) {
    const re = new RegExp(id + ' = "' + d + '"');
    if (!re.test(distM[1])) {
      console.error('ERROR aiDist.' + id + ' should be ' + d + ' from web');
      errors += 1;
    }
  }
}

// Ground Texture repeats the whole sheet. Outfit atlases on Atlas.grounds tile
// mage robes across every grass tile (Studio 35a2e3f). Sheets must be 256×256
// with no named pics on them.
{
  const atlas = fs.readFileSync(path.join(DIR, 'Atlas.luau'), 'utf8');
  const gm = atlas.match(/grounds = \{ ([^}]+) \}/);
  if (!gm) {
    console.error('ERROR Atlas.luau missing grounds');
    errors += 1;
  } else {
    const picSheets = new Set();
    for (const m of atlas.matchAll(/\["[^"]+"\] = \{ (\d+),/g)) picSheets.add(+m[1]);
    for (const p of gm[1].split(',')) {
      const [k, v] = p.split('=').map(s => s.trim());
      const n = +v;
      if (!k || !n) continue;
      const metaPath = path.join(DIR, `Sheet${n}.luau`);
      if (!fs.existsSync(metaPath)) {
        console.error('ERROR missing ground Sheet' + n + '.luau for ' + k);
        errors += 1;
        continue;
      }
      const meta = fs.readFileSync(metaPath, 'utf8');
      const w = +(/width = (\d+)/.exec(meta) || [])[1];
      const h = +(/height = (\d+)/.exec(meta) || [])[1];
      if (w !== 256 || h !== 256) {
        console.error(`ERROR ground ${k} Sheet${n} is ${w}x${h}, need 256x256 (not an outfit sheet)`);
        errors += 1;
      }
      if (picSheets.has(n)) {
        console.error(`ERROR ground ${k} Sheet${n} also holds Atlas.pics — Texture would tile outfits`);
        errors += 1;
      }
    }
  }
}

// Play crash at Panels:111 (e36c552): loadSheets called a later `local function loadList`
// (Lua locals are not hoisted → attempt to call a nil value). Load/ensure must live in
// shared SheetLoad so CLI tests can exercise the lock; Panels only binds and delegates.
{
  const panels = readSrc('src/client/Panels.luau');
  if (/local function loadList/.test(panels)) {
    console.error('ERROR Panels.luau must not keep a late local loadList (Play :111 nil-global crash)');
    errors += 1;
  }
  if (/\bsheets\[/.test(panels)) {
    console.error('ERROR Panels.luau still indexes a sheets cache; use SheetLoad.get/ensure');
    errors += 1;
  }
  if (!/SheetLoad\.bind/.test(panels) || !/SheetLoad\.loadList/.test(panels) || !/SheetLoad\.ensure/.test(panels)) {
    console.error('ERROR Panels.luau must bind SheetLoad and route loadSheets/loadMode/ensure through it');
    errors += 1;
  }
  if (!/function Panels\.loadMode[\s\S]*SheetLoad\.loadList/.test(panels)) {
    console.error('ERROR Panels.loadMode must call SheetLoad.loadList');
    errors += 1;
  }
  const sheetLoad = readSrc('src/shared/SheetLoad.luau');
  if (!/function SheetLoad\.ensure/.test(sheetLoad) || !/inflight/.test(sheetLoad)) {
    console.error('ERROR SheetLoad.luau must implement ensure with an in-flight lock');
    errors += 1;
  }
  if (!/Hud\.onPlay[\s\S]*Panels\.loadMode[\s\S]*Panels\.loadSheets/.test(client)) {
    console.error('ERROR init.client Hud.onPlay must loadMode packs then loadSheets (Play pre-warm)');
    errors += 1;
  }
}

// Draw-layer golden + sprite identity. Written by tools/roblox-draw-golden.js.
{
  const golden = path.join(DIR, 'DrawGolden.luau');
  if (!fs.existsSync(golden)) {
    console.error('ERROR missing DrawGolden.luau — run node tools/roblox-draw-golden.js');
    errors += 1;
  } else {
    const text = fs.readFileSync(golden, 'utf8');
    if (!/Written by tools\/roblox-draw-golden\.js/.test(text)) {
      console.error('ERROR DrawGolden.luau must keep its Written-by-tool header');
      errors += 1;
    }
    if (!/\bcases\s*=/.test(text)) {
      console.error('ERROR DrawGolden.luau has no cases');
      errors += 1;
    }
  }
  const panels = readSrc('src/client/Panels.luau');
  if (/p = pictures\["idle_0"\]/.test(panels) || /name = "idle_0"/.test(panels)) {
    console.error('ERROR Panels.show must not fall back to idle_0 (knight film on trees/forts)');
    errors += 1;
  }
  if (!/function Panels\.give[\s\S]{0,200}Panels\.park/.test(panels)) {
    console.error('ERROR Panels.give must park before recycling (stale zombie UV on trees)');
    errors += 1;
  }
  if (!/SpriteKind\.allows/.test(panels)) {
    console.error('ERROR Panels must reject a picture whose family does not match the part owner');
    errors += 1;
  }
  const dollDraw = readSrc('src/client/DollDraw.luau');
  if (!/DrawPool\.apply/.test(dollDraw)) {
    console.error('ERROR DollDraw.body must paint through DrawPool.apply (kind-keyed identity)');
    errors += 1;
  }
  const trees = readSrc('src/client/Trees.luau');
  if (!/Field\.isTree/.test(trees)) {
    console.error('ERROR Trees.gather must use Field.isTree (web map[i]===2), not Field.solid forts');
    errors += 1;
  }
  const shared = path.join(GAME, 'src/shared');
  for (const f of [
    'SpriteKind.luau',
    'SpritePool.luau',
    'DrawPool.luau',
    'DrawTrace.luau',
    'WorldDraw.luau',
    'TreeKind.luau',
  ]) {
    if (!fs.existsSync(path.join(shared, f))) {
      console.error(`ERROR missing src/shared/${f}`);
      errors += 1;
    }
  }
}

// A name used above its `local` line is an empty global at run time: Props.luau threw on every dark frame that way.
const ROBLOX_GLOBALS = new Set(
  'game workspace script task Instance Vector2 Vector3 CFrame Color3 UDim UDim2 Enum Content ColorSequence ColorSequenceKeypoint NumberSequence NumberSequenceKeypoint NumberRange TweenInfo Random Ray RaycastParams OverlapParams Rect Font shared tick time warn settings BrickColor DateTime delay spawn wait'.split(' ') // prettier-ignore
);
const scripts = ['src/client', 'src/server'].flatMap(
  dir =>
  fs.readdirSync(path.join(GAME, dir)).filter(f => f.endsWith('.luau')).map(f => path.join(GAME, dir, f)) // prettier-ignore
);
const analysed = spawnSync('luau-analyze', scripts, { encoding: 'utf8', maxBuffer: 1 << 26 });
if (analysed.error) {
  console.error('ERROR luau-analyze could not run: ' + analysed.error.message);
  errors += 1;
} else {
  for (const m of (analysed.stdout + analysed.stderr).matchAll(/^(.*?)\((\d+),\d+\): \w+: Unknown global '(\w+)'/gm)) {
    if (ROBLOX_GLOBALS.has(m[3])) continue;
    console.error(`ERROR ${m[1]}:${m[2]} uses '${m[3]}' before (or without) declaring it`);
    errors += 1;
  }
}

if (errors) process.exit(1);
console.log('roblox data: ok');
