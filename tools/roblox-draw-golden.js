#!/usr/bin/env node
/**
 * Web draw-list golden for Roblox parity.
 *   node tools/roblox-draw-golden.js
 *   node tools/roblox-draw-golden.js --quick
 * Writes roblox/game/src/shared/data/DrawGolden.luau (do not edit by hand).
 */
const fs = require('fs');
const path = require('path');
const doll = require('./roblox-doll.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data/DrawGolden.luau');
const QUICK = process.argv.includes('--quick');
const NOTE = "--!strict\n-- Written by tools/roblox-draw-golden.js from the web game. Don't edit by hand.\n";

const SPECS = [
  { who: 'knight', cid: 'knight' },
  { who: 'mage', cid: 'mage' },
  { who: 'cleric', cid: 'cleric' },
  { who: 'barbarian', cid: 'barbarian' },
  { who: 'ranger', cid: 'ranger' },
  { who: 'engineer', cid: 'engineer' },
  { who: 'bard', cid: 'bard' },
  { who: 'carpenter', cid: 'engineer', subclass: 'carpenter' },
];
const GENDERS = [
  { tag: 'm', gender: 'Male' },
  { tag: 'f', gender: 'Female' },
];
const CLASS_HAIR = {
  knight: { m: 'm_spiky', f: 'f_twintails' },
  mage: { m: 'm_swept', f: 'f_long' },
  cleric: { m: 'm_slick', f: 'f_ponytail' },
  barbarian: { m: 'm_curtain', f: 'f_bob' },
  ranger: { m: 'm_ponytail', f: 'f_braid' },
  engineer: { m: 'm_spiky', f: 'f_twintails' },
  bard: { m: 'm_swept', f: 'f_long' },
  carpenter: { m: 'm_slick', f: 'f_ponytail' },
};
const HAIR_EXTRA = ['f_long', 'm_ponytail', 'm_curtain'];
const DIRS = [
  { name: 'E', view: 0, face: 0 },
  { name: 'SE', view: 1, face: Math.PI / 4 },
  { name: 'S', view: 2, face: Math.PI / 2 },
  { name: 'SW', view: 3, face: (3 * Math.PI) / 4 },
  { name: 'W', view: 4, face: Math.PI },
  { name: 'NW', view: 5, face: (-3 * Math.PI) / 4 },
  { name: 'N', view: 6, face: -Math.PI / 2 },
  { name: 'NE', view: 7, face: -Math.PI / 4 },
];

function luau(v, tab = '') {
  if (v === undefined || v === null) return 'nil';
  if (Array.isArray(v))
    return v.every(x => typeof x !== 'object')
      ? `{ ${v.map(x => luau(x)).join(', ')} }`
      : `{\n${v.map(x => `${tab}\t${luau(x, tab + '\t')},\n`).join('')}${tab}}`;
  if (v && typeof v === 'object')
    return `{\n${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${tab}\t${/^[a-z]\w*$/i.test(k) ? k : `[${JSON.stringify(k)}]`} = ${luau(x, tab + '\t')},\n`)
      .join('')}${tab}}`;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v);
}

function kindFromId(id) {
  const s = String(id);
  if (s.startsWith('leg-1')) return 'leg-1';
  if (s.startsWith('leg1')) return 'leg1';
  if (s.startsWith('coat')) return 'coat';
  if (s.startsWith('mantle')) return 'mantle';
  if (s.startsWith('skin')) return 'skin';
  if (s.startsWith('hair')) return 'hair';
  if (s.startsWith('rear-tail')) return 'rear-tail';
  if (s.startsWith('tail')) return 'tail';
  if (s.startsWith('hand')) return 'hand';
  if (s.startsWith('coif')) return 'coif';
  if (s.startsWith('eyes')) return 'eyes';
  if (s.startsWith('brows')) return 'brows';
  if (s.startsWith('mouth')) return 'mouth';
  if (s.startsWith('weapon')) return 'weapon';
  return null;
}

async function run() {
  const lab = await doll.openDoll();
  try {
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
      menu.style.display = 'none';
      window.__game.paused = true;
      time = 1.6;
    });

    const captured = await lab.page.evaluate(
      async ({ SPECS, GENDERS, CLASS_HAIR, HAIR_EXTRA, DIRS, QUICK }) => {
        const kindFromId = id => {
          const s = String(id);
          if (s.startsWith('leg-1')) return 'leg-1';
          if (s.startsWith('leg1')) return 'leg1';
          if (s.startsWith('coat')) return 'coat';
          if (s.startsWith('mantle')) return 'mantle';
          if (s.startsWith('skin')) return 'skin';
          if (s.startsWith('hair')) return 'hair';
          if (s.startsWith('rear-tail')) return 'rear-tail';
          if (s.startsWith('tail')) return 'tail';
          if (s.startsWith('hand')) return 'hand';
          if (s.startsWith('coif')) return 'coif';
          if (s.startsWith('eyes')) return 'eyes';
          if (s.startsWith('brows')) return 'brows';
          if (s.startsWith('mouth')) return 'mouth';
          if (s.startsWith('weapon')) return 'weapon';
          return null;
        };

        const cases = [];
        const record = (meta, layers) => {
          const seen = new Set();
          const flat = [];
          for (const L of layers) {
            const key = L.k + '@' + (L.c || '');
            if (seen.has(key) && L.k !== 'smear') continue;
            seen.add(key);
            flat.push(L);
          }
          cases.push({ ...meta, layers: flat });
        };

        const stampLayers = [];
        window.__dollStamp = (id, tr) => {
          const k = kindFromId(id);
          if (!k || !window.__dollWho) return;
          const rest = String(id).slice(k.length);
          const view = parseInt(rest, 10);
          if (Number.isFinite(view)) window.__dollView = view;
          const overlay = window.__hairOverlay && (k === 'hair' || k === 'tail' || k === 'rear-tail');
          const v = Number.isFinite(window.__dollView) ? window.__dollView : 2;
          const c = overlay
            ? `hair_${window.__hairId}_${v}`
            : k === 'weapon'
              ? window.__weaponCell || ''
              : `doll_${window.__dollWho}_${window.__dollGender}_1_${v}_${k}`;
          stampLayers.push({
            k,
            c,
            f: (tr && tr.a) < 0 ? 1 : 0,
          });
        };

        const snap = (me, meta) => {
          stampLayers.length = 0;
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 384;
          const sc = ctx;
          ctx = c.getContext('2d');
          ctx.save();
          const holdX = me.x,
            holdY = me.y;
          const p0 = toScreen(0, 0);
          ctx.translate(64 - p0.x, 192 - p0.y);
          me.x = me.y = me.z = 0;
          try {
            Dolls.prepare(me);
            Dolls.body(me, 30);
            const first = stampLayers[0];
            if (first && first.c) {
              const m = String(first.c).match(/_(\d+)_[a-z]/);
              if (m) window.__dollView = +m[1];
            }
          } catch (err) {
            meta.err = String(err && err.message ? err.message : err);
          } finally {
            me.x = holdX;
            me.y = holdY;
            ctx.restore();
            ctx = sc;
          }
          const layers = stampLayers.slice();
          if (window.__weaponCell) {
            layers.push({ k: 'weapon', c: window.__weaponCell, f: 0 });
          }
          if (window.__dollView != null) meta.view = window.__dollView;
          record(meta, layers);
        };

        const poseMe = (me, pose) => {
          me.atk = null;
          me.blocking = false;
          me.guardT = 0;
          me.hurtT = 0;
          me.flash = 0;
          me.bobWalk = false;
          me.stride = 0;
          me.still = true;
          me.hp = me.maxhp || 100;
          me.expression = null;
          me.aimBlend = 0;
          if (pose === 'walk') {
            me.still = false;
            me.stride = 1;
            me.bobWalk = true;
          } else if (pose === 'attack') {
            me.still = false;
            try {
              startSwing(me, 'right');
            } catch (_) {}
            if (me.atk) {
              const tot = (me.atk.wind || 0.07) + (me.atk.strike || 0.22) + (me.atk.rec || 0.12);
              me.atk.t = tot * 0.35;
              me.atk.fig = me.atk.fig || true;
            }
          } else if (pose === 'block') {
            me.blocking = true;
            me.guardT = 1;
          } else if (pose === 'hurt') {
            me.hurtT = 0.28;
            me.flash = 0.55;
            me.expression = 'hurt';
          } else if (pose === 'death') {
            me.hp = 0;
          } else if (pose === 'cast') {
            me.expression = 'aim';
            me.aimBlend = 1;
            me.still = true;
          }
        };

        const weaponCell = me => {
          const id = me.eq && (me.eq.weapon || me.eq.hand);
          const it = id && typeof IT !== 'undefined' && IT[id];
          if (it && it.shape) {
            if (it.shape === 'bow') return 'doll_weapon_bow_0';
            return 'doll_weapon_' + it.shape;
          }
          return '';
        };

        const specs = QUICK
          ? SPECS.filter(s => s.who === 'knight' || s.who === 'mage' || s.who === 'carpenter')
          : SPECS;
        const poses = QUICK ? ['idle', 'walk', 'attack'] : ['idle', 'walk', 'attack', 'block', 'hurt', 'death', 'cast'];
        const dirs = DIRS;

        for (const spec of specs) {
          for (const g of GENDERS) {
            const hair =
              (CLASS_HAIR[spec.who] && CLASS_HAIR[spec.who][g.tag]) || (g.tag === 'f' ? 'f_long' : 'm_spiky');
            const me = makeMember({ cid: spec.cid, subclass: spec.subclass || spec.cid, gender: g.gender, hair }, true);
            me.ai = false;
            me.inspectAllViews = false;
            party.length = 0;
            party.push(me);
            window.__hairOverlay = false;
            window.__hairId = hair;
            window.__dollWho = spec.who;
            window.__dollGender = g.tag;
            for (const pose of poses) {
              if (pose === 'cast' && spec.who !== 'mage' && spec.who !== 'cleric') continue;
              for (const d of dirs) {
                window.__dollKey = `${spec.who}_${g.tag}_1_${d.view}`;
                window.__dollView = d.view;
                window.__weaponCell = weaponCell(me);
                me.face = d.face;
                me.gaze = d.face;
                time = 1.6;
                poseMe(me, pose);
                const q =
                  (spec.who === 'knight' || spec.who === 'mage') &&
                  (pose === 'idle' || pose === 'walk' || pose === 'attack') &&
                  g.tag === (spec.who === 'mage' ? 'f' : 'm');
                snap(me, {
                  id: `${spec.who}|${g.tag}|${hair}|${pose}|${d.name}|${window.__weaponCell || 'none'}`,
                  who: spec.who,
                  gender: g.tag,
                  hair,
                  pose,
                  dir: d.name,
                  view: window.__dollView,
                  weapon: window.__weaponCell || '',
                  weaponId: (me.eq && (me.eq.weapon || me.eq.hand)) || '',
                  overlay: false,
                  q: !!q,
                });
              }
            }
          }
        }

        if (!QUICK) {
          for (const who of ['knight', 'mage']) {
            for (const hairId of HAIR_EXTRA) {
              const g = hairId.startsWith('f_') ? GENDERS[1] : GENDERS[0];
              const me = makeMember({ cid: who, gender: g.gender, hair: hairId }, true);
              me.ai = false;
              me.inspectAllViews = false;
              party.length = 0;
              party.push(me);
              window.__hairOverlay = true;
              window.__hairId = hairId;
              window.__dollWho = who;
              window.__dollGender = g.tag;
              for (const pose of ['idle', 'attack']) {
                for (const d of dirs) {
                  window.__dollKey = `${who}_${g.tag}_1_${d.view}`;
                  window.__dollView = d.view;
                  window.__weaponCell = weaponCell(me);
                  me.face = d.face;
                  me.gaze = d.face;
                  time = 1.6;
                  poseMe(me, pose);
                  snap(me, {
                    id: `${who}|${g.tag}|${hairId}|${pose}|${d.name}|overlay`,
                    who,
                    gender: g.tag,
                    hair: hairId,
                    pose,
                    dir: d.name,
                    view: window.__dollView,
                    weapon: window.__weaponCell || '',
                    weaponId: (me.eq && (me.eq.weapon || me.eq.hand)) || '',
                    overlay: true,
                    q: who === 'mage' && hairId === 'f_long' && pose === 'idle',
                  });
                }
              }
            }
          }
          const me = makeMember({ cid: 'mage', gender: 'Female', hair: 'f_long' }, true);
          me.ai = false;
          me.eq = me.eq || {};
          me.eq.weapon = 'iron_sword';
          party.length = 0;
          party.push(me);
          window.__hairOverlay = false;
          window.__hairId = 'f_long';
          window.__dollWho = 'mage';
          window.__dollGender = 'f';
          for (const pose of ['idle', 'attack']) {
            for (const d of dirs) {
              window.__dollKey = `mage_f_1_${d.view}`;
              window.__dollView = d.view;
              window.__weaponCell = 'doll_weapon_sword';
              me.face = d.face;
              me.gaze = d.face;
              poseMe(me, pose);
              snap(me, {
                id: `mage|f|f_long|${pose}|${d.name}|sword-swap`,
                who: 'mage',
                gender: 'f',
                hair: 'f_long',
                pose,
                dir: d.name,
                view: d.view,
                weapon: 'doll_weapon_sword',
                weaponId: 'iron_sword',
                overlay: false,
                q: pose === 'idle' && d.name === 'S',
              });
            }
          }
        }

        const trees = [];
        const props = [];
        try {
          const hx = Math.floor((typeof Field !== 'undefined' && Field.home && Field.home[0]) || MW / 2);
          const hy = Math.floor((typeof Field !== 'undefined' && Field.home && Field.home[1]) || MW / 2);
          const ROUND = 17,
            DOWN = 11,
            ACROSS = 21;
          const ids =
            typeof TREE_IDS !== 'undefined' ? TREE_IDS : Object.keys(typeof TREES !== 'undefined' ? TREES : {});
          for (let y = Math.max(0, hy - ROUND); y <= Math.min(MH - 1, hy + ROUND + DOWN); y++) {
            for (let x = Math.max(0, hx - ROUND); x <= Math.min(MW - 1, hx + ROUND + DOWN); x++) {
              if (Math.abs(x - hx - (y - hy)) >= ACROSS) continue;
              const i = y * MW + x;
              if (map[i] === 2) {
                const sp = flora[i] > 0 && ids[flora[i] - 1] ? 'object.tree.' + ids[flora[i] - 1] : 'object.tree';
                trees.push({ x, y, kind: flora[i] || 0, cell: sp });
              }
            }
          }
          if (typeof Numbers !== 'undefined' && Numbers.kit && Numbers.kit.supply) {
            props.push({
              x: Numbers.kit.supply[0],
              y: Numbers.kit.supply[1],
              kind: 'supply',
              cell: 'prop_supply_post',
            });
          }
        } catch (_) {}

        return { cases, trees, props, n: cases.length };
      },
      { SPECS, GENDERS, CLASS_HAIR, HAIR_EXTRA, DIRS, QUICK }
    );

    if (lab.errors.length) {
      console.warn('page errors', lab.errors.slice(0, 8));
    }

    const text =
      NOTE +
      'return {\n' +
      `\tversion = 1,\n` +
      `\ttool = "tools/roblox-draw-golden.js",\n` +
      `\tquick = ${QUICK ? 'true' : 'false'},\n` +
      `\tn = ${captured.n},\n` +
      `\tcases = ${luau(captured.cases, '\t')},\n` +
      `\ttrees = ${luau(captured.trees, '\t')},\n` +
      `\tprops = ${luau(captured.props, '\t')},\n` +
      '}\n';

    fs.writeFileSync(OUT, text);
    console.log(
      `wrote ${path.relative(ROOT, OUT)} cases=${captured.n} trees=${captured.trees.length} props=${captured.props.length}`
    );
  } finally {
    await lab.close();
  }
}

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { run };
