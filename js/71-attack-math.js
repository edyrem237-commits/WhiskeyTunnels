// Attack catalogue math for the Codex. Shared with tools/smoke/class-rebalance.js and tools/build-attack-data.js.
// Base values only: no perks, path passives, mastery or focus items. Rage is listed separately, not baked in.
// Classes in CLASSES_OFF are omitted. Write "unknown" rather than guess.

/** Classes out of the catalogue (must match js/01-config.js). */
var ATTACK_CLASSES_OFF = ['darkpriest'];
/** Extra subclasses beyond `classes.<id>.alternate` (must match js/03-party.js). */
var ATTACK_CLASS_EXTRA = {
  ranger: {
    mage_musketeer: {
      name: 'Mage Musketeer',
      items: 'musket, bandage x3, runegun_coat',
      aiDist: 'far',
    },
  },
  engineer: {
    glyph_engineer: {
      name: 'Glyph Engineer',
      items: 'eng_hammer, glyph_eng_coat',
      hp: 75,
      meleeDamage: 0.65,
      meleeSpeed: 0.88,
      blockCost: 1.05,
      aiDist: 'far',
    },
  },
};

/** Dummy layout presets live in `data/defaults.json` (`codex.dummyPresets`). Attacker at (0,0) facing +x. */

/** Every symbol used in Codex formulas. */
var ATTACK_LEGEND = {
  D_w: 'Weapon stored damage (`items.<id>.damage`).',
  M_d: 'Class or subclass melee damage (`classes.<id>.meleeDamage`, plus subclass overlay).',
  M_s: 'Class or subclass melee speed (`meleeSpeed`).',
  W_s: 'Weapon speed (`items.<id>.speed`).',
  S_d: 'Combo step damage share (`sword.styles.<id>.steps[i].damage`).',
  S_w: 'Combo step wind-up multiplier (`steps[i].wind`).',
  S_k: 'Combo step strike multiplier (`steps[i].strike`).',
  S_r: 'Combo step recovery multiplier (`steps[i].recover`).',
  W_u: 'Global melee wind-up (`sword.windup`).',
  W_r: 'Global melee recovery (`sword.recover`).',
  F: 'Opening-step wind-up (`sword.firstStrikeWind`, step 0 only).',
  Ft: 'Level 5 Follow-through (knight, barbarian, carpenter): a landed strike makes the next wind-up × `levels.spike.followWindup` (0.1) if it starts within `followWindow` (0.4 s). Dummy DPS for those classes is the mash with hits landing.',
  Qn: 'Level 5 Quick Nock (ranger bows): a hit grants one instant full-draw shot with no reload for `quickNockTime` (1.5 s). Dummy DPS counts that extra shot per cycle.',
  L: 'Combo link: the next step may cut this share of recovery (`style.link`).',
  H: 'Hit-stop credited in chained DPS (`steps[i].hitStop * 0.8`), matching class-rebalance.',
  sp: 'Swing speed: M_s × W_s. Full stamina (velocity 1). No Rage, Dual Wield, or perks.',
  t_i: 'Step time: (W_u / sp) × S_w × (F if first) + (0.13 / √sp) × S_k + (W_r / sp) × S_r × L + H.',
  d_i: 'Step stored damage: D_w × M_d × S_d.',
  k: 'Pierce keep (`sword.pierce.keep`). After `fullCleave` full-damage hits, later targets take k^n, min `sword.pierce.min`.',
  P: 'Level multiplier. Campaign / Waves: power-tier curve (`scaling.powerTiers.curve`). Dungeons: 1.44^(level−1).',
  B: 'On-screen scale (`scaling.base`, 0.25). Shown number = stored × B × P(level).',
  R: 'Rage stacks (0–5). Not in base numbers. Each stack: +5% weapon damage, +3% attack speed, +2% move speed for 6 s.',
};

/**
 * Build the catalogue math against a `defaults.json` object.
 * @param {any} D
 * @param {{ extra?: any, skills?: any, classesOff?: string[] }} [opts]
 */
function attackMathFrom(D, opts) {
  opts = opts || {};
  const extra = opts.extra || ATTACK_CLASS_EXTRA;
  const off = opts.classesOff || ATTACK_CLASSES_OFF;
  const skills = opts.skills || (typeof WT_SKILLS_DEFAULT !== 'undefined' ? WT_SKILLS_DEFAULT : null);
  const SW = D.sword || {};
  const SC = D.scaling || {};
  const PT = SC.powerTiers || { from: [1, 8, 15], curve: [[1, 1]] };
  const LV = D.levels || {};
  const WV = D.waves || {};
  const SP = D.spells || {};
  const GL = D.glyphs || {};
  const EN = D.enemies || {};
  const IT = D.items || {};
  const UN = D.unarmed || { damage: 7, speed: 1.1, reach: 0.9, staminaCost: 6 };
  const AB = D.abilities || {};
  const PSK = D.pathSkills || {};
  const KS = D.knightSkills || {};
  const RS = D.rangerSkills || {};
  const ML = D.musketLoad || {};
  const bard = D.bard || {};
  const spike = LV.spike || {};
  const dummyR = (EN.zombie && EN.zombie.size) || 0.27;
  const UNKNOWN = 'unknown';

  // Code-side tunables that live outside defaults.json. Cited, not guessed.
  const BAYONET = {
    meleeTime: 0.45,
    meleeCd: 0.7,
    damage: 0.16,
    reachBonus: 0.6,
    staCost: 8,
  };
  const BOW_DRAW = { fullDraw: 0.55 };
  const RUNES = {
    max: 3,
    time: 5,
    explode: { share: 0.75, radius: 2, more: 0.5 },
    pierce: { through: 3 },
    volley: { balls: 5, more: 2, share: [0.4, 0.36, 0.34], through: 2 },
  };
  const PATH_FLAT = {
    forcePulse: 1,
    outbreak: 1,
    harvest: 1,
    crescendo: 1,
    shockTrap: 1,
  };
  const PATH_SWING = { deathBlow: 1, groundStomp: 1, barrage: 1 };
  const PATH_NONE = {
    prismaticCast: 1,
    slowField: 1,
    distantRevival: 1,
    sanctuary: 1,
    closingWord: 1,
    rallyingRoar: 1,
    holdFast: 1,
    sleepSong: 1,
    grandEncore: 1,
  };
  // Party radius and dash contact from js/03-party.js / js/44-abilities.js (cited, not guessed).
  const PARTY_R = 0.3;
  const CHARGE_CONTACT = 0.35;

  function levelPowerDungeon(level) {
    return Math.pow(SC.perLevel || 1.44, level - 1);
  }
  function levelPowerTiered(level) {
    const c = PT.curve || [[1, 1]];
    const [top, most] = c[c.length - 1];
    if (level > top) {
      const endless = ((WV.tiers || {}).endless || {}).perLevel || 1.2;
      return most * Math.pow(endless, level - top);
    }
    let i = 1;
    while (i < c.length - 1 && level > c[i][0]) i++;
    const [l0, p0] = c[i - 1],
      [l1, p1] = c[i];
    return p0 * Math.pow(p1 / p0, (level - l0) / (l1 - l0));
  }
  const shownAt = (v, level, tiered) =>
    typeof v !== 'number' || !isFinite(v)
      ? UNKNOWN
      : v * (SC.base || 0.25) * (tiered ? levelPowerTiered(level) : levelPowerDungeon(level));
  const round = (v, n) => (typeof v !== 'number' || !isFinite(v) ? UNKNOWN : +v.toFixed(n == null ? 3 : n));
  const pierceShare = n =>
    Math.max((SW.pierce && SW.pierce.min) || 0.1, Math.pow((SW.pierce && SW.pierce.keep) || 0.5, n));

  function hasFollowThroughClass(m) {
    return !!(m && (m.cid === 'knight' || m.cid === 'barbarian' || m.id === 'carpenter'));
  }

  /**
   * Chained melee DPS. Same formula as tools/smoke/class-rebalance.js (full stamina, no Rage).
   * Pass `follow` for the level-5 Follow-through mash (hits landing).
   * @param {{ meleeDamage?: number, meleeSpeed?: number }} cls
   * @param {{ damage: number, speed: number }} w
   * @param {{ steps: any[], link?: number }} st
   * @param {boolean} [follow]
   */
  function chainDps(cls, w, st, follow) {
    const sp = (cls.meleeSpeed || 1) * w.speed;
    const followMul = spike.followWindup || 0.1;
    const window = spike.followWindow || 0.4;
    const parts = st.steps.map((s, i) => {
      const wind = (SW.windup / sp) * s.wind * (i === 0 ? SW.firstStrikeWind || 1 : 1);
      const strike = (0.13 / Math.sqrt(sp)) * s.strike;
      const rec = (SW.recover / sp) * s.recover;
      const hs = (s.hitStop || 0) * 0.8;
      return { wind, strike, rec, hs, dmg: w.damage * (cls.meleeDamage || 1) * s.damage };
    });
    const last = parts[parts.length - 1];
    const loopFollow = !!(follow && last && last.rec * (st.link || 0) + last.hs < window);
    let dmg = 0,
      t = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const wind = follow && (i > 0 || loopFollow) ? p.wind * followMul : p.wind;
      dmg += p.dmg;
      t += wind + p.strike + p.rec * (st.link || 0) + p.hs;
    }
    return { avgHit: dmg / st.steps.length, avgTime: t / st.steps.length, dps: dmg / t, totalDmg: dmg, totalTime: t };
  }

  function stepTimes(cls, w, st, i) {
    const s = st.steps[i];
    const sp = (cls.meleeSpeed || 1) * w.speed;
    const wind = (SW.windup / sp) * s.wind * (i === 0 ? SW.firstStrikeWind || 1 : 1);
    const strike = (0.13 / Math.sqrt(sp)) * s.strike;
    const rec = (SW.recover / sp) * s.recover;
    const hs = (s.hitStop || 0) * 0.8;
    const follow = spike.followWindup || 0.1;
    return {
      wind,
      strike,
      rec,
      hs,
      time: wind + strike + rec * (st.link || 0) + hs,
      timeFollow: wind * follow + strike + rec * (st.link || 0) + hs,
      timeToHit: wind + strike * (s.land || 0),
      damage: w.damage * (cls.meleeDamage || 1) * s.damage,
    };
  }

  function meleeStyleOf(w) {
    const shape = w.shape || 'fist';
    const styles = SW.styles || {};
    for (const id of Object.keys(styles)) {
      const s = styles[id];
      if (!s || !s.shapes || !s.shapes.includes(shape)) continue;
      if (s.twoHanded !== undefined && s.twoHanded !== !!w.twoHanded) continue;
      return { id, style: s };
    }
    return null;
  }

  function classOn(cid) {
    return !off.includes(cid);
  }

  function subclassStats(cid, sid) {
    const c = D.classes[cid];
    if (!c) return null;
    if (!sid || sid === cid) return Object.assign({ id: cid, cid, name: c.name }, c);
    if (sid === c.alternate) {
      return Object.assign(
        { id: sid, cid, name: (c.alternateStats || {}).name || sid, items: c.alternateItems },
        c,
        c.alternateStats || {}
      );
    }
    const more = extra[cid] && extra[cid][sid];
    if (!more) return null;
    const overlay = cid === 'engineer' && sid === 'glyph_engineer' ? c.glyphEngineerStats : null;
    return Object.assign({ id: sid, cid, name: more.name || sid }, c, more, overlay || {});
  }

  function subclassList() {
    const out = [];
    for (const cid of Object.keys(D.classes || {})) {
      if (!classOn(cid)) continue;
      const c = D.classes[cid];
      out.push(subclassStats(cid, cid));
      if (c.alternate) out.push(subclassStats(cid, c.alternate));
      const more = extra[cid];
      if (more) for (const sid of Object.keys(more)) out.push(subclassStats(cid, sid));
    }
    return out.filter(Boolean);
  }

  function weaponsFor(cid, sid) {
    const stats = subclassStats(cid, sid);
    const kit = String((stats && stats.items) || '')
      .split(',')
      .map(s => s.trim().split(' ')[0])
      .filter(id => IT[id] && IT[id].type === 'weapon');
    const out = [];
    for (const id of Object.keys(IT)) {
      const w = IT[id];
      if (!w || w.type !== 'weapon') continue;
      if (w.weaponClass === cid || w.weaponClass === sid) out.push(id);
      else if (kit.includes(id) && (w.weaponClass === 'sidearm' || w.weaponClass === cid)) out.push(id);
    }
    if (sid === 'bowman' || cid === 'knight')
      for (const id of Object.keys(IT)) if (IT[id].shape === 'crossbow' && !out.includes(id)) out.push(id);
    return [...new Set(out)];
  }

  function skillNode(cid, keyTail) {
    const tree = skills && skills.classes && skills.classes[cid] && skills.classes[cid].tree;
    if (!tree) return null;
    return (
      tree.nodes.find(
        n =>
          String(n.key || '')
            .split('.')
            .pop() === keyTail
      ) || null
    );
  }

  function isPrelimWave(w) {
    const n = (WV.prelim && WV.prelim.waves) || 0;
    return n > 0 && w <= n;
  }
  function waveScale(w) {
    const n = (WV.prelim && WV.prelim.waves) || 0;
    return n > 0 && w > n ? w - n : Math.max(1, w);
  }
  function waveStretch(s) {
    const T = WV.tiers || { rounds: 7 };
    const at = Math.max(0, s - 1);
    return { k: Math.floor(at / T.rounds), u: (at % T.rounds) / (T.rounds - 1) };
  }
  function tierHits(s) {
    const T = WV.tiers || {};
    const { k, u } = waveStretch(s);
    const pair = (T.hits || [])[k];
    if (pair) return pair[0] * Math.pow(pair[1] / pair[0], u);
    const end = T.endless || { hits: 9, hitsGrowth: 3 };
    return end.hits * Math.pow(end.hitsGrowth, k - (T.hits || []).length);
  }
  function waveHits(w) {
    return isPrelimWave(w) ? (WV.prelim && WV.prelim.hitsToKill) || 1 : tierHits(waveScale(w));
  }
  function zombieStoredHp(w) {
    return waveHits(Math.max(1, w)) * (WV.hitDamage || 20);
  }

  function hitsToKill(storedDmg, waves) {
    if (typeof storedDmg !== 'number' || !(storedDmg > 0)) return UNKNOWN;
    const out = {};
    for (const w of waves || [1, 10, 20]) out[w] = Math.ceil(zombieStoredHp(w) / storedDmg);
    return out;
  }

  function dummyPresetList() {
    return (D.codex && D.codex.dummyPresets) || [];
  }
  function dummyCountList() {
    return (D.codex && D.codex.dummyCounts) || [1, 5, 20];
  }
  function dummyHitsOn(pts, kind, spec) {
    const hits = [];
    spec = spec || {};
    if (kind === 'melee') {
      const reach = (spec.reach || 0) * (spec.dir === 'thrust' ? 1.2 : 1);
      const arc = spec.arc || (spec.dir === 'thrust' ? 0.45 : 1.15);
      const struck = pts
        .map((p, i) => {
          const dist = Math.hypot(p[0], p[1]) - dummyR;
          const ang = Math.abs(Math.atan2(p[1], p[0]));
          return dist <= reach && ang <= arc ? { i, dist, p } : null;
        })
        .filter(Boolean)
        .sort((a, b) => a.dist - b.dist);
      const maxT = spec.maxTargets > 0 ? spec.maxTargets : struck.length;
      const full = spec.fullCleave || 1;
      for (let i = 0; i < Math.min(maxT, struck.length); i++) {
        const share = i < full ? 1 : pierceShare(i - (full - 1));
        hits.push({ i: struck[i].i, share });
      }
    } else if (kind === 'line') {
      const range = spec.range || 10;
      const maxT = spec.maxTargets || 1;
      const pass = spec.pass || 1;
      const along = pts
        .map((p, i) => ({ i, x: p[0], y: p[1], dist: Math.hypot(p[0], p[1]) }))
        .filter(p => p.x > 0 && p.x <= range && Math.abs(p.y) <= 0.4 + dummyR)
        .sort((a, b) => a.x - b.x);
      for (let i = 0; i < Math.min(maxT, along.length); i++) hits.push({ i: along[i].i, share: pass });
    } else if (kind === 'lane') {
      const length = spec.range || 4.5;
      const half = spec.half != null ? spec.half : PARTY_R + CHARGE_CONTACT;
      const ox = spec.ox || 0;
      const oy = spec.oy || 0;
      pts.forEach((p, i) => {
        const x = p[0] - ox;
        const y = p[1] - oy;
        const closestX = Math.max(0, Math.min(length, x));
        if (Math.hypot(x - closestX, y) <= half + dummyR) hits.push({ i, share: 1 });
      });
    } else if (kind === 'tiles') {
      const centers = spec.centers || [[spec.ox || 0, spec.oy || 0]];
      const half = spec.half != null ? spec.half : 0.55;
      pts.forEach((p, i) => {
        for (const c of centers) {
          if (Math.hypot(p[0] - c[0], p[1] - c[1]) <= half + dummyR) {
            hits.push({ i, share: 1 });
            break;
          }
        }
      });
    } else if (kind === 'aoe') {
      const r = spec.radius || 0;
      const ox = spec.ox || 0;
      const oy = spec.oy || 0;
      pts.forEach((p, i) => {
        if (Math.hypot(p[0] - ox, p[1] - oy) <= r + dummyR) hits.push({ i, share: 1 });
      });
    } else if (kind === 'cone') {
      const range = spec.range || 6;
      const arc = ((spec.arc || 14) * Math.PI) / 180;
      const pen = spec.penetrate || spec.pierce || 99;
      const along = pts
        .map((p, i) => ({ i, dist: Math.hypot(p[0], p[1]), ang: Math.abs(Math.atan2(p[1], p[0])) }))
        .filter(p => p.dist <= range + dummyR && p.ang <= arc)
        .sort((a, b) => a.dist - b.dist);
      for (let i = 0; i < Math.min(pen, along.length); i++) hits.push({ i: along[i].i, share: 1 });
    }
    return hits;
  }
  function dummyHits(kind, spec) {
    const out = {};
    for (const p of dummyPresetList()) {
      out[p.id] = {};
      for (const n of dummyCountList())
        out[p.id][n] = dummyHitsOn((p.dummies && p.dummies[String(n)]) || [], kind, spec);
    }
    return out;
  }
  function packHits(perHit, cycle, hits, burstHits) {
    const totalShare = hits.reduce((s, h) => s + h.share, 0);
    const burstShare = burstHits ? Math.min(burstHits, hits.length) : hits.length;
    const burstDmg = hits.slice(0, burstShare).reduce((s, h) => s + perHit * h.share, 0);
    return {
      targets: hits.length,
      burst: cycle > 0 && typeof perHit === 'number' ? round(burstDmg / cycle) : UNKNOWN,
      sustained: cycle > 0 && typeof perHit === 'number' ? round((perHit * totalShare) / cycle) : UNKNOWN,
    };
  }
  /** DPS keyed by preset id, then dummy count (1 / 5 / 20). */
  function packDps(perHit, cycle, kind, spec, burstHits) {
    const dps = {};
    for (const p of dummyPresetList()) {
      dps[p.id] = {};
      for (const n of dummyCountList()) {
        const pts = (p.dummies && p.dummies[String(n)]) || [];
        dps[p.id][n] = packHits(perHit, cycle, dummyHitsOn(pts, kind, spec), burstHits);
      }
    }
    return dps;
  }
  function scaleDpsDuty(dps, duty) {
    if (!(duty < 1) || !dps) return dps;
    for (const pid of Object.keys(dps))
      for (const n of Object.keys(dps[pid]))
        if (typeof dps[pid][n].sustained === 'number') dps[pid][n].sustained = round(dps[pid][n].sustained * duty);
    return dps;
  }

  function shownBlock(stored, levels) {
    const out = {};
    for (const lv of levels) {
      out[lv] = {
        powerTier: round(shownAt(stored, lv, true), 1),
        dungeon: round(shownAt(stored, lv, false), 1),
      };
    }
    return out;
  }

  function manaDuty(cost, cycle, maxMana, regen, held) {
    if (held) {
      if (!(cost > 0)) return 1;
      if (regen >= cost) return 1;
      const pool = maxMana || 0;
      return Math.max(0, Math.min(1, (pool + regen * 60) / (cost * 60)));
    }
    if (!(cost > 0) || !(cycle > 0)) return 1;
    const perSec = cost / cycle;
    if (regen >= perSec) return 1;
    const casts = Math.min(60 / cycle, ((maxMana || 0) + regen * 60) / cost);
    return Math.max(0, Math.min(1, (casts * cycle) / 60));
  }

  function tagsFor(list) {
    return [...new Set(list.filter(Boolean))];
  }

  function addUnknown(list, why) {
    if (why && !list.includes(why)) list.push(why);
  }

  function snapshot(entry, storedDmg, cycle, dpsLayouts) {
    entry.stored = {
      damage: round(storedDmg),
      cycle: round(cycle),
      dps: cycle > 0 ? round(storedDmg / cycle) : UNKNOWN,
    };
    entry.shown = shownBlock(storedDmg, [1, 8, 15, 20]);
    entry.shownLevel =
      'On-screen numbers use stored × 0.25 × P(level). powerTier is Campaign / Waves; dungeon is 1.44^(level−1).';
    entry.dummyDps = dpsLayouts;
    entry.zombieHits = hitsToKill(storedDmg, [1, 10, 20]);
    return entry;
  }

  function buildCatalog() {
    const attacks = [];
    const members = subclassList();
    const levelsSpell = [1, 8, 15];

    // ----- Rage (separate; not an attack) -----
    const rage = AB.rage || { max: 5, time: 6, damage: 0.05, attackSpeed: 0.03, speed: 0.02 };
    const rageEntry = {
      id: 'rage',
      name: 'Rage',
      section: 'melee',
      kind: 'modifier',
      tags: ['rage', 'barbarian'],
      classes: ['barbarian'],
      subclasses: ['barbarian'],
      unlock: 'Barbarian. Each kill grants one stack.',
      cost: { kind: 'none' },
      damage: 'Each stack multiplies weapon damage by (1 + R × ' + rage.damage + '). Not included in base cards.',
      timing: { stacks: rage.max, duration: rage.time, attackSpeed: rage.attackSpeed, moveSpeed: rage.speed },
      reach: null,
      targets: null,
      control: null,
      support: null,
      formula:
        'damage′ = damage × (1 + R × 0.05); speed′ = speed × (1 + R × 0.03); move′ = move × (1 + R × 0.02); 0 ≤ R ≤ 5, timer 6 s resets per kill.',
      unknown: [],
      dummyDps: null,
      zombieHits: null,
      stored: null,
      shown: null,
    };

    // ----- Melee weapons × combo steps -----
    for (const m of members) {
      const wids = weaponsFor(m.cid, m.id);
      for (const wid of wids) {
        const w = IT[wid];
        if (!w) continue;
        if (w.range && (w.shape === 'bow' || w.shape === 'musket' || w.shape === 'crossbow')) continue;
        const ms = meleeStyleOf(w);
        if (!ms) continue;
        const st = ms.style;
        const follow = hasFollowThroughClass(m);
        const chain = chainDps(m, w, st, follow);
        for (let i = 0; i < st.steps.length; i++) {
          const s = st.steps[i];
          const t = stepTimes(m, w, st, i);
          const reach = w.reach * s.reach;
          const maxT = s.maxTargets ?? st.maxTargets ?? 0;
          const full = s.fullCleave ?? st.fullCleave ?? 1;
          const meleeSpec = {
            reach,
            dir: s.dir,
            arc: s.arc,
            maxTargets: maxT,
            fullCleave: full,
          };
          const unknown = [];
          const dps = packDps(t.damage, chain.totalTime / st.steps.length, 'melee', meleeSpec);
          // Per-step card uses that step's damage; dummy DPS uses the string cadence so a mash of the style is comparable.
          const comboSpec = {
            reach: w.reach * st.steps[0].reach,
            dir: st.steps[0].dir,
            arc: st.steps[0].arc,
            maxTargets: st.maxTargets || 0,
            fullCleave: st.fullCleave || 1,
          };
          const comboDps = packDps(chain.totalDmg / st.steps.length, chain.avgTime, 'melee', comboSpec);
          const entry = {
            id: 'melee:' + m.id + ':' + wid + ':step' + i,
            name: w.name + ' · ' + ms.id + ' hit ' + (i + 1),
            section: 'melee',
            kind: 'combo',
            tags: tagsFor([
              'melee',
              ms.id,
              s.dir,
              i === st.steps.length - 1 ? 'finisher' : '',
              ms.id === 'mace' || ms.id === 'hammer' ? 'bash' : '',
              w.twoHanded ? 'twoHanded' : 'oneHanded',
              'tier' + (w.tier || 1),
            ]),
            classes: [m.cid],
            subclasses: [m.id],
            weapon: { id: wid, name: w.name, tier: w.tier || 1, shape: w.shape, twoHanded: !!w.twoHanded },
            style: ms.id,
            step: i,
            unlock: 'Weapon ladder for ' + m.name + (w.tier > 1 ? ', tier ' + w.tier : ', starting kit or loot'),
            cost: {
              kind: 'stamina',
              amount: w.staminaCost,
              note: 'Share of own maximum; data points are for a pool of ' + (SC.staminaReference || 143) + '.',
            },
            timing: {
              wind: round(t.wind),
              windFollow: round(t.timeFollow - t.strike - t.rec * (st.link || 0) - t.hs),
              strike: round(t.strike),
              recover: round(t.rec),
              hitStop: s.hitStop || 0,
              cycle: round(t.time),
              comboTime: round(chain.totalTime),
              followWindow: follow ? spike.followWindow || 0.4 : 0,
              followWindup: follow ? spike.followWindup || 0.1 : 1,
              reset: st.reset,
              link: st.link,
            },
            reach: round(reach * (s.dir === 'thrust' ? 1.2 : 1)),
            arc: s.arc,
            targets: {
              max: maxT || UNKNOWN,
              fullCleave: full,
              pierceKeep: (SW.pierce && SW.pierce.keep) || 0.5,
              pierceMin: (SW.pierce && SW.pierce.min) || 0.1,
            },
            control: { knockback: s.knockback || 0, stun: 0 },
            support: null,
            formula: follow
              ? 'd_i = D_w × M_d × S_d; t_i as melee; chained dummy DPS uses Follow-through (Ft) on the mash with hits landing'
              : 'd_i = D_w × M_d × S_d; t_i = (W_u / sp) × S_w × F₀ + (0.13 / √sp) × S_k + (W_r / sp) × S_r × L + H',
            unknown,
            comboDps,
          };
          snapshot(entry, t.damage, t.time, dps);
          attacks.push(entry);
        }
      }
    }

    // Unarmed fists, every enabled class
    const fists = SW.styles && SW.styles.fists;
    if (fists) {
      for (const m of members) {
        const w = Object.assign({ name: 'Unarmed', shape: 'fist', tier: 1, twoHanded: false }, UN);
        const follow = hasFollowThroughClass(m);
        const chain = chainDps(m, w, fists, follow);
        for (let i = 0; i < fists.steps.length; i++) {
          const s = fists.steps[i];
          const t = stepTimes(m, w, fists, i);
          const fistSpec = {
            reach: w.reach * s.reach,
            dir: s.dir,
            arc: s.arc,
            maxTargets: s.maxTargets ?? fists.maxTargets ?? 0,
            fullCleave: s.fullCleave ?? fists.fullCleave ?? 1,
          };
          const entry = {
            id: 'melee:' + m.id + ':unarmed:step' + i,
            name: 'Unarmed · fists hit ' + (i + 1),
            section: 'melee',
            kind: 'combo',
            tags: tagsFor(['melee', 'fists', s.dir, i === fists.steps.length - 1 ? 'finisher' : '', 'unarmed']),
            classes: [m.cid],
            subclasses: [m.id],
            weapon: { id: 'unarmed', name: 'Unarmed', tier: 1, shape: 'fist', twoHanded: false },
            style: 'fists',
            step: i,
            unlock: 'No weapon in hand',
            cost: { kind: 'stamina', amount: w.staminaCost },
            timing: {
              wind: round(t.wind),
              strike: round(t.strike),
              recover: round(t.rec),
              cycle: round(t.time),
              comboTime: round(chain.totalTime),
              followWindow: follow ? spike.followWindow || 0.4 : 0,
              followWindup: follow ? spike.followWindup || 0.1 : 1,
            },
            reach: round(w.reach * s.reach * (s.dir === 'thrust' ? 1.2 : 1)),
            arc: s.arc,
            targets: { max: s.maxTargets ?? fists.maxTargets ?? 0, fullCleave: s.fullCleave ?? fists.fullCleave ?? 1 },
            control: { knockback: s.knockback || 0 },
            support: null,
            formula: follow
              ? 'd_i = D_unarmed × M_d × S_d; chained dummy DPS uses Follow-through (Ft) on the mash with hits landing'
              : 'd_i = D_unarmed × M_d × S_d; same t_i as melee',
            unknown: [],
          };
          snapshot(entry, t.damage, t.time, packDps(t.damage, chain.totalTime / fists.steps.length, 'melee', fistSpec));
          attacks.push(entry);
        }
      }
    }

    // ----- Ranged weapons -----
    for (const m of members) {
      const wids = weaponsFor(m.cid, m.id);
      for (const wid of wids) {
        const w = IT[wid];
        if (!w || !w.range) continue;
        const shape = w.shape;
        if (shape !== 'bow' && shape !== 'musket' && shape !== 'crossbow') continue;
        const unknown = [];
        let cycle, dmg, kind, maxT, draw, reload;
        if (shape === 'bow') {
          draw = BOW_DRAW.fullDraw;
          reload = (w.reload || 1) / (w.speed || 1);
          cycle = draw + reload;
          dmg = w.damage; // full-draw power 1.0; no class meleeDamage
          kind = 'line';
          maxT = w.maxTargets || 1;
        } else if (shape === 'crossbow') {
          draw = 0;
          const baseReload = w.reload || 2.6;
          reload = baseReload;
          cycle = reload;
          dmg = w.damage;
          kind = 'line';
          maxT = w.maxTargets || 2;
        } else {
          draw = 0;
          reload = w.reload; // AI / companion timer (js/27-musket.js musketAutoReload)
          cycle = reload;
          dmg = w.damage;
          kind = 'line';
          maxT = Math.min(w.maxTargets || 1, ML.maxTargets || 3);
        }
        const shotSpec = { range: w.range, maxTargets: maxT };
        const opening = shape === 'musket' ? 1 + (ML.openingShot || 0) : 1;
        const nockShots = shape === 'bow' && m.cid === 'ranger' ? 2 : 1;
        const dps = packDps(dmg, cycle, kind, shotSpec);
        if (nockShots > 1 && cycle > 0) {
          for (const pid of Object.keys(dps))
            for (const n of Object.keys(dps[pid])) {
              if (typeof dps[pid][n].burst === 'number') dps[pid][n].burst = round(dps[pid][n].burst * nockShots);
              if (typeof dps[pid][n].sustained === 'number')
                dps[pid][n].sustained = round(dps[pid][n].sustained * nockShots);
            }
        }
        if (opening !== 1 && cycle > 0) {
          const extra = ((opening - 1) * dmg) / cycle;
          for (const pid of Object.keys(dps))
            for (const n of Object.keys(dps[pid]))
              if (typeof dps[pid][n].burst === 'number') dps[pid][n].burst = round(dps[pid][n].burst + extra);
        }
        const entry = {
          id: 'ranged:' + m.id + ':' + wid,
          name: w.name,
          section: 'ranged',
          kind: shape,
          tags: tagsFor(['ranged', shape, 'tier' + (w.tier || 1), m.id === 'mage_musketeer' ? 'runes' : '']),
          classes: [m.cid],
          subclasses: [m.id],
          weapon: { id: wid, name: w.name, tier: w.tier || 1, shape, twoHanded: !!w.twoHanded },
          unlock: 'Weapon ladder for ' + m.name + ', tier ' + (w.tier || 1),
          cost: {
            kind: 'stamina',
            amount: w.staminaCost || 0,
            note: shape === 'musket' ? 'Shots cost no stamina; reload steps cost musketLoad.stepStamina.' : '',
          },
          timing: {
            draw: shape === 'bow' ? draw : 0,
            charge: 0,
            reload: round(reload),
            cycle: round(cycle),
            projectileSpeed: w.projectileSpeed || 40,
            quickNockTime: shape === 'bow' && m.cid === 'ranger' ? spike.quickNockTime || 1.5 : 0,
            playerPerfectReload:
              shape === 'musket'
                ? round(
                    ML.panTime +
                      ((ML.cockTime + ML.barrelTime + ML.ramTime + ML.fullCockTime + ML.transition * 3) * w.reload) /
                        (ML.baseReload || 7),
                    2
                  )
                : shape === 'crossbow'
                  ? round(reload)
                  : 0,
          },
          reach: w.range,
          arc: null,
          targets: { max: maxT, pierce: Math.max(0, maxT - 1), falloff: 'none (projectiles)' },
          control: { knockback: shape === 'crossbow' ? 'shove' : 0 },
          support: null,
          formula:
            shape === 'bow'
              ? m.cid === 'ranger'
                ? 'damage = D_w × drawPower (1 at full draw 0.55 s); cycle = fullDraw + reload / W_s; dummy DPS counts one Quick Nock extra shot per cycle (Qn)'
                : 'damage = D_w × drawPower (1 at full draw 0.55 s); cycle = fullDraw + reload / W_s'
              : shape === 'musket'
                ? 'damage = D_w, first unhurt target × (1 + openingShot); cycle = item reload (AI / companion musketAutoReload); playerPerfectReload is musketLoadTime'
                : 'damage = D_w; cycle = item reload (companion / AI span target, same timer the player latch uses)',
          unknown,
          spike:
            m.cid === 'ranger' && shape === 'musket'
              ? { at: 5, reload: spike.musketReload, pierce: '+' + (spike.musketPierce || 1) }
              : m.cid === 'knight' && shape === 'crossbow'
                ? { at: 5, reload: spike.crossbowReload }
                : null,
        };
        snapshot(entry, dmg, cycle, dps);
        attacks.push(entry);

        if (shape === 'musket') {
          const bdmg = w.damage * BAYONET.damage;
          const bcycle = BAYONET.meleeCd;
          const bayonetSpec = {
            reach: (w.reach || 1.65) + BAYONET.reachBonus,
            dir: 'thrust',
            arc: 0.45,
            maxTargets: 1,
            fullCleave: 1,
          };
          const b = {
            id: 'bayonet:' + m.id + ':' + wid,
            name: w.name + ' · Bayonet',
            section: 'melee',
            kind: 'bayonet',
            tags: ['melee', 'bayonet', 'thrust', 'tier' + (w.tier || 1)],
            classes: [m.cid],
            subclasses: [m.id],
            weapon: { id: wid, name: w.name, tier: w.tier || 1, shape: 'musket' },
            unlock: 'Fix bayonet (V) on a musket',
            cost: { kind: 'stamina', amount: BAYONET.staCost },
            timing: { strike: BAYONET.meleeTime, cycle: BAYONET.meleeCd, draw: 0, reload: 0 },
            reach: round((w.reach || 1.65) + BAYONET.reachBonus),
            arc: 0.45,
            targets: { max: 1, fullCleave: 1 },
            control: { knockback: 0 },
            support: null,
            formula: 'damage = D_w × 0.16; cycle = 0.7 s (BAYONET in js/07-combat.js)',
            unknown: [],
          };
          snapshot(b, bdmg, bcycle, packDps(bdmg, bcycle, 'melee', bayonetSpec));
          attacks.push(b);
        }
      }
    }

    // ----- Mage Musketeer runes -----
    const musketeer = members.find(m => m.id === 'mage_musketeer');
    if (musketeer) {
      const musket = IT.musket;
      if (musket) {
        const base = musket.damage;
        const runeAtks = [
          {
            id: 'rune:explode',
            name: 'Explosive rune',
            tags: ['rune', 'magic', 'explode'],
            damage: base * RUNES.explode.share,
            radius: RUNES.explode.radius,
            note: 'Per rune on the ball. Further runes add 0.5 tiles of radius. Each enemy is hurt once per ball.',
            formula: 'burst = D_w × 0.75 per rune, radius 2 + 0.5 × (n−1)',
          },
          {
            id: 'rune:pierce',
            name: 'Piercing rune',
            tags: ['rune', 'pierce'],
            damage: base,
            extra: RUNES.pierce.through,
            note: '+3 targets per rune, through zombie plate.',
            formula: 'maxTargets′ = maxTargets + 3 × n',
          },
          {
            id: 'rune:volley',
            name: 'Volley rune',
            tags: ['rune', 'volley'],
            damage: base * RUNES.volley.share[0],
            balls: RUNES.volley.balls,
            note: '5 balls at 40% damage, +2 balls per further rune. Setup 5 s per rune.',
            formula: 'balls = 5 + 2 × (n−1); each D_w × 0.40 (first rune share)',
          },
        ];
        for (const r of runeAtks) {
          const runeKind = r.id === 'rune:explode' ? 'aoe' : 'line';
          const runeSpec =
            r.id === 'rune:explode'
              ? { radius: r.radius }
              : { range: musket.range, maxTargets: (musket.maxTargets || 3) + (r.extra || 0) };
          const cycle = (musket.reload || 7) + RUNES.time;
          const entry = {
            id: r.id,
            name: r.name,
            section: 'ranged',
            kind: 'rune',
            tags: r.tags,
            classes: ['ranger'],
            subclasses: ['mage_musketeer'],
            unlock: 'Mage Musketeer. Inscribe on a loaded musket (R / G / X), up to 3 runes, 5 s each.',
            cost: { kind: 'time', amount: RUNES.time, note: 'On top of the reload. Crouched 4 s.' },
            timing: { charge: RUNES.time, reload: musket.reload, cycle: round(cycle) },
            reach: r.radius || musket.range,
            targets: { max: r.balls || musket.maxTargets, note: r.note },
            control: r.id === 'rune:explode' ? { knockback: 'throws off their feet' } : null,
            support: null,
            formula:
              r.formula +
              '; mixes stack from js/27-runes.js (explode radius 2+0.5×(n−1) share 0.75n, pierce +3×n, volley 5+2×(n−1) balls)',
            unknown: [],
            weapon: { id: 'musket', name: musket.name, tier: 1, shape: 'musket' },
          };
          snapshot(entry, r.damage, cycle, packDps(r.damage, cycle, runeKind, runeSpec));
          attacks.push(entry);
        }
      }
    }

    // ----- Thrown -----
    const throwAxe = AB.throwingAxe;
    if (throwAxe) {
      const carp = members.find(m => m.id === 'carpenter');
      const axe = IT.one_handed_axe;
      if (carp && axe) {
        const dmg = axe.damage * (carp.meleeDamage || 1) * throwAxe.damage;
        const cycle = throwAxe.cooldown;
        const entry = {
          id: 'thrown:throwingAxe',
          name: 'Throwing Axe',
          section: 'ranged',
          kind: 'thrown',
          tags: ['ranged', 'thrown', 'axe'],
          classes: ['engineer'],
          subclasses: ['carpenter'],
          unlock: 'Carpenter class ability (E). Needs an axe.',
          cost: { kind: 'cooldown', amount: throwAxe.cooldown },
          timing: { cycle: throwAxe.cooldown, speed: throwAxe.speed },
          reach: throwAxe.range,
          targets: { max: 'all on path, both passes', note: 'Hit set clears on return; same damage each way.' },
          control: null,
          support: null,
          formula:
            'damage = D_w × M_d × 0.8 each pass; hit set clears on return so the same dummy is hit twice (js/44-abilities.js updateAxe)',
          unknown: [],
        };
        snapshot(entry, dmg, cycle, packDps(dmg, cycle, 'line', { range: throwAxe.range, maxTargets: 99, pass: 2 }));
        attacks.push(entry);
      }
    }

    // ----- Class abilities -----
    function abilityEntry(id, name, spec) {
      const unknown = spec.unknown ? spec.unknown.slice() : [];
      const entry = {
        id: 'ability:' + id,
        name,
        section: spec.section || 'melee',
        kind: 'ability',
        tags: spec.tags || ['ability'],
        classes: spec.classes,
        subclasses: spec.subclasses,
        unlock: spec.unlock,
        cost: spec.cost,
        timing: spec.timing,
        reach: spec.reach,
        arc: spec.arc,
        targets: spec.targets,
        control: spec.control || null,
        support: spec.support || null,
        formula: spec.formula,
        unknown,
        weapon: spec.weapon || null,
      };
      const dummyDmg = spec.dummyDamage != null ? spec.dummyDamage : spec.damage;
      snapshot(
        entry,
        spec.damage,
        spec.cycle,
        scaleDpsDuty(packDps(dummyDmg, spec.cycle, spec.hitKind || 'aoe', spec.hitSpec || {}), spec.duty || 1)
      );
      if (spec.damage == null) {
        entry.stored = { damage: UNKNOWN, cycle: spec.cycle, dps: UNKNOWN };
        entry.shown = null;
        entry.dummyDps = null;
        entry.zombieHits = UNKNOWN;
      }
      attacks.push(entry);
    }

    const barb = members.find(m => m.id === 'barbarian');
    if (barb && AB.shoulderCharge) {
      const A = AB.shoulderCharge;
      const axe = IT.two_handed_axe;
      const dmg = axe ? axe.damage * (barb.meleeDamage || 1) * A.damage : UNKNOWN;
      abilityEntry('shoulderCharge', 'Shoulder Charge', {
        section: 'melee',
        tags: ['ability', 'bash', 'charge'],
        classes: ['barbarian'],
        subclasses: ['barbarian'],
        unlock: 'Barbarian, level 1 (E)',
        cost: { kind: 'cooldown', amount: A.cooldown },
        timing: { cycle: A.cooldown, duration: A.time },
        reach: A.dist,
        targets: { max: 'lane', note: 'Runs through a crowd; brutes, trolls and bosses stop it.' },
        control: { stun: A.stun, knockback: A.knock, guardBreak: true },
        formula:
          'damage = D_w × M_d × 0.6 per foe within party r + 0.35 of the dash path (js/44-abilities.js updateDash)',
        damage: dmg,
        cycle: A.cooldown,
        hitKind: 'lane',
        hitSpec: { range: A.dist, half: PARTY_R + CHARGE_CONTACT },
        unknown: [],
      });
    }
    if (AB.markTarget) {
      abilityEntry('markTarget', 'Mark Target', {
        section: 'ranged',
        tags: ['ability', 'support', 'mark'],
        classes: ['ranger'],
        subclasses: ['ranger'],
        unlock: 'Ranger, level 1 (E). Arrow Rain replaces this when learned.',
        cost: { kind: 'cooldown', amount: AB.markTarget.cooldown },
        timing: { cycle: AB.markTarget.cooldown, duration: AB.markTarget.time },
        reach: 10,
        targets: { max: 1 },
        support: {
          damageTaken: '+' + Math.round(AB.markTarget.bonus * 100) + '% for ' + AB.markTarget.time + ' s, visible',
        },
        formula: 'marked foe takes 15% more; no direct damage',
        damage: 0,
        cycle: AB.markTarget.cooldown,
        unknown: [],
      });
    }
    if (AB.swivelGun) {
      const A = AB.swivelGun;
      const eng = members.find(m => m.id === 'engineer');
      const ham = IT.eng_hammer;
      const shot = ham && eng ? ham.damage * (eng.meleeDamage || 1) * A.damage : UNKNOWN;
      abilityEntry('swivelGun', 'Swivel Volley', {
        section: 'ranged',
        tags: ['ability', 'turret'],
        classes: ['engineer'],
        subclasses: ['engineer'],
        unlock: 'Engineer, level 1 (E). Fires only while someone holds F beside it.',
        cost: { kind: 'cooldown', amount: A.cooldown },
        timing: { cycle: A.cooldown, shots: A.shots, reload: A.reload },
        reach: A.range,
        targets: { max: (A.pierce || 0) + 1, pierce: A.pierce },
        formula:
          'bolt = D_hammer × M_d × 2.25; magazine ' +
          A.shots +
          ' shots at reload ' +
          A.reload +
          ' s then ability cooldown ' +
          A.cooldown +
          ' s; dummy sustained uses magazine/cooldown without overdrive (1.5 while held)',
        damage: shot,
        cycle: A.reload,
        hitKind: 'line',
        hitSpec: { range: A.range, maxTargets: (A.pierce || 0) + 1 },
        duty: (A.shots * A.reload) / A.cooldown,
        unknown: [],
      });
    }
    if (AB.glyphTurret) {
      const A = AB.glyphTurret;
      const gl = members.find(m => m.id === 'glyph_engineer');
      const ham = IT.eng_hammer;
      const shot = ham && gl ? ham.damage * (gl.meleeDamage || 1) * A.damage : UNKNOWN;
      abilityEntry('glyphTurret', 'Glyph Turret', {
        section: 'ranged',
        tags: ['ability', 'turret', 'glyph'],
        classes: ['engineer'],
        subclasses: ['glyph_engineer'],
        unlock: 'Glyph Engineer, level 1 (E). Auto-shoots enemies already fighting.',
        cost: { kind: 'cooldown', amount: A.cooldown },
        timing: { cycle: A.cooldown, shots: A.bolts, reload: A.reload },
        reach: A.range,
        targets: { max: (A.pierce || 0) + 1 },
        formula:
          'bolt = D_hammer × M_d × 1.38; magazine ' +
          A.bolts +
          ' bolts at reload ' +
          A.reload +
          ' s then ability cooldown ' +
          A.cooldown +
          ' s',
        damage: shot,
        cycle: A.reload,
        hitKind: 'line',
        hitSpec: { range: A.range, maxTargets: (A.pierce || 0) + 1 },
        duty: (A.bolts * A.reload) / A.cooldown,
        unknown: [],
      });
    }
    if (AB.quickBarricade) {
      const A = AB.quickBarricade;
      const spikeDmg = (AB.works && AB.works.barricadeSpike) || 10;
      abilityEntry('quickBarricade', 'Quick Barricade', {
        section: 'melee',
        tags: ['ability', 'fort', 'support'],
        classes: ['engineer'],
        subclasses: ['carpenter'],
        unlock: 'Carpenter, level 1 (E)',
        cost: { kind: 'cooldown', amount: A.cooldown },
        timing: { cycle: 1, duration: A.time, cooldown: A.cooldown },
        reach: A.ahead,
        targets: { max: 'tiles', tiles: A.tiles },
        control: { slow: (AB.works && AB.works.barricadeSlow) || 0.45 },
        formula:
          'contact damage ' +
          spikeDmg +
          '/s on a dummy whose centre is within 0.55 tiles of a barricade (js/44-engineer.js barricadeSpikes); three tiles, ' +
          A.time +
          ' s',
        damage: spikeDmg,
        cycle: 1,
        hitKind: 'tiles',
        hitSpec: {
          half: 0.55,
          centers: Array.from({ length: A.tiles }, (_, i) => [A.ahead, i - (A.tiles - 1) / 2]),
        },
        unknown: [],
      });
    }

    // ----- Spells -----
    const spellUsers = {
      fire_bolt: ['mage'],
      firebolt: ['mage'],
      firewall: ['mage'],
      fireball: ['mage'],
      water: ['mage'],
      stream: ['mage'],
      freeze: ['mage'],
      air: ['mage'],
      lightning: ['mage'],
      tornado: ['mage'],
      tidal_wave: ['mage'],
      earth: ['mage'],
      petrify: ['mage'],
      stone_moon: ['mage'],
      heal: ['cleric', 'nun'],
      melee_divinity: ['cleric'],
      divine_barrier: ['cleric'],
      divine_smite: ['nun'],
      angel_summon: ['nun'],
      void_circle: ['nun'],
      restore_health: ['nun'],
      restore_stamina: ['nun'],
      restore_mana: ['nun'],
      bless_mana: ['nun'],
      bless_stamina: ['nun'],
      bless_breath: ['nun'],
      bless_health: ['nun'],
      divine_shield: ['nun'],
    };
    const SPELL_HITS = {
      fire_bolt: { kind: 'line', spec: { range: 12, maxTargets: 1 } },
      firebolt: { kind: 'cone', spec: { range: 6.5, arc: 14, penetrate: 3 } },
      firewall: { kind: 'aoe', spec: { radius: 1.2 } },
      fireball: { kind: 'aoe', spec: { radius: 3.5 } },
      water: { kind: 'cone', spec: { range: 3.8, arc: 30, penetrate: 8 } },
      stream: { kind: 'cone', spec: { range: 12, arc: 8, penetrate: 3 } },
      freeze: { kind: 'line', spec: { range: 12, maxTargets: 3 } },
      air: { kind: 'cone', spec: { range: 5, arc: 60, penetrate: 20 } },
      lightning: { kind: 'line', spec: { range: 9, maxTargets: 1 } },
      tornado: { kind: 'aoe', spec: { radius: 1.4 } },
      tidal_wave: { kind: 'lane', spec: { range: 8, half: 2.5 } },
      earth: { kind: 'line', spec: { range: 12, maxTargets: 1 } },
      petrify: { kind: 'cone', spec: { range: 4, arc: 60, penetrate: 20 } },
      stone_moon: { kind: 'aoe', spec: { radius: 2 } },
    };
    function spellTierLevel(id) {
      const s = SP[id];
      if (!s) return 1;
      if (s.level) return s.level;
      const tiers = LV.spellTierLevels || [1, 5, 10, 15];
      return tiers[(s.tier || 1) - 1] || 1;
    }
    for (const id of Object.keys(SP)) {
      const s = SP[id];
      if (!s || typeof s !== 'object' || !s.name || s.archived) continue;
      const users = spellUsers[id];
      if (!users) continue; // dark priest only or unused
      const openAt = spellTierLevel(id);
      const unknown = [];
      const mage = members.find(x => x.id === 'mage');
      const cleric = members.find(x => x.id === users[0]);
      const caster = users[0] === 'mage' ? mage : cleric;
      const regen = SP.manaRegen || 4;
      const mana = s.mana || 0;
      const mps = s.manaPerSecond || 0;
      let stored = s.damage || s.damagePerSecond || 0;
      let cycle = s.cooldown || s.interval || 1;
      let hit = SPELL_HITS[id] || { kind: 'aoe', spec: { radius: s.radius || s.maxRange || 0 } };
      let duty = 1;
      if (s.toggle) {
        stored = 0; // a share of your own blows, not a hit
        cycle = 1;
        duty = caster && mps > 0 ? manaDuty(mps, 1, caster.mana, regen, true) : 1;
      } else if ((s.form === 'stream' || s.form === 'hose' || id === 'firebolt') && s.maxBurst && s.cooldown) {
        stored = s.damagePerSecond || 0;
        cycle = 1;
        const burstDur = s.maxBurst;
        const fullCycle = burstDur + s.cooldown;
        const cdDuty = burstDur / fullCycle;
        const mDuty = caster && mps > 0 ? manaDuty(mps * burstDur, fullCycle, caster.mana, regen, false) : 1;
        duty = cdDuty * mDuty;
        hit = {
          kind: 'cone',
          spec: { range: s.range || 6.5, arc: s.arc || 14, penetrate: s.maxTargets || s.penetrate || 3 },
        };
      } else if (s.manaPerTile || id === 'firewall') {
        stored = s.damagePerSecond || 0;
        cycle = 1;
        const dur = s.duration || 6;
        const fullCycle = Math.max(dur, s.cooldown || dur);
        const wallLen = s.maxTiles || s.maxRange || 8;
        const wallMana = (s.manaPerTile || 0) * wallLen;
        const cdDuty = dur / fullCycle;
        const mDuty = caster && wallMana > 0 ? manaDuty(wallMana, fullCycle, caster.mana, regen, false) : 1;
        duty = cdDuty * mDuty;
        hit = { kind: 'lane', spec: { range: wallLen, half: 0.5 } };
      } else if (s.form === 'stream' || s.form === 'hose' || id === 'firebolt') {
        stored = s.damagePerSecond || 0;
        cycle = 1;
        duty = caster && mps > 0 ? manaDuty(mps, 1, caster.mana, regen, true) : 1;
      } else {
        if (id === 'stone_moon') {
          stored = s.damage * 3 + s.flingDamage; // a few touches and the parting blow, once a cooldown
        } else if (id === 'earth') {
          cycle = s.gather || 0.11;
          stored = s.damage;
        } else if (s.form === 'whip') {
          cycle = s.interval || 0.75;
        } else if (s.form === 'gust') {
          cycle = s.charge || 1;
        }
        duty = caster && mana > 0 ? manaDuty(mana, cycle, caster.mana, regen, false) : 1;
      }
      const perHit = stored;
      const dps = scaleDpsDuty(packDps(perHit, cycle, hit.kind, hit.spec), duty);
      const entry = {
        id: 'spell:' + id,
        name: s.name,
        section: 'magic',
        kind: 'spell',
        tags: tagsFor([
          'magic',
          'spell',
          s.special ? 'special' : '',
          s.element,
          s.form,
          s.heal || s.healPerSecond || s.restores ? 'heal' : s.rite ? 'support' : 'harm',
          'tier' + (s.tier || 1),
        ]),
        classes: users.includes('nun') ? ['cleric'] : users.includes('mage') ? ['mage'] : ['cleric'],
        subclasses: users,
        unlock:
          (s.starter ? 'Starter spell. ' : 'Spell point or campaign scroll. ') +
          (s.killPierce ? 'Flies on through anything its hit kills. ' : '') +
          (s.piercePerTier
            ? 'Hits 1 enemy, 2 from level 8, 4 from level 15, each taking 25% less than the one before. '
            : '') +
          (s.prayer ? 'Chosen in the prayer book, on the ultimate key. ' : '') +
          (s.special ? 'Special spell (wheel limit: lv 5 1, lv 9 2). ' : '') +
          'Opens at level ' +
          openAt +
          ' (tier ' +
          (s.tier || 1) +
          ').',
        cost: {
          kind: mps ? 'manaPerSecond' : s.manaPerTile ? 'manaPerTile' : 'mana',
          amount: mps || s.manaPerTile || mana || 0,
        },
        timing: {
          cooldown: s.cooldown || 0,
          maxBurst: s.maxBurst || 0,
          maxTiles: s.maxTiles || 0,
          charge: s.charge || s.holdTime || 0,
          interval: s.interval || 0,
          gather: s.gather || 0,
          cycle: round(cycle),
        },
        reach: s.range || s.maxRange || s.radius || UNKNOWN,
        arc: s.arc || null,
        targets: {
          max: s.maxTargets || s.pierce || s.penetrate || s.count || (s.radius ? 'aoe' : 1),
          pierce: s.maxTargets || s.pierce || s.penetrate || 0,
        },
        control: {
          knockback: s.knockback || 0,
          stun: s.stun || 0,
          slow: s.slowTime || 0,
          freeze: s.freeze || 0,
          burn: s.burnTime || 0,
        },
        support:
          s.heal || s.healPerSecond || s.staminaPerSecond
            ? {
                heal: s.heal || s.healPerSecond || 0,
                stamina: s.staminaPerSecond || 0,
                healPerLevel: s.healPerLevel || 0,
              }
            : null,
        formula: spellFormula(id, s),
        unknown,
        spellLevels: levelsSpell.map(lv => ({
          level: lv,
          open: lv >= openAt,
          shown: shownBlock(perHit, [lv])[lv],
        })),
        clerical: null,
      };
      snapshot(entry, perHit, cycle, dps);
      attacks.push(entry);
    }
    function spellFormula(id, s) {
      if (id === 'firebolt') {
        const cap = s.maxTargets || s.penetrate || 3;
        return s.maxBurst && s.cooldown
          ? 'damagePerSecond through up to ' +
              cap +
              ' enemies; ' +
              s.maxBurst +
              ' s max burst, ' +
              s.cooldown +
              ' s cooldown after burst ends'
          : 'damagePerSecond through up to penetrate ' + cap + '; manaPerSecond while held';
      }
      if (id === 'firewall') {
        const len = s.maxTiles || s.maxRange || 8;
        return (
          'damagePerSecond along a player-drawn wall (up to ' +
          len +
          ' tiles × 0.5-tile half-width); duration ' +
          (s.duration || 6) +
          ' s' +
          (s.cooldown ? ', ' + s.cooldown + ' s cooldown from release' : '')
        );
      }
      if (id === 'tornado')
        return 'damagePerSecond on up to ' + s.catch + ' caught enemies for duration s (× ' + s.fireMult + ' on fire); bosses and heavies only slowed and pulled'; // prettier-ignore
      if (id === 'tidal_wave')
        return 'damage once to every enemy in a width × length tile lane; bosses slowed instead of pushed';
      if (id === 'lightning')
        return 'dry dummy DPS is the first target; connected water can chain to soaked foes (situational, not in dummy layouts)';
      if (id === 'freeze')
        return 'dry dummy DPS is the three shards; a frozen water pool hits everyone in it (situational, not in dummy layouts)';
      if (id === 'stream') return 'damagePerSecond, pierce 3 per water bit, shots/s from data';
      if (id === 'petrify') return 'no damage: each hit adds a stage of stone (slow, slow, frozen)';
      if (id === 'stone_moon')
        return 'damage per touch while circling (once every hitGap s per enemy); flingDamage when a chunk flies off';
      if (id === 'earth')
        return 'one stone every gather s, damage each, up to max 6 held; sustained includes mana regen';
      if (id === 'heal') return 'healPerSecond + healGrowth × (level − 1), for manaPerSecond, on one ally in maxRange';
      if (id === 'melee_divinity') return 'your melee damage × (1 + damage) while it is on, for manaPerSecond';
      if (id === 'divine_barrier')
        return 'up to ' + s.segments + ' pieces of ' + s.segment + ' tiles, ' + s.mana + ' mana and ' + s.health + ' health each; stops enemy shots; bosses do × ' + s.bossDamage; // prettier-ignore
      if (id === 'divine_smite') return 'damage to every enemy within radius of the beam, after charge seconds';
      if (id === 'angel_summon') return 'damage to every enemy its one sweep meets';
      if (id === 'void_circle') return 'bossDamage to a boss; ordinary zombies die outright';
      if (s.prayer)
        return 'base × 2^(prayers − 1) seconds, ' + D.prayer.cap + ' at most; base ' + D.prayer.restoreBase + ', or ' + D.prayer.buffBase + ' with a blessing'; // prettier-ignore
      if (s.damagePerSecond) return 'damagePerSecond while the effect lasts';
      return 'stored damage from data; shown = stored × B × P(level)';
    }

    // ----- Glyphs -----
    const glyphEls = [
      { id: 'light', name: 'Light Ward', el: 'light' },
      { id: 'dark', name: 'Dark Burst', el: 'dark' },
      { id: 'burst', name: 'Burst', el: 'burst' },
      { id: 'cross_eight', name: 'Crossed Eight', el: 'cross_eight' },
    ];
    for (const g of glyphEls) {
      const G = GL[g.el] || GL[g.id];
      if (!G) continue;
      const dmg = G.damage || G.damagePerHit || 0;
      const unknown = [];
      const entry = {
        id: 'glyph:' + g.id,
        name: g.name,
        section: 'magic',
        kind: 'glyph',
        tags: ['magic', 'glyph', g.el],
        classes: ['mage'],
        subclasses: ['mage'],
        unlock: 'Mage glyphs on Q. Instant or floor trap.',
        cost: { kind: 'mana+ink', mana: G.mana, ink: G.ink },
        timing: {
          trapArm: (GL.trap && GL.trap.armTime) || 0.5,
          cycle: UNKNOWN,
          powerMin: GL.powerMin || 0.6,
          powerMax: GL.powerMax || 1.7,
        },
        reach: G.radius,
        targets: { max: 'aoe', drainHits: G.drainHits || 0 },
        control: { stun: G.stun || 0 },
        support: G.drain ? { drain: G.drain } : null,
        formula:
          'damage at accuracy multiplier 1 (player drawings scale in [' +
          (GL.powerMin || 0.6) +
          ', ' +
          (GL.powerMax || 1.7) +
          '] via js/08-magic.js); undead × ' +
          (G.undeadMultiplier || 1),
        unknown,
      };
      snapshot(entry, dmg, 0, packDps(dmg, 0, 'aoe', { radius: G.radius || 2.6 }));
      entry.timing.cycle = UNKNOWN;
      entry.stored.cycle = UNKNOWN;
      entry.stored.dps = UNKNOWN;
      addUnknown(
        entry.unknown,
        'Glyph cast cycle depends on player drawing time; the game has no defined stroke duration, so DPS is unknown.'
      );
      attacks.push(entry);
    }

    // ----- Path / tree abilities (actives only) -----
    const pathActives = [
      ['mage', 'prismaticCast'],
      ['mage', 'forcePulse'],
      ['mage', 'slowField'],
      ['barbarian', 'deathBlow'],
      ['barbarian', 'groundStomp'],
      ['barbarian', 'rallyingRoar'],
      ['engineer', 'barrage'],
      ['engineer', 'holdFast'],
      ['engineer', 'shockTrap'],
      ['bard', 'crescendo'],
      ['bard', 'sleepSong'],
      ['bard', 'grandEncore'],
      ['knight', 'wheelStrike'],
      ['knight', 'swordFlurry'],
      ['knight', 'execution'],
      ['ranger', 'heartseeker'],
      ['ranger', 'kickOff'],
      ['ranger', 'arrowRain'],
    ];
    for (const [cid, pid] of pathActives) {
      if (!classOn(cid)) continue;
      const node = skillNode(cid, pid);
      const A = PSK[pid] || KS[pid] || RS[pid] || (pid === 'execution' ? SW.knightExecution : null) || {};
      const name = (node && node.name) || pid;
      const unlockLv = (node && node.level) || 18;
      const unknown = [];
      let stored = 0,
        cycle = A.cooldown || 1,
        hitKind = 'aoe',
        hitSpec = { radius: A.radius || A.range || 3 };
      if (PATH_FLAT[pid]) stored = A.damage || 0;
      else if (PATH_SWING[pid]) {
        const m = members.find(x => x.cid === cid);
        const wids = m ? weaponsFor(m.cid, m.id) : [];
        const wid = wids[0];
        const w = (wid && IT[wid]) || UN;
        stored = w.damage * ((m && m.meleeDamage) || 1) * (A.damage || 1);
        if (pid === 'barrage') stored *= A.shots || 1;
      } else if (pid === 'heartseeker') {
        const bow = IT.shortbow;
        stored = bow ? bow.damage * (A.damageMul || 2.35) : UNKNOWN;
        cycle = A.cooldown || 9;
        hitKind = 'line';
        hitSpec = { range: bow ? bow.range : 10, maxTargets: 1 };
      } else if (pid === 'arrowRain') {
        const bow = IT.shortbow;
        stored = bow ? bow.damage * (A.damageMul || 0.48) : UNKNOWN;
        cycle = A.tick || 0.14;
        hitKind = 'aoe';
        hitSpec = { radius: A.radius || 1.75 };
      } else if (pid === 'wheelStrike') {
        const sword = IT.iron_sword;
        const kn = members.find(x => x.id === 'knight');
        stored = sword && kn ? sword.damage * (kn.meleeDamage || 1) * (A.damageMul || 0.55) : UNKNOWN;
        cycle = A.tick || 0.2;
        hitKind = 'aoe';
        hitSpec = { radius: A.reach || 2.25 };
      } else if (pid === 'swordFlurry') {
        const sword = IT.iron_sword;
        const kn = members.find(x => x.id === 'knight');
        stored = sword && kn ? sword.damage * (kn.meleeDamage || 1) * (A.damageMul || 0.35) : UNKNOWN;
        cycle = (A.duration || 2) / (A.hits || 15);
        hitKind = 'melee';
        hitSpec = { reach: 1.8, dir: 'thrust', arc: 0.45, maxTargets: 2, fullCleave: 1 };
      } else if (pid === 'execution') {
        const sword = IT.iron_sword;
        const kn = members.find(x => x.id === 'knight');
        stored = sword && kn ? sword.damage * (kn.meleeDamage || 1) * (A.heavyHitShare || 0.45) : 0;
        cycle = (A.wind || 0) + (A.strike || 0) + (A.recover || 0);
        hitKind = 'melee';
        hitSpec = { reach: 1.8, dir: 'thrust', arc: 0.45, maxTargets: 1, fullCleave: 1 };
      } else if (pid === 'kickOff') {
        stored = 0;
        cycle = A.cooldown || 6.5;
        hitKind = 'aoe';
        hitSpec = { radius: A.range || 1.45 };
      } else if (PATH_NONE[pid]) {
        stored = A.damage || 0;
        if (!A.damage) stored = 0;
      }
      const subs = members.filter(x => x.cid === cid).map(x => x.id);
      const entry = {
        id: 'path:' + pid,
        name,
        section:
          cid === 'ranger' || pid === 'arrowRain' || pid === 'heartseeker'
            ? 'ranged'
            : cid === 'mage' || cid === 'cleric'
              ? 'magic'
              : 'melee',
        kind: 'path',
        tags: tagsFor(['path', 'ability', cid, node && /Ability/.test(node.entry || '') ? 'active' : '']),
        classes: [cid],
        subclasses:
          cid === 'engineer'
            ? ['engineer', 'carpenter', 'glyph_engineer']
            : cid === 'cleric'
              ? ['cleric', 'nun']
              : subs,
        unlock:
          (node && node.entry && /Ability/.test(node.entry) ? 'Path ability. ' : 'Skill tree. ') +
          'Level ' +
          unlockLv +
          '. Spend a path point.',
        cost: { kind: 'cooldown', amount: A.cooldown || 0, stamina: A.staPerSecond || 0 },
        timing: {
          cooldown: A.cooldown || 0,
          charge: A.chargeSeconds || 0,
          cycle: round(typeof cycle === 'number' ? cycle : 0),
        },
        reach: A.range || A.radius || A.reach || UNKNOWN,
        targets: { max: A.targets || (A.radius ? 'aoe' : 1) },
        control: {
          stun: A.stun || 0,
          knockback: A.push || A.knockback || 0,
          sleep: pid === 'sleepSong' ? A.seconds : 0,
        },
        support: pid === 'rallyingRoar' || pid === 'grandEncore' ? { note: (node && node.entry) || '' } : null,
        formula:
          pid === 'execution'
            ? 'ordinary stunned foes below healthThreshold die; stored is heavyHitShare of a swing (dummies are not executable so dummy DPS is 0)'
            : pid === 'prismaticCast'
              ? 'buffs the next casts for pathSkills.prismaticCast.window (2.5 s); no direct damage'
              : pid === 'closingWord'
                ? 'trap damage × pathSkills.closingWord.power (1.25); no direct dummy hit'
                : PATH_SWING[pid]
                  ? 'damage = D_w × M_d × path.damage'
                  : PATH_FLAT[pid]
                    ? 'stored damage from pathSkills'
                    : (node && node.entry) || UNKNOWN,
        unknown,
        node: node ? { key: node.key, level: node.level, entry: node.entry } : null,
      };
      snapshot(
        entry,
        typeof stored === 'number' ? stored : 0,
        typeof cycle === 'number' ? cycle : 1,
        packDps(
          pid === 'execution' ? 0 : typeof stored === 'number' ? stored : 0,
          typeof cycle === 'number' && cycle > 0 ? cycle : 1,
          hitKind,
          hitSpec
        )
      );
      if (stored === UNKNOWN) {
        entry.stored = { damage: UNKNOWN, cycle: entry.timing.cycle, dps: UNKNOWN };
        entry.dummyDps = null;
        entry.zombieHits = UNKNOWN;
      }
      attacks.push(entry);
    }

    // ----- Bard songs and accent -----
    const inst = bard.instruments || {};
    for (const id of Object.keys(inst)) {
      const I = inst[id];
      const entry = {
        id: 'bard:' + id,
        name: I.name,
        section: 'magic',
        kind: 'song',
        tags: tagsFor(['bard', I.kind, I.buff, I.also]),
        classes: ['bard'],
        subclasses: ['bard'],
        unlock:
          id === 'piano' ? 'Bard: sit at a built piano' : 'Bard: cycle instruments with E, hold left click to play',
        cost: { kind: 'hands', note: 'Cannot attack, guard or carry a torch while playing.' },
        timing: {
          songSeconds: bard.songSeconds,
          songLasts: bard.songLasts,
          beat: bard.beat,
          cycle: I.kind === 'song' ? bard.songSeconds : bard.beat,
        },
        reach: I.range || bard.range,
        targets: { max: 'allies in range', includeSelf: true },
        control: null,
        support: { buff: I.buff, also: I.also || null, amount: I.amount },
        formula: 'buff amount from bard.instruments; songs last songSeconds then songLasts; rhythms last while played',
        unknown: [],
        stored: { damage: 0, cycle: I.kind === 'song' ? bard.songSeconds : bard.beat, dps: 0 },
        shown: shownBlock(0, [1, 8, 15, 20]),
        dummyDps: packDps(0, I.kind === 'song' ? bard.songSeconds : bard.beat, 'aoe', { radius: 0 }),
        zombieHits: { 1: 0, 10: 0, 20: 0 },
      };
      attacks.push(entry);
    }
    if (bard.accent) {
      const A = bard.accent;
      const entry = {
        id: 'bard:accent',
        name: 'Rhythm accent',
        section: 'melee',
        kind: 'shove',
        tags: ['bard', 'accent', 'control'],
        classes: ['bard'],
        subclasses: ['bard'],
        unlock: 'Bard: right click while a rhythm is playing. Stronger on the beat.',
        cost: { kind: 'cooldown', amount: A.cooldown },
        timing: { cycle: A.cooldown, beatWindow: A.beatWindow },
        reach: A.range,
        targets: { max: 'aoe' },
        control: { knockback: A.push, stun: A.stun, onBeat: A.onBeat },
        support: null,
        formula: 'shove A.push (× onBeat on the beat); bard.accent lists no damage — control only',
        unknown: [],
      };
      snapshot(entry, 0, A.cooldown, packDps(0, A.cooldown, 'aoe', { radius: A.range }));
      attacks.push(entry);
    }

    // Dedicated bash: none as its own style. Mace/hammer steps are tagged bash; Shoulder Charge is tagged bash.
    const bashNote = {
      id: 'melee:bash',
      name: 'Bash',
      section: 'melee',
      kind: 'note',
      tags: ['bash'],
      classes: [],
      subclasses: [],
      unlock:
        'There is no separate bash attack in data. Mace and hammer combo steps and Shoulder Charge are tagged bash.',
      cost: { kind: 'none' },
      damage: UNKNOWN,
      timing: null,
      reach: null,
      targets: null,
      control: null,
      support: null,
      formula: UNKNOWN,
      unknown: [
        'No dedicated bash move exists in sword.styles or abilities beyond mace/hammer steps and Shoulder Charge.',
      ],
      stored: { damage: UNKNOWN, cycle: UNKNOWN, dps: UNKNOWN },
      shown: null,
      dummyDps: null,
      zombieHits: UNKNOWN,
    };
    attacks.push(bashNote);

    return {
      generated: true,
      legend: ATTACK_LEGEND,
      layouts: dummyPresetList(),
      rage: rageEntry,
      levels: { spells: levelsSpell, weapons: [1, 8, 15, 20], cap: LV.maxLevel || 20 },
      classesOff: off,
      subclasses: members.map(m => ({ id: m.id, cid: m.cid, name: m.name })),
      attacks,
      unknowns: attacks.filter(a => (a.unknown && a.unknown.length) || (a.stored && a.stored.damage === UNKNOWN)),
    };
  }

  return {
    chainDps,
    stepTimes,
    meleeStyleOf,
    pierceShare,
    levelPowerDungeon,
    levelPowerTiered,
    shownAt,
    subclassList,
    buildCatalog,
    dummyHits,
    dummyPresetList,
    dummyCountList,
    hitsToKill,
    zombieStoredHp,
    waveHits,
    ATTACK_LEGEND,
    BAYONET,
    BOW_DRAW,
    RUNES,
  };
}

/** @type {any} */
var AttackMath = typeof D !== 'undefined' ? attackMathFrom(D) : null;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    attackMathFrom,
    ATTACK_CLASSES_OFF,
    ATTACK_CLASS_EXTRA,
    ATTACK_LEGEND,
  };
}
