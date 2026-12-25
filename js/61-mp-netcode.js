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
};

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
  ];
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
  if (!atkOn) m.atk = null;
  m.vx = m.vy = 0;
}

function packEnemy(e) {
  return [e.x, e.y, e.z || 0, e.hp, e.type, e.st || 'idle', e.face || 0, e.maxhp, (e.b && e.b.big) || 0];
}

function applyGuestSnap(snap) {
  if (!party || !snap) return;
  if (delving() && Number.isInteger(snap.depth) && snap.depth !== depth) {
    depth = snap.depth; // the host took the stairs: same run seed, same floor
    enterFloor();
  }
  for (let i = 0; i < snap.party.length && i < party.length; i++) {
    const row = snap.party[i];
    const m = party[i];
    if (m === ctrl) {
      MP.guestInterp.set(i, { ox: m.x, oy: m.y, oz: m.z || 0, tx: row[0], ty: row[1], tz: row[2], t: 0 });
    }
    unpackMember(m, row);
  }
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
    }
  }
  wave = snap.wave ?? wave;
  wphase = snap.wphase || wphase;
  time = snap.time ?? time;
  if (snap.res) Object.assign(res, snap.res);
  if (snap.waveKit) applyWaveKitSnap(snap.waveKit);
  if (snap.intensity && typeof applyIntensitySnap === 'function') applyIntensitySnap(snap.intensity);
}

function buildHostSnap() {
  return {
    t: 'snap',
    tick: MP.tick++,
    party: party.map(packMember),
    ents: ents.slice(0, 200).map(packEnemy),
    wave,
    depth,
    wphase,
    time,
    res: { wood: res.wood, iron: res.iron, seeds: res.seeds },
    waveKit: waveKitSnap(),
    intensity: typeof intensitySnapExtra === 'function' ? intensitySnapExtra() : null,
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
  MP.peerOfSlot.set(slot, peerId);
  if (meta && meta.look) Object.assign(partySlots[slot], meta.look);
  MP.transport.send(peerId, { t: 'assign', slot, roster: lobbyRoster() });
  sendLobby();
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
    const slot = msg.slot | 0;
    if (slot > 0 && slot < partySize && !MP.peerOfSlot.has(slot)) assignSlot(peerId, slot, msg);
  } else if (msg.t === 'in' && MP.role === 'host') {
    const slot = MP.slotOfPeer.get(peerId);
    if (slot === undefined || !party[slot]) return;
    const m = party[slot];
    m.netIn = msg;
    if (msg.edge) m._netEdge = msg.edge;
  } else if (msg.t === 'snap' && MP.role === 'guest') {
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
  } else if (msg.t === 'assign' && MP.role === 'guest') {
    MP.guestSlot = msg.slot;
    MP.lobby = msg.roster || MP.lobby;
  } else if (msg.t === 'host_left') {
    MP.hostDropped = true;
    mpDisconnectCleanup(true);
  }
}

function processNetEdges(m) {
  const edge = m._netEdge || 0;
  m._netEdge = 0;
  if (!edge) return;
  if (edge & 1) mouse.l = true;
  if (edge & 4) m.jumpBufT = MOVE.jumpBuf;
  if (edge & 8) tryInteract(m);
  if (edge & 32 && typeof useClassAbility === 'function') useClassAbility(m);
  if (edge & 64 && typeof startBurst === 'function') startBurst();
}

function collectLocalInput() {
  const d = inputDir();
  let mx = 0,
    my = 0;
  if (d) {
    mx = d.x;
    my = d.y;
  }
  let flags = 0;
  if (keys[KB.sprint]) flags |= 1;
  if (keys[KB.block]) flags |= 2;
  if (crouchHeld()) flags |= 4;
  let edge = 0;
  return {
    t: 'in',
    mx,
    my,
    ax: mouse.wx,
    ay: mouse.wy,
    az: mouse.wz,
    flags,
    edge,
  };
}

function applyNetInToMember(m, dt) {
  const in0 = m.netIn || { mx: 0, my: 0, flags: 0, ax: m.x, ay: m.y, az: 0 };
  m._netMx = in0.mx;
  m._netMy = in0.my;
  m._netFlags = in0.flags;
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
  for (const [, g] of MP.guestInterp) {
    g.t += dt * 14;
    const a = Math.min(1, g.t);
    if (party && ctrl) {
      ctrl.x = g.ox + (g.tx - g.ox) * a;
      ctrl.y = g.oy + (g.ty - g.oy) * a;
      ctrl.z = g.oz + (g.tz - g.oz) * a;
    }
  }
}

function mpDisconnectCleanup(hostLeft) {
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
  const seed = zombieSeed;
  const startMsg = {
    t: 'start',
    seed,
    delve: delve ? delve.seed : 0,
    mode: MP.mode,
    partySize,
    slots: partySlots.slice(0, partySize).map(s => ({ ...s })),
  };
  for (const [peerId, slot] of MP.slotOfPeer) {
    MP.transport.send(peerId, { ...startMsg, slot });
  }
  MP.running = true;
}

function startMpGuestRun(msg) {
  mode = msg.mode || MP.mode;
  if (msg.partySize) partySize = msg.partySize;
  if (msg.slots)
    for (let i = 0; i < msg.partySize && i < msg.slots.length; i++) Object.assign(partySlots[i], msg.slots[i]);
  if (msg.slot !== undefined) MP.guestSlot = msg.slot;
  rnd = seededDice(msg.seed || 1);
  story = null;
  dialogue = null;
  downed = [];
  resetTally();
  simFrame = lodSeed = 0;
  party = [];
  for (let i = 0; i < partySize; i++) party.push(makeMember(partySlots[i], i > 0));
  if (mode === 'waves') party.forEach((m, i) => equipWaveWeapon(m, partySlots[i]));
  const slot = MP.guestSlot >= 0 ? MP.guestSlot : 1;
  ctrl = party[slot] || party[0];
  ctrl.ai = false;
  ctrl.netRemote = false;
  for (let i = 0; i < party.length; i++) {
    if (i !== slot) {
      party[i].ai = i > 0;
      party[i].netRemote = false;
    }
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
