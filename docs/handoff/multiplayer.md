# Multiplayer

Part of [HANDOFF.md](../../HANDOFF.md), which has the rules and the list of topics.

WhiskeyTunnels supports optional **serverless peer-to-peer co-op** from the main menu (**Multiplayer**). Nothing loads third-party networking scripts until you connect from that screen. Single-player boot and tests stay offline-safe.

## Transports

All modes use the same adapter in `js/61-mp-transport.js`: `host`, `join`, `send`, `broadcast`, `close`, with `onPeerJoin`, `onPeerLeave`, `onMessage`, `onStatus`.

| Mode            | UI label            | How it works                                                                                                                                                                                                                       |
| --------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Room code**   | Room code (default) | Lazy-loads [Trystero](https://github.com/dmotz/trystero) (Nostr) from ESM CDN when you connect. Host gets a short code; guests enter the same code and optional password.                                                          |
| **Direct ID**   | Direct ID           | Lazy-loads PeerJS from unpkg when you connect. Host shares a Peer ID; guests paste it.                                                                                                                                             |
| **Manual code** | Manual code         | Pure `RTCPeerConnection` + `RTCDataChannel`, STUN `stun.cloudflare.com:3478` and `stun:stun.l.google.com:19302`, plus optional custom STUN/TURN in Advanced. Host generates an offer code per guest; guest returns an answer code. |
| **Loopback**    | (tests only)        | In-memory star hub via `WT_MP_TRANSPORT.createLoopback(hubId)`; used by `tools/smoke/multiplayer.js` and matrix suites.                                                                                                            |

## Netcode

`js/61-mp-netcode.js` implements **host-authoritative star P2P**:

- **Host** runs the full simulation (`update`, waves, AI, combat). Connected guests are mapped to `party[]` slots (slot 0 is always the host). Remote slots use `netRemote` with input over the transport (~25 Hz).
- **Guests** send compact input packets (`mx`, `my`, aim world coords, flags, action edges). They do not simulate the world; they apply host snapshots (~18 Hz) and interpolate their own `ctrl` position.
- **Disconnect**: a guest slot reverts to AI on the host; guests see a host-disconnect banner.

Supported lobby modes: **Zombie Waves** (`waves`) and **Dungeons Freeplay** (`dungeon`).

## Testing locally

1. `npm ci` and Playwright Chromium as in [testing.md](testing.md).
2. **Automated**: `npm test -- multiplayer` runs loopback handshake, slot assignment, input, snapshot, disconnect, and a real browser SDP loopback WebRTC test.
3. **Manual**: serve the folder (`python3 -m http.server`), open two browsers or tabs, Multiplayer → same transport. For Manual code, complete offer/answer on one machine with two tabs. For room code or PeerJS, use two browsers on the same network.

Test hooks: `window.WT_MP` exposes `MP`, transport factory, and helpers for in-page tests.
