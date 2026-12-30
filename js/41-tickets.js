// Attack tickets (data: sword.tickets), as in Doom: an enemy needs a free ticket on a party member before it may go in
// and swing at them. The rest wait just outside, circling (zombies shuffle), until one comes free. A ticket is only a
// mark on its holder (`tkt`, the member it is for) and `tickTickets` counts them afresh every frame, so one held by an
// enemy that died, was stunned, parried or put off its swing can't get lost. Ranged attacks, blows at buildings and
// bombers need none. Bosses and demons are never kept waiting, but their tickets count, so their helpers hold back.

/** @type {any} */
let ticketRules;
/** Per party member: tickets out, and who is next in line. @type {WeakMap<object, any>} */
const ticketDesks = new WeakMap();
function ticketDesk(m) {
  let d = ticketDesks.get(m);
  if (!d) ticketDesks.set(m, (d = { used: 0, held: 0, gone: 0, rush: 0, next: null, score: 0, at: 0 }));
  return d;
}
const ticketsOn = () => !!(ticketRules = SW.tickets);
const ticketFree = e => e.boss || !!DEMON_MINDS[e.b.ai];
/** How many tickets this enemy's attack takes up. */
const ticketCost = e => (e.b.sturdy || e.elite || ticketRules.heavyTypes.includes(e.type) ? ticketRules.heavyCost : 1);
/** Tickets on one party member: `foes`, or for the horde `zombies` rising to `zombiesMax` by wave `zombiesMaxWave`. */
function ticketLimit(e) {
  const T = ticketRules;
  if (!e.zombie) return T.foes;
  const k = clamp((wave - 1) / Math.max(1, T.zombiesMaxWave - 1), 0, 1);
  return Math.round(T.zombies + (T.zombiesMax - T.zombies) * k);
}
function ticketBack(e) {
  e.tkt = null;
  e.tktSwung = e.tktCut = false;
  e.tktRest = time + ticketRules.rest;
}
function ticketTake(e, tgt) {
  e.tkt = tgt;
  e.tktSwung = e.tktCut = false;
  e.tktEnd = time + ticketRules.approach;
  e.tktWait = 0;
  const desk = ticketDesk(tgt);
  desk.used += ticketCost(e);
  desk.held++;
}
/**
 * May this enemy go in on `tgt`? Asking puts it in line: `tickTickets` hands the next free one to the best placed.
 * `wait` holds how long it has stood in line, so nobody is passed over for ever.
 */
function ticketFor(e, tgt, d, dt) {
  if (!ticketsOn()) return true;
  if (e.tkt === tgt) return true;
  if (ticketFree(e)) {
    ticketTake(e, tgt);
    return true;
  }
  e.tkt = null;
  e.tktWait = (e.tktWait || 0) + dt;
  // one that has just had its go stands behind everyone who has not; in the horde only by a little, or the back rows
  // would hold tickets they can't push through to use
  const desk = ticketDesk(tgt),
    // those the target is facing go first
    behind = (e.x - tgt.x) * Math.cos(tgt.face || 0) + (e.y - tgt.y) * Math.sin(tgt.face || 0) < 0,
    score =
      d +
      (behind ? ticketRules.behindTiles : 0) -
      e.tktWait * (e.zombie ? ticketRules.zombiePatience : ticketRules.patience) +
      (time < (e.tktRest || 0) ? (e.zombie ? ticketRules.zombieRestTiles : 100) : 0);
  if (!desk.next || score < desk.score) {
    desk.next = e;
    desk.score = score;
  }
  return false;
}
/** Once a frame, before the enemies move: take back finished tickets, count the rest, hand out the next. */
function tickTickets() {
  if (!ticketsOn()) return;
  for (const m of party) {
    const desk = ticketDesk(m);
    desk.used = 0;
    desk.gone = desk.held; // holders last frame, less those still in the list: what is left was killed
    desk.held = 0;
  }
  for (const e of ents) {
    const m = e.tkt;
    if (!m) continue;
    const desk = ticketDesk(m),
      swinging = e.st === 'wind' || e.st === 'charge';
    desk.gone--;
    if (swinging) e.tktSwung = true;
    // done, stunned, knocked out of its swing, never got there, or its target is gone
    if (
      e.hp <= 0 ||
      (!swinging && (e.st === 'rec' || e.st === 'stun' || e.tktSwung || time > e.tktEnd)) ||
      !party.includes(m)
    ) {
      // cut short by a blow: the next one steps in at once
      if (e.hp <= 0 || e.tktCut || (e.tktSwung && e.st !== 'rec')) desk.rush++;
      ticketBack(e);
    } else {
      desk.used += ticketCost(e);
      desk.held++;
    }
  }
  for (const m of party) {
    const desk = ticketDesk(m),
      e = desk.next;
    desk.next = null;
    if (desk.gone > 0) desk.rush += desk.gone;
    desk.rush = Math.min(desk.rush, 3);
    if (!e || e.hp <= 0 || (time < desk.at && !desk.rush)) continue;
    // a heavy may always go in alone, however few tickets there are
    if (desk.used && desk.used + ticketCost(e) > ticketLimit(e)) continue;
    ticketTake(e, m);
    if (desk.rush) {
      desk.rush--;
      e.tktRush = time + ticketRules.rushSeconds;
    }
    desk.at = time + ticketRules.gap;
  }
}
/** Walking pace: a zombie with a ticket lurches in, and anyone taking over from a cancelled swing hurries. */
const ticketPace = e =>
  !e.tkt || !ticketRules ? 1 : time < (e.tktRush || 0) ? ticketRules.rushPace : e.zombie ? ticketRules.zombieLurch : 1;
/** Waiting for a ticket: keep `ring` tiles off the target and drift round it. `sp` is this frame's full step. */
function ticketHold(e, tgt, d, a, sp, dt) {
  const T = ticketRules,
    ring = (e.zombie ? T.zombieRing : T.ring) + e.r;
  if (!e.side) e.side = rnd() < 0.5 ? -1 : 1;
  e.tktTurn = (e.tktTurn ?? 1 + rnd()) - dt;
  if (e.tktTurn <= 0) {
    e.tktTurn = 1 + rnd() * 2;
    if (rnd() < 0.5) e.side = -e.side;
  }
  // in or out until it stands on the ring, and always a little to the side
  const off = clamp((d - ring) / 0.4, -1, 1),
    x = Math.cos(a),
    y = Math.sin(a),
    k = sp * (e.zombie ? T.zombiePace : T.pace);
  const inward = off > 0 ? off * sp : off * k,
    round = e.side * k * (1 - Math.abs(off) * 0.6);
  e.face = a;
  moveBody(e, x * inward - y * round, y * inward + x * round);
}
