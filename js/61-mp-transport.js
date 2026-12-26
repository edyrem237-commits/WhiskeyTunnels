// Serverless P2P transports: unified adapter for room code (Trystero), direct ID (PeerJS), manual SDP WebRTC, and loopback (tests).
// Loaded only with the game page; nothing here runs until Multiplayer is opened (Trystero/PeerJS load on demand).

/** @typedef {'room'|'peer'|'sdp'|'loopback'} MpTransportKind */

/**
 * @typedef {object} MpTransport
 * @property {(opts?: object) => Promise<void>} host
 * @property {(opts?: object) => Promise<void>} join
 * @property {(peerId: string, msg: object) => void} send
 * @property {(msg: object) => void} broadcast
 * @property {() => void} close
 * @property {(peerId: string, meta?: object) => void} [onPeerJoin]
 * @property {(peerId: string) => void} [onPeerLeave]
 * @property {(peerId: string, msg: object) => void} [onMessage]
 * @property {(text: string) => void} [onStatus]
 * @property {MpTransportKind} kind
 */

const WT_MP_TRANSPORT = {};

/** Default STUN; optional custom iceServers from lobby advanced field. */
function defaultIceServers(custom) {
  const base = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
  if (!custom || !String(custom).trim()) return base;
  const extra = String(custom)
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(url => (url.startsWith('stun:') || url.startsWith('turn:') ? { urls: url } : { urls: 'stun:' + url }));
  return base.concat(extra);
}

function makeBase(kind) {
  /** @type {MpTransport} */
  const t = {
    kind,
    onPeerJoin() {},
    onPeerLeave() {},
    onMessage() {},
    onStatus() {},
    host() {
      return Promise.reject(new Error('not connected'));
    },
    join() {
      return Promise.reject(new Error('not connected'));
    },
    send() {},
    broadcast() {},
    close() {},
  };
  return t;
}

// ---------- loopback (in-memory, for automated tests) ----------
WT_MP_TRANSPORT.loopbackHubs = new Map();

/**
 * In-memory star topology hub. Host peer id is always 'host'; guests are 'guest-N'.
 * @param {string} hubId
 * @returns {MpTransport}
 */
WT_MP_TRANSPORT.createLoopback = hubId => {
  const t = makeBase('loopback');
  let role = /** @type {'host'|'guest'|null} */ (null);
  let peerId = '';
  const peers = new Map();
  const status = s => t.onStatus(s);

  function wire(peer, otherId, otherSend) {
    peers.set(otherId, msg => otherSend(peer, msg));
  }

  t.host = async () => {
    role = 'host';
    peerId = 'host';
    let hub = WT_MP_TRANSPORT.loopbackHubs.get(hubId);
    if (!hub) {
      hub = { host: null, guests: [] };
      WT_MP_TRANSPORT.loopbackHubs.set(hubId, hub);
    }
    hub.host = t;
    status('Loopback host ready');
  };
  t.join = async () => {
    role = 'guest';
    const hub = WT_MP_TRANSPORT.loopbackHubs.get(hubId);
    if (!hub || !hub.host) throw new Error('no loopback host');
    peerId = 'guest-' + (hub.guests.length + 1);
    hub.guests.push(t);
    wire(t, 'host', (p, msg) => hub.host.onMessage(p, msg));
    for (const g of hub.guests)
      if (g !== t) wire(t, g.getLocalId ? g.getLocalId() : 'guest', (p, msg) => g.onMessage(p, msg));
    hub.host.onPeerJoin(peerId, {});
    t.onPeerJoin('host', {});
    status('Loopback guest connected');
  };
  t.getLocalId = () => peerId;
  t.send = (id, msg) => {
    const hub = WT_MP_TRANSPORT.loopbackHubs.get(hubId);
    if (!hub) return;
    if (id === 'host' && hub.host) hub.host.onMessage(peerId, msg);
    else {
      const g = hub.guests.find(x => x.getLocalId && x.getLocalId() === id);
      if (g) g.onMessage(peerId, msg);
    }
  };
  t.broadcast = msg => {
    const hub = WT_MP_TRANSPORT.loopbackHubs.get(hubId);
    if (!hub) return;
    if (role === 'host') {
      for (const g of hub.guests) g.onMessage(peerId, msg);
    } else if (hub.host) hub.host.onMessage(peerId, msg);
  };
  t.close = () => {
    const hub = WT_MP_TRANSPORT.loopbackHubs.get(hubId);
    if (hub) {
      if (role === 'host') {
        for (const g of hub.guests) g.onPeerLeave('host');
        WT_MP_TRANSPORT.loopbackHubs.delete(hubId);
      } else {
        hub.guests = hub.guests.filter(g => g !== t);
        if (hub.host) hub.host.onPeerLeave(peerId);
      }
    }
    role = null;
    peers.clear();
    status('Disconnected');
  };
  return t;
};

// ---------- pure WebRTC SDP (manual copy codes) ----------
function packSdp(obj) {
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/=+$/, '');
  } catch {
    return '';
  }
}
function unpackSdp(code) {
  const pad = code.length % 4 ? '='.repeat(4 - (code.length % 4)) : '';
  return JSON.parse(decodeURIComponent(escape(atob(code + pad))));
}

WT_MP_TRANSPORT.packSdp = packSdp;
WT_MP_TRANSPORT.unpackSdp = unpackSdp;

/**
 * @param {RTCIceServer[]} iceServers
 * @returns {MpTransport}
 */
WT_MP_TRANSPORT.createSdp = iceServers => {
  const t = makeBase('sdp');
  /** @type {Map<string, { pc: RTCPeerConnection, dc: RTCDataChannel|null, meta: object }>} */
  const links = new Map();
  let isHost = false;
  const status = s => t.onStatus(s);

  function openDc(peerId, dc) {
    dc.binaryType = 'arraybuffer';
    dc.onmessage = ev => {
      let msg = null;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data));
      } catch {
        return;
      }
      t.onMessage(peerId, msg);
    };
    dc.onopen = () => {
      status('Data channel open · ' + peerId);
      if (typeof mpOnDataChannelOpen === 'function') mpOnDataChannelOpen(peerId);
    };
    dc.onclose = () => {
      t.onPeerLeave(peerId);
      links.delete(peerId);
    };
  }

  async function addPeer(peerId, polite) {
    const pc = new RTCPeerConnection({ iceServers });
    const entry = { pc, dc: null, meta: {} };
    links.set(peerId, entry);
    pc.onicecandidate = e => {
      if (e.candidate) entry.meta = { ...entry.meta, ice: (entry.meta.ice || []).concat(e.candidate) };
    };
    pc.ondatachannel = ev => {
      entry.dc = ev.channel;
      openDc(peerId, ev.channel);
    };
    if (isHost) {
      const dc = pc.createDataChannel('wt', { ordered: false, maxRetransmits: 0 });
      entry.dc = dc;
      openDc(peerId, dc);
    }
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitGathering(pc);
    return packSdp({ sdp: pc.localDescription, ice: entry.meta.ice || [] });
  }

  async function acceptAnswer(peerId, code, polite) {
    const entry = links.get(peerId);
    if (!entry) throw new Error('unknown peer');
    const remote = unpackSdp(code);
    await entry.pc.setRemoteDescription(remote.sdp);
    for (const c of remote.ice || []) await entry.pc.addIceCandidate(c);
    if (!isHost && polite) {
      const ans = await entry.pc.createAnswer();
      await entry.pc.setLocalDescription(ans);
      await waitGathering(entry.pc);
      return packSdp({ sdp: entry.pc.localDescription, ice: entry.meta.ice || [] });
    }
    return null;
  }

  t.host = async () => {
    isHost = true;
    status('SDP host · generate an offer code for each guest');
  };
  t.join = async () => {
    isHost = false;
    status('SDP guest · paste host offer');
  };
  t.createOfferCode = async (guestLabel = 'guest') => {
    if (!isHost) throw new Error('host only');
    const id = guestLabel + '-' + links.size;
    const code = await addPeer(id, false);
    t.onPeerJoin(id, { pending: true });
    return { peerId: id, code };
  };
  t.finishGuestOffer = async (offerCode, polite = true) => {
    if (isHost) throw new Error('guest only');
    const remote = unpackSdp(offerCode);
    const peerId = 'host';
    const pc = new RTCPeerConnection({ iceServers });
    const entry = { pc, dc: null, meta: {} };
    links.set(peerId, entry);
    pc.onicecandidate = e => {
      if (e.candidate) entry.meta = { ...entry.meta, ice: (entry.meta.ice || []).concat(e.candidate) };
    };
    pc.ondatachannel = ev => {
      entry.dc = ev.channel;
      openDc(peerId, ev.channel);
    };
    await pc.setRemoteDescription(remote.sdp);
    for (const c of remote.ice || []) await pc.addIceCandidate(c);
    const ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    await waitGathering(pc);
    const answerCode = packSdp({ sdp: pc.localDescription, ice: entry.meta.ice || [] });
    t.onPeerJoin(peerId, {});
    return answerCode;
  };
  t.applyGuestAnswer = async (peerId, answerCode) => {
    await acceptAnswer(peerId, answerCode, false);
    const entry = links.get(peerId);
    if (entry && entry.dc && entry.dc.readyState === 'open') entry.meta.pending = false;
  };
  t.send = (id, msg) => {
    const e = links.get(id);
    if (e && e.dc && e.dc.readyState === 'open') e.dc.send(JSON.stringify(msg));
  };
  t.broadcast = msg => {
    for (const [id] of links) t.send(id, msg);
  };
  t.close = () => {
    for (const [, e] of links) {
      try {
        e.dc && e.dc.close();
        e.pc.close();
      } catch {}
    }
    links.clear();
    status('Disconnected');
  };
  return t;
};

function waitGathering(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(res => {
    const done = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', done);
        res();
      }
    };
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(res, 2500);
  });
}

// ---------- Trystero (lazy ESM) ----------
let trysteroLoad = null;
/** @param {any} m */
function resolveTrysteroJoin(m) {
  if (typeof m === 'function') return m;
  if (m && typeof m.joinRoom === 'function') return m.joinRoom;
  if (m && typeof m.default === 'function') return m.default;
  if (m && m.default && typeof m.default.joinRoom === 'function') return m.default.joinRoom;
  if (m && m.default && typeof m.default.default === 'function') return m.default.default;
  return null;
}
function loadTrystero() {
  if (trysteroLoad) return trysteroLoad;
  trysteroLoad = import('https://esm.sh/trystero@0.21.8/nostr?bundle')
    .then(m => {
      const joinRoom = resolveTrysteroJoin(m);
      if (!joinRoom) throw new Error('Trystero joinRoom export missing');
      return joinRoom;
    })
    .catch(err => {
      trysteroLoad = null;
      throw err;
    });
  return trysteroLoad;
}
WT_MP_TRANSPORT.resolveTrysteroJoin = resolveTrysteroJoin;

WT_MP_TRANSPORT.createRoom = () => {
  const t = makeBase('room');
  /** @type {any} */
  let room = null;
  let selfActions = null;
  const peerMap = new Map();
  const status = s => t.onStatus(s);

  t.host = async opts => {
    const joinRoom = await loadTrystero();
    const code = (opts && opts.room) || randomRoomCode();
    room = joinRoom({ appId: 'whiskeytunnels', password: (opts && opts.password) || undefined }, code);
    selfActions = room.makeAction('wt');
    room.onPeerJoin((peerId, meta) => {
      peerMap.set(peerId, true);
      t.onPeerJoin(peerId, meta || {});
    });
    room.onPeerLeave(peerId => {
      peerMap.delete(peerId);
      t.onPeerLeave(peerId);
    });
    selfActions.on((data, peerId) => {
      let msg = data;
      if (typeof data === 'string')
        try {
          msg = JSON.parse(data);
        } catch {
          return;
        }
      t.onMessage(peerId, msg);
    });
    t._roomCode = code;
    status('Room ' + code);
    return code;
  };
  t.join = async opts => {
    if (!opts || !opts.room) throw new Error('room code required');
    const joinRoom = await loadTrystero();
    room = joinRoom({ appId: 'whiskeytunnels', password: opts.password || undefined }, opts.room);
    selfActions = room.makeAction('wt');
    room.onPeerJoin((peerId, meta) => {
      peerMap.set(peerId, true);
      t.onPeerJoin(peerId, meta || {});
    });
    room.onPeerLeave(peerId => {
      peerMap.delete(peerId);
      t.onPeerLeave(peerId);
    });
    selfActions.on((data, peerId) => {
      let msg = data;
      if (typeof data === 'string')
        try {
          msg = JSON.parse(data);
        } catch {
          return;
        }
      t.onMessage(peerId, msg);
    });
    status('Joined room ' + opts.room);
  };
  t.send = (id, msg) => {
    if (selfActions) selfActions.send(JSON.stringify(msg), id);
  };
  t.broadcast = msg => {
    if (selfActions) selfActions.send(JSON.stringify(msg));
  };
  t.close = () => {
    if (room && room.leave) room.leave();
    room = null;
    selfActions = null;
    peerMap.clear();
    status('Disconnected');
  };
  t.getRoomCode = () => t._roomCode;
  return t;
};

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[(Math.random() * chars.length) | 0];
  return s;
}

// ---------- PeerJS (lazy script) ----------
let peerJsLoad = null;
function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerJsLoad) return peerJsLoad;
  peerJsLoad = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    s.async = true;
    s.onload = () => res(window.Peer);
    s.onerror = () => rej(new Error('PeerJS load failed'));
    document.head.appendChild(s);
  });
  return peerJsLoad;
}

WT_MP_TRANSPORT.createPeer = () => {
  const t = makeBase('peer');
  /** @type {import('peerjs').default|null} */
  let peer = null;
  const conns = new Map();
  const status = s => t.onStatus(s);

  function bindConn(id, conn) {
    conn.on('data', data => {
      let msg = data;
      if (typeof data === 'string')
        try {
          msg = JSON.parse(data);
        } catch {
          return;
        }
      t.onMessage(id, msg);
    });
    conn.on('close', () => {
      conns.delete(id);
      t.onPeerLeave(id);
    });
    conn.on('open', () => t.onPeerJoin(id, {}));
  }

  t.host = async () => {
    const Peer = await loadPeerJS();
    peer = new Peer({ debug: 0 });
    await new Promise((res, rej) => {
      peer.on('open', res);
      peer.on('error', rej);
    });
    t._peerId = peer.id;
    peer.on('connection', conn => {
      bindConn(conn.peer, conn);
      conns.set(conn.peer, conn);
    });
    status('Peer ID ' + peer.id);
    return peer.id;
  };
  t.join = async opts => {
    if (!opts || !opts.peerId) throw new Error('peer id required');
    const Peer = await loadPeerJS();
    peer = new Peer({ debug: 0 });
    await new Promise((res, rej) => {
      peer.on('open', res);
      peer.on('error', rej);
    });
    const conn = peer.connect(opts.peerId, { reliable: false });
    bindConn('host', conn);
    conns.set('host', conn);
    status('Connecting to ' + opts.peerId);
  };
  t.send = (id, msg) => {
    const c = conns.get(id);
    if (c && c.open) c.send(JSON.stringify(msg));
  };
  t.broadcast = msg => {
    for (const [id] of conns) t.send(id, msg);
  };
  t.close = () => {
    for (const c of conns.values()) c.close();
    conns.clear();
    if (peer) peer.destroy();
    peer = null;
    status('Disconnected');
  };
  t.getPeerId = () => (peer ? peer.id : t._peerId);
  return t;
};

/**
 * @param {MpTransportKind} kind
 * @param {object} [opts]
 * @returns {MpTransport}
 */
WT_MP_TRANSPORT.create = (kind, opts = {}) => {
  if (kind === 'loopback') return WT_MP_TRANSPORT.createLoopback(opts.hubId || 'test');
  if (kind === 'sdp') return WT_MP_TRANSPORT.createSdp(defaultIceServers(opts.iceServers));
  if (kind === 'room') return WT_MP_TRANSPORT.createRoom();
  if (kind === 'peer') return WT_MP_TRANSPORT.createPeer();
  throw new Error('unknown transport ' + kind);
};
