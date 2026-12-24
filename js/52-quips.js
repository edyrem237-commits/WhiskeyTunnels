// Party quips: a companion remarks on what just happened, in a box beside their card at the top left (js/14-hud.js).
// Who says what lives in data/story.json (quips), written to each persona. Anyone without lines stays silent.
// Calm stretches can also trigger short queued banter exchanges (`quips.banter`).
// Nothing here draws from the seeded rnd, so quips never change a replay.

const QUIPS = STORY.quips || { speakers: {} };
const quipState = {
  at: -1e9,
  last: {},
  turn: {},
  queue: /** @type {{ id: string, text: string, at: number }[]} */ ([]),
  banterAt: -1e9,
  banterIdx: 0,
  lastFight: 0,
  wasRain: /** @type {boolean | null} */ (null),
  wasNight: /** @type {boolean | null} */ (null),
  lastTime: 0,
};
/** Show a quip line on `m` and clear any other open quip box. */
function showQuip(m, text) {
  if (venorWatching(m)) return; // too far back to be heard
  for (const o of party) o.quip = null; // one box at a time
  m.quip = { text, from: time, until: time + (QUIPS.seconds || 4.5) };
}
/** Something worth a remark happened to `about`. One companion with a line for it says it. */
function partyQuip(kind, about, speakerId = null) {
  const s = quipState;
  // `time` restarts with a new run, so a stamp from the future is stale
  const within = (t, sec) => t !== undefined && t <= time && time - t < sec;
  // going down is always worth saying something about
  if (kind !== 'down' && (within(s.at, QUIPS.gap) || within(s.last[kind], QUIPS.repeat))) return;
  const who = party.filter(
    m =>
      m !== about &&
      m.ai &&
      m.hp > 0 &&
      (!speakerId || m.storyId === speakerId) &&
      QUIPS.speakers[m.storyId]?.[kind]?.length
  );
  if (!who.length) return;
  const n = (s.turn[kind] = (s.turn[kind] ?? -1) + 1),
    m = who[n % who.length],
    lines = QUIPS.speakers[m.storyId][kind],
    key = m.storyId + '.' + kind,
    i = (s.turn[key] = (s.turn[key] ?? -1) + 1);
  s.at = s.last[kind] = time;
  s.queue = []; // reactive remarks cleanly interrupt idle banter
  showQuip(m, lines[i % lines.length]);
}
/** Watch for low health, weather/night transitions, queued banter, and calm companion exchanges. */
function tickQuips() {
  const s = quipState;
  const within = (t, sec) => t !== undefined && t <= time && time - t < sec;
  if (time < s.lastTime) {
    s.queue = [];
    s.wasRain = raining();
    s.wasNight = isNight();
    s.lastFight = time;
    s.banterAt = time;
  }
  s.lastTime = time;
  if (dialogue) {
    s.queue = [];
    return;
  }
  if (s.queue.length && time >= s.queue[0].at) {
    const item = s.queue.shift();
    const m = party.find(o => o.storyId === item.id && o.ai && o.hp > 0 && o !== ctrl);
    if (m) {
      showQuip(m, item.text);
      s.at = time;
    } else {
      s.queue = [];
    }
  }
  if (!ctrl || ctrl.hp <= 0) return;
  const low = lowHp(ctrl);
  if (low && !ctrl.wasLow) partyQuip('low_health', ctrl);
  ctrl.wasLow = low;
  const rain = raining();
  if (s.wasRain === false && rain && time > 5) partyQuip('rain_start', ctrl);
  s.wasRain = rain;
  const dark = isNight();
  if (s.wasNight === false && dark && time > 5) partyQuip('night_fall', ctrl);
  s.wasNight = dark;
  const calm = !downed.length && !ents.some(e => e.hp > 0 && dist(e, ctrl) < 11);
  if (!calm) {
    s.lastFight = time;
    return;
  }
  const banter = QUIPS.banter;
  if (
    Array.isArray(banter) &&
    banter.length &&
    !s.queue.length &&
    time - s.lastFight >= (QUIPS.banterAfter || 18) &&
    !within(s.at, QUIPS.gap || 6) &&
    !within(s.banterAt, QUIPS.banterGap || 55)
  ) {
    for (let k = 0; k < banter.length; k++) {
      const idx = (s.banterIdx + k) % banter.length;
      const b = banter[idx];
      if (!b || !Array.isArray(b.speakers) || !Array.isArray(b.lines) || !b.lines.length) continue;
      const present = b.speakers.every(id => party.some(o => o.storyId === id && o.ai && o.hp > 0 && o !== ctrl));
      if (!present) continue;
      const first = b.lines[0];
      const speaker = party.find(o => o.storyId === first.speaker && o.ai && o.hp > 0 && o !== ctrl);
      if (!speaker) continue;
      s.banterIdx = (idx + 1) % banter.length;
      showQuip(speaker, first.text);
      const step = (QUIPS.seconds || 4.5) + 0.35;
      s.queue = b.lines.slice(1).map((line, j) => ({ id: line.speaker, text: line.text, at: time + step * (j + 1) }));
      s.banterAt = s.at = time;
      break;
    }
  }
}
/** The remark beside m's card: a square box whose left edge is at x. */
function drawQuip(m, x, y) {
  const q = m.quip;
  if (!q || dialogue || time < q.from || time >= q.until) return;
  const w = Math.min(255, VW - x - 8);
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
