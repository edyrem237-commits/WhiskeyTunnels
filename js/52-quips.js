// Party quips: a companion remarks on what just happened, in a box beside their card at the top left (js/14-hud.js).
// Who says what lives in data/story.json (quips), written to each persona. Anyone without lines stays silent.
// Nothing here draws from the seeded rnd, so quips never change a replay.

const QUIPS = STORY.quips || { speakers: {} };
const quipState = { at: -1e9, last: {}, turn: {} };
/** Something worth a remark happened to `about`. One companion with a line for it says it. */
function partyQuip(kind, about) {
  const s = quipState;
  // `time` restarts with a new run, so a stamp from the future is stale
  const within = (t, sec) => t !== undefined && t <= time && time - t < sec;
  // going down is always worth saying something about
  if (kind !== 'down' && (within(s.at, QUIPS.gap) || within(s.last[kind], QUIPS.repeat))) return;
  const who = party.filter(m => m !== about && m.ai && m.hp > 0 && QUIPS.speakers[m.storyId]?.[kind]?.length);
  if (!who.length) return;
  const n = (s.turn[kind] = (s.turn[kind] ?? -1) + 1),
    m = who[n % who.length],
    lines = QUIPS.speakers[m.storyId][kind],
    key = m.storyId + '.' + kind,
    i = (s.turn[key] = (s.turn[key] ?? -1) + 1);
  s.at = s.last[kind] = time;
  for (const o of party) o.quip = null; // one box at a time
  m.quip = { text: lines[i % lines.length], from: time, until: time + QUIPS.seconds };
}
/** Watch for the member you control dropping to low health. */
function tickQuips() {
  if (!ctrl || ctrl.hp <= 0) return;
  const low = lowHp(ctrl);
  if (low && !ctrl.wasLow) partyQuip('low_health', ctrl);
  ctrl.wasLow = low;
}
/** The remark beside m's card: a square box whose left edge is at x. */
function drawQuip(m, x, y) {
  const q = m.quip;
  if (!q || dialogue || time < q.from || time >= q.until) return;
  const w = Math.min(230, VW - x - 8);
  if (w < 120) return;
  ctx.save();
  ctx.font = uiText(13);
  ctx.textAlign = 'left';
  const lines = [''];
  for (const word of q.text.split(' ')) {
    const next = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + word : word;
    if (ctx.measureText(next).width <= w - 20 || !lines[lines.length - 1]) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  const h = 30 + lines.length * 16;
  drawSlate(x, y, w, h, '#aaa9a4');
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(15);
  ctx.fillText(m.name || m.c.name, x + 10, y + 18, w - 20);
  ctx.font = uiText(13);
  lines.forEach((line, i) => ctx.fillText(line, x + 10, y + 36 + i * 16, w - 20));
  ctx.restore();
}
