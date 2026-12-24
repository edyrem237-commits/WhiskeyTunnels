// Stealth and enemy awareness on campaign venture maps. Enemies placed with a `post` (js/28-campaign.js, js/57-relics.js)
// do not know where you are until they see or hear you. They go to where they last saw or heard you, look around, then
// walk back. Everyone else (waves, ambush packs, Freeplay, zombies) behaves as before. Numbers: `stealth` in data/story.json.
const STEALTH = () => STORY.stealth || {};
const stealthOn = () => !!(story && depth > 0 && story.overworld && !story.away);
/** No posted enemy is fighting you. */
const stealthQuiet = () => !ents.some(e => e.hp > 0 && e.post && e.aggro);
const inCover = m => {
  const i = Math.floor(m.y) * MW + Math.floor(m.x),
    f = flora[i] - PLANT0;
  return f >= 0 && !!(PLANTS[PLANT_IDS[f]] || {}).tall;
};
function postEnemy(e, asleep = false) {
  e.post = { x: e.x, y: e.y, face: e.face };
  e.aware = 0;
  e.watch = 'post';
  e.asleep = asleep;
}
/** How clearly enemy e makes out member p right now: null when it can't, else 0 (edge of sight) to 1 (on top of it). */
function detect(e, p) {
  if (venorUnseen(p)) return null;
  const S = STEALTH(),
    d = dist(e, p),
    low = p.crouch || p.sliding;
  let range = (S.sight || 10) * (light(p) > 0 ? 1 : 1 - (S.nightSight || 0.4) * nightFactor());
  if (low) range *= S.crouchSight || 0.55;
  if (low && inCover(p)) range *= S.coverSight || 0.4;
  // a companion who hasn't been made yet knows how to keep out of sight
  if (p.ai && !e.aggro) range *= S.companionSight || 0.45;
  const off = Math.abs(Math.atan2(Math.sin(Math.atan2(p.y - e.y, p.x - e.x) - e.face), Math.cos(Math.atan2(p.y - e.y, p.x - e.x) - e.face))); // prettier-ignore
  if (e.asleep) range = low ? 0.8 : 1.6;
  else if (!e.aggro && off > ((S.coneDegrees || 120) * Math.PI) / 360)
    range = Math.min(range, low ? 0.9 : S.behind || 1.8);
  if (d > range || !los(e.x, e.y, p.x, p.y)) return null;
  return 1 - d / range;
}
/** Send an enemy to look at a spot. */
function investigate(e, at, urgent) {
  e.asleep = false;
  e.lk = { x: at.x, y: at.y };
  e.watch = 'go';
  e.urgent = urgent || (e.urgent && e.watch === 'go');
  e.path = null;
}
/** e has found you: it fights, and shouts for whoever is close. */
function alarm(e, at) {
  const fresh = !e.aggro;
  e.aggro = true;
  e.asleep = false;
  e.aware = 1;
  e.lk = { x: at.x, y: at.y };
  e.lostT = 0;
  if (e.watch !== 'fight') {
    e.watch = 'fight';
    e.st = 'chase';
  }
  if (!fresh) return;
  sfx('enemy_windup', e);
  for (const o of ents)
    if (o !== e && o.post && o.hp > 0 && !o.aggro && dist(o, e) < (STEALTH().shout || 9)) {
      o.aware = 0.9;
      investigate(o, at, true);
    }
  relicSpotted();
}
/** A sound someone in the party made: everyone posted within r tiles goes to look. */
function stealthNoise(at, r) {
  if (!stealthOn() || r <= 0) return;
  for (const e of ents) {
    if (!e.post || e.hp <= 0 || e.aggro || Math.hypot(e.x - at.x, e.y - at.y) > (e.asleep ? r * 0.6 : r)) continue;
    e.aware = Math.max(e.aware, 0.4);
    // don't restart the walk for every footstep from the same place
    if (e.watch !== 'go' || Math.hypot(e.lk.x - at.x, e.lk.y - at.y) > 2) investigate(e, at, r >= 20);
  }
}
/** Called by sfx (js/16-audio.js) for sounds a party member makes. */
function stealthSound(id, at) {
  if (!at || at.team !== 'party' || !stealthOn()) return;
  const table = STEALTH().noise || {},
    key = Object.keys(table).find(k => id === k || (k.endsWith('_') && id.startsWith(k)));
  if (key) stealthNoise(at, table[key]);
}
let noiseT = 0;
/** Footsteps of the one you control: running carries, crouching barely does. */
function updateStealthNoise(dt) {
  if (!stealthOn() || (noiseT -= dt) > 0) return;
  noiseT = 0.3;
  const sp = Math.hypot(ctrl.vx || 0, ctrl.vy || 0),
    S = STEALTH().steps || {};
  if (sp < 0.4) return;
  stealthNoise(ctrl, ctrl.crouch ? S.crouch || 0.8 : ctrl.sprint || ctrl.sliding ? S.run || 7 : S.walk || 3);
}
/** Walk e toward p. True once it is there (or there is no way). */
function stealthWalk(e, p, sp) {
  if (Math.hypot(p.x - e.x, p.y - e.y) < 0.8) return true;
  if (!e.path) {
    const tx = Math.floor(p.x),
      ty = Math.floor(p.y);
    e.path = findPath(e.x, e.y, p.x, p.y, (x, y) => Math.abs(x - tx) + Math.abs(y - ty) < 2) || [];
    e.step = 0;
  }
  const n = e.path[e.step];
  if (!n) return true;
  const d = Math.hypot(n.x - e.x, n.y - e.y);
  // wide enough that two walking the same path don't hold each other off a waypoint
  if (d < 0.45) {
    e.step++;
    return false;
  }
  e.face = Math.atan2(n.y - e.y, n.x - e.x);
  moveBody(e, ((n.x - e.x) / d) * sp, ((n.y - e.y) / d) * sp);
  return false;
}
/** One frame of a posted enemy. True when it is not fighting, so updateEnemy has nothing more to do. */
function stealthThink(e, dt) {
  if (e.st === 'stun') return false;
  const S = STEALTH();
  // running from the catapult stone (js/57-opening.js): it looks at nothing until it gets where it is going
  if (e.flee && !e.aggro) {
    e.fleeT -= dt;
    if (stealthWalk(e, e.flee, e.b.speed * (e.slowT > 0 ? 0.5 : 1) * waterMul(e) * dt) || e.fleeT <= 0) {
      const face = Math.atan2(story.venture.y - e.y, story.venture.x - e.x); // back toward the noise
      e.post = { x: e.x, y: e.y, face };
      e.face = face;
      e.watch = 'post';
      e.flee = e.path = null;
    }
    return true;
  }
  e.flee = null;
  let seen = null,
    best = -1;
  for (const p of party) {
    if (p.hp <= 0) continue;
    const k = detect(e, p);
    if (k !== null && k > best) {
      best = k;
      seen = p;
    }
  }
  if (e.aggro) {
    if (e.watch !== 'fight') alarm(e, seen || e.lk || ctrl); // hit, or sprung on you
    if (seen) {
      e.lk = { x: seen.x, y: seen.y };
      e.lostT = 0;
      return false;
    }
    if ((e.lostT = (e.lostT || 0) + dt) < (S.loseAfter || 1)) return false;
    // lost you: on to where you were last seen
    e.aggro = false;
    e.aware = 0.7;
    e.st = 'chase';
    e.blocking = false;
    e.anim = null;
    investigate(e, e.lk, true);
  } else if (seen) {
    e.aware += dt * (S.notice || 1) * (0.45 + 2.2 * best * best) * (e.watch === 'post' ? 1 : 1.8);
    if (e.aware >= 1) {
      alarm(e, seen);
      return false;
    }
    if (e.aware > 0.35) {
      investigate(e, seen, false);
      e.face = Math.atan2(seen.y - e.y, seen.x - e.x);
    }
  } else if (e.watch === 'post') e.aware = Math.max(0, e.aware - dt * 0.3);
  const sp = e.b.speed * (e.urgent ? 0.95 : 0.55) * (e.slowT > 0 ? 0.5 : 1) * waterMul(e) * dt;
  if (e.watch === 'go') {
    if (stealthWalk(e, e.lk, sp)) {
      e.watch = 'look';
      e.lookT = S.searchSeconds || 6;
      e.lookFace = e.face;
    }
  } else if (e.watch === 'look') {
    e.lookT -= dt;
    e.face = e.lookFace + Math.sin(e.lookT * 1.7) * 2.2;
    if (e.lookT <= 0) {
      e.watch = 'back';
      e.urgent = false;
      e.path = null;
    }
  } else if (e.watch === 'back') {
    if (stealthWalk(e, e.post, sp)) {
      e.watch = 'post';
      e.aware = 0;
      e.face = e.post.face;
    }
  } else if (!e.asleep && !seen) e.face = e.post.face + Math.sin(time * 0.6 + e.post.x * 3) * 0.9;
  return true;
}
/** Sneaking: what each posted enemy can see (while you crouch), and where they think you are. */
function drawStealth() {
  if (!stealthOn() || !ctrl || dialogue) return;
  const S = STEALTH(),
    half = ((S.coneDegrees || 120) * Math.PI) / 360;
  let last = null;
  for (const e of ents) {
    if (!e.post || e.hp <= 0) continue;
    if (!e.aggro && e.watch === 'go' && e.urgent) last = e.lk;
    if (!ctrl.crouch || e.aggro || e.asleep || !vis[Math.floor(e.y) * MW + Math.floor(e.x)]) continue;
    const range = (S.sight || 10) * (S.crouchSight || 0.55),
      pts = [toScreenZ(e.x, e.y, e.z || 0)];
    for (let i = 0; i <= 8; i++) {
      const a = e.face - half + (i / 8) * half * 2;
      pts.push(toScreenZ(e.x + Math.cos(a) * range, e.y + Math.sin(a) * range, e.z || 0));
    }
    ctx.fillStyle = e.aware > 0.05 ? 'rgba(227,194,106,.16)' : 'rgba(240,237,228,.08)';
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
  if (last) {
    groundRing(last.x, last.y, elevAt(Math.floor(last.x), Math.floor(last.y)), 0.55, '#e3c26a');
    label(last.x, last.y, 24 * ZS, 'THEY LOOK HERE', '#e3c26a');
  }
}
/** Over an enemy's head: asleep, noticing you (filling) or onto you. */
function drawAwareness(e, x, y) {
  if (!e.post || !stealthOn()) return;
  ctx.textAlign = 'center';
  ctx.font = uiText(15, true);
  if (e.aggro) {
    if (e.st !== 'wind') {
      ctx.fillStyle = '#e14b4b';
      ctx.fillText('!', x, y - 4);
    }
  } else if (e.asleep) {
    ctx.fillStyle = '#9fb0c8';
    ctx.fillText('z z', x, y - 4);
  } else if (e.aware > 0.05 || e.watch !== 'post') {
    ctx.fillStyle = '#e3c26a';
    ctx.fillText('?', x, y - 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 12, y - 2, 24, 4);
    ctx.fillStyle = '#e3c26a';
    ctx.fillRect(x - 11, y - 1, 22 * clamp(e.aware, 0, 1), 2);
  }
}
