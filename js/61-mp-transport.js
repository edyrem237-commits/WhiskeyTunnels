// Serverless P2P transports: room code + invite link (PeerJS), manual SDP WebRTC, loopback (tests). Trystero helpers remain for unit checks.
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
  t.getPeerId = () => peerId;
  t.getRoomCode = () => formatRoomDisplay(hubId);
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

/** Room codes → stable PeerJS ids (primary co-op path; guests always talk to alias "host"). */
function normalizeRoomCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

WT_MP_TRANSPORT.normalizeRoomCode = normalizeRoomCode;

function formatRoomDisplay(code) {
  const n = normalizeRoomCode(code);
  if (!n) return '';
  if (n.length >= 6) return n.slice(0, 3) + '-' + n.slice(3, 6) + (n.length > 6 ? n.slice(6) : '');
  if (n.length > 3) return n.slice(0, 3) + '-' + n.slice(3);
  return n;
}

WT_MP_TRANSPORT.formatRoomDisplay = formatRoomDisplay;

function roomPeerId(code) {
  const n = normalizeRoomCode(code);
  if (!n) throw new Error('room code required');
  return 'wt-' + n.slice(0, 40);
}

WT_MP_TRANSPORT.roomPeerId = roomPeerId;

/** Accept a bare code or a full invite URL with ?join=. */
function parseJoinFromInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    if (/^https?:\/\//i.test(s) || s.includes('?')) {
      const url = s.includes('://') ? s : 'https://invite.local/' + s.replace(/^\?/, '');
      const u = new URL(url);
      const j = u.searchParams.get('join');
      if (j) return normalizeRoomCode(j);
    }
  } catch {}
  const m = s.match(/[?&]join=([^&#]+)/i);
  if (m) return normalizeRoomCode(decodeURIComponent(m[1]));
  return normalizeRoomCode(s);
}

WT_MP_TRANSPORT.parseJoinFromInput = parseJoinFromInput;

// ---------- Trystero (lazy ESM — unit tests only; room code uses PeerJS) ----------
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

function randomRoomCode(len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[(Math.random() * chars.length) | 0];
  return s;
}

WT_MP_TRANSPORT.randomRoomCode = randomRoomCode;

WT_MP_TRANSPORT.createRoom = () => WT_MP_TRANSPORT._createPeerLink('room');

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

/**
 * PeerJS link: room codes use a deterministic wt-… id; legacy peer mode uses a random broker id.
 * @param {'room'|'peer'} kind
 */
WT_MP_TRANSPORT._createPeerLink = kind => {
  const t = makeBase(kind);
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

  function openPeerBroker(Peer, id) {
    return new Promise((res, rej) => {
      const inst = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
      const timer = setTimeout(() => {
        try {
          inst.destroy();
        } catch {}
        rej(new Error('connection timed out'));
      }, 32000);
      inst.on('open', () => {
        clearTimeout(timer);
        res(inst);
      });
      inst.on('error', e => {
        clearTimeout(timer);
        try {
          inst.destroy();
        } catch {}
        rej(e);
      });
    });
  }

  function waitConnOpen(conn) {
    if (conn.open) return Promise.resolve();
    return new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('connection timed out')), 32000);
      conn.on('open', () => {
        clearTimeout(timer);
        res();
      });
      conn.on('error', e => {
        clearTimeout(timer);
        rej(e);
      });
    });
  }

  t.host = async opts => {
    const Peer = await loadPeerJS();
    const wantCustom = opts && normalizeRoomCode(opts.room);
    let code = wantCustom || randomRoomCode(6);
    let lastErr = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const peerId = kind === 'room' || wantCustom ? roomPeerId(code) : undefined;
      try {
        peer = await openPeerBroker(Peer, peerId);
        break;
      } catch (e) {
        lastErr = e;
        const msg = String((e && e.message) || e || '');
        if ((kind === 'room' || wantCustom) && /taken|unavailable|exists/i.test(msg)) {
          code = randomRoomCode(6);
          continue;
        }
        throw e;
      }
    }
    if (!peer) throw lastErr || new Error('Could not open room');
    t._peerId = peer.id;
    if (kind === 'room') t._roomCode = formatRoomDisplay(code);
    peer.on('connection', conn => {
      bindConn(conn.peer, conn);
      conns.set(conn.peer, conn);
    });
    if (kind === 'room') {
      status('Room ' + t._roomCode);
      return t._roomCode;
    }
    status('Peer ID ' + peer.id);
    return peer.id;
  };
  t.join = async opts => {
    const Peer = await loadPeerJS();
    let target = '';
    if (kind === 'room') {
      const code = parseJoinFromInput((opts && opts.room) || (opts && opts.peerId) || '');
      if (!code) throw new Error('room code required');
      target = roomPeerId(code);
      t._roomCode = formatRoomDisplay(code);
    } else {
      target = (opts && opts.peerId) || '';
      if (!target) throw new Error('peer id required');
    }
    peer = await openPeerBroker(Peer, undefined);
    const conn = peer.connect(target, { reliable: false });
    bindConn('host', conn);
    conns.set('host', conn);
    status('Connecting…');
    await waitConnOpen(conn);
    status(kind === 'room' ? 'Joined room ' + t._roomCode : 'Connected');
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
  t.getRoomCode = () => t._roomCode;
  return t;
};

WT_MP_TRANSPORT.createPeer = () => WT_MP_TRANSPORT._createPeerLink('peer');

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

// ---------- Public lobby directory ----------
// PeerJS Cloud cannot list rooms (GET /peers is 401 unless a private key is enabled).
// Open public games are advertised on a well-known Trystero/Nostr room — the same
// public-relay stack this file already lazy-loads. Loopback is for tests only.
WT_MP_TRANSPORT.LOBBY_APP_ID = 'edyrem237-commits.github.io/WhiskeyTunnels';
WT_MP_TRANSPORT.LOBBY_ROOM = 'wt-public-lobbies-v1';
WT_MP_TRANSPORT.LOBBY_TTL_MS = 12000;
WT_MP_TRANSPORT.LOBBY_HEARTBEAT_MS = 4000;
WT_MP_TRANSPORT.lobbyBoardKind = typeof navigator !== 'undefined' && navigator.webdriver ? 'loopback' : 'trystero';
WT_MP_TRANSPORT.lobbyBoardHubId = 'public';
WT_MP_TRANSPORT.loopbackLobbyBoards = new Map();

/**
 * @param {any} raw
 * @returns {{ room: string, host: string, mode: string, players: number, max: number }|null}
 */
function sanitizeLobbyAd(raw) {
  if (!raw || raw.gone) return null;
  const room = normalizeRoomCode(raw.room);
  if (!room) return null;
  const host = String(raw.host || 'Host')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  const mode = raw.mode === 'dungeon' ? 'dungeon' : 'waves';
  const maxCap = typeof PARTY_MAX === 'number' ? PARTY_MAX : 7;
  let max = raw.max | 0;
  if (max < 2) max = 4;
  if (max > maxCap) max = maxCap;
  let players = raw.players | 0;
  if (players < 1) players = 1;
  if (players > max) players = max;
  return { room, host: host || 'Host', mode, players, max };
}

WT_MP_TRANSPORT.sanitizeLobbyAd = sanitizeLobbyAd;

/** @param {{ players: number, max: number }} ad */
function lobbyAdOpen(ad) {
  return !!(ad && ad.players < ad.max);
}

WT_MP_TRANSPORT.lobbyAdOpen = lobbyAdOpen;

function pruneLobbyAds(map, now) {
  const ttl = WT_MP_TRANSPORT.LOBBY_TTL_MS;
  for (const [id, row] of map) {
    if (!row || now - row.at > ttl) map.delete(id);
  }
}

function makeLobbyBoardBase(kind) {
  return {
    kind,
    onChange() {},
    onStatus() {},
    list() {
      return [];
    },
    advertise() {},
    unadvertise() {},
    close() {},
    ready: Promise.resolve(),
  };
}

function createLoopbackLobbyBoard(hubId) {
  const id = 'lb-' + Math.random().toString(36).slice(2, 10);
  let hub = WT_MP_TRANSPORT.loopbackLobbyBoards.get(hubId);
  if (!hub) {
    hub = { ads: new Map(), listeners: new Set(), timer: 0 };
    WT_MP_TRANSPORT.loopbackLobbyBoards.set(hubId, hub);
  }
  const board = makeLobbyBoardBase('loopback');
  board.id = id;

  function notify() {
    pruneLobbyAds(hub.ads, Date.now());
    for (const b of hub.listeners) {
      try {
        b.onChange(b.list());
      } catch {}
    }
  }

  if (!hub.timer) {
    hub.timer = setInterval(() => {
      const before = hub.ads.size;
      pruneLobbyAds(hub.ads, Date.now());
      if (hub.ads.size !== before) notify();
    }, 400);
  }

  board.list = () => {
    pruneLobbyAds(hub.ads, Date.now());
    const out = [];
    for (const [peer, row] of hub.ads) {
      if (peer === id || !row || !row.ad) continue;
      if (lobbyAdOpen(row.ad)) out.push({ ...row.ad });
    }
    return out;
  };
  board.advertise = raw => {
    const ad = sanitizeLobbyAd(raw);
    if (!ad) return;
    hub.ads.set(id, { ad, at: Date.now() });
    notify();
  };
  board.unadvertise = () => {
    if (hub.ads.delete(id)) notify();
  };
  board.close = () => {
    hub.ads.delete(id);
    hub.listeners.delete(board);
    if (!hub.listeners.size) {
      if (hub.timer) clearInterval(hub.timer);
      hub.timer = 0;
      WT_MP_TRANSPORT.loopbackLobbyBoards.delete(hubId);
    } else notify();
  };
  hub.listeners.add(board);
  board.ready = Promise.resolve(board);
  return board;
}

function createTrysteroLobbyBoard() {
  const ads = new Map();
  let room = null;
  let sendAd = null;
  let mine = null;
  let beat = 0;
  let closed = false;
  const board = makeLobbyBoardBase('trystero');

  function emit() {
    pruneLobbyAds(ads, Date.now());
    try {
      board.onChange(board.list());
    } catch {}
  }

  board.list = () => {
    pruneLobbyAds(ads, Date.now());
    const out = [];
    for (const row of ads.values()) {
      if (row && row.ad && lobbyAdOpen(row.ad)) out.push({ ...row.ad });
    }
    return out;
  };
  board.advertise = raw => {
    mine = sanitizeLobbyAd(raw);
    if (!mine || !sendAd) return;
    sendAd(mine);
    if (!beat)
      beat = setInterval(() => {
        if (mine && sendAd) sendAd(mine);
      }, WT_MP_TRANSPORT.LOBBY_HEARTBEAT_MS);
  };
  board.unadvertise = () => {
    mine = null;
    if (beat) {
      clearInterval(beat);
      beat = 0;
    }
    if (sendAd) sendAd({ gone: true });
  };
  board.close = () => {
    closed = true;
    board.unadvertise();
    try {
      if (room && typeof room.leave === 'function') room.leave();
    } catch {}
    room = null;
    sendAd = null;
    ads.clear();
  };

  board.ready = loadTrystero()
    .then(joinRoom => {
      if (closed) return board;
      room = joinRoom({ appId: WT_MP_TRANSPORT.LOBBY_APP_ID }, WT_MP_TRANSPORT.LOBBY_ROOM);
      const pair = room.makeAction('ad');
      sendAd = pair[0];
      const getAd = pair[1];
      getAd((data, peerId) => {
        if (!data || data.gone) ads.delete(peerId);
        else {
          const ad = sanitizeLobbyAd(data);
          if (ad) ads.set(peerId, { ad, at: Date.now() });
          else ads.delete(peerId);
        }
        emit();
      });
      room.onPeerJoin(peerId => {
        if (mine && sendAd) sendAd(mine, peerId);
      });
      room.onPeerLeave(peerId => {
        ads.delete(peerId);
        emit();
      });
      if (mine && sendAd) sendAd(mine);
      board.onStatus('Public lobby list ready');
      emit();
      return board;
    })
    .catch(err => {
      board.onStatus(String((err && err.message) || err || 'Public list failed'));
      throw err;
    });

  return board;
}

/**
 * @param {{ kind?: string, hubId?: string }} [opts]
 */
WT_MP_TRANSPORT.createLobbyBoard = (opts = {}) => {
  const kind = opts.kind || WT_MP_TRANSPORT.lobbyBoardKind || 'trystero';
  if (kind === 'loopback') return createLoopbackLobbyBoard(opts.hubId || WT_MP_TRANSPORT.lobbyBoardHubId || 'public');
  return createTrysteroLobbyBoard();
};
