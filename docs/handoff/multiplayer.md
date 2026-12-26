# Multiplayer

Part of [HANDOFF.md](../../HANDOFF.md), which has the rules and the list of topics.

WhiskeyTunnels supports optional **serverless peer-to-peer co-op** from the main menu (**Multiplayer**). Nothing loads third-party networking scripts until you connect from that screen. Single-player boot and tests stay offline-safe.

## Transports

All modes use the same adapter in `js/61-mp-transport.js`: `host`, `join`, `send`, `broadcast`, `close`, with `onPeerJoin`, `onPeerLeave`, `onMessage`, `onStatus`.

| Mode            | UI label (player) | Engine                                                                                                                  | How it works                                                                                                                                                                                |
| --------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Room code**   | Quick room code   | Trystero (Nostr CDN, default)                                                                                           | Lazy-loads when you connect. Host gets a short code; guests enter the same code and optional password.                                                                                      |
| **Direct ID**   | Direct join link  | PeerJS (unpkg)                                                                                                          | Host shares a join link ID; guests paste it.                                                                                                                                                |
| **Manual code** | Copy-paste codes  | Manual WebRTC (`61-mp-transport` SDP)                                                                                   | Pure `RTCPeerConnection` + `RTCDataChannel`, STUN `stun.cloudflare.com:3478` and `stun:stun.l.google.com:19302`, plus optional relay in Expert. Invite code + reply code flow in the lobby. |
| **Loopback**    | (tests only)      | In-memory star hub via `WT_MP_TRANSPORT.createLoopback(hubId)`; used by `tools/smoke/multiplayer.js` and matrix suites. |

## Netcode

`js/61-mp-netcode.js` implements **host-authoritative star P2P**:

- **Host** runs the full simulation (`update`, waves, AI, combat). Connected guests are mapped to `party[]` slots (slot 0 is always the host). Remote slots use `netRemote` with input over the transport (~25 Hz).
- **Guests** send compact input packets (`mx`, `my`, aim world coords, flags, latched action edges for attack/jump/interact/ability). They do not simulate the world; they apply host snapshots (~18 Hz), including fort/deployable state and up to 480 zombies per snap, and interpolate their own `ctrl` position.
- **Disconnect**: a guest slot reverts to AI on the host; guests see a host-disconnect banner.

Supported lobby modes: **Zombie Waves** (`waves`) and **Dungeons** (`dungeon`). The host’s **waves map** (`wavesMapId`) and authoritative **party slot** class/subclass are sent on start and lobby sync; guest hello does not override them. Manual SDP guests send hello after the data channel opens.

## Testing locally

1. `npm ci` and Playwright Chromium as in [testing.md](testing.md).
2. **Automated**: `npm test -- multiplayer` runs loopback handshake, slot assignment, input, snapshot, disconnect, and a real browser SDP loopback WebRTC test.
3. **Manual**: serve the folder (`python3 -m http.server`), open two browsers or tabs, Multiplayer → same transport. For Manual code, complete offer/answer on one machine with two tabs. For room code or PeerJS, use two browsers on the same network.

Test hooks: `window.WT_MP` exposes `MP`, transport factory, and helpers for in-page tests.
