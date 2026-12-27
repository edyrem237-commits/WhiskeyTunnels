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

if (errors) process.exit(1);
console.log('roblox data: ok');
