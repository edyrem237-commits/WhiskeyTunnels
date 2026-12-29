// Automated X-vs-Y invariant matrix: npm run test:matrix
// Boots the real game (index.html?stage=devtest) in headless Chromium, pauses the loop and drives the real engine
// functions through structured matrices:
//   1. Weapon x Enemy damage & stamina      4. Elevation & bridge traversal
//   2. Spell x Target / effect              5. Night darkness x torch/fire x chest/enemy visibility
//   3. Biome x fire spread                  6. Building x material x effort x auto-connect
// Prints a PASS/FAIL table per suite with assertion counts and exits non-zero on any failure.
// `npm test` runs it in shards (--shard 1/3). Needs Playwright with Chromium (same as the smoke test).
const { chromium } = require('playwright');
const { serve, stillMenu, shard } = require('./devlab-browser');

// ---------- suites (each runs inside the page and returns [{ name, ok, info }]) ----------

/** Shared page helpers, installed as window.__mx. */
function installHelpers() {
  const g = window.__game;
  const mx = {};
  window.__mx = mx;
  mx.g = g;
  mx.steps = (n, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) g.update(dt);
  };
  mx.member = cid => g.party.find(m => m.cid === cid);
  mx.control = cid => {
    const i = g.party.findIndex(m => m.cid === cid);
    if (i >= 0) g.setCtrl(i);
    return g.ctrl;
  };
  /** Reset to a quiet dev-test stage: paused loop, fixed day, sunny, no forts/fx/projectiles beyond the bays. */
  mx.reset = () => {
    g.paused = true;
    g.setMode('devtest');
    g.startRun();
    // The matrix tests every spell's mechanics, so casters know every spell regardless of spell tiers.
    for (const m of g.party) if (m.known) for (const id of SPELLS) m.known[id] = true;
    window.WT_DEV.setTime(60);
    window.WT_DEV.setWeather('sunny');
    ents = [];
    g.fx.length = 0;
    mouse.l = false;
    for (const k in keys) keys[k] = false;
  };
  /** Park every party member except keep far away in the original area so allies never join the fight. */
  mx.park = keep => {
    let k = 0;
    for (const p of g.party)
      if (p !== keep) {
        p.x = 3.5 + k * 1.2;
        p.y = 19.5;
        p.vx = p.vy = 0;
        k++;
      }
  };
  mx.flat = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        g.map[y * g.MW + x] = 0;
        g.elev[y * g.MW + x] = 0;
      }
  };
  mx.dummy = (type, x, y) => {
    spawnEnemy(type, x, y);
    const e = g.ents[g.ents.length - 1];
    e.hp = e.maxhp = 100000;
    e.st = 'stun';
    e.t = 1e9;
    return e;
  };
  mx.vis = (x, y) => !!g.vis[Math.floor(y) * g.MW + Math.floor(x)];
  mx.countVis = () => {
    let n = 0;
    for (let i = 0; i < g.vis.length; i++) if (g.vis[i]) n++;
    return n;
  };
}

async function suiteWeapons() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  const D = window.WT_DEFAULTS;
  const weapons = Object.entries(D.items).filter(([, it]) => it.type === 'weapon');
  const enemyTypes = Object.keys(D.enemies);
  ok('weapon list covers 115 class weapons + dagger + starters', weapons.length >= 116, weapons.length);
  const sword = D.items.iron_sword,
    dagger = D.items.dagger;
  ok(
    'dagger costs less stamina and deals less damage than the starter sword',
    dagger.staminaCost < sword.staminaCost && dagger.damage < sword.damage,
    { dagger: [dagger.damage, dagger.staminaCost], sword: [sword.damage, sword.staminaCost] }
  );
  // Mage carries the dagger as its secondary
  const mage = mx.member('mage');
  ok('spellbook class (mage) has the dagger as secondary', mage && mage.eq.secondary === 'dagger', mage && mage.eq);

  let badStats = [];
  for (const [id, w] of weapons) {
    const good =
      w.damage > 0 &&
      (w.shape === 'musket' ? w.staminaCost === 0 : w.staminaCost > 0) &&
      w.speed > 0 &&
      (w.range ? w.range > 0 && w.projectileSpeed > 0 : w.reach > 0);
    if (!good) badStats.push(id);
  }
  ok(
    'every weapon has positive damage, speed, reach/range and stamina cost (muskets shoot for free)',
    !badStats.length,
    badStats
  );

  // Real hits: every weapon x every enemy type
  const m = mx.control('knight');
  window.WT_DEV.tpBay('combat');
  mx.park(m);
  mx.flat(38, 2, 54, 19);
  let hits = 0,
    mismatches = [],
    stamMismatch = [],
    fxMissing = [];
  const savedRnd = rnd;
  for (const [id, w] of weapons) {
    for (const type of enemyTypes) {
      ents = [];
      projs.length = 0;
      m.x = 43.5;
      m.y = 11.5;
      m.vx = m.vy = 0;
      m.face = 0;
      m.atk = null;
      m.stunT = 0;
      m.reloads = {};
      m.loads = {};
      m.eq.weapon = id;
      m.eq.secondary = null;
      m.hand = 'weapon';
      m.sta = maxSta(m);
      const ranged = !!w.range;
      const e = mx.dummy(type, m.x + (ranged ? 3 : Math.min(0.8, w.reach * 0.6)), m.y);
      const hp0 = e.hp,
        sta0 = m.sta;
      fx.length = 0;
      rnd = () => 0.5; // centre musket spread
      mouse.l = false;
      // swings with a melee style go to the cursor, so put it on the dummy
      const at = g.toScreenZ(e.x, e.y, e.z);
      mouse.sx = at.x;
      mouse.sy = at.y;
      m.combo = null;
      startSwing(m, 'right');
      if (m.atk) m.atk.hold = false;
      rnd = savedRnd;
      const staUsed = sta0 - m.sta;
      const swingDmg = m.atk ? m.atk.dmg : null;
      if (Math.abs(staUsed - w.staminaCost) > 1e-6) stamMismatch.push(id + '/' + type + ':' + staUsed.toFixed(2));
      const kinds = new Set();
      for (let i = 0; i < 150 && e.hp === hp0; i++) {
        rnd = () => 0.5;
        g.update(1 / 60);
        rnd = savedRnd;
        e.st = 'stun';
        e.t = 1e9;
        for (const q of fx) kinds.add(q.kind);
      }
      for (let i = 0; i < 20; i++) {
        g.update(1 / 60);
        for (const q of fx) kinds.add(q.kind);
      }
      const dealt = hp0 - e.hp;
      let expected;
      if (ranged) {
        // the enemy is unhurt, so a musket ball gets its opening shot
        const opening = w.shape === 'musket' ? 1 + D.musketLoad.openingShot : 1;
        expected = Math.round(w.damage * (1 + (m.mul.damage || 0)) * opening);
      } else expected = Math.round(swingDmg); // the swing's own damage, fixed when the swing starts
      hits++;
      if (dealt !== expected) mismatches.push(id + '/' + type + ':' + dealt + '!=' + expected);
      // slash arc for melee, tracer for bows/muskets
      // slash arc for melee (after the wind-up), tracer for bows/muskets (at the shot)
      // weapons with a melee style draw their smear with the blade instead of an effect
      if (ranged ? !kinds.has('tracer') : !kinds.has('slash') && !meleeStyle(w)) fxMissing.push(id + '/' + type);
    }
  }
  ok(
    'every weapon x enemy hit removes exactly the engine-expected HP (' + hits + ' hits)',
    !mismatches.length,
    mismatches.slice(0, 8)
  );
  ok('every weapon swing deducts exactly its stamina cost', !stamMismatch.length, stamMismatch.slice(0, 8));
  ok('melee swings emit slash FX and bows/muskets emit tracer FX', !fxMissing.length, fxMissing.slice(0, 8));

  // Sword style: a combo that carries the body forward and leans toward the enemy under the cursor
  const style = D.sword.styles.blade;
  const swing = () => {
    m.atk = null;
    m.sta = maxSta(m);
    startSwing(m, 'thrust');
    const a = m.atk;
    for (let i = 0; i < 200 && m.atk === a; i++) g.update(1 / 60);
    return a;
  };
  const aim = (x, y) => {
    const at = g.toScreenZ(x, y, m.z);
    mouse.sx = at.x;
    mouse.sy = at.y;
  };
  const park = () => {
    m.x = 43.5;
    m.y = 11.5;
    m.vx = m.vy = 0;
    m.face = 0;
  };
  ok(
    'every melee weapon and bare hands have a combo',
    meleeStyle({}) && weapons.every(([, w]) => w.range || meleeStyle(w)),
    weapons.filter(([, w]) => !w.range && !meleeStyle(w)).map(([id]) => id)
  );
  ents = [];
  // chained steps flow: the blade never jumps, and the next step cuts the recovery short
  const jumps = {};
  for (const id of [
    'iron_sword',
    'knight_claymore',
    'one_handed_axe',
    'two_handed_axe',
    'morning_star',
    'cleric_great_warhammer',
    'dagger',
    'magic_staff',
    'tome',
  ]) {
    m.eq.weapon = id;
    m.hand = 'weapon';
    m.atk = m.combo = null;
    mouse.l = false;
    park();
    aim(48, 11.5);
    m.sta = maxSta(m);
    startSwing(m, 'left');
    let last = null,
      most = 0;
    for (let i = 0; i < 240 && m.atk; i++) {
      const p = comboPose(m.atk, m.atk.t);
      if (last) most = Math.max(most, Math.abs(angDiff(p.a, last.a)), Math.abs(p.z - last.z) / 40);
      last = p;
      m.sta = maxSta(m);
      startSwing(m, 'left');
      g.update(1 / 60);
    }
    const st = meleeStyle(IT[id] || UN);
    // Fast blade strikes finish in fewer frames, so the same choreography can move the tip farther per tick.
    const jumpLimit = st && Math.min(...st.steps.map(S => S.strike)) < 1.2 ? 0.95 : 0.75;
    if (most > jumpLimit || !m.atk) jumps[id] = most;
  }
  ok('chained swings flow into each other with every weapon', !Object.keys(jumps).length, jumps);
  m.atk = null;
  m.eq.weapon = 'iron_sword';
  m.hand = 'weapon';
  m.combo = null;
  mouse.l = false;
  const dirs = [],
    moved = [];
  for (let i = 0; i <= style.steps.length; i++) {
    park();
    aim(48, 11.5);
    const a = swing();
    dirs.push(a.dir);
    // how far, whichever way the step angles off
    moved.push(+Math.hypot(m.x - 43.5, m.y - 11.5).toFixed(2));
  }
  const want = style.steps.map(s => s.dir).concat(style.steps[0].dir);
  ok('sword combo runs its steps in order and starts over', dirs.join() === want.join(), dirs);
  ok(
    'sword blade opens on a thrust and finishes on a cleave, not a second thrust',
    style.steps[0].dir === 'thrust' &&
      style.steps[4].dir !== 'thrust' &&
      style.steps.filter(S => S.dir === 'thrust').length === 1,
    style.steps.map(S => S.dir)
  );
  const reachEngage = S => S.forward + (S.reach || 1) * (S.dir === 'thrust' ? 1.2 : 1);
  const openerWeak = {};
  for (const [id, st] of Object.entries(D.sword.styles)) {
    const scores = st.steps.map(reachEngage);
    const max = Math.max(...scores);
    if (scores[0] + 1e-6 < max) openerWeak[id] = { hit1: +scores[0].toFixed(3), max: +max.toFixed(3) };
  }
  ok('every melee style opens on its longest reach in the string', !Object.keys(openerWeak).length, openerWeak);
  ok(
    'every combo step carries the swordsman forward',
    moved.every((d, i) => {
      const S = style.steps[i % style.steps.length];
      return Math.abs(d - Math.hypot(S.forward, S.side)) < 0.02;
    }),
    moved
  );
  for (let i = 0; i < 90; i++) g.update(1 / 60);
  park();
  aim(48, 11.5);
  ok('a pause starts the combo again', swing().dir === style.steps[0].dir);
  // chaining takes a click for each step: a click during a swing asks for the next, a held button does not
  const settle = () => {
    for (let i = 0; i < 200; i++) g.update(1 / 60);
  };
  const clickThrough = again => {
    settle();
    park();
    aim(48, 11.5);
    m.sta = maxSta(m);
    startSwing(m, 'thrust');
    m.atk.hold = false;
    const first = m.atk;
    if (again) startSwing(m, 'thrust');
    for (let i = 0; i < 200 && m.atk === first; i++) g.update(1 / 60);
    return m.atk;
  };
  ok('one click swings once', clickThrough(false) === null);
  const next = clickThrough(true);
  ok('a second click chains the next step', next && next.dir === style.steps[1].dir, next && next.dir);
  settle();
  // holding winds the step up where you stand; letting go strikes and steps, with no next swing on its own
  park();
  aim(48, 11.5);
  m.sta = maxSta(m);
  mouse.l = true;
  startSwing(m, 'thrust');
  const held = m.atk;
  settle();
  ok('holding the button keeps the wind-up, without stepping', m.atk === held && held.t === held.wind && m.x === 43.5);
  mouse.l = false;
  settle();
  ok('letting go strikes and steps once', m.atk === null && m.x > 43.8, m.x);
  // aim assist: the cursor on an enemy off to the side pulls the step to them and stops short of them
  park();
  m.combo = null;
  const near = mx.dummy('grunt', 44.5, 12.9);
  aim(near.x, near.y);
  const a = swing();
  const to = Math.atan2(near.y - 11.5, near.x - 43.5),
    gapLeft = Math.hypot(44.5 - m.x, 12.9 - m.y) - near.r - m.r; // where it stood, before the knockback
  ok('aim assist turns the step to the enemy under the cursor', Math.abs(a.face - to) < 0.05 && a.hit.has(near), {
    face: a.face,
    to,
  });
  ok('the step stops at striking distance', gapLeft > 0 && gapLeft < style.assist.gap + 0.1, gapLeft);
  // only the first step of a combo string gets the quicker opening wind-up (sword.firstStrikeWind)
  const swingWind = stepN => {
    m.atk = null;
    m.combo = null;
    mouse.l = false;
    park();
    aim(48, 11.5);
    m.sta = maxSta(m);
    if (stepN > 0) m.combo = { n: stepN - 1, until: time + 99, reset: style.reset, link: style.link };
    startSwing(m, 'thrust');
    const w = m.atk.wind;
    m.atk = null;
    return w;
  };
  const openWind = swingWind(0),
    chainWind = swingWind(1),
    fsMul = D.sword.firstStrikeWind || 1;
  ok(
    'first combo step wind-up is shortened by firstStrikeWind',
    fsMul < 1 &&
      openWind < chainWind &&
      Math.abs(openWind / chainWind - (style.steps[0].wind * fsMul) / style.steps[1].wind) < 0.02,
    { openWind, chainWind, fsMul }
  );
  // One-handed blade: deliberate 2/3-speed chain; sustained DPS stays near the old blade string for this character.
  const bladeChainStats = (steps, link) => {
    const SW = D.sword,
      w = D.items.iron_sword,
      fsMul = SW.firstStrikeWind || 1,
      sp = (m.c.meleeSpeed || 1) * w.speed * attackSpeedOf(m) * (0.6 + 0.4 * 1),
      baseWind = (SW.windup / sp) * (1 - Math.min(0.5, (m.mul && m.mul.windup) || 0)),
      baseStrike = 0.13 / Math.sqrt(sp),
      baseRec = SW.recover / sp,
      baseDmg = w.damage * (m.c.meleeDamage || 1) * (1 + (m.mul ? m.mul.damage : 0)),
      out = { dps: 0, time: 0, dmg: 0, steps: [] };
    steps.forEach((S, n) => {
      let wind = baseWind * S.wind;
      if (!n) wind *= fsMul;
      const strike = baseStrike * S.strike,
        rec = baseRec * S.recover * link,
        stepTime = wind + strike + rec;
      out.time += stepTime;
      out.dmg += baseDmg * S.damage;
      out.steps.push({ stepTime, damage: Math.round(baseDmg * S.damage), mult: S.damage });
    });
    out.dps = out.dmg / out.time;
    return out;
  };
  const bladeOldSteps = [
    { wind: 0.8, strike: 2.52, recover: 1.2, damage: 0.9 },
    { wind: 0.63, strike: 2.52, recover: 1.2, damage: 0.9 },
    { wind: 0.77, strike: 4.2, recover: 1.1, damage: 1.03 },
    { wind: 0.77, strike: 3.78, recover: 1.3, damage: 1.08 },
    { wind: 1.82, strike: 3.36, recover: 1.8, damage: 1.53 },
  ];
  const bladeBaseline = bladeChainStats(bladeOldSteps, 0.12);
  const bladeNew = bladeChainStats(style.steps, style.link);
  ok(
    'sword blade combo chains deliberate beats (steps 0–3 about 0.28–0.34s each at 2/3 speed)',
    bladeNew.steps.slice(0, 4).every(s => s.stepTime > 0.26 && s.stepTime < 0.36),
    bladeNew.steps
  );
  ok(
    'sword blade sustained chain DPS matches baseline within 5%',
    Math.abs(bladeNew.dps / bladeBaseline.dps - 1) < 0.05,
    {
      dps: +bladeNew.dps.toFixed(2),
      baseline: +bladeBaseline.dps.toFixed(2),
      time: +bladeNew.time.toFixed(3),
      oldTime: +bladeBaseline.time.toFixed(3),
    }
  );
  ok(
    'every iron sword blade step clears substantial-hit floor on item damage (8)',
    style.steps.every(S => sword.damage * S.damage >= 8),
    style.steps.map(S => +(sword.damage * S.damage).toFixed(2))
  );
  park();
  m.combo = null;
  m.x = 43.5;
  m.y = 11.5;
  m.face = 0;
  m.sta = maxSta(m);
  m.hp = m.maxhp;
  spawnEnemy('zombie', 44.02, 11.5);
  const z = ents[ents.length - 1];
  z.hp = z.maxhp = 1;
  z.st = 'wind';
  z.t = D.enemies.zombie.windup * 0.9;
  z.target = m;
  z.face = 0;
  z.aggro = true;
  const hp0 = m.hp,
    zhp0 = z.hp;
  mouse.l = false;
  startSwing(m, 'right');
  if (m.atk) m.atk.hold = false;
  let playerHit = false,
    hurt = false;
  for (let i = 0; i < 90 && !hurt; i++) {
    g.update(1 / 60);
    if (z.hp < zhp0) playerHit = true;
    if (m.hp < hp0) hurt = true;
  }
  ok('first strike reaches a winding zombie before its swing lands', playerHit && !hurt, {
    playerHit,
    hurt,
    openWind: +openWind.toFixed(3),
  });
  ents = [];

  // Not enough stamina: a swing is refused and nothing is spent
  m.eq.weapon = 'iron_sword';
  m.atk = null;
  m.sta = 2;
  const before = m.sta;
  startSwing(m, 'right');
  ok('swing refused when stamina is below the weapon cost', m.atk === null && m.sta === before, {
    sta: m.sta,
    atk: !!m.atk,
  });
  return out;
}

async function suiteSpells() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  const m = mx.control('mage');
  window.WT_DEV.tpBay('combat');
  mx.park(m);
  mx.flat(38, 2, 54, 19);
  const SP = window.WT_DEFAULTS.spells;
  const cast = id => {
    ents = [];
    projs.length = 0;
    fx.length = 0;
    puddles.length = 0;
    m.x = 43.5;
    m.y = 11.5;
    m.mana = m.c.mana;
    const e = mx.dummy('grunt', m.x + 3, m.y);
    const mana0 = m.mana,
      hp0 = e.hp;
    const casted = g.castSpell(m, id, e.x, e.y);
    const spent = mana0 - m.mana; // measured before mana regenerates
    for (let i = 0; i < 120 && e.hp === hp0; i++) {
      g.update(1 / 60);
      e.st = 'stun';
      e.t = 1e9;
    }
    for (let i = 0; i < 5; i++) g.update(1 / 60);
    return {
      casted,
      spent,
      dealt: hp0 - e.hp,
      kinds: new Set(fx.map(q => q.kind)),
      puddles: puddles.length,
      slow: e.slowT || 0,
      e,
    };
  };
  {
    const r = cast('fireball');
    ok(
      'fireball: spends its mana, damages the target, emits dark_smoke + blaze FX',
      r.casted && r.spent === SP.fireball.mana && r.dealt > 0 && r.kinds.has('dark_smoke') && r.kinds.has('blaze'),
      { spent: r.spent, dealt: r.dealt, fx: [...r.kinds] }
    );
  }
  // the four first spells work while they are held (js/58-held.js); a scripted cast holds itself
  const holdSpell = (id, seconds, dx = 3) => {
    ents = [];
    projs.length = 0;
    fx.length = 0;
    puddles.length = 0;
    resetHeld();
    g.fireTiles.clear(); // the flamethrower sets the grass alight; keep it off the caster
    m.x = 43.5;
    m.y = 11.5;
    m.stunT = 0;
    m.mana = m.c.mana = Math.max(m.c.mana, 100);
    const e = mx.dummy('grunt', m.x + dx, m.y);
    e.hp = e.maxhp = 5000;
    e.b = { ...e.b, speed: 0, damage: 0 }; // it takes the spell and does not fight back
    m.hp = m.maxhp;
    const mana0 = m.mana;
    const casted = g.castSpell(m, id, e.x, e.y);
    let lifted = 0,
      most = 0,
      flame = 0;
    const kinds = new Set();
    for (let i = 0; i < seconds * 60; i++) {
      g.update(1 / 60);
      lifted = Math.max(lifted, e.lift || 0);
      most = Math.max(most, rockCount(m));
      flame = Math.max(flame, flames.length);
      for (const q of fx) kinds.add(q.kind);
    }
    return {
      casted,
      spent: mana0 - m.mana,
      dealt: 5000 - e.hp,
      lifted,
      most,
      flame,
      kinds,
      puddles: puddles.length,
      slow: e.slowT || 0,
      moved: e.x - (43.5 + dx),
      busy: !!m.channel,
    };
  };
  {
    const r = holdSpell('firebolt', 1.5);
    ok(
      'flamethrower: pours flame, drains mana and burns the target',
      r.casted &&
        r.flame > 20 &&
        r.spent > 0 &&
        r.dealt > 0 &&
        !r.busy &&
        [...g.fireTiles.values()].every(f => f.light),
      r
    );
  }
  {
    // five in a row: the first three burn, and the flame is seen between them but never past the third
    ents = [];
    resetHeld();
    g.fireTiles.clear();
    m.mana = m.c.mana;
    const row = [1.5, 2.4, 3.3, 4.2, 5.1].map(d => mx.dummy('grunt', m.x + d, m.y));
    for (const e of row) {
      e.hp = e.maxhp = 5000;
      e.b = { ...e.b, speed: 0, damage: 0 };
    }
    g.castSpell(m, 'firebolt', row[4].x, row[4].y);
    let between = 0,
      past = 0;
    for (let i = 0; i < 50; i++) {
      g.update(1 / 60);
      g.fireTiles.clear();
      for (const f of flames) {
        if (f.rise) continue;
        if (f.x > row[1].x + 0.2 && f.x < row[2].x - 0.2) between++;
        if (f.x > row[3].x && Math.abs(f.y - m.y) < 0.2) past++;
      }
    }
    const burnt = row.map(e => e.hp < 5000);
    ok(
      'flamethrower: goes through to the third enemy in line and no further',
      burnt.join() === 'true,true,true,false,false' && between > 20 && past === 0,
      { burnt, between, past }
    );
    ents = [];
  }
  {
    const r = holdSpell('water', 1, 2);
    ok(
      'water whip: one lash damages and slows the target and wets the floor',
      r.casted && r.dealt > 0 && r.slow > 0 && r.kinds.has('splash') && r.puddles > 0 && !r.busy,
      r
    );
  }
  {
    const early = holdSpell('air', 0.8);
    ok('wind current: nothing happens before the charge is done', early.casted && !early.dealt && !early.spent, early);
    const r = holdSpell('air', 2.4);
    ok(
      'wind current: damages the target and throws it up and back',
      r.dealt > 0 && r.lifted > 10 && r.moved > 0.5 && r.kinds.has('gust'),
      r
    );
  }
  {
    const r = holdSpell('earth', 3.5);
    ok(
      'rubble revolver: gathers its six stones and shoots them',
      r.casted && r.most === SP.earth.max && r.dealt > 0 && !r.busy,
      r
    );
  }
  {
    // the player's own button: a long hold gathers, a tap shoots one, right click drops the rest
    ents = [];
    projs.length = 0;
    resetHeld();
    m.mana = m.c.mana;
    m.spell = 'earth';
    m.hand = 'spell';
    const press = button => cv.dispatchEvent(new MouseEvent('mousedown', { button, clientX: 700, clientY: 300 }));
    const lift = () => dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    const run = seconds => {
      for (let i = 0; i < seconds * 60; i++) g.update(1 / 60);
    };
    press(0);
    run(0.38);
    lift();
    const gathered = rockCount(m);
    run(0.5);
    press(0);
    run(0.1);
    lift();
    const afterTap = rockCount(m),
      shot = projs.length;
    press(2);
    ok(
      'rubble revolver: holding gathers, a tap shoots one, right click drops them',
      gathered === 3 && afterTap === 2 && shot === 1 && rockCount(m) === 0,
      {
        gathered,
        afterTap,
        shot,
        left: rockCount(m),
      }
    );
    // one stone, one body: a neighbour touching the target takes nothing
    ents = [];
    projs.length = 0;
    resetHeld();
    m.face = 0;
    const two = [mx.dummy('grunt', m.x + 2.5, m.y), mx.dummy('grunt', m.x + 2.5, m.y + 0.3)];
    const hp = two.map(e => e.hp);
    press(0);
    run(0.25);
    lift();
    m.rockCd = 0;
    shootRock(m, 'earth', two[0].x, two[0].y);
    run(0.6);
    const hurt = two.filter((e, i) => e.hp < hp[i]).length;
    ok('rubble revolver: a stone hurts one enemy only', hurt === 1, { hurt });
    ents = [];
    resetHeld();
    // night: a flame far outside the torchless sight circle lights its own patch of ground
    ents = [];
    projs.length = 0;
    const was = [dayTime, m.face];
    dayTime = DAY_SECONDS + 60;
    m.face = Math.PI;
    const at = () => Math.floor(m.y) * MW + Math.floor(m.x + 8);
    computeVis();
    const dark = vis[at()];
    fireFlash(m.x + 8, m.y, 3, 1);
    computeVis();
    const lit = vis[at()];
    // a light fire is short, weak and marks nothing
    g.fireTiles.clear();
    const gx = Math.floor(m.x + 4),
      gy = Math.floor(m.y),
      ground = map[gy * MW + gx];
    const caught = igniteTile(gx, gy, true, m, 0, true);
    let most = g.fireTiles.size;
    for (let i = 0; i < 600; i++) {
      updateFireTiles(1 / 60);
      most = Math.max(most, g.fireTiles.size);
    }
    ok(
      'flamethrower: its fires are small, barely spread and leave no mark',
      (!caught || most <= 4) && !g.fireTiles.size && map[gy * MW + gx] === ground,
      { caught, most, left: g.fireTiles.size }
    );
    ok('firelight: fire lights the ground at night', nightFactor() === 1 && !dark && !!lit, { dark, lit });
    // soft lighting: clear and warm by the fire, fading with distance, and nothing to draw by day without a fire
    const soft = SET.softLight;
    setSoftLight(true);
    const wide = () => spreadLight(0, MW - 1, 0, MH - 1, lightDark()),
      far = (Math.floor(m.y) + 6) * MW + Math.floor(m.x + 8);
    fireFlashes.length = 0;
    fireFlash(m.x + 8, m.y, 3, 1);
    wide();
    const fireAt = at(),
      glow = [lightClear[fireAt], lightHeat[fireAt], lightHeat[far]];
    ok('soft light: fire clears and warms the ground and fades out', glow[0] > 0.8 && glow[1] > 0.8 && glow[2] < 0.1, {
      glow,
    });
    setSoftLight(false);
    const flat = cornerShade(1, 1);
    setSoftLight(soft);
    ok('soft light: turning it off drops the corner shade', flat === null, {});
    fireFlashes.length = 0;
    [dayTime, m.face] = was;
    computeVis();
    m.spell = 'firebolt';
    press(0);
    run(0.3);
    const on = !!m.channel;
    lift();
    ok('flamethrower: stops when the button is let go', on && !m.channel, { on });
    m.hand = 'weapon';
  }
  {
    m.mana = 0;
    const c = g.castSpell(m, 'fireball', m.x + 3, m.y);
    ok('spell refused with no mana', c === false && m.mana === 0, c);
  }

  // Glyphs (light / dark) cast at the secondary cursor
  const GL = window.WT_DEFAULTS.glyphs;
  for (const el of ['light', 'dark']) {
    ents = [];
    projs.length = 0;
    m.x = 43.5;
    m.y = 11.5;
    m.mana = m.c.mana;
    m.ink = m.c.ink;
    const e = mx.dummy(el === 'light' ? 'skeleton' : 'grunt', m.x + 2.5, m.y);
    g.setAuxCursor(e.x, e.y);
    const mana0 = m.mana,
      ink0 = m.ink,
      hp0 = e.hp;
    const tx = e.x,
      ty = e.y;
    g.castGlyph(m, { el, scale: 1, cx: tx, cy: ty, ex: tx, ey: ty });
    const spentMana = mana0 - m.mana,
      spentInk = ink0 - m.ink;
    for (let i = 0; i < 90 && e.hp === hp0; i++) g.update(1 / 60);
    ok(
      el + ' glyph: spends mana + ink and damages the target at the secondary cursor',
      Math.abs(spentMana - GL[el].mana) < 1e-9 && Math.abs(spentInk - GL[el].ink) < 1e-9 && hp0 - e.hp > 0,
      { mana: spentMana, ink: spentInk, dealt: hp0 - e.hp }
    );
  }

  // Cleric spells
  const c = mx.control('cleric');
  const ally = g.party.find(p => p !== c);
  for (const p of g.party) p.inv = p.inv.filter(e => !IT[e.id] || IT[e.id].type !== 'consumable');
  window.WT_DEV.tpBay('combat');
  mx.park(c);
  mx.flat(38, 2, 54, 19);
  ok(
    'cleric present with an ally',
    !!c && c.c.clerical && !!ally,
    g.party.map(p => p.cid)
  );
  // simple_heal: hover ally within 2 tiles, hold left click
  ents = [];
  c.x = 43.5;
  c.y = 11.5;
  ally.x = 44.7;
  ally.y = 11.5;
  for (const p of g.party) if (p !== c && p !== ally) ((p.x = 52.5), (p.y = 18.5));
  c.spell = 'simple_heal';
  c.hand = 'spell';
  ally.hp = ally.maxhp - 20;
  c.mana = c.c.mana * 0.5; // below max so regeneration cannot hide the cost
  // baseline: mana regenerated over the same second without healing
  const regen0 = c.mana;
  for (let i = 0; i < 60; i++) g.update(1 / 60);
  const regenOnly = c.mana - regen0;
  g.render();
  const s = toScreen(ally.x, ally.y);
  g.setMouse(s.x, s.y - 16 * ZS, true);
  const hp0 = ally.hp,
    mana0 = c.mana;
  for (let i = 0; i < 60; i++) g.update(1 / 60);
  mouse.l = false;
  const healed = ally.hp - hp0,
    manaDelta = c.mana - mana0;
  ok(
    'simple_heal: restores ally HP (~2.5 HP/s) and drains mana (~2.5 mana/s) while held',
    Math.abs(healed - 2.5) < 0.25 && Math.abs(regenOnly - manaDelta - 2.5) < 0.35,
    { healed: +healed.toFixed(2), manaNet: +manaDelta.toFixed(2), regenOnly: +regenOnly.toFixed(2) }
  );

  // fatigue_sapping: AoE around the secondary cursor
  c.spell = 'fatigue_sapping';
  ally.x = 45.5;
  ally.y = 11.5;
  ally.sta = 5;
  c.mana = c.c.mana;
  g.setAuxCursor(45.5, 11.5);
  mouse.l = true;
  const sta0 = ally.sta,
    fm0 = c.mana;
  for (let i = 0; i < 60; i++) g.update(1 / 60);
  const zone = g.fatigueZone ? { ...g.fatigueZone } : null;
  mouse.l = false;
  for (let i = 0; i < 2; i++) g.update(1 / 60);
  ok(
    'fatigue_sapping: AoE around the secondary cursor restores ally stamina and drains mana',
    ally.sta > sta0 && c.mana < fm0 && zone && zone.active,
    { sta: +(ally.sta - sta0).toFixed(2), mana: +(fm0 - c.mana).toFixed(2), zone }
  );
  // out of range cursor: compare against passive stamina regen over the same time
  ally.sta = 5;
  for (let i = 0; i < 30; i++) g.update(1 / 60);
  const passive = ally.sta - 5;
  ally.sta = 5;
  g.setAuxCursor(c.x + (SP.fatigue_sapping.maxRange || 5) + 3, c.y);
  ally.x = g.auxCursor.x;
  mouse.l = true;
  for (let i = 0; i < 30; i++) g.update(1 / 60);
  mouse.l = false;
  const gainedFar = ally.sta - 5;
  ok(
    'fatigue_sapping: cursor beyond max range does not restore stamina (only passive regen)',
    gainedFar <= passive + 0.05,
    { passive, gainedFar }
  );

  // healing_prayer: hold E for holdTime, heals, costs mana, starts cooldown
  c.spell = 'healing_prayer';
  g.fireTiles.clear();
  ents = [];
  zones.length = 0;
  for (const p of g.party) p.burn = 0;
  for (const p of g.party) if (p !== c && p !== ally) ((p.x = 3.5), (p.y = 19.5));
  c.prayerCd = 0;
  c.prayerT = 0;
  c.mana = c.c.mana;
  c.x = 43.5;
  c.y = 11.5;
  ally.x = c.x + 1.2;
  ally.y = c.y;
  ally.hp = Math.round(ally.maxhp * 0.45); // above the 40% auto-heal-item threshold
  c.hp = Math.round(c.maxhp * 0.45);
  const allyBefore = ally.hp,
    clericBefore = c.hp;
  const pm0 = c.mana;
  c.hand = 'spell';
  mouse.l = true;
  const hold = SP.healing_prayer.holdTime || 3.5;
  for (let t = 0; t < hold + 0.1; t += 1 / 60) g.update(1 / 60);
  mouse.l = false;
  const prayerHealed =
    ally.hp >= Math.min(ally.maxhp, allyBefore + 50) - 1 && c.hp >= Math.min(c.maxhp, clericBefore + 50) - 1;
  const cd = c.prayerCd;
  ok(
    'healing_prayer: heals nearby party, spends mana and starts its cooldown',
    prayerHealed &&
      pm0 - c.mana > SP.healing_prayer.mana - 1 &&
      pm0 - c.mana <= SP.healing_prayer.mana + 1e-6 &&
      cd > 0,
    { allyBefore, allyHp: ally.hp, clericBefore, clericHp: c.hp, mana: pm0 - c.mana, cd }
  );
  // cooldown blocks a second prayer
  ally.hp = Math.round(ally.maxhp * 0.45);
  const allyMid = ally.hp;
  const pm1 = c.mana;
  c.hand = 'spell';
  mouse.l = true;
  for (let t = 0; t < hold + 0.1; t += 1 / 60) g.update(1 / 60);
  mouse.l = false;
  ok('healing_prayer: cooldown prevents an immediate recast', ally.hp < allyMid + 5 && c.mana >= pm1 - 1e-6, {
    allyHp: ally.hp,
    cd: c.prayerCd,
  });
  for (let t = 0; t < (SP.healing_prayer.cooldown || 45) + 0.5; t += 0.1) c.prayerCd = Math.max(0, c.prayerCd - 0.1);
  ok('healing_prayer: cooldown expires', c.prayerCd === 0, c.prayerCd);
  return out;
}

async function suiteBiomes() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  window.WT_DEV.tpBay('biomes');
  const pal = BIOME_PALETTE;
  ok(
    'biome fire multipliers: snow < ash < forest < desert',
    pal.snow.fireMult < pal.ash.fireMult &&
      pal.ash.fireMult < pal.forest.fireMult &&
      pal.forest.fireMult < pal.desert.fireMult,
    Object.fromEntries(BIOME_IDS.map(b => [b, pal[b].fireMult]))
  );
  // locate one open grass tile in each strip of the biomes bay
  const strips = { forest: 4, snow: 9, desert: 14, ash: 20 };
  const spread = {};
  for (const [b, x] of Object.entries(strips)) {
    ok('biomes bay strip ' + b + ' is painted', g.biomeNameAt(x, 35) === b, g.biomeNameAt(x, 35));
  }
  ok('biomes bay has a water pad', g.map[29 * g.MW + 9] === 11, g.map[29 * g.MW + 9]);
  window.WT_DEV.setWeather('sunny');
  g.weather.wet = 0;
  const trials = 10;
  for (const [b, x] of Object.entries(strips)) {
    let total = 0;
    for (let t = 0; t < trials; t++) {
      g.fireTiles.clear();
      g.wetTiles.clear();
      for (let y = 33; y <= 38; y++) for (let xx = x - 2; xx <= x + 2; xx++) g.map[y * g.MW + xx] = 0;
      for (const [tx, ty] of [
        [x - 1, 35],
        [x, 35],
        [x - 1, 36],
        [x, 36],
      ])
        g.igniteTile(tx, ty, true, null, 1.0);
      for (let i = 0; i < 70; i++) updateFireTiles(0.1);
      let lit = 0;
      for (let y = 33; y <= 38; y++)
        for (let xx = x - 2; xx <= x + 2; xx++) {
          const idx = y * g.MW + xx;
          if (g.fireTiles.has(idx) || g.map[idx] === 14) lit++;
        }
      total += Math.max(0, lit - 4);
    }
    spread[b] = total / trials;
  }
  g.fireTiles.clear();
  ok(
    'fire spreads less on snow/ash than forest, and most on desert (avg burning tiles over ' + trials + ' runs)',
    spread.snow < spread.forest && spread.ash < spread.forest && spread.desert > spread.forest,
    spread
  );
  return out;
}

async function suiteWater() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  window.WT_DEV.tpBay('combat');
  const m = mx.control('knight');
  mx.park(m);
  mx.flat(38, 2, 54, 19);
  const mult = window.WT_DEFAULTS.water.speedMultiplier;
  const paint = t => {
    for (let y = 4; y <= 17; y++) for (let x = 40; x <= 52; x++) g.map[y * g.MW + x] = t;
  };
  const put = (o, x, y) => {
    o.x = x;
    o.y = y;
    o.z = o.vx = o.vy = o.vz = o.kx = o.ky = 0;
  };
  const step = n => {
    for (let i = 0; i < n; i++) g.update(1 / 60);
  };
  /** Tiles walked in half a second, once up to speed. */
  const walk = (tile, sprint) => {
    paint(tile);
    put(m, 44, 8);
    m.sta = maxSta(m);
    keys[KB.right] = true;
    keys[KB.sprint] = sprint;
    step(25);
    const x = m.x,
      y = m.y;
    step(30);
    keys[KB.right] = keys[KB.sprint] = false;
    return Math.hypot(m.x - x, m.y - y);
  };
  const dry = walk(0, false),
    drySunk = m.sink,
    wet = walk(11, false);
  ok('water slows walking by 65%', mult === 0.35 && Math.abs(wet / dry - mult) < 0.02, { dry, wet });
  ok('the body sinks in water and not on grass', drySunk === 0 && m.inWater && m.sink === 1, [drySunk, m.sink]);
  const drySprint = walk(0, true),
    wetSprint = walk(11, true);
  ok('water slows sprinting by 65%', Math.abs(wetSprint / drySprint - mult) < 0.02, { drySprint, wetSprint });

  // sprint + crouch slides on land, not in water
  put(m, 44, 8);
  m.slideCdT = 0;
  keys[KB.right] = keys[KB.sprint] = true;
  step(25);
  keys[KB.slide] = true;
  step(3);
  ok('no sliding in water', m.crouch && !m.sliding, [m.crouch, m.sliding]);
  keys[KB.slide] = keys[KB.sprint] = false;

  // a jump out of the water stays slow while over it
  put(m, 44, 8);
  step(25);
  const v0 = Math.hypot(m.vx, m.vy);
  m.jumpBufT = 0.1;
  step(12);
  ok('jumping in water does not dodge the slow', m.z > 0.3 && Math.hypot(m.vx, m.vy) < v0 * 1.1, [m.z, v0]);
  keys[KB.right] = false;
  step(60);

  // back on land
  paint(0);
  step(40);
  ok('leaving the water ends the slow and the sinking', !m.inWater && m.sink === 0, [m.inWater, m.sink]);

  // a bridge deck over water is dry
  paint(11);
  put(m, 46, 10);
  for (let y = 8; y <= 12; y++)
    for (let x = 44; x <= 48; x++)
      g.decks.set(y * g.MW + x, { x, y, z: 0.5, thick: 0.2, color: '#8a6a3a', mat: 'wood' });
  m.z = 0.5;
  step(20);
  ok('standing on a bridge over water is dry', !m.inWater && m.sink === 0, [m.z, m.inWater]);
  for (let y = 8; y <= 12; y++) for (let x = 44; x <= 48; x++) g.decks.delete(y * g.MW + x);

  // enemies wade too
  const chase = tile => {
    paint(tile);
    ents = [];
    put(m, 43, 10.5);
    m.hp = m.maxhp;
    spawnEnemy('zombie', 51, 10.5);
    const e = g.ents[g.ents.length - 1];
    step(10);
    const x = e.x,
      y = e.y;
    step(60);
    return Math.hypot(e.x - x, e.y - y);
  };
  const eDry = chase(0),
    eWet = chase(11);
  ok('water slows zombies by 65%', Math.abs(eWet / eDry - mult) < 0.03, { eDry, eWet });

  // zombie hit reaction: strike lockout, light slow, recovery (not burn DoT)
  const ZH = window.WT_DEFAULTS.waves.zombieHit;
  mx.reset();
  mx.flat(40, 8, 52, 14);
  const km = mx.control('knight');
  mx.park(km);
  km.x = 43.5;
  km.y = 11;
  spawnEnemy('zombie', 44.1, 11);
  const z = g.ents[g.ents.length - 1];
  z.hp = z.maxhp = 500;
  z.st = 'wind';
  z.t = z.b.windup;
  z.anim = { t: 0, wind: z.b.windup, strike: 0.12, rec: z.b.recover };
  const hp0 = z.hp;
  damage(z, 20, km, { kb: 0 });
  ok(
    'a substantial party hit interrupts a zombie wind-up and applies strike stun and slow',
    z.st !== 'wind' && z.strikeStunT > 0 && z.slowT > 0,
    { st: z.st, strikeStunT: z.strikeStunT, slowT: z.slowT }
  );
  const stunAfterBig = z.strikeStunT;
  damage(z, 3, km, { kb: 0 });
  ok('hits below minDamage do not apply zombie strike stun', z.strikeStunT <= stunAfterBig, {
    stunAfterBig,
    after: z.strikeStunT,
    min: ZH.minDamage,
  });
  const stepsNoSwing = 20;
  for (let i = 0; i < stepsNoSwing; i++) g.update(1 / 60);
  ok('while strike-stunned near the party the zombie does not start a new grab', z.st !== 'wind', z.st);
  const xBefore = z.x;
  for (let i = 0; i < 10; i++) g.update(1 / 60);
  ok(
    'hit slow is lighter than a full slow (zombie still advances)',
    Math.hypot(z.x - xBefore, z.y - z.y) > 0.02,
    Math.hypot(z.x - xBefore, z.y - z.y)
  );
  z.burn = 2;
  z.burnTick = 0.5;
  const strikeBeforeBurn = z.strikeStunT;
  for (let i = 0; i < 35; i++) g.update(1 / 60);
  ok('burn ticks do not refresh zombie strike stun', z.strikeStunT < strikeBeforeBurn || strikeBeforeBurn === 0, {
    before: strikeBeforeBurn,
    after: z.strikeStunT,
    hp: hp0 - z.hp,
  });
  for (let i = 0; i < Math.ceil(ZH.strikeStunSeconds * 60) + 5; i++) g.update(1 / 60);
  ok('strike stun expires after its timer', z.strikeStunT <= 0, z.strikeStunT);
  z.st = 'chase';
  for (let i = 0; i < 80; i++) {
    g.update(1 / 60);
    if (z.st === 'wind') break;
  }
  ok('after strike stun a zombie in reach can wind up again', z.st === 'wind', z.st);

  mx.reset();
  mx.flat(40, 8, 52, 14);
  const mage = mx.control('mage');
  mx.park(mage);
  km.x = 43.5;
  km.y = 11.5;
  mage.x = 43.5;
  mage.y = 11;
  mage.mana = mage.c.mana = 200;
  mage.hand = 'spell';
  mage.spell = 'firebolt';
  ents = [];
  spawnEnemy('zombie', 44.5, 11);
  const zStream = g.ents[g.ents.length - 1];
  zStream.hp = zStream.maxhp = 5000;
  zStream.b = { ...zStream.b, speed: 0, damage: 0 };
  const flamed = g.castSpell(mage, 'firebolt', zStream.x, zStream.y);
  for (let i = 0; i < 18; i++) g.update(1 / 60);
  ok(
    'flamethrower ticks do not apply zombie strike stun or hit-slow',
    flamed && zStream.strikeStunT === 0 && zStream.slowT === 0,
    { strikeStunT: zStream.strikeStunT, slowT: zStream.slowT }
  );
  spawnEnemy('zombie', 44.1, 11.5);
  const zMelee = g.ents[g.ents.length - 1];
  zMelee.hp = zMelee.maxhp = 500;
  damage(zMelee, 20, km, { kb: 0 });
  ok('a substantial melee hit applies zombie strike stun', zMelee.strikeStunT > 0, zMelee.strikeStunT);

  ents = [];
  paint(0);
  return out;
}

async function suiteElevation() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  ents = [];
  const m = mx.control('knight');
  for (const p of g.party) if (p !== m) ((p.x = 2.5), (p.y = 2.5));
  window.WT_DEV.tpBay('elevation');
  const walk = (x, y, dx, dy, n, step = 0.1) => {
    m.x = x;
    m.y = y;
    m.vx = m.vy = 0;
    m.vz = 0;
    m.z = g.groundZ(m);
    const zs = [];
    for (let k = 0; k < n; k++) {
      moveBody(m, dx * step, dy * step);
      zs.push(+m.z.toFixed(2));
    }
    return zs;
  };
  // 0.5-step ramp up the west side of the terraced hill (x 28 = 0.5, 29 = 1, 30..32 = 1.5), row 28
  const zs = walk(27.2, 28.5, 1, 0, 50);
  ok(
    '0.5-step ramp is walkable up to the 1.5 plateau',
    zs.includes(0.5) && zs.includes(1) && zs[zs.length - 1] === 1.5,
    zs.filter((z, i) => i % 5 === 0)
  );
  // 1.5 cliff on the south face (row 31 is the last plateau row? check) - walk north from below
  let cliffRow = -1;
  for (let y = 31; y >= 26; y--) if (g.elevAt(31, y) === 1.5 && g.elevAt(31, y + 1) === 0) cliffRow = y;
  m.x = 31.5;
  m.y = cliffRow + 1.6;
  m.z = 0;
  m.vz = 0;
  m.vx = 0;
  m.vy = -m.c.speed * 5;
  for (let i = 0; i < 12; i++) g.update(0.025);
  ok('1.5 cliff blocks a 5x-speed approach', cliffRow > 0 && m.y >= cliffRow + 1 - 0.05, {
    cliffRow,
    y: +m.y.toFixed(2),
  });

  // 1.0 ledge (row 38, x 28..31): blocked when walking, traversable by jumping
  m.x = 29.5;
  m.y = 39.3;
  m.z = 0;
  m.vz = 0;
  m.vx = 0;
  m.vy = 0;
  for (let k = 0; k < 12; k++) moveBody(m, 0, -0.1);
  const walkBlocked = m.y >= 38.95;
  m.x = 29.5;
  m.y = 39.3;
  m.z = 0;
  m.vz = 0;
  m.sta = maxSta(m);
  m.jumpBufT = g.MOVE.jumpBuf;
  g.setKey(KB.up, true);
  let maxZ = 0;
  for (let i = 0; i < 50; i++) {
    g.update(0.025);
    maxZ = Math.max(maxZ, m.z);
  }
  g.setKey(KB.up, false);
  ok('1.0 ledge blocks walking but a jump traverses it', walkBlocked && m.y < 38.9 && maxZ >= 1, {
    walkBlocked,
    y: +m.y.toFixed(2),
    maxZ: +maxZ.toFixed(2),
  });

  // bridge: over (from the west plateau) and under (north-south through the gap)
  const over = walk(39.5, 27.5, 1, 0, 50);
  const overZ = m.z;
  const under = walk(42.5, 25.5, 0, 1, 50);
  ok(
    'bridge: walking over the deck stays at z 1.5, walking under stays at z 0',
    overZ === 1.5 && m.z === 0 && over.includes(1.5) && under.every(z => z === 0),
    { overZ, underZ: m.z }
  );

  // walk animation keeps playing on raised floors (the bob used to treat any z > 0 as airborne)
  m.x = 31.5;
  m.y = 28.5;
  m.vx = m.vy = m.vz = 0;
  m.z = g.groundZ(m);
  m.bob = 0;
  g.setKey(KB.right, true);
  let plateauBob = 0;
  for (let i = 0; i < 12; i++) {
    g.update(0.02);
    plateauBob = Math.max(plateauBob, m.bob || 0);
  }
  g.setKey(KB.right, false);
  ok('walking on the 1.5 plateau counts as grounded and bobs', airZ(m) === 0 && m.z === 1.5 && plateauBob > 0, {
    z: m.z,
    air: airZ(m),
    plateauBob: +plateauBob.toFixed(2),
  });

  // high ground FoW advantage
  const visAt = z => {
    for (const p of g.party) {
      p.x = 31.5;
      p.y = 28.5;
      p.z = z;
    }
    window.WT_DEV.setTime(60);
    g.computeVis();
    return mx.countVis();
  };
  for (const p of g.party) p.z = 0;
  const low = visAt(0),
    high = visAt(1.5);
  ok('high ground (z 1.5) sees more tiles than z 0', high > low, { low, high });
  ok(
    'elevation bay has an enterable timber_cabin prefab',
    g.worldPrefabs.some(p => p.id === 'timber_cabin' && p.x === 36)
  );
  return out;
}

async function suiteNight() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  ents = [];
  // Freeze enemies in place
  const bay = MAPS.devtest.bays.find(b => b.id === 'night');
  window.WT_DEV.tpBay('night');
  window.WT_DEV.setTorch(false);
  const cx = bay.x,
    cy = bay.y;
  const chest = g.props.find(p => p.type === 'chest' && p.x === 66 && p.y === 6);
  ok(
    'night bay has its chest',
    !!chest,
    g.props.filter(p => p.x > 56 && p.y < 22).map(p => p.type + '@' + p.x + ',' + p.y)
  );
  const enemy = mx.dummy('grunt', 70.5, 7.5);
  g.ctrl.face = g.ctrl.look = Math.atan2(chest.y + 0.5 - cy, chest.x + 0.5 - cx); // look at the chest
  const dChest = Math.hypot(chest.x + 0.5 - cx, chest.y + 0.5 - cy);
  window.WT_DEV.setTime(60);
  g.computeVis();
  const day = { vis: mx.countVis(), chest: mx.vis(chest.x, chest.y), enemy: mx.vis(enemy.x, enemy.y) };
  window.WT_DEV.setTime(420);
  g.computeVis();
  const dark = {
    vis: mx.countVis(),
    chest: mx.vis(chest.x, chest.y),
    enemy: mx.vis(enemy.x, enemy.y),
    nf: g.nightFactor(),
  };
  const lit = window.WT_DEV.setTorch(true);
  g.computeVis();
  const torch = { vis: mx.countVis(), chest: mx.vis(chest.x, chest.y), enemy: mx.vis(enemy.x, enemy.y) };
  window.WT_DEV.setTorch(false);
  window.WT_DEV.setTime(60);
  const dayNf = g.nightFactor();
  ok('night factor is 1 at night and 0 by day', dark.nf === 1 && dayNf === 0, { night: dark.nf, day: dayNf });
  ok('day: chest and enemy in the night bay are visible (dist ' + dChest.toFixed(1) + ')', day.chest && day.enemy, day);
  ok(
    'unlit night: FoW shrinks and hides the distant chest and enemy',
    dark.vis < day.vis && !dark.chest && !dark.enemy,
    { day, dark }
  );
  ok(
    'night with a lit torch: chest and enemy become visible again',
    lit && torch.chest && torch.enemy && torch.vis > dark.vis,
    torch
  );
  // L: a torch for most, a ball of light for mages
  {
    const m = g.ctrl;
    m.eq.offhand = 'torch';
    g.setLamp(m, false);
    const was = g.light(m);
    g.toggleLight();
    const on = g.light(m);
    g.toggleLight();
    ok('L lights the torch and puts it out again', was === 0 && on > 0 && g.light(m) === 0, { was, on });
    m.eq.offhand = null;
    const mage = g.makeMember({ cid: 'mage', gender: 'Unspecified' }, true);
    g.setLamp(mage, true);
    mage.slots = ['firebolt'];
    mage.mem = [];
    const hot = g.orbOf(mage);
    mage.slots = ['firebolt', 'stream'];
    const mixed = g.orbOf(mage);
    ok('a fire mage calls a fire ball, any other a white one', hot === 'fire' && mixed === 'white', { hot, mixed });
  }
  // the view is a long cone ahead with a small circle around you, and turning it takes time
  {
    const m = g.ctrl;
    const reach = a => {
      m.look = a;
      g.computeVis();
      const px = Math.floor(m.x),
        py = Math.floor(m.y);
      let ahead = 0,
        behind = 0;
      for (let y = 0; y < MH; y++)
        for (let x = 0; x < MW; x++) {
          if (!mx.vis(x, y)) continue;
          const d = Math.hypot(x - px, y - py);
          if ((x - px) * Math.cos(a) + (y - py) * Math.sin(a) >= 0) ahead = Math.max(ahead, d);
          else behind = Math.max(behind, d);
        }
      return { ahead: +ahead.toFixed(1), behind: +behind.toFixed(1) };
    };
    const solo = party;
    party = [m];
    const west = reach(Math.PI);
    ok('vision reaches much further ahead than behind', west.ahead >= 10 && west.behind <= 4.5, west);
    // a cursor racing around the player must not sweep the view with it
    m.look = m.face = 0;
    m.turnV = 0;
    let turned = 0,
      worst = 0;
    for (let i = 0; i < 60; i++) {
      const before = m.look;
      m.face = (i * 2.1) % (Math.PI * 2); // snap turns, as spells and AI do
      updateLook(m, 1 / 60);
      worst = Math.max(worst, Math.abs(m.look - before));
      steerFacing(m, 1 / 60, (i * 2.1) % (Math.PI * 2));
      turned += Math.abs(m.turnV) / 60;
    }
    const cap = (D.vision.turnDegreesPerSecond * Math.PI) / 180;
    ok('turning is capped for the body and the view', worst <= cap / 60 + 1e-6 && turned <= cap + 1e-6, {
      worst,
      turned,
      cap,
    });
    m.face = 0;
    m.turnV = 0;
    let frames = 0;
    while (Math.abs(angDiff(Math.PI * 0.99, m.face)) > 0.05 && frames < 300) {
      steerFacing(m, 1 / 60, Math.PI * 0.99);
      frames++;
    }
    ok('an about-turn settles in 0.5 to 1.3 seconds', frames > 30 && frames < 78, frames);
    party = solo;
  }
  // nearby fire glow: the fire-pit chest
  const fc = bay.fireChest;
  g.fireTiles.clear();
  window.WT_DEV.setTime(420);
  g.computeVis();
  const beforeFire = mx.vis(fc[0], fc[1]);
  for (const [fx0, fy0] of bay.firePit) g.igniteTile(fx0, fy0, true);
  g.computeVis();
  const afterFire = mx.vis(fc[0], fc[1]);
  g.fireTiles.clear();
  ok('night: a nearby fire restores visibility of a chest hidden in the dark', !beforeFire && afterFire, {
    beforeFire,
    afterFire,
  });
  // dungeons have no night
  g.setMode('dungeon');
  g.setDepth(1);
  window.WT_DEV.setTime(420);
  ok('dungeons ignore the day/night cycle', g.nightFactor() === 0, g.nightFactor());
  g.setMode('devtest');
  return out;
}

async function suiteBuilding() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  ents = [];
  const m = mx.control('knight');
  window.WT_DEV.tpBay('building');
  const BU = window.WT_DEFAULTS.build;
  ok(
    'building bay starts with built and planned pieces',
    forts.length === 29 && forts.some(f => !f.built),
    forts.length
  );
  ok('every piece has numbers', PIECES.length === 8 && PIECES.every(k => BU[k]), PIECES);
  for (const k of PIECES)
    for (const mat of ['wood', 'iron']) {
      const d = BU[k],
        f = makeFort(k, mat, 0, 0),
        cost = costOf(f),
        want = d.hp ? d.hp : d[mat + 'Hp'],
        iron = d.hp ? d.ironCost : mat === 'iron' ? d.ironCost : undefined;
      if (f.maxhp !== want || cost.wood !== d.woodCost || cost.iron !== iron || cost.mana !== d.manaCost)
        ok(k + '/' + mat + ': hp and cost match the data', false, { hp: f.maxhp, cost });
    }

  // a clean field to build on
  const X = 55,
    Y = 24;
  const clear = () => {
    for (const f of forts.slice()) removeFort(f);
    mx.flat(X - 2, Y - 1, X + 14, Y + 14);
    Object.assign(res, { wood: 100, iron: 100 });
    ents = [];
    Object.assign(m, { x: X + 5.5, y: Y + 5.5, z: 0, vx: 0, vy: 0 });
    mx.park(m);
  };
  const point = (x, y) => Object.assign(mouse, { wx: X + x + 0.5, wy: Y + y + 0.5 });
  const draw = (kind, mat, x0, y0, x1, y1, remove = false) => {
    g.setBuild({ on: true, kind: PIECES.indexOf(kind), mat });
    point(x0, y0);
    startLine(remove);
    point(x1, y1);
    endLine();
  };
  const kinds = () => forts.map(f => [f.kind, Math.floor(f.x) - X, Math.floor(f.y) - Y].join(' ')).join(', ');
  const finish = () => {
    for (const f of forts) while (fortNeeds(f) === 'build' || fortNeeds(f) === 'iron') workOn(f, m, 0.5);
  };

  clear();
  draw('wall', 'wood', 1, 1, 6, 1);
  ok('dragging draws a line of plans and pays for each', forts.length === 6 && res.wood === 100 - 12, kinds());
  ok('plans block nobody and take no damage', !blocked(m, X + 2.5, Y + 1.5) && (fortHit(forts[0], 50), forts[0].hp === forts[0].maxhp)); // prettier-ignore
  draw('wall', 'wood', 6, 1, 6, 4);
  ok('a second line starts on the first and skips what is there', forts.length === 9, kinds());
  const corner = fortOn(X + 6, Y + 1);
  ok('the corner joins both lines', corner.arms.length === 2, corner.arms);
  draw('wall', 'wood', 6, 4, 9, 7);
  ok('a line can run at exactly 45 degrees', !!fortOn(X + 9, Y + 7) && forts.length === 12, kinds());
  draw('wall', 'wood', 1, 1, 9, 3);
  ok('anything between is pulled straight', !fortOn(X + 9, Y + 3) && !fortOn(X + 3, Y + 2), kinds());
  finish();
  // nothing slips through the 45 degree stretch
  let leaks = 0;
  for (let k = 0; k < 30; k++) {
    const o = { x: X + 6.3 + k * 0.08, y: Y + 6.6 + k * 0.02, z: 0, r: 0.28, team: 'enemy' };
    for (let n = 0; n < 60; n++) moveBody(o, 0.05, -0.05);
    if (o.x - X - (o.y - Y) > 3.2 && o.y < Y + 7) leaks++;
  }
  ok('no gap where pieces meet at a corner', leaks === 0, leaks);

  draw('gate', 'wood', 3, 1, 3, 1);
  const gate = fortOn(X + 3, Y + 1);
  ok('a gate goes onto a wall in its place', gate.kind === 'gate' && !gate.built, kinds());
  finish();
  const through = team => {
    const o = { x: X + 3.5, y: Y + 2.6, z: 0, r: 0.28, team };
    for (let n = 0; n < 60; n++) moveBody(o, 0, -0.05);
    return o.y < Y + 1;
  };
  ok('the gate lets the party through and nothing else', through('party') && !through('enemy'));

  const w = fortOn(X + 5, Y + 1);
  const iron0 = res.iron;
  fortHit(w, 60);
  draw('wall', 'iron', 5, 1, 5, 1);
  ok('drawing with iron over a wooden wall adds iron to it', w.up === 0 && res.iron === iron0 - BU.wall.ironCost, w.up);
  finish();
  ok(
    'the iron makes it stronger without mending it',
    w.mat === 'iron' && w.maxhp === BU.wall.ironHp && w.hp === w.maxhp - 60,
    w.hp
  );
  const wood0 = res.wood;
  for (let k = 0; k < 200 && fortNeeds(w); k++) workOn(w, m, 0.05);
  ok('work repairs it for wood', w.hp > w.maxhp - 1 && res.wood === wood0 - 1, { hp: w.hp, spent: wood0 - res.wood });
  fortHit(w, 40);
  ok('repairFort mends without charging', repairFort(w, 30) === 30 && res.wood === wood0 - 1);

  res.wood = 3;
  const before = forts.length;
  draw('wall', 'wood', 0, 8, 6, 8);
  ok('a line stops where the wood runs out', forts.length === before + 1 && res.wood === 1, res.wood);
  draw('wall', 'wood', 0, 8, 6, 8, true);
  ok('dragging with the right button takes pieces down', forts.length === before && res.wood === 3, res.wood);

  // by hand and by companions
  clear();
  draw('wall', 'wood', 4, 4, 4, 4);
  const plan = forts[0];
  g.setBuild({ on: false });
  keys[KB.interact] = true;
  for (let t = 0; t < 1; t += 0.05) g.update(0.05);
  keys[KB.interact] = false;
  ok('holding the interact key works on it', plan.effort > 0.8 && !plan.built, plan.effort);
  const helper = g.party.find(p => p !== m && p.ai);
  Object.assign(helper, { x: X + 8.5, y: Y + 8.5, z: 0 });
  for (let t = 0; t < 10; t += 0.05) g.update(0.05);
  ok('a companion walks up and finishes it', plan.built && plan.by === helper, {
    built: plan.built,
    effort: plan.effort,
  });

  // platform, steps and shooting over the wall
  clear();
  for (const [k, x, y] of [
    ['wall', 5, 3],
    ['platform', 5, 4],
    ['steps', 6, 4],
  ])
    addFort(makeFort(k, 'wood', X + x, Y + y));
  const stairs = fortOn(X + 6, Y + 4);
  point(6, 4);
  const faced = [stepsFace(stairs)];
  for (let k = 0; k < 4; k++) (turnSteps(), faced.push(stepsFace(stairs)));
  ok('steps face the platform, and the rotate key turns them right round', faced.join() === '1,3,0,2,1', faced);
  g.setBuild({ on: true, kind: PIECES.indexOf('steps'), mat: 'wood' });
  point(9, 9);
  turnSteps();
  const next = plannedForts().forts[0];
  ok('it also turns the steps about to be placed', stepsFace(next) === 2, stepsFace(next));
  buildTurn = null;
  g.setBuild({ on: false });
  const climber = { x: X + 5.5, y: Y + 6.5, z: 0, r: 0.28, team: 'party' };
  for (let n = 0; n < 60; n++) moveBody(climber, 0, -0.05);
  ok('the side of a platform stops a walker', climber.y > Y + 5 && climber.z === 0, climber);
  Object.assign(climber, { x: X + 7.5, y: Y + 4.5 });
  for (let n = 0; n < 40; n++) moveBody(climber, -0.05, 0);
  ok('the steps lead up onto it', climber.z === 1 && climber.x < X + 6, climber);
  const wall = fortOn(X + 5, Y + 3);
  ok(
    'shots pass the wall from the platform, and stop at it from the ground',
    shotOver({ z: 1.2, z0: 1.55, src: climber }, wall) &&
      !shotOver({ z: 0.5, z0: 0.55, src: { x: X + 5.5, y: Y + 6 } }, wall)
  );

  // spikes
  clear();
  addFort(makeFort('spikes', 'wood', X + 3, Y + 3));
  const foe = mx.dummy('zombie', X + 3.5, Y + 3.5),
    hp = foe.hp;
  for (let t = 0; t < 1.3; t += 0.05) g.update(0.05);
  ok('spikes hurt and slow what stands on them, and wear', foe.hp < hp && foe.slowT > 0 && forts[0].hp < forts[0].maxhp, foe.hp - hp); // prettier-ignore

  // only in zombie waves
  g.setBuild({ on: false });
  mode = 'story';
  ok('there is no build mode outside zombie waves', !canBuild());
  mode = 'devtest';
  clear();
  g.setBuild({ on: false });
  return out;
}

async function suiteBowOverhaul() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  const D = window.WT_DEFAULTS;
  // 1. Halved bow stamina costs
  const expectedBowSta = {
    shortbow: 5,
    ranger_recurve_bow: 5,
    ranger_longbow: 5.5,
    ranger_warbow: 5.5,
    ranger_mythril_bow: 6,
  };
  const actualBowSta = {};
  let allHalved = true;
  for (const [id, exp] of Object.entries(expectedBowSta)) {
    const got = D.items[id] && D.items[id].staminaCost;
    actualBowSta[id] = got;
    if (got !== exp) allHalved = false;
  }
  ok('bow stamina costs are halved across all bow tiers', allHalved, actualBowSta);

  // 2. Accuracy curve: sweet spot tighter than early draw, over-hold widens & sways
  const early = g.bowDrawMetrics(0.1);
  const sweet = g.bowDrawMetrics(1.0);
  const over = g.bowDrawMetrics(3.2);
  ok(
    'bow draw tightens into sweet spot and degrades + sways on over-hold',
    early.phase === 'drawing' &&
      sweet.phase === 'sweet' &&
      over.phase === 'overhold' &&
      sweet.spreadDeg < early.spreadDeg &&
      over.spreadDeg > sweet.spreadDeg * 3 &&
      Math.abs(over.swayRad) > 0,
    {
      early: +early.spreadDeg.toFixed(2),
      sweet: +sweet.spreadDeg.toFixed(2),
      over: +over.spreadDeg.toFixed(2),
      sway: +over.swayRad.toFixed(4),
    }
  );

  // 3. Controls: LC without RC does not fire; RC draws; releasing RC cancels cleanly without firing or spending stamina; LC while RC held fires
  const m = mx.control('knight');
  window.WT_DEV.tpBay('combat');
  mx.park(m);
  m.eq.weapon = 'shortbow';
  m.hand = 'weapon';
  m.sta = maxSta(m);
  m.reloads = {};
  m.loads = {};
  projs.length = 0;

  const cvEl = document.querySelector('canvas');
  const sta0 = m.sta;
  // LC alone (no RC held) -> should NOT fire
  cvEl.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 780, clientY: 400, bubbles: true }));
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 780, clientY: 400, bubbles: true }));
  ok('bow LC without holding RC does not fire or spend stamina', projs.length === 0 && m.sta === sta0, {
    projs: projs.length,
    sta: m.sta,
  });

  // RC mousedown -> starts drawing; step 0.8s -> reaches sweet spot
  cvEl.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: 780, clientY: 400, bubbles: true }));
  mx.steps(48, 1 / 60);
  ok('holding RC draws bow into sweet spot', m.bowDrawing === true && m.bowDraw >= 0.7, {
    bowDrawing: m.bowDrawing,
    bowDraw: +(m.bowDraw || 0).toFixed(2),
  });

  // Release RC -> cancels cleanly without firing or spending stamina
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2, clientX: 780, clientY: 400, bubbles: true }));
  ok(
    'releasing RC cancels bow draw cleanly without firing or spending stamina',
    !m.bowDrawing && m.bowDraw === null && projs.length === 0 && m.sta === sta0,
    { bowDrawing: m.bowDrawing, bowDraw: m.bowDraw, projs: projs.length, sta: m.sta }
  );

  // Hold RC again, draw to sweet spot, then LC -> fires arrow and spends halved stamina (5)
  cvEl.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: 780, clientY: 400, bubbles: true }));
  mx.steps(45, 1 / 60);
  cvEl.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 780, clientY: 400, bubbles: true }));
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: 780, clientY: 400, bubbles: true }));
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2, clientX: 780, clientY: 400, bubbles: true }));
  ok(
    'LC while holding RC fires arrow and spends halved stamina (5)',
    projs.length === 1 && projs[0].kind === 'arrow' && Math.abs(sta0 - m.sta - 5) < 0.25 && !m.bowDrawing,
    { projs: projs.length, staSpent: +(sta0 - m.sta).toFixed(2), bowDrawing: m.bowDrawing }
  );
  return out;
}

async function suiteVerticalDungeon() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();

  // Check both authored floor 1 (enhanced) and procedural multi-tier dungeon
  g.setMode('dungeon');
  g.depth = 1;
  g.buildDungeon();
  const tiers1 = new Set();
  let hatch1 = null;
  let maxStepDiff1 = 0;
  for (let y = 1; y < g.MH - 1; y++) {
    for (let x = 1; x < g.MW - 1; x++) {
      const t = g.map[y * g.MW + x];
      if (t !== 3 && t !== 5) continue;
      const z = g.elev[y * g.MW + x];
      tiers1.add(z);
      if (t === 5) hatch1 = [x, y, z];
      for (const [nx, ny] of [
        [x + 1, y],
        [x, y + 1],
      ]) {
        const nt = g.map[ny * g.MW + nx];
        if (nt === 3 || nt === 5) {
          const d = Math.abs(g.elev[ny * g.MW + nx] - z);
          if (d > maxStepDiff1) maxStepDiff1 = d;
        }
      }
    }
  }
  ok('floor 1 dungeon has >= 4 noise-driven elevation tiers', tiers1.size >= 4, Array.from(tiers1).sort());
  ok('all adjacent walkable dungeon tiles have |Δz| <= 0.5 (smoothly walkable)', maxStepDiff1 <= 0.51, maxStepDiff1);
  ok('floor 1 has real walkable stone staircases (dungeonStairs)', g.dungeonStairs.size >= 4, g.dungeonStairs.size);
  ok('cell-transition hatch (tile 5) is preserved on floor 1', !!hatch1, hatch1);

  // Walking across a staircase changes elevation without triggering a floor/hatch transition
  const st = Array.from(g.dungeonStairs.values())[0];
  const m = g.ctrl;
  const depthBefore = g.depth;
  if (st) {
    m.x = st.x + 0.5;
    m.y = st.y + 0.5;
    m.z = st.zLow;
    m.vx = m.vy = m.vz = 0;
    g.update(1 / 60);
  }
  ok(
    'stepping onto a dungeon staircase elevates player without triggering hatch transition',
    st && Math.abs(m.z - st.zHigh) <= 0.51 && g.depth === depthBefore,
    { stair: st, z: m.z, depthBefore, depthAfter: g.depth }
  );

  // Procedural dungeon check: formal rooms, pillars, archways, balconies
  g.buildDungeon(424242);
  const tiersP = new Set();
  for (let i = 0; i < g.map.length; i++) if (g.map[i] === 3 || g.map[i] === 5) tiersP.add(g.elev[i]);
  const pillars = g.dungeonDecor.filter(d => d.kind === 'pillar').length;
  const archways = g.dungeonDecor.filter(d => d.kind === 'archway').length;
  const balconies = g.decks.size;
  ok('procedural dungeon has >= 4 elevation tiers', tiersP.size >= 4, Array.from(tiersP).sort());
  ok(
    'formal architecture generated (rooms, pillars, archways, balconies)',
    g.dungeonRooms.length >= 4 && pillars >= 4 && archways >= 1 && balconies >= 2,
    { rooms: g.dungeonRooms.length, pillars, archways, balconies, stairs: g.dungeonStairs.size }
  );

  // Room pacing: oversized central chamber, treasure vault with guaranteed chests, hatch sanctum landmark, varied topology
  const pacing = [];
  for (const d of [1, 2, 3, 4, 5, 6]) {
    g.setDepth(d);
    const W = g.MW;
    const rooms = g.dungeonRooms;
    const central = rooms.find(r => r.role === 'central');
    const vault = rooms.find(r => r.role === 'treasure');
    const sanctum = rooms.find(r => r.role === 'hatch');
    const others = rooms.filter(r => r !== central);
    const area = r => (r ? r.w * r.h : 0);
    const maxOtherArea = Math.max(...others.map(area));
    const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const vaultChests = vault ? g.props.filter(p => p.type === 'chest' && inRect(vault, p.x, p.y)).length : 0;
    let hatch = null;
    for (let i = 0; i < g.map.length; i++) if (g.map[i] === 5) hatch = [i % W, (i / W) | 0];
    let ring = 0;
    const pillarsNear = sanctum
      ? g.dungeonDecor.filter(q => q.kind === 'pillar' && inRect(sanctum, q.x, q.y)).length
      : 0;
    if (sanctum && hatch) {
      const [hx, hy] = hatch;
      for (let y = hy - 2; y <= hy + 2; y++)
        for (let x = hx - 2; x <= hx + 2; x++)
          if (
            Math.max(Math.abs(x - hx), Math.abs(y - hy)) === 2 &&
            Math.abs(g.elev[y * W + x] - (sanctum.z + 0.5)) < 0.01
          )
            ring++;
    }
    pacing.push({
      d,
      rooms: rooms.length,
      central: central ? central.w + 'x' + central.h : null,
      centralArea: area(central),
      maxOtherArea,
      centralBigger: !!central && area(central) > maxOtherArea,
      vault: !!vault,
      vaultChests,
      vaultPal: vault ? vault.pal : null,
      vaultAlcoves: vault ? !!vault.alcove : false,
      sanctum: !!sanctum,
      hatchInSanctum: !!(sanctum && hatch && inRect(sanctum, hatch[0], hatch[1])),
      ring,
      pillarsNear,
      sanctumPal: sanctum ? sanctum.pal : null,
    });
  }
  ok(
    'room pacing: every floor has an oversized central chamber larger than every other room',
    pacing.every(p => p.centralBigger),
    pacing.map(p => ({ d: p.d, central: p.central, area: p.centralArea, maxOther: p.maxOtherArea }))
  );
  ok(
    'room pacing: every floor has a treasure vault with >= 2 guaranteed chests and the ochre palette',
    pacing.every(p => p.vault && p.vaultChests >= 2 && p.vaultPal === 3),
    pacing.map(p => ({ d: p.d, chests: p.vaultChests, pal: p.vaultPal, alcove: p.vaultAlcoves }))
  );
  ok(
    'room pacing: the hatch sits in a landmark sanctum with a raised ring and corner pillars',
    pacing.every(p => p.sanctum && p.hatchInSanctum && p.ring >= 12 && p.pillarsNear >= 3),
    pacing.map(p => ({ d: p.d, hatch: p.hatchInSanctum, ring: p.ring, pillars: p.pillarsNear }))
  );
  ok(
    'room pacing: layout topology varies across floors (room counts differ between floors 1, 2 and 3)',
    new Set(pacing.slice(0, 3).map(p => p.rooms)).size >= 3,
    pacing.map(p => p.d + ':' + p.rooms)
  );

  // Large room-based dungeons: spacious floors, distinct big rooms, 5-wide hallways, wide stairs, bleak palettes
  const layouts = [];
  for (const d of [1, 2, 3, 4]) {
    g.setDepth(d);
    const W = g.MW,
      H = g.MH;
    // a secret room is meant to be shut (tools/smoke/dungeons.js opens it)
    const S = delve.floor.secret,
      hidden = (x, y) => S && x >= S.x && x < S.x + S.w && y >= S.y && y < S.y + S.h;
    const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && [3, 5, 11].includes(g.map[y * W + x]) && !hidden(x, y);
    const rooms = g.dungeonRooms;
    const inRoom = (x, y) => rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    const alcove = new Set();
    for (const r of rooms)
      if (r.alcove) {
        const [ax, ay, aw, ah] = r.alcove;
        for (let y = ay - 1; y < ay + ah + 1; y++) for (let x = ax - 1; x < ax + aw + 1; x++) alcove.add(y * W + x);
      }
    const run = (x, y, dx, dy) => {
      let n = 1;
      for (let k = 1; walk(x + dx * k, y + dy * k); k++) n++;
      for (let k = 1; walk(x - dx * k, y - dy * k); k++) n++;
      return n;
    };
    let minHall = 99,
      hallTiles = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!walk(x, y) || inRoom(x, y) || alcove.has(y * W + x)) continue;
        hallTiles++;
        minHall = Math.min(minHall, run(x, y, 1, 0), run(x, y, 0, 1));
      }
    // hallway stairs: every stair step outside rooms spans the full hallway width (>= 4 across its cross-section)
    let minStairW = 99,
      hallStairs = 0;
    for (const s of g.dungeonStairs.values()) {
      if (inRoom(s.x, s.y) || alcove.has(s.y * W + s.x)) continue;
      hallStairs++;
      const horiz = s.dir === 'E' || s.dir === 'W';
      minStairW = Math.min(minStairW, horiz ? run(s.x, s.y, 0, 1) : run(s.x, s.y, 1, 0));
    }
    // room separation: solid stone buffer between room bounding boxes
    let minGap = 99;
    for (let i = 0; i < rooms.length; i++)
      for (let j = i + 1; j < rooms.length; j++) {
        const a = rooms[i],
          b = rooms[j];
        const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)),
          gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
        minGap = Math.min(minGap, Math.max(gx, gy));
      }
    // reachability from the party spawn, avoiding solid columns, with |dz| <= 0.5 steps
    const pillars = new Set(g.dungeonDecor.filter(q => q.kind === 'pillar').map(q => q.y * W + q.x));
    const sx = Math.floor(g.ctrl.x),
      sy = Math.floor(g.ctrl.y);
    // solid furniture blocks like a column does, so the walk below has to get round it
    const furniture = g.dungeonDecor.filter(q => DUNGEON_PROPS[q.kind]);
    for (const q of furniture)
      if (DUNGEON_PROPS[q.kind].solid)
        for (let k = 0; k < q.w * q.d; k++) pillars.add((q.y + ((k / q.w) | 0)) * W + q.x + (k % q.w));
    let cutOff = 0;
    const reach = new Uint8Array(W * H),
      queue = [sy * W + sx];
    reach[sy * W + sx] = 1;
    for (let h = 0; h < queue.length; h++) {
      const c = queue[h],
        cx = c % W,
        cy = (c / W) | 0;
      for (const [nx, ny] of [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ]) {
        if (!walk(nx, ny)) continue;
        const ni = ny * W + nx;
        if (reach[ni] || pillars.has(ni) || Math.abs(g.elev[ni] - g.elev[c]) > 0.51) continue;
        reach[ni] = 1;
        queue.push(ni);
      }
    }
    for (let i = 0; i < W * H; i++) if (walk(i % W, (i / W) | 0) && !reach[i] && !pillars.has(i)) cutOff++;
    let roomsReached = 0;
    for (const r of rooms) {
      let hit = false;
      for (let y = r.y; y < r.y + r.h && !hit; y++)
        for (let x = r.x; x < r.x + r.w; x++) if (reach[y * W + x]) hit = true;
      if (hit) roomsReached++;
    }
    let stairsReached = 0,
      stairCount = 0;
    for (const k of g.dungeonStairs.keys()) {
      stairCount++;
      if (reach[k]) stairsReached++;
    }
    let hatch = -1;
    for (let i = 0; i < W * H; i++) if (g.map[i] === 5) hatch = i;
    const pillarsInHall = g.dungeonDecor.filter(q => q.kind === 'pillar' && !inRoom(q.x, q.y)).length;
    const pals = new Set(rooms.map(r => r.pal));
    layouts.push({
      d,
      W,
      H,
      cutOff,
      furniture: furniture.length,
      clash: furniture.filter(q => g.props.some(p => p.y === q.y && p.x >= q.x && p.x < q.x + q.w)).length,
      shapes: new Set(rooms.map(r => r.shape)).size,
      rooms: rooms.length,
      minRoomW: Math.min(...rooms.map(r => r.w)),
      minRoomH: Math.min(...rooms.map(r => r.h)),
      minHall,
      hallTiles,
      minStairW,
      hallStairs,
      minGap,
      roomsReached,
      stairsReached,
      stairCount,
      hatchReached: hatch >= 0 && !!reach[hatch],
      pillarsInHall,
      palettes: pals.size,
      styles: new Set(rooms.map(r => r.style)).size,
    });
  }
  ok(
    'every room kind gets furniture, none on a container, and no floor tile is walled off by it',
    layouts.every(l => l.furniture >= l.rooms * 2 && l.clash === 0 && l.cutOff === 0),
    layouts.map(l => ({ d: l.d, furniture: l.furniture, clash: l.clash, cutOff: l.cutOff }))
  );
  ok(
    'rooms come in more than one outline',
    // each room rolls its own, so a single floor can come out all alike
    layouts.filter(l => l.shapes >= 2).length >= 2,
    layouts.map(l => l.shapes)
  );
  ok(
    'dungeon floors are substantially larger (>= 80x60, was 40..44 x 48..52)',
    layouts.every(l => l.W >= 80 && l.H >= 60),
    layouts.map(l => l.W + 'x' + l.H)
  );
  ok(
    'dungeons are room-based: >= 6 distinct rooms with interiors >= 10x10',
    layouts.every(l => l.rooms >= 6 && l.minRoomW >= 10 && l.minRoomH >= 10),
    layouts.map(l => ({ rooms: l.rooms, min: l.minRoomW + 'x' + l.minRoomH }))
  );
  ok(
    'neighbouring rooms are separated by >= 3 tiles of solid stone',
    layouts.every(l => l.minGap >= 3),
    layouts.map(l => l.minGap)
  );
  ok(
    'connecting hallways are >= 4 tiles wide (generated 5; side alcoves excluded)',
    layouts.every(l => l.hallTiles > 50 && l.minHall >= 4),
    layouts.map(l => ({ minHall: l.minHall, hallTiles: l.hallTiles }))
  );
  ok(
    'hallway stairs span the full hallway width (>= 4 tiles)',
    layouts.every(l => l.hallStairs >= 4 && l.minStairW >= 4),
    layouts.map(l => ({ minStairW: l.minStairW, hallStairs: l.hallStairs }))
  );
  ok(
    'every room, staircase and the floor hatch are reachable from the party spawn',
    layouts.every(l => l.roomsReached === l.rooms && l.stairsReached === l.stairCount && l.hatchReached),
    layouts.map(l => ({
      rooms: l.roomsReached + '/' + l.rooms,
      stairs: l.stairsReached + '/' + l.stairCount,
      hatch: l.hatchReached,
    }))
  );
  ok(
    'columns stay inside rooms (hallways uncluttered) and rooms use >= 3 bleak palettes',
    layouts.every(l => l.pillarsInHall === 0 && l.palettes >= 3),
    layouts.map(l => ({ pillarsInHall: l.pillarsInHall, palettes: l.palettes }))
  );
  return out;
}

async function suiteQGlyphs() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();

  // Control Dark Priest (has glyphs)
  const dp = mx.control('mage');
  window.WT_DEV.tpBay('combat');
  mx.park(dp);
  dp.mana = dp.c.mana;
  dp.ink = dp.c.ink;

  // Build synthetic page-space strokes for Light (circle), Dark (zigzag), Crossed Eight (Figure-8 + crossbar), and Scribble
  g.openBook();
  const L = g.bookLayout();
  const toPage = (nx, ny) => ({ x: L.px + nx * L.pw, y: L.py + ny * L.ph });
  const diag = Math.hypot(L.pw, L.ph);

  const circle = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    circle.push(toPage(0.5 + 0.36 * Math.cos(a), 0.5 + 0.36 * Math.sin(a)));
  }
  const zigzag = [toPage(0.2, 0.14), toPage(0.8, 0.18), toPage(0.24, 0.84), toPage(0.82, 0.88)];
  const fig8 = [];
  for (let i = 0; i <= 32; i++) {
    const t = (i / 32) * Math.PI * 2;
    fig8.push(toPage(0.5 + 0.26 * Math.sin(2 * t), 0.5 - 0.38 * Math.cos(t)));
  }
  const bar = [toPage(0.14, 0.5), toPage(0.5, 0.5), toPage(0.86, 0.5)];
  const barRev = bar.slice().reverse();

  const rLight = g.classifyGlyphQ([circle], diag);
  const rDark = g.classifyGlyphQ([zigzag], diag);
  const rEightA = g.classifyGlyphQ([fig8, bar], diag);
  const rEightB = g.classifyGlyphQ([barRev, fig8.slice().reverse()], diag);

  ok('Light circle recognized >= 75% ACC', rLight && rLight.el === 'light' && rLight.accPct >= 75, rLight);
  ok('Dark zig-zag recognized >= 75% ACC', rDark && rDark.el === 'dark' && rDark.accPct >= 75, rDark);
  ok(
    'Figure-8 + Horizontal Crossbar recognized >= 75% ACC (order A)',
    rEightA && rEightA.el === 'cross_eight' && rEightA.accPct >= 75,
    rEightA
  );
  ok(
    'Figure-8 + Horizontal Crossbar stroke-order & direction invariant >= 75% ACC (order B)',
    rEightB && rEightB.el === 'cross_eight' && rEightB.accPct >= 75,
    rEightB
  );

  // Mangled scribble should fizzle
  const scribble = [];
  for (let i = 0; i < 36; i++) {
    scribble.push(toPage(0.15 + ((i * 37) % 70) / 100, 0.15 + ((i * 53) % 70) / 100));
  }
  const rFizz = g.classifyGlyphQ([scribble], diag);
  ok('mangled scribble fizzles below accuracy threshold', rFizz && rFizz.fizzle === true, rFizz);

  // Lock-and-draw: strokes stay across mouse-ups, releasing casts on the locked tile
  g.closeBook(false);
  const cvEl = document.querySelector('canvas');
  const draw = strokes => {
    for (const st of strokes) {
      const at = p => ({ button: 0, clientX: p.x, clientY: p.y, bubbles: true });
      cvEl.dispatchEvent(new MouseEvent('mousedown', at(st[0])));
      for (const p of st.slice(1)) cvEl.dispatchEvent(new MouseEvent('mousemove', at(p)));
      window.dispatchEvent(new MouseEvent('mouseup', at(st[st.length - 1])));
    }
  };
  // open a page, then move its locked tile onto the spot and rebuild the strokes inside it
  const openOn = (x, y) => {
    g.openBook();
    g.book.x = x;
    g.book.y = y;
    const b = g.bookLayout();
    return pts => pts.map(p => ({ x: b.x + ((p.x - L.x) / L.w) * b.w, y: b.y + ((p.y - L.y) / L.h) * b.h }));
  };
  const rmb = () => cvEl.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
  let who = dp;
  const fresh = () => {
    mx.reset();
    who = mx.control('mage');
    window.WT_DEV.tpBay('combat');
    mx.park(who);
    who.mana = who.c.mana;
    who.ink = who.c.ink;
    return mx.dummy('grunt', who.x + 3, who.y);
  };

  let e = fresh(),
    hp0 = e.hp;
  let fit = openOn(e.x, e.y);
  draw([fit(fig8), fit(bar)]);
  ok('strokes stay on the page across mouse-ups, nothing cast yet', g.book.strokes.length === 2 && e.hp === hp0, {
    strokes: g.book.strokes.length,
  });
  g.closeBook(true);
  ok('release casts Crossed Eight on the locked tile', !g.book && e.hp < hp0 && who.ink < who.c.ink, {
    dealt: hp0 - e.hp,
  });

  e = fresh();
  hp0 = e.hp;
  fit = openOn(e.x, e.y);
  draw([fit(circle)]);
  g.closeBook(false);
  ok('putting the page away costs nothing', e.hp === hp0 && who.ink === who.c.ink, { ink: who.ink });

  // Floor traps: wait for an enemy, three at most
  e = fresh();
  hp0 = e.hp;
  const home = { x: e.x, y: e.y };
  e.x += 8;
  for (let i = 0; i < 4; i++) {
    who.ink = who.c.ink;
    who.mana = who.c.mana;
    g.castGlyph(who, { el: 'light', scale: 1, cx: home.x, cy: home.y, trap: true });
  }
  ok('floor traps are capped at 3', g.traps.length === WT_DEFAULTS.glyphs.trap.max, { traps: g.traps.length });
  for (let i = 0; i < 40; i++) g.update(1 / 60);
  ok('a trap waits while nobody is near', g.traps.length === 3 && e.hp === hp0, { traps: g.traps.length });
  e.x = home.x;
  e.y = home.y;
  g.update(1 / 60);
  ok('a trap fires when an enemy steps on it', g.traps.length < 3 && e.hp < hp0, { dealt: hp0 - e.hp });
  g.traps.length = 0;

  // Eclipse Chain: Light, right click, Dark, release
  e = fresh();
  hp0 = e.hp;
  who.glyphCasts = { light: 5, dark: 5 };
  fit = openOn(e.x, e.y);
  draw([fit(circle)]);
  rmb();
  draw([fit(zigzag)]);
  g.closeBook(true);
  const gl = WT_DEFAULTS.glyphs;
  ok(
    'Light then Dark chains into Eclipse for both costs',
    who.c.ink - who.ink === gl.light.ink + gl.dark.ink && e.hp < hp0,
    {
      ink: who.c.ink - who.ink,
      dealt: hp0 - e.hp,
    }
  );
  ok(
    'each half of a chain counts as practice',
    who.glyphCasts.light === 6 && who.glyphCasts.dark === 6,
    who.glyphCasts
  );
  return out;
}

/** Manual musket reload: the five steps, powder measure, fouling, dumping, control swaps, keys. */
async function suiteMusketReload() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const N = MUSKET_STEPS.length;
  const press = (k, o = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true, ...o }));
  const release = k =>
    window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true }));
  const tap = k => (press(k), release(k));
  const run = s => mx.steps(Math.round(s * 100), 0.01);
  const setup = () => {
    mx.reset();
    window.WT_DEV.tpBay('combat');
    g.setCtrl(0);
    const m = g.party[0];
    for (const p of g.party) p.ai = p !== m;
    m.eq.weapon = 'musket';
    m.hand = 'weapon';
    m.sta = maxSta(m);
    m.reloads = {};
    m.loads = { musket: newMusketLoad() };
    m.mul.attackSpeed = 0;
    mx.park(m);
    ents = [];
    projs.length = 0;
    return m;
  };
  const A = KB.reloadA,
    B = KB.reloadB,
    X = KB.dumpCharge;
  const pour = s => (press(B), run(s), release(B), run(0.01));
  const load = pan => {
    tap(A);
    run(0.72);
    pour(pan);
    run(0.52);
    tap(A);
    run(0.82);
    tap(B);
    run(1.72);
    tap(A);
    run(0.22);
  };
  const fire = m => ((m.sta = maxSta(m)), startSwing(m, 'thrust'), projs.length);

  let m = setup();
  fire(m);
  ok('an empty musket does not fire', projs.length === 0);
  let t = 0;
  const stamp = {};
  tap(A);
  while (m.loads.musket && t < 20) {
    const ld = m.loads.musket;
    if (!ld.act && !ld.gap && MUSKET_STEPS[ld.step].key === 'reloadA') tap(A);
    else if (!ld.act && !ld.gap) {
      release(B);
      press(B);
    }
    if (ld.act === 'pan' && ld.pan >= ML.panTime - 0.005) release(B);
    stamp[ld.act || 'gap'] = (stamp[ld.act || 'gap'] || 0) + 1;
    mx.steps(1, 0.01);
    t += 0.01;
  }
  release(B);
  ok('perfect reload takes 0.2 + 1.43 + 2 + 0.2 s plus three 0.5 s transitions', Math.abs(t - 5.33) < 0.12, {
    t: +t.toFixed(2),
    stamp,
  });
  ok('a good charge fires and leaves the musket empty', fire(m) === 1 && m.loads.musket.step === 0);

  m = setup();
  delete m.loads.musket;
  m.sta = 0;
  m.staT = 0;
  startSwing(m, 'thrust');
  ok('a musket shot costs no stamina and works when winded', projs.length === 1 && m.sta === 0 && m.staT <= 0);
  tap(A);
  ok('reloading still works at 0 stamina', m.loads.musket.act === 'cock' && m.sta === 0);
  m = setup();
  const sta0 = m.sta;
  tap(A);
  ok('a reload step costs a token amount of stamina', Math.abs(sta0 - m.sta - ML.stepStamina) < 1e-9 && m.staT <= 0);

  for (const [pan, want] of [
    [ML.panTime - ML.panTolerance - 0.05, 'low'],
    [ML.panTime - ML.panTolerance + 0.04, 'ok'],
    [ML.panTime + ML.panTolerance - 0.04, 'ok'],
    [ML.panTime + ML.panTolerance + 0.05, 'high'],
  ]) {
    m = setup();
    tap(A);
    run(0.72);
    pour(pan);
    ok('pouring ' + pan.toFixed(2) + ' s measures ' + want, m.loads.musket.charge === want, m.loads.musket);
  }

  m = setup();
  load(0.6);
  ok('too little powder still loads', m.loads.musket.step === N, m.loads.musket);
  ok('too little powder misfires and has to be dumped', fire(m) === 0 && m.loads.musket.foul === 'misfire');
  tap(A);
  ok('a fouled musket ignores reload keys', m.loads.musket.foul === 'misfire' && !m.loads.musket.act);
  tap(X);
  run(ML.dumpTime + 0.02);
  ok('dumping restarts the reload', m.loads.musket.step === 0 && !m.loads.musket.foul && !m.loads.musket.act);

  ok(
    'the smith never moves a bow onto a musket',
    betterWeapon('ranger_mythril_bow') === null && betterWeapon('musket') === 'ranger_flintlock'
  );
  m = setup();
  const rifled = Object.assign({}, m, { eq: { weapon: 'ranger_rifled_musket' }, aimTime: 2 });
  ok('the rifled musket is far tighter than the musket', musketSpread(rifled) < musketSpread({ ...m, aimTime: 2 }) / 3);
  m.eq.weapon = 'ranger_rifled_musket';
  m.aimTime = 2;
  mouse.sx = VW;
  mouse.sy = VH / 2;
  for (let i = 0; i < 60; i++) updateAimView(1 / 30);
  const tiles = Math.hypot(aimPan.x / HW, aimPan.y / HH) / Math.SQRT2;
  ok('aiming it pushes the view toward the cursor, capped at 7 tiles', tiles > 6.9 && tiles <= 7.01, tiles);
  const scoped = visionRange(m, 0).ahead;
  m.aimTime = null;
  ok('aiming it also sees further ahead', scoped > visionRange(m, 0).ahead + 6.9, [scoped, visionRange(m, 0).ahead]);
  for (let i = 0; i < 60; i++) updateAimView(1 / 30);
  ok('and the view returns when you stop aiming', Math.hypot(aimPan.x, aimPan.y) < 1);

  const ladder = Object.values(IT)
    .filter(it => it.shape === 'musket')
    .sort((a, b) => a.tier - b.tier);
  ok(
    'every musket tier hits harder and reloads faster than the one below',
    ladder.every(
      (w, i) => !i || (w.damage > ladder[i - 1].damage && musketLoadTime(w) < musketLoadTime(ladder[i - 1]))
    ),
    ladder.map(w => w.damage + '/' + w.reload)
  );

  m = setup();
  load(2);
  const hp = m.hp;
  ok('too much powder bursts instead of firing', fire(m) === 0 && m.loads.musket.act === 'burst', m.loads.musket);
  ok('the burst hurts nobody and keeps the musket', m.hp === hp && m.eq.weapon === 'musket');
  tap(A);
  run(ML.burstDelay - 0.1);
  ok('the burst delays reloading', m.loads.musket.act === 'burst');
  run(0.2);
  tap(A);
  ok('then the reload can start again', m.loads.musket.act === 'cock');

  m = setup();
  tap(B);
  ok('the wrong key on an empty musket is harmless', !m.loads.musket.foul && !m.loads.musket.act);
  tap(A);
  run(0.72);
  tap(A);
  ok('a wrong key mid-reload fouls it', m.loads.musket.foul === 'fumble');

  m = setup();
  tap(A);
  run(0.3);
  press(B);
  run(0.5);
  ok('a pour key held through the transition starts pouring', m.loads.musket.act === 'pan');
  m.stunT = 1;
  run(0.02);
  ok('a stun snaps the pan shut', m.loads.musket.act === '' && m.loads.musket.charge === 'low');
  release(B);

  m = setup();
  press('r', { ctrlKey: true });
  release('r');
  ok('reloading works while Ctrl is held', m.loads.musket.act === 'cock', { A });

  m = setup();
  m.loads.musket.step = 4;
  m.ai = true;
  syncMusketLoads(m);
  const left = m.reloads.musket;
  m.ai = false;
  syncMusketLoads(m);
  ok('handing the musket to the AI and back keeps progress', Math.abs(left - 1.4) < 1e-6 && m.loads.musket.step === 4, {
    left,
  });
  m.loads.musket.charge = 'low';
  m.ai = true;
  syncMusketLoads(m);
  ok('the AI redoes a bad charge from the start', Math.abs(m.reloads.musket - 7) < 1e-6 && !m.loads.musket);
  m.ai = false;

  const old = Object.assign({}, KB_DEFAULT, { bayonet: 'r', plant: 'g' });
  addMusketKeys(old, { bayonet: 'r' });
  const field = Object.entries(old).filter(([a]) => kbCtx(a) === 'field');
  ok(
    'saved keys from before this change get free reload keys',
    old.bayonet === 'v' &&
      old.reloadA === 'r' &&
      old.plant === 'g' &&
      new Set(field.map(e => e[1])).size === field.length,
    { bayonet: old.bayonet, A: old.reloadA, B: old.reloadB, X: old.dumpCharge }
  );
  render();
  return out;
}
async function suiteMusketeerBayonet() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const cvEl = document.querySelector('canvas');
  const down = (button, x = 900, y = 400) =>
    cvEl.dispatchEvent(new MouseEvent('mousedown', { button, clientX: x, clientY: y, bubbles: true }));
  const up = button =>
    window.dispatchEvent(new MouseEvent('mouseup', { button, clientX: 900, clientY: 400, bubbles: true }));
  const keyTap = k => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
  };
  /** Fresh musketeer (ranger subclass) under player control in the combat bay. */
  const setup = () => {
    mx.reset();
    window.WT_DEV.tpBay('combat');
    const m = g.party[0];
    g.setCtrl(0);
    m.eq.weapon = 'musket';
    m.hand = 'weapon';
    m.sta = maxSta(m);
    m.reloads = {};
    m.loads = {};
    m.atk = null;
    m.aimTime = null;
    m.aimBlend = 0;
    m.bayonetFixed = false;
    m.bayonetAction = null;
    m.bayonetTimer = 0;
    m.bayonetMeleeT = 0;
    m.bayonetCd = 0;
    m.bayonetClose = false;
    m.stunT = 0;
    mx.park(m);
    mx.flat(Math.floor(m.x) - 8, Math.floor(m.y) - 8, Math.floor(m.x) + 8, Math.floor(m.y) + 8);
    ents = [];
    projs.length = 0;
    return m;
  };

  // 0. Keybind has no conflict with any other field (non build-mode) binding
  const bound = Object.entries(KB_DEFAULT).filter(([a, v]) => v === KB_DEFAULT.bayonet && kbCtx(a) === 'field');
  ok(
    'Fix Bayonet default key is bound once outside build mode (no conflicts)',
    bound.length === 1 && !!KB_LABEL.bayonet,
    {
      key: KB_DEFAULT.bayonet,
      bound,
    }
  );

  // 1. Low ready by default, RMB hold raises into aiming
  let m = setup();
  mx.steps(5);
  const readyBlend = m.aimBlend;
  const readyPose = musketPose(m);
  down(2);
  mx.steps(20);
  const aimBlend = m.aimBlend;
  const aimPose = musketPose(m);
  up(2);
  mx.steps(30);
  ok(
    'musket starts at low ready (aimBlend 0) and holding RMB raises it into aiming (aimBlend > 0)',
    readyBlend === 0 && aimBlend > 0.8 && m.aimBlend === 0,
    {
      readyBlend,
      aimBlend: +aimBlend.toFixed(3),
      afterRelease: m.aimBlend,
    }
  );
  ok('low-ready pose is angled down; aimed pose is level', readyPose.z < -5 && Math.abs(aimPose.z) < 2, {
    readyZ: readyPose.z,
    aimZ: aimPose.z,
  });

  // Hip fire vs aimed spread
  m = setup();
  const hip = musketSpread(m);
  m.aimTime = 1.2;
  const aimed = musketSpread(m);
  m.aimTime = null;
  down(0);
  up(0);
  ok('LMB hip fire works without RMB and is wider than a fully aimed shot', projs.length === 1 && hip > aimed * 2, {
    projs: projs.length,
    hipDeg: +((hip * 180) / Math.PI).toFixed(1),
    aimedDeg: +((aimed * 180) / Math.PI).toFixed(1),
  });

  // 2. Fix takes 1.0s, remove takes 1.0s
  m = setup();
  keyTap(KB.bayonet);
  const started = m.bayonetAction;
  mx.steps(54, 1 / 60); // 0.9s
  const beforeDone = m.bayonetFixed;
  const seatMid = bayonetSeat(m);
  mx.steps(8, 1 / 60); // past 1.0s
  ok(
    'Fix Bayonet key starts fixing and bayonetFixed flips true only after 1.0s',
    started === 'fixing' && beforeDone === false && m.bayonetFixed === true && !m.bayonetAction,
    {
      started,
      at09: beforeDone,
      seatMid: +seatMid.toFixed(2),
      after: m.bayonetFixed,
    }
  );
  keyTap(KB.bayonet);
  const removing = m.bayonetAction;
  mx.steps(54, 1 / 60);
  const stillFixed = m.bayonetFixed;
  mx.steps(8, 1 / 60);
  ok(
    'pressing it again removes the bayonet after 1.0s',
    removing === 'removing' && stillFixed === true && m.bayonetFixed === false && !m.bayonetAction,
    {
      removing,
      at09: stillFixed,
      after: m.bayonetFixed,
    }
  );

  // 3. Fixed bayonet: shooting blocked, thrust damages, reload runs idle, reload pauses during thrust
  m = setup();
  m.bayonetFixed = true;
  projs.length = 0;
  down(0);
  up(0);
  const thrustStarted = m.bayonetMeleeT > 0 && !!m.atk && m.atk.bayonet;
  ok('bayonet fixed: LMB does not fire a shot and starts a bayonet thrust', projs.length === 0 && thrustStarted, {
    projs: projs.length,
    meleeT: +m.bayonetMeleeT.toFixed(2),
  });
  // RMB cannot aim with bayonet fixed
  down(2);
  mx.steps(5);
  ok('bayonet fixed: RMB does not aim', m.aimTime === null, { aimTime: m.aimTime });
  up(2);

  m = setup();
  m.bayonetFixed = true;
  m.face = 0;
  const foe = mx.dummy('grunt', m.x + 1.6, m.y);
  // Musketeers face the cursor, so put the cursor on the dummy before clicking
  const fs = toScreen(foe.x, foe.y);
  cvEl.dispatchEvent(new MouseEvent('mousemove', { clientX: fs.x, clientY: fs.y - 18, bubbles: true }));
  m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
  const hp0 = foe.hp;
  down(0, fs.x, fs.y - 18);
  up(0);
  mx.steps(20);
  ok('bayonet thrust hits and damages an enemy in reach', foe.hp < hp0, { dmg: +(hp0 - foe.hp).toFixed(1) });

  // reload while idle with bayonet fixed
  m = setup();
  m.bayonetFixed = true;
  ents = [];
  m.loads.musket = Object.assign(newMusketLoad(), { step: 3, act: 'ram', t: 1.2, dur: 1.2 });
  mx.steps(30, 1 / 60);
  const idleReload = m.loads.musket.t;
  ok('bayonet fixed: reloading progresses while idle', Math.abs(idleReload - 0.7) < 0.03, {
    remaining: +idleReload.toFixed(3),
  });

  // reload paused during thrust animation
  m = setup();
  m.bayonetFixed = true;
  m.loads.musket = Object.assign(newMusketLoad(), { step: 3, act: 'ram', t: 1.2, dur: 1.2 });
  down(0);
  up(0);
  const dur = m.bayonetMeleeDur;
  let frozen = true;
  let stepsInMelee = 0;
  const r0 = m.loads.musket.t;
  while (m.bayonetMeleeT > 0 && stepsInMelee < 120) {
    mx.steps(1, 1 / 120);
    stepsInMelee++;
    if (m.bayonetMeleeT > 0 && Math.abs(m.loads.musket.t - r0) > 1e-9) frozen = false;
  }
  const rAfter = m.loads.musket.t;
  mx.steps(12, 1 / 120);
  ok(
    'reload progress is frozen during the bayonet melee animation and resumes after it',
    frozen && stepsInMelee > 10 && m.loads.musket.t < rAfter - 0.05,
    {
      frozen,
      meleeSeconds: +(stepsInMelee / 120).toFixed(3),
      dur,
      afterMelee: +rAfter.toFixed(3),
      resumed: +m.loads.musket.t.toFixed(3),
    }
  );

  // 4a. AI: enemy close and musket loaded -> shoots first, then fixes bayonet, then thrusts
  const aiSetup = loaded => {
    mx.reset();
    window.WT_DEV.tpBay('combat');
    // make a second member the musketeer AI
    const player = g.party[0];
    let ai = g.party.find(p => p !== player);
    if (!ai) return null;
    g.setCtrl(0);
    for (const p of g.party) p.ai = p !== player;
    ai.eq.weapon = 'musket';
    ai.hand = 'weapon';
    ai.sta = maxSta(ai);
    ai.reloads = loaded ? {} : { musket: 5 };
    ai.atk = null;
    ai.bayonetFixed = false;
    ai.bayonetAction = null;
    ai.bayonetTimer = 0;
    ai.bayonetMeleeT = 0;
    ai.bayonetCd = 0;
    ai.bayonetClose = false;
    ai.rts = { rank: 2, dist: 'far', allowed: { melee: true, ranged: true, clerical: false, magic: false } };
    mx.flat(Math.floor(player.x) - 10, Math.floor(player.y) - 10, Math.floor(player.x) + 10, Math.floor(player.y) + 10);
    ai.x = player.x + 6;
    ai.y = player.y;
    ai.vx = ai.vy = 0;
    for (const p of g.party)
      if (p !== player && p !== ai) {
        p.x = 3.5;
        p.y = 19.5;
      }
    player.x = 3.5;
    player.y = 18;
    ents = [];
    projs.length = 0;
    const e = mx.dummy('grunt', ai.x + 2.2, ai.y);
    return { ai, e };
  };
  let s = aiSetup(true);
  if (!s) {
    ok('AI test needs a second party member', false, { party: g.party.length });
  } else {
    let shotAt = -1,
      fixAt = -1,
      fixedAt = -1,
      thrustAt = -1,
      shotBeforeFix = false;
    const hp0 = s.e.hp;
    for (let i = 0; i < 60 * 5; i++) {
      mx.steps(1, 1 / 60);
      const t = i / 60;
      if (shotAt < 0 && projs.some(p => p.src === s.ai)) shotAt = t;
      if (fixAt < 0 && s.ai.bayonetAction === 'fixing') fixAt = t;
      if (fixedAt < 0 && s.ai.bayonetFixed) fixedAt = t;
      if (thrustAt < 0 && s.ai.atk && s.ai.atk.bayonet) thrustAt = t;
    }
    shotBeforeFix = shotAt >= 0 && fixAt >= 0 && shotAt <= fixAt;
    ok(
      'AI: close enemy + loaded musket -> shoots first, then fixes the bayonet and thrusts',
      shotBeforeFix && fixedAt > fixAt && thrustAt >= fixedAt && s.e.hp < hp0,
      {
        shotAt,
        fixAt,
        fixedAt,
        thrustAt,
        dmg: +(hp0 - s.e.hp).toFixed(1),
      }
    );
    // enemy leaves: move it far away -> AI removes bayonet after hysteresis
    s.e.x = s.ai.x + 7;
    let removed = false;
    for (let i = 0; i < 60 * 3; i++) {
      mx.steps(1, 1 / 60);
      s.e.x = s.ai.x + 7;
      if (!s.ai.bayonetFixed && !s.ai.bayonetAction) {
        removed = true;
        break;
      }
    }
    ok('AI: removes the bayonet once no enemy stays close', removed, {
      fixed: s.ai.bayonetFixed,
      action: s.ai.bayonetAction,
    });
  }

  // 4b. AI: enemy close and musket reloading -> fixes bayonet right away, no shot
  s = aiSetup(false);
  if (s) {
    let fixAt = -1,
      thrustAt = -1,
      shot = false;
    for (let i = 0; i < 60 * 3; i++) {
      mx.steps(1, 1 / 60);
      const t = i / 60;
      if (projs.some(p => p.src === s.ai)) shot = true;
      if (fixAt < 0 && s.ai.bayonetAction === 'fixing') fixAt = t;
      if (thrustAt < 0 && s.ai.atk && s.ai.atk.bayonet) thrustAt = t;
    }
    ok(
      'AI: close enemy + reloading musket -> fixes bayonet immediately and melees, no shot',
      !shot && fixAt >= 0 && fixAt < 0.2 && thrustAt > fixAt,
      {
        shot,
        fixAt,
        thrustAt,
      }
    );
    // RTS: melee disallowed -> never fixes the bayonet
    s.ai.rts.allowed.melee = false;
    s.ai.bayonetFixed = false;
    s.ai.bayonetAction = null;
    s.ai.bayonetClose = false;
    let fixedEver = false;
    for (let i = 0; i < 90; i++) {
      mx.steps(1, 1 / 60);
      if (s.ai.bayonetFixed || s.ai.bayonetAction) fixedEver = true;
    }
    ok('AI: melee turned off in their orders -> musketeer does not switch to the bayonet', !fixedEver, { fixedEver });
  }
  mx.reset();
  return out;
}

async function suiteElevationProjectiles() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  g.setMode('dungeon');
  g.depth = 1;
  g.buildDungeon();
  const MW = g.MW;
  // A stair lane of its own, so the shots don't depend on where the generator puts its hallways: a 5-wide hall
  // along y = 10 (x 29..30 steps 0 -> 1, flat floors on both sides), walled above and below.
  for (let y = 6; y <= 14; y++)
    for (let x = 17; x <= 36; x++) {
      const i = y * MW + x;
      g.map[i] = y < 8 || y > 12 || x < 18 || x > 35 ? 1 : 3;
      g.elev[i] = x < 29 ? 0 : x === 29 ? 0.5 : 1;
      delete prefabSolidCells[i];
    }
  props = props.filter(p => p.x < 17 || p.x > 36 || p.y < 6 || p.y > 14);
  dungeonDecor = dungeonDecor.filter(o => o.x < 16 || o.x > 36 || o.y < 6 || o.y > 14);
  smoothDungeonElevAndStairs();
  paintDungeonPalettes();
  const Y = 10.5,
    LOW = 22.5,
    HIGH = 31.5;
  const lowZ = g.elevAt(Math.floor(LOW), 10),
    highZ = g.elevAt(Math.floor(HIGH), 10);
  const mage = g.party.find(p => p.cid === 'mage');
  const knight = g.party.find(p => p.cid === 'knight');
  const laneClear = [24, 25, 26, 27, 28, 29].every(x => !(prefabSolidCells && prefabSolidCells[10 * MW + x]));
  ok('dungeon stair lane y=10 has no pillars blocking shots', laneClear, laneClear);
  ok(
    'stair lane lower floor (x 22) and upper floor (x 31) differ in elevation with stairs between',
    highZ > lowZ && [29, 30].some(x => g.dungeonStairs.has(10 * MW + x)),
    { lowZ, highZ }
  );
  const speeds = Object.values(window.WT_DEFAULTS.items)
    .filter(it => it && (it.shape === 'bow' || it.shape === 'musket'))
    .map(it => [it.shape, it.projectileSpeed]);
  ok(
    'every bow and musket projectileSpeed is 40 tiles/s',
    speeds.length === 10 && speeds.every(([, s]) => s === 40),
    speeds
  );

  /** Fire one projectile from px toward the cursor placed on the floor at tx; track its 3D path. */
  const fire = (kind, px, tx, dt = 1 / 60, enemy = true) => {
    const shooter = kind === 'arrow' || kind === 'bullet' ? knight : mage;
    g.setCtrl(g.party.indexOf(shooter));
    for (const p of g.party) if (p !== shooter) ((p.x = 2.5), (p.y = 2.5));
    ents = [];
    projs.length = 0;
    shooter.vx = shooter.vy = shooter.kx = shooter.ky = 0;
    shooter.x = px;
    shooter.y = Y;
    shooter.z = g.groundZ(shooter);
    shooter.mana = 99;
    shooter.sta = 100;
    shooter.reloads = {};
    shooter.loads = {};
    let e = null;
    if (enemy) {
      e = mx.dummy('grunt', tx, Y);
      e.z = g.groundZ(e);
    }
    cursorWorld();
    const s = g.toScreenZ(tx, Y, g.elevAt(Math.floor(tx), 10));
    g.setMouse(s.x, s.y);
    const c = cursorWorld();
    shooter.face = Math.atan2(c.y - shooter.y, c.x - shooter.x); // already turned to the target
    const random = rnd;
    rnd = () => 0.5;
    if (kind === 'arrow' || kind === 'bullet') {
      shooter.eq.weapon = kind === 'arrow' ? 'shortbow' : 'musket';
      shooter.hand = 'weapon';
      shooter.bowDraw = kind === 'arrow' ? 1.0 : null;
      shooter.bowDrawing = kind === 'arrow';
      g.update(1 / 60);
      shooter.x = px;
      shooter.y = Y;
      if (e) ((e.x = tx), (e.y = Y));
      startSwing(shooter, 'right');
      shooter.bowDraw = null;
      shooter.bowDrawing = false;
    } else g.castSpell(shooter, kind, c.x, c.y, c.z);
    rnd = random;
    const p0 = projs[0];
    const res = {
      kind,
      cursor: [+c.x.toFixed(2), +c.y.toFixed(2), c.z],
      spawned: !!p0,
      z0: p0 ? +p0.z.toFixed(2) : null,
      tz: p0 ? +p0.tz.toFixed(2) : null,
      speed: p0 ? +Math.hypot(p0.vx, p0.vy).toFixed(2) : null,
      maxStep: 0,
      minClear: 99,
      trailOk: true,
      trail: null,
      maxZ: -99,
      hitStair: false,
    };
    const hp0 = e ? e.hp : 0;
    let prev = p0 ? { x: p0.x, y: p0.y } : null;
    for (let i = 0; i < 240 && projs.length; i++) {
      const p = projs[0];
      const terr = g.elevAt(Math.floor(p.x), Math.floor(p.y));
      res.minClear = Math.min(res.minClear, p.z - terr);
      res.maxZ = Math.max(res.maxZ, p.z);
      if (e) ((e.x = tx), (e.y = Y), (e.st = 'stun'), (e.t = 1e9));
      shooter.x = px;
      shooter.y = Y;
      g.update(dt);
      if (projs.length) {
        const q = projs[0];
        res.maxStep = Math.max(res.maxStep, Math.hypot(q.x - prev.x, q.y - prev.y));
        prev = { x: q.x, y: q.y };
        if (i === 0) res.trail = { px: q.px, py: q.py, pz: q.pz, x: q.x, y: q.y, z: q.z };
      }
    }
    res.dealt = e ? +(hp0 - e.hp).toFixed(1) : null;
    res.minClear = +res.minClear.toFixed(2);
    res.maxStep = +res.maxStep.toFixed(2);
    res.maxZ = +res.maxZ.toFixed(2);
    return res;
  };

  for (const kind of ['fireball', 'arrow', 'bullet']) {
    const up = fire(kind, LOW, HIGH);
    ok(
      kind +
        ': downstairs -> upstairs cursor climbs to upperFloor + 0.5, clears the stairs and hits the upstairs enemy',
      up.spawned &&
        Math.abs(up.tz - (highZ + 0.5)) < 1e-6 &&
        up.maxZ >= up.tz - 0.15 &&
        up.minClear > 0.15 &&
        up.dealt > 0,
      up
    );
    const down = fire(kind, HIGH, LOW);
    ok(
      kind + ': upstairs -> downstairs cursor descends to lowerFloor + 0.5 and hits the downstairs enemy',
      down.spawned && Math.abs(down.tz - (lowZ + 0.5)) < 1e-6 && down.minClear > 0.15 && down.dealt > 0,
      down
    );
  }

  // 40 tiles/s anti-tunnelling at a long 50 ms frame (2 tiles per frame).
  for (const kind of ['arrow', 'bullet']) {
    const r = fire(kind, LOW, HIGH, 0.05);
    ok(
      kind + ': 40 tiles/s shot still hits the upstairs enemy at dt = 50 ms (sub-stepped, no tunnelling)',
      r.speed > 39 && r.dealt > 0,
      r
    );
    const t = r.trail;
    ok(
      kind + ': tracer endpoints carry the projectile true 3D z (frame start pz -> current z, climbing upstairs)',
      !!t && t.pz != null && t.z != null && Math.abs(t.pz - (lowZ + 0.55)) < 0.2 && t.z > t.pz,
      t
    );
  }
  // Thin wall: a shot at 40 tiles/s into a dungeon wall stops at the wall.
  {
    g.setCtrl(g.party.indexOf(knight));
    knight.x = LOW;
    knight.y = Y;
    knight.z = g.groundZ(knight);
    // find a wall tile adjacent to the lane's lower floor
    let wall = null;
    for (let d = 1; d < 14 && wall === null; d++)
      if (solidT(g.map[Math.floor(Y + d) * MW + Math.floor(LOW)])) wall = Math.floor(Y + d);
    let stopped = null;
    if (wall !== null) {
      ents = [];
      projs.length = 0;
      knight.eq.weapon = 'musket';
      knight.hand = 'weapon';
      knight.reloads = {};
      knight.loads = {};
      knight.sta = 100;
      cursorWorld();
      const s = g.toScreenZ(LOW, wall + 0.5, g.elevAt(Math.floor(LOW), Math.floor(wall)));
      g.setMouse(s.x, s.y);
      knight.face = Math.PI / 2;
      const random = rnd;
      rnd = () => 0.5;
      startSwing(knight, 'down');
      rnd = random;
      let maxY = knight.y;
      for (let i = 0; i < 40 && projs.length; i++) {
        maxY = Math.max(maxY, projs[0].y);
        g.update(0.05);
      }
      stopped = { wall, maxY: +maxY.toFixed(2), alive: projs.length };
    }
    ok(
      'musket bullet at 40 tiles/s is stopped by a wall (no tunnelling at dt = 50 ms)',
      !!stopped && stopped.alive === 0 && stopped.maxY <= stopped.wall + 0.01,
      stopped
    );
  }

  // Bow aim: all 4 screen quadrants + diagonals, across elevation differences.
  {
    g.setCtrl(g.party.indexOf(knight));
    knight.eq.weapon = 'shortbow';
    knight.hand = 'weapon';
    const quads = [];
    for (const [dx, dy] of [
      [4, 0],
      [-4, 0],
      [0, 4],
      [0, -4],
      [3, 3],
      [-3, -3],
      [3, -3],
      [-3, 3],
    ]) {
      for (const px of [LOW, HIGH]) {
        knight.vx = knight.vy = 0;
        knight.x = px;
        knight.y = Y;
        knight.z = g.groundZ(knight);
        const tx = px + dx * 0.6,
          ty = Y + dy * 0.6;
        cursorWorld();
        const s = g.toScreenZ(tx, ty, g.elevAt(Math.floor(tx), Math.floor(ty)));
        g.setMouse(s.x, s.y);
        knight.bowDrawing = true;
        // turning has weight, so give the archer time to come around
        for (let i = 0; i < 120; i++) {
          knight.bowDraw = 1.0;
          g.update(1 / 60);
          knight.x = px;
          knight.y = Y;
        }
        const c = cursorWorld();
        const want = Math.atan2(c.y - knight.y, c.x - knight.x);
        // screen direction from the archer to the cursor vs the drawn aim direction
        const a = g.toScreenZ(knight.x, knight.y, knight.z + 0.55);
        const b = g.toScreenZ(c.x, c.y, c.z + 0.5);
        const f = g.toScreenZ(knight.x + Math.cos(knight.face), knight.y + Math.sin(knight.face), knight.z + 0.55);
        const f0 = g.toScreenZ(knight.x, knight.y, knight.z + 0.55);
        const scrErr = (Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(f.y - f0.y, f.x - f0.x)) * (180 / Math.PI);
        quads.push({
          dx,
          dy,
          px,
          errDeg: +(Math.atan2(Math.sin(knight.face - want), Math.cos(knight.face - want)) * (180 / Math.PI)).toFixed(
            2
          ),
          scrErrDeg:
            +Math.atan2(Math.sin((scrErr * Math.PI) / 180), Math.cos((scrErr * Math.PI) / 180)) * (180 / Math.PI),
        });
        knight.bowDrawing = false;
        knight.bowDraw = null;
      }
    }
    ok(
      'bow aim faces the height-aware cursor point in all 4 screen quadrants + diagonals, downstairs and upstairs',
      quads.length === 16 && quads.every(q => Math.abs(q.errDeg) < 0.5),
      quads
    );
  }
  return out;
}

/** Handmade spellbook: correct category sizes and every remaining form spell (Smite) works. */
async function suiteFormSpells() {
  const mx = window.__mx,
    g = mx.g;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const handmadeCounts = { fire: 4, water: 3, air: 2, earth: 1, clerical: 5 };
  mx.reset();
  const SP = window.WT_DEFAULTS.spells;
  for (const cat of MAGIC_CATEGORIES)
    ok(cat.name + ': handmade spells in the category', cat.spells.length === handmadeCounts[cat.id], cat.spells.length);
  ok(
    'every spell id in data/defaults.json is valid in MAGIC_CATEGORIES',
    Object.keys(SP)
      .filter(id => SP[id] && typeof SP[id] === 'object')
      .every(id => MAGIC_CATEGORIES.some(c => c.spells.includes(id))),
    Object.keys(SP).filter(id => SP[id] && typeof SP[id] === 'object')
  );
  const mage = mx.member('mage'),
    cleric = mx.member('cleric');
  window.WT_DEV.tpBay('combat');
  mx.flat(36, 2, 56, 19);
  // the held spells (js/58-held.js) are tested on their own above
  const ids = Object.keys(SP).filter(id => SP[id] && SP[id].form && !HELD_FORMS[SP[id].form]);
  for (const id of ids) {
    const s = SP[id];
    const m = s.element === 'clerical' ? cleric : mage;
    mx.control(m.cid);
    mx.park(m);
    ents = [];
    projs.length = 0;
    fx.length = 0;
    resetSpellWorld();
    g.fireTiles.clear();
    m.x = 42.5;
    m.y = 11.5;
    m.z = 0;
    m.vx = m.vy = 0;
    m.mana = m.c.mana;
    m.spellCd = {};
    m.buffs = {};
    m.hp = m.maxhp;
    const support = s.form === 'buff' || s.form === 'heal';
    const ally = g.party.find(p => p !== m);
    let tx = m.x + 3,
      ty = m.y,
      e = null;
    if (support) {
      ally.x = s.target === 'point' ? m.x + 2.5 : m.x + 1;
      ally.y = m.y;
      ally.hp = Math.max(1, ally.maxhp - 40);
      ally.sta = 0;
      ally.mana = 0;
      ally.buffs = {};
      m.hp = Math.max(1, m.maxhp - 40);
      tx = ally.x;
      ty = ally.y;
    } else {
      const d = s.form === 'nova' ? Math.min(1.5, (s.radius || 2) * 0.6) : s.form === 'dash' ? 2 : 3;
      e = mx.dummy(s.undeadDamage || s.undeadOnly ? 'skeleton' : 'grunt', m.x + d, m.y);
      tx = e.x;
      ty = e.y;
    }
    const mana0 = m.mana,
      hp0 = e ? e.hp : 0,
      ex0 = e ? e.x : 0,
      ally0 = ally ? { hp: ally.hp, sta: ally.sta, mana: ally.mana } : null,
      self0 = m.hp;
    const casted = g.castSpell(m, id, tx, ty, 0);
    const spent = mana0 - m.mana;
    const cdBlocks = s.cooldown ? spellCdLeft(m, id) > 0 && g.castSpell(m, id, tx, ty, 0) === false : true;
    m.mana = mana0 - spent;
    let kb = e ? Math.hypot(e.kx, e.ky) : 0,
      stun = 0,
      slow = 0;
    for (let i = 0; i < 240; i++) {
      g.update(1 / 60);
      if (e) {
        kb = Math.max(kb, Math.hypot(e.kx, e.ky));
        stun = Math.max(stun, e.stunT || 0);
        slow = Math.max(slow, e.slowT || 0);
        e.st = 'stun';
        e.t = 1e9;
        if (hp0 - e.hp > 0 && i > 30) break;
      }
    }
    let landed, info;
    if (support) {
      const buffed = p => p.buffs && Object.values(p.buffs).some(b => b.t > 0);
      const who = s.target === 'self' && !s.radius ? m : ally;
      landed =
        who.hp > (who === m ? self0 : ally0.hp) ||
        buffed(who) ||
        (who === ally && (ally.sta > ally0.sta + 1 || ally.mana > ally0.mana + 1));
      info = { hp: who.hp, buffs: who.buffs, sta: ally.sta, mana: ally.mana };
    } else {
      const dealt = hp0 - e.hp;
      const wantsDamage = (s.damage || 0) + (s.damagePerSecond || 0) + (s.undeadDamage || 0) > 0;
      landed = wantsDamage
        ? dealt > 0
        : s.stun || s.slowTime || s.knockback || s.pull
          ? stun > 0 || slow > 0 || kb > 0.5 || Math.abs(e.x - ex0) > 0.05
          : true; // utility only (douse)
      info = { dealt, stun: +stun.toFixed(2), slow: +slow.toFixed(2), kb: +kb.toFixed(2) };
    }
    ok(
      id + ' (' + s.element + ' ' + s.form + '): spends ' + s.mana + ' MP and lands its effect',
      casted && Math.abs(spent - (s.mana || 0)) < 1e-9 && landed && cdBlocks,
      Object.assign({ casted, spent, cdBlocks }, info)
    );
  }
  // classes without magic can't cast them
  const knight = mx.member('knight');
  if (knight) {
    knight.mana = knight.c.mana;
    ok(
      'a class without spells cannot cast a form spell',
      g.castSpell(knight, 'fireball', knight.x + 2, knight.y) === false
    );
  }
  ok('the mage cannot cast clerical form spells', g.castSpell(mage, 'smite', mage.x + 1, mage.y) === false);
  ok(
    'removed spell ids are ignored when restoring a member',
    (() => {
      const raw = {
        cid: 'mage',
        subclass: 'mage',
        known: { firebolt: true, fire_cone: true },
        discovered: { firebolt: true, meteor: true },
        slots: ['firebolt', 'fire_cone'],
        mem: ['meteor'],
        spell: 'fire_cone',
        casts: { fire_cone: 5 },
        mastery: { meteor: 'cheap' },
        ripe: ['meteor'],
      };
      const m = restoreMember(raw);
      return (
        m.known.firebolt &&
        !m.known.fire_cone &&
        !m.discovered.meteor &&
        m.slots[0] === 'firebolt' &&
        m.slots[1] === null &&
        !m.mem.length &&
        m.spell === null &&
        !m.casts.fire_cone &&
        !m.mastery.meteor &&
        !m.ripe.length
      );
    })()
  );
  resetSpellWorld();
  return out;
}

async function suiteLootTrade() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  const keep = { depth, LT: Object.assign({}, LT) };
  // values: every item has one, and class weapons get pricier tier by tier
  const noValue = Object.keys(IT).filter(id => !(IT[id].value >= 0));
  ok('every item has a value', !noValue.length, noValue);
  for (const [cls, list] of Object.entries(weaponsByClass())) {
    const sorted = list.slice().sort((a, b) => IT[a].tier - IT[b].tier);
    const rising = sorted.every((id, i) => !i || IT[id].value >= IT[sorted[i - 1]].value);
    ok(
      cls + ': weapon value rises with tier',
      rising,
      sorted.map(id => IT[id].value)
    );
  }
  ok('traders are never scattered as loot containers', !lootPropKinds().includes('trader'), lootPropKinds());
  // tiers follow the dungeon floor
  const avgTier = d => {
    depth = d;
    let n = 0,
      sum = 0;
    for (let i = 0; i < 300; i++) {
      const w = rollWeapon();
      if (w) {
        n++;
        sum += IT[w].tier;
      }
    }
    return sum / n;
  };
  const t1 = avgTier(1),
    t5 = avgTier(5),
    t9 = avgTier(9);
  ok('weapon tier rises with floor depth (1 < 5 < 9)', t1 < t5 && t5 < t9 && t1 < 2 && t9 > 6, [t1, t5, t9]);
  depth = 1;
  // main chest: a weapon and a purse
  const chest = { inv: [], gw: 6, gh: 4 };
  fillMainChest(chest, 3);
  ok(
    'main chest holds a class weapon and coins',
    chest.inv.some(e => IT[e.id].type === 'weapon' && IT[e.id].tier) && chest.coins >= LT.mainChestCoinsMin,
    [chest.inv.map(e => e.id), chest.coins]
  );
  // containers pay their coins once, when first opened
  const prop = props.find(p => !p.d.shop);
  prop.coins = 7;
  const c0 = coins;
  ctrl.x = prop.x + 0.5;
  ctrl.y = prop.y + 1.4;
  openProp = prop;
  invOpen = true;
  mx.steps(1);
  mx.steps(1);
  ok('opening a container pays its coins once', coins === c0 + 7 && prop.coins === 0, [c0, coins]);
  closeInv();
  // trader buy / sell
  const tr = props.find(p => p.d.shop);
  ok('the dev stage has a stocked trader', tr && tr.inv.some(e => IT[e.id].type === 'weapon'), tr && tr.inv.length);
  ctrl.inv = [];
  const pick = tr.inv.find(e => IT[e.id].type === 'weapon'),
    price = buyPrice(pick.id);
  coins = price - 1;
  ok(
    'buying without enough coins is refused',
    !buyFromTrader(tr, pick) && tr.inv.includes(pick) && coins === price - 1
  );
  coins = price + 5;
  const bought = buyFromTrader(tr, pick);
  ok(
    'buying takes the price and puts the item in the satchel',
    bought && coins === 5 && ctrl.inv.some(e => e.id === pick.id) && !tr.inv.includes(pick),
    coins
  );
  const before = coins,
    got = sellToTrader(tr, pick.id);
  ok(
    'selling pays sellRate of the value and shelves the item',
    got === Math.floor(IT[pick.id].value * TR.sellRate) && coins === before + got && tr.inv.some(e => e.id === pick.id),
    got
  );
  // enemy drops land on the floor and are collected by walking over them
  LT.enemyCoinChance = 1;
  LT.enemyItemChance = 0;
  pickups = [];
  ents = [];
  spawnEnemy('goblin', ctrl.x + 3, ctrl.y);
  const gob = ents[ents.length - 1];
  gob.hp = 1;
  damage(gob, 50, ctrl);
  const dropped = pickups.length && pickups[0].coins > 0;
  ok('a goblin kill drops coins', dropped, pickups.length);
  ok(
    'zombies drop no coins',
    (() => {
      const n = pickups.length;
      spawnEnemy('zombie', ctrl.x + 3, ctrl.y);
      const z = ents[ents.length - 1];
      enemyDrops(z);
      return pickups.length === n;
    })()
  );
  const c1 = coins,
    amount = pickups.reduce((n, p) => n + p.coins, 0);
  ctrl.x = pickups[0].x + 1;
  ctrl.y = pickups[0].y;
  mx.steps(90);
  ok('walking near coins pulls them in and adds them to the purse', !pickups.length && coins === c1 + amount, [
    c1,
    coins,
    amount,
  ]);
  Object.assign(LT, keep.LT);
  depth = keep.depth;
  return out;
}

async function suiteAuditFixes() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  // editor saves: lists stay lists, and a list broken by an older save falls back to the default
  const merged = WT_merge({ a: [1, 2, 3], o: { l: [4, 5] }, n: 1 }, { a: [9], o: { l: { 0: 7 } }, n: 2 });
  ok(
    'WT_merge keeps lists as lists',
    Array.isArray(merged.a) &&
      merged.a.length === 1 &&
      Array.isArray(merged.o.l) &&
      merged.o.l[1] === 5 &&
      merged.n === 2,
    merged
  );
  const saved = WT_merge(WT_DEFAULTS, JSON.parse(JSON.stringify(WT_DEFAULTS)));
  ok(
    'a full editor save keeps glyph templates and spell tiers',
    Array.isArray(saved.glyphs.templates) &&
      saved.glyphs.templates.length === WT_DEFAULTS.glyphs.templates.length &&
      Array.isArray(saved.levels.spellTierLevels)
  );
  // keys: Shift changes the typed character, but release still clears the key that was pressed
  const ev = (t, key, code, shiftKey) => dispatchEvent(new KeyboardEvent(t, { key, code, shiftKey, bubbles: true }));
  ev('keydown', '4', 'Digit4', false);
  ev('keydown', 'Shift', 'ShiftLeft', true);
  ev('keyup', '$', 'Digit4', true);
  ev('keyup', 'Shift', 'ShiftLeft', false);
  ok('releasing 4 after pressing Shift clears it', !keys['4']);
  ev('keydown', 'Shift', 'ShiftLeft', true);
  ev('keydown', '@', 'Digit2', true);
  ok('number keys count as their digit while Shift is held', !!keys['2']);
  ev('keyup', '@', 'Digit2', true);
  ev('keyup', 'Shift', 'ShiftLeft', false);
  ok('and release cleanly', !keys['2'] && !keys['@']);
  healDown = null;
  healRad = null;
  // full pack: a held item is dropped on the floor when the satchel closes, not destroyed
  pickups = [];
  const keepInv = ctrl.inv,
    keepEq = Object.assign({}, ctrl.eq);
  ctrl.inv = [];
  ctrl.eq.weapon = ctrl.eq.weapon || 'iron_sword';
  ctrl.eq.secondary = ctrl.eq.secondary || 'iron_sword';
  for (let i = 0; i < 200 && autoPlace(ctrl, 'iron_sword'); i++);
  held = { id: 'iron_sword' };
  invOpen = true;
  closeInv();
  ok(
    'closing with a full pack drops the held item',
    pickups.some(p => p.item === 'iron_sword'),
    pickups.length
  );
  ctrl.inv = keepInv;
  ctrl.eq = keepEq;
  pickups = [];
  // a stale shop click never takes the wrong item
  const tr = props.find(p => p.d.shop);
  if (tr) {
    const n = tr.inv.length;
    coins = 99999;
    ok('buying a stale entry is refused', !buyFromTrader(tr, { id: tr.inv[0].id }) && tr.inv.length === n);
  }
  // enemy stamina: blocks drain it and an empty guard breaks
  ents = [];
  spawnEnemy('skeleton', ctrl.x + 1, ctrl.y);
  const sk = ents[ents.length - 1];
  ok(
    'enemies spawn with stamina from data',
    sk.sta === EN.skeleton.stamina && sk.maxSta === EN.skeleton.stamina,
    sk.sta
  );
  sk.blocking = true;
  sk.blockDir = 'left';
  const hp0 = sk.hp;
  meleeHit(ctrl, sk, 10, 'left');
  ok('a correct block takes no damage and drains stamina', sk.hp === hp0 && sk.sta < sk.maxSta, [sk.hp, sk.sta]);
  sk.sta = 1;
  sk.blocking = true;
  meleeHit(ctrl, sk, 40, 'left');
  ok(
    'a block without enough stamina breaks the guard',
    sk.hp < hp0 && sk.sta === 0 && sk.st === 'stun' && !sk.blocking,
    [sk.hp, sk.sta, sk.st]
  );
  sk.st = 'chase';
  sk.t = 0;
  sk.stunT = 0;
  sk.staT = 0;
  sk.aggro = true;
  const s0 = sk.sta;
  for (let i = 0; i < 60; i++) updateEnemy(sk, 1 / 60);
  ok('enemy stamina comes back over time', sk.sta > s0, sk.sta);
  ents = [];
  return out;
}

async function suiteWaterMusketCrouch() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();

  // 1. Water disables musket firing & manual reload, while bayonet still works and dry ground re-enables firing
  const ranger = party.find(m => m.cid === 'ranger') || party[0];
  window.__game.setCtrl(party.indexOf(ranger));
  ranger.eq.weapon = 'musket';
  ranger.hand = 'weapon';
  delete ranger.loads.musket;
  delete ranger.reloads.musket;
  ranger.bayonetFixed = false;
  ranger.bayonetAction = null;
  ranger.bayonetMeleeT = 0;
  ranger.bayonetCd = 0;
  ranger.sta = maxSta(ranger);
  ranger.inWater = true;
  projs.length = 0;
  startSwing(ranger, 'thrust');
  ok('musket cannot fire while wading in water', projs.length === 0 && !ranger.loads.musket, projs.length);

  // Manual reload is blocked while wading (dump still allowed)
  ranger.loads.musket = newMusketLoad();
  const reloadUsed = musketKey(KB.reloadA);
  ok(
    'manual musket reload is blocked while wading',
    reloadUsed && !ranger.loads.musket.act && ranger.loads.musket.step === 0,
    ranger.loads.musket
  );

  // Bayonet thrust still works while wading
  ranger.bayonetFixed = true;
  ranger.sta = maxSta(ranger);
  startSwing(ranger, 'thrust');
  ok('bayonet thrust still works while wading', ranger.bayonetMeleeT > 0, ranger.bayonetMeleeT);

  // Stepping onto dry ground re-enables musket firing
  ranger.inWater = false;
  ranger.bayonetFixed = false;
  ranger.bayonetMeleeT = 0;
  ranger.atk = null;
  delete ranger.loads.musket;
  ranger.sta = maxSta(ranger);
  ranger.crouch = false;
  ranger.kx = 0;
  ranger.ky = 0;
  ranger.face = 0;
  startSwing(ranger, 'thrust');
  const dryFired = projs.length === 1;
  const standKick = Math.hypot(ranger.kx, ranger.ky);
  ok('musket fires again on dry ground', dryFired, projs.length);

  // 2. Crouch musket synergy: braced recoil, faster reload scale, wider pan-pour sweet spot
  projs.length = 0;
  delete ranger.loads.musket;
  ranger.atk = null;
  ranger.sta = maxSta(ranger);
  ranger.crouch = true;
  ranger.kx = 0;
  ranger.ky = 0;
  ranger.face = 0;
  startSwing(ranger, 'thrust');
  const crouchKick = Math.hypot(ranger.kx, ranger.ky);
  ok('crouching braces musket recoil', crouchKick > 0 && crouchKick < standKick * 0.6, [standKick, crouchKick]);

  ranger.crouch = false;
  const standScale = musketLoadScale(ranger, IT.musket);
  const standTol = musketPanTolerance(ranger);
  ranger.crouch = true;
  const crouchScale = musketLoadScale(ranger, IT.musket);
  const crouchTol = musketPanTolerance(ranger);
  ok(
    'crouching speeds timed musket reload steps and widens pan tolerance',
    crouchScale < standScale && crouchTol > standTol,
    { standScale, crouchScale, standTol, crouchTol }
  );
  ranger.crouch = false;

  mx.reset();
  return out;
}

/** Campaign spell knowledge: unknown categories and spells hide behind "?", known-but-unlearned ones are greyed. */

/** Campaign spell knowledge: unknown categories and spells hide behind "?", known-but-unlearned ones are greyed. */
async function suiteSpellKnowledge() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  const m = mx.control('mage');
  const save = { discovered: m.discovered, known: m.known, spell: m.spell };
  m.known = { firebolt: true };
  m.discovered = {};
  const stage = cat =>
    cat
      ? spellListRows(m).find(r => r.cat === cat).items
      : spellListRows(m).map(r => ({ id: r.cat.id, name: r.name, kind: r.name === '?' ? 'unknown' : 'cat' }));
  const fire = MAGIC_CATEGORIES.find(c => c.id === 'fire');
  let cats = stage(null);
  ok(
    'only the category of a learned spell is named; the rest are "?"',
    cats.find(c => c.id === 'fire').kind === 'cat' && cats.filter(c => c.kind === 'unknown').length === cats.length - 1,
    cats.map(c => c.kind + ':' + c.name)
  );
  let spells = stage(fire);
  ok(
    'a category lists only known spells plus one "?" tile',
    spells.length === 2 && spells[0].id === 'firebolt' && spells[1].kind === 'unknown',
    spells.map(c => c.name)
  );
  ok('discoverSpell marks it once', discoverSpell(m, 'firewall') === 1 && discoverSpell(m, 'firewall') === 0);
  spells = stage(fire);
  const wall = spells.find(c => c.id === 'firewall');
  ok('a known spell that is not learned shows greyed out (not castable)', wall && !wall.unlocked, wall);
  const n = discoverCategory(m, 'water', 1);
  cats = stage(null);
  ok(
    'discoverCategory reveals that category up to the tier',
    n > 0 &&
      cats.find(c => c.id === 'water').kind === 'cat' &&
      stage(MAGIC_CATEGORIES.find(c => c.id === 'water')).every(s => s.kind === 'unknown' || spellTier(s.id) <= 1),
    n
  );
  m.discovered = undefined;
  ok(
    'without spell knowledge (Dungeons, waves, dev test) every spell is listed',
    stage(fire).length === fire.spells.length
  );
  Object.assign(m, { discovered: save.discovered, known: save.known, spell: save.spell });
  return out;
}

/** The dot tree: every technique is in it behind two property dots, levels give 3 points, caps hold. */
function suiteSkillTree() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const mk = (cid, ai = false) => makeMember({ cid, subclass: cid, gender: 'Unspecified' }, ai);
  for (const cid of CLASS_IDS) {
    const tree = skillTreeFor(cid),
      c = CL[cid],
      techs = tree.nodes.filter(n => n.kind === 'tech');
    const want =
      c.spells || c.clerical
        ? MAGIC_CATEGORIES.filter(k => (k.clericOnly ? c.clerical : c.spells)).flatMap(k => k.spells)
        : [];
    ok(
      cid + ': every spell (or perk) is in the tree, behind two property dots unless it is a starter',
      want.every(id => tree.byId.has(id)) &&
        (want.length ? techs.length === want.length : techs.length === 12) &&
        techs.every(n => n.free || (n.parent.kind === 'prop' && n.parent.parent.kind === 'prop')) &&
        tree.byId.size === tree.nodes.length,
      { techs: techs.length, nodes: tree.nodes.length }
    );
    // dots must not sit on top of each other
    let min = 1e9;
    tree.nodes.forEach((a, i) =>
      tree.nodes.slice(i + 1).forEach(b => (min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y))))
    );
    ok(cid + ': no two dots overlap', min > 16, min);
    // buy everything: the property dots stop at their caps
    const m = mk(cid),
      base = { hp: m.c.hp, mana: m.c.mana, stamina: m.c.stamina };
    m.level = LV.maxLevel;
    m.treePts = 9999;
    for (let pass = 0; pass < 3; pass++) for (const n of tree.nodes) buyDot(m, n);
    const caps = TREE().caps;
    ok(
      cid + ': the whole tree stays inside the caps',
      tree.nodes.every(n => treeOwned(m, n)) &&
        Object.entries(m.treeStats).every(([k, v]) => v <= caps[k] + 1e-6) &&
        m.c.hp - base.hp <= caps.hp &&
        m.c.mana - base.mana <= caps.mana &&
        m.c.stamina - base.stamina <= caps.stamina,
      m.treeStats
    );
  }
  const lv = mk('barbarian');
  setMemberLevel(lv, 20);
  ok('19 level-ups give 57 points', lv.treePts === 57, lv.treePts);
  const ai = mk('mage', true);
  const tiersAt = level => {
    setMemberLevel(ai, 1);
    for (let l = 2; l <= level; l++) setMemberLevel(ai, l);
    return [1, 2, 3, 4].map(t => Object.keys(ai.known).filter(id => spellTier(id) === t).length).join();
  };
  const byLevel = [1, 5, 8, 9, 14, 15, 20].map(tiersAt).join(' ');
  ok(
    'spell tiers open with levels: one spell at 1, the first tier 2 at 5, tier 3 at 9, tier 4 at 15, all by 20',
    byLevel === '1,0,0,0 4,1,0,0 6,2,0,0 6,2,1,0 6,2,1,0 6,2,1,1 6,2,1,1',
    byLevel
  );
  // a level 1 companion mage fights with Firebolt, once every 1.5 s
  mx.reset();
  mx.flat(2, 2, 20, 12);
  const young = mk('mage', true),
    was = { party, ctrl };
  Object.assign(young, { x: 6, y: 6, z: 0, castT: 0, aiT: 0 });
  party = [young];
  ctrl = mk('knight');
  const target = mx.dummy('goblin', 10, 6);
  target.hp = target.maxhp = 500;
  target.markT = 9; // in sight, whatever the fog has worked out
  const shots = projs.length;
  updateMemberMove(young, 1 / 60);
  ok('a level 1 companion mage throws Firebolt', projs.length === shots + 1 && projs[shots].spell === 'fire_bolt');
  ok(
    'Firebolt can be cast every 1.5 seconds',
    spellCdLeft(young, 'fire_bolt') > 1.4 && !castSpell(young, 'fire_bolt', 10, 6),
    spellCdLeft(young, 'fire_bolt')
  );
  for (let i = 0; i < 45 && target.hp === 500; i++) window.__game.update(1 / 60);
  ok('it hits for 32 and sets the target alight', 500 - target.hp >= 32 && target.burn > 0, [target.hp, target.burn]);
  ({ party, ctrl } = was);
  const nun = makeMember({ cid: 'cleric', subclass: 'nun', gender: 'Unspecified' }, false),
    prayer = [!!nun.known.healing_prayer];
  setMemberLevel(nun, 9);
  prayer.push(!!nun.known.healing_prayer);
  setMemberLevel(nun, 10);
  prayer.push(!!nun.known.healing_prayer);
  ok('the nun’s bonus spell comes free at its own level', prayer.join() === 'false,false,true', prayer);
  setMemberLevel(ai, 1);
  ok('going down a level refunds the tree', !Object.keys(ai.tree).length && Object.keys(ai.known).length === 1);
  const b = mk('barbarian'),
    bare = armor(b);
  b.level = 1;
  b.treePts = 3;
  for (const n of skillTreeFor('barbarian')
    .nodes.filter(n => n.branch === 'tank')
    .slice(0, 3))
    buyDot(b, n);
  const standing = armor(b);
  b.crouch = true;
  ok('Braced adds armour only while crouched', armor(b) - standing > 0.14 && standing >= bare, [
    bare,
    standing,
    armor(b),
  ]);
  return out;
}

/** The nun subclass and the clerical companion AI. */
function suiteNunCleric() {
  const mx = window.__mx;
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  mx.reset();
  mx.flat(2, 2, 20, 12);
  const mk = (cid, subclass = cid) => makeMember({ cid, subclass, gender: 'Unspecified' }, true);
  const nun = mk('cleric', 'nun'),
    plain = mk('cleric'),
    a = mk('knight'),
    b = mk('barbarian');
  const save = { party, ctrl };
  const place = () => {
    Object.assign(nun, { x: 6, y: 6, hp: nun.maxhp, mana: nun.c.mana, castT: 0, healT: null, spellCd: {}, prayerT: 0 });
    Object.assign(a, { x: 8, y: 6, hp: a.maxhp });
    Object.assign(b, { x: 7.5, y: 6, hp: b.maxhp });
    for (const m of [nun, a, b]) Object.assign(m, { z: 0, sta: maxSta(m), infection: 0 });
    party = [a, b, nun];
    ctrl = a;
    ents = [];
  };
  const allow = { melee: true, ranged: false, clerical: true, magic: false };
  const act = (foe = null, held = false) => aiCleric(nun, 3, 1 / 60, foe, allow, held);
  ok(
    'nun: 150 mana, weak melee, one spell to start with, stands far back',
    nun.c.mana === 150 &&
      nun.c.meleeDamage === 0.35 &&
      Object.keys(nun.known).join() === 'simple_heal' &&
      nun.rts.dist === 'far' &&
      nun.c.name === 'Nun',
    [nun.c.mana, nun.c.meleeDamage, nun.rts.dist]
  );
  ok('plain cleric is unchanged', plain.c.mana === 110 && !plain.known.healing_prayer && !plain.c.clericalPower);
  for (const id of ownSpells(nun.c)) nun.known[id] = true; // the rest is about how she uses them all
  place();
  a.hp = a.maxhp * 0.7;
  b.hp = b.maxhp * 0.4;
  nun.spellCd = { big_heal: 9 };
  act();
  ok(
    'heals the lowest share, not the first mildly hurt, with boosted Simple Heal',
    nun.healT === b && Math.abs(b.hp - b.maxhp * 0.4 - SP.simple_heal.healPerSecond * 1.5) < 0.01 && nun.mana < 150,
    [b.hp, a.hp]
  );
  ok(
    'the boost does not stick to the shared spell',
    SP.simple_heal.healPerSecond === 2.5,
    SP.simple_heal.healPerSecond
  );
  // two allies: one at 60% must not hold her attention while the other is dying
  place();
  a.hp = a.maxhp * 0.6;
  act();
  b.hp = b.maxhp * 0.1;
  act();
  ok('leaves a mildly hurt patient for a dying one', nun.healT === b, [a.hp, b.hp]);
  place();
  nun.level = 1;
  b.hp = b.maxhp * 0.2;
  const low = b.hp;
  act();
  const first = b.hp - low;
  place();
  nun.level = 11;
  b.hp = low;
  act();
  ok(
    'Big Heal: one burst that grows with level, with the nun at half again as much',
    Math.abs(first - 42) < 0.01 && Math.abs(b.hp - low - Math.min(72, b.maxhp - low)) < 0.01 && nun.mana === 120,
    [first, b.hp - low, nun.mana]
  );
  place();
  nun.level = 1;
  ok(
    'Big Heal costs nothing when nobody there is hurt',
    !castSpell(nun, 'big_heal', b.x, b.y) && nun.mana === nun.c.mana && !spellCdLeft(nun, 'big_heal')
  );
  place();
  nun.prayerCd = 0;
  a.hp = a.maxhp * 0.5;
  b.hp = b.maxhp * 0.5;
  nun.spellCd = { big_heal: 9 };
  let praying = 0;
  while (!(nun.prayerCd > 0) && praying < 400) {
    praying++;
    nun.castT -= 1 / 60;
    act();
  }
  ok(
    'two hurt allies: she finishes Healing Prayer in its own hold time, with her bonus',
    Math.abs(praying / 60 - SP.healing_prayer.holdTime) < 0.05 && a.hp === Math.min(a.maxhp, a.maxhp * 0.5 + 82.5),
    [praying / 60, a.hp, a.maxhp]
  );
  place();
  nun.hp = nun.maxhp * 0.1;
  act(null, true);
  ok('a badly hurt nun still heals herself', nun.hp > nun.maxhp * 0.1, nun.hp);
  place();
  a.x = 17;
  a.hp = a.maxhp * 0.5;
  const x0 = nun.x;
  ok('walks toward a patient out of reach', act() && nun.x > x0, [x0, nun.x]);
  place();
  b.sta = 1;
  act();
  ok('nobody hurt: restores the most drained ally', b.sta > 1, b.sta);
  place();
  a.hp = a.maxhp * 0.82;
  b.infection = 0.56;
  act();
  ok('infection near sickAt steers triage toward the infected ally', nun.healT === b, [b.infection, a.hp]);
  place();
  const foe = mx.dummy('goblin', 11, 6);
  foe.hp = Math.max(foe.hp, 40);
  const before = projs.length;
  act(foe);
  ok('nothing else to do: a weak holy bolt', projs.length === before + 1 && projs[projs.length - 1].spell === 'smite');
  place();
  a.hp = a.maxhp * 0.2;
  const crisis = mx.dummy('goblin', 11, 6);
  const smiteBefore = projs.length;
  for (let i = 0; i < 30; i++) act(crisis);
  ok('critical ally blocks Smite for heals', a.hp > a.maxhp * 0.2 && projs.length === smiteBefore, a.hp);
  place();
  a.hp = 1;
  allow.clerical = false;
  act();
  ok('the clerical order off is obeyed', a.hp === 1 && nun.mana === 150);
  allow.clerical = true;
  // lifting the fallen is left to a fighter when there is one
  place();
  const d = { m: b, t: 30, p: 0, held: false };
  party = [a, nun];
  a.ai = false; // the player
  const other = mk('engineer');
  Object.assign(other, { x: 12, y: 6, z: 0 });
  party.push(other);
  downed = [d];
  ok('leaves a revive to a fighter', aiRevive(nun, 3, 1 / 60) === false && aiRevive(other, 3, 1 / 60) === true);
  party = [a, nun];
  ok('revives when nobody else can', aiRevive(nun, 3, 1 / 60) === true);
  downed = [];
  // an older save's Beatrice, a plain cleric who had read one scroll
  const old = mk('cleric');
  old.storyId = 'nun';
  old.c.mana += 12;
  old.discovered = {};
  old.known.turn_undead = true;
  updateSubclass(old);
  ok(
    'an older Beatrice becomes a nun and keeps what she gained',
    old.subclass === 'nun' &&
      old.c.mana === 162 &&
      old.c.meleeDamage === 0.35 &&
      old.rts.dist === 'far' &&
      ['simple_heal', 'smite', 'fatigue_sapping', 'healing_prayer'].every(id => old.known[id]) &&
      !old.known.mend &&
      !old.known.turn_undead,
    [old.c.mana, Object.keys(old.known)]
  );
  ({ party, ctrl } = save);
  mx.reset();
  return out;
}

/** The first venture and what follows it (js/57-opening.js, 57-apprenticeship.js, 57-history.js). */
async function suiteOpening() {
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const drain = () => {
    while (dialogue && dialogue.kind === 'talk') advanceDialogue();
  };
  WT_DEV.load('relic-sword', {});
  drain();
  const goal = relicGoalText();
  ok('the job starts as scouting, with the crouch key', /Scout the camp/.test(goal), goal);
  const v = story.venture;
  const scout = party.find(m => m.storyId === 'venor');
  const post = v.watch;
  ok('only the camp is on offer', Object.values(relicHexes()).join() === 'sword', relicHexes());
  [ctrl.x, ctrl.y] = [post.x, post.y];
  updateOpening(v);
  ok('Venor stops on his hill and gives leave', post.on && dialogue?.lines.some(l => /You have my leave/.test(l.text)));
  drain();
  [scout.x, scout.y] = [v.from.x, v.from.y];
  for (let i = 0; i < 600; i++) updateMember(scout, 1 / 30);
  const stood = { x: scout.x, y: scout.y };
  for (let i = 0; i < 30; i++) updateMember(scout, 1 / 30);
  ok(
    'Venor gets to the hill and stands still there',
    dist(scout, post) < 2 && dist(scout, stood) < 0.1,
    dist(scout, post)
  );
  ok(
    'nobody can pick Venor out',
    v.initialEnemies.every(e => detect(e, scout) === null)
  );
  const p = story.pedestals[0];
  [ctrl.x, ctrl.y] = [p.x + 1, p.y];
  storyInteract(); // the way the player does it: F beside the rack
  ok(
    'lifting the sword takes it and keeps your class',
    ctrl.classless && ctrl.eq.weapon === 'iron_sword' && ctrl.eq.secondary === 'dagger'
  );
  ok('and the bombardment is on its way', v.got && v.strike && v.strike.hits === 0);
  v.strike.t0 -= 10;
  updateOpening(v);
  ok(
    'the armory is rubble and you are thrown clear',
    prefabBlocksAt(v.x, v.y, v.z) && !prefabBlocksAt(ctrl.x, ctrl.y, ctrl.z)
  );
  ok('four stones land', v.strike.hits === 4, v.strike.hits);
  const out4 = findPath(
    ctrl.x,
    ctrl.y,
    v.watch.x,
    v.watch.y,
    (x, y) => Math.hypot(x + 0.5 - v.watch.x, y + 0.5 - v.watch.y) < 1.6
  );
  ok(
    'the front is shut and there is still a way to Venor',
    v.gates.every(g => prefabBlocksAt(g.x, g.y, v.z)) && !!out4
  );
  updateOpening(v);
  ok(
    'Venor calls you out, with no word of smoke yet',
    dialogue?.lines.some(l => /past the tower/.test(l.text)) && !dialogue.lines.some(l => /[Ss]moke/.test(l.text))
  );
  drain();
  ok('the goal is to regroup', /regroup with Venor/.test(relicGoalText()), relicGoalText());
  const foe = v.initialEnemies.find(e => e.hp > 0);
  [foe.x, foe.y] = [ctrl.x + 0.5, ctrl.y]; // the nearest one to you
  v.nextShot = 0;
  updateCover(v);
  ok('Venor shoots whoever is on you, from the hill', foe.hp <= 0, foe.hp);
  [scout.x, scout.y] = [ctrl.x + 1, ctrl.y];
  updateOpening(v);
  ok(
    'back with him, the job is done and then the smoke',
    dialogue?.lines.some(l => /How many/.test(l.text)) && dialogue.lines.some(l => /smoke/.test(l.text))
  );
  drain();
  const me = ctrl;
  const venor = party.find(m => m.storyId === 'venor');
  venor.x = me.x + 0.6;
  venor.y = me.y;
  memberDown(me);
  updateOpening(story.venture);
  drain();
  drain();
  ok('carried home, you are still the one in control', depth === 0 && ctrl === me && !me.ai, { depth, ai: me.ai });
  ok('the first venture quest is closed', !questList().some(q => q.id === 'first'));
  story.done.survivors_meet = true;
  {
    const wasWeather = weather.type;
    weather.type = 'sunny';
    placeResidents();
    enterInterior('church');
    const cDef = INTERIORS.church;
    [ctrl.x, ctrl.y] = [cDef.middle[0], cDef.middle[1]];
    dialogue = null;
    storyInteract();
    ok('inside the church away from Beatrice, F does not open her mana lesson', !dialogue, dialogue?.kind);
    leaveInterior();
    placeResidents();
    const nun = residents.find(o => o.id === 'nun' && !o.indoors);
    ok('Beatrice stands outside when sunny', !!nun);
    [ctrl.x, ctrl.y] = [nun.x + 0.6, nun.y];
    dialogue = null;
    storyInteract();
    ok(
      'talking to Beatrice offers 1. Talk and 2. Ask for mana teaching',
      dialogue?.kind === 'replies' &&
        dialogue.options
          .slice(0, 2)
          .map(o => o.text)
          .join() === 'Talk,Ask for mana teaching',
      dialogue?.options?.map(o => o.text)
    );
    dialogueKey('1');
    ok('option 1 opens Beatrice normal talk', dialogue?.kind === 'talk' && dialogue.lines?.[0]?.speaker === 'nun');
    drain();
    storyInteract();
    dialogueKey('2');
    ok(
      'option 2 opens Beatrice mana teaching',
      dialogue?.kind === 'talk' && dialogue.lines?.some(l => /could you show me how to use mana\?/.test(l.text))
    );
    drain();
    dialogue = null;
    weather.type = wasWeather;
  }
  ctrl.x = churchDoor().x;
  ctrl.y = churchDoor().y + 1;
  storyInteract();
  drain();
  if (interior) leaveInterior();
  ok('the church has no sword to give', !story.opening.seen.includes('churchSword'));
  dialogue = null;
  story.search = { found: searchPeople(), over: true, priority: 'none' };
  ok('teachers stay hidden until all are met', !questList().some(q => q.id === 'apprentice'));
  story.opening.teachers = { engineer: true, mage: true, knight: true, barbarian: true };
  ok('the musician is one of the people to meet', !allApprenticeshipTeachersMet());
  story.opening.musician = undefined;
  ok('but not in a campaign begun before there was one', allApprenticeshipTeachersMet());
  story.opening.musician = true;
  story.opening.teachers.bard = true;
  ok(
    'with everyone met the apprenticeship shows',
    questList().some(q => q.id === 'apprentice')
  );
  me.classless = true;
  chooseChurchElement(me, 'Which?');
  dialogueKey('2');
  ok('picking an element asks to confirm that it is permanent', /permanent/.test(dialogue?.text), dialogue?.text);
  dialogueKey('escape');
  ok('backing out returns to the list', dialogue?.kind === 'replies' && dialogue.options.length === 5);
  dialogueKey('escape');
  const roadTeachers = Object.values(apprenticeshipHexes());
  ok(
    'a class that is off has no teacher on the road, and its group stays',
    CLASSES_OFF.length && roadTeachers.every(c => !CLASSES_OFF.includes(c)) && roadTeachers.length === 5,
    roadTeachers
  );
  const [bardHex] = Object.entries(apprenticeshipHexes()).find(([, c]) => c === 'bard') || [];
  ok(
    'one refugee group has the musician, and some have no teacher',
    bardHex && roadTeachers.includes(''),
    roadTeachers
  );
  // on the road: meet them, take the offer, and be a bard with what you carried
  {
    const was = { hex: story.hex, depth, residents, party, away: story.away, dialogue };
    Object.assign(story, { hex: bardHex, away: null });
    story.opening.sword = true;
    delete story.opening.teachers.bard;
    depth = 1;
    residents = [];
    placeApprenticeshipTeachers();
    const player = party.find(m => m.storyId === 'player'),
      musician = residents.find(o => o.id === 'wandering_musician');
    ok(
      'the musician stands with the refugees, lute in hand',
      musician?.instrument === 'lute' && residents.length === 3
    );
    party = [player];
    takeControl(player);
    dialogue = null;
    Object.assign(player, { x: musician.x + 0.8, y: musician.y });
    const { level, name } = player,
      sword = player.eq.weapon;
    apprenticeshipInteract();
    drain();
    ok('talking to them counts, and with everyone met they offer', story.opening.teachers.bard && !!dialogue);
    dialogue = null;
    apprentice('bard');
    ok(
      'their apprentice is a bard who keeps level, name and gear, and can play',
      isBard(ctrl) && ctrl.level === level && ctrl.name === name && ctrl.eq.weapon === sword,
      { cid: ctrl.cid, level: ctrl.level }
    );
    nextInstrument(ctrl);
    ok('with an instrument on the ability key', ctrl.hand === 'instrument' && instrumentOf(ctrl).name === 'Lute');
    story.hex = was.hex;
    story.away = was.away;
    depth = was.depth;
    residents = was.residents;
    party = was.party;
    dialogue = was.dialogue;
    takeControl(me);
  }
  const offWeapons = new Set(CLASSES_OFF.flatMap(c => weaponsByClass()[c] || []));
  let offRolled = 0;
  for (let i = 0; i < 400; i++) if (offWeapons.has(rollWeapon(0, 0))) offRolled++;
  ok('its weapons are never loot', offWeapons.size && !offRolled, offRolled);
  ok('nor is it in the default party', !partySlots.some(s => CLASSES_OFF.includes(s.cid)));
  const saveBefore = localStorage.getItem(CAMPAIGN_KEY);
  party.push(Object.assign(makeMember({ cid: CLASSES_OFF[0], subclass: CLASSES_OFF[0] }, true), { x: me.x, y: me.y }));
  saveCampaign();
  const loaded = loadCampaign();
  const kept = party.find(m => m.cid === CLASSES_OFF[0]);
  ok('a save that has the class still loads with it', kept?.eq.weapon && kept.c.glyphs, { loaded, kept: !!kept });
  party.splice(party.indexOf(kept), 1);
  if (saveBefore) localStorage.setItem(CAMPAIGN_KEY, saveBefore);
  else localStorage.removeItem(CAMPAIGN_KEY);
  const far = routeDistances(siteHexes().dock, new Set()).get(siteHexes().mountain);
  ok('more than five hexes lie between the two villages', far > 6, far);
  openDialogue([{ speaker: 'venor', text: 'History check.' }]);
  historyKey('h');
  dialogueKey('e');
  ok('history opens over a line and holds it there', dialogue.i === 0 && dialogue.log === 0);
  historyKey('escape');
  ok('closing it returns to the line, which is logged', dialogue && story.history.at(-1).text === 'History check.');
  dialogue = null;
  WT_DEV.load('gym', {});
  return out;
}

/** The quest list: opening with J, tracking, and the hotbar and J keys over settings saved before them. */
async function suiteQuests() {
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const old = { mainWeapon: '2', secondaryWeapon: '1', torch: '4', healing: '3' };
  const map = Object.assign({}, KB_DEFAULT, old, { bayonet: 'j' });
  delete map.quests;
  const saved = Object.assign({}, map);
  addQuestKey(map, saved);
  ok('J goes to quests and the key that had it moves', map.quests === 'j' && map.bayonet !== 'j', map.bayonet);
  ['mainWeapon', 'secondaryWeapon', 'torch', 'healing'].forEach((a, i) => bindKey(map, a, String(i + 1)));
  ok('hotbar is 1 2 3 4', [map.mainWeapon, map.secondaryWeapon, map.torch, map.healing].join('') === '1234', map);
  const press = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const release = k => window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
  const tap = k => (press(k), release(k));
  WT_DEV.load('village-burned', {});
  dialogue = null;
  tap('j');
  ok('J opens the quest list', dialogue && dialogue.kind === 'quests', dialogue && dialogue.kind);
  const ids = questList().map(q => q.id);
  ok('the burned village lists the lair and the rebuilding', ids.includes('lair') && ids.includes('rebuild'), ids);
  tap('s');
  tap('f');
  ok('F tracks the picked quest', story.tracked === ids[1] && trackedQuest().id === ids[1], story.tracked);
  tap('f');
  ok('F again stops tracking', story.tracked === '' && trackedQuest() === null, story.tracked);
  tap('j');
  ok('J closes the list', !dialogue);
  WT_DEV.load('venture-hunt', {});
  dialogue = null;
  story.tracked = undefined;
  const t = trackedQuest();
  ok('on a venture it is tracked first and has a spot', t && t.id === 'venture' && t.at, t);
  story.ventureDialogueSeen = [];
  const originalParty = party;
  const extras = [
    makeMember({ cid: 'ranger', subclass: 'ranger' }, true),
    makeMember({ cid: 'cleric', subclass: 'cleric' }, true),
  ];
  extras[0].storyId = 'venor';
  extras[1].storyId = 'nun';
  const heard = new Set();
  let lines = 0,
    ended = 0,
    castsOK = true;
  for (const [members, speakers] of [
    [[], 'player'],
    [[extras[0]], 'player,venor'],
    [[extras[1]], 'player,nun'],
    [extras, null], // written conversations: any order, but the player always speaks
  ]) {
    party = [ctrl, ...members];
    for (let i = 0; i < 10; i++) {
      ventureTalk('lead', 'hunt', () => ended++);
      const said = (dialogue?.lines || []).map(l => l.speaker);
      castsOK &&= speakers ? said.join(',') === speakers : said.includes('player') && said.length > 2;
      for (const line of dialogue?.lines || []) {
        heard.add(line.text);
        lines++;
      }
      closeDialogue(true);
    }
    ventureTalk('lead', 'hunt', () => ended++);
    castsOK &&= !dialogue;
  }
  ok(
    'venture lines are distinct, apart from the one you say alone or to a single companion, and the exhausted pool still allows play',
    castsOK && lines >= 80 && heard.size === lines - 20 && ended === 44,
    { lines, different: heard.size, ended }
  );
  ok(
    'the saved checkpoint includes consumed scene IDs',
    pickKeys(story, STORY_SAVED).ventureDialogueSeen.length === 40
  );
  party = originalParty;
  menuScreen('home');
  const count = document.getElementById('ventureSceneCount').textContent;
  ok(
    'main menu shows the count computed from the active scene pools',
    ventureDialogueCount() === 1080 && count.includes(ventureDialogueCount().toLocaleString()),
    count
  );
  WT_DEV.load('gym', {});
  return out;
}

async function suiteCampaignSaves() {
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
  const clone = o => JSON.parse(JSON.stringify(o));
  sandbox = false;
  story = null;
  startStory();
  dialogue = null;
  const saved = saveCampaign();
  const raw = localStorage.getItem(CAMPAIGN_KEY);
  const parsed = parseCampaign(raw);
  const player0 = party.find(m => m.storyId === 'player');
  const venor0 = party.find(m => m.storyId === 'venor');
  const before = {
    party: party.length,
    coins,
    res: { wood: res.wood, iron: res.iron, seeds: res.seeds },
    playerHp: player0.hp,
    playerMax: player0.maxhp,
    playerMelee: player0.c.meleeDamage,
    playerSpeed: player0.c.speed,
    playerClassless: player0.classless,
    venorHp: venor0.hp,
    venorMax: venor0.maxhp,
    venorMelee: venor0.c.meleeDamage,
    venorSpeed: venor0.c.speed,
    venorLevel: venor0.level,
    map: JSON.stringify(story.map),
  };
  ok('a normal campaign writes a save that parseCampaign accepts', saved && !!parsed, {
    saved,
    bytes: raw && raw.length,
  });
  const loaded = loadCampaign();
  const player1 = party.find(m => m.storyId === 'player');
  const venor1 = party.find(m => m.storyId === 'venor');
  ok(
    'a normal save/load round-trip keeps party, coins, resources, class stats and the world map',
    loaded &&
      party.length === before.party &&
      coins === before.coins &&
      res.wood === before.res.wood &&
      res.iron === before.res.iron &&
      res.seeds === before.res.seeds &&
      player1.hp === before.playerHp &&
      player1.maxhp === before.playerMax &&
      player1.c.meleeDamage === before.playerMelee &&
      player1.c.speed === before.playerSpeed &&
      player1.classless === before.playerClassless &&
      venor1.hp === before.venorHp &&
      venor1.maxhp === before.venorMax &&
      venor1.c.meleeDamage === before.venorMelee &&
      venor1.c.speed === before.venorSpeed &&
      venor1.level === before.venorLevel &&
      JSON.stringify(story.map) === before.map,
    {
      player: { hp: player1.hp, maxhp: player1.maxhp, melee: player1.c.meleeDamage, speed: player1.c.speed },
      venor: { hp: venor1.hp, maxhp: venor1.maxhp, melee: venor1.c.meleeDamage, speed: venor1.c.speed },
    }
  );

  const base = clone(parsed);
  const big = clone(base);
  while (big.party.length <= CAMPAIGN_PARTY_MAX) {
    const extra = clone(big.party[0]);
    extra.storyId = 'extra' + big.party.length;
    big.party.push(extra);
  }
  ok('parseCampaign rejects a party larger than 6', parseCampaign(JSON.stringify(big)) === null, big.party.length);

  const badCoins = clone(base);
  badCoins.coins = '999999';
  const negCoins = clone(base);
  negCoins.coins = -4;
  const infCoins = JSON.stringify(base).replace(/"coins":\s*0/, '"coins":1e999');
  ok('parseCampaign rejects non-numeric coins', parseCampaign(JSON.stringify(badCoins)) === null);
  ok('parseCampaign rejects negative coins', parseCampaign(JSON.stringify(negCoins)) === null);
  ok('parseCampaign rejects infinite coins', parseCampaign(infCoins) === null, parseCampaign(infCoins));

  const badRes = clone(base);
  badRes.res = { wood: 'lots', iron: 0, seeds: 3 };
  const negRes = clone(base);
  negRes.res = { wood: 15, iron: -1, seeds: 3 };
  ok('parseCampaign rejects non-numeric resources', parseCampaign(JSON.stringify(badRes)) === null);
  ok('parseCampaign rejects negative resources', parseCampaign(JSON.stringify(negRes)) === null);

  const extraStory = clone(base);
  extraStory.story.hacked = true;
  extraStory.story.exitArmed = false;
  extraStory.story.fallen = [{ evil: true }];
  extraStory.story.overworld = true;
  storeCampaign(parseCampaign(JSON.stringify(extraStory)));
  loadCampaign();
  ok(
    'loading a save ignores unknown story keys and unsaved live fields',
    story.hacked === undefined &&
      story.exitArmed === true &&
      Array.isArray(story.fallen) &&
      story.fallen.length === 0 &&
      !story.overworld,
    { hacked: story.hacked, exitArmed: story.exitArmed, fallen: story.fallen, overworld: story.overworld }
  );

  const tampered = clone(base);
  const tp = tampered.party.find(m => m.storyId === 'player');
  tp.c.hp = 99999;
  tp.c.meleeDamage = 50;
  tp.c.speed = 99;
  tp.maxhp = 99999;
  tp.hp = 99999;
  storeCampaign(parseCampaign(JSON.stringify(tampered)));
  loadCampaign();
  const fixed = party.find(m => m.storyId === 'player');
  ok(
    'tampered class stats are rebuilt from shipped class data and capped',
    fixed.c.meleeDamage === CL.knight.meleeDamage &&
      fixed.c.speed <= classProgressCaps(fixed).speed &&
      fixed.c.hp <= classProgressCaps(fixed).hp &&
      fixed.maxhp === fixed.c.hp &&
      fixed.hp <= fixed.maxhp &&
      fixed.c.meleeDamage !== 50 &&
      fixed.c.speed !== 99 &&
      fixed.maxhp !== 99999,
    {
      melee: fixed.c.meleeDamage,
      speed: fixed.c.speed,
      hp: fixed.hp,
      maxhp: fixed.maxhp,
      caps: classProgressCaps(fixed),
    }
  );

  storeCampaign(parsed);
  const again = loadCampaign();
  const venor2 = party.find(m => m.storyId === 'venor');
  ok(
    'restoring the original save after the tamper checks still round-trips Venor',
    again && venor2.hp === before.venorHp && venor2.c.speed === before.venorSpeed && venor2.maxhp === before.venorMax,
    { hp: venor2.hp, speed: venor2.c.speed, maxhp: venor2.maxhp }
  );

  WT_DEV.load('gym', {});
  return out;
}

const SUITES = [
  ['Weapon x Enemy damage & stamina', suiteWeapons],
  ['Spell x Target / effect', suiteSpells],
  ['Skill tree x class x caps', suiteSkillTree],
  ['Handmade spellbook x cast + save prune', suiteFormSpells],
  ['Spell knowledge x spell list (campaign)', suiteSpellKnowledge],
  ['First venture x church x apprenticeship x history', suiteOpening],
  ['Quest list x J key x saved hotbar keys', suiteQuests],
  ['Nun x clerical companion AI', suiteNunCleric],
  ['Biome x fire spread', suiteBiomes],
  ['Water x movement', suiteWater],
  ['Elevation & bridge traversal', suiteElevation],
  ['Night darkness x torch x visibility', suiteNight],
  ['Building x material x effort x connect', suiteBuilding],
  ['Bow M&B draw x over-hold x 0.5x sta', suiteBowOverhaul],
  ['Vertical dungeon x stairs x arch', suiteVerticalDungeon],
  ['$Q multi-stroke glyphs x RMB turn', suiteQGlyphs],
  ['Manual musket reload', suiteMusketReload],
  ['Musketeer aim x bayonet x AI', suiteMusketeerBayonet],
  ['3D elevation projectiles x stairs x bow aim x 40 t/s', suiteElevationProjectiles],
  ['Loot tiers x coins x trader', suiteLootTrade],
  ['Audit fixes: saves x keys x drops x enemy stamina', suiteAuditFixes],
  ['Campaign save parse x load x tamper', suiteCampaignSaves],
  ['Water x musket x lightning x crouch synergy', suiteWaterMusketCrouch],
  ['Multiplayer loopback x remote input x snapshot', suiteMultiplayer],
];

async function suiteMultiplayer() {
  const out = [];
  const ok = (name, cond, info) => out.push({ name, ok: !!cond, info: info || '' });
  const hub = 'mx-' + Date.now();
  MP.role = 'host';
  partySize = 3;
  await mpConnectTransport('loopback', { hubId: hub });
  onTransportMessage('guest-a', { t: 'hello', slot: 2, look: { cid: 'mage', subclass: 'mage', gender: 'f' } });
  ok('host assigns guest slot', MP.slotOfPeer.get('guest-a') === 2);
  window.__game.paused = true;
  window.__game.setMode('waves');
  window.__game.startRun();
  const m = party[2];
  m.ai = false;
  m.netRemote = true;
  m.netIn = { mx: 0, my: 1, ax: m.x, ay: m.y + 3, az: 0, flags: 4, edge: 0 };
  applyNetInToMember(m, 1 / 60);
  ok('net crouch flag', netCrouchHeld(m));
  const snap = buildHostSnap();
  applyGuestSnap(snap);
  ok('snapshot party rows', snap.party.length === party.length);
  mpLeaveLobby();
  ok('cleanup role', MP.role === null);
  return out;
}

(async () => {
  const { server, base } = await serve();
  const browser = await chromium.launch();
  stillMenu(browser);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push('page error: ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error') pageErrors.push('console error: ' + m.text());
  });
  await page.goto(base + 'index.html?stage=devtest&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play' && window.WT_DEV, null, {
    timeout: 20000,
  });
  await page.evaluate(() => {
    window.__game.paused = true;
  });
  await page.evaluate(installHelpers);

  const rows = [];
  let totalPass = 0,
    totalFail = 0;
  const failures = [];
  for (const [name, fn] of shard(SUITES)) {
    let res;
    try {
      res = await page.evaluate(fn);
    } catch (e) {
      res = [{ name: 'suite threw', ok: false, info: String(e && e.message ? e.message : e) }];
    }
    const pass = res.filter(r => r.ok).length,
      fail = res.length - pass;
    totalPass += pass;
    totalFail += fail;
    rows.push({ name, pass, fail });
    for (const r of res) {
      if (process.env.MATRIX_VERBOSE || !r.ok)
        console.log((r.ok ? '  ok   ' : '  FAIL ') + name + ' :: ' + r.name + ' ' + JSON.stringify(r.info ?? null));
      if (!r.ok) failures.push(name + ' :: ' + r.name + ' ' + JSON.stringify(r.info ?? null));
    }
  }
  await browser.close();
  server.close();

  const w = Math.max(...rows.map(r => r.name.length), 5);
  const line = '+' + '-'.repeat(w + 2) + '+--------+--------+------+';
  console.log('\nWhiskeyTunnels X-vs-Y invariant matrix');
  console.log(line);
  console.log('| ' + 'Suite'.padEnd(w) + ' | PASS   | FAIL   |      |');
  console.log(line);
  for (const r of rows)
    console.log(
      '| ' +
        r.name.padEnd(w) +
        ' | ' +
        String(r.pass).padStart(6) +
        ' | ' +
        String(r.fail).padStart(6) +
        ' | ' +
        (r.fail ? 'FAIL' : 'PASS') +
        ' |'
    );
  console.log(line);
  console.log(
    '| ' +
      'TOTAL'.padEnd(w) +
      ' | ' +
      String(totalPass).padStart(6) +
      ' | ' +
      String(totalFail).padStart(6) +
      ' | ' +
      (totalFail || pageErrors.length ? 'FAIL' : 'PASS') +
      ' |'
  );
  console.log(line);
  console.log('checks: ' + (totalPass + totalFail) + ', page errors: ' + pageErrors.length);
  for (const e of pageErrors) console.log('FAIL ' + e);
  process.exit(totalFail || pageErrors.length ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
