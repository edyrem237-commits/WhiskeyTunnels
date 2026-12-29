#!/usr/bin/env node
/**
 * Same mid-fight switches on web and Roblox: 10s, ~ onto mage, 10s, takeControl cleric, 10s, back to knight, 10s.
 *   node tools/roblox-switch-log.js
 */
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { serve } = require('./devlab-browser');

const root = path.join(__dirname, '..');
const SEED = 7;
const WINDOW = 10;

function luauBin() {
  const candidates = [
    path.join(process.env.HOME || '', '.local/bin/luau'),
    '/home/ubuntu/.local/bin/luau',
    'luau',
  ];
  for (const c of candidates) {
    if (c !== 'luau' && !require('fs').existsSync(c)) continue;
    try {
      execFileSync(c, ['--help'], { stdio: 'ignore' });
      return c;
    } catch {
      /* next */
    }
  }
  return 'luau';
}

const BOOT = `
  window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
  const _inputDir = inputDir;
  inputDir = function () {
    const s = window.__worldSteer;
    if (!s || (!s.dx && !s.dy)) return null;
    const l = Math.hypot(s.dx, s.dy) || 1;
    return { x: s.dx / l, y: s.dy / l };
  };
  window.__cls = function (m) {
    return m.subclass || m.cid || (m.c && m.c.id) || 'knight';
  };
  window.__driveFront = function () {
    let near = 40, nx = ctrl.x, ny = ctrl.y;
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - ctrl.x, e.y - ctrl.y);
      if (d < near) { near = d; nx = e.x; ny = e.y; }
    }
    const a = Math.atan2(ny - ctrl.y, nx - ctrl.x);
    if (near >= 40) window.__worldSteer = { dx: 0, dy: 0, attack: false, face: ctrl.face };
    else if (near < 1.7) window.__worldSteer = { dx: 0, dy: 0, attack: true, face: a };
    else window.__worldSteer = { dx: Math.cos(a), dy: Math.sin(a), attack: near < 2.1, face: a };
  };
  window.__snapMembers = function () {
    return party.map(m => ({
      class: window.__cls(m),
      ctrl: m === ctrl,
      hp: m.hp,
      maxhp: m.maxhp,
      sta: m.sta,
      blocking: !!m.blocking,
      swing: !!(m.atk || m.flurry),
      burn: m.burn || 0,
      stun: m.stunT || 0,
      infection: m.infection || 0,
      damage: (m.tally && m.tally.damage) || 0,
      kills: (m.tally && m.tally.kills) || 0,
      xp: m.xp || 0,
      x: m.x,
      y: m.y,
    }));
  };
  window.__targets = function () {
    const out = {};
    for (const e of ents) {
      if (e.hp <= 0 || !e.target) continue;
      const id = window.__cls(e.target) + (e.target === ctrl ? '*' : '');
      out[id] = (out[id] || 0) + 1;
    }
    return out;
  };
  window.__window = function (seconds) {
    const start = party.map(m => ({
      hp: m.hp, damage: (m.tally && m.tally.damage) || 0, kills: (m.tally && m.tally.kills) || 0, xp: m.xp || 0,
    }));
    const hits = party.map(() => 0);
    const frames = Math.round(seconds * 60);
    for (let i = 0; i < frames; i++) {
      window.__driveFront();
      const st = window.__worldSteer;
      if (st.attack && !ctrl.atk) {
        ctrl.face = st.face;
        startSwing(ctrl, 'thrust');
      }
      const hp0 = party.map(m => m.hp);
      update(1 / 60);
      for (let k = 0; k < party.length; k++) {
        if (party[k].hp < hp0[k] - 0.01) hits[k] += 1;
      }
    }
    return {
      ctrl: window.__cls(ctrl),
      targets: window.__targets(),
      members: party.map((m, i) => ({
        class: window.__cls(m),
        ctrl: m === ctrl,
        taken: start[i].hp - m.hp,
        hits: hits[i],
        dealt: ((m.tally && m.tally.damage) || 0) - start[i].damage,
        kills: ((m.tally && m.tally.kills) || 0) - start[i].kills,
        xp: (m.xp || 0) - start[i].xp,
        hp: m.hp,
      })),
    };
  };
`;

function printWin(label, w) {
  console.log(`\n${label}  held=${w.ctrl}  zTargets=${JSON.stringify(w.targets)}`);
  for (const m of w.members) {
    console.log(
      `  ${m.class}${m.ctrl ? '*' : ''} taken=${m.taken.toFixed(1)} hits=${m.hits} dealt=${m.dealt.toFixed(1)} kills=${m.kills} xp=${m.xp.toFixed(1)} hp=${m.hp.toFixed(1)}`
    );
  }
}

(async () => {
  const { server, base } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
    const web = await page.evaluate(
      ({ seed, boot, windowS }) => {
        eval(boot);
        window.__game.paused = true;
        WT_DEV.load('waves-1', { cls: 'knight', level: 1, seed, party: 'knight,mage,cleric,barbarian' });
        rnd = seededDice(seed);
        window.__game.paused = true;
        party.forEach(m => {
          m.ai = m !== ctrl;
        });
        for (let i = 0; i < 45 * 60; i++) {
          let n = 1e9;
          for (const e of ents) if (e.hp > 0) n = Math.min(n, Math.hypot(e.x - ctrl.x, e.y - ctrl.y));
          if (n <= 12) break;
          update(1 / 60);
        }
        const before = window.__window(windowS);
        const mage = party.find(p => (p.cid || p.subclass) === 'mage');
        switchControl(mage);
        const afterMage = window.__window(windowS);
        const cleric = party.find(p => (p.cid || p.subclass) === 'cleric');
        switchControl(cleric);
        const afterCleric = window.__window(windowS);
        const knight = party.find(p => p === party[0] || (p.c && p.c.id === 'knight') || !p.cid);
        const k = party.find(p => window.__cls(p) === 'knight') || party[0];
        switchControl(k);
        const afterKnight = window.__window(windowS);
        const swinging = party.find(p => p.atk);
        if (swinging && swinging !== ctrl) {
          const prev = ctrl;
          switchControl(swinging);
          const stay = swinging.atk;
          switchControl(prev);
          window.__midSwingKept = !!stay;
        } else {
          startSwing(ctrl, 'thrust');
          const body = ctrl;
          const next = party.find(p => p !== ctrl && p.hp > 0);
          switchControl(next);
          window.__midSwingKept = !!body.atk && body !== ctrl;
          switchControl(body);
        }
        return { before, afterMage, afterCleric, afterKnight, midSwingKept: window.__midSwingKept };
      },
      { seed: SEED, boot: BOOT, windowS: WINDOW }
    );
    console.log('## web switch log seed ' + SEED);
    printWin(`10s before switch (held ${web.before.ctrl})`, web.before);
    printWin('10s after ~ mage', web.afterMage);
    printWin('10s after takeControl cleric', web.afterCleric);
    printWin('10s after back to knight', web.afterKnight);
    console.log('mid-swing combo stayed on the left-behind body: ' + web.midSwingKept);
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) {
    console.log('web errors: ' + errors.slice(0, 3).join(' | '));
  }

  console.log('\n## roblox luau switch tests (includes 10s before/after ~)');
  const out = execFileSync(
    luauBin(),
    ['--codegen', 'test.luau', '-a', 'quick'],
    { cwd: path.join(root, 'roblox/game'), encoding: 'utf8', timeout: 120000 }
  );
  for (const line of out.split('\n')) {
    if (line.includes('switch-sap') || line.trim().startsWith('after ') || line === 'ok') {
      console.log(line);
    }
  }
  console.log('ok switch log');
})().catch(e => {
  console.error('FAIL ' + (e.stack || e));
  process.exit(1);
});
