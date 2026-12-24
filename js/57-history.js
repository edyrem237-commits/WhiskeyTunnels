// Dialogue history: the last lines you have been shown, opened from a dialogue box or the quest list.
// It is kept in story.history and saved with the campaign. It opens over the dialogue, which stays where it was.
const HISTORY_MAX = 200;

/** Remember the line now on screen. */
function logDialogue() {
  if (!story || editOn || !dialogue || dialogue.kind !== 'talk') return;
  const line = dialogue.lines[dialogue.i];
  if (!line?.text) return;
  const log = story.history || (story.history = []);
  log.push({ who: dialogueName(line.speaker), text: line.text });
  if (log.length > HISTORY_MAX) log.splice(0, log.length - HISTORY_MAX);
}
/** A reply you picked from a list is something you said. */
function logReply(text) {
  if (!story || editOn) return;
  (story.history || (story.history = [])).push({ who: dialogueName('player'), text });
  if (story.history.length > HISTORY_MAX) story.history.shift();
}
const hasHistory = () => !!dialogue && (dialogue.kind === 'talk' || dialogue.kind === 'quests');
function historyButton() {
  if (dialogue.kind === 'talk') {
    const B = dialogueBox();
    return { x: B.x + B.w - 134, y: B.y - 16, w: 120, h: 32 };
  }
  const L = questLayout(questList());
  return { x: L.x + L.w - 138, y: L.y + 16, w: 120, h: 32 };
}
function historyPanel() {
  const w = Math.min(860, VW - 32),
    h = Math.min(560, VH - 40);
  const x = Math.round((VW - w) / 2),
    y = Math.round((VH - h) / 2);
  return { x, y, w, h, close: { x: x + w - 138, y: y + 16, w: 120, h: 32 } };
}
/** `dialogue.log`: how many rows up from the newest you have scrolled, or undefined while the history is shut. */
function toggleHistory(open = dialogue.log === undefined) {
  if (open) dialogue.log = 0;
  else delete dialogue.log;
  sfx('ui_click');
}
function scrollHistory(rows) {
  dialogue.log = Math.max(0, dialogue.log + rows);
}
/** Returns true when the key was used. H opens and shuts it, unless H is bound to something else. */
function historyKey(k) {
  if (!hasHistory()) return false;
  const h = k === 'h' && !Object.values(KB).includes('h');
  if (dialogue.log === undefined) {
    if (h) toggleHistory();
    return h;
  }
  if (h || k === 'escape' || k === KB.settings) toggleHistory(false);
  else if (k === 'arrowup' || k === KB.up) scrollHistory(3);
  else if (k === 'arrowdown' || k === KB.down) scrollHistory(-3);
  return true;
}
function historyClick() {
  if (!hasHistory()) return false;
  if (dialogue.log === undefined) {
    if (!overRect(historyButton())) return false;
    toggleHistory();
  } else if (overRect(historyPanel().close)) toggleHistory(false);
  return true;
}
function drawHistoryLabel(r, text) {
  const on = overRect(r);
  drawUiTile(r.x, r.y, r.w, r.h, { on });
  ctx.fillStyle = uiTileInk({ on });
  ctx.textAlign = 'center';
  ctx.font = uiDisplay(18);
  ctx.fillText(text, r.x + r.w / 2, r.y + 22);
  ctx.textAlign = 'left';
}
const drawHistoryButton = () => drawHistoryLabel(historyButton(), 'HISTORY');
function drawHistory() {
  const P = historyPanel();
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(0, 0, VW, VH);
  drawSlate(P.x, P.y, P.w, P.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = UI.paper;
  ctx.font = uiDisplay(32);
  ctx.fillText('HISTORY', P.x + 22, P.y + 42);
  ctx.font = uiText(15);
  const rows = [];
  for (const entry of story.history || []) {
    rows.push({ who: entry.who });
    for (const text of wrapText(entry.text, P.w - 60)) rows.push({ text });
  }
  const fit = Math.max(1, Math.floor((P.h - 104) / 21));
  dialogue.log = Math.min(dialogue.log, Math.max(0, rows.length - fit));
  const end = rows.length - dialogue.log;
  rows.slice(Math.max(0, end - fit), end).forEach((row, i) => {
    const y = P.y + 76 + i * 21;
    ctx.font = row.who === undefined ? uiText(15) : uiText(12, true);
    ctx.fillStyle = row.who === undefined ? '#e9e4d4' : UI.muted;
    ctx.fillText(row.who === undefined ? row.text : row.who.toUpperCase(), P.x + (row.who === undefined ? 34 : 22), y);
  });
  ctx.font = uiText(12);
  ctx.fillStyle = UI.muted;
  ctx.fillText(rows.length ? 'WHEEL OR ARROWS: SCROLL   ·   ESC: BACK' : 'Nothing said yet.', P.x + 22, P.y + P.h - 14);
  drawHistoryLabel(P.close, 'BACK');
}
