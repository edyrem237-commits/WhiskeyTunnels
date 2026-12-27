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

function luauRows() {
  const candidates = [
    'luau',
    path.join(process.env.HOME || '', '.rokit/bin/luau'),
    '/home/ubuntu/.rokit/bin/luau',
  ];
  let bin = null;
  for (const c of candidates) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      bin = c;
      break;
    } catch {
      /* try next */
    }
  }
  if (!bin) {
    const found = execFileSync('bash', ['-lc', 'command -v luau || ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1'], {
      encoding: 'utf8',
    }).trim();
    bin = found.split('\n').pop();
  }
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
if (!cellM || Number(cellM[1]) !== 1) throw new Error(`zombie walk cell 0.25 expected 1 got ${cellM && cellM[1]}`);

console.log(
  `ok web-vs-roblox movement (${n} frames, sprint×${web.sprint}, final x web ${web.rows[n - 1].x.toFixed(3)} rbx ${rbx[n - 1].x.toFixed(3)})`
);
