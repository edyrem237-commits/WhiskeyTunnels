// The Engineer (iron and machines) and the Carpenter, their subclass (wood): the turret and barricade they set down in
// any mode, how companions use them, what each adds to building in zombie waves, and the switch for what sits on the
// ability key. Numbers: ABIL.fieldTurret and ABIL.quickBarricade (js/44-abilities.js), and WORKS.

/** woodHp: wooden pieces finished with a Carpenter around; ironCost: iron pieces with an Engineer around. */
const WORKS = { woodHp: 1.5, ironCost: 0.5, overdrive: 1.5, reach: 2.2, tap: 0.35 };
const isCarpenter = m => m.cid === 'engineer' && m.subclass === 'carpenter';
const isEngineer = m => m.cid === 'engineer' && m.subclass !== 'carpenter';
const partyHas = test => party.some(m => m.hp > 0 && !m.classless && test(m));

// ---------- what they set down ----------
// Both are fort pieces with a `field` mark: no wood, no repairs, no build mode, gone by themselves.
function makeField(kind, x, y, d, m, left) {
  const f = {
    kind,
    mat: 'wood',
    d,
    x: Math.floor(x) + 0.5,
    y: Math.floor(y) + 0.5,
    aim: m.face,
    hp: d.hp,
    maxhp: d.hp,
    cd: 0.4,
    built: true,
    effort: 1,
    effortMax: 1,
    turn: null,
    up: null,
    owed: 0,
    arms: [],
    by: m,
    field: { left, idle: 0 },
  };
  addFort(f);
  fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.35, c: '#d8b878' });
  return f;
}
/** Can something be set down here by someone standing at height z? */
function fieldRoom(tx, ty, z) {
  return (
    tx >= 0 &&
    ty >= 0 &&
    tx < MW &&
    ty < MH &&
    !solid(tx, ty) &&
    !fortOn(tx, ty) &&
    !deckAt(tx, ty) &&
    map[ty * MW + tx] !== 11 &&
    Math.abs(elevAt(tx, ty) - z) < 0.55
  );
}
const fieldAngle = m => (m === ctrl ? Math.atan2((mouse.wy ?? mouse.y) - m.y, (mouse.wx ?? mouse.x) - m.x) : m.face);
const turretOf = m => forts.find(f => f.kind === 'turret' && f.by === m) || null;
/** Set the turret down a step ahead, or at your feet's nearest free side. One each: the last one folds up. */
function setTurret(m) {
  const A = ABIL.fieldTurret,
    a = fieldAngle(m);
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) {
    const x = m.x + Math.cos(a + turn) * 1.4,
      y = m.y + Math.sin(a + turn) * 1.4;
    if (!fieldRoom(Math.floor(x), Math.floor(y), m.z || 0) || !los(m.x, m.y, x, y)) continue;
    const old = turretOf(m);
    if (old) removeFort(old);
    const d = {
      name: 'Field Turret',
      height: 20,
      thickness: 0.6,
      top: 1,
      hp: A.hp,
      range: A.range,
      reload: A.reload,
      color: '#e9e4d4',
      blocksParty: false,
      blocksShots: false,
    };
    makeField('turret', x, y, d, m, A.bolts).aim = a;
    sfx('build_place', m);
    return true;
  }
  return false;
}
/** Three tiles of barricade across the way you aim. The party walks through it, enemies have to break it. */
function setBarricade(m) {
  const A = ABIL.quickBarricade,
    a = fieldAngle(m),
    k = Math.round(a / (Math.PI / 4)),
    dx = Math.round(Math.cos((k * Math.PI) / 4)),
    dy = Math.round(Math.sin((k * Math.PI) / 4)),
    cx = Math.floor(m.x + Math.cos(a) * A.ahead),
    cy = Math.floor(m.y + Math.sin(a) * A.ahead),
    d = Object.assign({}, BU.barricade, { name: 'Quick Barricade', hp: A.hp, blocksParty: false });
  if (!los(m.x, m.y, cx + 0.5, cy + 0.5) || !fieldRoom(cx, cy, m.z || 0)) return false;
  const half = (A.tiles - 1) / 2;
  for (let i = -half; i <= half; i++) {
    const tx = cx - dy * i,
      ty = cy + dx * i;
    if (fieldRoom(tx, ty, m.z || 0)) makeField('barricade', tx, ty, d, m, A.time);
  }
  sfx('build_place', m);
  return true;
}
function foldField(f) {
  fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.4, c: '#8a6a3a' });
  removeFort(f);
}
/** Turrets shoot, barricades run out. */
function updateFieldForts(dt) {
  if (!forts.length) return;
  for (const f of forts.slice()) {
    if (!f.field) continue;
    if (f.kind === 'turret') updateTurret(f, dt);
    else if ((f.field.left -= dt) <= 0) foldField(f);
  }
}
/** The nearest enemy that is already in the fight: a turret never wakes a camp. */
function turretTarget(f) {
  let best = null,
    bd = f.d.range;
  for (const e of ents) {
    if (e.hp <= 0 || !(e.aggro || e.zombie)) continue;
    const d = Math.hypot(e.x - f.x, e.y - f.y);
    if (d < bd && los(f.x, f.y, e.x, e.y)) {
      bd = d;
      best = e;
    }
  }
  return best;
}
function updateTurret(f, dt) {
  const A = ABIL.fieldTurret,
    m = f.by;
  f.cd -= dt;
  f.field.idle += dt;
  if (f.field.left <= 0 ? f.cd <= 0 : f.field.idle > A.idle) return foldField(f);
  if (f.cd > 0) return;
  const e = turretTarget(f);
  if (!e) {
    f.cd = 0.25;
    return;
  }
  const a = Math.atan2(e.y - f.y, e.x - f.x);
  f.aim = a;
  f.cd = f.d.reload / overdrive(f);
  f.field.idle = 0;
  f.field.left--;
  sfx('ballista', f);
  const w = IT[m.eq.weapon] || weapon(m),
    bolt = {
      x: f.x + Math.cos(a) * 0.4,
      y: f.y + Math.sin(a) * 0.4,
      vx: Math.cos(a) * A.boltSpeed,
      vy: Math.sin(a) * A.boltSpeed,
      team: 'party',
      kind: 'arrow',
      over: true, // shoots over what the party built, like a ballista
      dmg: w.damage * (m.c.meleeDamage || 1) * A.damage * (1 + m.mul.damage),
      life: A.range / A.boltSpeed + 0.1,
      r: 0.16,
      pierce: A.pierce,
      hits: new Set(),
      src: m,
    };
  applyAim3D(bolt, aimProjectile3D(f, e.x, e.y, A.boltSpeed, { hintZ: e.z || 0 }));
  projs.push(bolt);
}

// ---------- the interact key beside a machine ----------
let fieldPress = -1; // when interact went down with nothing else to use
/** Pick your turret up: the more bolts are left, the sooner it is ready again. */
function takeTurret(m) {
  const A = ABIL.fieldTurret,
    f = turretOf(m);
  if (!f || Math.hypot(f.x - m.x, f.y - m.y) > WORKS.reach) return false;
  const spent = 1 - f.field.left / A.bolts;
  m.abilityCd.fieldTurret = Math.min(m.abilityCd.fieldTurret || 0, A.back + (A.cooldown - A.back) * spent);
  foldField(f);
  sfx('build_remove', m);
  return true;
}
function fieldRelease() {
  const tapped = fieldPress >= 0 && time - fieldPress < WORKS.tap;
  fieldPress = -1;
  if (tapped && ctrl && state === 'play' && ctrl.hp > 0) takeTurret(ctrl);
}
/** From level 5 an Engineer who holds interact beside a turret or ballista makes it shoot faster. */
function tickOverdrive(m) {
  if (!forts.length || !m || m.hp <= 0 || !keys[KB.interact] || invOpen || !isEngineer(m) || !hasSpike(m)) return;
  if (fieldPress >= 0 && time - fieldPress < WORKS.tap) return;
  for (const f of forts)
    if ((f.kind === 'turret' || f.kind === 'ballista') && f.built && Math.hypot(f.x - m.x, f.y - m.y) <= WORKS.reach) {
      f.overT = time + 0.2;
      if (rnd() < 0.12) fx.push({ kind: 'spark', x: f.x, y: f.y, t: 0.16 });
    }
}
const overdrive = f => (f.overT > time ? WORKS.overdrive : 1);

// ---------- enemies ----------
/** Outside the waves: a melee fighter whose way is barred, or who has a turret beside them, swings at it. */
function foeBreaksFort(e, tgt, td) {
  e.tf = null;
  const reach = e.r + e.b.reach * 0.5;
  let best = null,
    bp = 0;
  for (const f of forts) {
    if (!f.built || f.d.floor || Math.abs(f.x - e.x) > 3 || Math.abs(f.y - e.y) > 3) continue;
    const p = fortPen(f, e.x, e.y, reach);
    if (p <= bp) continue;
    const n = nextE[Math.floor(e.y) * MW + Math.floor(e.x)],
      barred = fortOnSegment(f, e.x, e.y, tgt.x, tgt.y) || (n >= 0 && fortCells[n] && fortCells[n].includes(f));
    if (!barred && !(f.kind === 'turret' && td > e.b.reach + tgt.r)) continue;
    bp = p;
    best = f;
  }
  if (!best) return false;
  e.tf = best;
  e.st = 'wind';
  e.t = e.b.windup;
  e.face = Math.atan2(best.y - e.y, best.x - e.x);
  e.dir = DIRS[ri(0, 3)];
  e.anim = {
    set: 'enemy',
    dir: e.dir,
    face: e.face,
    t: 0,
    wind: e.b.windup,
    strike: 0.12,
    rec: Math.min(0.35, e.b.recover * 0.5),
  };
  sfx('enemy_windup', e);
  return true;
}

// ---------- companions ----------
const fightNear = (m, r) => enemiesNear(m.x, m.y, r).filter(e => (e.aggro || e.zombie) && los(m.x, m.y, e.x, e.y));
/** Face the middle of a group. */
function faceGroup(m, list) {
  const x = list.reduce((a, e) => a + e.x, 0) / list.length,
    y = list.reduce((a, e) => a + e.y, 0) / list.length;
  m.face = Math.atan2(y - m.y, x - m.x);
}
/** Three or more enemies, or one heavy, are worth the turret. */
function aiTurret(m) {
  if (turretOf(m)) return;
  const near = fightNear(m, ABIL.fieldTurret.range - 1);
  if (near.length < 3 && !near.some(e => e.b.sturdy || e.boss)) return;
  faceGroup(m, near);
  useClassAbility(m, 'fieldTurret');
}
/** Three or more fighters coming, and somebody behind who would rather not meet them. */
function aiBarricade(m) {
  const near = fightNear(m, 6).filter(e => !e.b.ranged);
  if (near.length < 3 || near.some(e => dist(e, m) < 2)) return;
  if (!party.some(p => p !== m && p.hp > 0 && p.rts && p.rts.dist !== 'close' && dist(p, m) < 7)) return;
  faceGroup(m, near);
  useClassAbility(m, 'quickBarricade');
}
/** Once it is quiet a companion Engineer folds their turret up again. */
function aiFold(m) {
  const f = turretOf(m);
  if (f && f.field.idle > 4 && !fightNear(m, 10).length) takeTurret(m);
}

// ---------- which ability sits on the key ----------
const SWITCH_W = 300;
/** A button on both skill screens, for a member who can choose between class abilities. */
function drawAbilitySwitch(x, y) {
  if (classAbilities(ctrl).length < 2) return;
  const on = mouse.sx >= x && mouse.sx < x + SWITCH_W && mouse.sy >= y && mouse.sy < y + 24;
  ctx.textAlign = 'left';
  drawUiTile(x, y, SWITCH_W, 24, { cur: on });
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 11px system-ui';
  const key = touchOn ? 'ABILITY' : keyName(KB.ability);
  ctx.fillText(
    key + ': ' + ABILITY_NAME[activeAbility(ctrl)].toUpperCase() + touchWords('   (CLICK: SWITCH)'),
    x + 9,
    y + 16,
    SWITCH_W - 18
  );
}
function abilitySwitchClick(x, y) {
  const list = unlockedAbilities(ctrl);
  if (classAbilities(ctrl).length < 2) return false;
  if (mouse.sx < x || mouse.sx >= x + SWITCH_W || mouse.sy < y || mouse.sy >= y + 24) return false;
  equipAbility(ctrl, list[(list.indexOf(activeAbility(ctrl)) + 1) % list.length]);
  sfx('ui_click');
  return true;
}
/** Bolts left over your turret, and how to pick it up. */
function drawFieldLabels() {
  const f = ctrl && turretOf(ctrl);
  if (!f) return;
  const near = Math.hypot(f.x - ctrl.x, f.y - ctrl.y) <= WORKS.reach;
  label(f.x, f.y, 52 * ZS, f.field.left + (near ? '   [' + keyName(KB.interact) + '] PICK UP' : ''), '#e9e4d4');
}
