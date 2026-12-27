// Generated Roblox data must be valid Luau literals (no JavaScript `undefined`).
//   node tools/check-roblox-data.js
const fs = require('fs');
const path = require('path');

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

// Client boot: nothing the LocalScript requires may pull Game (67c0f42 hang).
const GAME = path.join(__dirname, '../roblox/game');
function readSrc(rel) {
  return fs.readFileSync(path.join(GAME, rel), 'utf8');
}
function mustNotRequireGame(rel) {
  const text = readSrc(rel);
  if (/\brequire\s*\(\s*["']\.\/Game["']\s*\)/.test(text) || /\brequire\s*\(\s*Shared\.Game\s*\)/.test(text)) {
    console.error('ERROR ' + rel + ' must not require Game (client boot hang)');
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
if (!/\bbootFail\b/.test(client) || !/\bBoot\.start\b/.test(client) || !/\bfunction need\b/.test(client)) {
  console.error('ERROR init.client.luau must show bootFail, wrap requires in need(), and use Boot.start');
  errors += 1;
}
if (!/WaitForChild\(\s*["']Ground["']/.test(client)) {
  console.error('ERROR init.client.luau must wait for Ground with a timeout');
  errors += 1;
}
const playStart = readSrc('src/shared/PlayStart.luau');
if (!/\bCLIENT_SAFE\b/.test(playStart)) {
  console.error('ERROR PlayStart.luau must export CLIENT_SAFE');
  errors += 1;
}

if (errors) process.exit(1);
console.log('roblox data: ok');
