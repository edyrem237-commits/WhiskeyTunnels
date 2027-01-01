// In-engine cutscenes: data/cutscenes/*.json (whiskeytunnels-cutscene-v1), host-authoritative in co-op.
// Supports true world zoom, start-to-end camera easing, follow targets, concurrent tracks with explicit sync,
// real walk speed/stride/elevation, lookAt & anchors, smooth letterbox/colored fades, emotes/poses/fx/shake/music,
// temporary spawned scene actors, multi-line/auto-hold dialogue, deterministic skip end-states, and full guest sync.
const CUTSCENES = window.WT_CUTSCENES_DEFAULT || {};
const CUTSCENE_OPS = new Set([
  'place',
  'face',
  'emote',
  'pose',
  'walk',
  'say',
  'camera',
  'fade',
  'sound',
  'music',
  'fx',
  'shake',
  'spawn',
  'despawn',
  'wait',
  'sync',
]);
/** Active cutscene playback, or null. */
let cutscene = null;
/** Editor / CLI full-screen preview (no play HUD, Esc closes). */
let cutscenePreviewMode = false;
let cutscenePreviewFinished = false;
let cutscenePreviewCli = false;
const cutFade = { a: 0, start: 0, target: 0, t: 0, dur: 0, active: false, color: '#050504' };
const cutBar = { a: 0, target: 0, dur: 0.35 };
const cutCam = {
  x: 0,
  y: 0,
  zoom: 1,
  sx: 0,
  sy: 0,
  sz: 1,
  tx: 0,
  ty: 0,
  tz: 1,
  t: 0,
  dur: 0,
  easeFn: 'out',
  active: false,
  follow: null,
};
const cutWalk = new Map(); // who -> { x0, y0, x1, y1, sp, prog, len, idx, lookAt }
let cutEscT = 0,
  cutSkipVotes = new Set();

function cutsceneMember(who) {
  if (!who) return null;
  const p = (party || []).find(m => m.storyId === who);
  if (p) return p;
  if (cutscene && cutscene.actors && cutscene.actors.has(who)) return cutscene.actors.get(who);
  if (story && typeof residentById === 'function') {
    const r = residentById(who);
    if (r) return r;
  }
  return null;
}
function cutsceneEventLines(eventId) {
  const ev = (STORY.events || []).find(e => e.id === eventId);
  if (!ev) return [];
  const key = raining() && ev.rainLines?.length ? 'rainLines' : 'lines';
  return (ev[key] || []).map(l =>
    l.text.includes('{missing}') ? { ...l, text: l.text.replace('{missing}', lostNames()) } : l
  );
}
function cutsceneEase(k, t) {
  t = clamp(t, 0, 1);
  if (k === 'in') return t * t;
  if (k === 'out') return t * (2 - t);
  if (k === 'inOut') return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return t;
}
function cutsceneFitScene(raw) {
  if (!raw || raw.format !== 'whiskeytunnels-cutscene-v1' || typeof raw.id !== 'string') return null;
  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .filter(s => s && typeof s.op === 'string' && typeof s.at === 'number' && isFinite(s.at))
        .map(s => ({ ...s }))
        .sort((a, b) => a.at - b.at || 0)
    : [];
  return {
    format: 'whiskeytunnels-cutscene-v1',
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : raw.id,
    eventId: typeof raw.eventId === 'string' ? raw.eventId : raw.id,
    placeholder: !!raw.placeholder,
    map: typeof raw.map === 'string' ? raw.map : 'home',
    steps,
  };
}
function cutsceneScene(id) {
  const s = CUTSCENES[id];
  return s ? cutsceneFitScene(s) : null;
}
/** Resolve a step's position from an optional anchor + dx/dy, falling back to explicit x/y. */
function cutsceneResolvePos(s, refM) {
  let bx = typeof s.x === 'number' ? s.x : refM ? refM.x : camX;
  let by = typeof s.y === 'number' ? s.y : refM ? refM.y : camY;
  if (s.anchor) {
    const a = cutsceneMember(s.anchor);
    if (a) {
      bx = a.x;
      by = a.y;
    } else if (
      typeof homeSpot === 'function' &&
      (s.anchor === 'square' || s.anchor === 'church' || s.anchor === 'gate')
    ) {
      const h = homeSpot(s.anchor);
      if (h) {
        bx = h.x;
        by = h.y;
      }
    }
    if (typeof s.dx === 'number') bx += s.dx;
    if (typeof s.dy === 'number') by += s.dy;
  }
  return { x: bx, y: by };
}
/** True world zoom factor for beginWorld() and culling. Always 1 outside cutscenes. */
function cutsceneZoom() {
  return cutscene ? clamp(cutCam.zoom, 0.55, 1.8) : 1;
}
/** Advance ambient world systems during cutscenes without running combat, AI, or wave logic. */
function cutsceneAmbientTick(dt) {
  if (!cutscene) return;
  time += dt;
  if (typeof syncAirships === 'function') syncAirships();
  if (typeof updateWeatherAndTime === 'function') updateWeatherAndTime(dt);
  if (typeof tickFx === 'function') tickFx(dt);
  if (typeof tickPuddles === 'function') tickPuddles(dt);
}
/** Merge shipped scenes with designer edits from `wt-cutscenes-v1` (editor preview + CLI). */
function cutsceneApplySavedOverrides(extra) {
  const merged = {};
  for (const [id, raw] of Object.entries(window.WT_CUTSCENES_DEFAULT || {})) {
    const s = cutsceneFitScene(raw);
    if (s) merged[id] = s;
  }
  try {
    const saved = JSON.parse(localStorage.getItem('wt-cutscenes-v1') || '{}');
    for (const [id, v] of Object.entries(saved)) {
      if (v && v.format === 'whiskeytunnels-cutscene-v1') {
        const s = cutsceneFitScene(v);
        if (s) merged[id] = s;
      }
    }
  } catch {
    /* ignore */
  }
  if (extra && typeof extra === 'object')
    for (const [id, v] of Object.entries(extra)) {
      const s = cutsceneFitScene(v);
      if (s) merged[id] = s;
    }
  for (const k of Object.keys(CUTSCENES)) delete CUTSCENES[k];
  Object.assign(CUTSCENES, merged);
}
function cutsceneWhoInScene(scene) {
  const who = new Set(['player']);
  for (const st of scene.steps) if (st.who && st.op !== 'spawn' && st.op !== 'despawn') who.add(st.who);
  return [...who];
}
function cutsceneEnsurePartyForScene(scene) {
  for (const id of cutsceneWhoInScene(scene)) {
    if (id === 'player') continue;
    if (party.some(m => m.storyId === id)) continue;
    if (typeof makeCompanion === 'function') {
      const c = makeCompanion(id);
      if (c) party.push(c);
    }
  }
}
function cutsceneFastForwardTo(targetT) {
  if (!cutscene || targetT <= 0) return;
  for (let n = 0; n < 24000 && cutscene && cutscene.t < targetT - 0.05; n++) {
    if (dialogue?.cutscene) dialogueKey(' ');
    else cutsceneTick(1 / 30);
  }
}
function cutscenePreviewClose() {
  if (window.parent !== window) window.parent.postMessage({ t: 'wt-cutscene-preview-done' }, window.location.origin);
  cutscenePreviewMode = false;
  cutscenePreviewFinished = false;
}
function cutscenePreviewOnKey(k) {
  if (!cutscenePreviewMode) return false;
  if (k === 'escape') {
    if (cutscene) endCutscene(true);
    cutscenePreviewClose();
    return true;
  }
  return false;
}
/** Boot campaign home on the real map and play one scene (unsaved editor JSON via localStorage). */
function cutscenePreviewEnterWorld(id, opts = {}) {
  if (!cutsceneScene(id)) {
    if (cutscenePreviewCli) window.__cutscenePreviewDone = true;
    return;
  }
  cutscenePreviewMode = true;
  cutscenePreviewFinished = false;
  sandbox = true;
  menu.style.display = 'none';
  rnd = seededDice(((Math.random() * 2 ** 32) ^ 0x5bd1e995) & 0xffffffff);
  mode = 'dungeon';
  const slot = typeof storyPlayerSlot !== 'undefined' ? { ...storyPlayerSlot, name: 'Preview' } : null;
  if (!slot || !CL[slot.cid]) {
    if (cutscenePreviewCli) window.__cutscenePreviewDone = true;
    return;
  }
  const me = makeMember(slot, false);
  applyClasslessKit(me);
  me.name = 'You';
  me.storyId = 'player';
  downed = [];
  resetTally();
  party = [me];
  if (typeof makeCompanion === 'function')
    for (const cid of Object.keys(STORY.companions || {})) {
      const c = makeCompanion(cid);
      if (c) party.push(c);
    }
  ctrl = me;
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  coins = 0;
  const seed = (rnd() * 0x7fffffff) | 0;
  story = {
    opening: { seen: [], teachers: {}, musician: true },
    visits: 0,
    completed: 0,
    done: {},
    seed,
    map: generateWorldMap(seed),
    captured: [HOME_HEX],
    hex: null,
    burned: false,
    won: false,
    lairOpen: false,
    pending: null,
    overworld: false,
    mainChest: null,
    exitBlock: null,
    gate: null,
    exitArmed: true,
    scenesWatched: {},
  };
  dialogue = null;
  cutscene = null;
  enterFloor();
  state = 'play';
  if (typeof devTime === 'function') devTime('day');
  cutsceneEnsurePartyForScene(cutsceneScene(id));
  const at = +opts.at || 0;
  playCutscene(
    id,
    () => {
      cutscenePreviewFinished = true;
      if (cutscenePreviewCli) window.__cutscenePreviewDone = true;
    },
    { replay: true, preview: true }
  );
  if (at > 0) cutsceneFastForwardTo(at);
}
function cutscenePreviewDrawEndCard() {
  if (!cutscenePreviewFinished) return;
  ctx.save();
  const w = Math.min(360, VW - 48),
    h = 44,
    y = VH - h - 24;
  drawSlate((VW - w) / 2, y, w, h, UI.accent);
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(14, true);
  ctx.textAlign = 'center';
  ctx.fillText('Scene finished · Esc to close', VW / 2, y + 27);
  ctx.restore();
}
function cutsceneWatched(id) {
  return !!(story && story.scenesWatched && story.scenesWatched[id]);
}
function cutsceneMarkWatched(id) {
  if (!story || cutscene?.replay) return;
  story.scenesWatched = story.scenesWatched || {};
  story.scenesWatched[id] = true;
}
function cutsceneFreezeParty() {
  for (const m of party || []) {
    m.vx = m.vy = 0;
    m.ai = true;
    m.cutsceneHold = true;
  }
}
function cutsceneReleaseParty() {
  for (const m of party || []) {
    delete m.cutsceneHold;
    delete m.cutsceneExpr;
    delete m.cutsceneExprUntil;
    if (m.cutscenePose) {
      if (m.cutscenePose === 'guard') m.blocking = false;
      if (m.cutscenePose === 'draw') m.bowDrawing = false;
      delete m.cutscenePose;
    }
    if (m.storyId !== 'player' && m !== ctrl) m.ai = true;
    else if (m === ctrl) m.ai = false;
  }
}
function cutsceneCleanupActors() {
  if (!cutscene || !cutscene.actors) return;
  for (const a of cutscene.actors.values()) {
    const pi = party.indexOf(a);
    if (pi >= 0) party.splice(pi, 1);
    const ei = ents.indexOf(a);
    if (ei >= 0) ents.splice(ei, 1);
  }
  cutscene.actors.clear();
}
function cutsceneApplyEndState() {
  if (!cutscene) return;
  for (const [who, w] of cutWalk.entries()) {
    const m = cutsceneMember(who);
    if (!m) continue;
    m.x = w.x1;
    m.y = w.y1;
    m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
    m.face = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
  }
  const steps = cutscene.scene.steps;
  for (let k = cutscene.i; k < steps.length; k++) {
    const s = steps[k];
    if (s.op === 'place' || s.op === 'walk') {
      const m = cutsceneMember(s.who);
      if (!m || m.cutsceneActor) continue;
      const pos = cutsceneResolvePos(s, m);
      m.x = pos.x;
      m.y = pos.y;
      m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
      if (typeof s.face === 'number') m.face = s.face;
      else if (s.lookAt) {
        const tgt = cutsceneMember(s.lookAt);
        if (tgt) m.face = Math.atan2(tgt.y - m.y, tgt.x - m.x);
      }
      m.vx = m.vy = 0;
    } else if (s.op === 'face') {
      const m = cutsceneMember(s.who);
      if (!m || m.cutsceneActor) continue;
      if (typeof s.face === 'number') m.face = s.face;
      else if (s.lookAt) {
        const tgt = cutsceneMember(s.lookAt);
        if (tgt) m.face = Math.atan2(tgt.y - m.y, tgt.x - m.x);
      }
    }
  }
}
/** Begin playing a scene; onEnd runs when finished or skipped. */
function playCutscene(id, onEnd, opts = {}) {
  const scene = cutsceneScene(id);
  if (!scene || !scene.steps.length) return onEnd && onEnd();
  if (loopPaused && !opts.preview) return onEnd && onEnd();
  freezeInput();
  cutsceneFreezeParty();
  cutWalk.clear();
  cutEscT = 0;
  cutSkipVotes = new Set();
  const startsWithFadeIn = scene.steps.some(s => s.at <= 0.001 && s.op === 'fade' && s.mode === 'in');
  cutFade.a = startsWithFadeIn ? 1 : 0;
  cutFade.start = cutFade.a;
  cutFade.target = 0;
  cutFade.t = 0;
  cutFade.dur = 0;
  cutFade.active = false;
  cutFade.color = '#050504';
  cutBar.a = opts.preview ? 1 : 0;
  cutBar.target = 1;
  const m0 = cutsceneMember('player') || ctrl;
  cutCam.x = cutCam.sx = cutCam.tx = m0 ? m0.x : camX;
  cutCam.y = cutCam.sy = cutCam.ty = m0 ? m0.y : camY;
  cutCam.zoom = cutCam.sz = cutCam.tz = 1;
  cutCam.t = 0;
  cutCam.dur = 0;
  cutCam.easeFn = 'out';
  cutCam.active = false;
  cutCam.follow = null;
  cutscene = {
    id,
    scene,
    t: 0,
    i: 0,
    onEnd: onEnd || null,
    replay: !!opts.replay || !!opts.preview,
    wait: null, // { kind, stepIdx, ... }
    src: opts.src || null,
    preview: !!opts.preview,
    actors: new Map(),
    _say: null,
    _skipVotes: 0,
    _skipNeed: 1,
    _musicDucked: false,
  };
  if (!opts.remote) cutsceneApplyPending();
}
function endCutscene(skipped) {
  if (!cutscene) return;
  const id = cutscene.id;
  const end = cutscene.onEnd;
  const wasDucked = cutscene._musicDucked;
  if (skipped) cutsceneApplyEndState();
  if (dialogue && dialogue.cutscene) dialogue = null;
  cutsceneCleanupActors();
  if (!skipped) cutsceneMarkWatched(id);
  cutsceneReleaseParty();
  cutscene = null;
  cutWalk.clear();
  cutFade.a = 0;
  cutFade.active = false;
  cutBar.a = 0;
  cutBar.target = 0;
  cutCam.active = false;
  cutCam.follow = null;
  cutCam.zoom = 1;
  if (wasDucked && typeof setMusicDuck === 'function') setMusicDuck(false);
  if (typeof MP !== 'undefined' && MP.running) {
    if (MP.role === 'guest' && typeof mpBindGuestCtrl === 'function') mpBindGuestCtrl();
    else if (MP.role === 'host' && typeof mpBindHostCtrl === 'function') mpBindHostCtrl();
    if (MP.role === 'host') MP.transport?.broadcast({ t: 'cut_done' });
  }
  if (end) end();
}
function cutsceneStepDone(idx) {
  if (!cutscene) return;
  cutscene.i = Math.max(cutscene.i, idx + 1);
  cutscene.t = Math.max(cutscene.t, cutscene.scene.steps[idx]?.at || 0);
  if (cutscene.wait && cutscene.wait.stepIdx === idx) cutscene.wait = null;
  cutsceneApplyPending();
}
function cutsceneOpenSay(s, idx) {
  const evId = s.event || cutscene.scene.eventId;
  const allLines = cutsceneEventLines(evId);
  let slice = [];
  let startIdx = 0;
  if (Array.isArray(s.lines) && s.lines.length >= 2) {
    const a = Math.max(0, s.lines[0] | 0),
      b = Math.min(allLines.length - 1, s.lines[1] | 0);
    if (a <= b) {
      startIdx = a;
      slice = allLines.slice(a, b + 1);
    }
  } else {
    startIdx = s.line | 0;
    if (allLines[startIdx]) slice = [allLines[startIdx]];
  }
  if (!slice.length) {
    cutsceneStepDone(idx);
    return;
  }
  const srcKey = raining() && (STORY.events || []).find(e => e.id === evId)?.rainLines?.length ? 'rainLines' : 'lines';
  const hold = s.hold > 0 ? s.hold : 0;
  cutscene._say = { ev: evId, from: startIdx, to: startIdx + slice.length - 1, key: srcKey, hold };
  const onDone = () => {
    if (cutscene) cutscene._say = null;
    if (hold > 0) cutscene.i = Math.max(cutscene.i, idx + 1);
    else cutsceneStepDone(idx);
  };
  openDialogue(slice, onDone, ['story', 'events', evId, srcKey], startIdx);
  dialogue.cutscene = true;
  if (hold > 0) {
    dialogue.autoHold = hold;
    cutscene.i = Math.max(cutscene.i, idx + 1);
  } else {
    cutscene.wait = { kind: 'say', stepIdx: idx };
  }
}
function cutsceneSpawnFx(s) {
  if (typeof fx === 'undefined' || !Array.isArray(fx)) return;
  const ref = s.who ? cutsceneMember(s.who) : null;
  const pos = cutsceneResolvePos(s, ref);
  const kind = s.kind || 'puff';
  const count = Math.min(24, Math.max(1, s.count | 0 || 6));
  const color = s.color || (kind === 'spark' ? '#f5d27a' : kind === 'fire' ? '#ff8a3d' : '#d9c79a');
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const r = (s.radius || 0.4) * Math.random();
    fx.push({
      kind: kind === 'dust' ? 'puff' : kind,
      x: pos.x + Math.cos(a) * r,
      y: pos.y + Math.sin(a) * r,
      t: s.dur > 0 ? s.dur : 0.45,
      c: color,
    });
  }
}
function cutsceneSpawnActor(s) {
  if (!cutscene || !s.who) return;
  if (cutscene.actors.has(s.who)) return;
  const pos = cutsceneResolvePos(s, null);
  let actor = null;
  if (s.kind === 'enemy' && typeof spawnEnemy === 'function') {
    spawnEnemy(s.type || 'grunt', pos.x, pos.y, s.level || 1);
    actor = ents[ents.length - 1];
    if (actor) {
      actor.storyId = s.who;
      actor.cutsceneActor = true;
      actor.face = typeof s.face === 'number' ? s.face : Math.PI;
    }
  } else if (typeof makeCompanion === 'function') {
    actor = makeCompanion(s.id || s.who);
    if (actor) {
      actor.storyId = s.who;
      actor.cutsceneActor = true;
      actor.cutsceneHold = true;
      actor.ai = true;
      actor.x = pos.x;
      actor.y = pos.y;
      actor.z = elevAt(Math.floor(pos.x), Math.floor(pos.y));
      actor.face = typeof s.face === 'number' ? s.face : 0;
      party.push(actor);
    }
  }
  if (actor) cutscene.actors.set(s.who, actor);
}
function cutsceneDespawnActor(who) {
  if (!cutscene || !cutscene.actors.has(who)) return;
  const a = cutscene.actors.get(who);
  cutscene.actors.delete(who);
  const pi = party.indexOf(a);
  if (pi >= 0) party.splice(pi, 1);
  const ei = ents.indexOf(a);
  if (ei >= 0) ents.splice(ei, 1);
}
function cutsceneDoStep(s, idx) {
  const who = s.who;
  const m = who ? cutsceneMember(who) : null;
  const block = s.wait !== false;
  if (s.op === 'place' && m) {
    const pos = cutsceneResolvePos(s, m);
    m.x = pos.x;
    m.y = pos.y;
    m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
    if (typeof s.face === 'number') m.face = s.face;
    else if (s.lookAt) {
      const tgt = cutsceneMember(s.lookAt);
      if (tgt) m.face = Math.atan2(tgt.y - m.y, tgt.x - m.x);
    }
    m.vx = m.vy = 0;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'face' && m) {
    if (typeof s.face === 'number') m.face = s.face;
    else if (s.lookAt) {
      const tgt = cutsceneMember(s.lookAt);
      if (tgt) m.face = Math.atan2(tgt.y - m.y, tgt.x - m.x);
    }
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'emote' && m) {
    m.cutsceneExpr = s.expression || 'talk';
    m.cutsceneExprUntil = s.dur > 0 ? cutscene.t + s.dur : Infinity;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'pose' && m) {
    if (m.cutscenePose === 'guard') m.blocking = false;
    if (m.cutscenePose === 'draw') m.bowDrawing = false;
    m.cutscenePose = s.pose || 'idle';
    if (m.cutscenePose === 'guard') m.blocking = true;
    else if (m.cutscenePose === 'draw') m.bowDrawing = true;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'walk' && m) {
    const pos = cutsceneResolvePos(s, m);
    const sp = s.speed > 0 ? s.speed : 2;
    const len = Math.hypot(pos.x - m.x, pos.y - m.y);
    if (len < 0.01) {
      cutsceneStepDone(idx);
      return;
    }
    cutWalk.set(who, {
      x0: m.x,
      y0: m.y,
      x1: pos.x,
      y1: pos.y,
      sp,
      prog: 0,
      len,
      idx,
      lookAt: s.lookAt || null,
    });
    if (block) cutscene.wait = { kind: 'walk', who, stepIdx: idx };
    else cutscene.i = Math.max(cutscene.i, idx + 1);
    return;
  }
  if (s.op === 'say') {
    cutsceneOpenSay(s, idx);
    return;
  }
  if (s.op === 'camera') {
    const ref = s.who ? cutsceneMember(s.who) : null;
    const pos =
      typeof s.x === 'number' || s.anchor
        ? cutsceneResolvePos(s, ref)
        : ref
          ? { x: ref.x, y: ref.y }
          : { x: cutCam.tx, y: cutCam.ty };
    cutCam.follow = s.follow || null;
    cutCam.sx = cutCam.x;
    cutCam.sy = cutCam.y;
    cutCam.sz = cutCam.zoom;
    cutCam.tx = pos.x;
    cutCam.ty = pos.y;
    cutCam.tz = typeof s.zoom === 'number' ? clamp(s.zoom, 0.55, 1.8) : cutCam.tz;
    cutCam.easeFn = s.ease || 'out';
    cutCam.t = 0;
    cutCam.dur = s.dur > 0 ? s.dur : 0;
    if (cutCam.dur > 0) {
      cutCam.active = true;
      if (block) cutscene.wait = { kind: 'camera', stepIdx: idx };
      else cutscene.i = Math.max(cutscene.i, idx + 1);
      return;
    }
    cutCam.active = false;
    cutCam.x = cutCam.tx;
    cutCam.y = cutCam.ty;
    cutCam.zoom = cutCam.tz;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'fade') {
    cutFade.color = typeof s.color === 'string' ? s.color : '#050504';
    cutFade.start = cutFade.a;
    cutFade.target = s.mode === 'out' ? 1 : 0;
    cutFade.t = 0;
    cutFade.dur = s.dur > 0 ? s.dur : 0;
    if (cutFade.dur > 0) {
      cutFade.active = true;
      if (block) cutscene.wait = { kind: 'fade', stepIdx: idx, mode: s.mode };
      else cutscene.i = Math.max(cutscene.i, idx + 1);
      return;
    }
    cutFade.active = false;
    cutFade.a = cutFade.target;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'sound' && typeof sfx === 'function') {
    sfx(s.id, m || cutsceneMember('player') || ctrl);
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'music') {
    if (s.mode === 'duck') {
      cutscene._musicDucked = true;
      if (typeof setMusicDuck === 'function') setMusicDuck(true);
    } else if (s.mode === 'restore') {
      cutscene._musicDucked = false;
      if (typeof setMusicDuck === 'function') setMusicDuck(false);
    } else if (s.mode === 'play' && s.id && typeof playMusic === 'function') {
      playMusic(s.id);
    }
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'fx') {
    cutsceneSpawnFx(s);
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'shake' && typeof joltCamera === 'function') {
    joltCamera(typeof s.power === 'number' ? s.power : 0.7);
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'spawn') {
    cutsceneSpawnActor(s);
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'despawn') {
    cutsceneDespawnActor(who);
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'sync') {
    if (cutWalk.size > 0 || cutCam.active || cutFade.active) {
      cutscene.wait = { kind: 'sync', stepIdx: idx };
      return;
    }
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'wait' && s.dur > 0) {
    cutscene.wait = { kind: 'wait', stepIdx: idx, t: 0, dur: s.dur };
    return;
  }
  cutsceneStepDone(idx);
}
function cutsceneApplyPending() {
  if (!cutscene || cutscene.wait) return;
  const steps = cutscene.scene.steps;
  for (let k = cutscene.i; k < steps.length; k++) {
    const s = steps[k];
    if (s.at > cutscene.t + 0.001) break;
    cutsceneDoStep(s, k);
    if (cutscene.wait) return;
  }
  if (cutscene.i >= steps.length && cutWalk.size === 0 && !cutCam.active && !cutFade.active) endCutscene(false);
}
function cutsceneTickTracks(dt) {
  // Smooth letterbox bar slide
  cutBar.a = Math.min(cutBar.target, cutBar.a + dt / cutBar.dur);
  // Concurrent actor walks with real speed, stride animation, and ground elevation
  for (const [who, w] of [...cutWalk.entries()]) {
    const m = cutsceneMember(who);
    if (!m) {
      cutWalk.delete(who);
      if (cutscene.wait?.kind === 'walk' && cutscene.wait.who === who) cutsceneStepDone(cutscene.wait.stepIdx);
      continue;
    }
    const prevP = w.prog;
    w.prog = Math.min(1, w.prog + (w.sp * dt) / w.len);
    const stepDist = (w.prog - prevP) * w.len;
    m.x = w.x0 + (w.x1 - w.x0) * w.prog;
    m.y = w.y0 + (w.y1 - w.y0) * w.prog;
    m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
    m.face = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
    const strideBefore = m.stride || 0;
    const stepLen = typeof AUD !== 'undefined' && AUD.stepDistance ? AUD.stepDistance : 0.72;
    m.stride = strideBefore + stepDist;
    if (m.stride >= stepLen) {
      m.stride -= stepLen;
      m.leftStep = !m.leftStep;
    }
    if (typeof updateWalkBob === 'function') updateWalkBob(m, dt, stepDist, strideBefore);
    if (w.prog >= 1) {
      if (w.lookAt) {
        const tgt = cutsceneMember(w.lookAt);
        if (tgt) m.face = Math.atan2(tgt.y - m.y, tgt.x - m.x);
      }
      cutWalk.delete(who);
      if (cutscene.wait?.kind === 'walk' && cutscene.wait.who === who) cutsceneStepDone(cutscene.wait.stepIdx);
    }
  }
  // Settle walk bob for idle actors and expire timed emotes
  for (const m of party || []) {
    if (!cutWalk.has(m.storyId) && typeof updateWalkBob === 'function') updateWalkBob(m, dt, 0, m.stride || 0);
    if (m.cutsceneExprUntil && cutscene.t >= m.cutsceneExprUntil) {
      delete m.cutsceneExpr;
      delete m.cutsceneExprUntil;
    }
  }
  // Concurrent camera transition (start -> target easing) or smooth follow
  if (cutCam.active) {
    cutCam.t = Math.min(cutCam.dur, cutCam.t + dt);
    const p = cutsceneEase(cutCam.easeFn, cutCam.dur > 0 ? cutCam.t / cutCam.dur : 1);
    cutCam.x = cutCam.sx + (cutCam.tx - cutCam.sx) * p;
    cutCam.y = cutCam.sy + (cutCam.ty - cutCam.sy) * p;
    cutCam.zoom = cutCam.sz + (cutCam.tz - cutCam.sz) * p;
    if (cutCam.t >= cutCam.dur) {
      cutCam.active = false;
      cutCam.x = cutCam.tx;
      cutCam.y = cutCam.ty;
      cutCam.zoom = cutCam.tz;
      if (cutscene.wait?.kind === 'camera') cutsceneStepDone(cutscene.wait.stepIdx);
    }
  } else if (cutCam.follow) {
    const ref = cutsceneMember(cutCam.follow);
    if (ref) {
      const k = 1 - Math.exp(-dt * 5);
      cutCam.x += (ref.x - cutCam.x) * k;
      cutCam.y += (ref.y - cutCam.y) * k;
    }
  }
  // Concurrent fade transition
  if (cutFade.active) {
    cutFade.t = Math.min(cutFade.dur, cutFade.t + dt);
    const p = cutFade.dur > 0 ? cutFade.t / cutFade.dur : 1;
    cutFade.a = cutFade.start + (cutFade.target - cutFade.start) * p;
    if (cutFade.t >= cutFade.dur) {
      cutFade.active = false;
      cutFade.a = cutFade.target;
      if (cutscene.wait?.kind === 'fade') cutsceneStepDone(cutscene.wait.stepIdx);
    }
  }
  // Auto-advance non-blocking held dialogue
  if (dialogue?.cutscene && dialogue.autoHold > 0) {
    dialogue.autoHold -= dt;
    if (dialogue.autoHold <= 0) advanceDialogue();
  }
}
function cutsceneTick(dt) {
  if (!cutscene) return false;
  if (MP.running && MP.role === 'guest') {
    cutBar.a = Math.min(cutBar.target, cutBar.a + dt / cutBar.dur);
    return true;
  }
  cutsceneTickTracks(dt);
  if (!cutscene) return true;
  if (cutscene.wait?.kind === 'say') return true;
  if (cutscene.wait?.kind === 'walk' || cutscene.wait?.kind === 'camera' || cutscene.wait?.kind === 'fade') return true;
  if (cutscene.wait?.kind === 'sync') {
    if (cutWalk.size === 0 && !cutCam.active && !cutFade.active) cutsceneStepDone(cutscene.wait.stepIdx);
    return true;
  }
  if (cutscene.wait?.kind === 'wait') {
    cutscene.wait.t += dt;
    if (cutscene.wait.t >= cutscene.wait.dur) cutsceneStepDone(cutscene.wait.stepIdx);
    return true;
  }
  cutscene.t += dt;
  cutsceneApplyPending();
  return true;
}
function cutsceneCamera() {
  if (!cutscene) return;
  camX = cutCam.x;
  camY = cutCam.y;
  camSX = (camX - camY) * HW;
  camSY = (camX + camY) * HH - elevAt(Math.floor(camX), Math.floor(camY)) * Z_PX;
  const t = performance.now() - joltAt,
    k = 1 - t / 900;
  if (k > 0) {
    camSX += Math.sin(t * 0.09) * 22 * joltPower * k * k;
    camSY += Math.cos(t * 0.13) * 17 * joltPower * k * k;
  }
}
function cutsceneDrawSkipHud() {
  if (!cutscene || cutscenePreviewMode) return;
  ctx.save();
  const c = cutsceneSkipCount();
  const need = c.need;
  const votes = c.votes;
  if (!cutEscT || cutEscT < 0.08) {
    if (!dialogue) {
      const band = Math.round(VH * 0.09 * clamp(cutBar.a, 0, 1));
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = UI.paper;
      ctx.font = uiText(12);
      ctx.textAlign = 'right';
      const hint = touchOn
        ? 'Hold Skip to skip'
        : typeof padSeen !== 'undefined' && padSeen
          ? 'A: Next  ·  Hold Start: Skip'
          : 'Space / Click: Next  ·  Hold Esc: Skip';
      ctx.fillText(hint, VW - 18, VH - Math.max(12, Math.round(band / 2) - 4));
    }
    ctx.restore();
    return;
  }
  const w = Math.min(320, VW - 40),
    y = VH - 42;
  const pct = clamp(cutEscT / 0.55, 0, 1);
  drawSlate((VW - w) / 2, y, w, 28, pct >= 1 ? UI.accent : UI.iron);
  ctx.fillStyle = UI.accent;
  ctx.globalAlpha = 0.35;
  ctx.fillRect((VW - w) / 2 + 2, y + 2, Math.round((w - 4) * pct), 24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(13, true);
  ctx.textAlign = 'center';
  const msg =
    typeof MP !== 'undefined' && MP.running && need > 1
      ? 'Hold Esc to skip · ' + votes + '/' + need
      : 'Hold Esc to skip';
  ctx.fillText(msg, VW / 2, y + 19);
  ctx.restore();
}
function cutsceneLetterbox(ctx) {
  if (!cutscene) return;
  const band = Math.round(VH * 0.09 * clamp(cutBar.a, 0, 1));
  if (band > 0) {
    ctx.fillStyle = '#050504';
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, VW, band);
    ctx.fillRect(0, VH - band, VW, band);
  }
  if (cutFade.a > 0) {
    ctx.fillStyle = cutFade.color || '#050504';
    ctx.globalAlpha = clamp(cutFade.a, 0, 1);
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
  }
}
function cutsceneSkipCount() {
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'host') {
    return { votes: cutSkipVotes.size, need: 1 + MP.slotOfPeer.size };
  }
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') {
    return { votes: cutscene?._skipVotes || 0, need: cutscene?._skipNeed || 1 };
  }
  return { votes: cutEscT >= 0.55 ? 1 : 0, need: 1 };
}
function cutsceneTrySkip(dt) {
  if (!cutscene) return;
  if (cutscenePreviewMode) return;
  const hold = keys['escape'] || keys[KB.settings];
  if (hold) cutEscT += dt;
  else cutEscT = 0;
  if (cutEscT < 0.55) return;
  if (typeof MP !== 'undefined' && MP.running) {
    if (MP.role === 'guest') {
      MP.transport?.send('host', { t: 'cut_skip' });
      cutscene._skipWant = true;
      return;
    }
    cutSkipVotes.add('host');
    const c = cutsceneSkipCount();
    MP.transport?.broadcast({ t: 'cut_skip_n', votes: c.votes, need: c.need });
    if (cutSkipVotes.size < c.need) return;
  }
  endCutscene(true);
}
function cutsceneKey(k) {
  if (!cutscene) return false;
  if (dialogue && dialogue.cutscene) return dialogueKey(k);
  if (k === KB.interact || k === ' ' || k === 'enter' || k === 'e') cutsceneApplyPending();
  return true;
}
function cutsceneClick() {
  if (!cutscene || dialogue) return;
  cutsceneApplyPending();
}
function cutsceneMpOnMessage(peerId, msg) {
  if (!cutscene || MP.role !== 'host') return;
  if (msg.t === 'cut_skip') {
    cutSkipVotes.add(peerId);
    const c = cutsceneSkipCount();
    MP.transport?.broadcast({ t: 'cut_skip_n', votes: c.votes, need: c.need });
    if (cutSkipVotes.size >= c.need) endCutscene(true);
  }
}
function cutsceneMpApplySnap(snap) {
  if (MP.role !== 'guest') return;
  if (!snap || !snap.cutscene) {
    if (cutscene) endCutscene(true);
    return;
  }
  const sc = snap.cutscene;
  if (!cutscene || cutscene.id !== sc.id) playCutscene(sc.id, null, { replay: true, remote: true });
  if (!cutscene) return;
  cutscene.t = sc.t;
  if (typeof sc.i === 'number') cutscene.i = sc.i;
  if (Array.isArray(sc.cam)) {
    cutCam.x = sc.cam[0];
    cutCam.y = sc.cam[1];
    cutCam.zoom = sc.cam[2];
  }
  if (typeof sc.fade === 'number') cutFade.a = sc.fade;
  if (typeof sc.fadeColor === 'string') cutFade.color = sc.fadeColor;
  if (typeof sc.bar === 'number') cutBar.a = sc.bar;
  cutscene._skipVotes = sc.skipVotes || 0;
  cutscene._skipNeed = sc.skipNeed || 1;
  if (sc.say) {
    const cur = cutscene._say;
    if (!cur || cur.ev !== sc.say.ev || cur.from !== sc.say.from || cur.to !== sc.say.to || !dialogue?.cutscene) {
      cutscene._say = sc.say;
      const lines = cutsceneEventLines(sc.say.ev).slice(sc.say.from, sc.say.to + 1);
      if (lines.length) {
        openDialogue(lines, () => {}, ['story', 'events', sc.say.ev, sc.say.key], sc.say.from);
        dialogue.cutscene = true;
      }
    }
  } else if (dialogue?.cutscene) {
    cutscene._say = null;
    dialogue = null;
  }
}
function cutsceneMpSnap() {
  if (!cutscene) return null;
  const c = cutsceneSkipCount();
  return {
    id: cutscene.id,
    i: cutscene.i,
    t: +cutscene.t.toFixed(2),
    cam: [+cutCam.x.toFixed(2), +cutCam.y.toFixed(2), +cutCam.zoom.toFixed(2)],
    fade: +cutFade.a.toFixed(2),
    fadeColor: cutFade.color,
    bar: +cutBar.a.toFixed(2),
    skipVotes: c.votes,
    skipNeed: c.need,
    say: cutscene._say || null,
  };
}
function cutsceneListWatched() {
  const watched =
    (story && story.scenesWatched) || (typeof campaignSave === 'function' && campaignSave()?.story?.scenesWatched);
  if (!watched) return [];
  return Object.keys(CUTSCENES).filter(id => watched[id] && cutsceneScene(id));
}
function cutsceneReplayFromMenu(id) {
  if (!loadCampaign() || !cutsceneWatched(id)) return;
  sandbox = true;
  depth = 0;
  menu.style.display = 'none';
  state = 'play';
  enterFloor();
  playCutscene(
    id,
    () => {
      sandbox = false;
      showMenu();
    },
    { replay: true }
  );
}
function cutsceneShouldPlayEvent(ev) {
  if (sandbox || devScene) return false;
  return !!(ev && cutsceneScene(ev.id) && !new URLSearchParams(location.search).has('nocutscene'));
}
(function bindScenesMenu() {
  const btn = document.getElementById('scenesButton'),
    dlg = /** @type {HTMLDialogElement} */ (document.getElementById('scenesReplay')),
    list = document.getElementById('scenesList');
  if (!btn || !dlg || !list) return;
  btn.onclick = () => {
    list.replaceChildren();
    for (const sc of cutsceneListWatched()) {
      const scene = cutsceneScene(sc);
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.textContent = (scene?.title || sc) + (scene?.placeholder ? ' · placeholder' : '');
      b.onclick = () => {
        dlg.close();
        cutsceneReplayFromMenu(sc);
      };
      li.append(b);
      list.append(li);
    }
    if (!list.children.length) list.append(Object.assign(document.createElement('li'), { textContent: 'None yet.' }));
    dlg.showModal();
  };
})();
function cutscenePreviewBootFromUrl() {
  const params = new URLSearchParams(location.search);
  const id = params.get('cutscenePreview');
  if (!id) return false;
  cutscenePreviewCli = params.has('cutscenePreviewCli');
  cutsceneApplySavedOverrides();
  document.documentElement.classList.add('cutscene-preview');
  const at = params.get('cutsceneAt');
  requestAnimationFrame(() => cutscenePreviewEnterWorld(id, { at: at ? +at : 0 }));
  return true;
}
if (typeof WT_G !== 'undefined') {
  WT_G.cutsceneFitScene = cutsceneFitScene;
  WT_G.cutsceneApplySavedOverrides = cutsceneApplySavedOverrides;
  WT_G.WT_checkCutscenes = function (scenes, storyEv) {
    const out = [];
    for (const [id, raw] of Object.entries(scenes || {})) {
      const s = cutsceneFitScene(raw);
      if (!s) {
        out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'invalid cutscene file' });
        continue;
      }
      if (s.id !== id) out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'id mismatch' });
      if (s.eventId && storyEv && !storyEv.find(e => e.id === s.eventId))
        out.push({ level: 'warn', path: 'cutscenes.' + id + '.eventId', msg: 'unknown story event ' + s.eventId });
      for (const st of s.steps) {
        if (!CUTSCENE_OPS.has(st.op)) out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'unknown op ' + st.op });
        if (st.op === 'say') {
          const ev = storyEv && storyEv.find(e => e.id === (st.event || s.eventId));
          const evLines = (ev && ev.lines) || [];
          if (Array.isArray(st.lines)) {
            const a = st.lines[0] | 0,
              b = st.lines[1] | 0;
            if (!ev || a < 0 || b < a || !evLines[a] || !evLines[b])
              out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'say lines out of range ' + a + '..' + b });
          } else {
            const li = st.line | 0;
            if (!ev || !evLines[li])
              out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'say references missing line ' + li });
          }
        }
      }
    }
    return out;
  };
}
