// Co-op: levels, points and class paths. The host runs every path skill and ability (js/44-paths.js) and keeps
// everyone's levels. Snapshots carry what guests need to see them: zones, traps, marks, cooldowns and bursts. A guest
// who spends a point asks the host for it.

const mpIsGuest = () => MP.running && MP.role === 'guest';
/** What a member has learned, sent when it changes (and now and then, for late arrivals). */
const MP_PROGRESS =
  'level xp points pathPts treePts ranks known tree abilities pathSk pathPick knightSk rangerSk activeAbility maxhp mul add c'.split(
    ' '
  );
let mpProgressSent = '';
let mpProgressIn = 0;

function packSpellCd(m) {
  const out = {};
  let any = false;
  if (m && m.spellCd)
    for (const id in m.spellCd)
      if (m.spellCd[id] > 0.05) {
        out[id] = +m.spellCd[id].toFixed(1);
        any = true;
      }
  if (m && m.prayerCd > 0.05) {
    out._prayer = +m.prayerCd.toFixed(1);
    any = true;
  }
  return any ? out : null;
}

function packPaths() {
  const out = /** @type {any} */ ({
    m: party.map(m => {
      const id = pathCapstone(m);
      return [pathGlow(m), id ? +(m.abilityCd[id] || 0).toFixed(1) : 0, packSpellCd(m)];
    }),
  });
  if (MP.pathFx.length) out.fx = MP.pathFx.splice(0);
  if (spellZones.length) out.zones = spellZones.map(z => [z.x, z.y, z.r, +z.t.toFixed(2), z.el]);
  if (tornadoes.length) out.tornadoes = packTornadoes();
  if (tidalWaves.length) out.waves = packTidalWaves();
  if (shockTraps.length) out.traps = shockTraps.map(t => [t.x, t.y, t.armT > 0 ? 1 : 0]);
  const marks = ents.slice(0, MP_SNAP_ZOMBIE_CAP).map(pathMarks);
  if (marks.some(Boolean)) out.marks = marks;
  const know = party.map(m => pickKeys(m, MP_PROGRESS)),
    text = JSON.stringify(know);
  if (text !== mpProgressSent || --mpProgressIn <= 0) {
    mpProgressSent = text;
    mpProgressIn = MP_SNAP_HZ * 2;
    out.know = JSON.parse(text);
  }
  return out;
}
function applyPaths(s) {
  if (!s) return;
  party.forEach((m, i) => {
    const know = s.know && s.know[i];
    if (know) Object.assign(m, know);
    const [glow, cd, scd] = s.m[i] || [0, 0, null],
      id = pathCapstone(m);
    m.pathGlow = glow;
    if (id) m.abilityCd[id] = cd;
    m.spellCd = {};
    m.prayerCd = 0;
    if (scd && typeof scd === 'object') {
      for (const k in scd) {
        if (k === '_prayer') m.prayerCd = scd[k] || 0;
        else if (scd[k] > 0) m.spellCd[k] = scd[k];
      }
    }
  });
  spellZones = (s.zones || []).map(([x, y, r, t, el]) => ({ x, y, r, t, dur: t, tick: 0, el, s: {}, src: null }));
  applyTornadoes(s.tornadoes);
  applyTidalWaves(s.waves);
  shockTraps = (s.traps || []).map(([x, y, arming]) => ({ x, y, armT: arming, t: 1, by: null }));
  ents.forEach((e, i) => (e.pathMark = (s.marks && s.marks[i]) || 0));
  for (const f of s.fx || []) fx.push(f);
}
/** A guest's wish to spend a point or move an ability. Returns true when it was sent to the host. */
function mpAskSpend(kind, id) {
  if (!mpIsGuest() || !MP.transport) return false;
  MP.transport.send('host', { t: 'spend', kind, id });
  return true;
}
/** The host's side: the same checks as for anyone else. */
function mpSpend(peerId, msg) {
  const m = party[MP.slotOfPeer.get(peerId) ?? -1];
  if (m && ['perk', 'general', 'skill', 'spell', 'equip'].includes(msg.kind)) spendPoint(m, msg.kind, msg.id);
}
