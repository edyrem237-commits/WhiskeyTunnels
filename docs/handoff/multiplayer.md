# Multiplayer

Part of [HANDOFF.md](../../HANDOFF.md), which has the rules and the list of topics.

WhiskeyTunnels supports optional **serverless peer-to-peer co-op** from the main menu (**Multiplayer**). Nothing loads third-party networking scripts until you connect from that screen. Single-player boot and tests stay offline-safe.

## Public and private rooms

Hosts toggle **Public** or **Private** on the Multiplayer screen. The only difference is advertising: a **Public** lobby appears in **Open public games** (host name, mode, player count, Join). A **Private** lobby is joinable only with the room code or invite link, as before.

PeerJS Cloud cannot list rooms (`listAllPeers` / `GET /peers` returns 401 on the shared key). The public list is a bulletin board on a well-known Trystero/Nostr room (`edyrem237-commits.github.io/WhiskeyTunnels` / `wt-public-lobbies-v1`) — the same public-relay import already used in `js/61-mp-transport.js`. Hosts heartbeat their listing; peers drop it on `onPeerLeave`, when it goes stale (~12s without a heartbeat), when the host closes, starts the run, fills the party, or switches to Private. Guests still join the actual match over PeerJS room codes. If the public-relay list cannot load, the UI says so and codes still work. Tests use an in-memory loopback board (`WT_MP_TRANSPORT.createLobbyBoard({ kind: 'loopback' })`), not live relays. Playwright (`navigator.webdriver`) defaults the directory to loopback so opening Multiplayer stays offline-safe.

## Transports

All modes use the same adapter in `js/61-mp-transport.js`: `host`, `join`, `send`, `broadcast`, `close`, with `onPeerJoin`, `onPeerLeave`, `onMessage`, `onStatus`.

| Mode            | UI label (player)   | Engine                                                                                                                  | How it works                                                                                                                                                |
| --------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Room code**   | Host / Join game    | PeerJS (unpkg), lazy-loaded                                                                                             | Host gets a short code and a `?join=` invite link on the same transport. Guests type the code or paste the link; peer id is `wt-` plus the normalized code. |
| **Manual code** | Copy-paste fallback | Manual WebRTC (`61-mp-transport` SDP)                                                                                   | Collapsible “Having trouble connecting?” panel. Pure `RTCPeerConnection` + `RTCDataChannel`, default STUN, optional custom relay. Invite + reply code flow. |
| **Loopback**    | (tests only)        | In-memory star hub via `WT_MP_TRANSPORT.createLoopback(hubId)`; used by `tools/smoke/multiplayer.js` and matrix suites. |

## Netcode

`js/61-mp-netcode.js` implements **host-authoritative star P2P**:

- **Host** runs the full simulation (`update`, waves, AI, combat). Connected guests are mapped to `party[]` slots (slot 0 is always the host). Remote slots use `netRemote` with input over the transport (~25 Hz).
- **Guests** send compact input packets (`mx`, `my`, aim world coords, flags, latched action edges for attack/jump/interact/ability). They do not simulate the world; they apply host snapshots (~18 Hz), including fort/deployable state, active `projs` and authoritative `projStops` impact events (so host and guests agree on every shot's path and stop point), and up to 480 zombies per snap, and interpolate their assigned party slot (camera and controls always track that slot, not the host’s character). In the lobby, changing the party-member dropdown sends `{ t: 'pick' }` to claim another open slot; the usual in-game character-switch key is disabled during co-op.
- **Levels and paths** (`js/61-mp-paths.js`): snapshots carry `paths`: each member's cooldown and glow, spell zones, shock traps, marks on foes and one-off bursts (`pathFx`), plus everyone's levels, points and skills when they change (`MP_PROGRESS`). A guest never runs a path ability; the press travels as an input edge (256 path key, 512 ultimate). Spending a point or moving an ability is a `spend` message the host checks (`spendPoint`).
- **Cleric and Nun** (`js/63-divine.js`): a guest's input carries `div` (spell in hand, button, the ally pointed at, the prayer queue), which the host checks and plays (`divineHandNet`); `Q` is edge 512. Snapshots carry `divine`: who heals whom, Divinity, prayers under way, blessings, and the barriers with their exact pieces and time left.
- **Disconnect**: a guest slot reverts to AI on the host; guests see a host-disconnect banner.

Supported lobby modes: **Zombie Waves** (`waves`) and **Dungeons** (`dungeon`). The host’s **waves map** (`wavesMapId`) and authoritative **party slot** class/subclass are sent on start and lobby sync; guest hello does not override them. Manual SDP guests send hello after the data channel opens.

## Session chat

`js/61-mp-chat.js` adds plain-text chat for everyone connected on the same P2P session. It works in the multiplayer lobby after a room link is up and during co-op play. Guests send `{ t: 'chat' }` to the host; the host rate-limits per peer, stamps the sender’s party name, and broadcasts to the room. Enter (or T in play, except village command) opens compose on keyboard/mouse; touch shows a **Chat** button only while a session is active (the button lives inside `#mpChat` so it cannot sit on the log, and an unread badge appears on it). Open chat has a close control; the log’s wheel only scrolls the log. CSS honors `[hidden]` and `body:not(.mp-chat-on)` so author `display:flex` rules cannot leave the button or compose box on the main menu or in solo play. In the lobby the panel mounts into `#mpChatDock`, a layout column beside the Host/Party cards (stacked under them on a narrow screen), so it cannot cover the heading, header, or card arches. In play, layout (`mpChatApplyLayout`) measures the painted panel, then places it with a gap from all party rows, the player at screen centre, the stage title banner while it is showing, the desktop weapon line under the hotbar, the hotbar, wave/coins panel, and in-play touch sticks/buttons. On a phone it hugs the left edge under the party rows (above the stick). Closed, a new line peeks for a few seconds (sender and the start of the newest message, ellipsis if it does not fit, never the tail or a half-cut line) then fades and does not take taps; idle touch shows only the Chat button. Open, the panel widens enough for about twenty characters of typed text (Send wraps to its own row if needed) and the log snaps to whole lines. Desktop placement is unchanged; the closed log fades there too. The panel is not max-height clipped, so the input, Send, and message lines stay fully readable; only compose controls take pointer events. On a phone, `visualViewport` keeps the open box above the keyboard, and the rotate-phone overlay hides chat. Escape closes and clears stuck keys; typing does not reach movement or combat (`mpChatCapturing` gates `inputDir` and guest input packets). `tools/smoke/multiplayer-chat-layout.js` checks computed visibility and real size (not the `hidden` property), self-overlap, clipping of input/Send, menu/solo, lobby headings/cards, a four-member roster, and HUD clearance at several desktop and phone sizes. No global chat, voice, or new backend.

## Testing locally

1. `npm ci` and Playwright Chromium as in [testing.md](testing.md).
2. **Automated**: `npm test -- multiplayer` runs loopback handshake, slot assignment, input, snapshot, disconnect, a real browser SDP loopback WebRTC test, and public/private lobby advertising (toggle, list, join, unadvertise on close/start/full).
3. **Manual**: serve the folder (`python3 -m http.server`), open two browsers or tabs, Multiplayer → Host game / Join game with the same room code, or use the manual copy-paste fallback if the broker is blocked.

Test hooks: `window.WT_MP` exposes `MP`, transport factory, and helpers for in-page tests.
