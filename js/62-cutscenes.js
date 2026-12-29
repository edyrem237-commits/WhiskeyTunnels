// In-engine cutscenes: data/cutscenes/*.json, host-authoritative in co-op, letterbox + portrait dialogue.
const CUTSCENES = window.WT_CUTSCENES_DEFAULT || {};
/** Active cutscene playback, or null. */
let cutscene = null;
/** Editor / CLI full-screen preview (no play HUD, Esc closes). */
let cutscenePreviewMode = false;
let cutscenePreviewFinished = false;
let cutscenePreviewCli = false;
const cutFade = { a: 0, target: 0, speed: 0 };
const cutCam = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tz: 1, ease: 0 };
const cutWalk = new Map(); // who -> { x0,y0,x1,y1,sp,prog}
let cutEscT = 0,
  cutSkipVotes = new Set();

function cutsceneMember(who) {
  return (party || []).find(m => m.storyId === who) || null;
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
  for (const st of scene.steps) if (st.who) who.add(st.who);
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
  if (!cutscenePreviewMode || cutscene) return;
  ctx.save();
  beginUi();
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
    if (m.storyId !== 'player' && m !== ctrl) m.ai = true;
    else if (m === ctrl) m.ai = false;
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
  cutFade.a = 1;
  cutFade.target = 0;
  cutFade.speed = 0;
  const m0 = cutsceneMember('player') || ctrl;
  cutCam.x = cutCam.tx = m0 ? m0.x : camX;
  cutCam.y = cutCam.ty = m0 ? m0.y : camY;
  cutCam.zoom = cutCam.tz = 1;
  cutCam.ease = 0;
  cutscene = {
    id,
    scene,
    t: 0,
    i: 0,
    onEnd: onEnd || null,
    replay: !!opts.replay || !!opts.preview,
    wait: null, // { kind, stepIdx }
    src: opts.src || null,
    preview: !!opts.preview,
  };
  cutsceneApplyPending();
}
function endCutscene(skipped) {
  if (!cutscene) return;
  const id = cutscene.id;
  const end = cutscene.onEnd;
  if (!skipped) cutsceneMarkWatched(id);
  cutsceneReleaseParty();
  cutscene = null;
  cutWalk.clear();
  cutFade.a = 0;
  if (typeof MP !== 'undefined' && MP.running) {
    if (MP.role === 'guest' && typeof mpBindGuestCtrl === 'function') mpBindGuestCtrl();
    else if (MP.role === 'host' && typeof mpBindHostCtrl === 'function') mpBindHostCtrl();
  }
  if (end) end();
  if (typeof MP !== 'undefined' && MP.role === 'host' && MP.running && skipped)
    MP.transport?.broadcast({ t: 'cut_done' });
}
function cutsceneStepDone(idx) {
  if (!cutscene) return;
  cutscene.i = Math.max(cutscene.i, idx + 1);
  cutscene.t = Math.max(cutscene.t, cutscene.scene.steps[idx]?.at || 0);
  cutscene.wait = null;
  cutsceneApplyPending();
}
function cutsceneDoStep(s, idx) {
  const who = s.who;
  const m = who ? cutsceneMember(who) : null;
  if (s.op === 'place' && m) {
    m.x = s.x;
    m.y = s.y;
    if (typeof s.face === 'number') m.face = s.face;
    m.vx = m.vy = 0;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'face' && m) {
    m.face = s.face;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'emote' && m) {
    m.cutsceneExpr = s.expression || 'talk';
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'walk' && m) {
    const sp = s.speed > 0 ? s.speed : 2;
    const dist = Math.hypot(s.x - m.x, s.y - m.y);
    cutWalk.set(who, { x0: m.x, y0: m.y, x1: s.x, y1: s.y, sp, prog: 0, len: Math.max(0.01, dist), idx });
    cutscene.wait = { kind: 'walk', who, stepIdx: idx };
    return;
  }
  if (s.op === 'say') {
    const lines = cutsceneEventLines(s.event || cutscene.scene.eventId);
    const line = lines[s.line | 0];
    if (!line) {
      cutsceneStepDone(idx);
      return;
    }
    cutscene.wait = { kind: 'say', stepIdx: idx };
    openDialogue(
      [line],
      () => cutsceneStepDone(idx),
      ['story', 'events', s.event || cutscene.scene.eventId, raining() ? 'rainLines' : 'lines'],
      s.line | 0
    );
    dialogue.cutscene = true;
    return;
  }
  if (s.op === 'camera') {
    const ref = s.who ? cutsceneMember(s.who) : null;
    cutCam.tx = typeof s.x === 'number' ? s.x : ref ? ref.x : cutCam.tx;
    cutCam.ty = typeof s.y === 'number' ? s.y : ref ? ref.y : cutCam.ty;
    cutCam.tz = typeof s.zoom === 'number' ? s.zoom : cutCam.tz;
    cutCam.ease = s.dur > 0 ? 0 : 1;
    cutCam.easeK = s.dur > 0 ? 1 / s.dur : 10;
    cutCam.easeFn = s.ease || 'out';
    if (s.dur > 0) {
      cutscene.wait = { kind: 'camera', stepIdx: idx, t: 0, dur: s.dur };
      return;
    }
    cutCam.x = cutCam.tx;
    cutCam.y = cutCam.ty;
    cutCam.zoom = cutCam.tz;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'fade') {
    cutFade.target = s.mode === 'out' ? 1 : 0;
    cutFade.speed = (s.dur > 0 ? 1 / s.dur : 4) * (s.mode === 'out' ? 1 : -1);
    if (s.dur > 0) {
      cutscene.wait = { kind: 'fade', stepIdx: idx, mode: s.mode };
      return;
    }
    cutFade.a = cutFade.target;
    cutsceneStepDone(idx);
    return;
  }
  if (s.op === 'sound' && typeof sfx === 'function') {
    sfx(s.id, cutsceneMember('player') || ctrl);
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
  if (cutscene.i >= steps.length) endCutscene(false);
}
function cutsceneTick(dt) {
  if (!cutscene) return false;
  if (cutscene.wait?.kind === 'say') return true;
  if (cutscene.wait?.kind === 'walk') {
    const w = cutWalk.get(cutscene.wait.who);
    const m = cutsceneMember(cutscene.wait.who);
    if (w && m) {
      w.prog += ((w.sp * dt) / w.len) * clamp(w.len, 0.3, 99);
      const p = Math.min(1, w.prog);
      m.x = w.x0 + (w.x1 - w.x0) * p;
      m.y = w.y0 + (w.y1 - w.y0) * p;
      m.face = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
      if (p >= 1) {
        cutWalk.delete(cutscene.wait.who);
        cutsceneStepDone(cutscene.wait.stepIdx);
      }
    } else cutsceneStepDone(cutscene.wait.stepIdx);
    return true;
  }
  if (cutscene.wait?.kind === 'camera') {
    cutscene.wait.t += dt;
    const p = cutsceneEase(cutCam.easeFn, cutscene.wait.t / cutscene.wait.dur);
    cutCam.x = cutCam.x + (cutCam.tx - cutCam.x) * clamp(p, 0, 1);
    cutCam.y = cutCam.y + (cutCam.ty - cutCam.y) * clamp(p, 0, 1);
    cutCam.zoom = cutCam.zoom + (cutCam.tz - cutCam.zoom) * clamp(p, 0, 1);
    if (cutscene.wait.t >= cutscene.wait.dur) cutsceneStepDone(cutscene.wait.stepIdx);
    return true;
  }
  if (cutscene.wait?.kind === 'fade') {
    cutFade.a += cutFade.speed * dt;
    if (cutscene.wait.mode === 'out' ? cutFade.a >= 1 : cutFade.a <= 0) {
      cutFade.a = cutscene.wait.mode === 'out' ? 1 : 0;
      cutsceneStepDone(cutscene.wait.stepIdx);
    }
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
  const z = clamp(cutCam.zoom, 0.55, 1.8);
  camX = cutCam.x;
  camY = cutCam.y;
  camSX = (camX - camY) * HW * z;
  camSY = (camX + camY) * HH * z - elevAt(Math.floor(camX), Math.floor(camY)) * Z_PX * z;
}
function cutsceneDrawSkipHud() {
  if (!cutscene) return;
  ctx.save();
  beginUi();
  const w = Math.min(320, VW - 40),
    y = VH - 42;
  if (cutscenePreviewMode) {
    drawSlate((VW - w) / 2, y, w, 28, UI.accent);
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(13, true);
    ctx.textAlign = 'center';
    ctx.fillText('Esc to close preview', VW / 2, y + 19);
    ctx.restore();
    return;
  }
  if (!cutEscT || cutEscT < 0.08) {
    ctx.restore();
    return;
  }
  const c = cutsceneSkipCount();
  const need = typeof c === 'object' ? c.need : 1;
  const votes = typeof c === 'object' ? c.votes : cutEscT >= 0.55 ? 1 : 0;
  const pct = clamp(cutEscT / 0.55, 0, 1);
  drawSlate((VW - w) / 2, y, w, 28, pct >= 1 ? UI.accent : UI.iron);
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
  if (!cutscene || (cutFade.a <= 0 && !cutscene)) return;
  const band = Math.round(VH * 0.09);
  ctx.fillStyle = '#050504';
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, VW, band);
  ctx.fillRect(0, VH - band, VW, band);
  if (cutFade.a > 0) {
    ctx.globalAlpha = clamp(cutFade.a, 0, 1);
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
  }
}
function cutsceneSkipCount() {
  let n = 1;
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'host') n = 1 + MP.slotOfPeer.size;
  else if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') return cutscene?._skipRemote || 0;
  return { votes: cutSkipVotes.size, need: n };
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
    MP.transport?.broadcast({ t: 'cut_skip_n', votes: cutSkipVotes.size, need: c.need });
    if (cutSkipVotes.size >= c.need) endCutscene(true);
  }
}
function cutsceneMpApplySnap(snap) {
  if (!snap || !snap.cutscene) return;
  if (MP.role !== 'guest') return;
  if (!cutscene || cutscene.id !== snap.cutscene.id) playCutscene(snap.cutscene.id, null, { replay: true });
  if (cutscene) cutscene.t = snap.cutscene.t;
  cutscene._skipRemote = snap.cutscene.skipVotes || 0;
}
function cutsceneMpSnap() {
  if (!cutscene) return null;
  const c = cutsceneSkipCount();
  return { id: cutscene.id, t: cutscene.t, skipVotes: typeof c === 'object' ? c.votes : 0 };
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
    const ids = new Set();
    for (const [id, raw] of Object.entries(scenes || {})) {
      const s = cutsceneFitScene(raw);
      if (!s) {
        out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'invalid cutscene file' });
        continue;
      }
      if (s.id !== id) out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'id mismatch' });
      ids.add(id);
      if (s.eventId && storyEv && !storyEv.find(e => e.id === s.eventId))
        out.push({ level: 'warn', path: 'cutscenes.' + id + '.eventId', msg: 'unknown story event ' + s.eventId });
      for (const st of s.steps) {
        if (st.op === 'say') {
          const ev = storyEv && storyEv.find(e => e.id === (st.event || s.eventId));
          const li = st.line | 0;
          if (!ev || !(ev.lines || [])[li])
            out.push({ level: 'error', path: 'cutscenes.' + id, msg: 'say references missing line ' + li });
        }
      }
    }
    return out;
  };
}
