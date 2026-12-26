// What a hex holds: its venture type, its mark (what else it gives), its terrain rule, and the objectives of the
// venture types besides the chest run. Names, chances and numbers: `campaign.ventures`, `campaign.marks` and
// `terrain.<id>.rules` in data/story.json.

const VENT = () => CAMPAIGN.ventures || {};
const MARKS = () => CAMPAIGN.marks || {};
/** The terrain rule in force on this map (nothing at home or underground). */
const rule = key => (story && depth > 0 && story.overworld && story.rules ? story.rules[key] : undefined);

/** A hex's venture type and mark. Drawn from the campaign's seed, so it never changes and needs no saving. */
function hexInfo(id) {
  const h = HEXES.get(id);
  if (!h || !story || id === HOME_HEX || h.t === 'L') return { type: 'chest', mark: null };
  if (relicAt(id)) return { type: 'relic', mark: null };
  if (siteAt(id)) return { type: siteAt(id), mark: null };
  const r = mulberry32((story.seed ^ Math.imul(h.c + 7, 0x9e3779b1) ^ Math.imul(h.r + 13, 0x85ebca6b)) | 0),
    pick = table => {
      let x = r();
      for (const [key, chance] of table) if ((x -= chance) < 0) return key;
      return null;
    };
  r(); // the first draw of nearby seeds is too alike
  const type = pick(Object.entries(VENT()).map(([k, v]) => [k, +v.chance || 0])) || 'chest';
  const mark =
    type === 'rescue' ? 'survivor' : pick(Object.entries(MARKS()).map(([k, v]) => [k, +(v.chance || 0)])) || null;
  return { type, mark };
}
const ventureName = type => (VENT()[type] || {}).name || 'Chest';
const markName = mark => (MARKS()[mark] || {}).name || '';
/** "Rescue · Iron" for the world map. */
function hexOffer(id) {
  const relic = relicAt(id);
  if (story.opening?.hex && relicHexes()[id]) return 'Burned site';
  if (relic) return String(relicDef(relic).label);
  if (!campaignCanVenture() || siteAt(id)) return '';
  const I = hexInfo(id);
  return ventureName(I.type) + (I.mark ? ' · ' + markName(I.mark) : '');
}
/** A small tag on a world map hex: the venture's letter, and a diamond in the mark's colour. */
function drawHexTag(x, y, s, id) {
  const relic = relicAt(id);
  if (relic) {
    const text = story.opening?.hex ? 'ASH' : relic.toUpperCase();
    ctx.font = uiText(Math.max(8, Math.round(s * 0.3)), true);
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = '#f0ede4';
    ctx.fillRect(x - w / 2, y - s * 0.22, w, s * 0.44);
    ctx.fillStyle = '#19191a';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + s * 0.11);
    ctx.textAlign = 'left';
    return;
  }
  if (!campaignCanVenture() || (story.opening?.hex && relicHexes()[id])) return;
  const I = hexInfo(id);
  if (I.type !== 'chest') {
    ctx.fillStyle = 'rgba(12,10,10,.82)';
    ctx.fillRect(x - s * 0.55, y - s * 0.56, s * 0.42, s * 0.42);
    ctx.fillStyle = '#f0ede4';
    ctx.font = uiText(Math.max(8, Math.round(s * 0.32)), true);
    ctx.textAlign = 'center';
    ctx.fillText((VENT()[I.type] || {}).letter || '?', x - s * 0.34, y - s * 0.24);
    ctx.textAlign = 'left';
  }
  const m = I.mark && MARKS()[I.mark];
  if (m) hexShapes(x, y, s, m.color || '#fff', [[0, 0.24, 0.16, 0.4, 0, 0.56, -0.16, 0.4]]);
}

// ---------- building the objective ----------
/** Spawn at a spot and hand back the enemy (or null). */
function spawnAt(type, x, y, lo, hi, mult) {
  const t = hexSpot(x, y, lo, hi);
  if (!t) return null;
  spawnEnemy(type, t[0] + 0.5, t[1] + 0.5, mult);
  const e = ents[ents.length - 1];
  e.z = elevAt(t[0], t[1]);
  return e;
}
/** Make an enemy the named one of its pack: tougher, hits harder, stands out. */
function markElite(e, hpMul = 1.8) {
  if (!e) return;
  e.marked = true;
  e.hp = e.maxhp = e.maxhp * hpMul;
  e.b = { ...e.b, damage: e.b.damage * 1.2, size: e.b.size * 1.12 };
  e.r = e.b.size;
}
/** Called once a hex map is built: set up what this venture asks of you. */
function setupVenture(V) {
  const { id, goal, start, path, chest, boss, foe, pick, mult } = V,
    I = hexInfo(id),
    T = terrainOf(id),
    gx = goal[0] + 0.5,
    gy = goal[1] + 0.5;
  story.rules = T.rules || null;
  const v = /** @type {any} */ ({ ...I, done: false, failed: false, x: gx, y: gy, z: elevAt(goal[0], goal[1]) });
  story.venture = v;
  if (I.mark === 'elite') {
    markElite(boss, 1.6);
    if (chest) fillMainChest(chest, 1);
  }
  // the main chest of a plain run sometimes holds a scroll
  if (chest && I.type === 'chest' && rnd() < (CAMPAIGN.chestScroll || 0)) autoPlace(chest, 'spell_scroll');
  if (V.prince) v.prince = V.prince;
  if (I.type !== 'chest' || V.prince) {
    // the chest is a bonus here, not the objective
    if (chest) chest.main = false;
    story.mainChest = null;
  }
  if (I.type === 'hunt') {
    let prey = boss;
    if (!prey) prey = spawnAt(foe, goal[0], goal[1], 2, 5, mult);
    if (prey && !prey.marked) markElite(prey);
    v.prey = prey;
  } else if (I.type === 'hold') {
    // the clearing is quiet until you take your place
    ents = ents.filter(e => Math.hypot(e.x - gx, e.y - gy) > 10);
    Object.assign(v, { wave: 0, waves: (VENT().hold || {}).waves || 3, alive: [], pick, mult });
  } else if (I.type === 'escort') {
    const hp = Math.round(((VENT().escort || {}).hp || 260) * mult),
      from = path[Math.min(path.length - 1, 14)];
    Object.assign(v, { path, at: Math.min(path.length - 1, 14), cart: { x: from.x, y: from.y }, hp, maxhp: hp });
    Object.assign(v, { ambush: [0.4, 0.72], pick, mult, hitT: 0 });
  }
  if (GATHER.includes(I.type)) setupGather(v, V);
  placeVenturePeople(v, path);
  const R = story.rules || {};
  if (R.ambush) {
    v.traps = [];
    for (let k = 0; k < 60 && v.traps.length < R.ambush; k++) {
      const p = path[Math.floor(path.length * (0.2 + rnd() * 0.65))];
      if (v.traps.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 9) || Math.hypot(p.x - start[0], p.y - start[1]) < 14)
        continue;
      v.traps.push({ x: p.x, y: p.y });
    }
    Object.assign(v, { pick, mult });
  }
}
/** Foes that come at you from around a point, already awake. */
function springPack(x, y, n, lo, hi) {
  const v = story.venture,
    out = [];
  for (let k = 0; k < n; k++) {
    const e = spawnAt(v.pick(), x, y, lo, hi, v.mult);
    if (e) {
      e.aggro = true;
      out.push(e);
    }
  }
  return out;
}
function ventureDone(failed = false) {
  const v = story.venture;
  if (!v || v.done) return;
  v.done = true;
  v.failed = failed;
  spawnExitBlock(
    { x: Math.floor(ctrl.x), y: Math.floor(ctrl.y) },
    (VENT()[v.type] || {})[failed ? 'failed' : 'done'] || (failed ? 'FAILED' : 'DONE')
  );
  ventureTalk(failed ? 'failed' : 'done', v.type);
}
/** Per frame on a hex map. */
function updateVenture(dt) {
  const v = story && story.venture;
  if (!v || depth === 0 || !story.overworld) return;
  const standing = party.filter(p => p.hp > 0),
    near = (x, y, r) => standing.some(p => Math.hypot(p.x - x, p.y - y) < r);
  if (v.traps)
    v.traps = v.traps.filter(t => {
      if (!near(t.x, t.y, 4.5)) return true;
      springPack(t.x, t.y, 3, 3, 5.5);
      banner('AMBUSH', '#e14b4b');
      return false;
    });
  if (v.driver) Object.assign(v.driver, { x: v.cart.x - 1.2, y: v.cart.y, z: surfaceZAt(v.cart.x - 1.2, v.cart.y) });
  if (v.done) return;
  meetVenture(v);
  if (dialogue) return;
  if (v.prince) return updatePrince(v, dt);
  if (v.type === 'hunt') {
    if (!v.prey || v.prey.hp <= 0) ventureDone();
  } else if (v.type === 'hold') {
    v.alive = v.alive.filter(e => e.hp > 0);
    if (!v.wave ? near(v.x, v.y, 4) : !v.alive.length) {
      if (v.wave >= v.waves) return ventureDone();
      v.wave++;
      v.alive = springPack(v.x, v.y, 3 + v.wave + standing.length, 7, 10);
      banner('HOLD · WAVE ' + v.wave + ' OF ' + v.waves, '#e14b4b');
    }
  } else if (v.type === 'escort') updateCart(v, dt, near);
  else if (GATHER.includes(v.type)) updateGather(v, dt, near);
  else if (v.type === 'relic') updateRelic();
}
/** The cart rolls along the trail while someone is with it and no foe is in its way. */
function updateCart(v, dt, near) {
  const c = v.cart;
  let close = 0,
    hurt = 0;
  for (const e of ents) {
    if (e.hp <= 0 || !e.aggro) continue;
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (d < 3) close++;
    if (d < 1.9) hurt += e.b.damage * 0.3 * dt;
  }
  if (hurt > 0) {
    v.hp -= hurt;
    v.hitT += hurt;
    if (v.hitT >= 5) {
      texts.push({ x: c.x, y: c.y, z: 1.6, s: '-' + Math.round(v.hitT), c: '#ff6b6b', t: 0.7 });
      v.hitT = 0;
    }
    if (v.hp <= 0) return ventureDone(true);
  }
  if (v.met && !close && near(c.x, c.y, 4.5)) {
    let step = ((VENT().escort || {}).speed || 1.1) * dt;
    while (step > 0 && v.at < v.path.length - 1) {
      const p = v.path[v.at + 1],
        d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d <= step) {
        Object.assign(c, { x: p.x, y: p.y });
        step -= d;
        v.at++;
      } else {
        c.x += ((p.x - c.x) / d) * step;
        c.y += ((p.y - c.y) / d) * step;
        step = 0;
      }
    }
  }
  if (v.ambush.length && v.at / v.path.length >= v.ambush[0]) {
    v.ambush.shift();
    springPack(c.x, c.y, 4, 5, 8);
    banner('AMBUSH', '#e14b4b');
  }
  if (v.at >= v.path.length - 1) ventureDone();
}
/** F at the teacher or the captive. */
function ventureInteract() {
  if (teacherInteract()) return true;
  const v = story && story.venture;
  if (!v || v.done || depth === 0 || !story.overworld) return false;
  if (GATHER.includes(v.type)) return gatherInteract(v);
  if (v.type !== 'rescue') return false;
  if (Math.hypot(ctrl.x - v.x, ctrl.y - v.y) > 1.8) return false;
  if (ents.some(e => e.hp > 0 && Math.hypot(e.x - v.x, e.y - v.y) < 6)) {
    say(ctrl, 'Clear the camp first', '#8c8578');
    sfx('ui_denied');
    return true;
  }
  ventureTalk('meet', 'rescue', () => ventureDone());
  return true;
}
/** What the finished venture pays besides the chest. Called on the way home, unless it failed. */
function ventureReward() {
  const v = story.venture;
  if (!v) return;
  gatherReward(v);
  if (v.mark === 'iron') {
    const n = ri(...((MARKS().iron || {}).amount || [15, 25]));
    res.iron += n;
    texts.push({ x: ctrl.x, y: ctrl.y, z: 2.4, s: '+' + n + ' iron (marked hex)', c: '#f0ede4', t: 3.5 });
  } else if (v.mark === 'elite') {
    coins += 40 + 8 * story.completed;
    giveScroll();
  } else if (v.mark === 'scroll') giveScroll();
  else if (v.mark === 'survivor' && story.town) {
    story.town.newcomers = (story.town.newcomers || 0) + 1;
    banner('A SURVIVOR JOINS THE VILLAGE', '#7ee07e');
  }
}
const ventureGoalText = () => {
  const v = story && story.venture;
  if (!v || depth === 0 || !story.overworld) return '';
  if (v.done) return (v.failed ? 'Lost.' : 'Done.') + ' Leave through the block.';
  if (v.prince) return princeGoalText(v.prince);
  if (v.type === 'relic') return relicGoalText();
  if (GATHER.includes(v.type)) return gatherGoal(v);
  if (v.type === 'hunt') return 'Hunt: bring down the marked enemy';
  if (v.type === 'rescue') return 'Rescue: free the captive at the end of the trail';
  if (v.type === 'hold')
    return v.wave ? 'Hold: wave ' + v.wave + ' of ' + v.waves : 'Hold: stand at the end of the trail';
  if (v.type === 'escort') return 'Escort: the cart, ' + Math.max(0, Math.round((v.hp / v.maxhp) * 100)) + '%';
  return 'Take the chest at the end of the trail';
};
/** The captive, the cart, the place to hold and the marked enemy. Placeholder shapes. */
function drawVenture() {
  const v = story && story.venture;
  if (!v || depth === 0 || !story.overworld) return;
  const shown = (x, y) => seen[Math.floor(y) * MW + Math.floor(x)];
  if (v.prey && v.prey.hp > 0 && vis[Math.floor(v.prey.y) * MW + Math.floor(v.prey.x)])
    groundRing(v.prey.x, v.prey.y, v.prey.z || 0, v.prey.r + 0.35, '#e3c26a', 0, 3);
  if (v.type === 'hold' && !v.done && shown(v.x, v.y)) {
    groundRing(v.x, v.y, v.z, 4, '#7fe3ff');
    if (!v.wave) label(v.x, v.y, 50 * ZS, 'HOLD HERE', '#7fe3ff');
  }
  if (v.type === 'rescue' && !v.done && shown(v.x, v.y)) {
    const near = ctrl && Math.hypot(ctrl.x - v.x, ctrl.y - v.y) < 1.8;
    label(v.x, v.y, 66 * ZS, near ? keyName(KB.interact) + ': FREE' : 'CAPTIVE', '#7fe3ff');
  }
  if (v.type === 'escort' && shown(v.cart.x, v.cart.y)) {
    const z = surfaceZAt(v.cart.x, v.cart.y),
      s = toScreenZ(v.cart.x, v.cart.y, z);
    ctx.fillStyle = '#19191a';
    for (const dx of [-15, 15]) ctx.fillRect(s.x + (dx - 6) * ZS, s.y - 12 * ZS, 12 * ZS, 12 * ZS);
    ctx.fillStyle = '#7a5530';
    ctx.fillRect(s.x - 24 * ZS, s.y - 28 * ZS, 48 * ZS, 18 * ZS);
    ctx.fillStyle = '#c9b98f';
    ctx.fillRect(s.x - 16 * ZS, s.y - 42 * ZS, 32 * ZS, 14 * ZS);
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 22 * ZS, s.y - 52 * ZS, 44 * ZS, 5);
    ctx.fillStyle = '#7ee07e';
    ctx.fillRect(s.x - 22 * ZS + 1, s.y - 52 * ZS + 1, (44 * ZS - 2) * clamp(v.hp / v.maxhp, 0, 1), 3);
  }
  const t = v.teacher;
  if (t && !v.taught && shown(t.x, t.y) && !dialogue)
    label(t.x, t.y, 66 * ZS, nearTeacher() ? keyName(KB.interact) + ': TEACHER' : 'TEACHER', '#e3c26a');
  // the line at the top gives way to the tracked quest when that is this venture
  const text = ['venture', 'first'].includes((trackedQuest() || {}).id) ? '' : ventureGoalText();
  if (text) {
    ctx.font = uiText(13, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12,10,10,.72)';
    const w = ctx.measureText(text).width + 24;
    ctx.fillRect(VW / 2 - w / 2, 40, w, 24);
    ctx.fillStyle = UI.paper;
    ctx.fillText(text, VW / 2, 57);
    ctx.textAlign = 'left';
  }
}
