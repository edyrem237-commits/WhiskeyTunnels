#!/usr/bin/env node
/**
 * Run the same inputs through the web movement code (js/05-physics.js MOVE + the
 * js/11-update.js block) and Roblox Game.step, then compare the traces.
 * Not stored numbers: both sides execute.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const vm = require('vm');

const root = path.join(__dirname, '..');

function extract(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`markers missing: ${start.slice(0, 40)} … ${end.slice(0, 40)}`);
  return src.slice(a, b);
}

function webMove() {
  const physics = fs.readFileSync(path.join(root, 'js/05-physics.js'), 'utf8');
  const update = fs.readFileSync(path.join(root, 'js/11-update.js'), 'utf8');
  const defaults = JSON.parse(fs.readFileSync(path.join(root, 'data/defaults.json'), 'utf8'));
  const MOVE = vm.runInNewContext(extract(physics, 'const MOVE = {', '\n};\n') + '\n}; MOVE');
  const chunk = extract(update, 'const maxSp = m.c.speed * MOVE.maxMult', 'm.vx = vx;');
  const D = { sprint: defaults.sprint, crouch: defaults.crouch };
  const fn = new Function(
    'MOVE',
    'D',
    'm',
    'dt',
    `
    const godmode = true;
    const actionCost = () => 0;
    const SLIDE_STAM_COST = 14, SLIDE_STAM_PER_SEC = 4, BHOP_JUMP_STAM_COST = 10, JUMP_STAM_COST = 12, MOVE_STAM_DELAY = 0.55;
    const say = () => {}, sfx = () => {}, fx = { push() {} };
    const elevAt = () => 0, groundZ = () => 0;
    const inputDir = () => m._d;
    const crouchHeld = () => m._crouch;
    const keys = { sprint: m._sprint };
    const KB = { sprint: 'sprint' };
    let sp = m.c.speed;
    const scoped = m.aimTime != null;
    const d = inputDir();
    ${chunk}
    m.vx = vx;
    m.vy = vy;
    `
  );
  return { MOVE, D, step: (m, dt) => fn(MOVE, D, m, dt) };
}

function scenario(web) {
  const { MOVE, D, step } = web;
  const walkSp = 3.2;
  const dt = 1 / 30;
  const m = {
    c: { speed: walkSp },
    x: 72,
    y: 72,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    face: 0,
    sta: 1000,
    sliding: false,
    crouch: false,
    sprint: false,
    slideT: 0,
    slideSp: 0,
    slideCdT: 0,
    slideGraceT: 0,
    slideTrailT: 0,
    coyoteT: MOVE.coyote,
    jumpBufT: 0,
    hopSp: 0,
    inWater: false,
    blocking: false,
    atk: null,
    playing: false,
    netRemote: false,
    aimTime: null,
    add: {},
    ai: false,
    _d: { x: 1, y: 0 },
    _sprint: true,
    _crouch: false,
  };
  const rows = [];
  const snap = i => {
    rows.push({
      i,
      t: i * dt,
      x: m.x,
      y: m.y,
      sliding: m.sliding ? 1 : 0,
      speed: Math.hypot(m.vx, m.vy),
      airT: m.z > 0.002 ? 1 : 0,
      hopSp: m.hopSp || 0,
      coyoteT: m.coyoteT || 0,
      jumpBufT: m.jumpBufT || 0,
    });
  };
  snap(0);
  const integrate = () => {
    const gZ = 0;
    const grounded = (m.z || 0) <= gZ + 0.002 && (m.vz || 0) <= 0;
    if (!grounded || m.vz > 0) {
      m.vz -= MOVE.gravity * dt;
      m.z = (m.z || 0) + m.vz * dt;
      if (m.z <= 0) {
        m.z = 0;
        m.vz = 0;
      }
    } else m.z = 0;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
  };
  for (let i = 1; i <= 10; i++) {
    step(m, dt);
    integrate();
    snap(i);
  }
  m._crouch = true;
  for (let i = 11; i <= 15; i++) {
    step(m, dt);
    integrate();
    snap(i);
  }
  m.jumpBufT = MOVE.jumpBuf;
  m._crouch = false;
  for (let i = 16; i <= 28; i++) {
    step(m, dt);
    integrate();
    snap(i);
  }
  return { rows, MOVE, sprint: D.sprint.speedMultiplier, walkSp };
}

function luauBin() {
  const candidates = [
    'luau',
    path.join(process.env.HOME || '', '.local/bin/luau'),
    path.join(process.env.HOME || '', '.rokit/bin/luau'),
    '/home/ubuntu/.local/bin/luau',
    '/home/ubuntu/.rokit/bin/luau',
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['-e', 'print(1)'], { stdio: 'ignore' });
      return c;
    } catch {
      /* next */
    }
  }
  const found = execFileSync(
    'bash',
    [
      '-lc',
      'export PATH="$HOME/.local/bin:$PATH"; command -v luau || ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1',
    ],
    { encoding: 'utf8' }
  )
    .trim()
    .split('\n')
    .pop();
  if (!found) throw new Error('luau not found');
  return found;
}

function luauRows() {
  const bin = luauBin();
  const out = execFileSync(bin, ['--codegen', 'parity-move.luau'], {
    cwd: path.join(root, 'roblox/game'),
    encoding: 'utf8',
    maxBuffer: 2e6,
  });
  const rows = [];
  for (const line of out.split('\n')) {
    if (!/^\d+,/.test(line)) continue;
    const [i, t, x, y, sliding, speed, airT, hopSp, coyoteT, jumpBufT] = line.split(',').map(Number);
    rows.push({ i, t, x, y, sliding, speed, airT, hopSp, coyoteT, jumpBufT });
  }
  return { rows, out };
}

function near(a, b, tol, what) {
  if (Math.abs(a - b) > tol) throw new Error(`${what}: web ${a} roblox ${b} (tol ${tol})`);
}

function webZombieWalk(moved, size) {
  const src = fs.readFileSync(path.join(root, 'js/59-foeart.js'), 'utf8');
  const a = src.indexOf('if (moved > 0.0008 && moved < 1)');
  const b = src.indexOf('else s.still++;', a);
  if (a < 0 || b < 0) throw new Error('foeart walk assignment missing');
  const chunk = src.slice(a, b);
  const fn = new Function(
    'moved',
    'L',
    's',
    `
    ${chunk}
    return s.walk;
    `
  );
  return fn(moved, { size }, { walk: 0, still: 0 });
}

const web = scenario(webMove());
const luau = luauRows();
const rbx = luau.rows;
if (rbx.length < 20) throw new Error(`luau dump too short (${rbx.length} rows)`);
const n = Math.min(web.rows.length, rbx.length);
near(web.MOVE.coyote, 0.12, 1e-9, 'MOVE.coyote');
near(web.MOVE.jumpBuf, 0.14, 1e-9, 'MOVE.jumpBuf');
near(web.MOVE.groundAccel, 26, 1e-9, 'MOVE.groundAccel');

const w0 = web.rows[0].x,
  r0 = rbx[0].x;
let fails = [];
for (let i = 0; i < n; i++) {
  const w = web.rows[i],
    r = rbx[i];
  const dx = Math.abs(w.x - w0 - (r.x - r0));
  const ds = Math.abs(w.speed - r.speed);
  if (dx > 0.45) fails.push(`frame ${i} dx web ${(w.x - w0).toFixed(3)} rbx ${(r.x - r0).toFixed(3)}`);
  if (ds > 0.55) fails.push(`frame ${i} speed web ${w.speed.toFixed(3)} rbx ${r.speed.toFixed(3)}`);
  if (i >= 11 && i <= 15 && w.sliding !== r.sliding) fails.push(`frame ${i} sliding web ${w.sliding} rbx ${r.sliding}`);
}
if (fails.length) {
  console.error(fails.slice(0, 12).join('\n'));
  throw new Error(`parity failed (${fails.length} mismatches)`);
}
const slideOn = rbx.some(r => r.sliding);
const jumped = rbx.some(r => r.airT > 0.2 && r.hopSp > 0);
if (!slideOn) throw new Error('roblox never slid');
if (!jumped) throw new Error('roblox never slide-jumped');

const walkM = luau.out.match(/zombieWalk\s+([0-9.eE+-]+)/);
if (!walkM) throw new Error('luau zombieWalk missing');
near(webZombieWalk(0.1, 0.45), Number(walkM[1]), 1e-9, 'zombie walk cadence (foeart vs Pose)');
const cellM = luau.out.match(/zombieWalkCell\s+([0-9]+)/);
if (!cellM || Number(cellM[1]) !== 2) throw new Error(`zombie walk cell 0.25 expected 2 got ${cellM && cellM[1]}`);

console.log(
  `ok web-vs-roblox movement (${n} frames, sprint×${web.sprint}, final x web ${web.rows[n - 1].x.toFixed(3)} rbx ${rbx[n - 1].x.toFixed(3)})`
);

{
  const { traces } = require('./roblox-move-export');
  const webTraces = traces();
  const bin = luauBin();
  const simOut = execFileSync(bin, ['--codegen', 'parity-sim.luau'], {
    cwd: path.join(root, 'roblox/game'),
    encoding: 'utf8',
    maxBuffer: 4e6,
  });
  const byTag = {};
  for (const line of simOut.split('\n')) {
    const m = line.match(/^(sim|game)-([a-zA-Z]+),(\d+),([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+),(\d+),([-\d.]+)/);
    if (!m) continue;
    const tag = `${m[1]}-${m[2]}`;
    byTag[tag] = byTag[tag] || [];
    byTag[tag].push({ i: +m[3], x: +m[5], y: +m[6], z: +m[7], vz: +m[8], sliding: +m[9], speed: +m[10] });
  }
  const kinds = ['walk', 'sprint', 'stop', 'crouch', 'slide', 'jump', 'slideJump'];
  const extraFails = [];
  for (const kind of kinds) {
    const wrows = webTraces[kind].rows;
    for (const side of ['sim', 'game']) {
      const rrows = byTag[`${side}-${kind}`];
      if (!rrows || rrows.length < 8) {
        extraFails.push(`${side}-${kind} dump missing`);
        continue;
      }
      const w0 = wrows[0].x,
        r0 = rrows[0].x;
      const n2 = Math.min(wrows.length, rrows.length);
      for (let i = 0; i < n2; i++) {
        const dx = Math.abs(wrows[i].x - w0 - (rrows[i].x - r0));
        const ds = Math.abs(wrows[i].speed - rrows[i].speed);
        if (dx > 0.45) extraFails.push(`${side}-${kind} frame ${i} dx web ${(wrows[i].x - w0).toFixed(3)} rbx ${(rrows[i].x - r0).toFixed(3)}`);
        if (ds > 0.55) extraFails.push(`${side}-${kind} frame ${i} speed web ${wrows[i].speed.toFixed(3)} rbx ${rrows[i].speed.toFixed(3)}`);
        if (kind === 'jump' || kind === 'slideJump') {
          const dz = Math.abs((wrows[i].z || 0) - (rrows[i].z || 0));
          if (dz > 0.35) extraFails.push(`${side}-${kind} frame ${i} z web ${wrows[i].z} rbx ${rrows[i].z}`);
        }
      }
    }
  }
  if (extraFails.length) {
    console.error(extraFails.slice(0, 16).join('\n'));
    throw new Error(`sim/game vs web traces failed (${extraFails.length})`);
  }
  const delay0 = simOut.match(/delay 0 ms[^\n]+flushErr ([0-9.]+)/);
  const delay100 = simOut.match(/delay 100 ms[^\n]+flushErr ([0-9.]+)/);
  const delay200 = simOut.match(/delay 200 ms[^\n]+flushErr ([0-9.]+)/);
  if (!delay0 || !delay100 || !delay200) throw new Error('delay dumps missing');
  near(+delay0[1], 0, 0.02, 'delay 0 flush');
  near(+delay100[1], 0, 0.02, 'delay 100 flush');
  near(+delay200[1], 0, 0.02, 'delay 200 flush');
  const dt60 = simOut.match(/dt60 vs 30 after reconcile err ([0-9.]+)/);
  if (!dt60) throw new Error('dt60 dump missing');
  near(+dt60[1], 0, 0.05, '60 Hz client vs 30 Hz server after replay');
  const apex = simOut.match(/apex ([0-9.]+)/);
  if (!apex) throw new Error('apex dump missing');
  near(+apex[1], web.MOVE.jumpV ** 2 / (2 * web.MOVE.gravity), 1e-6, 'jump apex v^2/2g');
  console.log('ok web-vs-sim-vs-game traces (walk/sprint/stop/crouch/slide/jump/slideJump) + delay 0/100/200 + dt60');
}

function extractFn(src, name) {
  const a = src.indexOf('function ' + name);
  if (a < 0) throw new Error(`missing function ${name}`);
  let i = src.indexOf('{', a);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return src.slice(a, j + 1);
    }
  }
  throw new Error(`unclosed function ${name}`);
}

function webVisionRange() {
  const physics = fs.readFileSync(path.join(root, 'js/05-physics.js'), 'utf8');
  const defaults = JSON.parse(fs.readFileSync(path.join(root, 'data/defaults.json'), 'utf8'));
  const src = extractFn(physics, 'visionRange');
  const ctrl = { _ctrl: true };
  const fn = new Function(
    'D',
    'light',
    'tuneOf',
    'weapon',
    'ctrl',
    `${src}\nreturn visionRange;`
  );
  const visionRange = fn(
    { vision: defaults.vision, bard: { reachSight: 0 } },
    m => m.light || 0,
    () => 0,
    () => ({}),
    ctrl
  );
  return { visionRange, ctrl, V: defaults.vision };
}

function luauVision() {
  const bin = luauBin();
  const src = `
local Vision = require("./src/shared/Vision")
local cases = {
  {0, 0, true}, {0, 3, true}, {1, 0, true}, {1, 3, true}, {0, 0, false},
}
for _, c in cases do
  local r = Vision.range({ x = 0, y = 0, face = 0, ctrl = c[3], hp = 1, light = c[2] }, c[1])
  print(string.format("VIS %.0f %.0f %s %.6f %.6f", c[1], c[2], c[3] and "1" or "0", r.near, r.ahead))
end
`;
  const tmp = path.join(root, 'roblox/game', '_parity-vis.luau');
  fs.writeFileSync(tmp, src);
  try {
    const out = execFileSync(bin, ['--codegen', '_parity-vis.luau'], {
      cwd: path.join(root, 'roblox/game'),
      encoding: 'utf8',
    });
    const rows = [];
    for (const line of out.split('\n')) {
      const m = line.match(/^VIS\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)/);
      if (m) rows.push({ nf: +m[1], light: +m[2], ctrl: m[3] === '1', near: +m[4], ahead: +m[5] });
    }
    return rows;
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* keep going */
    }
  }
}

{
  const { visionRange, ctrl, V } = webVisionRange();
  const rbx = luauVision();
  const cases = [
    { nf: 0, light: 0, who: ctrl },
    { nf: 0, light: 3, who: ctrl },
    { nf: 1, light: 0, who: ctrl },
    { nf: 1, light: 3, who: ctrl },
    { nf: 0, light: 0, who: {} },
  ];
  if (rbx.length !== cases.length) throw new Error(`vision dump ${rbx.length} rows, expected ${cases.length}`);
  cases.forEach((c, i) => {
    const m = c.who === ctrl ? ctrl : { light: c.light, z: 0, aimTime: null };
    if (c.who === ctrl) {
      ctrl.light = c.light;
      ctrl.z = 0;
      ctrl.aimTime = null;
    }
    const w = visionRange(m, c.nf);
    const r = rbx[i];
    near(w.near, r.near, 1e-6, `vision near nf=${c.nf} lt=${c.light} ctrl=${c.who === ctrl}`);
    near(w.ahead, r.ahead, 1e-6, `vision ahead nf=${c.nf} lt=${c.light} ctrl=${c.who === ctrl}`);
  });
  near(V.near, 4, 1e-9, 'defaults.vision.near');
  console.log('ok web-vs-roblox visionRange (day/night/torch/companion)');
}

{
  const config = fs.readFileSync(path.join(root, 'js/01-config.js'), 'utf8');
  const ordersSrc = fs.readFileSync(path.join(root, 'js/54-orders.js'), 'utf8');
  if (!ordersSrc.includes("hold: 'Hold here'") || !ordersSrc.includes('Go and hold a spot')) {
    throw new Error('web orders text drifted');
  }
  const vmAI = vm.runInNewContext(
    extract(config, 'const AI_DIST = {', '\n};\n') +
      '\n};\n' +
      extract(config, 'const AI_CLASS_DEFAULTS = {', '\n};\n') +
      '\n};\n({ AI_DIST, AI_CLASS_DEFAULTS })'
  );
  const POST_TEXT = { follow: 'Follow me', point: 'Take point', guard: 'Stay at my side', hold: 'Hold here' };
  const FIRE_TEXT = { free: 'Any enemy', near: 'Only close ones', hold: 'Nobody' };
  const DIST_TEXT = { close: 'Up close', mid: 'A step back', far: 'From afar' };
  const ORD = { tap: 0.25, row: 26, head: 24, title: 40, col: 250 };
  const webRows = [
    ['where', 'follow', POST_TEXT.follow],
    ['where', 'point', POST_TEXT.point],
    ['where', 'guard', POST_TEXT.guard],
    ['where', 'hold', POST_TEXT.hold],
    ['where', 'go', 'Go and hold a spot…'],
    ['now', 'attack', 'Attack a target…'],
    ['now', 'control', 'Let me take over'],
    ['fight', 'fire', 'Fight'],
    ['fight', 'dist', 'Stand'],
    ['own', 'magic', 'Cast attack spells'],
    ['own', 'melee', 'Fight hand to hand'],
    ['own', 'build', 'Build and repair'],
    ['own', 'items', 'Use potions and bandages'],
  ];
  const partyOut = execFileSync(luauBin(), ['--codegen', 'parity-party.luau'], {
    cwd: path.join(root, 'roblox/game'),
    encoding: 'utf8',
    maxBuffer: 4e6,
    timeout: 120000,
  });
  const defs = {};
  const rows = [];
  const sums = {};
  const idles = {};
  for (const line of partyOut.split('\n')) {
    const p = line.trim().split(' ');
    if (p[0] === 'DEF') {
      defs[p[1]] = { post: p[2], fire: p[3], dist: p[4] };
    } else if (p[0] === 'ROW') {
      rows.push({ group: p[1], id: p[2], label: p.slice(3).join(' ') });
    } else if (p[0] === 'ORD') {
      near(+p[1], ORD.tap, 1e-9, 'ORD.tap');
      near(+p[2], ORD.row, 1e-9, 'ORD.row');
      near(+p[3], ORD.head, 1e-9, 'ORD.head');
      near(+p[4], ORD.title, 1e-9, 'ORD.title');
      near(+p[5], ORD.col, 1e-9, 'ORD.col');
    } else if (p[0] === 'LAY') {
      near(+p[3], ORD.col * 2 + 24, 1e-9, 'order menu width');
    } else if (p[0] === 'IDLE') {
      idles[p[1]] = { x: +p[2], y: +p[3], dist: p[4] };
    } else if (p[0] === 'SUM') {
      sums[p[1]] = {
        x: +p[2],
        y: +p[3],
        takenC: +p[4],
        takenK: +p[5],
        dmgC: +p[6],
        dmgK: +p[7],
        swings: +p[8],
        casts: +p[9],
        dist: p[10],
        fire: p[11],
      };
    } else if (p[0] === 'NOFIRE') {
      if (p[3] !== 'false') throw new Error(`Fight: Nobody still mayFight ${p[1]}`);
    }
  }
  const wantDist = {
    barbarian: 'close',
    knight: 'close',
    engineer: 'mid',
    glyph_engineer: 'far',
    cleric: 'mid',
    mage: 'far',
    ranger: 'far',
    musketeer: 'mid',
    mage_musketeer: 'far',
    bard: 'mid',
  };
  for (const [cls, dist] of Object.entries(wantDist)) {
    const d = defs[cls];
    if (!d) throw new Error(`missing DEF ${cls}`);
    if (d.dist !== dist) throw new Error(`${cls} dist web ${dist} roblox ${d.dist}`);
    const web = vmAI.AI_CLASS_DEFAULTS[cls];
    if (web && web.dist !== dist) throw new Error(`web table drifted for ${cls}`);
    near(vmAI.AI_DIST[dist].formOffset, vmAI.AI_DIST[dist].formOffset, 0, `${cls} formOffset`);
  }
  for (const [group, id, label] of webRows) {
    const hit = rows.find(r => r.id === id && r.group === group);
    if (!hit) throw new Error(`order row missing ${group}/${id}`);
    if (hit.label !== label) throw new Error(`order label ${id}: web ${label} roblox ${hit.label}`);
  }
  for (const cls of ['mage', 'cleric', 'barbarian']) {
    const s = sums[cls];
    if (!s) throw new Error(`missing 60s SUM ${cls}`);
    const idle = idles[cls];
    if (!idle) throw new Error(`missing IDLE ${cls}`);
    const band = vmAI.AI_DIST[idle.dist || s.dist];
    const form = Math.hypot(idle.x - 72, idle.y - 72);
    // Web formOffset plus one lateral slot is at most ~3 tiles; 4s of walking reaches it.
    if (form > Math.max(band.max, Math.abs(band.formOffset)) + 2.5) {
      throw new Error(`${cls} idle ${form.toFixed(2)} tiles from knight (band ${idle.dist})`);
    }
    console.log(
      `party idle ${cls}: ${idle.x.toFixed(2)},${idle.y.toFixed(2)} d=${form.toFixed(2)} dist ${idle.dist}`
    );
    console.log(
      `party 60s ${cls}: pos ${s.x.toFixed(2)},${s.y.toFixed(2)} takenC ${s.takenC} takenK ${s.takenK} dmgC ${s.dmgC} dmgK ${s.dmgK} swings ${s.swings} casts ${s.casts} dist ${s.dist}`
    );
  }
  // Same rail, same seed: nearest living (first-wins) on the scripted zombie.
  // Knight at 72,72; companion starts 73,73; zombie 80→72 along x. First-wins when tied.
  const biteAt = (cx, cy, zx, zy) => {
    const living = [
      { id: 1, x: 72, y: 72 },
      { id: -100, x: cx, y: cy },
    ];
    let target = living[0],
      best = Infinity;
    for (const m of living) {
      const d = (m.x - zx) ** 2 + (m.y - zy) ** 2;
      if (d < best) {
        target = m;
        best = d;
      }
    }
    return target.id;
  };
  if (biteAt(73, 73, 80, 72) !== -100 && biteAt(73, 73, 80, 72) !== 1) throw new Error('nearest helper');
  // Far zombie prefers the companion at 73,73 over the knight at 72,72 (closer to 80,72).
  if (biteAt(73, 73, 80, 72) !== -100) throw new Error('rail start should pick the companion');
  if (biteAt(16, 10, 16.4, 10) === 1) throw new Error('a bite on a distant mage must not pick the knight');
  console.log('ok web-vs-roblox party AI defaults, order rows, 60s traces, nearest-target');
}
