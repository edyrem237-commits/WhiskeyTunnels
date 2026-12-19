// Story Dungeons mode: character creation, the home village, counted dungeon visits with scripted events,
// the goblin dungeon with its main chest and exit block, and the dialogue box. Script and numbers: data/story.json.
// The old generated dungeon run stays as "Dungeons Freeplay" (mode 'dungeon' with story === null).
const STORY = WT_STORY_DEFAULT || {};
/** The active story run, or null in every other mode. */
let story = null;
/** The open dialogue or prompt (time is frozen while it is open), or null. */
let dialogue = null;
const storyPlayerSlot = {
  cid: 'knight',
  subclass: 'knight',
  school: CL.knight ? CL.knight.form || 'defense' : 'defense',
  gender: 'Unspecified',
  hair: null,
  hairColor: null,
  name: '',
};

// ---------- start ----------
/** Strip a fresh member down to the level 1 story kit: main weapon, a dagger, and the most basic spell. */
function applyStoryStartKit(m) {
  const kit = STORY.startKit || {};
  const sec = kit.secondary || 'dagger';
  m.inv = [];
  m.eq.offhand = null;
  m.eq.body = null;
  if (IT[m.eq.weapon] && IT[m.eq.weapon].shape === 'dagger') m.eq.weapon = m.eq.secondary || m.eq.weapon;
  m.eq.secondary = IT[sec] ? sec : null;
  const n = Math.max(0, kit.spells === undefined ? 1 : kit.spells);
  const known = m.slots.filter(Boolean).concat(m.mem).slice(0, n);
  m.slots = m.slots.map((_, i) => known[i] || null);
  m.mem = [];
  m.spell = known[0] || null;
}
/** Spend a member's skill points on whatever the class board offers (used for companions above level 1). */
function autoSpendPoints(m) {
  const tree = classSkillTree(m.cid);
  for (let guard = 0; m.points > 0 && guard < 200; guard++) {
    let bought = false;
    if (tree)
      for (const n of tree.nodes)
        if (!treeNodeIsPlaceholder(n) && buyTreeNode(m, tree, n)) {
          bought = true;
          break;
        }
    if (!bought)
      for (const sk of parseSkills(m.c.skills))
        if (buySkill(m, sk)) {
          bought = true;
          break;
        }
    if (!bought) break;
  }
}
function makeCompanion(id) {
  const def = (STORY.companions || {})[id];
  if (!def || !CL[def.class]) return null;
  const m = makeMember(
    { cid: def.class, subclass: def.subclass || def.class, school: def.school || 'attack', gender: def.gender },
    true
  );
  m.name = def.name || id;
  const sec = (STORY.startKit || {}).secondary || 'dagger';
  if (!m.eq.secondary && IT[sec]) m.eq.secondary = sec;
  m.storyId = id;
  const lv = clamp(def.level || 1, 1, LV.maxLevel);
  m.level = lv;
  m.points = (lv - 1) * LV.pointsPerLevel;
  autoSpendPoints(m);
  m.hp = m.maxhp;
  m.sta = maxSta(m);
  m.mana = m.c.mana;
  return m;
}
function startStory() {
  rnd = mulberry32((Date.now() ^ 0x5bd1e995) & 0xffffffff);
  mode = 'dungeon';
  const slot = storyPlayerSlot;
  const me = makeMember(slot, false);
  applyStoryStartKit(me);
  me.name = (slot.name || '').trim() || CL[slot.cid].name;
  me.storyId = 'player';
  party = [me];
  for (const id of Object.keys(STORY.companions || {})) {
    const c = makeCompanion(id);
    if (c) party.push(c);
  }
  ctrl = me;
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  story = {
    visits: 0, // dungeon entries so far
    completed: 0, // dungeon visits finished through the exit block
    done: {}, // event ids that already ran
    seeds: [],
    mainChest: null,
    exitBlock: null,
    gate: null,
    gateArmed: true,
    exitArmed: true,
    smokeT: 0,
  };
  dialogue = null;
  enterFloor();
  state = 'play';
  storyTrigger('villageStart');
}

// ---------- events ----------
function storyEventMatches(ev, on) {
  if (!ev || ev.on !== on) return false;
  if (ev.once !== false && story.done[ev.id]) return false;
  const n = on === 'villageReturn' || on === 'dungeonComplete' ? story.completed : story.visits;
  if (typeof ev.visit === 'number' && ev.visit !== n) return false;
  if (typeof ev.fromVisit === 'number' && n < ev.fromVisit) return false;
  return true;
}
/** Run every scripted event for this trigger and the current visit count, one dialogue after another. */
function storyTrigger(on, then) {
  if (!story) return;
  const evs = (STORY.events || []).filter(ev => storyEventMatches(ev, on));
  const next = () => {
    const ev = evs.shift();
    if (!ev) {
      if (then) then();
      return;
    }
    story.done[ev.id] = true;
    if (Array.isArray(ev.lines) && ev.lines.length) openDialogue(ev.lines, next);
    else next();
  };
  next();
}

// ---------- dialogue and prompts ----------
function freezeInput() {
  for (const k in keys) keys[k] = false;
  mouse.l = false;
  aiming = false;
  fireLay = null;
  if (ctrl) {
    ctrl.blocking = false;
    ctrl.aimTime = null;
    ctrl.bowDrawing = false;
    ctrl.bowDraw = null;
  }
  if (radial) closeRadial(false);
  invOpen = false;
  openProp = null;
}
function openDialogue(lines, onEnd) {
  freezeInput();
  dialogue = { kind: 'talk', lines: lines.slice(), i: 0, onEnd: onEnd || null };
}
function openChoice(title, text, onYes, onNo) {
  freezeInput();
  dialogue = { kind: 'choice', title, text, sel: 0, onYes, onNo: onNo || null, hover: -1 };
}
function closeDialogue(result) {
  const d = dialogue;
  dialogue = null;
  if (!d) return;
  if (d.kind === 'talk') {
    if (d.onEnd) d.onEnd();
  } else if (result ? d.onYes : d.onNo) (result ? d.onYes : d.onNo)();
}
function advanceDialogue() {
  if (!dialogue || dialogue.kind !== 'talk') return;
  dialogue.i++;
  sfx('ui_click');
  if (dialogue.i >= dialogue.lines.length) closeDialogue(true);
}
/** Keyboard while a dialogue or prompt is open. Returns true when the key was used. */
function dialogueKey(k) {
  if (!dialogue) return false;
  if (dialogue.kind === 'talk') {
    if (k === KB.interact || k === ' ' || k === 'enter' || k === 'e') advanceDialogue();
    return true;
  }
  if (k === 'escape' || k === KB.settings || k === 'n') closeDialogue(false);
  else if (k === 'y') closeDialogue(true);
  else if (k === KB.interact || k === 'enter' || k === ' ') closeDialogue(dialogue.sel === 0);
  else if (k.startsWith('arrow') || k === KB.left || k === KB.right || k === KB.up || k === KB.down)
    dialogue.sel = 1 - dialogue.sel;
  return true;
}
function dialogueClick() {
  if (!dialogue) return;
  if (dialogue.kind === 'talk') return advanceDialogue();
  const b = choiceButtons().findIndex(
    r => mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h
  );
  if (b >= 0) closeDialogue(b === 0);
}
function dialogueBox() {
  const w = Math.min(980, VW - 40),
    h = Math.min(190, Math.max(150, VH * 0.24));
  return { x: Math.round((VW - w) / 2), y: Math.round(VH - h - 22), w, h };
}
function choiceButtons() {
  const B = dialogueBox();
  return [0, 1].map(i => ({ x: B.x + 24 + i * 190, y: B.y + B.h - 58, w: 170, h: 38 }));
}
function speakerMember(id) {
  return party.find(m => m.storyId === id) || null;
}
const portraitCache = new Map();
function speakerPortrait(m) {
  if (!m) return null;
  const key = m.storyId + '|' + m.cid + '|' + m.hair + '|' + m.hairColor;
  let cv2 = portraitCache.get(key);
  if (!cv2) {
    cv2 = document.createElement('canvas');
    cv2.width = 220;
    cv2.height = 220;
    const slotIdx = party.indexOf(m);
    drawPortrait(
      cv2,
      CL[m.cid].color,
      m.hair || defaultHair(m.gender, Math.max(0, slotIdx)),
      m.hairColor || defaultHairColor(Math.max(0, slotIdx))
    );
    portraitCache.set(key, cv2);
  }
  return cv2;
}
function wrapText(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}
function drawDialogue() {
  if (!dialogue) return;
  const B = dialogueBox();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(0, 0, VW, VH);
  // hard-edged box with a chunky border and a drop shadow
  ctx.fillStyle = '#000';
  ctx.fillRect(B.x + 6, B.y + 6, B.w, B.h);
  ctx.fillStyle = '#141311';
  ctx.fillRect(B.x, B.y, B.w, B.h);
  ctx.strokeStyle = '#f3c76a';
  ctx.lineWidth = 4;
  ctx.strokeRect(B.x + 2, B.y + 2, B.w - 4, B.h - 4);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
  if (dialogue.kind === 'talk') {
    const line = dialogue.lines[dialogue.i] || { speaker: '', text: '' };
    const m = speakerMember(line.speaker);
    const name = (m && m.name) || ((STORY.companions || {})[line.speaker] || {}).name || line.speaker || '';
    // portrait on the right side of the box
    const P = B.h - 24,
      px = B.x + B.w - P - 12,
      py = B.y + 12;
    ctx.fillStyle = '#26231f';
    ctx.fillRect(px, py, P, P);
    const pc = speakerPortrait(m);
    if (pc) ctx.drawImage(pc, px, py, P, P);
    ctx.strokeStyle = '#6b6559';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, P, P);
    ctx.lineWidth = 1;
    // name, top left
    ctx.font = 'bold 18px "Courier New",monospace';
    const nw = ctx.measureText(name.toUpperCase()).width + 24;
    ctx.fillStyle = m && m.storyId === 'player' ? '#f3c76a' : '#7fe3ff';
    ctx.fillRect(B.x + 14, B.y - 16, nw, 30);
    ctx.fillStyle = '#000';
    ctx.fillText(name.toUpperCase(), B.x + 26, B.y + 5);
    // text
    ctx.font = '17px "Courier New",monospace';
    ctx.fillStyle = '#e9e4d4';
    const lines = wrapText(line.text || '', px - B.x - 48);
    lines.slice(0, 5).forEach((t, i) => ctx.fillText(t, B.x + 26, B.y + 44 + i * 24));
    ctx.font = 'bold 12px "Courier New",monospace';
    ctx.fillStyle = '#8c8578';
    ctx.fillText(
      dialogue.i + 1 + '/' + dialogue.lines.length + '  ·  ' + keyName(KB.interact) + ' / SPACE / CLICK: NEXT',
      B.x + 26,
      B.y + B.h - 16
    );
    return;
  }
  ctx.font = 'bold 18px "Courier New",monospace';
  const title = String(dialogue.title || '').toUpperCase();
  const nw = ctx.measureText(title).width + 24;
  ctx.fillStyle = '#7fe3ff';
  ctx.fillRect(B.x + 14, B.y - 16, nw, 30);
  ctx.fillStyle = '#000';
  ctx.fillText(title, B.x + 26, B.y + 5);
  ctx.font = '17px "Courier New",monospace';
  ctx.fillStyle = '#e9e4d4';
  wrapText(dialogue.text || '', B.w - 52)
    .slice(0, 3)
    .forEach((t, i) => ctx.fillText(t, B.x + 26, B.y + 44 + i * 24));
  const labels = ['YES  [' + keyName(KB.interact) + ']', 'NO  [ESC]'];
  dialogue.hover = -1;
  choiceButtons().forEach((r, i) => {
    const over = mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h;
    if (over) dialogue.sel = i;
    const on = dialogue.sel === i;
    ctx.fillStyle = '#000';
    ctx.fillRect(r.x + 4, r.y + 4, r.w, r.h);
    ctx.fillStyle = on ? '#f3c76a' : '#26231f';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = on ? '#000' : '#e9e4d4';
    ctx.font = 'bold 15px "Courier New",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], r.x + r.w / 2, r.y + 25);
    ctx.textAlign = 'left';
  });
}

// ---------- home village ----------
const VILLAGE = { W: 60, H: 60, fx0: 8, fy0: 8, fx1: 51, fy1: 51, gateX: 29, cx: 29, cy: 29 };
function storyBurned() {
  const v = STORY.village || {};
  return !!story && story.completed >= (v.burnAfterVisit || 1);
}
function ensurePrefab(id) {
  if (!PREFABS[id] && WT_PREFABS_DEFAULT && WT_PREFABS_DEFAULT[id])
    PREFABS[id] = JSON.parse(JSON.stringify(WT_PREFABS_DEFAULT[id]));
  return !!PREFABS[id];
}
/** Char a placed prefab: drop most of the roof, break the walls down to stubs, blacken everything. */
function burnPrefab(inst, keepRoof) {
  const char = (c, k) => mixColor(mixColor(c, '#1c1917', 0.7), k > 1 ? '#3b3530' : '#000000', Math.abs(1 - k));
  inst.boxes = inst.boxes.filter(b => b.part !== 'roof' || rnd() < keepRoof);
  for (const b of inst.boxes) {
    if (b.part === 'wall' || b.part === 'prop') {
      const f = 0.25 + rnd() * 0.5;
      b.h = Math.max(0.12, b.h * f);
      b.z1 = b.z0 + b.h;
    } else if (b.part === 'roof') {
      // a collapsed roof section lying on the floor
      b.z0 = inst.z + 0.14;
      b.z1 = b.z0 + Math.min(b.h, 0.2);
      b.h = b.z1 - b.z0;
    }
    b.color = char(b.color, 0.75 + rnd() * 0.35);
  }
  inst.burned = true;
}
function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
function buildVillage(burned) {
  const V = VILLAGE;
  const keepRnd = rnd;
  rnd = mulberry32(((STORY.village && STORY.village.seed) || 1207) | 0); // same layout every visit
  newMap(V.W, V.H, 0);
  for (const id of ['fountain', 'market_stall', 'village_fence', 'village_gate', 'timber_cabin', 'stone_outpost'])
    ensurePrefab(id);
  const inside = (x, y) => x > V.fx0 && x < V.fx1 && y > V.fy0 && y < V.fy1;
  const set = (x, y, t) => {
    if (x >= 0 && y >= 0 && x < V.W && y < V.H) map[y * V.W + x] = t;
  };
  // plaza around the fountain, and roads out to the fence on all four sides
  for (let y = V.cy - 5; y <= V.cy + 6; y++) for (let x = V.cx - 5; x <= V.cx + 6; x++) set(x, y, 3);
  for (let y = 0; y < V.H; y++)
    for (const x of [V.cx, V.cx + 1]) if (y < V.cy - 5 || (y > V.cy + 6 && y < V.fy1)) set(x, y, 9);
  for (let x = V.fx0 + 1; x < V.fx1; x++)
    for (const y of [V.cy, V.cy + 1]) if (x < V.cx - 5 || x > V.cx + 6) set(x, y, 9);
  // houses (doors face the plaza) and the market east of the plaza
  /** @type {[string, number, number, number][]} */
  const houses = [
    ['timber_cabin', 12, 12, 0],
    ['timber_cabin', 19, 12, 0],
    ['stone_outpost', 12, 19, 0],
    ['timber_cabin', 37, 12, 0],
    ['stone_outpost', 44, 12, 0],
    ['timber_cabin', 44, 19, 0],
    ['timber_cabin', 12, 38, 2],
    ['stone_outpost', 12, 45, 2],
    ['timber_cabin', 19, 45, 2],
    ['timber_cabin', 37, 45, 2],
    ['stone_outpost', 44, 45, 2],
  ];
  const stalls = [
    [37, 33],
    [41, 33],
    [37, 37],
    [41, 37],
  ];
  const blocked = new Uint8Array(V.W * V.H);
  const block = (x0, y0, w, d, pad) => {
    for (let y = y0 - pad; y < y0 + d + pad; y++)
      for (let x = x0 - pad; x < x0 + w + pad; x++)
        if (x >= 0 && y >= 0 && x < V.W && y < V.H) blocked[y * V.W + x] = 1;
  };
  const ruins = [];
  const fountain = addPrefabInstance('fountain', V.cx - 1, V.cy - 1, 0);
  block(V.cx - 1, V.cy - 1, 3, 3, 1);
  if (fountain && burned) for (const b of fountain.boxes) b.color = mixColor(b.color, '#2b2623', 0.4);
  for (const [id, x, y, rot] of houses) {
    const inst = addPrefabInstance(id, x, y, rot);
    block(x, y, 5, 5, 1);
    if (inst && burned) {
      burnPrefab(inst, 0.15);
      ruins.push(inst);
    }
  }
  for (const [x, y] of stalls) {
    const inst = addPrefabInstance('market_stall', x, y, 0);
    block(x, y, 3, 2, 1);
    if (inst && burned) {
      burnPrefab(inst, 0.1);
      ruins.push(inst);
    }
  }
  // fence around the village with a small gate on the north side, toward the dungeon road
  for (let x = V.fx0; x <= V.fx1; x++)
    for (const y of [V.fy0, V.fy1]) {
      if (y === V.fy0 && (x === V.gateX || x === V.gateX + 1)) continue;
      if (!burned) addPrefabInstance('village_fence', x, y, 0);
      else if (x % 4 === 0) burnPrefab(addPrefabInstance('village_fence', x, y, 0), 0);
      blocked[y * V.W + x] = 1;
    }
  for (let y = V.fy0 + 1; y < V.fy1; y++)
    for (const x of [V.fx0, V.fx1]) {
      if (!burned) addPrefabInstance('village_fence', x, y, 1);
      else if (y % 4 === 0) burnPrefab(addPrefabInstance('village_fence', x, y, 1), 0);
      blocked[y * V.W + x] = 1;
    }
  const gateInst = addPrefabInstance('village_gate', V.gateX, V.fy0, 0);
  if (gateInst && burned) burnPrefab(gateInst, 0);
  // market goods and a few household containers
  for (const [type, x, y] of [
    ['crate', 45, 34],
    ['barrel', 45, 35],
    ['crate', 45, 38],
    ['barrel', 36, 40],
  ])
    if (!burned) addProp(type, x, y);
  // trees: dense forest outside the fence (the north road stays clear), a few inside
  for (let y = 0; y < V.H; y++)
    for (let x = 0; x < V.W; x++) {
      const i = y * V.W + x;
      if (map[i] !== 0 || blocked[i]) continue;
      const out = !inside(x, y) && !(x >= V.fx0 && x <= V.fx1 && (y === V.fy0 || y === V.fy1));
      const edge = x === 0 || y === 0 || x === V.W - 1 || y === V.H - 1;
      const p = edge ? 1 : out ? 0.38 : 0.035;
      if (rnd() < p) map[i] = 2;
    }
  if (burned) {
    // scorched ground around the ruins and along the fence line, charred trees inside and near the fence
    for (let y = 0; y < V.H; y++)
      for (let x = 0; x < V.W; x++) {
        const i = y * V.W + x;
        const nearFence =
          x >= V.fx0 - 3 &&
          x <= V.fx1 + 3 &&
          y >= V.fy0 - 3 &&
          y <= V.fy1 + 3 &&
          !(inside(x, y) && x > V.fx0 + 3 && x < V.fx1 - 3 && y > V.fy0 + 3 && y < V.fy1 - 3);
        if (map[i] === 2 && (inside(x, y) || (nearFence && rnd() < 0.55))) map[i] = 13;
        else if (map[i] === 0 && (blocked[i] ? rnd() < 0.8 : inside(x, y) ? rnd() < 0.3 : nearFence && rnd() < 0.25))
          map[i] = 14;
      }
  }
  rnd = keepRnd;
  // the village is home: everything inside the fence starts explored
  for (let y = V.fy0 - 2; y <= V.fy1 + 2; y++) for (let x = V.fx0 - 2; x <= V.fx1 + 2; x++) seen[y * V.W + x] = 1;
  story.ruins = ruins;
  story.gate = { x: V.gateX + 1, y: V.fy0 + 0.5 };
  gate = { x: V.gateX + 1, y: V.fy0 + 0.5, label: 'GATE' };
  story.gateArmed = true;
  placeParty(V.cx, V.cy + 3);
}

// ---------- goblin dungeon ----------
function storyDungeonSeed() {
  // randomised for now (the designer will fix this map later); kept per visit so a reload of the same visit matches
  if (!story.seeds[story.visits]) story.seeds[story.visits] = (rnd() * 0x7fffffff) | 0;
  return story.seeds[story.visits];
}
function storyFloorTile(r, nearX, nearY, maxR, avoid) {
  let best = null,
    bd = Infinity;
  for (let y = r.y + 1; y < r.y + r.h - 1; y++)
    for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
      if (map[y * MW + x] !== 3 || decks.get(y * MW + x)) continue;
      if (avoid && avoid(x, y)) continue;
      // keep clear of steps: all four neighbours walkable at the same height
      let flat = true;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (map[(y + dy) * MW + x + dx] !== 3 || elev[(y + dy) * MW + x + dx] !== elev[y * MW + x]) flat = false;
      if (!flat) continue;
      const d = Math.hypot(x - nearX, y - nearY);
      if (d < bd && d <= maxR) {
        bd = d;
        best = [x, y];
      }
    }
  return best;
}
function buildStoryDungeon() {
  const D = STORY.dungeon || {};
  const seed = storyDungeonSeed();
  const rooms = generateRoomDungeon(seed);
  const order = rooms.map((r, i) => i).sort((a, b) => rooms[a].cx + rooms[a].cy - (rooms[b].cx + rooms[b].cy));
  let r0 = rooms[order[0]];
  const boss = rooms.find(r => r.role === 'central') || rooms[order[order.length - 1]];
  if (r0 === boss) r0 = rooms[order[1]] || r0;
  boss.role = 'treasure_hall';
  placeParty(r0.cx, r0.cy);
  applyDungeonVerticalityAndArchitecture(rooms, seed, [r0.cx, r0.cy]);
  const foe = EN[D.enemy] ? D.enemy : 'grunt',
    bossType = EN[D.boss] ? D.boss : 'brute';
  const spawnIn = (type, r, x, y) => {
    spawnEnemy(type, x + 0.5, y + 0.5);
    const e = ents[ents.length - 1];
    e.z = elevAt(x, y);
    e.room = rooms.indexOf(r);
    return e;
  };
  const [lo, hi] = Array.isArray(D.enemiesPerRoom) ? D.enemiesPerRoom : [2, 3];
  const kinds = Object.keys(PR).filter(k => k !== 'chest');
  for (const r of rooms) {
    if (r === r0) continue;
    if (r !== boss) {
      const n = ri(lo, hi);
      for (let k = 0; k < n; k++) {
        const t = storyFloorTile(r, ri(r.x + 2, r.x + r.w - 3), ri(r.y + 2, r.y + r.h - 3), 6);
        if (t) spawnIn(foe, r, t[0], t[1]);
      }
    }
    const pt = storyFloorTile(r, r.x + 1, r.y + r.h - 2, 4, (x, y) => !!propAt(x, y));
    if (pt && kinds.length && rnd() < 0.7) addProp(kinds[ri(0, kinds.length - 1)], pt[0], pt[1]);
  }
  // the big room: the main chest at the back, guarded by the troll and goblins
  const ct = storyFloorTile(boss, boss.cx, boss.y + 2, 99) || [boss.cx, boss.cy];
  const chest = addProp('chest', ct[0], ct[1]);
  if (chest) {
    chest.inv = [];
    chest.main = true;
    const pool = [];
    for (const [id, n] of parseList(LT.table)) for (let k = 0; k < n; k++) pool.push(id);
    for (let k = 0; k < (D.treasureRolls || 3) && pool.length; k++)
      autoPlace(chest, pool[Math.floor(rnd() * pool.length)]);
    if (!chest.inv.length && IT.health_potion) autoPlace(chest, 'health_potion');
  }
  story.mainChest = chest;
  story.mainChestOpened = false;
  story.exitBlock = null;
  story.exitArmed = true;
  story.bossRoom = boss;
  const bt = storyFloorTile(boss, boss.cx, boss.cy, 99, (x, y) => Math.hypot(x - ct[0], y - ct[1]) < 2);
  if (bt) spawnIn(bossType, boss, bt[0], bt[1]);
  for (let k = 0; k < (D.bossRoomEnemies || 0); k++) {
    const t = storyFloorTile(
      boss,
      ri(boss.x + 2, boss.x + boss.w - 3),
      ri(boss.y + 2, boss.y + boss.h - 3),
      6,
      (x, y) => !!propAt(x, y)
    );
    if (t) spawnIn(foe, boss, t[0], t[1]);
  }
  gate = null;
}
function spawnExitBlock() {
  const c = story.mainChest,
    r = story.bossRoom;
  if (!c || !r) return;
  const t = storyFloorTile(
    r,
    c.x + 0.5 + (r.cx - c.x) * 0.25,
    c.y + 0.5 + (r.cy - c.y) * 0.25,
    99,
    (x, y) => !!propAt(x, y) || Math.hypot(x - c.x, y - c.y) < 1.5
  ) || [c.x, c.y + 2];
  story.exitBlock = { x: t[0] + 0.5, y: t[1] + 0.5, z: elevAt(t[0], t[1]), t: 0 };
  banner('TREASURE LOOTED', '#7fe3ff');
  sfx('level_up');
}

// ---------- flow between village and dungeon ----------
function enterStoryDungeon() {
  story.visits++;
  depth = 1;
  enterFloor();
  storyTrigger('dungeonEnter');
}
function finishStoryDungeon() {
  story.completed = Math.max(story.completed, story.visits);
  storyTrigger('dungeonComplete', () => {
    depth = 0;
    enterFloor();
    for (const m of party) {
      if (m.hp <= 0) m.hp = Math.max(1, m.maxhp * 0.5);
    }
    storyTrigger('villageReturn');
  });
}
/** Called from enterFloor when a story run is active. */
function buildStoryFloor() {
  if (depth === 0) {
    const burned = storyBurned();
    buildVillage(burned);
    banner(burned ? 'THE VILLAGE · BURNED' : 'HOME VILLAGE', burned ? '#e14b4b' : '#f3c76a');
  } else {
    buildStoryDungeon();
    banner('DUNGEON · VISIT ' + story.visits, '#f3c76a');
  }
  if (ctrl) computeVis(); // a dialogue can freeze the first frame, so light the floor now
}
function updateStory(dt) {
  if (!story || !ctrl || dialogue) return;
  if (depth === 0 && story.gate) {
    const d = Math.hypot(ctrl.x - story.gate.x, ctrl.y - story.gate.y);
    if (d > 2.4) story.gateArmed = true;
    if (d < 1.3 && story.gateArmed) {
      story.gateArmed = false;
      const P = STORY.prompts || {};
      openChoice(P.gateTitle || 'Gate', P.gate || 'Explore the dungeon?', enterStoryDungeon);
    }
    if (story.ruins && story.ruins.length) {
      story.smokeT -= dt;
      if (story.smokeT <= 0) {
        story.smokeT = 0.35;
        const r = story.ruins[Math.floor(rnd() * story.ruins.length)];
        fx.push({
          kind: 'dark_smoke',
          x: r.x + rnd() * r.w,
          y: r.y + rnd() * r.d,
          z: 18 + rnd() * 10,
          vx: 0.3,
          vy: -0.1,
          vz: 18 + rnd() * 10,
          size: 14 + rnd() * 12,
          c: ['#1c1917', '#2b2623', '#3b3530'][Math.floor(rnd() * 3)],
          t: 2.4,
          dur: 2.4,
        });
      }
    }
  }
  if (depth > 0) {
    const c = story.mainChest;
    if (c && openProp === c) story.mainChestOpened = true;
    if (c && !story.exitBlock && story.mainChestOpened && c.inv.length === 0) spawnExitBlock();
    const b = story.exitBlock;
    if (b) {
      b.t += dt;
      const d = Math.hypot(ctrl.x - b.x, ctrl.y - b.y);
      if (d > 1.8) story.exitArmed = true;
      if (d < 0.85 && story.exitArmed) {
        story.exitArmed = false;
        const P = STORY.prompts || {};
        openChoice(P.exitTitle || 'Dungeon cleared', P.exit || 'Return to the village?', finishStoryDungeon);
      }
    }
  }
}
// The exit block is deliberately non-diegetic: a flat, glowing UI-colored cube that spins in place.
function drawStoryWorld() {
  if (!story || !story.exitBlock || depth === 0) return;
  const b = story.exitBlock;
  if (!seen[Math.floor(b.y) * MW + Math.floor(b.x)]) return;
  const bob = Math.sin(b.t * 3) * 6;
  const s = toScreenZ(b.x, b.y, b.z);
  const cy = s.y - 44 * ZS + bob,
    r = 24 * ZS,
    a = b.t * 1.6;
  const pts = [0, 1, 2, 3].map(i => [Math.cos(a + (i * Math.PI) / 2) * r, Math.sin(a + (i * Math.PI) / 2) * r * 0.5]);
  ctx.fillStyle = 'rgba(127,227,255,.22)';
  ctx.fillRect(s.x - 22 * ZS, s.y - 6, 44 * ZS, 12);
  const face = (top, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(s.x + px, cy + py + top) : ctx.moveTo(s.x + px, cy + py + top)));
    ctx.closePath();
    ctx.fill();
  };
  // sides
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = pts[i],
      [bx, by] = pts[(i + 1) % 4];
    if (ay + by < 0) continue;
    ctx.fillStyle = i % 2 ? '#3fb8d8' : '#5fd0ee';
    ctx.beginPath();
    ctx.moveTo(s.x + ax, cy + ay - r);
    ctx.lineTo(s.x + bx, cy + by - r);
    ctx.lineTo(s.x + bx, cy + by + r * 0.4);
    ctx.lineTo(s.x + ax, cy + ay + r * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  face(-r, '#bff3ff');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x - r - 4, cy - r * 1.8, r * 2 + 8, r * 2.6);
  ctx.lineWidth = 1;
  label(b.x, b.y, 104 * ZS + bob, 'FINISH EXPLORING', '#7fe3ff', '#000');
}
/** The story start kit for the character card: [[item id, count], ...]. */
function storyKitList(slot) {
  const m = makeMember(slot, false);
  applyStoryStartKit(m);
  const out = [];
  for (const id of [m.eq.weapon, m.eq.secondary, m.eq.offhand, m.eq.body]) if (id) out.push([id, 1]);
  for (const e of m.inv) out.push([e.id, 1]);
  return out;
}
