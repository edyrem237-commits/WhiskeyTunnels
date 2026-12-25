// The leaderboard: what each party member did this run. Counted in damage() and onPartyKill() (kills and damage), and
// in js/43-downed.js and memberDied() (knocks, revives, deaths). Shown with KB.scores.

const TALLY_KEYS = ['damage', 'kills', 'deaths', 'knocks', 'revives'];
/** Everyone who did something this run, so the dead keep their row. @type {any[]} */
let tallied = [];
let scoresOpen = false;

/** A new or loaded run starts with an empty board; loaded members bring their own numbers. */
function resetTally() {
  tallied = [];
  scoresOpen = false;
}
/** The numbers of m, whole and finite whatever a save held. */
function tallyOf(m) {
  const had = m.tally || {};
  if (!tallied.includes(m)) {
    tallied.push(m);
    m.tally = {};
    for (const k of TALLY_KEYS) m.tally[k] = Number.isFinite(had[k]) && had[k] > 0 ? had[k] : 0;
  }
  return m.tally;
}
function addTally(m, key, n = 1) {
  if (isMember(m)) tallyOf(m)[key] += n;
}
/** One row per member of this run, dead or alive, most damage first. */
function combatStats() {
  for (const m of [...party, ...downed.map(d => d.m)]) tallyOf(m);
  return tallied
    .map(m => ({
      m,
      name: m.name || m.c.name,
      ...m.tally,
      down: downed.some(d => d.m === m),
      dead: m.hp <= 0 && !downed.some(d => d.m === m),
    }))
    .sort((a, b) => b.damage - a.damage || b.kills - a.kills);
}
const TALLY_ROW = 30;
const TALLY_MAX = 10; // rows drawn
const tallyHeight = () => 40 + Math.min(TALLY_MAX, combatStats().length) * TALLY_ROW;
/** The table, centred on cx with its top at y. */
function drawTally(cx, y) {
  const rows = combatStats().slice(0, TALLY_MAX),
    w = Math.min(620, VW - 24),
    x = Math.round(cx - w / 2),
    nameW = w * 0.32,
    colW = (w - nameW - 14) / TALLY_KEYS.length,
    right = i => x + nameW + colW * (i + 1);
  drawSlate(x, y, w, 40 + rows.length * TALLY_ROW);
  ctx.textAlign = 'right';
  ctx.font = uiText(12, true);
  ctx.fillStyle = UI.muted;
  TALLY_KEYS.forEach((k, i) => ctx.fillText(k.toUpperCase(), right(i), y + 23, colW - 6));
  rows.forEach((r, n) => {
    const ry = y + 34 + n * TALLY_ROW;
    if (r.m === ctrl) {
      ctx.fillStyle = '#39393c';
      ctx.fillRect(x + 1, ry, w - 2, TALLY_ROW);
    }
    ctx.fillStyle = r.m.c.color;
    ctx.fillRect(x + 1, ry + 4, 4, TALLY_ROW - 8);
    ctx.textAlign = 'left';
    ctx.font = uiText(14, true);
    ctx.fillStyle = r.dead ? UI.muted : UI.paper;
    const mark = state === 'dead' ? '' : r.down ? ' (down)' : r.dead ? ' (dead)' : '';
    ctx.fillText(r.name + mark, x + 16, ry + 20, nameW - 20);
    ctx.textAlign = 'right';
    ctx.font = uiText(14);
    TALLY_KEYS.forEach((k, i) => ctx.fillText(r[k] ? fmtNum(r[k]) : '0', right(i), ry + 20, colW - 6));
  });
  ctx.textAlign = 'left';
}
/** The board over the running game. */
function drawScores() {
  if (!scoresOpen || !ctrl || state !== 'play' || dialogue) return;
  const h = tallyHeight(),
    y = Math.max(130, Math.round(VH * 0.42 - h / 2));
  ctx.textAlign = 'center';
  ctx.font = uiDisplay(30);
  const w = ctx.measureText('Leaderboard').width + 48;
  drawSlate(VW / 2 - w / 2, y - 44, w, 44);
  ctx.fillStyle = UI.paper;
  ctx.fillText('Leaderboard', VW / 2, y - 13);
  drawTally(VW / 2, y);
  drawUiHint(VW / 2, y + h + 16, touchOn ? 'Menu: hide leaderboard' : keyName(KB.scores) + ' or Esc: close');
  ctx.textAlign = 'left';
}
