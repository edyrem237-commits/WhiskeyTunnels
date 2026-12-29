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

function compileLuau(rel, expectRoblox) {
  const r = spawnSync('luau', ['--codegen', rel], { encoding: 'utf8', cwd: GAME, maxBuffer: 8e6 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (
    /Expected '\)'/.test(out) ||
    /Malformed/.test(out) ||
    /Out of (local )?registers/i.test(out) ||
    /too many local/i.test(out) ||
    /SyntaxError/i.test(out)
  ) {
    console.error('ERROR ' + rel + ' failed to compile:\n' + out.slice(0, 600));
    errors += 1;
    return;
  }
  if (expectRoblox && !/GetService|attempt to index nil/.test(out)) {
    console.error('ERROR ' + rel + ' unexpected luau result:\n' + out.slice(0, 600));
    errors += 1;
  }
}
function compileTree(relDir, skip) {
  const abs = path.join(GAME, relDir);
  for (const name of fs.readdirSync(abs)) {
    const rel = relDir + '/' + name;
    const full = path.join(abs, name);
    if (fs.statSync(full).isDirectory()) {
      compileTree(rel, skip);
    } else if (name.endsWith('.luau') && !skip.has(rel) && !rel.includes('/data/')) {
      compileLuau(rel, rel === 'src/client/init.client.luau' || rel === 'src/server/init.server.luau');
    }
  }
}
compileTree('src/client', new Set());
compileTree('src/server', new Set());
compileTree('src/shared', new Set());
compileLuau('src/client/init.client.luau', true);
compileLuau('src/server/init.server.luau', true);

if (errors) process.exit(1);
console.log('roblox data: ok');
