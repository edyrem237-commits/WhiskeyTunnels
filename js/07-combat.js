// Swings (hold to strike), blocking, damage, levels and the skill tree.
// ---------- combat ----------
function say(o, s, c, t = 0.8) {
  texts.push({ x: o.x, y: o.y, z: 1.6, s, c, t });
}
function useSta(m, n) {
  if (m.sta < n) return false;
  m.sta -= n;
  m.staT = 0.7;
  return true;
}
function velocity(m) {
  return SW.minVelocity + (1 - SW.minVelocity) * clamp(m.sta / maxSta(m), 0, 1);
}

// Aim in screen space: the projected barrel, cone and bullets share a shoulder-height origin.
const MUSKET_Z = 18;
function screenBearing(face) {
  const x = Math.cos(face),
    y = Math.sin(face);
  return Math.atan2((x + y) * HH, (x - y) * HW);
}
function worldBearing(angle) {
  const x = Math.cos(angle) / HW,
    y = Math.sin(angle) / HH;
  return Math.atan2(y - x, y + x);
}
function musketFacing(m) {
  const dx = mouse.sx - VW / 2,
    dy = mouse.sy - VH / 2 + MUSKET_Z;
  return dx || dy ? worldBearing(Math.atan2(dy, dx)) : m.face;
}
// Half-angle: a 40 degree cone settles to 10 degrees over 1.2 seconds.
const musketSpread = m => ((20 - 15 * clamp(m.aimTime / 1.2, 0, 1)) * Math.PI) / 180;
function updateWeapons(m, dt) {
  const musket = weaponId(m) === 'musket';
  for (const id in m.reloads) {
    if (id === 'musket' && !musket) continue;
    m.reloads[id] -= dt;
    if (m.reloads[id] < 1e-8) delete m.reloads[id];
  }
  if (m.aimTime === null) return;
  if (
    !musket ||
    m.ai ||
    m.stunT > 0 ||
    buildOn ||
    invOpen ||
    skillsOpen ||
    memOpen ||
    book ||
    radial ||
    healRad ||
    aiming ||
    burst
  )
    m.aimTime = null;
  else m.aimTime += dt;
}
function startSwing(m, dir) {
  if (m.atk || m.stunT > 0 || !m.c.sword) return;
  const f = FM[memberForm(m)],
    v = velocity(m);
  const w = weapon(m);
  if (m.reloads[weaponId(m)] > 0) return;
  if (!useSta(m, w.staminaCost)) {
    if (m === ctrl) {
      say(m, 'Winded', '#8c8578');
      sfx('winded');
    }
    return;
  }
  if (w.range) {
    m.reloads[weaponId(m)] = w.reload;
    const angle =
      w.shape === 'musket' && !m.ai ? worldBearing(screenBearing(m.face) + (rnd() * 2 - 1) * musketSpread(m)) : m.face;
    const bow = w.shape === 'bow';
    sfx(bow ? 'arrow_shot' : 'ballista', m);
    projs.push({
      team: 'party',
      src: m,
      x: m.x,
      y: m.y,
      kind: bow ? 'arrow' : 'bullet',
      vx: Math.cos(angle) * w.projectileSpeed,
      vy: Math.sin(angle) * w.projectileSpeed,
      r: 0.15,
      life: w.range / w.projectileSpeed,
      dmg: w.damage * (1 + m.mul.damage),
      // Projectile collision counts extra targets beyond the first hit.
      pierce: w.maxTargets - 1,
      hits: new Set(),
    });
    return;
  }
  const sp = f.speed * w.speed * (0.6 + 0.4 * v);
  m.atk = {
    dir,
    t: 0,
    wind: SW.windup / sp,
    strike: 0.13 / Math.sqrt(sp),
    rec: SW.recover / sp,
    dmg: w.damage * f.damage * v * (1 + (m.mul ? m.mul.damage : 0)),
    reach: w.reach,
    face: m.face,
    hit: new Set(),
    hold: m === ctrl && !m.ai,
  };
}
function updateSwing(m, dt, foes) {
  const a = m.atk;
  if (!a) return;
  // hold to strike: the player's wind-up holds while left click is held; letting go strikes
  if (a.hold && (m !== ctrl || !mouse.l)) a.hold = false;
  a.t += dt;
  if (a.hold && a.t >= a.wind) {
    a.t = a.wind;
    a.face = m.face;
  }
  if (!a.sw && a.t > a.wind) {
    a.sw = true;
    sfx('swing', m);
  }
  if (a.t > a.wind && a.t < a.wind + a.strike) {
    const arc = a.dir === 'thrust' ? 0.45 : 1.15,
      reach = a.reach * (a.dir === 'thrust' ? 1.2 : 1);
    for (const e of foes) {
      if (e.hp <= 0 || a.hit.has(e)) continue;
      if (dist(e, m) - e.r > reach) continue;
      const ang = Math.atan2(e.y - m.y, e.x - m.x);
      if (Math.abs(Math.atan2(Math.sin(ang - a.face), Math.cos(ang - a.face))) > arc) continue;
      a.hit.add(e);
      meleeHit(m, e, a.dmg, a.dir);
    }
    if (m.team === 'party' && !a.chop && !m.ai) {
      // cut the tree you are swinging at (a weapon with chopRadius also cuts every tree near it)
      for (let d = 0.4; d <= a.reach + 0.3; d += 0.2) {
        const tx = Math.floor(m.x + Math.cos(a.face) * d),
          ty = Math.floor(m.y + Math.sin(a.face) * d),
          t = tileAt(tx, ty);
        if (t === 2) {
          a.chop = true;
          chopSwing(m, weapon(m), a.dmg, tx, ty);
          break;
        }
        if (solidT(t)) break;
      }
    }
  }
  if (a.t > a.wind + a.strike + a.rec) m.atk = null;
}
// resolve a melee hit, including directional block and parry
function meleeHit(att, def, dmg, dir) {
  if (def.blocking && def.stunT <= 0) {
    const right = def.blockDir === dir;
    const bc = def.team === 'party' ? FM[memberForm(def)].blockCost : 1;
    def.sta = Math.max(0, (def.sta ?? 0) - dmg * SW.blockCostPerDamage * bc);
    def.staT = 0.7;
    if (right && def.parryT > 0) {
      att.stunT = SW.parryStun;
      if (att.atk) att.atk = null;
      if (att.st) {
        att.st = 'stun';
        att.t = SW.parryStun;
      }
      say(def, 'Parry!', '#7fe3ff');
      sfx('parry', def);
      fx.push({ kind: 'spark', x: (att.x + def.x) / 2, y: (att.y + def.y) / 2, t: 0.3 });
      return;
    }
    if (right) {
      say(def, 'Block', '#9fb0c8', 0.5);
      sfx('block', def);
      fx.push({ kind: 'spark', x: (att.x + def.x) / 2, y: (att.y + def.y) / 2, t: 0.2 });
      return;
    }
    dmg *= SW.wrongGuardDamage;
    say(def, 'Wrong guard', '#ff6b6b', 0.6);
  }
  damage(def, dmg, att, { kb: 3 });
}
function damage(t, dmg, src, o = {}) {
  if (godmode && t.team === 'party') return;
  if (t.hp <= 0) return;
  if (t.team === 'party') dmg *= 1 - armor(t);
  dmg = Math.round(dmg);
  if (dmg <= 0) return;
  t.hp -= dmg;
  t.flash = 0.12;
  t.hurtT = 0.2;
  if (t.hp > 0) sfx(t.team === 'party' ? 'hurt' : t.b.undead && !t.zombie ? 'hit_bone' : 'hit_flesh', t);
  if (t.team === 'enemy') t.aggro = true;
  const a = Math.atan2(t.y - src.y, t.x - src.x),
    kb = o.kb ?? 2;
  t.kx += Math.cos(a) * kb * (t.b && t.type === 'brute' ? 0.4 : 1);
  t.ky += Math.sin(a) * kb * (t.b && t.type === 'brute' ? 0.4 : 1);
  texts.push({
    x: t.x,
    y: t.y,
    z: 1.3,
    s: (t.team === 'party' ? '-' : '') + dmg,
    c: o.col || (t.team === 'party' ? '#ff6b6b' : '#fff'),
    t: 0.7,
  });
  if (t.hp <= 0) {
    fx.push({ kind: 'puff', x: t.x, y: t.y, t: 0.4, c: t.team === 'party' ? t.c.color : t.b.color });
    sfx(t.team === 'party' ? 'member_fall' : t.zombie ? 'zombie_death' : 'enemy_death', t);
    if (t.team === 'party') memberDied(t);
    else gainXp(t.maxhp * LV.xpPerEnemyHp * (t.zombie ? LV.zombieXp : 1));
  }
}
// ---------- levels and skills ----------
const xpNeed = lv => Math.round(LV.xpFirst * Math.pow(LV.xpGrowth, lv - 1));
function parseSkills(str) {
  const out = [];
  for (const part of String(str || '').split(',')) {
    const mm = part.trim().match(/^([a-zA-Z]+)\s*\+?\s*([\d.]+)\s*(%?)\s*(?:x\s*(\d+))?$/);
    if (mm) out.push({ id: mm[1] + (mm[3] ? '%' : ''), stat: mm[1], amt: +mm[2], pct: !!mm[3], max: +mm[4] || 1 });
  }
  return out;
}
const SKILL_NAME = {
  hp: 'Health',
  stamina: 'Stamina',
  mana: 'Mana',
  ink: 'Ink',
  speed: 'Move speed',
  damage: 'Weapon damage',
  armor: 'Armour',
  manaRegen: 'Mana regen',
  staminaRegen: 'Stamina regen',
};
function gainXp(n) {
  if (godmode) return; // Manual level selection stays fixed while testing.
  for (const m of party) {
    if (m.level >= LV.maxLevel) continue;
    m.xp += n;
    while (m.level < LV.maxLevel && m.xp >= xpNeed(m.level)) {
      m.xp -= xpNeed(m.level);
      m.level++;
      m.points += LV.pointsPerLevel;
      say(m, 'LEVEL ' + m.level, '#f3c76a', 1.6);
      sfx('level_up');
      fx.push({ kind: 'ring', x: m.x, y: m.y, r: 1.2, t: 0.5, c: '#f3c76a' });
    }
  }
}
function buySkill(m, sk) {
  const r = m.ranks[sk.id] || 0;
  if (m.points <= 0 || r >= sk.max) return false;
  m.points--;
  m.ranks[sk.id] = r + 1;
  if (sk.pct) {
    if (sk.stat in m.mul) m.mul[sk.stat] += sk.amt / 100;
  } else if (sk.stat === 'hp') {
    m.c.hp += sk.amt;
    m.maxhp += sk.amt;
    m.hp += sk.amt;
  } else if (sk.stat in m.c) m.c[sk.stat] += sk.amt;
  return true;
}
let skillsOpen = false;
function skillLayout() {
  const sk = parseSkills(ctrl.c.skills),
    w = 560,
    h = 150 + sk.length * 62;
  return { x: (VW - w) / 2, y: Math.max(16, (VH - h) / 2), w, h, sk };
}
function skillNodes() {
  const L = skillLayout();
  return L.sk.map((sk, i) => ({ sk, x: L.x + 40, y: L.y + 110 + i * 62, w: L.w - 80, h: 46 }));
}
function skillClick(button) {
  const L = skillLayout();
  if (button === 2 || mouse.sx < L.x || mouse.sx > L.x + L.w || mouse.sy < L.y || mouse.sy > L.y + L.h) {
    skillsOpen = false;
    return;
  }
  const n = skillNodes().find(n => mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h);
  if (n && !buySkill(ctrl, n.sk)) {
    say(ctrl, ctrl.points <= 0 ? 'No skill points' : 'Maxed', '#8c8578', 0.6);
    sfx('ui_denied');
  } else if (n) sfx('ui_click');
}
function drawSkills() {
  if (!skillsOpen || !ctrl) return;
  const L = skillLayout(),
    m = ctrl;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  ctx.fillStyle = '#141311';
  ctx.fillRect(L.x, L.y, L.w, L.h);
  ctx.strokeStyle = '#e9e4d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(L.x, L.y, L.w, L.h);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3c76a';
  ctx.font = 'bold 15px "Courier New",monospace';
  ctx.fillText('SKILLS: ' + m.c.name.toUpperCase(), L.x + 20, L.y + 28);
  ctx.fillStyle = '#e9e4d4';
  ctx.font = 'bold 13px "Courier New",monospace';
  ctx.fillText(
    'LEVEL ' + m.level + '   POINTS ' + m.points + '   ' + FM[memberForm(m)].name.toUpperCase(),
    L.x + 20,
    L.y + 52
  );
  const full = m.level >= LV.maxLevel;
  bar(
    L.x + 20,
    L.y + 64,
    L.w - 40,
    full ? 1 : m.xp,
    full ? 1 : xpNeed(m.level),
    '#f3c76a',
    full ? 'MAX LEVEL' : 'XP ' + Math.floor(m.xp) + ' / ' + xpNeed(m.level)
  );
  const nodes = skillNodes();
  ctx.strokeStyle = '#4a453e';
  ctx.lineWidth = 4;
  if (nodes.length) {
    ctx.beginPath();
    ctx.moveTo(L.x + 30, nodes[0].y + 23);
    ctx.lineTo(L.x + 30, nodes[nodes.length - 1].y + 23);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (const n of nodes) {
    const r = m.ranks[n.sk.id] || 0,
      maxed = r >= n.sk.max,
      can = !maxed && m.points > 0,
      hov = mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h;
    ctx.fillStyle = '#4a453e';
    ctx.fillRect(L.x + 30, n.y + 21, 10, 4);
    ctx.fillStyle = hov && can ? '#f3c76a' : r ? '#2a2724' : '#0a0908';
    ctx.fillRect(n.x, n.y, n.w, n.h);
    ctx.strokeStyle = maxed ? '#f3c76a' : can ? '#e9e4d4' : '#3a3631';
    ctx.lineWidth = 2;
    ctx.strokeRect(n.x, n.y, n.w, n.h);
    ctx.lineWidth = 1;
    ctx.fillStyle = hov && can ? '#000' : '#e9e4d4';
    ctx.font = 'bold 13px "Courier New",monospace';
    ctx.fillText(
      (SKILL_NAME[n.sk.stat] || n.sk.stat).toUpperCase() + '  +' + n.sk.amt + (n.sk.pct ? '%' : '') + ' per rank',
      n.x + 12,
      n.y + 20
    );
    for (let k = 0; k < n.sk.max; k++) {
      ctx.fillStyle = k < r ? (hov && can ? '#000' : '#f3c76a') : hov && can ? '#c9a43a' : '#3a3631';
      ctx.fillRect(n.x + 12 + k * 18, n.y + 28, 14, 10);
    }
    ctx.textAlign = 'right';
    ctx.font = '11px "Courier New",monospace';
    ctx.fillText(maxed ? 'MAXED' : can ? 'CLICK: +1' : r + ' / ' + n.sk.max, n.x + n.w - 12, n.y + 20);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#8c8578';
  ctx.font = '11px "Courier New",monospace';
  ctx.fillText(
    'Only common stat increases for now. ' +
      keyName(KB.skills) +
      ' or right click: close   ' +
      keyName(KB.switchChar) +
      ': next member',
    L.x + 20,
    L.y + L.h - 14
  );
}
function memberDied(m) {
  say(m, m.c.name + ' falls', '#e14b4b', 1.6);
  party = party.filter(p => p.hp > 0);
  if (!party.length) {
    state = 'dead';
    if (depth > best) {
      best = depth;
      try {
        localStorage.setItem('wt-best', String(best));
      } catch (e) {}
    }
    return;
  }
  if (ctrl === m) {
    ctrl = party[0];
    ctrl.ai = false;
  }
}
