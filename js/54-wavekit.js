// Zombie Waves: the special zombies (runner, bomber, armored), the points kills pay into the purse (`coins`), what they
// buy at the supply post, the gamble chest that moves around, and the screen a run ends on. Numbers: `waves.runner`,
// `bomber`, `armored`, `points` and `gamble` in data/defaults.json; health, speed and blows are under `enemies`.
const WAVE_KINDS = /** @type {const} */ ([
  ['zombie_bomber', 'bomber'],
  ['zombie_armored', 'armored'],
  ['zombie_runner', 'runner'],
]);
/** @type {string | null} the special this wave brings more of */
let waveFeature = null;
/** Runners still owed: each arrival adds the runner share, and a runner comes when a whole one is due. */
let runnerDue = 0.5;
/** @type {{ x: number, y: number, z: number, t: number, by: any, e: any }[]} dead bombers about to go up */
let waveFuses = [];
/** @type {any} the supply post that is open */
let waveShop = null;
/** @type {{ prop: any, under: number, uses: number, t: number } | null} */
let gamble = null;
let wavePointsEarned = 0;
let waveBestBefore = 0; // your best when this run began
let waveKillCount = 0, // kills and points of the round being fought, for the line that clears it
  waveRoundPoints = 0;
/** Which tip of the first round shows, how long it has, and whether they were waved off. */
let waveTip = 0,
  waveTipT = 0,
  waveTipsOff = false;
/** @type {{ x: number, y: number, w: number, h: number } | null} where the skip button was drawn */
let waveTipSkip = null;
/** @type {{ wave: number, best: number, cause: string, crowd: number, points: number, seconds: number } | null} */
let waveEnd = null;
/** How many members were bought back this run; cost doubles each time (300, 600, 1200, …). */
let waveReviveCount = 0;
/** The dead the post can bring back, first fallen first. @type {any[]} */
let waveDead = [];

function resetWaveKit() {
  waveFeature = waveShop = gamble = waveEnd = null;
  waveFuses = [];
  if (typeof resetPowderTrail === 'function') resetPowderTrail();
  wavePointsEarned = 0;
  waveBestBefore = bestWave;
  waveKillCount = waveRoundPoints = waveTip = waveTipT = 0;
  waveTipSkip = null;
  try {
    waveTipsOff = !!localStorage.getItem('wt-waves-tips');
  } catch (e) {
    waveTipsOff = false;
  }
  waveReviveCount = 0;
  waveDead = [];
  runnerDue = 0.5;
  resetIntensity();
  if (typeof resetWaveSkip === 'function') resetWaveSkip();
}
// the first one back is cheap, so a death in the opening rounds isn't for good
const waveRevivePrice = () => (waveReviveCount ? 300 * (1 << (waveReviveCount - 1)) : 100);
/** The post by the start and the first gamble chest. Optional kit.supply is [tx, ty] on dry ground. */
function startWaveKit(cx, cy, kit) {
  let px = kit && kit.supply ? kit.supply[0] : cx + 6;
  let py = kit && kit.supply ? kit.supply[1] : cy;
  if (map && map.length) {
    const dry = t => t !== 11 && !(solidT(t) && (elev ? elev[py * MW + px] : 0) >= 1.5);
    if (px < 0 || py < 0 || px >= MW || py >= MH || !dry(map[py * MW + px])) {
      let ok = false;
      for (let r = 1; r < 10 && !ok; r++)
        for (let dy = -r; dy <= r && !ok; dy++)
          for (let dx = -r; dx <= r && !ok; dx++) {
            const tx = px + dx,
              ty = py + dy;
            if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
            if (!dry(map[ty * MW + tx])) continue;
            px = tx;
            py = ty;
            ok = true;
          }
    }
  }
  addProp('supply_post', px, py);
  moveGamble();
}

// ---------- special zombies ----------
/** Some waves lean on one special, so two runs don't meet the same mix. */
function pickWaveMix() {
  if (isPrelimWave(wave)) {
    waveFeature = null;
    return;
  }
  const open = mode === 'waves' ? WAVE_KINDS.filter(([, k]) => waveScale(wave) >= WV[k].from) : [];
  waveFeature = open.length > 1 ? open[ri(0, open.length - 1)][0] : null;
}
/** Whether this arrival is a runner, at `share` of all arrivals: evenly spaced, never rolled, so they don't bunch up. */
function runnerTurn(share) {
  runnerDue += share;
  if (runnerDue < 1) return false;
  runnerDue -= 1;
  return true;
}
/** What the next arrival is for display wave `w` and that wave's featured special (or null). */
function waveKindFor(w, feature) {
  if (mode !== 'waves') return 'zombie'; // the dev-test stage keeps its script
  if (isPrelimWave(w)) {
    const P = WV.prelim;
    if (w >= P.runnerFrom && runnerTurn(waveRampPrelim(w, P.runnerShare))) return 'zombie_runner';
    return 'zombie';
  }
  const share = (type, k) =>
    waveRamp(w, WV[k].share) * (!feature ? 1 : feature === type ? WV.featuredShare : WV.otherShare);
  const runners = waveScale(w) >= WV.runner.from ? share('zombie_runner', 'runner') : 0;
  if (runners && runnerTurn(runners)) return 'zombie_runner';
  // the others roll among the arrivals the runners leave
  let r = rnd() * (1 - runners);
  for (const [type, k] of WAVE_KINDS) {
    if (type === 'zombie_runner' || waveScale(w) < WV[k].from) continue;
    r -= share(type, k);
    if (r < 0) return type;
  }
  return 'zombie';
}
/** What the next arrival is. Specials take the place of ordinary zombies, they are never extra. */
function waveKind() {
  return waveKindFor(wave, waveFeature);
}
/** True when this damage should stagger a zombie (substantial party hit, not a light or DoT tick). */
function zombieStrikeQualifies(t, dmg, src, o) {
  if (o.noZombieHit || !t.zombie || dmg <= 0 || src === t) return false;
  const H = WV.zombieHit;
  if (!H) return false;
  const by = o.by || (src && (src.team === 'party' && src.c ? src : src.src));
  if (!by || by.team !== 'party') return false;
  return dmg >= (H.minDamage ?? 0);
}
/** A party blow interrupts a zombie's wind-up and briefly locks its strike and pace. */
function zombieStrikeHit(t) {
  const H = WV.zombieHit;
  if (!t.zombie || !H) return;
  t.strikeStunT = Math.max(t.strikeStunT || 0, H.strikeStunSeconds);
  t.slowT = Math.max(t.slowT || 0, H.slowSeconds);
  t.zombieSlow = H.slowSpeed;
  if (t.st === 'wind' || t.st === 'rec') {
    t.st = 'chase';
    t.t = 0;
  }
  t.anim = null;
}
/** Movement slow while a zombie is slowed: hit reaction uses a lighter mul than spells or water. */
function zombieMoveSlow(e) {
  if (!(e.slowT > 0)) return 1;
  return e.zombie && e.zombieSlow != null ? e.zombieSlow : 0.5;
}
/** An armored zombie's plate turns blows from the front. Fire, a staggered zombie and its back are open. */
function plateStops(t, src) {
  if (t.type !== 'zombie_armored' || t.stunT > 0 || !src || src === t) return false;
  // a shot is judged by where it came from, since by now it is on top of the target
  const x = src.vx || src.vy ? t.x - src.vx : src.x,
    y = src.vx || src.vy ? t.y - src.vy : src.y;
  if (Math.hypot(x - t.x, y - t.y) < 0.05) return false;
  const off = Math.atan2(y - t.y, x - t.x) - t.face;
  return Math.cos(off) > Math.cos((WV.armored.plateDegrees * Math.PI) / 360);
}
function fortJoins(f) {
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const g = fortOn(Math.floor(f.x) + dx, Math.floor(f.y) + dy);
    if (g && g.built && !g.d.floor && g !== f) return true;
  }
  return false;
}
/** Candidate forts along a segment using fortCells (no per-zombie scan of every piece). */
function fortsAlongSegment(x0, y0, x1, y1, fn) {
  const pad = 1.25;
  const xMin = Math.max(0, Math.floor(Math.min(x0, x1) - pad)),
    xMax = Math.min(MW - 1, Math.ceil(Math.max(x0, x1) + pad)),
    yMin = Math.max(0, Math.floor(Math.min(y0, y1) - pad)),
    yMax = Math.min(MH - 1, Math.ceil(Math.max(y0, y1) + pad));
  for (let yy = yMin; yy <= yMax; yy++)
    for (let xx = xMin; xx <= xMax; xx++) {
      const L = fortCells[yy * MW + xx];
      if (!L) continue;
      for (const f of L) {
        if (!f.built || f.d.floor) continue;
        if (!fortOnSegment(f, x0, y0, x1, y1)) continue;
        if (fn(f) === false) return;
      }
    }
}
function segmentFortBlocked(x0, y0, x1, y1) {
  let blocked = false;
  fortsAlongSegment(x0, y0, x1, y1, () => {
    blocked = true;
    return false;
  });
  return blocked;
}
function fortOnSegment(f, x0, y0, x1, y1) {
  // a piece reaches less than a tile from its middle, and most are nowhere near the line. Every zombie asks about
  // every piece, so the cheapest question comes first
  const far = 1.1 + (f.d.thickness || 0) / 2;
  if (f.x + far < x0 && f.x + far < x1) return false;
  if (f.x - far > x0 && f.x - far > x1) return false;
  if (f.y + far < y0 && f.y + far < y1) return false;
  if (f.y - far > y0 && f.y - far > y1) return false;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 0.1 || segDist(f.x, f.y, x0, y0, x1, y1) > far) return false;
  const steps = Math.ceil(len * 3);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      px = x0 + (x1 - x0) * t,
      py = y0 + (y1 - y0) * t;
    if (Math.abs(px - f.x) > far || Math.abs(py - f.y) > far) continue;
    if (fortPen(f, px, py, 0.35) > 0) return true;
  }
  return false;
}
/** A breaching target that actually shields the party, not a lone decoy stub. */
function bomberGoal(e) {
  const B = WV.bomber,
    tgt = e.target;
  if (!tgt) return null;
  const pathForts = new Set(flowFortsOnPath(e.x, e.y, 22)),
    aim = Math.atan2(tgt.y - e.y, tgt.x - e.x),
    amin = (B.flankAngleMin * Math.PI) / 180,
    amax = (B.flankAngleMax * Math.PI) / 180;
  let best = null,
    bs = -1e9;
  const seek = B.seekTiles,
    xMin = Math.max(0, Math.floor(e.x - seek)),
    xMax = Math.min(MW - 1, Math.ceil(e.x + seek)),
    yMin = Math.max(0, Math.floor(e.y - seek)),
    yMax = Math.min(MH - 1, Math.ceil(e.y + seek));
  for (let yy = yMin; yy <= yMax; yy++)
    for (let xx = xMin; xx <= xMax; xx++) {
      const L = fortCells[yy * MW + xx];
      if (!L) continue;
      for (const f of L) {
        if (!f.built || f.d.floor) continue;
        const d = Math.hypot(f.x - e.x, f.y - e.y);
        if (d > seek) continue;
        const onPath = pathForts.has(f),
          onLine = fortOnSegment(f, e.x, e.y, tgt.x, tgt.y),
          linked = fortJoins(f);
        if (!onPath && !onLine && !linked) continue;
        const off = Math.abs(Math.atan2(f.y - e.y, f.x - e.x) - aim);
        const flank = off >= amin && off <= amax;
        let sc = -d;
        if (onLine) sc += 14;
        if (onPath) sc += 11;
        if (linked) sc += 4;
        if (flank) sc += 7;
        sc += Math.max(0, 26 - flowEnemyDist(f.x, f.y));
        if (sc > bs) {
          bs = sc;
          best = f;
        }
      }
    }
  return best;
}
/** A bomber's keg goes up. `by` gets the kills when somebody set it off. */
function waveBlast(x, y, z, e, by) {
  const B = WV.bomber,
    R = B.blastRadius,
    FR = B.fortBlastRadius ?? B.blastRadius * 0.55,
    fall = d => 1 - (0.5 * Math.max(0, d)) / R,
    fallFort = d => 1 - (0.5 * Math.max(0, d)) / FR;
  sfx('fireball_boom', { x, y });
  if (typeof gunpowderBlastFx === 'function') gunpowderBlastFx(x, y, z, R);
  else {
    fx.push({ kind: 'ring', x, y, z, r: R, t: 0.5, c: '#ff8a3d' });
    emitFireFx(x, y, 10);
    fxImpact('fire', x, y, R);
  }
  if (ctrl && Math.hypot(ctrl.x - x, ctrl.y - y) < 9) joltCamera(1);
  let wallDestroyed = false;
  for (const f of forts.slice()) {
    const deep = fortPen(f, x, y, FR);
    if (deep <= 0) continue;
    const hp = f.hp;
    fortHit(f, B.pieceDamage * (e.might || 1) * fallFort(FR - deep), e);
    if (f.kind === 'barrier') continue; // light, not a wall: nothing to breach or repair
    if (hp > 0 && (f.hp <= 0 || !forts.includes(f))) wallDestroyed = true;
    else if (hp > f.hp) markFortBreachRepair(f.x, f.y, z);
  }
  if (mode === 'waves' && wallDestroyed) noteWaveBreach(x, y, z);
  for (const m of party.slice()) {
    const d = Math.hypot(m.x - x, m.y - y) - m.r;
    if (d < R) damage(m, e.b.damage * fall(d), e, { kb: 6 });
  }
  const hit = waveHp(Math.max(1, wave)) * EN.zombie.hp * B.hordeHealth;
  for (const o of ents) {
    const d = Math.hypot(o.x - x, o.y - y) - o.r;
    if (o.hp <= 0 || d >= R) continue;
    if (by) o.lastBy = by;
    damage(o, hit * fall(d), { x, y }, { kb: 5, col: '#ff8a3d', die: 'blast' });
  }
  if (typeof powderTrailTouchesFire === 'function') powderTrailTouchesFire(x, y);
}

// ---------- infection ----------
// `m.infection` runs 0 to 1 and is shown beside the member. Zombie wounds raise it and it grows by itself; from
// `sickAt` it drains health, fastest when full. A Cleric nearby slows all of that by level, up to stopping it.
/** How much of an infection's growth the Clerics near m hold back: 0 to 1, where 1 stops it. */
function clericWard(m) {
  const I = WV.infection;
  let best = 0;
  for (const c of party)
    if (c.cid === 'cleric' && c.hp > 0 && dist(c, m) <= I.clericTiles)
      best = Math.max(best, (c.level / I.fullWardLevel) * (c.c.clericalPower || 1));
  return Math.min(1, best);
}
/** A zombie's blow got through to m. */
function infect(m, e) {
  if (mode !== 'waves' || isPrelimWave(wave) || !(m.hp > 0) || m.team !== 'party') return;
  const I = WV.infection,
    had = m.infection || 0;
  m.infection = Math.min(1, had + (e.type === 'zombie_runner' ? I.runnerWound : I.wound) * (1 - clericWard(m)));
  if (!had && m.infection) say(m, 'Infected', '#a8d65c', 1.2);
}
/** Healing from `by` pushes it back: a Cleric's by more the stronger they are. */
function pushInfection(m, by, hp) {
  if (!(m.infection > 0) || !by || by.cid !== 'cleric') return;
  m.infection = Math.max(0, m.infection - (hp / m.maxhp) * WV.infection.healPush * (1 + clericWard(m)));
}
function tickInfection(dt) {
  if (mode !== 'waves') return;
  const I = WV.infection;
  for (const m of party.slice()) {
    if (!(m.infection > 0) || m.hp <= 0) continue;
    const ward = clericWard(m);
    m.infection = clamp(m.infection + (ward < 1 ? I.growthPerSecond * (1 - ward) : -I.wardRecovery) * dt, 0, 1);
    if (m.infection < I.sickAt) {
      m.sickT = 0;
      continue;
    }
    m.sickT = (m.sickT || 0) + dt;
    if (m.sickT < 1) continue;
    m.sickT -= 1;
    const worst = (m.infection - I.sickAt) / (1 - I.sickAt);
    damage(m, m.maxhp * I.drainPerSecond * worst, { x: m.x, y: m.y, infection: true }, { kb: 0, col: '#a8d65c' });
  }
}
/** Someone who bleeds out fully infected gets up again on the other side. */
function waveTurn(m) {
  if (mode !== 'waves' || !(m.infection >= 1)) return;
  spawnEnemy('zombie_runner', m.x, m.y, waveHp(Math.max(1, wave)));
  ents[ents.length - 1].aggro = true;
  ents[ents.length - 1].z = m.z || 0;
  say(m, m.c.name + ' has turned', '#a8d65c', 2);
}
/** The meter beside a member's card. */
function drawInfection(m, x, y) {
  if (mode !== 'waves' || !(m.infection > 0)) return;
  const w = 112,
    full = m.infection >= 1,
    sick = m.infection >= WV.infection.sickAt;
  drawSlate(x, y, w, 24, sick ? '#a8d65c' : UI.edge);
  ctx.fillStyle = full && Math.sin(time * 8) > 0 ? '#8a2f2a' : '#47602a';
  ctx.fillRect(x + 1, y + 1, (w - 2) * m.infection, 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(12, true);
  ctx.fillText('Infected ' + Math.ceil(m.infection * 100) + '%', x + 9, y + 16, w - 16);
}

// ---------- points ----------
/** Points for a kill somebody in the party made: a share of the wave's pay, more for a special. */
function waveKill(t) {
  if (mode !== 'waves' || !t.zombie) return;
  if (t.type === 'zombie_bomber' && !t.kegBlown) {
    waveFuses.push({ x: t.x, y: t.y, z: t.z || 0, t: WV.bomber.deathFuse, by: t.lastBy, e: t });
    if (typeof powderTrailRaceBack === 'function') powderTrailRaceBack(t, t.lastBy);
  }
  if (!isMember(t.lastBy)) return;
  const w = t.waveCarry ? t.waveCarryWave : wave,
    tot = t.waveCarry ? t.waveCarryTotal : waveTotal;
  const kind = WAVE_KINDS.find(([type]) => type === t.type),
    extra = kind ? WV[kind[1]].points : 0,
    // a bigger party shares a bigger pot
    pot = waveRamp(Math.max(1, w), WV.points.perWave) * (1 + WV.partyPoints * Math.max(0, waveXpLockN - 1)),
    n = (pot / Math.max(100, tot) + extra) * (isPrelimWave(w) ? WV.prelim.pointsScale : 1);
  coins += n;
  wavePointsEarned += n;
  waveRoundPoints += n;
  waveKillCount++;
  if (extra) texts.push({ x: t.x, y: t.y, z: 1.8, s: '+' + extra + ' ' + currency(), c: '#e3c26a', t: 1 });
}
function payPoints(price) {
  if (coins < price) {
    say(ctrl, 'Not enough ' + currency().toLowerCase() + ' (' + price + ')', '#b8b6b0');
    sfx('ui_denied');
    return false;
  }
  coins -= price;
  sfx('coin', ctrl);
  return true;
}

// ---------- supply post ----------
// what experience added to a piece costs nothing extra to repair
const missingFortHp = () =>
  forts.reduce((n, f) => n + (f.built && !f.field ? (f.maxhp - f.hp) / (f.grade || 1) : 0), 0);
const repairPrice = () => Math.ceil((missingFortHp() / 100) * WV.points.repairPer100Hp - 1e-6);
/** The shelf: [name, what you get, price]. Repairs cost what is broken, down to as much as you can pay for. */
function waveShelf() {
  const P = WV.points,
    all = repairPrice(),
    pay = coins >= 1 ? Math.min(all, Math.floor(coins)) : all;
  return /** @type {[string, string, number][]} */ ([
    ['Repairs', !all ? 'Nothing is damaged' : pay < all ? 'Worst pieces first' : 'Every piece', pay],
    ['Bandages', 'x' + P.bandages, P.bandagePrice],
    [IT.health_potion.name, 'x1', P.potionPrice],
    ['Wood', '+' + P.wood, P.woodPrice],
    ['Iron', '+' + P.iron, P.ironPrice],
    // only while somebody is dead: a lost party is a lost run
    ...(waveDead.length ? [['Revive', waveDead[0].c.name, waveRevivePrice()]] : []),
  ]);
}
function buyAtPost(i) {
  const row = waveShelf()[i],
    P = WV.points;
  if (!row) return;
  if (i === 0) {
    if (!row[2]) return void say(ctrl, 'Nothing to repair', '#b8b6b0');
    let left = row[2] >= repairPrice() ? Infinity : (row[2] / P.repairPer100Hp) * 100;
    if (!payPoints(row[2])) return;
    for (const f of forts.slice().sort((a, b) => a.hp / a.maxhp - b.hp / b.maxhp)) {
      if (left <= 0) break;
      const n = repairFort(f, left * (f.grade || 1)) / (f.grade || 1);
      left -= n;
      if (n) fx.push({ kind: 'spark', x: f.x, y: f.y, t: 0.3 });
    }
    sfx('build_place', ctrl);
    return;
  }
  if (!payPoints(row[2])) return;
  if (i === 5) return reviveDead();
  if (i === 3) res.wood += P.wood;
  else if (i === 4) res.iron += P.iron;
  else {
    const id = i === 1 ? 'bandage' : 'health_potion';
    for (let k = 0; k < (i === 1 ? P.bandages : 1); k++) giveOrDrop(id, ctrl.x, ctrl.y);
  }
  say(ctrl, row[0] + ' ' + row[1], '#f0ede4');
}
/** The first of the dead stands up beside whoever paid, as hurt as after a normal revive. */
function reviveDead() {
  const m = waveDead.shift();
  waveReviveCount++;
  Object.assign(m, { x: ctrl.x, y: ctrl.y, z: ctrl.z || 0, kx: 0, ky: 0 });
  m.hp = Math.max(1, Math.round(m.maxhp * DOWN.hp));
  if (m.infection > 0) m.infection = Math.min(m.infection, WV.infection.afterRevive);
  m.atk = m.flurry = null;
  m.blocking = m.sliding = m.sprint = m.crouch = false;
  m.stunT = m.burn = m.slowT = 0;
  m.graceT = 2; // can't be knocked straight back down
  clearOrders(m);
  fx = fx.filter(f => f.kind !== 'memberfall' || f.m !== m);
  party.push(m);
  m.ai = true;
  addTally(ctrl, 'revives');
  waveActed(ctrl);
  if (typeof waveShareRejoin === 'function') waveShareRejoin(m);
  if (typeof waveShareOnRevive === 'function') waveShareOnRevive(ctrl);
  say(m, 'Back up', '#7ee07e', 1.2);
  sfx('level_up');
}
/** Into your satchel, or at your feet when it is full. */
function giveOrDrop(id, x, y) {
  if (!autoPlace(ctrl, id)) pickups.push({ x, y, z: ctrl.z || 0, coins: 0, item: id, t: 0 });
}
function useWaveProp(p) {
  if (p.type === 'supply_post') waveShop = waveShop ? null : p;
  else rollGamble();
}
/** Number keys buy while the post is open. */
function waveShopKey(k) {
  if (!waveShop) return false;
  const i = '123456'.indexOf(k);
  if (k.length !== 1 || i < 0) return false;
  buyAtPost(i);
  return true;
}
const SHOP_H = 58,
  shopWidth = () => Math.min(168, Math.floor((VW - 24 - touchSafe.l - touchSafe.r) / waveShelf().length) - 8),
  shopTile = i => {
    const n = waveShelf().length;
    return { x: VW / 2 - (shopWidth() * n + 8 * (n - 1)) / 2 + i * (shopWidth() + 8), y: VH - 206 };
  };
const shopAt = (sx, sy) =>
  waveShelf().findIndex((_, i) => {
    const t = shopTile(i);
    return sx >= t.x && sx < t.x + shopWidth() && sy >= t.y && sy < t.y + SHOP_H;
  });
function waveShopClick(sx, sy) {
  const i = waveShop ? shopAt(sx, sy) : -1;
  if (i >= 0) buyAtPost(i);
  return i >= 0;
}
function drawWaveShop() {
  if (!waveShop || state !== 'play') return;
  const over = shopAt(mouse.sx, mouse.sy);
  waveShelf().forEach(([name, what, price], i) => {
    const t = shopTile(i),
      look = { on: over === i, locked: coins < price || (i === 0 && !price), accent: '#c9a24a' };
    drawUiTile(t.x, t.y, shopWidth(), SHOP_H, look);
    ctx.fillStyle = uiTileInk(look);
    ctx.textAlign = 'left';
    ctx.font = uiDisplay(18);
    ctx.fillText(i + 1 + '  ' + name, t.x + 12, t.y + 21, shopWidth() - 20);
    ctx.font = uiText(12);
    ctx.fillText(what, t.x + 12, t.y + 43, shopWidth() - 80);
    ctx.textAlign = 'right';
    ctx.font = uiText(13, true);
    ctx.fillText(price ? String(price) : '-', t.x + shopWidth() - 10, t.y + 43);
  });
  drawUiHint(
    VW / 2,
    shopTile(0).y - 16,
    'SUPPLY POST   ' +
      (touchOn ? 'TAP TO BUY' : '1-' + waveShelf().length + ': BUY   ' + keyName(KB.interact) + ': CLOSE')
  );
}

// ---------- gamble chest ----------
/** Tiles you can walk to from (x, y), out to `far` tiles. */
function walkableFrom(x, y, far) {
  const at = y * MW + x,
    found = new Set([at]),
    todo = [at];
  for (let k = 0; k < todo.length; k++) {
    const cx = todo[k] % MW,
      cy = Math.floor(todo[k] / MW);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx,
        ny = cy + dy,
        i = ny * MW + nx;
      if (found.has(i) || Math.hypot(nx - x, ny - y) > far || !flowEdgeOk(cx, cy, nx, ny)) continue;
      found.add(i);
      todo.push(i);
    }
  }
  return todo;
}
/** Put the chest on an open dry spot away from the middle of the map, and not where it just was. */
function moveGamble() {
  const G = WV.gamble,
    cx = MW >> 1,
    cy = MH >> 1,
    old = gamble && gamble.prop;
  const open = i => {
    const x = i % MW,
      y = Math.floor(i / MW);
    if (Math.hypot(x - cx, y - cy) < G.minTiles || (old && Math.hypot(x - old.x, y - old.y) < G.minTiles)) return false;
    if (party.some(m => Math.hypot(m.x - x - 0.5, m.y - y - 0.5) < 2)) return false;
    for (let yy = y - 1; yy <= y + 1; yy++)
      for (let xx = x - 1; xx <= x + 1; xx++) {
        const j = yy * MW + xx;
        if (solid(xx, yy) || map[j] === 11 || fortCells[j] || Math.abs(elevAt(xx, yy) - elevAt(x, y)) > 0.05)
          return false;
      }
    return !zSpawns.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) < 4) && !deckAt(x, y);
  };
  // an authored map names its own places, so fetching from the chest always takes you off the safe ground
  const own = waveMapNow()
    ?.chestAt?.map(([x, y]) => y * MW + x)
    .filter(i => !old || i !== old.y * MW + old.x);
  const spots = own || walkableFrom(cx, cy, G.maxTiles).filter(open);
  if (!spots.length) return;
  const i = spots[ri(0, spots.length - 1)];
  if (old) {
    map[old.y * MW + old.x] = gamble.under;
    props = props.filter(p => p !== old);
    fx.push({ kind: 'puff', x: old.x + 0.5, y: old.y + 0.5, t: 0.5, c: old.d.color });
  }
  const under = map[i],
    prop = addProp('gamble_chest', i % MW, Math.floor(i / MW));
  gamble = prop && { prop, under, uses: 0, t: 0 };
  flowT = 0;
}
function rollGamble() {
  if (!gamble || gamble.t > 0 || !payPoints(chestPrice())) return;
  gamble.t = WV.gamble.rollSeconds;
  gamble.uses++;
  sfx('container_open', ctrl);
}
/** The lid settles: usually a weapon for you, sometimes for a companion, now and then scraps or something far better. */
function gamblePays() {
  const G = WV.gamble,
    p = gamble.prop,
    r = rnd(),
    at = { x: p.x + 0.5, y: p.y + 0.5 };
  if (r < G.dudChance) {
    say(at, 'Only bandages', '#b8b6b0', 1.8);
    return giveOrDrop('bandage', ctrl.x, ctrl.y);
  }
  const jackpot = r > 1 - G.jackpotChance,
    tier = chestTier(jackpot ? G.jackpotTiers : ri(-1, 1)),
    wantArmor = rnd() < (G.armorChance ?? 0.25),
    mates = party.filter(
      m => m.ai && m.hp > 0 && (wantArmor ? armorsByClass()[armorKit(m)] : weaponsByClass()[weaponKit(m)])
    ),
    mate = mates.length && rnd() < G.companionChance ? mates[ri(0, mates.length - 1)] : null,
    id = wantArmor ? pickArmor(armorKit(mate || ctrl), tier) : pickWeapon(weaponKit(mate || ctrl), tier, mate || ctrl);
  if (!id) return giveOrDrop('health_potion', ctrl.x, ctrl.y);
  const name = IT[id].name;
  say(at, (jackpot ? 'JACKPOT: ' : '') + name, jackpot ? '#e3c26a' : '#f0ede4', 2.2);
  if (jackpot) sfx('level_up');
  if (wantArmor) {
    const now = mate && IT[mate.eq.body];
    if (mate && !mate.atk && (!now || (now.tier || 0) < IT[id].tier)) {
      mate.eq.body = id;
      say(mate, 'Wears the ' + name, '#f0ede4', 1.6);
    } else giveOrDrop(id, ctrl.x, ctrl.y);
  } else {
    const now = mate && IT[mate.eq.weapon];
    if (mate && !mate.atk && (!now || (now.tier || 0) < IT[id].tier)) {
      mate.eq.weapon = id; // a companion takes a better weapon up at once
      say(mate, 'Takes the ' + name, '#f0ede4', 1.6);
    } else giveOrDrop(id, ctrl.x, ctrl.y);
  }
}
function tickWaveKit(dt) {
  tickWaveTips(dt);
  for (const m of party) if (m.graceT > 0) m.graceT -= dt;
  tickInfection(dt);
  if (waveFuses.length) {
    for (const f of waveFuses) f.t -= dt;
    const now = waveFuses.filter(f => f.t <= 0);
    waveFuses = waveFuses.filter(f => f.t > 0);
    for (const f of now) waveBlast(f.x, f.y, f.z, f.e, f.by);
  }
  if (waveShop && (!ctrl || Math.hypot(waveShop.x + 0.5 - ctrl.x, waveShop.y + 0.5 - ctrl.y) > WV.points.shopTiles))
    waveShop = null;
  if (gamble && gamble.t > 0) {
    gamble.t -= dt;
    if (gamble.t <= 0) {
      gamblePays();
      if (gamble.uses >= WV.gamble.uses) moveGamble();
    }
  }
}
function drawWavePropTag(p) {
  const s = toScreen(p.x + 0.5, p.y + 0.5),
    z = elevAt(p.x, p.y) * Z_PX,
    near = ctrl && nearProp(ctrl) === p && !invOpen,
    post = p.type === 'supply_post',
    name = p.d.name.toUpperCase(),
    text =
      !post && gamble && gamble.t > 0
        ? '. . .'
        : near && !waveShop
          ? keyName(KB.interact) + ': ' + (post ? name : 'GAMBLE ' + chestPrice())
          : name;
  drawUiTag(s.x, s.y - z - (post ? 70 : 46) * ZS, text, { accent: '#c9a24a', edge: UI.paper });
}
function drawGamblePointer() {
  if (mode === 'waves' && gamble) drawEdgePointer(gamble.prop.x + 0.5, gamble.prop.y + 0.5, 'GAMBLE CHEST');
}

// ---------- the end of a run ----------
/** Remember what last hurt a member, for the end screen. */
function waveHurtBy(m, src, att) {
  if (mode !== 'waves' && !delving()) return;
  if (src && src.infection) m.hurtBy = 'Infection';
  else if (att && att.team === 'enemy') m.hurtBy = att.b.name;
  else if (src === m || m.burn > 0) m.hurtBy = 'Fire';
  else m.hurtBy = '';
}
function waveOver(m) {
  let crowd = 0;
  for (const e of ents) if (e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) < 4) crowd++;
  waveEnd = { wave, best: bestWave, cause: m.hurtBy || '', crowd, points: wavePointsEarned, seconds: time };
}
const waveCount = n => n + (n === 1 ? ' wave' : ' waves');
/** What killed you, how far you got against your best, and what everyone did. */
function drawWaveDeath() {
  ctx.fillStyle = 'rgba(0,0,0,.8)';
  ctx.fillRect(0, 0, VW, VH);
  const E = waveEnd;
  if (!E) return;
  const rows = combatStats(),
    table = tallyHeight(),
    w = Math.min(660, VW - 32),
    h = 214 + table,
    x = VW / 2 - w / 2,
    y = Math.max(16, VH / 2 - h / 2),
    cleared = E.wave - (wphase === 'fight' ? 1 : 0),
    short = E.best - cleared,
    kills = rows.reduce((n, r) => n + r.kills, 0),
    mins = Math.floor(E.seconds / 60),
    line = (s, yy, font, color) => {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(s, VW / 2, yy, w - 40);
    };
  drawArchPanel(x, y, w, h);
  ctx.textAlign = 'center';
  line('Party lost on wave ' + E.wave, y + 46, uiDisplay(38), '#e3b3ad');
  const by = E.cause
    ? 'Killed by ' +
      (E.cause === 'Fire' || E.cause === 'Infection'
        ? E.cause.toLowerCase()
        : (/^[AEIOU]/.test(E.cause) ? 'an ' : 'a ') + E.cause)
    : 'Overrun';
  line(by + (E.crowd > 1 ? ', with ' + E.crowd + ' zombies around you' : ''), y + 74, uiText(16), UI.paper);
  // the bar runs to your best wave, or fills when this run set or matched it
  const bw = w - 120,
    share = E.best > 0 ? clamp(cleared / E.best, 0, 1) : 0;
  ctx.fillStyle = UI.face;
  ctx.fillRect(x + 60, y + 96, bw, 10);
  ctx.fillStyle = short > 0 ? '#e14b4b' : '#7ee07e';
  ctx.fillRect(x + 60, y + 96, bw * share, 10);
  line(
    cleared <= 0
      ? 'No wave cleared this time' + (E.best > 0 ? '. Your best is ' + waveCount(E.best) : '')
      : short > 0
        ? 'Cleared ' + waveCount(cleared) + ', ' + short + ' short of your best'
        : cleared > waveBestBefore
          ? 'New best: ' + waveCount(cleared) + ' cleared'
          : 'Cleared ' + waveCount(cleared) + ', level with your best',
    y + 128,
    uiText(15, true),
    UI.paper
  );
  line(
    kills.toLocaleString('en-US') +
      ' kills   ·   ' +
      Math.floor(E.points).toLocaleString('en-US') +
      ' ' +
      currency().toLowerCase() +
      ' earned   ·   ' +
      mins +
      ' min ' +
      Math.floor(E.seconds % 60) +
      ' s' +
      (wavesMapId ? '' : '   ·   map seed ' + zombieSeed),
    y + 154,
    uiText(14),
    UI.text
  );
  drawTally(VW / 2, y + 170);
  ctx.textAlign = 'center';
  // what another run is for: the next weapon your class can open
  const next = ctrl && waveWeapons(ctrl.cid, ctrl.subclass).find(u => !u.open),
    more = next ? next.round - bestWave : 0;
  line(
    (next ? 'Clear ' + more + ' more ' + (more === 1 ? 'wave' : 'waves') + ' for a new weapon   ·   ' : '') +
      (touchOn ? 'Tap' : 'Press R') +
      ' to pick a new party',
    y + h - 16,
    uiText(14),
    UI.text
  );
}

// ---------- tips for the first round ----------
const WAVE_TIP_SECONDS = 9;
// js/70-gamepad.js loads after the first frames can draw
const padUsed = () => {
  try {
    return padSeen;
  } catch (e) {
    return false;
  }
};
function waveTipLines() {
  if (touchOn)
    return [
      'Move with the stick. Tap Attack to swing at what is in front of you.',
      'Hold Guard to block. Zombies wind up before they bite.',
      'Someone down? Stand by them and hold Use.',
      'Menu, then Build, puts up walls. Use at the Supply Post spends your points.',
    ];
  if (padUsed())
    return [
      'Left stick moves, right stick aims, right trigger attacks.',
      'Hold the left trigger to guard. Zombies wind up before they bite.',
      'Someone down? Stand by them and hold X.',
      'X at the Supply Post spends your points. Kills earn them.',
    ];
  return [
    'Move with ' + [KB.up, KB.left, KB.down, KB.right].map(keyName).join(' ') + '. Click to attack.',
    'Hold ' + keyName(KB.block) + ' to guard. Zombies wind up before they bite.',
    'Someone down? Stand by them and hold ' + keyName(KB.interact) + '.',
    keyName(KB.build) + ' builds with wood and iron. ' + keyName(KB.interact) + ' at the Supply Post spends points.',
  ];
}
const waveTipsShown = () => mode === 'waves' && !waveTipsOff && wave <= 1 && waveTip < 4 && !waveShop;
/** No more tips, in this run or later ones. */
function skipWaveTips() {
  waveTipsOff = true;
  waveTipSkip = null;
  try {
    localStorage.setItem('wt-waves-tips', 'seen');
  } catch (e) {}
}
function tickWaveTips(dt) {
  if (!waveTipsShown()) return;
  waveTipT += dt;
  if (waveTipT < WAVE_TIP_SECONDS) return;
  waveTipT = 0;
  if (++waveTip >= 4) skipWaveTips();
}
function drawWaveTips() {
  waveTipSkip = null;
  if (!waveTipsShown()) return;
  const text = waveTipLines()[waveTip],
    y = 96;
  const skip = touchOn ? 'SKIP TIPS' : 'SKIP TIPS (' + (padUsed() ? 'B' : 'BACKSPACE') + ')';
  ctx.font = uiText(15, true);
  const w = Math.min(VW - 24, ctx.measureText(text).width + 32);
  drawSlate(VW / 2 - w / 2, y, w, 34, UI.paper);
  ctx.textAlign = 'center';
  ctx.fillStyle = UI.paper;
  ctx.fillText(text, VW / 2, y + 22, w - 20);
  waveTipSkip = { x: VW / 2 - 90, y: y + 40, w: 180, h: 30 };
  drawSlate(waveTipSkip.x, waveTipSkip.y, waveTipSkip.w, waveTipSkip.h, UI.edge);
  ctx.fillStyle = UI.text;
  ctx.font = uiText(12, true);
  ctx.fillText(skip, VW / 2, waveTipSkip.y + 20);
}
function waveTipClick(sx, sy) {
  const r = waveTipSkip;
  if (!r || sx < r.x || sx > r.x + r.w || sy < r.y || sy > r.y + r.h) return false;
  skipWaveTips();
  return true;
}
