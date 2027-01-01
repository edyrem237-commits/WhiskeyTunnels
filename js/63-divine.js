// The Cleric's and the Nun's magic: the Heal they share, and the yellow light it all has. What a spell costs and does
// is in data/defaults.json `spells` (a spell with a `rite` belongs to one of them), what the paths add in `pathSkills`.
const DIVINE = { gold: '#ffd95a', pale: '#fff2b0', fade: 0.2 }; // fade: seconds a light lingers after its last tick

/** The numbers of a spell as m casts it: mastery, clerical power, tome and mace in place (js/45-mastery.js). */
const spellAs = (m, id) => withMastery(m, id, () => SP[id]);
/** Nothing else has the mouse. */
const handsFree = () =>
  state === 'play' &&
  !(invOpen || radial || memOpen || orderMenu || skillsOpen || book || buildOn || healRad || dialogue || burst);
/**
 * What the person steering m does with the spell in hand: which spell, whether the button is down, where they point
 * and at whom. Null for companions, and for anyone without a spell in hand.
 * @returns {{ id: string, held: boolean, x: number, y: number, who: any } | null}
 */
function divineHand(m) {
  if (!m.c.rite || m.ai) return null;
  if (m !== ctrl || m.hand !== 'spell') return null;
  return { id: m.spell, held: !!mouse.l && handsFree(), x: mouse.wx, y: mouse.wy, who: clericalAllyHover() };
}
/** The party member under the cursor. */
function clericalAllyHover() {
  let best = null,
    near = 46;
  for (const p of party || []) {
    if (p.hp <= 0) continue;
    const s = toScreen(p.x, p.y),
      d = Math.hypot(mouse.sx - s.x, mouse.sy - (s.y - 16 * ZS));
    if (d < near) {
      near = d;
      best = p;
    }
  }
  return best;
}

// ---------- Heal ----------
const healReach = m => spellAs(m, 'heal').maxRange;
/** Health m's Heal gives in a second. */
function healRate(m) {
  const s = spellAs(m, 'heal');
  return s.healPerSecond + s.healGrowth * (m.level - 1);
}
/** What a second of it costs m. */
const healCost = m => manaCostOf(m, spellAs(m, 'heal').manaPerSecond);
/** dt seconds of Heal from m to p. False when it can't be: out of reach, out of mana, or nothing to mend. */
function healTick(m, p, dt) {
  if (!p || p.hp <= 0 || m.hp <= 0 || !spellKnown(m, 'heal') || dist(m, p) > healReach(m)) return false;
  if (!canMend(m, p) || m.mana <= 0) return false;
  const cost = traitHealManaMul(m, p, healCost(m) * dt),
    part = Math.min(1, m.mana / Math.max(1e-6, cost)),
    give = healRate(m) * dt * part,
    got = Math.min(p.maxhp - p.hp, give);
  if (!healingNow(m)) sfx('clerical', m);
  m.mana = Math.max(0, m.mana - cost * part);
  m.lastCast = time;
  p.hp += got;
  spareHeal(m, p, give - got);
  healXp(m, got, p);
  spikeCleanse(m, p);
  practice(m, 'heal', dt * part);
  m.healing = { to: p, at: time };
  m.healSum = (m.healSum || 0) + got;
  if (m.healSum >= 1) {
    const n = Math.floor(m.healSum);
    m.healSum -= n;
    texts.push({ x: p.x, y: p.y, z: 1.35, s: '+' + fmtNum(shown(n, p)), c: DIVINE.gold, t: 0.65 });
  }
  return true;
}
/** Whom m is healing right now, or null. */
const healingNow = m => (m.healing && time - m.healing.at < DIVINE.fade && m.healing.to.hp > 0 ? m.healing.to : null);

// ---------- every frame ----------
function tickDivine(m, dt) {
  if (!m.c.rite) return;
  const H = divineHand(m);
  if (H && H.held && H.id === 'heal') healTick(m, H.who, dt);
}

// ---------- drawing ----------
/** The yellow light round someone the magic is on. k: how strong, 0 to 1. */
function drawHolyAura(p, k = 1) {
  if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) return;
  const s = toScreenZ(p.x, p.y, p.z || 0),
    beat = 0.85 + 0.15 * Math.sin(time * 4 + p.x);
  drawGlow(s.x, s.y - 20 * ZS, 46 * ZS * beat, GLOW_GOLD, 0.55 * k);
  groundRing(p.x, p.y, p.z || 0, p.r + 0.16, DIVINE.gold, 0.16 * k, 2);
  ctx.save();
  drawRisingLights(s.x, s.y - 2, 17 * ZS, 6, DIVINE.pale);
  ctx.restore();
}
/** The light flowing from a healer to the one they heal. */
function drawHealStream(m, p) {
  const a = toScreenZ(m.x, m.y, m.z || 0),
    b = toScreenZ(p.x, p.y, p.z || 0),
    lift = 22 * ZS,
    bow = Math.min(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.16) * ZS,
    at = (k, side) => ({
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k - lift - Math.sin(k * Math.PI) * bow + side * Math.sin(k * 9 - time * 7) * Math.sin(k * Math.PI) * 7 * ZS, // prettier-ignore
    });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [side, width, colour, alpha] of /** @type {[number, number, string, number][]} */ ([
    [0, 13, DIVINE.gold, 0.22],
    [1, 3, DIVINE.gold, 0.9],
    [-1, 2, DIVINE.pale, 0.9],
  ])) {
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const q = at(i / 16, side);
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * ZS;
    ctx.stroke();
  }
  ctx.restore();
  // motes carried along it, always from the healer to the healed
  for (let i = 0; i < 7; i++) {
    const k = (time * 0.9 + i / 7) % 1,
      q = at(k, i % 2 ? 1 : -1);
    drawGlow(q.x, q.y, 11 * ZS, GLOW_GOLD, 0.9 * Math.sin(k * Math.PI));
  }
}
/** The reach of the Heal in your hand, and the one it would go to. */
function drawHealAim() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || ctrl.hand !== 'spell' || ctrl.spell !== 'heal' || !handsFree())
    return;
  const R = healReach(ctrl),
    p = clericalAllyHover();
  ctx.save();
  ctx.globalAlpha = 0.35;
  groundRing(ctrl.x, ctrl.y, groundZ(ctrl), R, DIVINE.gold, 0, 1.5);
  ctx.restore();
  if (!p || healingNow(ctrl) === p) return;
  const near = dist(ctrl, p) <= R,
    s = toScreenZ(p.x, p.y, p.z || 0);
  groundRing(p.x, p.y, p.z || 0, p.r + 0.16, near ? DIVINE.gold : '#c63d3d', 0, 2);
  drawUiTag(
    s.x,
    s.y - 62 * ZS,
    !near ? 'Out of reach' : canMend(ctrl, p) ? touchWords('Hold left click: heal') : 'Unhurt'
  );
}
/** Over the world, under the HUD. */
function drawDivine() {
  for (const m of party) {
    const p = m.hp > 0 && healingNow(m);
    if (!p) continue;
    drawHolyAura(m, 0.6);
    if (p === m) continue;
    drawHolyAura(p);
    drawHealStream(m, p);
  }
  drawHealAim();
}
