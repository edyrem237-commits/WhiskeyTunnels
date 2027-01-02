// Host-authoritative star P2P netcode for co-op (Zombie Waves + Dungeons).
/** @typedef {'host'|'guest'|null} MpRole */

const MP = {
  role: /** @type {MpRole} */ (null),
  transport: null,
  peers: new Map(),
  slotOfPeer: new Map(),
  peerOfSlot: new Map(),
  guestSlot: -1,
  mode: 'waves',
  lobby: [],
  running: false,
  hostDropped: false,
  pingMs: 0,
  snapAccum: 0,
  inAccum: 0,
  tick: 0,
  zombieSeedSnap: 0,
  guestInterp: new Map(),
  edgeLatch: 0,
  projStops: [],
  pathFx: /** @type {any[]} */ ([]), // js/61-mp-paths.js
  projStopSeq: 0,
  lastGuestStopSeq: 0,
  lastProjStops: [],
};

const MP_SNAP_ZOMBIE_CAP = 480;

const MP_INPUT_HZ = 25;
const MP_SNAP_HZ = 18;

/** @param {any} m */
function isLocalPlayer(m) {
  return m && !m.ai && !m.netRemote;
}
/** @param {any} m */
function isNetRemote(m) {
  return !!(m && m.netRemote);
}

function packMember(m) {
  return [
    m.x,
    m.y,
    m.z || 0,
    m.face || 0,
    m.hp,
    m.sta,
    m.mana,
    m.blocking ? 1 : 0,
    m.crouch ? 1 : 0,
    m.sliding ? 1 : 0,
    m.atk ? 1 : 0,
    m.cid,
    m.dir || 'right',
    (m.eq && m.eq.body) || '',
    m.lamp ? 1 : 0,
    (m.eq && m.eq.offhand) || '',
    m.atk ? m.atk.t : 0,
    m.atk ? (typeof mpRiposteAtkFlags === 'function' ? mpRiposteAtkFlags(m.atk) : 0) : 0,
  ];
}

function mpCosmeticAtk(m) {
  const w = typeof weapon === 'function' ? weapon(m) : null;
  const shape = (w && w.shape) || 'sword';
  return {
    dir: m.dir || 'right',
    t: 0,
    wind: 0.22,
    strike: 0.14,
    rec: 0.2,
    dmg: 0,
    reach: ((w && w.reach) || 1.5) * (typeof armReach === 'function' ? armReach(m) : 1),
    face: m.face || 0,
    hit: new Set(),
    hold: false,
    wid: null,
    shape,
    col: (w && w.color) || '#e9e4d4',
    mpCosmetic: true,
  };
}

function unpackMember(m, row) {
  m.x = row[0];
  m.y = row[1];
  m.z = row[2];
  m.face = row[3];
  m.hp = row[4];
  m.sta = row[5];
  m.mana = row[6];
  m.blocking = !!row[7];
  m.crouch = !!row[8];
  m.sliding = !!row[9];
  const atkOn = !!row[10];
  if (atkOn) {
    if (!m.atk) m.atk = mpCosmeticAtk(m);
    if (row[16] !== undefined) m.atk.t = row[16];
    if (row[17] && typeof mpApplyRiposteAtkFlags === 'function') mpApplyRiposteAtkFlags(m, m.atk, row[17]);
  } else m.atk = null;
  if (row[13] !== undefined && m.eq) m.eq.body = row[13] || null;
  // your own light is yours to switch
  if (row[14] !== undefined && m !== ctrl) m.lamp = !!row[14];
  if (row[15] !== undefined && m !== ctrl && m.eq) m.eq.offhand = row[15] || null;
  m.vx = m.vy = 0;
}

function packEnemy(e) {
  return [
    e.x,
    e.y,
    e.z || 0,
    e.hp,
    e.type,
    e.st || 'idle',
    e.face || 0,
    e.maxhp,
    (e.b && e.b.big) || 0,
    e.drop || 0,
    e.waveCarry ? 1 : 0,
    e.waveCarryWave || 0,
    e.waveCarryTotal || 0,
    e.stone || 0,
  ];
}

/** Party member this guest steers (camera, input); not host AI companions. */
function mpGuestControlledMember() {
  if (MP.role !== 'guest' || !party || !party.length || MP.guestSlot < 0) return null;
  return party[MP.guestSlot] || null;
}

/** Keep ctrl, ai flags and camera on the guest's assigned slot. */
function mpBindGuestCtrl() {
  const m = mpGuestControlledMember();
  if (!m) return false;
  if (ctrl && ctrl !== m) ctrl.ai = true;
  ctrl = m;
  ctrl.ai = false;
  ctrl.netRemote = false;
  for (let i = 0; i < party.length; i++) {
    if (i !== MP.guestSlot) {
      party[i].ai = i > 0;
      party[i].netRemote = false;
    }
  }
  faceTarget = ctrl.face;
  if (state === 'play') {
    camX = ctrl.x;
    camY = ctrl.y;
    camSX = (ctrl.x - ctrl.y) * HW;
    camSY = (ctrl.x + ctrl.y) * HH - (ctrl.z || 0) * Z_PX;
  }
  return true;
}

/** Host always steers slot 0; guests never take peer-owned slots. */
function mpPartySlotOf(m) {
  return party && m ? party.indexOf(m) : -1;
}
function mpPeerOwnsSlot(slot) {
  return slot > 0 && MP.peerOfSlot.has(slot);
}
function mpMemberTakenByPeer(m) {
  if (typeof MP === 'undefined' || !MP.running || MP.role !== 'host' || !m) return false;
  const slot = mpPartySlotOf(m);
  return mpPeerOwnsSlot(slot);
}

function mpBindHostCtrl() {
  if (MP.role !== 'host' || !MP.running || !party || !party.length) return false;
  const hostChar = party[0];
  if (!hostChar || ctrl === hostChar) return false;
  if (ctrl) ctrl.ai = true;
  ctrl = hostChar;
  ctrl.ai = false;
  ctrl.netRemote = false;
  faceTarget = ctrl.face;
  return true;
}

function mpGuestAnimTick(dt) {
  if (MP.role !== 'guest' || !MP.running || !party) return;
  for (const m of party) {
    if (m.hp <= 0) continue;
    const bx = m.x,
      by = m.y,
      strideBefore = m.stride;
    if (typeof updateLook === 'function') updateLook(m, dt);
    if (m.atk && typeof updateSwing === 'function') updateSwing(m, dt, []);
    if (typeof updateFlurry === 'function') updateFlurry(m, dt);
    const walked = Math.hypot(m.x - bx, m.y - by);
    if (m.sliding || (typeof airZ === 'function' ? airZ(m) > 0.02 : false) || walked < 0.00008) {
      m.bob = (m.bob || 0) * Math.exp(-14 * dt);
      if (m.bob < 0.05) m.bob = 0;
      m.bobWalk = false;
    } else if (typeof updateWalkBob === 'function') updateWalkBob(m, dt, walked, strideBefore);
    m.crouchPose +=
      ((m.crouch || m.sliding || m.lifting || (typeof seatOf === 'function' && seatOf(m)) ? 1 : 0) - m.crouchPose) *
      (1 - Math.exp(-16 * dt));
  }
}

function applyGuestSnap(snap) {
  if (!party || !snap) return;
  if (delving() && Number.isInteger(snap.depth) && snap.depth !== depth) {
    depth = snap.depth; // the host took the stairs: same run seed, same floor
    enterFloor();
  }
  const guestSlot = MP.guestSlot;
  for (let i = 0; i < snap.party.length && i < party.length; i++) {
    const row = snap.party[i];
    const m = party[i];
    if (i === guestSlot) {
      MP.guestInterp.set(i, { ox: m.x, oy: m.y, oz: m.z || 0, tx: row[0], ty: row[1], tz: row[2], t: 0 });
    }
    unpackMember(m, row);
  }
  mpBindGuestCtrl();
  if (snap.ents) {
    while (ents.length < snap.ents.length) spawnEnemy('zombie', 0, 0);
    while (ents.length > snap.ents.length) ents.pop();
    for (let i = 0; i < snap.ents.length; i++) {
      const row = snap.ents[i];
      let e = ents[i];
      if (!e) continue;
      if (e.type !== row[4] && EN[row[4]]) {
        spawnEnemy(row[4], row[0], row[1]);
        e = ents[i] = ents.pop();
      }
      if (row[7]) e.maxhp = row[7];
      if (row[8] && e.b.big !== row[8]) e.b = { ...e.b, big: row[8] };
      e.x = row[0];
      e.y = row[1];
      e.z = row[2];
      e.hp = row[3];
      e.face = row[6];
      e.drop = row[9] && airships[row[9].ship] ? row[9] : null;
      e.waveCarry = !!row[10];
      e.waveCarryWave = row[11] || 0;
      e.waveCarryTotal = row[12] || 0;
      e.stone = row[13] || 0;
    }
  }
  wave = snap.wave ?? wave;
  wphase = snap.wphase || wphase;
  if (Number.isFinite(snap.toSpawn)) toSpawn = snap.toSpawn;
  if (Number.isFinite(snap.waveTotal)) waveTotal = snap.waveTotal;
  if (snap.waveCarryBatches) waveCarryBatches = snap.waveCarryBatches.map(b => ({ ...b }));
  time = snap.time ?? time;
  if (snap.islandGather && islandGatherConfig()) islandGather = snap.islandGather;
  if (snap.res) Object.assign(res, snap.res);
  if (snap.waveKit) applyWaveKitSnap(snap.waveKit);
  if (snap.intensity && typeof applyIntensitySnap === 'function') applyIntensitySnap(snap.intensity);
  syncGuestForts(snap.forts || []);
  applyDivine(snap.divine);
  applyStone(snap.stone);
  if (snap.projs) {
    projs.length = 0;
    for (const r of snap.projs) {
      const p = {
        id: r[0],
        x: r[1],
        y: r[2],
        z: r[3],
        vx: r[4],
        vy: r[5],
        team: r[6] ? 'enemy' : 'party',
        kind: r[7] || 'arrow',
        aim3d: !!r[8],
        look: r[9] || 0,
        px: r[10],
        py: r[11],
        pz: r[12],
        r: r[13] || 0.15,
        life: 1,
        hits: new Set(),
      };
      projs.push(p);
      if (typeof projDebugRecord === 'function') projDebugRecord(p, p.px, p.py, p.pz, p.x, p.y, p.z, null);
    }
  }
  if (snap.projStops) {
    for (const s of snap.projStops) {
      const seq = s[0];
      if (seq <= MP.lastGuestStopSeq) continue;
      MP.lastGuestStopSeq = seq;
      MP.lastProjStops.push({
        seq,
        id: s[1],
        x: s[2],
        y: s[3],
        z: s[4],
        reason: s[5],
        kind: s[6],
        team: s[7] ? 'enemy' : 'party',
      });
      if (MP.lastProjStops.length > 64) MP.lastProjStops.shift();
      if (typeof projDebugRecord === 'function') {
        projDebugRecord({ id: s[1], team: s[7] ? 'enemy' : 'party', kind: s[6] }, s[2], s[3], s[4], s[2], s[3], s[4], {
          stop: s[5],
        });
      }
      if (s[5] !== 'expire' && s[5] !== 'enemy' && typeof fx !== 'undefined') {
        fx.push({ kind: 'puff', x: s[2], y: s[3], gz: s[4], t: 0.18, c: s[6] === 'fire' ? '#ff8a3d' : '#d8d2c5' });
      }
    }
  }
  applyPaths(snap.paths);
  if (typeof cutsceneMpApplySnap === 'function') cutsceneMpApplySnap(snap);
}

function packFort(f) {
  const by = f.by && party ? party.indexOf(f.by) : -1;
  const fl = f.field;
  return [
    f.kind,
    f.mat || 'wood',
    f.x,
    f.y,
    f.aim || 0,
    f.hp,
    f.maxhp,
    f.built ? 1 : 0,
    f.turn || 0,
    f.effort || 0,
    f.effortMax || 1,
    by,
    fl ? 1 : 0,
    fl && fl.manual ? 1 : 0,
    fl && fl.auto ? 1 : 0,
    fl && fl.glyph ? 1 : 0,
    fl && fl.spikes ? 1 : 0,
    (fl && fl.left) || 0,
    (fl && fl.idle) || 0,
    f.cd || 0,
  ];
}

function syncGuestForts(rows) {
  if (!rows || !party) return;
  while (forts.length) removeFort(forts[0]);
  for (const r of rows) {
    const bySlot = r[11];
    const by = bySlot >= 0 && party[bySlot] ? party[bySlot] : party[0];
    let f;
    if (r[12]) {
      const d = {
        hp: r[6],
        maxhp: r[6],
        height: 20,
        thickness: 0.65,
        top: 1,
        blocksParty: false,
        blocksShots: false,
      };
      f = makeField(r[0], r[2], r[3], d, by, r[17], {
        manual: !!r[13],
        auto: !!r[14],
        glyph: !!r[15],
        spikes: !!r[16],
      });
      f.hp = r[5];
      f.maxhp = r[6];
      f.aim = r[4];
      f.cd = r[19] || 0;
      if (r[18]) f.field.idle = r[18];
    } else {
      f = makeFort(r[0], r[1], r[2], r[3], r[4], !!r[7]);
      f.hp = r[5];
      f.maxhp = r[6];
      if (r[8]) f.turn = r[8];
      f.effort = r[9];
      f.effortMax = r[10];
      f.cd = r[19] || 0;
      addFort(f);
    }
  }
}

function mpRecordProjStop(p, reason, x, y, z) {
  if (typeof MP === 'undefined' || MP.role !== 'host' || !MP.running) return;
  MP.projStops.push([
    ++MP.projStopSeq,
    (p && p.id) || 0,
    +x.toFixed(3),
    +y.toFixed(3),
    +(z || 0).toFixed(3),
    reason || 'wall',
    (p && p.kind) || 'arrow',
    p && p.team === 'enemy' ? 1 : 0,
  ]);
  if (MP.projStops.length > 64) MP.projStops.shift();
}

function packProj(p) {
  return [
    p.id || 0,
    +p.x.toFixed(3),
    +p.y.toFixed(3),
    +(p.z || 0).toFixed(3),
    +p.vx.toFixed(2),
    +p.vy.toFixed(2),
    p.team === 'enemy' ? 1 : 0,
    p.kind || 'arrow',
    p.aim3d ? 1 : 0,
    p.look || 0,
    +(p.px != null ? p.px : p.x).toFixed(3),
    +(p.py != null ? p.py : p.y).toFixed(3),
    +(p.pz != null ? p.pz : p.z || 0).toFixed(3),
    +(p.r || 0).toFixed(2),
  ];
}

function buildHostSnap() {
  return {
    t: 'snap',
    tick: MP.tick++,
    party: party.map(packMember),
    ents: ents.slice(0, MP_SNAP_ZOMBIE_CAP).map(packEnemy),
    wave,
    depth,
    wphase,
    toSpawn,
    waveTotal,
    waveCarryBatches,
    time,
    res: { wood: res.wood, iron: res.iron, seeds: res.seeds },
    ...(islandGatherConfig() && { islandGather }),
    waveKit: waveKitSnap(),
    intensity: typeof intensitySnapExtra === 'function' ? intensitySnapExtra() : null,
    forts: forts.length ? forts.filter(f => f.kind !== 'barrier').map(packFort) : null,
    divine: packDivine(),
    stone: packStone(),
    projs: projs.length ? projs.slice(0, 120).map(packProj) : [],
    projStops: MP.projStops.length ? MP.projStops.slice() : null,
    paths: packPaths(),
    cutscene: typeof cutsceneMpSnap === 'function' ? cutsceneMpSnap() : null,
  };
}

function waveKitSnap() {
  if (typeof wavePointsEarned === 'undefined') return null;
  return {
    points: wavePointsEarned,
    inf: party.map(m => m.infection || 0),
  };
}

function applyWaveKitSnap(wk) {
  if (!wk || typeof wavePointsEarned === 'undefined') return;
  wavePointsEarned = wk.points;
  if (wk.inf && party) for (let i = 0; i < wk.inf.length && i < party.length; i++) party[i].infection = wk.inf[i];
}

function syncGuestPartySlotsFromRoster(roster) {
  if (MP.role !== 'guest' || !roster || !partySlots) return;
  for (const r of roster) {
    if (r.slot == null || r.slot < 0 || r.slot >= partySlots.length) continue;
    if (r.cid) partySlots[r.slot].cid = r.cid;
    if (r.subclass) partySlots[r.slot].subclass = r.subclass;
  }
}

function mpLatchInputEdge(bit) {
  if (typeof MP === 'undefined' || MP.role !== 'guest' || state !== 'play' || !MP.running) return;
  MP.edgeLatch = (MP.edgeLatch || 0) | bit;
}

function mpGuestHelloPayload() {
  const i = typeof mpGuestSlotPick === 'function' ? mpGuestSlotPick() : 1;
  const sl = partySlots[i];
  const look = sl && sl.gender != null ? { gender: sl.gender } : null;
  return { t: 'hello', name: 'guest', look, slot: i };
}

function mpFlushGuestHello() {
  if (MP.role !== 'guest' || !MP.transport || !MP._guestHello) return;
  const hostId = MP.transport.kind === 'sdp' ? 'host' : 'host';
  try {
    MP.transport.send(hostId, MP._guestHello);
  } catch {}
}

function mpBeginGuestHello() {
  if (MP.role !== 'guest' || !MP.transport) return;
  MP._guestHello = mpGuestHelloPayload();
  mpFlushGuestHello();
  if (MP._guestHelloTimer) clearInterval(MP._guestHelloTimer);
  MP._guestHelloTimer = setInterval(() => {
    if (MP.guestSlot >= 0) {
      clearInterval(MP._guestHelloTimer);
      MP._guestHelloTimer = null;
      return;
    }
    mpFlushGuestHello();
  }, 400);
  setTimeout(() => {
    if (MP._guestHelloTimer) {
      clearInterval(MP._guestHelloTimer);
      MP._guestHelloTimer = null;
    }
  }, 20000);
}

function mpQueueGuestHello() {
  if (MP.role !== 'guest') return;
  MP._guestHello = mpGuestHelloPayload();
}

function mpOnDataChannelOpen() {
  if (MP.role === 'guest') mpBeginGuestHello();
}

function lobbyRoster() {
  const roster = [];
  for (let i = 0; i < partySize; i++) {
    const sl = partySlots[i];
    roster.push({
      slot: i,
      cid: sl.cid,
      subclass: sl.subclass,
      taken: MP.peerOfSlot.has(i),
      peer: MP.peerOfSlot.get(i) || null,
    });
  }
  return roster;
}

function sendLobby() {
  if (MP.role !== 'host' || !MP.transport) return;
  MP.transport.broadcast({ t: 'lobby', roster: lobbyRoster(), mode: MP.mode });
}

function assignSlot(peerId, slot, meta) {
  if (MP.role !== 'host') return;
  const prev = MP.slotOfPeer.get(peerId);
  if (prev !== undefined) {
    MP.peerOfSlot.delete(prev);
    if (party && party[prev]) {
      party[prev].netRemote = false;
      party[prev].ai = true;
    }
  }
  MP.slotOfPeer.set(peerId, slot);
  // whoever takes a seat mid-round must be there for most of it to get its catch-up
  if (party && party[slot]) party[slot].seen = 0;
  MP.peerOfSlot.set(slot, peerId);
  if (meta && meta.look) {
    const sl = partySlots[slot];
    const look = meta.look;
    if (look.gender != null) sl.gender = look.gender;
  }
  if (party && party[slot] && MP.running) {
    const m = party[slot];
    m.ai = false;
    m.netRemote = true;
    m.netIn = m.netIn || { mx: 0, my: 0, ax: m.x, ay: m.y, az: 0, flags: 0, edge: 0 };
  }
  MP.transport.send(peerId, { t: 'assign', slot, roster: lobbyRoster() });
  if (MP.running && prev === undefined && MP.mode === 'waves')
    MP.transport.send(peerId, { ...mpRunStartMessage(), slot });
  sendLobby();
  if (typeof mpSyncAdvertise === 'function') mpSyncAdvertise();
}

function onTransportMessage(peerId, msg) {
  if (!msg || !msg.t) return;
  if (msg.t === 'hello') {
    MP.peers.set(peerId, msg);
    if (MP.role === 'host') {
      let slot = msg.slot | 0;
      if (!(slot > 0 && slot < partySize && !MP.peerOfSlot.has(slot))) {
        const open = lobbyRoster().find(r => !r.taken && r.slot > 0);
        slot = open ? open.slot : -1;
      }
      if (slot > 0) assignSlot(peerId, slot, msg);
      else MP.transport.send(peerId, { t: 'lobby_full' });
      sendLobby();
    }
  } else if (msg.t === 'pick' && MP.role === 'host') {
    let slot = msg.slot | 0;
    const cur = MP.slotOfPeer.get(peerId);
    if (!(slot > 0 && slot < partySize && !MP.peerOfSlot.has(slot))) {
      const open = lobbyRoster().find(r => !r.taken && r.slot > 0);
      slot = open ? open.slot : (cur ?? -1);
    }
    if (slot > 0) {
      if (cur !== slot) assignSlot(peerId, slot, msg);
      else MP.transport.send(peerId, { t: 'assign', slot, roster: lobbyRoster() });
    } else MP.transport.send(peerId, { t: 'lobby_full' });
  } else if (msg.t === 'in' && MP.role === 'host') {
    const slot = MP.slotOfPeer.get(peerId);
    if (slot === undefined || !party[slot]) return;
    const m = party[slot];
    m.netIn = msg;
    if (msg.edge) m._netEdge = (m._netEdge || 0) | msg.edge;
  } else if (msg.t === 'spend' && MP.role === 'host') mpSpend(peerId, msg);
  else if (msg.t === 'snap' && MP.role === 'guest') {
    applyGuestSnap(msg);
    if (msg.tick) MP.pingMs = Math.min(999, (performance.now() - (msg._rx || performance.now())) | 0);
  } else if (msg.t === 'init' && MP.role === 'guest') {
    MP.guestSlot = msg.slot;
    MP.mode = msg.mode;
    mode = msg.mode;
    MP.zombieSeedSnap = msg.seed;
    partySize = msg.partySize;
    for (let i = 0; i < partySize; i++) Object.assign(partySlots[i], msg.slots[i]);
    MP.running = true;
  } else if (msg.t === 'start' && MP.role === 'guest') {
    menu.style.display = 'none';
    startMpGuestRun(msg);
  } else if (msg.t === 'lobby') {
    MP.lobby = msg.roster || [];
    syncGuestPartySlotsFromRoster(MP.lobby);
  } else if (msg.t === 'assign' && MP.role === 'guest') {
    MP.guestSlot = msg.slot;
    MP.lobby = msg.roster || MP.lobby;
    syncGuestPartySlotsFromRoster(MP.lobby);
    if (typeof mpGuestSlotUiSync === 'function') mpGuestSlotUiSync(msg.slot);
    if (state === 'play') mpBindGuestCtrl();
  } else if (msg.t === 'chat') {
    if (typeof mpChatOnWire === 'function') mpChatOnWire(peerId, msg);
  } else if (msg.t === 'host_left') {
    MP.hostDropped = true;
    mpDisconnectCleanup(true);
  } else if (msg.t === 'cut_skip' && typeof cutsceneMpOnMessage === 'function') cutsceneMpOnMessage(peerId, msg);
  else if (msg.t === 'cut_skip_n' && MP.role === 'guest' && cutscene) {
    cutscene._skipVotes = msg.votes || 0;
    cutscene._skipNeed = msg.need || 1;
  } else if (msg.t === 'cut_done' && MP.role === 'guest' && typeof endCutscene === 'function') endCutscene(true);
  else if (msg.t === 'wave_skip' && typeof waveSkipMpOnMessage === 'function') waveSkipMpOnMessage(peerId, msg);
  else if (msg.t === 'wave_skip_n' && typeof waveSkipMpApply === 'function') waveSkipMpApply(msg);
}

function processNetEdges(m) {
  const edge = m._netEdge || 0;
  m._netEdge = 0;
  if (!edge) return;
  if (edge & 1) mouse.l = true;
  if (edge & 4) m.jumpBufT = MOVE.jumpBuf;
  if (edge & 8 && !nearIslandWreck(m)) tryInteract(m);
  if (edge & 32 && typeof pressAbilityKey === 'function') pressAbilityKey(m);
  if (edge & 256 && typeof triggerPathAbility === 'function') triggerPathAbility(m);
  if (edge & 64 && typeof startBurst === 'function') startBurst();
  // the queue in the same message, before the key that begins it
  if (edge & 512 && m.c.rite === 'nun') divineHandNet(m);
  if (edge & 512) canOpenMagicRadial(m) ? triggerAbility(m) : triggerUltimate(m);
  if (edge & 128 && typeof triggerKnightExecution === 'function') triggerKnightExecution(m);
}

function collectLocalInput() {
  if (typeof mpChatCapturing === 'function' && mpChatCapturing()) {
    return {
      t: 'in',
      mx: 0,
      my: 0,
      ax: mouse.wx,
      ay: mouse.wy,
      az: mouse.wz,
      flags: 0,
      edge: 0,
    };
  }
  const d = inputDir();
  let mx = 0,
    my = 0;
  if (d) {
    mx = d.x;
    my = d.y;
  }
  let flags = 0;
  if (keys[KB.interact] && !invOpen && islandGatherConfig()) flags |= 16;
  if (keys[KB.sprint]) flags |= 1;
  if (keys[KB.block]) flags |= 2;
  if (crouchHeld()) flags |= 4;
  if (ctrl && ctrl.lamp) flags |= 8;
  let edge = MP.edgeLatch || 0;
  MP.edgeLatch = 0;
  return {
    t: 'in',
    mx,
    my,
    ax: mouse.wx,
    ay: mouse.wy,
    az: mouse.wz,
    flags,
    edge,
    div: packDivineInput(),
    stone: packStoneInput(),
  };
}

function applyNetInToMember(m, dt) {
  const in0 = m.netIn || { mx: 0, my: 0, flags: 0, ax: m.x, ay: m.y, az: 0 };
  m._netMx = in0.mx;
  m._netMy = in0.my;
  m._netFlags = in0.flags;
  if (m.netIn) setLamp(m, !!(in0.flags & 8));
  const dir = aimDirFromWorld(m, in0.ax, in0.ay) || m.dir;
  m.blockDir = dir;
  m.dir = dir;
}

function aimDirFromWorld(m, wx, wy) {
  const sx = wx - m.x,
    sy = wy - m.y;
  if (Math.hypot(sx, sy) < 0.05) return m.dir;
  const ang = Math.atan2(sy, sx);
  const dirs = [
    ['right', 0],
    ['over', -Math.PI / 2],
    ['left', Math.PI],
    ['thrust', Math.PI / 2],
  ];
  let best = m.dir,
    bd = 1e9;
  for (const [name, a] of dirs) {
    const dd = Math.abs(Math.atan2(Math.sin(ang - a), Math.cos(ang - a)));
    if (dd < bd) {
      bd = dd;
      best = name;
    }
  }
  return best;
}

function netInputDir(m) {
  const mx = m._netMx || 0,
    my = m._netMy || 0;
  if (!mx && !my) return null;
  const l = Math.hypot(mx, my) || 1;
  return { x: mx / l, y: my / l };
}

function netCrouchHeld(m) {
  return !!((m._netFlags || 0) & 4);
}
function netSprintHeld(m) {
  return !!((m._netFlags || 0) & 1);
}
function netGuardHeld(m) {
  return !!((m._netFlags || 0) & 2);
}

function hostNetTick(dt) {
  MP.snapAccum += dt;
  MP.inAccum += dt;
  const inDt = 1 / MP_INPUT_HZ;
  const snapDt = 1 / MP_SNAP_HZ;
  if (MP.inAccum >= inDt) {
    MP.inAccum = 0;
    for (const [peerId, slot] of MP.slotOfPeer) {
      if (!MP.transport) break;
      const m = party[slot];
      if (m && m.netIn) MP.transport.send(peerId, { t: 'snap_echo', ok: 1 });
    }
  }
  if (MP.snapAccum >= snapDt && MP.transport) {
    MP.snapAccum = 0;
    const snap = buildHostSnap();
    MP.transport.broadcast(snap);
    MP.projStops.length = 0;
    MP.pathFx.length = 0;
  }
}

function guestNetSendInput(dt) {
  if (!MP.transport || MP.guestSlot < 0) return;
  MP.inAccum += dt;
  if (MP.inAccum < 1 / MP_INPUT_HZ) return;
  MP.inAccum = 0;
  const pkt = collectLocalInput();
  MP.transport.send('host', pkt);
}

function guestInterpTick(dt) {
  const slot = MP.guestSlot;
  const g = slot >= 0 ? MP.guestInterp.get(slot) : null;
  const m = mpGuestControlledMember();
  if (!g || !m) return;
  g.t += dt * 14;
  const a = Math.min(1, g.t);
  m.x = g.ox + (g.tx - g.ox) * a;
  m.y = g.oy + (g.ty - g.oy) * a;
  m.z = g.oz + (g.tz - g.oz) * a;
}

function mpDisconnectCleanup(hostLeft) {
  if (typeof mpStopAdvertising === 'function') mpStopAdvertising();
  if (MP.role === 'host') {
    for (const [, slot] of MP.slotOfPeer) {
      const m = party && party[slot];
      if (m) {
        m.netRemote = false;
        m.ai = true;
      }
    }
    MP.transport && MP.transport.broadcast({ t: 'host_left' });
  } else if (hostLeft && state === 'play') {
    banner('HOST DISCONNECTED', '#e14b4b');
  }
  MP.peers.clear();
  MP.slotOfPeer.clear();
  MP.peerOfSlot.clear();
  if (MP.transport) {
    MP.transport.close();
    MP.transport = null;
  }
  MP.role = null;
  MP.running = false;
  MP.hostDropped = false;
  MP.edgeLatch = 0;
  MP.projStops.length = 0;
  MP.pathFx.length = 0;
  MP.projStopSeq = 0;
  MP.lastGuestStopSeq = 0;
  MP.lastProjStops.length = 0;
  if (MP._guestHelloTimer) {
    clearInterval(MP._guestHelloTimer);
    MP._guestHelloTimer = null;
  }
  MP._guestHello = null;
  if (typeof mpChatClose === 'function') mpChatClose(true);
  if (typeof mpChat !== 'undefined') {
    mpChat.lines.length = 0;
    mpChat.hostPeerLast.clear();
    if (typeof mpChatRenderLog === 'function') mpChatRenderLog();
    if (typeof mpChatSyncChrome === 'function') mpChatSyncChrome();
  }
}

function startMpHostGame() {
  if (MP.role !== 'host' || !MP.transport) return;
  mode = MP.mode;
  menu.style.display = 'none';
  startRun();
  for (const [, slot] of MP.slotOfPeer) {
    const m = party[slot];
    if (m) {
      m.ai = false;
      m.netRemote = true;
      m.netIn = { mx: 0, my: 0, ax: m.x, ay: m.y, az: 0, flags: 0, edge: 0 };
    }
  }
  const startMsg = mpRunStartMessage();
  for (const [peerId, slot] of MP.slotOfPeer) {
    MP.transport.send(peerId, { ...startMsg, slot });
  }
  MP.running = true;
  if (typeof mpSyncAdvertise === 'function') mpSyncAdvertise();
}

function mpRunStartMessage() {
  return {
    t: 'start',
    waveLandVersion,
    seed: zombieSeed,
    delve: delve ? delve.seed : 0,
    mode: MP.mode,
    partySize,
    slots: partySlots.slice(0, partySize).map(s => ({ ...s })),
    wavesMapId: MP.mode === 'waves' ? wavesMapId || '' : '',
  };
}

function startMpGuestRun(msg) {
  mode = msg.mode || MP.mode;
  if (msg.partySize) partySize = msg.partySize;
  if (msg.slots)
    for (let i = 0; i < msg.partySize && i < msg.slots.length; i++) Object.assign(partySlots[i], msg.slots[i]);
  if (msg.wavesMapId !== undefined && typeof applyWavesMapChoice === 'function')
    applyWavesMapChoice(msg.wavesMapId || '');
  else if (msg.wavesMapId !== undefined) wavesMapId = msg.wavesMapId || null;
  rnd = seededDice(msg.seed || 1);
  waveLandVersion = msg.waveLandVersion ?? 1;
  waveSeed = mode === 'waves' ? msg.seed || 0 : null; // the host's field
  story = null;
  dialogue = null;
  downed = [];
  resetTally();
  simFrame = lodSeed = 0;
  party = [];
  for (let i = 0; i < partySize; i++) party.push(makeMember(partySlots[i], i > 0));
  if (mode === 'waves') party.forEach((m, i) => equipWaveWeapon(m, partySlots[i]));
  MP.guestSlot = msg.slot !== undefined ? msg.slot : MP.guestSlot >= 0 ? MP.guestSlot : 1;
  if (!mpBindGuestCtrl()) {
    const slot = MP.guestSlot >= 0 ? MP.guestSlot : 1;
    ctrl = party[slot] || party[0];
    ctrl.ai = false;
    ctrl.netRemote = false;
  }
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  resetWaveKit();
  delve = mode === 'dungeon' ? newDelve(msg.delve || 1) : null;
  coins = 0;
  enterFloor();
  state = 'play';
  MP.running = true;
}

function mpConnectTransport(kind, opts) {
  return new Promise((resolve, reject) => {
    const t = WT_MP_TRANSPORT.create(kind, opts);
    t.onStatus = s => {
      MP.onStatus && MP.onStatus(s);
    };
    t.onPeerJoin = (peerId, meta) => {
      MP.peers.set(peerId, meta || {});
      MP.onPeersChanged && MP.onPeersChanged();
      if (typeof mpSyncAdvertise === 'function') mpSyncAdvertise();
    };
    t.onPeerLeave = peerId => {
      if (MP.role === 'host') {
        const slot = MP.slotOfPeer.get(peerId);
        if (slot !== undefined && party[slot]) {
          party[slot].netRemote = false;
          party[slot].ai = true;
        }
        MP.slotOfPeer.delete(peerId);
        MP.peerOfSlot.delete(slot);
        sendLobby();
      }
      MP.peers.delete(peerId);
      MP.onPeersChanged && MP.onPeersChanged();
      if (typeof mpSyncAdvertise === 'function') mpSyncAdvertise();
    };
    t.onMessage = (peerId, msg) => onTransportMessage(peerId, msg);
    MP.transport = t;
    const run = MP.role === 'host' ? t.host(opts) : t.join(opts);
    Promise.resolve(run).then(resolve).catch(reject);
  });
}

function mpLeaveLobby() {
  mpDisconnectCleanup(false);
  if (typeof mpUiReset === 'function') mpUiReset();
}

window.WT_MP = {
  MP,
  mpConnectTransport,
  mpLeaveLobby,
  startMpHostGame,
  startMpGuestRun,
  assignSlot,
  onTransportMessage,
  buildHostSnap,
  applyGuestSnap,
  collectLocalInput,
  mpLatchInputEdge,
  mpBeginGuestHello,
  mpQueueGuestHello,
  mpOnDataChannelOpen,
  mpFlushGuestHello,
  syncGuestPartySlotsFromRoster,
  syncGuestForts,
  packFort,
  packProj,
  mpRecordProjStop,
  mpGuestControlledMember,
  mpBindGuestCtrl,
  mpBindHostCtrl,
  mpGuestAnimTick,
  mpMemberTakenByPeer,
  mpPeerOwnsSlot,
  mpCosmeticAtk,
  MP_SNAP_ZOMBIE_CAP,
  WT_MP_TRANSPORT,
};

function mpHudLabel() {
  if (!MP.role) return '';
  if (MP.role === 'host') {
    const n = 1 + MP.slotOfPeer.size;
    return 'Hosting · ' + n + ' player' + (n === 1 ? '' : 's');
  }
  const ms = MP.pingMs;
  return 'Co-op · ' + (ms ? ms + ' ms to host' : 'connected');
}
