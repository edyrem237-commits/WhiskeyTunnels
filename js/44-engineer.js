// Engineer (manual iron), Glyph Engineer (automated runes), Carpenter (wood): field pieces, wave build bonuses, companions.
// Numbers: ABIL in js/44-abilities.js, WORKS.

const WORKS = Object.assign(
  {
    woodHp: 1.5,
    ironCost: 0.5,
    overdrive: 1.5,
    reach: 2.2,
    tap: 0.35,
    carpenterRepair: 2,
    carpenterBuild: 1.5,
    fieldCap: 3,
    barricadeSpike: 10,
    barricadeSlow: 0.45,
  },
  (typeof D !== 'undefined' && D && D.abilities && D.abilities.works) || null
);
const isCarpenter = m => m.cid === 'engineer' && m.subclass === 'carpenter';
const isGlyphEngineer = m => m.cid === 'engineer' && m.subclass === 'glyph_engineer';
const isBaseEngineer = m => m.cid === 'engineer' && !isCarpenter(m) && !isGlyphEngineer(m);
const isEngineer = isBaseEngineer;
const partyHas = test => party.some(m => m.hp > 0 && !m.classless && test(m));

// ---------- what they set down ----------
function makeField(kind, x, y, d, m, left, extra) {
  const grade = fortGrade();
  const f = {
    kind,
    mat: 'wood',
    d,
    x: Math.floor(x) + 0.5,
    y: Math.floor(y) + 0.5,
    aim: m.face,
    hp: d.hp * grade,
    maxhp: d.hp * grade,
    grade,
    look: fortLook(),
    cd: 0.4,
    built: true,
    effort: 1,
    effortMax: 1,
    turn: null,
    up: null,
    owed: 0,
    arms: [],
    by: m,
    field: Object.assign({ left, idle: 0 }, extra),
  };
  addFort(f);
  fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.35, c: extra?.glyph ? '#a890e0' : '#d8b878' });
  return f;
}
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
function fieldCount(m) {
  return forts.filter(f => f.field && f.by === m).length;
}
const fieldAngle = m => (m === ctrl ? Math.atan2((mouse.wy ?? mouse.y) - m.y, (mouse.wx ?? mouse.x) - m.x) : m.face);
const fieldPieceOf = (m, auto) =>
  forts.find(f => f.field && f.by === m && f.kind !== 'barrier' && (auto === undefined || !!f.field.auto === auto)) ||
  null;

function placeAhead(m, place) {
  if (fieldCount(m) >= WORKS.fieldCap) return false;
  const a = fieldAngle(m);
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) {
    const x = m.x + Math.cos(a + turn) * 1.4,
      y = m.y + Math.sin(a + turn) * 1.4;
    if (!fieldRoom(Math.floor(x), Math.floor(y), m.z || 0) || !los(m.x, m.y, x, y)) continue;
    const old = fieldPieceOf(m);
    if (old) removeFort(old);
    const f = place(x, y, a);
    if (f) {
      sfx('build_place', m);
      return true;
    }
  }
  return false;
}
function setSwivelGun(m) {
  if (!isBaseEngineer(m)) return false;
  const A = ABIL.swivelGun;
  return placeAhead(m, (x, y, a) => {
    const d = {
      name: 'Swivel Volley',
      height: 22,
      thickness: 0.65,
      top: 1,
      hp: A.hp,
      range: A.range,
      reload: A.reload,
      color: '#c8d4e0',
      blocksParty: false,
      blocksShots: false,
    };
    makeField('turret', x, y, d, m, A.shots, { manual: true, auto: false }).aim = a;
    return true;
  });
}
function setGlyphTurret(m) {
  if (!isGlyphEngineer(m)) return false;
  const A = ABIL.glyphTurret;
  return placeAhead(m, (x, y, a) => {
    const d = {
      name: 'Glyph Turret',
      height: 20,
      thickness: 0.6,
      top: 1,
      hp: A.hp,
      range: A.range,
      reload: A.reload,
      color: '#b8a0e8',
      blocksParty: false,
      blocksShots: false,
    };
    makeField('turret', x, y, d, m, A.bolts, { auto: true, glyph: true }).aim = a;
    return true;
  });
}
function setBarricade(m) {
  const A = ABIL.quickBarricade,
    a = fieldAngle(m),
    k = Math.round(a / (Math.PI / 4)),
    dx = Math.round(Math.cos((k * Math.PI) / 4)),
    dy = Math.round(Math.sin((k * Math.PI) / 4)),
    cx = Math.floor(m.x + Math.cos(a) * A.ahead),
    cy = Math.floor(m.y + Math.sin(a) * A.ahead),
    d = Object.assign({}, BU.barricade, {
      name: 'Quick Barricade',
      hp: isCarpenter(m) ? Math.round(A.hp * 1.25) : A.hp,
      blocksParty: false,
    });
  if (fieldCount(m) + A.tiles > WORKS.fieldCap) return false;
  if (!los(m.x, m.y, cx + 0.5, cy + 0.5) || !fieldRoom(cx, cy, m.z || 0)) return false;
  const half = (A.tiles - 1) / 2,
    extra = isCarpenter(m) ? { spikes: true } : {};
  for (let i = -half; i <= half; i++) {
    const tx = cx - dy * i,
      ty = cy + dx * i;
    if (fieldRoom(tx, ty, m.z || 0)) makeField('barricade', tx, ty, d, m, A.time, extra);
  }
  sfx('build_place', m);
  return true;
}
function foldField(f) {
  fx.push({ kind: 'puff', x: f.x, y: f.y, t: 0.4, c: f.field?.glyph ? '#6a58a0' : '#8a6a3a' });
  removeFort(f);
}
/** Someone is manning a manual emplacement (hold interact in reach). */
function manning(f) {
  if (!f.field?.manual) return false;
  if (barraging(f)) return true;
  for (const m of party) {
    if (m.hp <= 0) continue;
    if (Math.hypot(f.x - m.x, f.y - m.y) > WORKS.reach) continue;
    if (m === ctrl && keys[KB.interact]) {
      f.aim = fieldAngle(m);
      return true;
    }
  }
  return f.overT > time;
}
function updateFieldForts(dt) {
  if (!forts.length) return;
  for (const f of forts.slice()) {
    if (!f.field || f.kind === 'barrier') continue;
    if (f.kind === 'turret') updateFieldGun(f, dt);
    else {
      if (f.field.spikes) barricadeSpikes(f, dt);
      if ((f.field.left -= dt) <= 0) foldField(f);
    }
  }
}
function barricadeSpikes(f, dt) {
  f.field.spikeAcc = (f.field.spikeAcc || 0) + dt;
  if (f.field.spikeAcc < 0.15) return;
  const tick = f.field.spikeAcc;
  f.field.spikeAcc = 0;
  const hit = WORKS.barricadeSpike * tick * fortSkill();
  for (const e of ents) {
    if (e.hp <= 0 || !(e.aggro || e.zombie)) continue;
    if (Math.abs(e.x - f.x) > 0.55 || Math.abs(e.y - f.y) > 0.55) continue;
    damage(e, hit, f.by, { kb: 0.5, die: 'impale' });
    e.slowT = Math.max(e.slowT || 0, WORKS.barricadeSlow);
  }
}
function turretTarget(f) {
  const spotted = gunFocus(f);
  if (spotted) return spotted;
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
function fieldGunSpec(f) {
  if (f.field.glyph) return ABIL.glyphTurret;
  return ABIL.swivelGun;
}
function fireFieldGun(f, A, m, a, e) {
  f.aim = a;
  f.cd = f.d.reload / overdrive(f);
  f.field.idle = 0;
  if (f.field.left > 0 && !barraging(f)) f.field.left--;
  sfx('ballista', f);
  if (f.field.glyph) fx.push({ kind: 'glyphstamp', x: f.x, y: f.y, z: f.z || 0, el: 'light', chain: false, t: 0.25 });
  const w = IT[m.eq.weapon] || weapon(m),
    bolt = {
      x: f.x + Math.cos(a) * 0.4,
      y: f.y + Math.sin(a) * 0.4,
      vx: Math.cos(a) * A.boltSpeed,
      vy: Math.sin(a) * A.boltSpeed,
      team: 'party',
      kind: 'arrow',
      die: f.field.glyph ? 'holy' : 'impale',
      over: true,
      dmg: w.damage * (m.c.meleeDamage || 1) * A.damage * (1 + m.mul.damage),
      life: A.range / A.boltSpeed + 0.1,
      r: 0.16,
      pierce: A.pierce,
      hits: new Set(),
      src: m,
      color: f.field.glyph ? '#c8b0ff' : null,
      fortShot: true,
    };
  if (e) applyAim3D(bolt, aimProjectile3D(f, e.x, e.y, A.boltSpeed, { hintZ: e.z || 0 }));
  placeProjectileSpawn(f, a, 0.4, bolt);
  projs.push(bolt);
}
function updateFieldGun(f, dt) {
  const A = fieldGunSpec(f),
    m = f.by;
  f.cd -= dt;
  f.field.idle += dt;
  if (f.field.manual) {
    if (f.field.left <= 0 && f.cd <= 0) return foldField(f);
    if (f.cd > 0) return;
    if (!manning(f)) {
      f.cd = 0.2;
      return;
    }
    const e = turretTarget(f),
      a = e ? Math.atan2(e.y - f.y, e.x - f.x) : f.aim;
    fireFieldGun(f, A, m, a, e);
    return;
  }
  if (f.field.left <= 0 ? f.cd <= 0 : f.field.idle > A.idle) return foldField(f);
  if (f.cd > 0) return;
  const e = turretTarget(f);
  if (!e) {
    f.cd = 0.25;
    return;
  }
  const a = Math.atan2(e.y - f.y, e.x - f.x);
  fireFieldGun(f, A, m, a, e);
}

// ---------- interact beside a machine ----------
let fieldPress = -1;
function takeFieldPiece(m) {
  const f = fieldPieceOf(m);
  if (!f || Math.hypot(f.x - m.x, f.y - m.y) > WORKS.reach) return false;
  const id = f.field.manual ? 'swivelGun' : 'glyphTurret',
    A = ABIL[id],
    cap = f.field.manual ? A.shots : A.bolts,
    spent = 1 - f.field.left / cap;
  m.abilityCd[id] = Math.min(m.abilityCd[id] || 0, A.back + (A.cooldown - A.back) * spent);
  foldField(f);
  sfx('build_remove', m);
  return true;
}
function fieldRelease() {
  const tapped = fieldPress >= 0 && time - fieldPress < WORKS.tap;
  fieldPress = -1;
  if (tapped && ctrl && state === 'play' && ctrl.hp > 0) takeFieldPiece(ctrl);
}
function tickOverdrive(m) {
  if (!forts.length || !m || m.hp <= 0 || !keys[KB.interact] || invOpen || !isBaseEngineer(m) || !hasSpike(m)) return;
  if (fieldPress >= 0 && time - fieldPress < WORKS.tap) return;
  for (const f of forts)
    if ((f.kind === 'turret' || f.kind === 'ballista') && f.built && Math.hypot(f.x - m.x, f.y - m.y) <= WORKS.reach) {
      f.overT = time + 0.2;
      if (rnd() < 0.12) fx.push({ kind: 'spark', x: f.x, y: f.y, t: 0.16 });
    }
}
const overdrive = f => (f.overT > time ? WORKS.overdrive : 1) * pathGunRate(f);

// ---------- enemies ----------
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
function faceGroup(m, list) {
  const x = list.reduce((a, e) => a + e.x, 0) / list.length,
    y = list.reduce((a, e) => a + e.y, 0) / list.length;
  m.face = Math.atan2(y - m.y, x - m.x);
}
function aiGlyphTurret(m) {
  if (fieldPieceOf(m, true)) return;
  const near = fightNear(m, ABIL.glyphTurret.range - 1);
  if (near.length < 3 && !near.some(e => e.b.sturdy || e.boss)) return;
  faceGroup(m, near);
  useClassAbility(m, 'glyphTurret');
}
function aiSwivelGun(m) {
  if (fieldPieceOf(m, false)) return;
  const near = fightNear(m, ABIL.swivelGun.range - 1);
  if (near.length < 3 && !near.some(e => e.b.sturdy || e.boss)) return;
  faceGroup(m, near);
  useClassAbility(m, 'swivelGun');
}
function aiBarricade(m) {
  const near = fightNear(m, 6).filter(e => !e.b.ranged);
  if (near.length < 3 || near.some(e => dist(e, m) < 2)) return;
  if (!party.some(p => p !== m && p.hp > 0 && p.rts && p.rts.dist !== 'close' && dist(p, m) < 7)) return;
  faceGroup(m, near);
  useClassAbility(m, 'quickBarricade');
}
function aiFold(m) {
  if (!isGlyphEngineer(m)) return;
  const f = fieldPieceOf(m, true);
  if (f && f.field.idle > 4 && !fightNear(m, 10).length) takeFieldPiece(m);
}

// ---------- ability switch UI ----------
const SWITCH_W = 300;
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
function drawFieldLabels() {
  const f = ctrl && fieldPieceOf(ctrl);
  if (!f) return;
  const near = Math.hypot(f.x - ctrl.x, f.y - ctrl.y) <= WORKS.reach,
    key = keyName(KB.interact);
  if (f.field.manual) {
    label(
      f.x,
      f.y,
      52 * ZS,
      (near ? 'HOLD ' + key + ' TO FIRE' : 'SWIVEL GUN') + (near ? '   [TAP ' + key + ' PICK UP]' : ''),
      '#e9e4d4'
    );
    return;
  }
  label(
    f.x,
    f.y,
    52 * ZS,
    f.field.left + (near ? '   [' + key + '] PICK UP' : ''),
    f.field.glyph ? '#d0c0ff' : '#e9e4d4'
  );
}

// Legacy names for tests and saves
const turretOf = m => fieldPieceOf(m);
function setTurret(m) {
  return isGlyphEngineer(m) ? setGlyphTurret(m) : setSwivelGun(m);
}
function takeTurret(m) {
  return takeFieldPiece(m);
}
