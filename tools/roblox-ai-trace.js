#!/usr/bin/env node
/**
 * Same-seed AI tick dump: web (60 Hz) vs Roblox (30 Hz).
 *
 *   node tools/roblox-ai-trace.js            seed 1, stand, knight, 8s
 *   node tools/roblox-ai-trace.js 1 8 bard   bard as first companion
 *
 * Prints the first clock where a companion's goal / target / standoff / heal
 * or a zombie's nearest-class choice differs, and the web rule behind it.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { serve } = require('./devlab-browser');

const root = path.join(__dirname, '..');
const SEED = Number(process.argv[2]) || 1;
const SECONDS = Number(process.argv[3]) || 8;
const CLASS_WANT = process.argv[4] || '';

function luauBin() {
  const candidates = [path.join(process.env.HOME || '', '.local/bin/luau'), '/home/ubuntu/.local/bin/luau', 'luau'];
  for (const c of candidates) {
    if (c !== 'luau' && !fs.existsSync(c)) continue;
    try {
      execFileSync(c, ['--help'], { stdio: 'ignore' });
      return c;
    } catch {
      /* next */
    }
  }
  const found = execFileSync('bash', ['-lc', 'export PATH="$HOME/.local/bin:$PATH"; command -v luau'], {
    encoding: 'utf8',
  }).trim();
  if (!found) throw new Error('luau not on PATH');
  return found;
}

const WEB_BOOT = `
  window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
  const _inputDir = inputDir;
  inputDir = function () {
    const s = window.__worldSteer;
    if (!s || (!s.dx && !s.dy)) return null;
    const l = Math.hypot(s.dx, s.dy) || 1;
    return { x: s.dx / l, y: s.dy / l };
  };
  window.__bootFight = function (seed, partySpec) {
    window.__game.paused = true;
    WT_DEV.load('waves-1', { cls: 'knight', level: 1, seed, party: partySpec || undefined });
    rnd = seededDice(seed);
    window.__game.paused = true;
    (window.party || []).forEach(m => { m.ai = m !== ctrl; });
  };
  window.__memberClass = function (m) {
    return m.subclass || m.cid || (m.c && m.c.id) || 'knight';
  };
  window.__setClass = function (want) {
    const PARENT = {
      nun: 'cleric', bowman: 'ranger', musketeer: 'ranger', mage_musketeer: 'ranger',
      glyph_engineer: 'engineer', carpenter: 'engineer',
    };
    const helper = party.find(p => p !== ctrl);
    if (!helper || !want) return helper && (helper.subclass || helper.cid);
    const parent = PARENT[want] || want;
    const n = makeMember({ cid: parent, subclass: want, gender: helper.gender || 'Unspecified' }, true);
    n.x = helper.x; n.y = helper.y; n.z = helper.z || 0; n.ai = true;
    const i = party.indexOf(helper);
    if (i >= 0) party[i] = n;
    return n.subclass || n.cid;
  };
  window.__pinLook = function () {
    if (!ctrl) return;
    if (typeof syncCamera === 'function') syncCamera();
    const p = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0);
    mouse.sx = p.x;
    mouse.sy = p.y;
  };
  window.__horde = {
    by: new Map(),
    lastPos: new Map(),
    lastParty: null,
    lastHorde: null,
    water: 0,
    walk: 0,
    idleS: 0,
    idleN: 0,
    lurchS: 0,
    lurchN: 0,
    flowS: 0,
    flowN: 0,
    knock: 0,
    knockN: 0,
    partyIn: 0,
    partyN: 0,
    spawns: [],
  };
  window.__hordeTick = function (clock, dt) {
    const H = window.__horde;
    const living = party.filter(p => p.hp > 0);
    let px = 0, py = 0;
    for (const p of living) { px += p.x; py += p.y; }
    const pc = living.length ? { x: px / living.length, y: py / living.length } : null;
    const zs = ents.filter(e => e.zombie && e.hp > 0);
    let hx = 0, hy = 0;
    for (const e of zs) { hx += e.x; hy += e.y; }
    const hc = zs.length ? { x: hx / zs.length, y: hy / zs.length } : null;
    if (pc && hc && H.lastParty && H.lastHorde) {
      const dx = hc.x - pc.x, dy = hc.y - pc.y;
      const hl = Math.hypot(dx, dy);
      if (hl > 1e-6) {
        const pdx = pc.x - H.lastParty.x, pdy = pc.y - H.lastParty.y;
        H.partyIn += (pdx * dx + pdy * dy) / hl;
        H.partyN += 1;
      }
    }
    H.lastParty = pc;
    H.lastHorde = hc;
    for (const e of zs) {
      if (!H.by.has(e)) {
        const rec = { t0: clock, x: +e.x.toFixed(2), y: +e.y.toFixed(2), t5: null, t25: null };
        H.by.set(e, rec);
        if (H.spawns.length < 20) H.spawns.push({ t: +clock.toFixed(2), x: rec.x, y: rec.y, wet: !!e.inWater });
      }
      const rec = H.by.get(e);
      let d = 1e9;
      for (const p of living) d = Math.min(d, dist(e, p));
      if (rec.t5 == null && d < 5) rec.t5 = clock;
      if (rec.t25 == null && d < 2.5) rec.t25 = clock;
      const last = H.lastPos.get(e);
      const moved = last ? Math.hypot(e.x - last.x, e.y - last.y) : 0;
      const spd = dt > 0 ? moved / dt : 0;
      H.lastPos.set(e, { x: e.x, y: e.y });
      H.walk += 1;
      if (e.inWater) H.water += 1;
      const tkt = !!e.tkt;
      if (e.st === 'idle' && !tkt) { H.idleS += spd; H.idleN += 1; }
      else if (tkt && (e.st === 'idle' || e.st === 'chase')) { H.lurchS += spd; H.lurchN += 1; }
      else if (e.st === 'chase' || e.st === 'idle') { H.flowS += spd; H.flowN += 1; }
      if (pc) {
        const ax = e.x - pc.x, ay = e.y - pc.y;
        const al = Math.hypot(ax, ay);
        if (al > 1e-6) {
          H.knock += ((e.kx || 0) * ax + (e.ky || 0) * ay) / al;
          H.knockN += 1;
        }
      }
    }
  };
  window.__hordeSummary = function () {
    const H = window.__horde;
    let n5 = 0, n25 = 0, s5 = 0, s25 = 0;
    for (const rec of H.by.values()) {
      if (rec.t5 != null) { n5 += 1; s5 += rec.t5 - rec.t0; }
      if (rec.t25 != null) { n25 += 1; s25 += rec.t25 - rec.t0; }
    }
    return {
      n: H.by.size,
      spawns: H.spawns,
      waterPct: H.walk ? H.water / H.walk : 0,
      idleSp: H.idleN ? H.idleS / H.idleN : 0,
      lurchSp: H.lurchN ? H.lurchS / H.lurchN : 0,
      flowSp: H.flowN ? H.flowS / H.flowN : 0,
      t5: n5 ? s5 / n5 : null,
      t5n: n5,
      t25: n25 ? s25 / n25 : null,
      t25n: n25,
      knockAway: H.knockN ? H.knock / H.knockN : 0,
      partyIn: H.partyN ? H.partyIn / H.partyN : 0,
    };
  };
  window.__warmup = function () {
    const near = () => {
      let n = 1e9;
      for (const e of ents) if (e.zombie && e.hp > 0) n = Math.min(n, Math.hypot(e.x - ctrl.x, e.y - ctrl.y));
      return n;
    };
    window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
    let i = 0;
    for (; i < 45 * 60 && near() > 12; i++) {
      window.__pinLook();
      update(1 / 60);
      window.__hordeTick((i + 1) / 60, 1 / 60);
    }
    return i / 60;
  };
  window.__snap = function (clock) {
    const AI_DIST = { close: { min: 0, max: 1.5 }, mid: { min: 2.2, max: 4.0 }, far: { min: 4.5, max: 6.5 } };
    const members = party.map(m => {
      const foe = m.foeT;
      const foeD = foe && foe.hp > 0 ? dist(m, foe) : null;
      const distId = (m.rts && m.rts.dist) || 'mid';
      const band = AI_DIST[distId] || AI_DIST.mid;
      const patient = m.healT;
      let nZ = 1e9;
      for (const e of ents) {
        if (!e.zombie || e.hp <= 0) continue;
        nZ = Math.min(nZ, dist(m, e));
      }
      let goal = 'idle';
      if (m.blocking) goal = 'block';
      else if (patient && patient.hp / patient.maxhp < 0.58) goal = 'heal';
      else if (foe && foe.hp > 0) {
        if (foeD < band.min) goal = 'back';
        else if (foeD > band.max) goal = 'in';
        else goal = 'band';
      } else if (m.ai) goal = 'form';
      else goal = 'stand';
      return {
        c: window.__memberClass(m),
        ctrl: m === ctrl,
        x: +m.x.toFixed(3),
        y: +m.y.toFixed(3),
        face: +m.face.toFixed(3),
        hp: +m.hp.toFixed(2),
        foe: foe && foe.hp > 0 ? (foe.slot != null ? foe.slot : ents.indexOf(foe)) : null,
        foeD: foeD != null ? +foeD.toFixed(3) : null,
        dist: distId,
        bMin: band.min,
        bMax: band.max,
        goal,
        heal: patient ? window.__memberClass(patient) : null,
        dLead: +dist(m, ctrl).toFixed(3),
        dNear: nZ < 1e9 ? +nZ.toFixed(3) : null,
        tune: m.playing ? (m.playing.id || m.instrument || true) : null,
      };
    });
    const zT = {};
    let zN = 0;
    let knightCrowd = 0;
    const near = [];
    const living = party.filter(p => p.hp > 0);
    const knight = living.find(p => window.__memberClass(p) === 'knight') || ctrl;
    let tktOnKnight = 0;
    let closestD = 1e9;
    let closest = null;
    for (const e of ents) {
      if (!e.zombie || e.hp <= 0) continue;
      zN += 1;
      let best = living[0], bd = 1e9;
      for (const p of living) {
        const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
        if (d < bd) { bd = d; best = p; }
      }
      const cls = best ? window.__memberClass(best) : '?';
      zT[cls] = (zT[cls] || 0) + 1;
      const dK = Math.hypot(e.x - knight.x, e.y - knight.y);
      if (dK < closestD) {
        closestD = dK;
        closest = e;
      }
      if (dK < 2) knightCrowd += 1;
      const tkt = e.tkt ? window.__memberClass(e.tkt) : null;
      if (tkt === 'knight') tktOnKnight += 1;
      if (dK < 2.5) {
        near.push({
          d: +dK.toFixed(2),
          st: e.st,
          tgt: cls,
          slot: e.slot != null ? e.slot : ents.indexOf(e),
          tkt,
          wait: +(e.tktWait || 0).toFixed(3),
          swung: !!e.tktSwung,
          rush: clock < (e.tktRush || 0),
        });
      }
    }
    near.sort((a, b) => a.d - b.d);
    return {
      t: +clock.toFixed(3),
      ctrlFace: +ctrl.face.toFixed(3),
      members,
      zN,
      zT,
      knightCrowd,
      near5: near,
      near,
      tktOnKnight,
      closestD: closest ? +closestD.toFixed(2) : null,
      closestSt: closest ? closest.st : null,
      closestTkt: closest && closest.tkt ? window.__memberClass(closest.tkt) : null,
      closestTgt: closest && closest.target ? window.__memberClass(closest.target) : null,
    };
  };
`;

function parseLuau(out) {
  const ticks = [];
  let start = null;
  let horde = null;
  for (const line of out.split('\n')) {
    if (!line.startsWith('JSON ')) continue;
    const sp = line.indexOf(' ', 5);
    const kind = line.slice(5, sp);
    const payload = JSON.parse(line.slice(sp + 1));
    if (kind === 'start') start = payload;
    if (kind === 'tick') ticks.push(payload);
    if (kind === 'horde') horde = payload;
  }
  return { start, ticks, horde };
}

function byClass(tick) {
  const o = {};
  for (const m of tick.members || []) o[m.c] = m;
  return o;
}

function firstDiff(webTicks, rbxTicks) {
  const diffs = [];
  let wi = 0;
  for (const rt of rbxTicks) {
    while (wi + 1 < webTicks.length && Math.abs(webTicks[wi + 1].t - rt.t) < Math.abs(webTicks[wi].t - rt.t)) {
      wi += 1;
    }
    const wt = webTicks[wi];
    if (!wt) continue;
    const wM = byClass(wt);
    const rM = byClass(rt);
    const classes = [...new Set([...Object.keys(wM), ...Object.keys(rM)])];
    for (const c of classes) {
      const w = wM[c],
        r = rM[c];
      if (!w || !r) {
        diffs.push({ t: rt.t, who: c, field: 'present', web: !!w, rbx: !!r, rule: 'same party roster' });
        continue;
      }
      const keys = ['goal', 'dist', 'heal'];
      for (const k of keys) {
        if (w[k] !== r[k] && !(w[k] == null && r[k] == null)) {
          diffs.push({ t: rt.t, who: c, field: k, web: w[k], rbx: r[k], w, r });
        }
      }
      if (w.foeD != null && r.foeD != null && Math.abs(w.foeD - r.foeD) > 1.5) {
        diffs.push({ t: rt.t, who: c, field: 'foeD', web: w.foeD, rbx: r.foeD, w, r });
      }
      if (w.dNear != null && r.dNear != null && Math.abs(w.dNear - r.dNear) > 1.5) {
        diffs.push({ t: rt.t, who: c, field: 'dNear', web: w.dNear, rbx: r.dNear, w, r });
      }
    }
    const wZ = wt.zT || {},
      rZ = rt.zT || {};
    for (const c of [...new Set([...Object.keys(wZ), ...Object.keys(rZ)])]) {
      const a = wZ[c] || 0,
        b = rZ[c] || 0;
      if (Math.abs(a - b) >= 3) {
        diffs.push({ t: rt.t, who: 'zombies', field: 'target:' + c, web: a, rbx: b });
      }
    }
    const wC = wt.knightCrowd || 0,
      rC = rt.knightCrowd || 0;
    if (Math.abs(wC - rC) >= 2) {
      diffs.push({
        t: rt.t,
        who: 'zombies',
        field: 'knightCrowd',
        web: wC,
        rbx: rC,
        wNear: (wt.near5 || []).map(n => n.d + '/' + n.st + '/' + n.tgt).join(','),
        rNear: (rt.near5 || []).map(n => n.d + '/' + n.st + '/' + n.tgt).join(','),
      });
    }
    if (diffs.length) return diffs;
  }
  return diffs;
}

function fmtNear(n) {
  if (!n) return '';
  return `${n.d}/${n.st}/tgt=${n.tgt}/tkt=${n.tkt || '-'} wait=${n.wait} ${n.swung ? 'swung' : ''}${n.rush ? ' rush' : ''}`;
}

function firstTicketDiff(webTicks, rbxTicks) {
  let wi = 0;
  let started = false;
  for (const rt of rbxTicks) {
    while (wi + 1 < webTicks.length && Math.abs(webTicks[wi + 1].t - rt.t) < Math.abs(webTicks[wi].t - rt.t)) {
      wi += 1;
    }
    const wt = webTicks[wi];
    if (!wt) continue;
    const wNear = wt.near || wt.near5 || [];
    const rNear = rt.near || rt.near5 || [];
    const wIn = wNear.length > 0;
    const rIn = rNear.length > 0;
    if (!started) {
      if (!wIn && !rIn) continue;
      started = true;
      return {
        t: rt.t,
        first: true,
        webN: wNear.length,
        rbxN: rNear.length,
        webTkt: wt.tktOnKnight || 0,
        rbxTkt: rt.tktOnKnight != null ? rt.tktOnKnight : rt.tktHeld,
        webHeld: wt.tktHeld,
        rbxHeld: rt.tktHeld,
        webUsed: wt.tktUsed,
        rbxUsed: rt.tktUsed,
        wNear: wNear.map(fmtNear),
        rNear: rNear.map(fmtNear),
      };
    }
  }
  return null;
}

function nextTicketMismatch(webTicks, rbxTicks) {
  let wi = 0;
  let started = false;
  for (const rt of rbxTicks) {
    while (wi + 1 < webTicks.length && Math.abs(webTicks[wi + 1].t - rt.t) < Math.abs(webTicks[wi].t - rt.t)) {
      wi += 1;
    }
    const wt = webTicks[wi];
    if (!wt) continue;
    const wNear = wt.near || wt.near5 || [];
    const rNear = rt.near || rt.near5 || [];
    if (!started) {
      if (!wNear.length && !rNear.length) continue;
      started = true;
    }
    const wTkt = wt.tktOnKnight || 0;
    const rTkt = rt.tktOnKnight != null ? rt.tktOnKnight : rt.tktHeld || 0;
    const wHold = wNear.filter(n => !n.tkt && n.st !== 'wind' && n.st !== 'rec' && n.st !== 'recover').length;
    const rHold = rNear.filter(n => !n.tkt && n.st !== 'wind' && n.st !== 'rec' && n.st !== 'recover').length;
    const wLurch = wNear.filter(n => n.tkt === 'knight' && (n.st === 'chase' || n.st === 'idle')).length;
    const rLurch = rNear.filter(n => n.tkt === 'knight' && (n.st === 'chase' || n.st === 'idle')).length;
    if (wTkt !== rTkt || Math.abs(wHold - rHold) >= 2 || Math.abs(wLurch - rLurch) >= 2) {
      return {
        t: rt.t,
        webTkt: wTkt,
        rbxTkt: rTkt,
        webHold: wHold,
        rbxHold: rHold,
        webLurch: wLurch,
        rbxLurch: rLurch,
        wNear: wNear.map(fmtNear),
        rNear: rNear.map(fmtNear),
      };
    }
  }
  return null;
}

const RULE = {
  goal: 'js/11-update.js after aiCleric/aiRetreat: mid band 2.2–4.0, close walks to reach*0.9, no foe → formation formOffset',
  dist: 'js/03-party.js rts.dist = c.aiDist || AI_CLASS_DEFAULTS',
  heal: 'js/53-clericai.js healTarget / needsHealNow (urgent 0.58)',
  foeD: 'js/11-update.js nearestFoe + AI_DIST band walk',
  dNear: 'companions walking toward the horde vs staying in band/formation',
  'target:cleric': 'js/11-update.js updateZombie: nearest living by d², first in party on a tie (strict <)',
  'target:barbarian': 'js/11-update.js updateZombie nearest d²',
  'target:knight': 'js/11-update.js updateZombie nearest d²',
  'target:mage': 'js/11-update.js updateZombie nearest d²',
};

(async () => {
  console.log(`ai-trace seed=${SEED} seconds=${SECONDS} classWant=${CLASS_WANT || 'default'}`);
  const args = ['--codegen', 'parity-party.luau', '-a', 'trace', String(SEED), String(SECONDS)];
  if (CLASS_WANT) args.push(CLASS_WANT);
  const luauOut = execFileSync(luauBin(), args, {
    cwd: path.join(root, 'roblox/game'),
    encoding: 'utf8',
    maxBuffer: 32e6,
    timeout: 180000,
  });
  const rbx = parseLuau(luauOut);
  console.log(
    `roblox ticks=${rbx.ticks.length} start zN=${rbx.start && rbx.start.zN} warmup=${rbx.start && rbx.start.warmup}`
  );

  const { server, base } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
    await page.evaluate(() => {
      window.__game.paused = true;
    });
    const web = await page.evaluate(
      ({ seed, seconds, classWant, boot }) => {
        eval(boot);
        window.__bootFight(seed, 'knight,mage,cleric,barbarian');
        if (classWant) window.__setClass(classWant);
        window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
        const warmup = window.__warmup();
        const ticks = [];
        window.__pinLook();
        ticks.push(window.__snap(0));
        const frames = Math.round(seconds * 60);
        for (let i = 1; i <= frames; i++) {
          window.__pinLook();
          update(1 / 60);
          window.__hordeTick(warmup + i / 60, 1 / 60);
          if (i % 2 === 0) ticks.push(window.__snap(i / 60));
        }
        return {
          start: {
            seed,
            ctrl: window.__memberClass(ctrl),
            members: party.map(m => ({
              class: window.__memberClass(m),
              ctrl: m === ctrl,
              x: m.x,
              y: m.y,
              face: m.face,
              hp: m.hp,
            })),
            warmup,
          },
          ticks,
          horde: window.__hordeSummary(),
        };
      },
      { seed: SEED, seconds: SECONDS, classWant: CLASS_WANT || null, boot: WEB_BOOT }
    );
    console.log(`web ticks=${web.ticks.length} warmup=${web.start && web.start.warmup}`);
    const fmtH = h => {
      if (!h) return '(none)';
      const sp = (h.spawns || [])
        .slice(0, 8)
        .map(s => `t=${s.t} (${s.x},${s.y})${s.wet ? ' wet' : ''}`)
        .join('; ');
      return [
        `n=${h.n} water%=${(h.waterPct * 100).toFixed(1)} idleSp=${h.idleSp.toFixed(3)} lurchSp=${h.lurchSp.toFixed(3)} flowSp=${h.flowSp.toFixed(3)}`,
        `  spawn→d<5 ${h.t5 != null ? h.t5.toFixed(2) + 's n=' + h.t5n : '-'}  spawn→d<2.5 ${h.t25 != null ? h.t25.toFixed(2) + 's n=' + h.t25n : '-'}`,
        `  knockAway=${h.knockAway.toFixed(3)} partyIn=${h.partyIn.toFixed(4)}`,
        `  first spawns: ${sp}`,
      ].join('\n');
    };
    console.log('\n## Horde approach (warmup + fight, same seed)\n');
    console.log('web  ' + fmtH(web.horde));
    console.log('rbx  ' + fmtH(rbx.horde));
    const diffs = firstDiff(web.ticks, rbx.ticks);
    const firstIn = firstTicketDiff(web.ticks, rbx.ticks);
    const tktMis = nextTicketMismatch(web.ticks, rbx.ticks);
    console.log('\n## Tickets: first zombie within 2.5 of the Knight\n');
    if (!firstIn) {
      console.log('no zombie entered 2.5 of the knight in this window');
    } else {
      console.log(
        `t=${firstIn.t.toFixed(3)}s  near web=${firstIn.webN} rbx=${firstIn.rbxN}  tktOnKnight web=${firstIn.webTkt} rbx=${firstIn.rbxTkt}  deskHeld web=${firstIn.webHeld} rbx=${firstIn.rbxHeld}`
      );
      console.log('  web near ' + (firstIn.wNear || []).join(' | '));
      console.log('  rbx near ' + (firstIn.rNear || []).join(' | '));
    }
    console.log('\n## Tickets: first mismatch (count on knight / waiters / lurched holders)\n');
    if (!tktMis) {
      console.log('none (ticket counts, waiter counts, lurch counts stay within 1)');
    } else {
      console.log(
        `t=${tktMis.t.toFixed(3)}s  tktOnKnight web=${tktMis.webTkt} rbx=${tktMis.rbxTkt}  waiters web=${tktMis.webHold} rbx=${tktMis.rbxHold}  lurch web=${tktMis.webLurch} rbx=${tktMis.rbxLurch}`
      );
      console.log('  web near ' + (tktMis.wNear || []).join(' | '));
      console.log('  rbx near ' + (tktMis.rNear || []).join(' | '));
    }
    if (firstIn) {
      let wiM = 0;
      while (
        wiM + 1 < web.ticks.length &&
        Math.abs(web.ticks[wiM + 1].t - firstIn.t) < Math.abs(web.ticks[wiM].t - firstIn.t)
      ) {
        wiM += 1;
      }
      const wtM = web.ticks[wiM];
      const rtM = rbx.ticks.find(t => Math.abs(t.t - firstIn.t) < 0.02) || rbx.ticks[0];
      console.log('\n## Party at first knight contact\n');
      console.log('class | web x,y dLead dNear goal | rbx x,y dLead dNear goal');
      const wPM = byClass(wtM || { members: [] });
      const rPM = byClass(rtM || { members: [] });
      for (const c of ['knight', 'mage', 'cleric', 'barbarian']) {
        const w = wPM[c],
          r = rPM[c];
        if (!w && !r) continue;
        console.log(
          `${c} | ${w ? w.x.toFixed(2) + ',' + w.y.toFixed(2) + ' lead=' + w.dLead + ' near=' + w.dNear + ' ' + w.goal : '-'} | ${r ? r.x.toFixed(2) + ',' + r.y.toFixed(2) + ' lead=' + r.dLead + ' near=' + r.dNear + ' ' + r.goal : '-'}`
        );
      }
    }
    console.log('\n## Closest-to-knight around first contact (2s window)\n');
    console.log('t | web d | rbx d | web st/tkt/tgt | rbx st/tkt/tgt | web crowd | rbx crowd | web tktN | rbx tktN');
    if (firstIn) {
      const t0 = firstIn.t;
      let wi2 = 0;
      let n = 0;
      for (const rt of rbx.ticks) {
        if (rt.t < t0 - 0.2) continue;
        if (rt.t > t0 + 2.2) break;
        while (
          wi2 + 1 < web.ticks.length &&
          Math.abs(web.ticks[wi2 + 1].t - rt.t) < Math.abs(web.ticks[wi2].t - rt.t)
        ) {
          wi2 += 1;
        }
        const wt = web.ticks[wi2];
        if (!wt) continue;
        n += 1;
        if (n % 2 !== 1 && rt.t > t0 + 0.15) continue;
        console.log(
          `${rt.t.toFixed(3)} | ${wt.closestD} | ${rt.closestD} | ${wt.closestSt}/${wt.closestTkt || '-'}/${wt.closestTgt || '-'} | ${rt.closestSt}/${rt.closestTkt || '-'}/${rt.closestTgt || '-'} | ${wt.knightCrowd} | ${rt.knightCrowd} | ${wt.tktOnKnight || 0} | ${rt.tktOnKnight || 0}`
        );
      }
    }
    console.log('\n## First differences (matched to Roblox 30 Hz clock)\n');
    if (!diffs.length) {
      console.log('none within the window (goal/dist/heal equal; foeD/dNear within 1.5; zombie class counts within 2)');
    } else {
      const seen = new Set();
      let n = 0;
      for (const d of diffs) {
        const k = d.who + ':' + d.field;
        if (seen.has(k)) continue;
        seen.add(k);
        n += 1;
        const rule = RULE[d.field] || RULE[d.who + ':' + d.field] || 'see web companion/zombie AI';
        console.log(`t=${d.t.toFixed(3)}s  ${d.who}  ${d.field}: web=${d.web}  rbx=${d.rbx}`);
        console.log(`  rule: ${rule}`);
        if (d.w && d.r) {
          console.log(
            `  web x=${d.w.x} y=${d.w.y} foeD=${d.w.foeD} dNear=${d.w.dNear} dLead=${d.w.dLead} dist=${d.w.dist}`
          );
          console.log(
            `  rbx x=${d.r.x} y=${d.r.y} foeD=${d.r.foeD} dNear=${d.r.dNear} dLead=${d.r.dLead} dist=${d.r.dist}`
          );
        }
        if (d.wNear || d.rNear) {
          console.log(`  web near ${d.wNear}`);
          console.log(`  rbx near ${d.rNear}`);
        }
        if (n >= 8) break;
      }
    }
    const w0 = web.ticks[0],
      r0 = rbx.ticks[0];
    console.log('\n## t=0 after warmup\n');
    console.log(`ctrlFace web=${w0 && w0.ctrlFace} rbx=${r0 && r0.ctrlFace}`);
    console.log('class | web x,y | rbx x,y | web goal | rbx goal | web dNear | rbx dNear');
    const wM = byClass(w0 || { members: [] });
    const rM = byClass(r0 || { members: [] });
    for (const c of ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'bard', 'carpenter']) {
      const w = wM[c],
        r = rM[c];
      if (!w && !r) continue;
      console.log(
        `${c} | ${w ? w.x.toFixed(2) + ',' + w.y.toFixed(2) : '-'} | ${r ? r.x.toFixed(2) + ',' + r.y.toFixed(2) : '-'} | ${w ? w.goal : '-'} | ${r ? r.goal : '-'} | ${w && w.dNear != null ? w.dNear.toFixed(2) : '-'} | ${r && r.dNear != null ? r.dNear.toFixed(2) : '-'}`
      );
    }
    const mid = web.ticks[Math.floor(web.ticks.length / 2)];
    const rmid = rbx.ticks[Math.floor(rbx.ticks.length / 2)];
    console.log('\n## mid-fight zombie targets\n');
    console.log('web zT', mid && mid.zT, 'zN', mid && mid.zN);
    console.log('rbx zT', rmid && rmid.zT, 'zN', rmid && rmid.zN);
    const bardW = web.ticks.filter(t => (t.members || []).some(m => m.c === 'bard'));
    const bardR = rbx.ticks.filter(t => (t.members || []).some(m => m.c === 'bard'));
    if (bardW.length && bardR.length) {
      console.log('\n## Bard tune choices (matched 30 Hz ticks)\n');
      let same = 0,
        n = 0,
        shown = 0;
      for (let i = 0; i < Math.min(bardW.length, bardR.length); i++) {
        const wt = (bardW[i].members.find(m => m.c === 'bard') || {}).tune || null;
        const rt = (bardR[i].members.find(m => m.c === 'bard') || {}).tune || null;
        n += 1;
        if (wt === rt) same += 1;
        if ((wt || rt) && shown < 16) {
          shown += 1;
          console.log(`t=${bardR[i].t} web=${wt} rbx=${rt}`);
        }
      }
      console.log(`same instrument ${same}/${n} (null = not playing)`);
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => {
  console.error('FAIL ' + (e.stack || e));
  process.exit(1);
});
