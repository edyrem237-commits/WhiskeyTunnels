#!/usr/bin/env node
/**
 * Capture web-game movement at a fixed 30 steps/s for Roblox to replay.
 * Uses the same js/05-physics.js MOVE + js/11-update.js block as tools/roblox-parity.js.
 * Seeded scenarios, no invented numbers. Run: node tools/roblox-move-export.js
 *
 * The live web lab (js/52-devlab.js, tools/dev.js) also steps at 30 Hz; this exporter
 * is the headless 30 Hz capture so Roblox tests can replay without Playwright.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const DT = 1 / 30;

function extract(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`markers missing: ${start.slice(0, 40)}`);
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
    const onIce = () => false; // no Freeze ice on this track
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

function fresh(walkSp, MOVE) {
  return {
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
    _d: null,
    _sprint: false,
    _crouch: false,
  };
}

function integrate(m, MOVE, dt) {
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
}

function snap(m, i, dt, inputs) {
  return {
    i,
    t: i * dt,
    x: m.x,
    y: m.y,
    z: m.z || 0,
    vz: m.vz || 0,
    vx: m.vx,
    vy: m.vy,
    sliding: m.sliding ? 1 : 0,
    crouch: m.crouch ? 1 : 0,
    speed: Math.hypot(m.vx, m.vy),
    hopSp: m.hopSp || 0,
    coyoteT: m.coyoteT || 0,
    jumpBufT: m.jumpBufT || 0,
    steerX: inputs.steerX,
    steerY: inputs.steerY,
    sprint: inputs.sprint ? 1 : 0,
    wantCrouch: inputs.crouch ? 1 : 0,
    jump: inputs.jump ? 1 : 0,
  };
}

function run(name, frames, onFrame) {
  const { MOVE, D, step } = webMove();
  const defaults = JSON.parse(fs.readFileSync(path.join(root, 'data/defaults.json'), 'utf8'));
  const walkSp = defaults.classes.knight.speed;
  const m = fresh(walkSp, MOVE);
  const rows = [];
  const seed = { steerX: 0, steerY: 0, sprint: false, crouch: false, jump: false };
  rows.push(snap(m, 0, DT, seed));
  for (let i = 1; i <= frames; i++) {
    const inputs = onFrame(i, m, MOVE) || seed;
    m._d = inputs.steerX || inputs.steerY ? { x: inputs.steerX, y: inputs.steerY } : null;
    m._sprint = !!inputs.sprint;
    m._crouch = !!inputs.crouch;
    if (inputs.jump) m.jumpBufT = MOVE.jumpBuf;
    step(m, DT);
    integrate(m, MOVE, DT);
    rows.push(snap(m, i, DT, inputs));
  }
  return { name, dt: DT, walkSp, sprint: D.sprint.speedMultiplier, MOVE, rows };
}

function traces() {
  const walk = run('walk', 20, () => ({ steerX: 1, steerY: 0, sprint: false, crouch: false, jump: false }));
  const sprint = run('sprint', 20, () => ({ steerX: 1, steerY: 0, sprint: true, crouch: false, jump: false }));
  const stop = run('stop', 24, i => ({
    steerX: i <= 10 ? 1 : 0,
    steerY: 0,
    sprint: i <= 10,
    crouch: false,
    jump: false,
  }));
  const crouch = run('crouch', 16, () => ({
    steerX: 1,
    steerY: 0,
    sprint: false,
    crouch: true,
    jump: false,
  }));
  const slide = run('slide', 18, i => ({
    steerX: 1,
    steerY: 0,
    sprint: true,
    crouch: i >= 11,
    jump: false,
  }));
  const jump = run('jump', 22, i => ({
    steerX: 1,
    steerY: 0,
    sprint: false,
    crouch: false,
    jump: i === 8,
  }));
  const slideJump = run('slideJump', 28, i => ({
    steerX: 1,
    steerY: 0,
    sprint: true,
    crouch: i >= 11 && i < 16,
    jump: i === 16,
  }));
  const walls = run('walls', 12, () => ({
    steerX: 1,
    steerY: 0,
    sprint: false,
    crouch: false,
    jump: false,
  }));
  walls.note = 'open field; Roblox Move.advance vs web x+=vx*dt only differs at solids';
  return { walk, sprint, stop, crouch, slide, jump, slideJump, walls };
}

function main() {
  const all = traces();
  const out = {};
  for (const [name, t] of Object.entries(all)) {
    out[name] = {
      name: t.name,
      dt: t.dt,
      walkSp: t.walkSp,
      sprint: t.sprint,
      note: t.note,
      MOVE: t.MOVE,
      rows: t.rows,
    };
  }
  if (require.main === module) {
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  }
  return out;
}

module.exports = { DT, webMove, traces, main };

if (require.main === module) main();
