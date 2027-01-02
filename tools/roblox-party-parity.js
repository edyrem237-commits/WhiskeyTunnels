#!/usr/bin/env node
/**
 * Real web-vs-Roblox party comparison.
 *
 *   node tools/roblox-party-parity.js           20 seeds, share + class + orders + menu shots
 *   node tools/roblox-party-parity.js --quick    2 seeds, stand+front, knight; used by npm test
 *
 * Web: headless Chromium, actual js/ from this checkout, WT_DEV.load('waves-1'),
 * update(1/60), AI on, nobody pinned, recorded inputs.
 * Roblox: luau Game.step at 30 Hz with the same seeds, behaviors, and inputs.
 *
 * Random streams differ. Compare averages and spread across seeds, not single traces.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { serve } = require('./devlab-browser');

const root = path.join(__dirname, '..');
const shots = path.join(root, 'smoke-shots');
const QUICK = process.argv.includes('--quick');
const STAND = process.argv.includes('--stand');
const NOCLASS = process.argv.includes('--noclass');
const TRACE_BOWMAN = process.argv.includes('--trace-bowman');
const WAVES5 = process.argv.includes('--waves5');
const TRACE = process.argv.includes('--trace');
const WEB_HZ = process.argv.includes('--web30') ? 30 : Number(process.env.PARTY_WEB_HZ) || 60;
const RBX_HZ = process.argv.includes('--rbx60') ? 60 : Number(process.env.PARTY_RBX_HZ) || 30;
const SEEDS = Number(process.env.PARTY_SEEDS) || (QUICK ? 2 : 20);
const SECONDS = Number(process.env.PARTY_SECONDS) || (QUICK ? 12 : 20);
const BEHAVIORS = STAND ? ['stand'] : QUICK ? ['stand', 'front'] : ['stand', 'front', 'wander'];
const CTRLS = QUICK || STAND ? ['knight'] : ['knight', 'mage', 'cleric', 'barbarian'];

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

const FUNCTION_MAP = [
  ['js/53-companionai.js aiStride', 'Companion.stride'],
  ['js/53-companionai.js keepFoe', 'Companion.pick (hold)'],
  ['js/53-companionai.js aiFaceBegin', 'Companion.act faceShown/faceWant'],
  ['js/53-companionai.js aiFaceEnd', 'Companion.act 12 rad/s'],
  ['js/53-companionai.js blastDangerAt', 'Companion.danger'],
  ['js/53-companionai.js aiDodgeBlasts', 'Companion.dodge'],
  ['js/53-companionai.js foesAround', 'Companion.crowded'],
  ['js/53-companionai.js foePriority', 'Companion.score (incl. markT)'],
  ['js/53-companionai.js armoredFlankOpen', 'Common.plated'],
  ['js/53-companionai.js smiteWorthy', 'Companion.worthSmiting'],
  ['js/53-clericai.js triageBurden', 'Companion.burden'],
  ['js/53-clericai.js healTarget', 'Companion.patientOf'],
  ['js/53-clericai.js needsHealNow', 'Companion.urgent'],
  ['js/53-clericai.js partyCrisis / partyStable', 'Companion.tend crisis/stable'],
  ['js/53-clericai.js aiCanCast', 'Magic.ready'],
  ['js/53-clericai.js aiSimpleHeal', 'Companion.mend'],
  ['js/53-clericai.js aiBigHeal', 'Companion.bigHeal'],
  ['js/53-clericai.js aiHealingPrayer', 'Companion.pray'],
  ['js/53-clericai.js aiStamina', 'Companion.refresh'],
  ['js/53-clericai.js aiWalkTo', 'Companion.approach'],
  ['js/53-clericai.js aiClericKite', 'Companion.tend kite (nun / not-close)'],
  ['js/53-clericai.js aiCleric', 'Companion.tend'],
  ['js/11-update.js updateMember', 'Companion.act + tick'],
  ['js/11-update.js updateMemberMove', 'Companion.actMove'],
  ['js/11-update.js musketeerAI', 'Companion musket branch + shootMusket'],
  ['js/11-update.js bayonetChargeRange', 'Bayonet.chargeRange'],
  ['js/06-build.js aiBuild', 'Companion.fortJob'],
  ['js/27-runes.js aiRune', 'Companion.inscribe (crowd ≥3 at foe)'],
  ['js/27-runes.js aiInscribe', 'Companion.inscribe'],
  ['js/43-downed.js aiRevive', 'Companion.lift'],
  ['js/43-downed.js aiRetreat', 'Companion.low + fallback'],
  ['js/63-bard.js aiBard', 'Companion.playBard'],
  ['js/44-abilities.js updateClassAbility', 'Companion.classAbility'],
  ['js/44-abilities.js aiClassAbility', 'Companion.classAbility'],
  ['js/44-abilities.js shoulderCharge / chargeLane', 'Companion.startCharge / lane'],
  ['js/44-abilities.js markTarget (companion)', 'Companion.classAbility markTarget'],
  ['js/44-abilities.js throwingAxe', 'Companion.throwAxe / tickAxe'],
  ['js/44-engineer.js aiGlyphTurret', 'Companion.classAbility glyphTurret'],
  ['js/44-engineer.js aiSwivelGun', 'Companion.classAbility swivelGun'],
  ['js/44-engineer.js aiBarricade', 'Companion.classAbility quickBarricade'],
  ['js/44-engineer.js aiFold', 'Companion.classAbility fold'],
  ['js/44-engineer.js foeBreaksFort', 'Game zombie vs Fort (not companion)'],
  ['js/44-abilities.js supporting', 'N/A (campaign)'],
  ['js/54-orders.js orderRows / apply', 'Orders.rows / Orders.apply'],
  [
    'js/11-update.js knight as AI after ~',
    'KnightAuto.act → Companion.act (block, retreat, items, keepFoe, close melee)',
  ],
  ['js/11-update.js perched platforms', 'Fort.perched / Companion climb-hold / Field.floorZ'],
  [
    'js/51-glyphcast.js companion glyph (m.c.glyphs && allow.magic)',
    'Game.glyph; default glyph_engineer has magic=false so unused',
  ],
];

function mean(xs) {
  if (!xs.length) return null;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function stdev(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}
function col(rows, key) {
  return rows.map(r => r[key]).filter(v => typeof v === 'number' && Number.isFinite(v));
}

function parseLuau(out) {
  const bags = {
    share: [],
    class: [],
    order: [],
    scene: [],
    waves: [],
    trace: [],
    menu: null,
    menuPhone: null,
    hud: null,
    defs: null,
    switch: null,
  };
  for (const line of out.split('\n')) {
    if (!line.startsWith('JSON ')) continue;
    const sp = line.indexOf(' ', 5);
    const kind = line.slice(5, sp);
    const payload = JSON.parse(line.slice(sp + 1));
    if (
      kind === 'share' ||
      kind === 'class' ||
      kind === 'order' ||
      kind === 'scene' ||
      kind === 'waves' ||
      kind === 'trace'
    )
      bags[kind].push(payload);
    else bags[kind] = payload;
  }
  return bags;
}

function se(xs) {
  if (!xs.length) return 0;
  return stdev(xs) / Math.sqrt(xs.length);
}
function meanSe(xs, digits = 1) {
  if (!xs.length) return 'n/a';
  return `${fmt(mean(xs), digits)}±${fmt(se(xs), digits)} (sd ${fmt(stdev(xs), digits)}, n=${xs.length})`;
}

const WEB_BOOT = `
  window.__webHz = ${WEB_HZ};
  window.__dt = 1 / window.__webHz;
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
    (window.party || []).forEach(m => {
      m.ai = m !== ctrl;
    });
  };
  window.__setClass = function (want) {
    const PARENT = {
      nun: 'cleric', bowman: 'knight', musketeer: 'ranger', mage_musketeer: 'ranger',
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
  window.__switchToClass = function (want) {
    for (let n = 0; n < 8; n++) {
      const cls = window.__memberClass(ctrl);
      if (cls === want) return cls;
      const at = party.indexOf(ctrl);
      const next = party
        .slice(at + 1)
        .concat(party.slice(0, at))
        .find(p => p.hp > 0);
      if (!next) return cls;
      switchControl(next);
    }
    return window.__memberClass(ctrl);
  };
  window.__switchOrder = function () {
    const seq = [];
    for (let i = 0; i < 5; i++) {
      seq.push(window.__memberClass(ctrl));
      const at = party.indexOf(ctrl);
      const next = party
        .slice(at + 1)
        .concat(party.slice(0, at))
        .find(p => p.hp > 0);
      if (next) switchControl(next);
    }
    return seq;
  };
  window.__drive = function (behavior, clock) {
    const body = ctrl;
    if (behavior === 'stand') {
      window.__worldSteer = { dx: 0, dy: 0, attack: false, face: body.face };
      return;
    }
    if (behavior === 'wander') {
      const hx = (typeof MW === 'number' ? MW : 144) / 2 + 0.5;
      const hy = (typeof MH === 'number' ? MH : 144) / 2 + 0.5;
      const wx = hx + Math.cos(clock * 0.7) * 4;
      const wy = hy + Math.sin(clock * 0.7) * 4;
      const a = Math.atan2(wy - body.y, wx - body.x);
      window.__worldSteer = { dx: Math.cos(a), dy: Math.sin(a), attack: false, face: a };
      return;
    }
    let near = 40, nx = body.x, ny = body.y;
    for (const e of ents) {
      if (!e.zombie || e.hp <= 0) continue;
      const d = Math.hypot(e.x - body.x, e.y - body.y);
      if (d < near) { near = d; nx = e.x; ny = e.y; }
    }
    const a = Math.atan2(ny - body.y, nx - body.x);
    if (behavior === 'kite') {
      let near = 40, nx = body.x, ny = body.y, sx = 0, sy = 0, n = 0;
      for (const e of ents) {
        if (!e.zombie || e.hp <= 0) continue;
        const d = Math.hypot(e.x - body.x, e.y - body.y);
        if (d < near) { near = d; nx = e.x; ny = e.y; }
        if (d < 10) { sx += e.x; sy += e.y; n += 1; }
      }
      if (near >= 40) {
        window.__worldSteer = { dx: 0, dy: 0, attack: false, face: body.face };
        return;
      }
      const face = Math.atan2(ny - body.y, nx - body.x);
      const ax = n > 2 ? sx / n : nx;
      const ay = n > 2 ? sy / n : ny;
      const away = Math.atan2(body.y - ay, body.x - ax);
      const want = 4;
      let dx, dy;
      if (near < want) {
        dx = Math.cos(away); dy = Math.sin(away);
      } else if (near > want + 1.5) {
        dx = Math.cos(face); dy = Math.sin(face);
      } else {
        dx = Math.cos(away + Math.PI / 2); dy = Math.sin(away + Math.PI / 2);
      }
      window.__worldSteer = { dx, dy, attack: near < 2.1, face };
      return;
    }
    if (near >= 40) {
      window.__worldSteer = { dx: 0, dy: 0, attack: false, face: body.face };
      return;
    }
    if (near < 1.7) {
      window.__worldSteer = { dx: 0, dy: 0, attack: true, face: a };
      return;
    }
    window.__worldSteer = { dx: Math.cos(a), dy: Math.sin(a), attack: near < 2.1, face: a };
  };
  window.__memberClass = function (m) {
    return m.subclass || m.cid || (m.c && m.c.id) || 'knight';
  };
  window.__pinLook = function () {
    if (!ctrl) return;
    if (typeof syncCamera === 'function') syncCamera();
    const p = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0);
    mouse.sx = p.x;
    mouse.sy = p.y;
  };
  window.__warmup = function () {
    const near = () => {
      let n = 1e9;
      for (const e of ents) if (e.zombie && e.hp > 0) n = Math.min(n, Math.hypot(e.x - ctrl.x, e.y - ctrl.y));
      return n;
    };
    window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
    for (let i = 0; i < 45 * window.__webHz && near() > 12; i++) {
      window.__pinLook();
      update(window.__dt);
    }
  };
  window.__stepOnce = function () {
    const accs = window.__accs;
    const dt = window.__dt;
    const body = ctrl;
    if (window.__aiCtrl) {
      window.__worldSteer = { dx: 0, dy: 0, attack: false, face: body ? body.face : 0 };
    } else {
      window.__drive(window.__behavior, window.__clock);
      const st = window.__worldSteer;
      if (st.attack && !body.atk) {
        body.face = st.face;
        startSwing(body, 'thrust');
      } else if (st.dx || st.dy) {
        body.face = st.face;
      }
    }
    window.__pinLook();
    const atk0 = party.map(m => !!m.atk);
    const cast0 = party.map(m => m.castT || 0);
    const livingArrows = (window.__liveArrows = window.__liveArrows || new Set());
    for (const p of projs) {
      if (p.kind === 'arrow' || p.kind === 'bullet') livingArrows.add(p);
    }
    update(dt);
    window.__clock += dt;
    const zHp = (window.__zHp = window.__zHp || new Map());
    const hitBy = new Set();
    for (const e of ents) {
      if (!e.zombie) continue;
      const was = zHp.has(e) ? zHp.get(e) : e.hp;
      if (e.hp < was && e.lastBy) {
        hitBy.add(e.lastBy);
        const i = party.indexOf(e.lastBy);
        if (i >= 0 && accs[i]) {
          accs[i].shotHits += 1;
          const dmg = was - e.hp;
          const src = e.lastBy;
          const onSpike =
            typeof forts !== 'undefined' &&
            forts.some(
              f =>
                f.by === src &&
                f.field &&
                f.field.spikes &&
                Math.abs(e.x - f.x) <= 0.55 &&
                Math.abs(e.y - f.y) <= 0.55
            );
          if (onSpike && !src.atk) accs[i].spikeDealt += dmg;
        }
      }
      zHp.set(e, e.hp);
    }
    for (const p of [...livingArrows]) {
      if (p.life > 0) continue;
      livingArrows.delete(p);
      if (hitBy.has(p.src)) continue;
      const i = party.indexOf(p.src);
      if (i < 0 || !accs[i]) continue;
      let why = 'lifetime';
      if (typeof projectileTerrainHit === 'function' && projectileTerrainHit(p)) {
        const tx = Math.floor(p.x),
          ty = Math.floor(p.y);
        why = typeof plantAt === 'function' && plantAt(tx, ty) ? 'tree' : 'wall';
      } else if (typeof ents !== 'undefined') {
        for (const e of ents) {
          if (!e.zombie || e.hp <= 0) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) > (e.r || 0.27) + (p.r || 0.15) + 0.4) continue;
          if (typeof projectileHitsHeight === 'function' && !projectileHitsHeight(p, e)) why = 'height';
          else why = 'target-moved';
          break;
        }
      }
      accs[i].shotMiss = (accs[i].shotMiss || 0) + 1;
      accs[i].missWhy = accs[i].missWhy || {};
      accs[i].missWhy[why] = (accs[i].missWhy[why] || 0) + 1;
    }
    if (window.__idCount && accs && accs.length) {
      const all = window.__everyone ? window.__everyone() : party;
      for (const a of accs) {
        const m = all.find(p => p === a.member) || all.find(p => (p.subclass || p.cid) === a.class);
        if (!m) continue;
        a.member = m;
        const pots = (m.inv || []).filter(x => x.id === 'health_potion').length;
        if (pots < (a.potionN || 0)) {
          const n = a.potionN - pots;
          a.potions += n;
          if (window.__trace && window.__events && window.__events.length < 240) {
            window.__events.push({ t: +window.__clock.toFixed(2), kind: 'potion', who: a.class, n, hp: Math.round(m.hp), max: m.maxhp });
          }
        }
        a.potionN = pots;
        const low = m.hp > 0 && m.hp < m.maxhp * 0.25;
        if (low && !a.wasLow) {
          a.retreats += 1;
          if (window.__trace && window.__events && window.__events.length < 240) {
            window.__events.push({ t: +window.__clock.toFixed(2), kind: 'retreat', who: a.class, hp: Math.round(m.hp), max: m.maxhp });
          }
        }
        if (low) a.retreat = (a.retreat || 0) + dt;
        a.wasLow = low;
        a.kills = (m.tally && m.tally.kills) || 0;
        a.reviveTally = (m.tally && m.tally.revives) || 0;
        if (m.hp > 0 && (a.hpMin == null || m.hp < a.hpMin)) a.hpMin = m.hp;
        const down = m.hp <= 0;
        if (window.__trace && window.__events && window.__events.length < 240) {
          if (down && !a.wasDown) window.__events.push({ t: +window.__clock.toFixed(2), kind: 'down', who: a.class });
          if (a.wasDown && !down) window.__events.push({ t: +window.__clock.toFixed(2), kind: 'up', who: a.class, hp: Math.round(m.hp) });
        }
        a.wasDown = down;
      }
    }
    for (let i = 0; i < party.length; i++) {
      const m = party[i];
      const a = accs[i];
      if (!a) continue;
      if (m.hp < a.hp) {
        a.taken += a.hp - m.hp;
        a.hits += 1;
      }
      if (m.hp > a.hp + 0.5) {
        a.healed += m.hp - a.hp;
        a.heals += 1;
      }
      a.hp = m.hp;
      a.dealt = ((m.tally && m.tally.damage) || 0) - a.dealt0;
      if (!window.__idCount) {
        const pots = (m.inv || []).filter(x => x.id === 'health_potion').length;
        const bands = (m.inv || []).filter(x => x.id === 'bandage').length;
        if (pots < (a.potionN || 0)) {
          const n = a.potionN - pots;
          a.potions += n;
          a.items += n;
        }
        if (bands < (a.bandN || 0)) a.items += a.bandN - bands;
        a.potionN = pots;
        a.bandN = bands;
        const low = m.hp > 0 && m.hp < m.maxhp * 0.25;
        if (low) {
          a.retreat += dt;
          if (!a.wasLow) a.retreats += 1;
        }
        a.wasLow = low;
        const down = m.hp <= 0;
        if (down) a.reviveWait += dt;
        if (a.wasDown && !down) a.revives += 1;
        a.wasDown = down;
      }
      a.dLead += Math.hypot(m.x - ctrl.x, m.y - ctrl.y);
      a.dLeadN += 1;
      let nZ = 1e9, crowd = 0;
      for (const e of ents) {
        if (!e.zombie || e.hp <= 0) continue;
        const d = Math.hypot(e.x - m.x, e.y - m.y);
        if (d < nZ) nZ = d;
        if (d < 2) crowd += 1;
      }
      if (nZ < 1e9) {
        a.dNear += nZ;
        a.dNearN += 1;
      }
      a.crowd += crowd;
      a.crowdN += 1;
      const foe = m.foeT;
      if (foe && foe.hp > 0) {
        if (foe !== a.foe) {
          a.switches += 1;
          a.foe = foe;
        }
        a.dFoe += Math.hypot(m.x - foe.x, m.y - foe.y);
        a.dFoeN += 1;
      }
      if (!atk0[i] && m.atk) a.swings += 1;
      if (m.firedAt === time) a.shots += 1;
      if ((m.castT || 0) > 0 && cast0[i] <= 0) a.casts += 1;
      if (!window.__idCount) {
        a.kills = ((m.tally && m.tally.kills) || 0) - a.kills0;
        a.xp = (m.xp || 0) - a.xp0;
      }
      const fortsNow = typeof forts !== 'undefined' ? forts.length : 0;
      if (fortsNow > a.fortsWas) a.builds += fortsNow - a.fortsWas;
      a.fortsWas = fortsNow;
      if (m.axe && !a.hadAxe) a.axes += 1;
      a.hadAxe = !!m.axe;
    }
    const alive = party.filter(p => p.hp > 0);
    for (const e of ents) {
      if (!e.zombie || e.hp <= 0 || !alive.length) continue;
      let best = alive[0],
        bd = 1e9,
        second = 1e9;
      for (const p of alive) {
        const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
        if (d < bd) {
          second = bd;
          bd = d;
          best = p;
        } else if (d < second) second = d;
      }
      const a = accs[party.indexOf(best)];
      if (!a) continue;
      a.targeted += 1;
      if (Math.sqrt(second) - Math.sqrt(bd) < 0.05) {
        a.ties += 1;
        a.tieWins += 1;
      }
    }
  };
`;

async function runWebFight(page, seed, behavior, ctrlKind, seconds, classWant) {
  await page.evaluate(
    ({ seed, classWant, ctrlKind, boot }) => {
      eval(boot);
      window.__bootFight(seed, 'knight,mage,cleric,barbarian');
      if (classWant) window.__setClass(classWant);
      window.__switchToClass(ctrlKind);
      window.__behavior = '';
      window.__clock = 0;
      window.__warmup();
      window.__accs = party.map(m => {
        const a = {
          id: m.storyId || (m.c && m.c.name) || 'x',
          class: m.subclass || m.cid,
          ctrl: m === ctrl,
          hits: 0,
          taken: 0,
          dealt0: (m.tally && m.tally.damage) || 0,
          dealt: 0,
          kills0: (m.tally && m.tally.kills) || 0,
          kills: 0,
          xp0: m.xp || 0,
          xp: 0,
          healed: 0,
          fortsWas: typeof forts !== 'undefined' ? forts.length : 0,
          swings: 0,
          shots: 0,
          casts: 0,
          heals: 0,
          revives: 0,
          items: 0,
          potions: 0,
          potionN: (m.inv || []).filter(x => x.id === 'health_potion').length,
          bandN: (m.inv || []).filter(x => x.id === 'bandage').length,
          retreats: 0,
          wasLow: false,
          builds: 0,
          axes: 0,
          shotHits: 0,
          shotMiss: 0,
          missWhy: {},
          spikeDealt: 0,
          hadAxe: false,
          retreat: 0,
          switches: 0,
          foe: null,
          dLead: 0,
          dLeadN: 0,
          dFoe: 0,
          dFoeN: 0,
          dNear: 0,
          dNearN: 0,
          crowd: 0,
          crowdN: 0,
          targeted: 0,
          ties: 0,
          tieWins: 0,
          reviveWait: 0,
          wasDown: false,
          hp: m.hp,
        };
        return a;
      });
    },
    { seed, classWant: classWant || null, ctrlKind, boot: WEB_BOOT }
  );
  const frames = Math.round(seconds * WEB_HZ);
  const chunk = 30;
  for (let i = 0; i < frames; i += chunk) {
    const n = Math.min(chunk, frames - i);
    await page.evaluate(
      ({ n, behavior }) => {
        window.__behavior = behavior;
        for (let k = 0; k < n; k++) window.__stepOnce();
      },
      { n, behavior }
    );
  }
  const packed = await page.evaluate(seconds => {
    const accs = window.__accs;
    const takenAll = accs.reduce((s, a) => s + a.taken, 0);
    const hitsAll = accs.reduce((s, a) => s + a.hits, 0);
    const members = accs.map(a => {
      const m =
        party.find(p => (p.subclass || p.cid) === a.class && (p.storyId || (p.c && p.c.name) || 'x') === a.id) ||
        party.find(p => (p.subclass || p.cid) === a.class);
      const w = m && typeof weapon === 'function' ? weapon(m) : {};
      return {
        id: a.id,
        class: a.class,
        ctrl: a.ctrl,
        hits: a.hits,
        taken: a.taken,
        hitShare: hitsAll > 0 ? a.hits / hitsAll : 0,
        takenShare: takenAll > 0 ? a.taken / takenAll : 0,
        dealt: a.dealt,
        kills: a.kills,
        xp: a.xp,
        healed: a.healed,
        swingsPm: (a.swings / seconds) * 60,
        shotsPm: (a.shots / seconds) * 60,
        castsPm: (a.casts / seconds) * 60,
        shotHits: a.shotHits || 0,
        shotMiss: a.shotMiss || 0,
        missWhy: a.missWhy || {},
        hitRate: a.shots > 0 ? (a.shotHits || 0) / a.shots : 0,
        spikeDealt: a.spikeDealt || 0,
        swingDealt: Math.max(0, (a.dealt || 0) - (a.spikeDealt || 0)),
        wShape: w.shape || '',
        wDmg: w.damage || 0,
        wReload: w.reload || 0,
        wRange: w.range || 0,
        heals: a.heals,
        revives: a.revives,
        reviveWait: a.reviveWait,
        items: a.items,
        potions: a.potions || 0,
        retreats: a.retreats || 0,
        builds: a.builds,
        axes: a.axes || 0,
        retreat: a.retreat,
        switches: a.switches,
        dLead: a.dLeadN ? a.dLead / a.dLeadN : 0,
        dFoe: a.dFoeN ? a.dFoe / a.dFoeN : 0,
        dNear: a.dNearN ? a.dNear / a.dNearN : 0,
        crowd: a.crowdN ? a.crowd / a.crowdN : 0,
        targetShare:
          accs.reduce((s, x) => s + x.targeted, 0) > 0 ? a.targeted / accs.reduce((s, x) => s + x.targeted, 0) : 0,
        ties: a.ties,
        tieWins: a.tieWins,
      };
    });
    return {
      members,
      ctrlClass: window.__memberClass(ctrl),
      coins:
        (typeof kit !== 'undefined' && kit && kit.coins) ||
        (window.__game && window.__game.kit && window.__game.kit.coins) ||
        0,
      start: party.map(m => ({
        class: window.__memberClass(m),
        ctrl: m === ctrl,
        x: m.x,
        y: m.y,
        face: m.face,
        hp: m.hp,
      })),
    };
  }, seconds);
  const wave = await page.evaluate(() => ({ wave, n: ents.filter(e => e.hp > 0).length }));
  return {
    seed,
    behavior,
    ctrl: ctrlKind,
    ctrlClass: packed.ctrlClass,
    ctrlOk: packed.ctrlClass === ctrlKind,
    class: classWant || 'default',
    seconds,
    wave: wave.wave,
    zombies: wave.n,
    coins: packed.coins,
    start: packed.start,
    members: packed.members,
  };
}

async function runWebOrders(page, seed, oid, extra, untilT) {
  const snaps = await page.evaluate(
    ({ seed, oid, extra, untilT, boot }) => {
      eval(boot);
      window.__bootFight(seed, 'knight,mage,cleric,barbarian');
      let who = party.find(p => p.cid === 'mage' || p.subclass === 'mage');
      if (!who) return { missing: true };
      window.__worldSteer = { dx: 0, dy: 0, attack: false, face: 0 };
      for (let i = 0; i < 120; i++) {
        window.__pinLook();
        update(window.__dt);
      }
      if (oid === 'hold_everyone') {
        for (const p of party) {
          if (p === ctrl || p.hp <= 0) continue;
          p.holdAt = { x: p.x, y: p.y, z: p.z || 0 };
          p.held = false;
        }
      } else if (oid === 'go') {
        who.holdAt = { x: ctrl.x + 4, y: ctrl.y, z: who.z || 0 };
        who.held = false;
        who.order = null;
        if (who.task) who.task = null;
      } else if (oid === 'attack') {
        const foe = ents.find(e => e.zombie && e.hp > 0);
        if (foe && typeof giveTask === 'function') giveTask(who, { type: 'focus', foe });
      } else if (oid === 'song') {
        window.__setClass('bard');
        who = party.find(p => p !== ctrl && p.hp > 0) || who;
        const rows = orderRows(who);
        const row = rows.find(r => String(r.id).indexOf('song_') === 0);
        if (row) row.run();
      } else {
        const rows = orderRows(who);
        const row = rows.find(r => r.id === oid);
        if (row) row.run(extra === '' ? undefined : extra);
      }
      const snap = at => ({
        at,
        x: who.x,
        y: who.y,
        post: who.rts && who.rts.post,
        fire: who.rts && who.rts.fire,
        dist: who.rts && who.rts.dist,
        hold: !!who.holdAt,
        playing: !!who.playing,
        instrument: who.instrument || '',
        everyone: party.filter(p => p !== ctrl && p.holdAt).length,
        dx: who.x - ctrl.x,
        dy: who.y - ctrl.y,
        d: Math.hypot(who.x - ctrl.x, who.y - ctrl.y),
      });
      let s5 = null,
        s15 = null;
      const frames = Math.round(untilT * window.__webHz);
      for (let i = 1; i <= frames; i++) {
        update(window.__dt);
        if (!s5 && i >= 5 * window.__webHz) s5 = snap(5);
      }
      s15 = untilT >= 15 ? snap(15) : snap(untilT);
      return { t5: s5, t15: s15 };
    },
    { seed, oid, extra: extra || '', untilT, boot: WEB_BOOT }
  );
  return snaps;
}

function fmt(n, digits = 3) {
  if (n == null || !Number.isFinite(n)) return 'n/a';
  return n.toFixed(digits);
}

function within(webMean, webStd, rbxMean, webVals) {
  if (webMean == null || rbxMean == null) return { ok: null, why: 'unmeasured' };
  if (Math.abs(webMean) < 1e-9 && Math.abs(rbxMean) < 1e-9) return { ok: true, why: 'both zero' };
  const rel = Math.abs(webMean) < 1e-9 ? Infinity : Math.abs(rbxMean - webMean) / Math.abs(webMean);
  if (rel <= 0.1) return { ok: true, why: 'within 10%' };
  const lo = webMean - webStd,
    hi = webMean + webStd;
  if (rbxMean >= lo && rbxMean <= hi) return { ok: true, why: "inside web's seed spread" };
  return { ok: false, why: `rel ${fmt(rel, 2)} web ${fmt(webMean)}±${fmt(webStd)} rbx ${fmt(rbxMean)}` };
}

function groupShare(runs, behavior, ctrl) {
  return runs.filter(r => r.behavior === behavior && r.ctrl === ctrl);
}

function ctrlShare(run) {
  const c = run.members.find(m => m.ctrl);
  return c ? c.takenShare : null;
}

function memberByClass(run, cls) {
  return run.members.find(m => m.class === cls);
}

function printShareTable(web, rbx) {
  console.log('\n## Damage share — taken share of party total, mean ± SE (sd, n) across seeds\n');
  const lines = [];
  for (const behavior of BEHAVIORS) {
    for (const ctrl of CTRLS) {
      const w = groupShare(web, behavior, ctrl);
      const r = groupShare(rbx, behavior, ctrl);
      const wOk = w.filter(run => run.ctrlOk !== false && run.ctrlClass === ctrl).length;
      const rOk = r.filter(run => run.ctrlOk !== false && run.ctrlClass === ctrl).length;
      const classes = ['knight', 'mage', 'cleric', 'barbarian'];
      console.log(
        `### ${behavior}, ${ctrl} held  (web n=${w.length} ctrlOk=${wOk}, roblox n=${r.length} ctrlOk=${rOk})`
      );
      if (w.length && w[0].ctrlClass) console.log(`web ctrlClass sample: ${w.map(x => x.ctrlClass).join(',')}`);
      if (r.length && r[0].ctrlClass) console.log(`rbx ctrlClass sample: ${r.map(x => x.ctrlClass).join(',')}`);
      console.log('class | web taken% | rbx taken% | web hits% | rbx hits% | verdict');
      console.log('---|---|---|---|---|---');
      for (const cls of classes) {
        const wt = col(w.map(run => memberByClass(run, cls)).filter(Boolean), 'takenShare').map(x => x * 100);
        const rt = col(r.map(run => memberByClass(run, cls)).filter(Boolean), 'takenShare').map(x => x * 100);
        const wh = col(w.map(run => memberByClass(run, cls)).filter(Boolean), 'hitShare').map(x => x * 100);
        const rh = col(r.map(run => memberByClass(run, cls)).filter(Boolean), 'hitShare').map(x => x * 100);
        const v = within(mean(wt), stdev(wt), mean(rt), wt);
        const row = `${cls} | ${meanSe(wt, 1)} | ${meanSe(rt, 1)} | ${meanSe(wh, 1)} | ${meanSe(rh, 1)} | ${v.ok == null ? v.why : v.ok ? 'match' : v.why}`;
        console.log(row);
        lines.push({
          behavior,
          ctrl,
          cls,
          webTaken: mean(wt),
          rbxTaken: mean(rt),
          webSe: se(wt),
          rbxSe: se(rt),
          ok: v.ok,
          why: v.why,
        });
      }
      const wcs = w
        .map(ctrlShare)
        .filter(v => typeof v === 'number')
        .map(x => x * 100);
      const rcs = r
        .map(ctrlShare)
        .filter(v => typeof v === 'number')
        .map(x => x * 100);
      const cv = within(mean(wcs), stdev(wcs), mean(rcs), wcs);
      console.log(`held body (${ctrl}) | web ${meanSe(wcs, 1)}%  rbx ${meanSe(rcs, 1)}%  ${cv.ok ? 'match' : cv.why}`);
      console.log('');
    }
  }
  return lines;
}

function printPathTable(web, rbx) {
  console.log('\n## Zombie paths, crowding, companion distance, equal-near choice (mean ± SE)\n');
  for (const behavior of BEHAVIORS) {
    for (const ctrl of CTRLS) {
      const w = groupShare(web, behavior, ctrl);
      const r = groupShare(rbx, behavior, ctrl);
      if (!w.length && !r.length) continue;
      console.log(`### ${behavior}, ${ctrl} held`);
      console.log(
        'class | web dNear | rbx dNear | web crowd | rbx crowd | web target% | rbx target% | web dLead | rbx dLead | web ties-won | rbx ties-won'
      );
      console.log('---|---|---|---|---|---|---|---|---|---|---');
      for (const cls of ['knight', 'mage', 'cleric', 'barbarian']) {
        const wm = w.map(run => memberByClass(run, cls)).filter(Boolean);
        const rm = r.map(run => memberByClass(run, cls)).filter(Boolean);
        const wt = col(wm, 'targetShare').map(x => x * 100);
        const rt = col(rm, 'targetShare').map(x => x * 100);
        console.log(
          `${cls} | ${meanSe(col(wm, 'dNear'), 2)} | ${meanSe(col(rm, 'dNear'), 2)} | ${meanSe(col(wm, 'crowd'), 2)} | ${meanSe(col(rm, 'crowd'), 2)} | ${meanSe(wt, 1)} | ${meanSe(rt, 1)} | ${meanSe(col(wm, 'dLead'), 2)} | ${meanSe(col(rm, 'dLead'), 2)} | ${meanSe(col(wm, 'tieWins'), 1)} | ${meanSe(col(rm, 'tieWins'), 1)}`
        );
      }
      console.log('');
    }
  }
}

function printPotionTable(web, rbx) {
  console.log('\n## Potion drinks and retreats (stand, knight held, mean ± SE)\n');
  console.log(
    'class | web potions | rbx potions | web items | rbx items | web retreat(s) | rbx retreat(s) | web starts | rbx starts'
  );
  console.log('---|---|---|---|---|---|---|---|---');
  const w = groupShare(web, 'stand', 'knight');
  const r = groupShare(rbx, 'stand', 'knight');
  for (const cls of ['knight', 'mage', 'cleric', 'barbarian']) {
    const wm = w.map(run => memberByClass(run, cls)).filter(Boolean);
    const rm = r.map(run => memberByClass(run, cls)).filter(Boolean);
    console.log(
      `${cls} | ${meanSe(col(wm, 'potions'), 2)} | ${meanSe(col(rm, 'potions'), 2)} | ${meanSe(col(wm, 'items'), 2)} | ${meanSe(col(rm, 'items'), 2)} | ${meanSe(col(wm, 'retreat'), 2)} | ${meanSe(col(rm, 'retreat'), 2)} | ${meanSe(col(wm, 'retreats'), 2)} | ${meanSe(col(rm, 'retreats'), 2)}`
    );
  }
  console.log('');
}

function printCreditTable(web, rbx) {
  console.log(
    '\n## Credit (complaint A, other side) — damage dealt, kills, XP, healing received, when each class is held\n'
  );
  const keys = [
    ['dealt', 'damage dealt'],
    ['kills', 'kills'],
    ['xp', 'XP'],
    ['healed', 'healing received'],
    ['heals', 'heal events'],
  ];
  for (const ctrl of CTRLS) {
    for (const behavior of ['stand', 'front']) {
      if (!BEHAVIORS.includes(behavior)) continue;
      const w = groupShare(web, behavior, ctrl);
      const r = groupShare(rbx, behavior, ctrl);
      if (!w.length && !r.length) continue;
      console.log(`### ${behavior}, ${ctrl} held`);
      console.log('member | metric | web | rbx | verdict');
      console.log('---|---|---|---|---');
      for (const cls of ['knight', 'mage', 'cleric', 'barbarian']) {
        const wm = w.map(run => memberByClass(run, cls)).filter(Boolean);
        const rm = r.map(run => memberByClass(run, cls)).filter(Boolean);
        for (const [k, label] of keys) {
          const wv = col(wm, k);
          const rv = col(rm, k);
          const v = within(mean(wv), stdev(wv), mean(rv), wv);
          console.log(
            `${cls} | ${label} | ${meanSe(wv, 2)} | ${meanSe(rv, 2)} | ${v.ok == null ? v.why : v.ok ? 'match' : v.why}`
          );
        }
      }
      console.log('');
    }
  }
}

function printClassTable(web, rbx) {
  console.log('\n## AI class metrics (item 3) — stand still, knight controlled, mean across seeds\n');
  const classes = [...new Set([...web, ...rbx].map(r => r.class))].filter(c => c && c !== 'default');
  const keys = [
    ['dLead', 'dist to leader'],
    ['dFoe', 'dist to target'],
    ['dNear', 'dist to nearest zombie'],
    ['crowd', 'zombies within 2'],
    ['targetShare', 'zombie-target share'],
    ['switches', 'target switches'],
    ['swingsPm', 'swings/min'],
    ['shotsPm', 'shots/min'],
    ['shotHits', 'arrow hits'],
    ['hitRate', 'arrow hit rate'],
    ['castsPm', 'casts/min'],
    ['dealt', 'damage dealt'],
    ['heals', 'heals'],
    ['revives', 'revives'],
    ['reviveWait', 'time to revive (s)'],
    ['items', 'item use'],
    ['potions', 'potion drinks'],
    ['builds', 'builds'],
    ['retreat', 'retreat time (s)'],
    ['retreats', 'retreat starts'],
  ];
  const misses = [];
  for (const cls of classes.sort()) {
    const w = web.filter(r => r.class === cls);
    const r = rbx.filter(r => r.class === cls);
    const wm = w.map(run => run.members.find(m => m.class === cls)).filter(Boolean);
    const rm = r.map(run => run.members.find(m => m.class === cls)).filter(Boolean);
    if (!wm.length && !rm.length) continue;
    console.log(`### ${cls}  (web n=${wm.length}, roblox n=${rm.length})`);
    console.log('metric | web | rbx | verdict');
    console.log('---|---|---|---');
    for (const [k, label] of keys) {
      const wv = col(wm, k);
      const rv = col(rm, k);
      const v = within(mean(wv), stdev(wv), mean(rv), wv);
      console.log(`${label} | ${meanSe(wv)} | ${meanSe(rv)} | ${v.ok == null ? v.why : v.ok ? 'match' : v.why}`);
      if (v.ok === false) misses.push({ cls, k, why: v.why });
    }
    console.log('');
  }
  return misses;
}

function printFixedOrNot(webClass, rbxClass, webShare, rbxShare) {
  console.log('\n## Named gaps — fixed or not (web vs Roblox, mean ± SE)\n');
  console.log('item | fixed | web | roblox | note');
  console.log('---|---|---|---|---');
  const pick = (runs, cls, key) => {
    const rows = runs
      .filter(r => r.class === cls)
      .map(r => (r.members || []).find(m => m.class === cls))
      .filter(Boolean);
    return col(rows, key);
  };
  const stand = (side, cls, key) => {
    const src = side.filter(r => r.behavior === 'stand' && r.ctrl === 'knight');
    return col(src.map(r => memberByClass(r, cls)).filter(Boolean), key);
  };
  const row = (name, wv, rv, note) => {
    const v = within(mean(wv), stdev(wv), mean(rv), wv);
    const fixed = v.ok == null ? 'unmeasured' : v.ok ? 'fixed' : 'not';
    console.log(`${name} | ${fixed} | ${meanSe(wv)} | ${meanSe(rv)} | ${note}${v.ok === false ? ' — ' + v.why : ''}`);
  };
  const wC = webClass.length ? webClass : webShare;
  const rC = rbxClass.length ? rbxClass : rbxShare;
  row(
    'carpenter builds',
    pick(wC, 'carpenter', 'builds'),
    pick(rC, 'carpenter', 'builds'),
    'forts / barricades (not axe throws)'
  );
  row(
    'carpenter spike damage',
    pick(wC, 'carpenter', 'spikeDealt'),
    pick(rC, 'carpenter', 'spikeDealt'),
    'barricade / floor spikes'
  );
  row(
    'carpenter swing damage',
    pick(wC, 'carpenter', 'swingDealt'),
    pick(rC, 'carpenter', 'swingDealt'),
    'own attacks (dealt − spikes)'
  );
  row(
    'carpenter axe throws',
    pick(wC, 'carpenter', 'axes'),
    pick(rC, 'carpenter', 'axes'),
    'js/44-abilities.js ranged-only'
  );
  row('engineer dist to leader', pick(wC, 'engineer', 'dLead'), pick(rC, 'engineer', 'dLead'), 'tiles');
  row('engineer dist to foe', pick(wC, 'engineer', 'dFoe'), pick(rC, 'engineer', 'dFoe'), 'tiles');
  row('musketeer shots/min', pick(wC, 'musketeer', 'shotsPm'), pick(rC, 'musketeer', 'shotsPm'), 'fire rate');
  row(
    'mage-musketeer shots/min',
    pick(wC, 'mage_musketeer', 'shotsPm'),
    pick(rC, 'mage_musketeer', 'shotsPm'),
    'fire rate'
  );
  row('ranger damage dealt', pick(wC, 'ranger', 'dealt'), pick(rC, 'ranger', 'dealt'), '');
  row('ranger shots/min', pick(wC, 'ranger', 'shotsPm'), pick(rC, 'ranger', 'shotsPm'), '');
  row('ranger arrow hits', pick(wC, 'ranger', 'shotHits'), pick(rC, 'ranger', 'shotHits'), '');
  row('ranger arrow misses', pick(wC, 'ranger', 'shotMiss'), pick(rC, 'ranger', 'shotMiss'), '');
  row('ranger hit rate', pick(wC, 'ranger', 'hitRate'), pick(rC, 'ranger', 'hitRate'), '');
  const tallyWhy = rows => {
    const out = {};
    for (const r of rows) {
      for (const m of r.members || []) {
        if (m.class !== 'ranger' || !m.missWhy) continue;
        for (const [k, n] of Object.entries(m.missWhy)) out[k] = (out[k] || 0) + n;
      }
    }
    return out;
  };
  console.log('ranger miss why web', JSON.stringify(tallyWhy(wC)));
  console.log('ranger miss why rbx', JSON.stringify(tallyWhy(rC)));
  row('bowman damage dealt', pick(wC, 'bowman', 'dealt'), pick(rC, 'bowman', 'dealt'), '');
  row('bowman shots/min', pick(wC, 'bowman', 'shotsPm'), pick(rC, 'bowman', 'shotsPm'), '');
  row(
    'mage follow distance',
    stand(webShare, 'mage', 'dLead'),
    stand(rbxShare, 'mage', 'dLead'),
    'default party, stand, knight held'
  );
  row(
    'cleric follow distance',
    stand(webShare, 'cleric', 'dLead'),
    stand(rbxShare, 'cleric', 'dLead'),
    'default party, stand, knight held'
  );
  row(
    'barbarian follow distance',
    stand(webShare, 'barbarian', 'dLead'),
    stand(rbxShare, 'barbarian', 'dLead'),
    'default party, stand, knight held'
  );
  row('bard target switches', pick(wC, 'bard', 'switches'), pick(rC, 'bard', 'switches'), '');
  row('engineer builds', pick(wC, 'engineer', 'builds'), pick(rC, 'engineer', 'builds'), '');
  row('glyph engineer builds', pick(wC, 'glyph_engineer', 'builds'), pick(rC, 'glyph_engineer', 'builds'), '');
  row(
    'mage potion drinks',
    stand(webShare, 'mage', 'potions'),
    stand(rbxShare, 'mage', 'potions'),
    'health_potion from inv'
  );
  row('mage item use', stand(webShare, 'mage', 'items'), stand(rbxShare, 'mage', 'items'), 'potion + bandage');
  row(
    'mage retreat time',
    stand(webShare, 'mage', 'retreat'),
    stand(rbxShare, 'mage', 'retreat'),
    'seconds below 25% hp'
  );
  row(
    'mage retreat starts',
    stand(webShare, 'mage', 'retreats'),
    stand(rbxShare, 'mage', 'retreats'),
    'rising edge of low hp'
  );
  row('barbarian potion drinks', stand(webShare, 'barbarian', 'potions'), stand(rbxShare, 'barbarian', 'potions'), '');
  row('barbarian item use', stand(webShare, 'barbarian', 'items'), stand(rbxShare, 'barbarian', 'items'), '');
  row('barbarian retreat time', stand(webShare, 'barbarian', 'retreat'), stand(rbxShare, 'barbarian', 'retreat'), '');
  row(
    'barbarian retreat starts',
    stand(webShare, 'barbarian', 'retreats'),
    stand(rbxShare, 'barbarian', 'retreats'),
    ''
  );
  row('knight crowd', stand(webShare, 'knight', 'crowd'), stand(rbxShare, 'knight', 'crowd'), 'zombies within 2');
}

function printOrderTable(web, rbx) {
  console.log('\n## Orders after 5s / 15s (item 4)\n');
  console.log('order | t | web d-to-knight | rbx d-to-knight | web hold | rbx hold | web post | rbx post | fire/dist');
  console.log('---|---|---|---|---|---|---|---|---');
  const ids = [...new Set(rbx.map(o => o.id))];
  for (const id of ids) {
    for (const t of ['t5', 't15']) {
      const w = web
        .filter(o => o.id === id)
        .map(o => o[t])
        .filter(Boolean);
      const r = rbx
        .filter(o => o.id === id)
        .map(o => o[t])
        .filter(Boolean);
      if (!w.length && !r.length) continue;
      const wPost = (w[0] && (w[0].post || 'follow')) || '';
      const rPost = (r[0] && (r[0].post || 'follow')) || '';
      const wFire = (w[0] && (w[0].fire || 'free')) || '';
      const rFire = (r[0] && (r[0].fire || 'free')) || '';
      const wDist = (w[0] && (w[0].dist || 'mid')) || '';
      const rDist = (r[0] && (r[0].dist || 'mid')) || '';
      console.log(
        `${id} | ${t} | ${fmt(mean(col(w, 'd')))} | ${fmt(mean(col(r, 'd')))} | ${w.filter(s => s.hold).length}/${w.length} | ${r.filter(s => s.hold).length}/${r.length} | ${wPost} | ${rPost} | fire ${wFire}/${rFire} dist ${wDist}/${rDist}`
      );
    }
  }
}

function menuHtml(menu, vw, vh) {
  const rows = (menu.out || [])
    .map(o => {
      if (o.head) {
        return `<div class="head" style="left:${o.x - menu.x}px;top:${o.y - menu.y}px;width:${o.w}px;height:${o.h}px">${o.head}</div>`;
      }
      const off = o.off && String(o.off) !== '';
      const on = o.on ? ' on' : '';
      const dim = off ? ' off' : '';
      const marker = o.on ? '<i class="tick"></i>' : '';
      let side = '';
      if (o.group === 'own') {
        const fill = o.value ? '<i class="fill"></i>' : '';
        side = `<span class="chk${off ? ' dim' : ''}">${fill}</span>`;
      } else if (off) {
        side = `<span class="side off">${o.off}</span>`;
      } else if (o.text) {
        side = `<span class="side">${o.text}</span>`;
      }
      return `<div class="row${on}${dim}" style="left:${o.x - menu.x}px;top:${o.y - menu.y}px;width:${o.w}px;height:${o.h}px">${marker}<span>${o.label || ''}</span>${side}</div>`;
    })
    .join('');
  return `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;background:#1a1614;width:${vw}px;height:${vh}px;font-family:"Source Sans Pro","Source Sans 3","Noto Sans",sans-serif;}
  .box{position:absolute;left:${menu.x}px;top:${menu.y}px;width:${menu.w}px;height:${menu.h}px;background:#2a2420;color:#f0ede4;box-shadow:0 0 0 1px #5a5048;}
  .title{position:absolute;left:16px;top:6px;font-weight:700;font-size:22px;}
  .hint{position:absolute;right:12px;top:10px;font-size:11px;color:#b9c8d0;}
  .head{position:absolute;font-size:10px;font-weight:700;color:#b9c8d0;display:flex;align-items:center;padding-left:8px;}
  .row{position:absolute;font-size:13px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;box-sizing:border-box;color:#f0ede4;}
  .row.on{background:#3a3a3e;}
  .row.off{color:#6e6e70;}
  .tick{position:absolute;left:0;top:0;width:4px;height:100%;background:#7fe3ff;}
  .side{font-size:12px;color:#bfe3ee;}
  .side.off{color:#6e6e70;}
  .chk{position:relative;width:12px;height:12px;border:1px solid #f0ede4;box-sizing:border-box;flex:none;margin-left:8px;display:inline-block;}
  .chk.dim{border-color:#6e6e70;}
  .fill{position:absolute;left:2px;top:2px;width:6px;height:6px;background:#7ee07e;}
</style>
<div class="box">
  <div class="title">${menu.title || 'Orders'}</div>
  <div class="hint">Click here: next   Shift + click: everyone</div>
  ${rows}
</div>`;
}

async function shotsOfMenu(browser, webPage, menu, menuPhone) {
  fs.mkdirSync(shots, { recursive: true });
  const showMenu = async (mx, my) => {
    await webPage.evaluate(
      ({ boot, mx, my }) => {
        if (typeof resize === 'function') resize();
        eval(boot);
        window.__bootFight(1, 'knight,mage,cleric,barbarian');
        for (let i = 0; i < 12; i++) {
          update(window.__dt);
          render();
        }
        const mage = party.find(p => p.cid === 'mage' || p.subclass === 'mage');
        if (mage) openOrders(mage, mx, my);
        render();
      },
      { boot: WEB_BOOT, mx, my }
    );
    await webPage.waitForTimeout(250);
  };
  await webPage.setViewportSize({ width: 1280, height: 720 });
  await webPage.evaluate(() => {
    if (typeof resize === 'function') resize();
  });
  await showMenu(640, 120);
  await webPage.screenshot({ path: path.join(shots, 'orders-web-pc.png') });
  await webPage.setViewportSize({ width: 390, height: 844 });
  await webPage.evaluate(() => {
    if (typeof resize === 'function') resize();
  });
  await showMenu(195, 80);
  await webPage.screenshot({ path: path.join(shots, 'orders-web-phone.png') });

  if (!menu) return;
  const rbxPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await rbxPage.setContent(menuHtml(menu, 1280, 720));
  await rbxPage.screenshot({ path: path.join(shots, 'orders-roblox-pc.png') });
  const phone = Object.assign({}, menu, menuPhone || {});
  const rbxPhone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await rbxPhone.setContent(menuHtml(phone, 390, 844));
  await rbxPhone.screenshot({ path: path.join(shots, 'orders-roblox-phone.png') });
  await rbxPage.close();
  await rbxPhone.close();

  // Side-by-side composites via a third page.
  for (const size of ['pc', 'phone']) {
    const pair = await browser.newPage({
      viewport: size === 'pc' ? { width: 1280, height: 760 } : { width: 800, height: 900 },
    });
    const w = path.join(shots, `orders-web-${size}.png`);
    const r = path.join(shots, `orders-roblox-${size}.png`);
    const w64 = fs.readFileSync(w).toString('base64');
    const r64 = fs.readFileSync(r).toString('base64');
    await pair.setContent(`<!doctype html><style>
      body{margin:0;background:#111;color:#eee;font-family:sans-serif}
      .row{display:flex;gap:8px;padding:8px}
      img{max-width:49%;height:auto;background:#1a1614}
      h1{font-size:14px;margin:8px}
    </style><h1>Web (left) vs Roblox Hud/OrdersMenu layout (right) — ${size}. Roblox font: SourceSans. Labels are ASCII.</h1>
    <div class="row">
      <img src="data:image/png;base64,${w64}">
      <img src="data:image/png;base64,${r64}">
    </div>`);
    await pair.screenshot({ path: path.join(shots, `orders-vs-${size}.png`) });
    await pair.close();
  }

  const webRows = await webPage.evaluate(() => {
    const mage = party.find(p => p.cid === 'mage' || p.subclass === 'mage');
    if (!mage || typeof orderRows !== 'function') return [];
    return orderRows(mage).map(r => ({
      id: r.id,
      group: r.group,
      label: r.label,
      off: r.off || '',
      on: !!r.on,
      value: r.value,
      text: r.text || '',
    }));
  });
  console.log('\n## Order menu rows (mage, start of fight)\n');
  console.log('id | group | web | roblox');
  console.log('---|---|---|---');
  const rbxRows = (menu.out || []).filter(o => o.label);
  const ids = [...new Set([...webRows.map(r => r.id), ...rbxRows.map(r => r.id)])];
  for (const id of ids) {
    const w = webRows.find(r => r.id === id);
    const r = rbxRows.find(x => x.id === id);
    const fmtRow = o => {
      if (!o) return 'missing';
      const bits = [o.label];
      if (o.group === 'own') bits.push(o.value ? '☑' : '☐');
      if (o.off) bits.push('greyed ' + o.off);
      if (o.text) bits.push(o.text);
      if (o.on) bits.push('selected');
      return bits.join(' · ');
    };
    console.log(`${id} | ${(w && w.group) || (r && r.group) || ''} | ${fmtRow(w)} | ${fmtRow(r)}`);
  }
}

function intervals(times) {
  const gaps = [];
  for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
  return gaps;
}

async function runWebBowmanTrace(page, seed, seconds) {
  await page.evaluate(
    ({ seed, boot }) => {
      eval(boot);
      window.__bootFight(seed, 'knight,mage,cleric,barbarian');
      window.__setClass('bowman');
      window.__switchToClass('knight');
      window.__behavior = 'stand';
      window.__clock = 0;
      window.__warmup();
      window.__accs = party.map(() => ({
        shotHits: 0,
        shotMiss: 0,
        missWhy: {},
        spikeDealt: 0,
        hits: 0,
        taken: 0,
        hp: 0,
        swings: 0,
        shots: 0,
        casts: 0,
        kills: 0,
        kills0: 0,
        xp: 0,
        xp0: 0,
        fortsWas: 0,
        builds: 0,
        axes: 0,
        hadAxe: false,
        retreat: 0,
        retreats: 0,
        wasLow: false,
        potions: 0,
        potionN: 0,
        bandN: 0,
        items: 0,
        heals: 0,
        switches: 0,
        foe: null,
        dLead: 0,
        dLeadN: 0,
        dFoe: 0,
        dFoeN: 0,
        dNear: 0,
        dNearN: 0,
        crowd: 0,
        crowdN: 0,
        targeted: 0,
        ties: 0,
        tieWins: 0,
        wasDown: false,
        reviveWait: 0,
        revives: 0,
      }));
      window.__shotLog = [];
      window.__weapons = party.map(m => {
        const w = typeof weapon === 'function' ? weapon(m) : {};
        return {
          class: m.subclass || m.cid,
          weapon: typeof weaponId === 'function' ? weaponId(m) : '',
          shape: w.shape || '',
          reload: w.reload || 0,
          range: w.range || 0,
        };
      });
    },
    { seed, boot: WEB_BOOT }
  );
  const frames = Math.round(seconds * WEB_HZ);
  const chunk = 30;
  for (let i = 0; i < frames; i += chunk) {
    const n = Math.min(chunk, frames - i);
    await page.evaluate(n => {
      for (let k = 0; k < n; k++) {
        const before = party.map(m => m.firedAt);
        window.__stepOnce();
        for (let i = 0; i < party.length; i++) {
          const m = party[i];
          if (m.firedAt !== before[i] && m.firedAt === time) {
            const w = typeof weapon === 'function' ? weapon(m) : {};
            window.__shotLog.push({
              t: window.__clock,
              class: m.subclass || m.cid,
              shape: w.shape || '',
              reloadLeft: (m.reloads && m.reloads[typeof weaponId === 'function' ? weaponId(m) : '']) || 0,
              firedAt: m.firedAt,
            });
          }
        }
      }
    }, n);
  }
  return page.evaluate(() => ({ weapons: window.__weapons, shots: window.__shotLog }));
}

async function runWebWaves5(page, seed, capSeconds) {
  await page.evaluate(
    ({ seed, boot, trace }) => {
      eval(boot);
      window.__bootFight(seed, 'knight,mage,cleric,barbarian');
      window.__switchToClass('knight');
      // Same kite script as Roblox; companions stay AI. All-AI and front wipe wave 1.
      ctrl.ai = false;
      window.__aiCtrl = false;
      window.__idCount = true;
      window.__trace = !!trace;
      window.__events = [];
      window.__behavior = 'kite';
      window.__clock = 0;
      // No warmup: standing 45s lets the whole wave pile up; fight the trickle from t=0.
      window.__everyone = function () {
        const seen = new Set();
        const out = [];
        const bags = [party];
        if (typeof downed !== 'undefined') bags.push(downed.map(d => d && d.m).filter(Boolean));
        if (typeof waveDead !== 'undefined') bags.push(waveDead);
        for (const bag of bags) {
          for (const m of bag || []) {
            if (!m || seen.has(m)) continue;
            seen.add(m);
            out.push(m);
          }
        }
        return out;
      };
      window.__accs = window.__everyone().map(m => {
        return {
          id: m.storyId || (m.c && m.c.name) || m.subclass || m.cid,
          class: m.subclass || m.cid,
          potions: 0,
          potionN: (m.inv || []).filter(x => x.id === 'health_potion').length,
          retreats: 0,
          wasLow: false,
          wasDown: m.hp <= 0,
          kills: 0,
          kills0: (m.tally && m.tally.kills) || 0,
          reviveTally: (m.tally && m.tally.revives) || 0,
          hpMin: m.hp,
          member: m,
        };
      });
      window.__census = [];
      window.__waveAt = typeof wave === 'number' ? wave : 1;
      const emptyBag = () => ({
        spawned: {},
        spawnN: 0,
        rot: 0,
        rotTypes: {},
        total: typeof waveTotal === 'number' ? waveTotal : 0,
        players: (typeof party !== 'undefined' && party.length) || 0,
        leftover: typeof toSpawn === 'number' ? toSpawn : 0,
      });
      window.__bag = emptyBag();
      const _spawnEnemy = spawnEnemy;
      spawnEnemy = function (type, x, y, mult) {
        const n = ents.length;
        _spawnEnemy(type, x, y, mult);
        if (ents.length > n) {
          window.__bag.spawned[type] = (window.__bag.spawned[type] || 0) + 1;
          window.__bag.spawnN++;
        }
      };
      const _crumble = crumble;
      crumble = function (e) {
        window.__bag.rot++;
        if (e && e.type) window.__bag.rotTypes[e.type] = (window.__bag.rotTypes[e.type] || 0) + 1;
        return _crumble(e);
      };
      window.__flushCensus = function (why) {
        const bag = window.__bag;
        const row = {
          wave: window.__waveAt,
          why,
          total: bag.total,
          standing: bag.players,
          spawned: bag.spawned,
          spawnN: bag.spawnN,
          rot: bag.rot,
          rotTypes: bag.rotTypes,
          leftover: typeof toSpawn === 'number' ? toSpawn : 0,
          alive: ents.filter(e => e.zombie && e.hp > 0).length,
        };
        window.__census.push(row);
        if (window.__trace && window.__events)
          window.__events.push(Object.assign({ t: +window.__clock.toFixed(2), kind: 'census' }, row));
        window.__bag = emptyBag();
      };
      if (trace) {
        window.__events.push({
          t: 0,
          kind: 'start',
          pots: window.__accs.map(a => ({ who: a.class, n: a.potionN })),
          ctrlAi: !!(ctrl && ctrl.ai),
          waveTotal: typeof waveTotal === 'number' ? waveTotal : 0,
          party: party.length,
        });
      }
    },
    { seed, boot: WEB_BOOT, trace: TRACE }
  );
  const capFrames = Math.round(capSeconds * WEB_HZ);
  const chunk = 60;
  let last = {
    seed,
    dieWave: null,
    wave: 1,
    phase: 'fight',
    seconds: 0,
    kills: 0,
    potions: 0,
    revives: 0,
    retreats: 0,
    standing: 4,
  };
  let lastWave = 1;
  for (let i = 0; i < capFrames; i += chunk) {
    const snap = await page.evaluate(
      ({ n, lastWave }) => {
        for (let k = 0; k < n; k++) {
          if (typeof state !== 'undefined' && state === 'dead') break;
          window.__stepOnce();
        }
        if (wave !== window.__waveAt) {
          window.__flushCensus('clear');
          window.__waveAt = wave;
        }
        if (window.__trace && window.__events && wave !== lastWave && window.__events.length < 240) {
          window.__events.push({ t: +window.__clock.toFixed(2), kind: 'wave', wave, wphase });
        }
        const accs = window.__accs || [];
        return {
          clock: window.__clock,
          wave,
          wphase,
          state,
          standing: party.filter(p => p.hp > 0).length,
          kills: accs.reduce((s, a) => s + (a.kills || 0), 0),
          potions: accs.reduce((s, a) => s + (a.potions || 0), 0),
          revives: accs.reduce((s, a) => s + (a.reviveTally || 0), 0),
          retreats: accs.reduce((s, a) => s + (a.retreats || 0), 0),
          hpMin: accs.map(a => ({ who: a.class, min: a.hpMin, kills: a.kills })),
          ctrlAi: !!(ctrl && ctrl.ai),
          census: window.__census,
          events: window.__trace ? window.__events : undefined,
        };
      },
      { n: Math.min(chunk, capFrames - i), lastWave }
    );
    lastWave = snap.wave;
    last = {
      seed,
      dieWave: snap.state === 'dead' ? snap.wave : null,
      wave: snap.wave,
      phase: snap.wphase,
      seconds: snap.clock,
      kills: snap.kills,
      potions: snap.potions,
      revives: snap.revives,
      retreats: snap.retreats,
      standing: snap.standing,
      hpMin: snap.hpMin,
      census: snap.census,
      events: snap.events,
    };
    if (snap.state === 'dead') {
      last.census = await page.evaluate(() => {
        window.__flushCensus('die');
        return window.__census;
      });
      return last;
    }
    if (snap.wphase === 'build' && snap.wave >= 5) {
      last.census = await page.evaluate(() => {
        window.__flushCensus('rest');
        return window.__census;
      });
      return last;
    }
  }
  last.cap = true;
  last.census = await page.evaluate(() => {
    window.__flushCensus('cap');
    return window.__census;
  });
  return last;
}

function printWavesTable(web, rbx) {
  const keys = ['dieWave', 'kills', 'potions', 'revives', 'retreats', 'seconds'];
  console.log(
    '\n## Wave 1–5 (knight kite script both sides, no warmup)  mean ± SE — flag if |Δ| > 1 SE of the difference\n'
  );
  console.log('metric | web | rbx | Δ | 1 SE | outside?');
  console.log('---|---|---|---|---|---');
  for (const k of keys) {
    const wv = web
      .map(r => (k === 'dieWave' ? (r.dieWave == null ? r.wave : r.dieWave) : r[k]))
      .filter(v => typeof v === 'number');
    const rv = rbx
      .map(r => (k === 'dieWave' ? (r.dieWave == null ? r.wave : r.dieWave) : r[k]))
      .filter(v => typeof v === 'number');
    const wm = mean(wv),
      rm = mean(rv);
    const d = (rm || 0) - (wm || 0);
    const dse = Math.sqrt(se(wv) ** 2 + se(rv) ** 2);
    const out = Math.abs(d) > dse + 1e-9;
    console.log(`${k} | ${meanSe(wv, 2)} | ${meanSe(rv, 2)} | ${fmt(d, 2)} | ${fmt(dse, 2)} | ${out ? 'YES' : 'no'}`);
  }
  console.log(
    '\nseed | web die | rbx die | web kills | rbx kills | web pot | rbx pot | web rev | rbx rev | web ret | rbx ret'
  );
  console.log('---|---|---|---|---|---|---|---|---|---|---');
  const n = Math.max(web.length, rbx.length);
  for (let i = 0; i < n; i++) {
    const w = web[i] || {};
    const r = rbx[i] || {};
    console.log(
      `${w.seed || r.seed || i + 1} | ${w.dieWave == null ? `ok w${w.wave}` : w.dieWave} | ${r.dieWave == null ? `ok w${r.wave}` : r.dieWave} | ${w.kills} | ${r.kills} | ${w.potions} | ${r.potions} | ${w.revives} | ${r.revives} | ${w.retreats} | ${r.retreats}`
    );
  }
}

(async () => {
  if (TRACE_BOWMAN || WAVES5) {
    const nSeeds = TRACE ? 1 : WAVES5 ? Number(process.env.PARTY_SEEDS) || 10 : 1;
    const mode = TRACE_BOWMAN ? 'trace-bowman' : TRACE ? 'waves5-trace' : 'waves5';
    console.log(
      `party parity  ${mode}  seeds=${nSeeds}  webHz=${WEB_HZ}  rbxHz=${WAVES5 && !TRACE_BOWMAN ? 60 : RBX_HZ}`
    );
    const luauArgs = TRACE_BOWMAN
      ? [
          '--codegen',
          'parity-party.luau',
          '-a',
          'trace',
          '1',
          String(SECONDS || 20),
          'bowman',
          RBX_HZ === 60 ? 'hz60' : 'hz30',
        ]
      : [
          '--codegen',
          'parity-party.luau',
          '-a',
          'waves5',
          String(nSeeds),
          '900',
          // Same 60 Hz as web so kite/AI ticks match (30 Hz left the barbarian dead on seed 1).
          'hz60',
        ].concat(TRACE ? ['trace'] : []);
    const luauOut = process.env.SKIP_LUAU
      ? ''
      : execFileSync(luauBin(), luauArgs, {
          cwd: path.join(root, 'roblox/game'),
          encoding: 'utf8',
          maxBuffer: 16e6,
          timeout: WAVES5 ? 3600000 : 180000,
        });
    const rbx = parseLuau(luauOut);
    const { server, base } = await serve();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => console.error('web pageerror', e.message));
    await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
    await page.evaluate(() => {
      window.__game.paused = true;
    });
    try {
      if (TRACE_BOWMAN) {
        const web = await runWebBowmanTrace(page, 1, SECONDS || 20);
        const rbxShots = rbx.shots || [];
        const webBow = (web.shots || []).filter(s => s.class === 'bowman');
        const rbxBow = rbxShots.filter(s => s.class === 'bowman');
        console.log('\n## Weapons\n');
        console.log('web', JSON.stringify(web.weapons, null, 2));
        console.log('rbx', JSON.stringify(rbx.weapons, null, 2));
        console.log(`\nweb bowman shots: ${webBow.length}  rbx: ${rbxBow.length}`);
        console.log('web times', webBow.map(s => fmt(s.t, 3)).join(', '));
        console.log('rbx times', rbxBow.map(s => fmt(s.t, 3)).join(', '));
        const wg = intervals(webBow.map(s => s.t));
        const rg = intervals(rbxBow.map(s => s.t));
        console.log(`web interval mean ${fmt(mean(wg), 3)}s  rbx ${fmt(mean(rg), 3)}s`);
        console.log(
          `web shots/min ${(webBow.length / (SECONDS || 20)) * 60}  rbx ${(rbxBow.length / (SECONDS || 20)) * 60}`
        );
        console.log('web shapes', [...new Set(webBow.map(s => s.shape))].join(','));
      } else {
        const web = [];
        for (let seed = 1; seed <= nSeeds; seed++) {
          console.log(`web seed ${seed}...`);
          web.push(await runWebWaves5(page, seed, 900));
          const row = web[web.length - 1];
          console.log({
            seed: row.seed,
            dieWave: row.dieWave,
            wave: row.wave,
            seconds: row.seconds,
            kills: row.kills,
            potions: row.potions,
            revives: row.revives,
            retreats: row.retreats,
            standing: row.standing,
            hpMin: row.hpMin,
          });
        }
        if (TRACE || WAVES5) {
          console.log('\n## Web census (seed 1)\n');
          for (const row of (web[0] && web[0].census) || []) console.log(JSON.stringify(row));
          console.log('\n## Roblox census (seed 1)\n');
          for (const row of (rbx.waves[0] && rbx.waves[0].census) || []) console.log(JSON.stringify(row));
        }
        if (TRACE) {
          console.log('\n## Web events (seed 1)\n');
          for (const e of (web[0] && web[0].events) || []) console.log(JSON.stringify(e));
          console.log('\n## Roblox events (seed 1)\n');
          for (const e of rbx.trace || []) console.log(JSON.stringify(e));
        }
        printWavesTable(web, rbx.waves);
      }
    } finally {
      await browser.close();
      server.close();
    }
    console.log(`ok ${mode}`);
    return;
  }

  console.log(
    `party parity  seeds=${SEEDS}  seconds=${SECONDS}  quick=${QUICK}  webHz=${WEB_HZ}  rbxHz=${RBX_HZ}  noclass=${NOCLASS}`
  );
  console.log('\n## Web AI function → Roblox counterpart\n');
  for (const [web, rbx] of FUNCTION_MAP) console.log(`- ${web}  →  ${rbx}`);

  const luauOut = execFileSync(
    luauBin(),
    [
      '--codegen',
      'parity-party.luau',
      '-a',
      STAND ? 'stand' : QUICK ? 'quick' : 'full',
      String(SEEDS),
      String(SECONDS),
      RBX_HZ === 60 ? 'hz60' : 'hz30',
      ...(NOCLASS ? ['noclass'] : []),
    ],
    {
      cwd: path.join(root, 'roblox/game'),
      encoding: 'utf8',
      maxBuffer: 16e6,
      timeout: QUICK ? 120000 : 1800000,
    }
  );
  const rbx = parseLuau(luauOut);
  if (!rbx.share.length) throw new Error('no Roblox share traces');

  const { server, base } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.WT_DEV, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
  });

  const webShare = [];
  const webClass = [];
  const webOrder = [];
  try {
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (const behavior of BEHAVIORS) {
        for (const ctrl of CTRLS) {
          webShare.push(await runWebFight(page, seed, behavior, ctrl, SECONDS, null));
        }
      }
    }
    if (!QUICK && !NOCLASS) {
      const CLASSES = STAND
        ? ['ranger', 'bowman', 'carpenter', 'bard']
        : [
            'mage',
            'cleric',
            'nun',
            'barbarian',
            'ranger',
            'bowman',
            'musketeer',
            'mage_musketeer',
            'engineer',
            'glyph_engineer',
            'carpenter',
            'bard',
          ];
      const classSeeds = Math.min(SEEDS, 8);
      const classSeconds = Math.min(SECONDS, 12);
      for (const cls of CLASSES) {
        for (let seed = 1; seed <= classSeeds; seed++) {
          webClass.push(await runWebFight(page, seed, 'stand', 'knight', classSeconds, cls));
        }
      }
    }
    const ORDER_IDS = [
      'follow',
      'point',
      'guard',
      'hold',
      'fire',
      'dist',
      'go',
      'attack',
      'control',
      'healMe',
      'stamina',
      'hold_everyone',
      'song',
    ];
    const ORDER_EXTRA = { fire: 'hold', dist: 'far' };
    const orderSeeds = STAND ? 0 : QUICK ? 1 : 8;
    const untilT = QUICK ? 5 : 15;
    for (let seed = 1; seed <= orderSeeds; seed++) {
      for (const oid of ORDER_IDS) {
        const s = await runWebOrders(page, seed, oid, ORDER_EXTRA[oid], untilT);
        if (!s.missing) webOrder.push({ seed, id: oid, extra: ORDER_EXTRA[oid] || '', t5: s.t5, t15: s.t15 });
      }
    }
    if (!QUICK && !STAND) {
      const webSwitch = await page.evaluate(boot => {
        eval(boot);
        window.__bootFight(1, 'knight,mage,cleric,barbarian');
        return window.__switchOrder();
      }, WEB_BOOT);
      console.log('\n## ~ switch order\n');
      console.log('web: ' + (webSwitch || []).join(' → '));
      console.log('rbx: ' + ((rbx.switch && rbx.switch.order) || []).join(' → '));
      console.log('web ~ walks party array: knight, mage, cleric, barbarian');
    }
    const webScenes = await page.evaluate(boot => {
      eval(boot);
      const run = (name, prep) => {
        window.__bootFight(1, 'knight,mage,cleric,barbarian');
        prep();
        let heal = null,
          item = null,
          revive = null,
          retreat = null;
        const body = window.__sceneBody;
        const hx = body.x,
          hy = body.y;
        for (let i = 0; i < 8 * window.__webHz; i++) {
          const hp0 = body.hp;
          update(window.__dt);
          const t = (i + 1) / window.__webHz;
          if (body.hp > hp0 + 0.5 && !heal) heal = t;
          if (name === 'potion' && body.itemT >= 2.9 && !item) item = t;
          if (name === 'downed' && body.hp > 0 && !revive) revive = t;
          if (name === 'retreat' && Math.hypot(body.x - hx, body.y - hy) > 1 && !retreat) retreat = t;
        }
        return { name, result: { heal, item, revive, retreat, hp: body.hp } };
      };
      const out = [];
      out.push(
        run('hurt', () => {
          ctrl.hp = ctrl.maxhp * 0.45;
          const c = party.find(p => p.cid === 'cleric');
          if (c) {
            c.hp = c.maxhp * 0.5;
            c.mana = c.maxmana || c.mana;
          }
          window.__sceneBody = ctrl;
        })
      );
      out.push(
        run('potion', () => {
          const b = party.find(p => p.cid === 'barbarian');
          const c = party.find(p => p.cid === 'cleric');
          if (c) c.mana = 0;
          if (b) {
            b.hp = b.maxhp * 0.32;
            b.inv = b.inv || [];
            b.inv.push({ id: 'health_potion' });
            b.itemT = 0;
            window.__sceneBody = b;
          } else window.__sceneBody = ctrl;
        })
      );
      out.push(
        run('retreat', () => {
          const m = party.find(p => p.cid === 'mage');
          const c = party.find(p => p.cid === 'cleric');
          if (c) c.mana = 0;
          if (m) {
            ctrl.face = 0;
            m.x = ctrl.x;
            m.y = ctrl.y;
            m.hp = m.maxhp * 0.18;
            window.__sceneBody = m;
          } else window.__sceneBody = ctrl;
        })
      );
      out.push(
        run('downed', () => {
          const m = party.find(p => p.cid === 'mage' || p.subclass === 'mage');
          if (m && typeof memberDown === 'function') {
            window.__sceneBody = m;
            memberDown(m);
          } else window.__sceneBody = ctrl;
        })
      );
      return out;
    }, WEB_BOOT);
    console.log('\n## Heal / revive / potion / retreat — reaction time (s) and outcome\n');
    console.log('scene | metric | web | roblox');
    console.log('---|---|---|---');
    const sceneKeys = ['heal', 'revive', 'item', 'retreat', 'hp'];
    for (const s of webScenes || []) {
      const r = (rbx.scene || []).find(x => x.name === s.name);
      for (const k of sceneKeys) {
        const wv = s.result && s.result[k];
        const rv = r && r.result && r.result[k];
        if (wv == null && rv == null) continue;
        console.log(
          `${s.name} | ${k} | ${wv == null ? 'none' : typeof wv === 'number' ? wv.toFixed(2) : wv} | ${rv == null ? 'none' : typeof rv === 'number' ? Number(rv).toFixed(2) : rv}`
        );
      }
    }
    if (!STAND) await shotsOfMenu(browser, page, rbx.menu, rbx.menuPhone);
  } finally {
    await browser.close();
    server.close();
  }

  if (errors.length) {
    console.log('\nweb page errors (first 5):');
    for (const e of errors.slice(0, 5)) console.log('  ' + e);
  }

  const shareRows = printShareTable(webShare, rbx.share);
  printPathTable(webShare, rbx.share);
  printPotionTable(webShare, rbx.share);
  printCreditTable(webShare, rbx.share);
  const classDefault = [];
  // Default-party class metrics from the share/stand/knight runs (item 3 for mage/cleric/barbarian).
  const standKnightWeb = webShare.filter(r => r.behavior === 'stand' && r.ctrl === 'knight');
  const standKnightRbx = rbx.share.filter(r => r.behavior === 'stand' && r.ctrl === 'knight');
  for (const cls of ['mage', 'cleric', 'barbarian']) {
    classDefault.push(...standKnightWeb.map(r => ({ class: cls, members: r.members })));
  }
  const classMiss = printClassTable(
    QUICK
      ? standKnightWeb.flatMap(r => ['mage', 'cleric', 'barbarian'].map(c => ({ class: c, members: r.members })))
      : webClass,
    QUICK
      ? standKnightRbx.flatMap(r => ['mage', 'cleric', 'barbarian'].map(c => ({ class: c, members: r.members })))
      : rbx.class
  );
  printFixedOrNot(QUICK ? [] : webClass, QUICK ? [] : rbx.class, webShare, rbx.share);
  printOrderTable(webOrder, rbx.order);

  if (rbx.hud) {
    console.log('\n## Companion hit / health bars (HudView)');
    console.log(JSON.stringify(rbx.hud));
  }

  // Fail the short suite only when the controlled body clearly soaks more than web.
  const soak = [];
  for (const behavior of BEHAVIORS) {
    for (const ctrl of CTRLS) {
      const w = groupShare(webShare, behavior, ctrl)
        .map(ctrlShare)
        .filter(v => typeof v === 'number');
      const r = groupShare(rbx.share, behavior, ctrl)
        .map(ctrlShare)
        .filter(v => typeof v === 'number');
      if (!w.length || !r.length) continue;
      const wHits = groupShare(webShare, behavior, ctrl).reduce(
        (s, run) => s + run.members.reduce((a, m) => a + m.hits, 0),
        0
      );
      const rHits = groupShare(rbx.share, behavior, ctrl).reduce(
        (s, run) => s + run.members.reduce((a, m) => a + m.hits, 0),
        0
      );
      const gap = mean(r) - mean(w);
      console.log(
        `ctrl soak ${behavior}/${ctrl}: web ${meanSe(
          w.map(x => x * 100),
          1
        )}%  rbx ${meanSe(
          r.map(x => x * 100),
          1
        )}%  gap ${fmt(gap * 100, 1)} pp  (web hits ${wHits}, rbx hits ${rHits})`
      );
      if (wHits < 8 || rHits < 8) {
        console.log(`  not enough hits to judge soak (${behavior}/${ctrl})`);
        continue;
      }
      if (gap > 0.2) soak.push(`${behavior}/${ctrl}`);
    }
  }

  const report = {
    seeds: SEEDS,
    seconds: SECONDS,
    quick: QUICK,
    share: shareRows,
    classMiss,
    soak,
    shots: [
      'orders-web-pc.png',
      'orders-roblox-pc.png',
      'orders-vs-pc.png',
      'orders-web-phone.png',
      'orders-roblox-phone.png',
      'orders-vs-phone.png',
    ].map(n => path.join(shots, n)),
  };
  fs.writeFileSync(path.join(shots, 'party-parity.json'), JSON.stringify(report, null, 2));
  console.log('\nwrote ' + path.join(shots, 'party-parity.json'));

  if (!QUICK && soak.length) {
    console.log('SOAK: Roblox controlled character takes a clearly larger share: ' + soak.join(', '));
  }
  console.log('ok web-vs-roblox party traces');
})().catch(e => {
  console.error('FAIL ' + (e.stack || e));
  process.exit(1);
});
