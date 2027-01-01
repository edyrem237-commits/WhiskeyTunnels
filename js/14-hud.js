// Bars, hotbar, prompts and on-screen text.

const XP_BAR_FILL = '#ffd258';
const XP_BAR_EDGE = '#c9a24a';

function hotbarBarHeights() {
  return themeOf() === 'plain' ? { barY: 8, barH: 5 } : { barY: 5, barH: 11 };
}
/** Always strictly thinner than the health/stamina bar it sits under. */
function xpTrackHeight(healthBarH) {
  return healthBarH <= 5 ? 4 : Math.min(6, healthBarH - 2);
}
const BELT_ROW_H = 21;
const BELT_BAR_BLOCK = BELT_ROW_H * 2;
const BELT_XP_MARGIN = 3;
const BELT_SLOT_MARGIN = 14;
const BELT_SLOT_H = 54;
function beltPanelHeight() {
  const xpH = xpTrackHeight(hotbarBarHeights().barH);
  return BELT_BAR_BLOCK + BELT_XP_MARGIN + xpH + BELT_SLOT_MARGIN + BELT_SLOT_H;
}
function beltXpTop(y) {
  return y + BELT_BAR_BLOCK + BELT_XP_MARGIN;
}
function beltSlotRowY(y) {
  const xpH = xpTrackHeight(hotbarBarHeights().barH);
  return y + BELT_BAR_BLOCK + BELT_XP_MARGIN + xpH + BELT_SLOT_MARGIN;
}

/** A bright gold experience track; optional "XP" label on the right so it stays clear of Stamina and Health names. */
function drawXpTrack(x, y, w, part, labelRight = true, h = 6) {
  let barW = w;
  if (labelRight) {
    ctx.font = uiText(11, true);
    barW = Math.max(8, w - ctx.measureText('XP').width - 6);
  }
  ctx.fillStyle = UI.face;
  ctx.fillRect(x, y, barW, h);
  ctx.fillStyle = XP_BAR_FILL;
  ctx.fillRect(x, y, barW * clamp(part || 0, 0, 1), h);
  ctx.strokeStyle = XP_BAR_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, barW - 1, h - 1);
  if (labelRight) {
    ctx.fillStyle = UI.paper;
    ctx.textAlign = 'left';
    const mid = ctx.textBaseline === 'middle';
    if (!mid) ctx.textBaseline = 'middle';
    ctx.fillText('XP', x + barW + 4, y + h / 2);
    if (!mid) ctx.textBaseline = 'alphabetic';
  }
}

const ROW_FLASH = 0.35; // seconds a row stays red after its member loses health
const rowHealth = new WeakMap(); // member -> health last drawn, and when it last dropped
/** A red wash over a member's row that fades out after they are hurt. Reads health, so every source of harm counts. */
function drawRowFlash(m, x, y, w, h) {
  let seen = rowHealth.get(m);
  if (!seen) rowHealth.set(m, (seen = { hp: m.hp, max: m.maxhp, at: -Infinity }));
  // a smaller maximum (a change of gear) pulls health down without anyone being hurt
  if (m.hp < seen.hp && m.maxhp >= seen.max) seen.at = time;
  seen.hp = m.hp;
  seen.max = m.maxhp;
  const age = time - seen.at;
  if (age < 0 || age >= ROW_FLASH) return;
  const left = 1 - age / ROW_FLASH;
  ctx.fillStyle = ctx.strokeStyle = '#e14b4b';
  ctx.globalAlpha = 0.55 * left;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = left;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.globalAlpha = 1;
}
/** A phone has no room for full cards: your own bars are on the hotbar, and each companion gets one row. */
function drawTouchRoster() {
  const x = 12 + touchSafe.l,
    w = 178;
  rosterCards = [];
  party.forEach((m, i) => {
    const y = 10 + i * 34;
    rosterCards.push({ m, x, y, w, h: 30 });
    drawSlate(x, y, w, 30, m === ctrl ? UI.bright : UI.edge);
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.paper;
    ctx.font = uiDisplay(17);
    ctx.fillText((m === ctrl ? '◆ ' : '') + (m.name || m.c.name), x + 8, y + 19, w - 62);
    drawInfection(m, x + w + 6, y + 3);
    drawTuneChips(m, x + w + 6, y + 3);
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(13, true);
    ctx.fillText('Lv ' + m.level + (unspentPoints(m) ? ' +' + unspentPoints(m) : ''), x + w - 8, y + 18);
    const bar = (at, part, color) => {
      ctx.fillStyle = UI.line;
      ctx.fillRect(x + 1, at, w - 2, 4);
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, at, (w - 2) * clamp(part || 0, 0, 1), 4);
    };
    if (m !== ctrl) {
      bar(y + 25, m.hp / m.maxhp, '#d49387');
      drawShieldPart(m, x + 1, y + 25, w - 2, 4);
    } else if (m.c.ink) bar(y + 25, m.ink / m.c.ink, '#dbd8d2');
    else drawXpTrack(x + 8, y + 22, w - 16, m.level >= levelCap() ? 1 : m.xp / xpNeed(m.level), true, 4);
    drawRowFlash(m, x, y, w, 30);
  });
  ctx.textAlign = 'left';
}
/** One slim row per member: who, health, and stamina with mana or ink under it. Pointing at a row shows the numbers. */
function drawRoster() {
  if (touchOn) return drawTouchRoster();
  const x = 12,
    w = 196;
  let y = 12,
    over = null;
  rosterCards = [];
  for (const m of party) {
    const me = m === ctrl,
      own = me && !buildOn && !book && state === 'play', // the hotbar already shows these bars
      h = own ? (m.c.ink ? 39 : 33) : 45,
      hurt = m.hp / m.maxhp,
      card = { m, x, y, w, h };
    rosterCards.push(card);
    drawSlate(x, y, w, h, hurt < 0.25 ? '#e14b4b' : me ? UI.bright : UI.edge);
    const icon = m.classless ? null : gameArt[m.cid],
      left = icon?.naturalWidth ? x + 32 : x + 9;
    if (icon?.naturalWidth) ctx.drawImage(icon, x + 5, y + 3, 24, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(12, true);
    const note = 'Lv ' + m.level + (unspentPoints(m) ? '  +' + unspentPoints(m) : '');
    ctx.fillText(note, x + w - 9, y + 20);
    const room = x + w - 17 - ctx.measureText(note).width - left;
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.paper;
    ctx.font = uiDisplay(16);
    ctx.fillText((me ? '◆ ' : '') + (m.name || m.c.name), left, y + 20, room);
    const bar = (bx, by, bw, bh, part, color) => {
      ctx.fillStyle = UI.line;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = color;
      ctx.fillRect(bx, by, bw * clamp(part || 0, 0, 1), bh);
    };
    if (!own) {
      bar(x + 8, y + 28, w - 16, 6, hurt, UI.hp);
      drawShieldPart(m, x + 8, y + 28, w - 16, 6);
    }
    const low = own ? [] : [[m.sta / maxSta(m), UI.sta]];
    if (!own && m.c.mana) low.push([m.mana / m.c.mana, UI.mana]);
    if (m.c.ink) low.push([m.ink / m.c.ink, '#dbd8d2']);
    const lw = (w - 16 - 3 * (low.length - 1)) / low.length;
    low.forEach(([part, color], i) => bar(x + 8 + i * (lw + 3), y + (own ? 29 : 36), lw, 3, part, color));
    drawXpTrack(
      x + 8,
      y + h - (own ? 6 : 7),
      w - 16,
      m.level >= levelCap() ? 1 : m.xp / xpNeed(m.level),
      !own,
      own ? 4 : xpTrackHeight(6)
    );
    drawRowFlash(m, x, y, w, h);
    drawInfection(m, x + w + 6, y);
    drawTuneChips(m, x + w + 6, y);
    if (mouse.sx >= x && mouse.sx < x + w && mouse.sy >= y && mouse.sy < y + h) over = card;
    y += h + 5;
  }
  for (const d of downed) {
    if (d.m === ctrl) continue; // the hotbar says so
    drawSlate(x, y, w, 30, '#e14b4b');
    ctx.fillStyle = '#e3938a';
    ctx.textAlign = 'right';
    ctx.font = uiText(12, true);
    ctx.fillText('Down ' + Math.ceil(d.t) + 's', x + w - 9, y + 20);
    ctx.textAlign = 'left';
    ctx.font = uiDisplay(16);
    ctx.fillText(d.m.name || d.m.c.name, x + 9, y + 20, w - 82);
    drawRowFlash(d.m, x, y, w, 30); // the blow that put them down
    y += 35;
  }
  if (over && !orderMenu && !dialogue) drawRosterNumbers(over);
  ctx.textAlign = 'left';
}
/** The numbers behind a row's bars, beside the row. */
function drawRosterNumbers({ m, x, y, w }) {
  const pair = (n, max) => fmtNum(Math.ceil(n)) + ' / ' + fmtNum(Math.ceil(max)),
    rows = [
      ['Health', pair(shown(m.hp, m), shown(m.maxhp, m))],
      ['Stamina', pair(m.sta, maxSta(m))],
    ];
  if (m.c.mana) rows.push(['Mana', pair(m.mana, m.c.mana)]);
  if (m.c.ink) rows.push(['Ink', pair(m.ink, m.c.ink)]);
  rows.push(['XP', m.level >= levelCap() ? 'Highest level' : pair(m.xp, xpNeed(m.level))]);
  const at = x + w + 6,
    wide = 178;
  drawSlate(at, y, wide, rows.length * 18 + 12, UI.bright);
  ctx.font = uiText(13);
  ctx.fillStyle = UI.paper;
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillText(label, at + 10, y + 20 + i * 18);
    ctx.textAlign = 'right';
    ctx.fillText(value, at + wide - 10, y + 20 + i * 18);
  });
}
/** A mercy shield over a health bar at (x, y): it eats into the bar from the right, and thins out as it fades. */
function drawShieldPart(m, x, y, w, h) {
  const part = clamp(shieldOf(m) / m.maxhp, 0, 1);
  if (!part) return;
  const at = Math.min(m.hp / m.maxhp, 1 - part);
  ctx.globalAlpha = clamp(m.mercy.t / 2, 0.25, 1);
  ctx.fillStyle = '#bfeccb';
  ctx.fillRect(x + w * at, y, w * part, h);
  ctx.globalAlpha = 1;
}
const beltHands = ['weapon', 'secondary', 'offhand', 'heal'];
const beltKeys = ['mainWeapon', 'secondaryWeapon', 'torch', 'healing'];
/** Top of the hotbar, and on a phone its middle: between the two thumbs. */
const beltTop = () => VH - (touchOn ? 8 : 12) - beltPanelHeight();
const TOUCH_THUMBS = { stick: 220, attack: 370 }; // width each thumb needs at button size 1
function beltLeft() {
  if (!touchOn) return (VW - beltWidth()) / 2;
  const k = SET.touchSize,
    left = touchSafe.l + TOUCH_THUMBS.stick * k,
    right = VW - touchSafe.r - TOUCH_THUMBS.attack * k,
    x = Math.round((left + right - beltWidth()) / 2);
  return SET.touchSwap ? VW - x - beltWidth() : x;
}
/** The left edge for a strip `w` wide centred on x: on the screen, and on a phone clear of the thumb's buttons. */
function stripLeft(x, w) {
  const thumb = touchOn ? 380 * SET.touchSize : 8,
    l = touchSafe.l + (SET.touchSwap && touchOn ? thumb : 8),
    r = touchSafe.r + (SET.touchSwap && touchOn ? 8 : thumb);
  return Math.round(clamp(x - w / 2, l, Math.max(l, VW - w - r)));
}
function beltWidth() {
  if (touchOn) {
    const room = VW - touchSafe.l - touchSafe.r - (TOUCH_THUMBS.stick + TOUCH_THUMBS.attack) * SET.touchSize - 16;
    return Math.floor(clamp(room, 260, 400) / 4) * 4;
  }
  return Math.floor(Math.min(640, VW - 16, Math.max(360, VW * 0.54)) / 4) * 4;
}
function beltHit(x, y) {
  const w = beltWidth(),
    left = beltLeft(),
    top = beltTop(),
    tall = beltPanelHeight();
  if (buildOn || invOpen || book || state !== 'play' || x < left || x >= left + w || y < top || y >= top + tall)
    return -1;
  return y < top + BELT_BAR_BLOCK ? 4 : Math.floor(((x - left) * 4) / w);
}
function drawHotbar() {
  if (spectating()) {
    ctx.textAlign = 'center';
    ctx.font = uiDisplay(24);
    ctx.fillStyle = UI.paper;
    ctx.fillText('YOU ARE DOWN. WAITING FOR HELP', VW / 2, VH - 80);
    ctx.textAlign = 'left';
    return;
  }
  if (!ctrl || state !== 'play' || invOpen || book || skillsOpen || radial || memOpen) return;
  const w = beltWidth(),
    left = beltLeft(),
    y = beltTop(),
    mana = ctrl.c.mana ? 68 : 0;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = uiDisplay(15);
  ctx.lineWidth = 1;
  const tall = beltPanelHeight();
  ctx.fillStyle = UI.raised;
  ctx.fillRect(left, y, w, tall);
  function frame(x, t, width, h) {
    ctx.strokeStyle = UI.edge;
    ctx.strokeRect(x + 0.5, t + 0.5, width - 1, h - 1);
  }
  if (mana) {
    const height = 40 * clamp(ctrl.mana / ctrl.c.mana, 0, 1);
    ctx.fillStyle = UI.mana;
    ctx.fillRect(left + 1, y + 41 - height, mana - 2, height);
    frame(left, y, mana, 42);
    ctx.textAlign = 'center';
    ctx.fillStyle = UI.paper;
    ctx.fillText(Math.ceil(ctrl.mana) + ' / ' + ctrl.c.mana, left + 34, y + 21, 60);
  }
  const { barY, barH } = hotbarBarHeights();
  const xpH = xpTrackHeight(barH);
  function row(label, t, value, max, color) {
    const x = left + mana,
      b = w - mana;
    frame(x, t, b, 21);
    ctx.fillStyle = UI.face;
    ctx.fillRect(x + 66, t + barY, b - 146, barH);
    ctx.fillStyle = color;
    ctx.fillRect(x + 66, t + barY, (b - 146) * clamp(value / max, 0, 1), barH);
    ctx.fillStyle = UI.paper;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, t + 11, 54);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(Math.ceil(value)) + ' / ' + fmtNum(Math.ceil(max)), left + w - 8, t + 11, 66);
  }
  row('Stamina', y, ctrl.sta, maxSta(ctrl), UI.sta);
  row('Health', y + 21, shown(ctrl.hp, ctrl), shown(ctrl.maxhp, ctrl), UI.hp);
  drawShieldPart(ctrl, left + mana + 66, y + 21 + barY, w - mana - 146, barH);
  drawXpTrack(
    left + mana + 66,
    beltXpTop(y),
    w - mana - 146,
    ctrl.level >= levelCap() ? 1 : ctrl.xp / xpNeed(ctrl.level),
    true,
    xpH
  );
  if (themeOf() !== 'brass') drawTrim(left, y, w, BELT_BAR_BLOCK); // trim only the stat rows; XP sits below
  const hover = beltHit(mouse.sx, mouse.sy);
  for (let i = 0; i < 4; i++) {
    const b = w / 4,
      x = left + i * b,
      mid = x + b / 2,
      t = beltSlotRowY(y),
      active = ctrl.hand === beltHands[i];
    ctx.strokeStyle = active ? UI.paper : hover === i ? UI.bright : UI.edge;
    ctx.lineWidth = active ? 2 : 1;
    slotPath(x, t, b);
    ctx.fillStyle = hover === i ? UI.lift : UI.slate;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = UI.paper;
    ctx.textAlign = 'left';
    if (!touchOn) ctx.fillText(keyName(KB[beltKeys[i]]), x + 9, t + 24, b * 0.22);
    ctx.fillStyle = UI.accent;
    ctx.save();
    ctx.translate(mid, t);
    ctx.rotate(Math.PI / 4);
    if (themeOf() !== 'plain') ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
    ctx.fillStyle = UI.paper;
    const id =
      i === 3
        ? ctrl.healPick
        : ctrl.eq[beltHands[i]] || (i === 2 ? ctrl.inv.find(e => IT[e.id].type === 'light')?.id : null);
    ctx.save();
    ctx.translate(mid, t + 30);
    ctx.textAlign = 'center';
    if (!id) ctx.fillText('—', 0, 0);
    else if (i < 2) {
      const icon = Weapons2D.icon(id);
      if (icon) {
        ctx.rotate(icon.vertical ? 0 : -0.45);
        const k = Math.min((icon.vertical ? 40 : 64) / icon.span, 40 / Math.max(icon.half, 20));
        ctx.drawImage(icon, -128 * k, -64 * k, 256 * k, 128 * k);
      } else ctx.fillText(IT[id].name, 0, 4, b * 0.55);
    } else if (i === 2) {
      ctx.rotate(0.65);
      ctx.fillStyle = '#986040';
      ctx.fillRect(-3, -8, 6, 31);
      ctx.fillStyle = '#aaa09a';
      ctx.fillRect(-6, -10, 12, 7);
      ctx.fillStyle = '#ee7b35';
      ctx.beginPath();
      ctx.moveTo(-5, -10);
      ctx.quadraticCurveTo(-12, -17, 1, -26);
      ctx.quadraticCurveTo(2, -20, 7, -18);
      ctx.lineTo(5, -10);
      ctx.fill();
      ctx.fillStyle = '#ffdf97';
      ctx.fillRect(-2, -16, 5, 6);
    } else {
      if (id === 'bandage') {
        ctx.save();
        ctx.rotate(-0.5);
        ctx.fillStyle = '#d3bea3';
        ctx.fillRect(-14, -10, 30, 20);
        ctx.fillStyle = '#944d45';
        ctx.fillRect(2, -10, 6, 20);
        ctx.strokeStyle = '#684c39';
        ctx.lineWidth = 1.5;
        for (const r of [10, 6, 2]) {
          ctx.beginPath();
          ctx.ellipse(-14, 0, r * 0.76, r, 0, 0, 7);
          ctx.fillStyle = '#ead6ba';
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else ctx.fillText(IT[id].name, 0, 0, b * 0.5);
      ctx.textAlign = 'right';
      ctx.fillText('×' + ctrl.inv.filter(e => e.id === id).length, b / 2 - 8, 14, b * 0.22);
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Compact strip above the hotbar showing equipped specials and any spell currently on cooldown. */
function drawSpellHud() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || !canOpenMagicRadial(ctrl)) return;
  if (buildOn || invOpen || book || skillsOpen || radial || memOpen || orderMenu || healRad || dialogue) return;
  const slots = Array.isArray(ctrl.slots) ? ctrl.slots : [];
  const items = [];
  for (let i = 0; i < slots.length; i++) {
    const id = slots[i];
    if (!id || !SP[id]) continue;
    const sp = isSpecialSpell(id),
      cd = spellCooldownLeft(ctrl, id),
      ch = !!(ctrl.channel && ctrl.channel.id === id && SP[id].maxBurst);
    if (sp || cd > 0 || ch) items.push({ id, slot: i + 1, sp, cd, cdMax: spellCooldownMax(id), ch });
  }
  if (!items.length) return;
  const gap = 6,
    bw = beltWidth(),
    tw = Math.min(136, Math.floor((bw - gap * (items.length - 1)) / items.length)),
    th = 24,
    totalW = items.length * tw + gap * (items.length - 1),
    x0 = Math.round(beltLeft() + (bw - totalW) / 2),
    y = beltTop() - th - 8;
  ctx.save();
  items.forEach((it, idx) => {
    const s = SP[it.id],
      col = ELCOL[spellEl(it.id)] || UI.accent,
      x = x0 + idx * (tw + gap),
      cur = ctrl.hand === 'spell' && curSpell() === it.id;
    drawUiTile(x, y, tw, th, { cur: cur || it.ch, accent: col, locked: it.cd > 0 && !cur });
    if (it.ch && s.maxBurst) {
      const left = clamp(1 - ctrl.channel.t / s.maxBurst, 0, 1);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x + 4, y + 1, Math.round((tw - 6) * left), th - 2);
      ctx.globalAlpha = 1;
    } else if (it.cd > 0 && it.cdMax > 0) {
      const frac = clamp(it.cd / it.cdMax, 0, 1);
      ctx.fillStyle = UI.lift;
      ctx.fillRect(x + 4, y + th - 4, Math.round((tw - 6) * frac), 3);
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = uiText(10, true);
    ctx.fillStyle = it.cd > 0 ? UI.muted : UI.paper;
    const tag = touchOn ? s.name : it.slot + ' ' + s.name;
    ctx.fillText(tag, x + 8, y + th / 2, tw - 48);
    ctx.textAlign = 'right';
    ctx.font = uiText(10, true);
    const status = it.ch
      ? Math.max(0, s.maxBurst - ctrl.channel.t).toFixed(1) + 's'
      : it.cd > 0
        ? Math.ceil(it.cd) + 's'
        : 'RDY';
    ctx.fillStyle = it.ch ? col : it.cd > 0 ? UI.bright : UI.muted;
    ctx.fillText(status, x + tw - 6, y + th / 2, 38);
  });
  ctx.restore();
}

/** The row of build pieces: how wide each is, and where the row starts. */
function buildPanel() {
  const n = buildPieces().length,
    bw = Math.min(150, Math.floor((VW - 24 - touchSafe.l - touchSafe.r) / n) - 8);
  return { bw, bx: (VW - (bw + 8) * n + 8) / 2, by: touchOn ? 92 : VH - 136 };
}
const BUILD_USE = {
  wall: 'keeps them out',
  gate: 'only lets you pass',
  barricade: 'low, shoot over it',
  spikes: 'hurt and slow',
  platform: 'stand behind a wall',
  steps: 'up to a platform',
  ballista: 'shoots by itself',
  brazier: 'light at night',
  piano: 'for your bard to play',
};
/** What the pieces under the cursor would cost, or why they can't go there. */
function drawPlanTag() {
  if (buildLine && buildLine.remove) return;
  const P = plannedForts(),
    good = P.forts.filter(f => !f.why),
    at = P.forts[P.forts.length - 1],
    p = toScreenZ(at.x, at.y, fortBase(at)),
    n = P.forts.length > 1 ? good.length + ' of ' + P.forts.length + '  ·  ' : '',
    iron = good.length && good.every(f => f.iron) ? 'add iron  ·  ' : '';
  drawUiTag(p.x, p.y + 38, good.length ? n + iron + costText(P.cost) : at.why, {
    color: good.length ? UI.paper : '#e3b3ad',
    edge: good.length ? UI.edge : '#e14b4b',
  });
}
/** Where the banner goes: below the day tag, and when it is wide, below the panel at the top right and between the party's cards (or beside the satchel). */
function bannerBox() {
  const room = VW - 2 * (touchOn ? 200 + Math.max(touchSafe.l, touchSafe.r) : invOpen ? 328 : 232),
    size = px => {
      ctx.font = uiDisplay(px);
      return ctx.measureText(bannerS).width + 56;
    };
  let px = 38;
  while (px > 18 && size(px) > room) px -= 2;
  const w = size(px),
    wide = VW / 2 + w / 2 > VW - touchSafe.r - 300;
  return { w, px, by: wide ? 90 : mode === 'devtest' ? 86 : 70 };
}
function hud() {
  if (!party) return;
  if (typeof codexPreviewOn === 'function' && codexPreviewOn()) return;
  if (typeof drawMpConnHud === 'function') drawMpConnHud();
  if (typeof drawMpChatHud === 'function') drawMpChatHud();
  drawAggressionMeter();
  if (typeof drawRiposteWindowCue === 'function') drawRiposteWindowCue();
  if (!invOpen) drawRoster(); // the satchel panel takes the left side
  const right = VW - touchSafe.r; // everything top right hangs off this edge
  drawSlate(right - 292, 10, 280, 72);
  ctx.font = uiDisplay(19);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f0ede4';
  if (wavesMode()) {
    ctx.fillText(
      'WAVE ' + wave + ' / BEST ' + Math.max(bestWave, wave - (wphase === 'fight' ? 1 : 0)),
      right - 24,
      30,
      264
    );
    if (typeof drawWaveSkipHud === 'function') drawWaveSkipHud(44);
    else {
      ctx.font = 'bold 13px system-ui';
      ctx.fillStyle = wphase === 'fight' ? '#e14b4b' : '#e9e4d4';
      ctx.fillText(
        wphase === 'fight'
          ? (touchOn ? 'MENU' : keyName(KB.nextWave)) + ': SKIP WAVE'
          : 'NEXT WAVE IN ' + Math.ceil(wT) + 'S  (' + (touchOn ? 'MENU' : keyName(KB.nextWave)) + ': NOW)',
        right - 16,
        44,
        268
      );
    }
  } else if (story)
    ctx.fillText(
      (depth === 0 ? 'VILLAGE / VENTURES ' : hexName(story.hex).toUpperCase() + ' / VENTURE ') + story.visits,
      right - 24,
      30,
      264
    );
  else
    ctx.fillText(
      (depth === 0 ? 'SURFACE' : 'FLOOR ' + depth + ' OF ' + DELVE_FLOORS) + ' / BEST ' + Math.max(best, depth),
      right - 24,
      30,
      264
    );
  {
    // resources
    ctx.font = 'bold 13px system-ui';
    /** @type {[string, number, string][]} */
    const items = [
      ['WOOD', res.wood, '#a0723c'],
      ['IRON', res.iron, '#8fa3b8'],
      ['SEEDS', res.seeds, '#6fae4a'],
    ];
    items.unshift([currency().toUpperCase(), Math.floor(coins), '#c9a24a']);
    let x = right - 16;
    for (let i = items.length - 1; i >= 0; i--) {
      const [n, v, c] = items[i],
        t = n + ' ' + v,
        w = ctx.measureText(t).width + 14;
      x -= w;
      ctx.fillStyle = UI.face;
      ctx.fillRect(x, 54, w - 4, 20);
      ctx.fillStyle = c;
      ctx.fillRect(x, 54, 4, 20);
      ctx.fillStyle = '#e9e4d4';
      ctx.textAlign = 'left';
      ctx.fillText(t, x + 8, 68);
    }
    ctx.textAlign = 'right';
  }
  drawWaveShop();
  drawDelveHud(right);
  drawPrinceHud();
  if (buildOn && state === 'play') {
    // build panel
    const { bw, bx, by } = buildPanel();
    buildPieces().forEach((k, i) => {
      const d = BU[k],
        on = i === buildKind,
        x = bx + i * (bw + 8);
      const cost = costOf(makeFort(k, buildMat, 0, 0, 0, false)),
        short = Object.entries(cost).some(([r, v]) => (r === 'mana' ? partyMana() : res[r]) < v);
      drawUiTile(x, by, bw, 58, { on, accent: d.manaCost ? '#7fe3ff' : buildMat === 'iron' ? '#8fa3b8' : '#a0723c' });
      ctx.fillStyle = uiTileInk({ on });
      ctx.textAlign = 'left';
      ctx.font = uiDisplay(18);
      ctx.fillText(i + 1 + '  ' + d.name, x + 12, by + 19, bw - 18);
      ctx.font = uiText(12);
      ctx.fillText(BUILD_USE[k], x + 12, by + 36, bw - 18);
      if (short) ctx.fillStyle = on ? '#a3322c' : '#e3938a';
      ctx.fillText(costText(cost), x + 12, by + 51, bw - 18);
    });
    if (!touchOn)
      drawUiHint(
        VW / 2,
        by - 16,
        'BUILD  ' +
          keyName(KB.buildMaterial) +
          ': ' +
          (buildMat === 'iron' ? 'WITH IRON' : 'WOOD') +
          (['steps', 'piano'].includes(buildPieces()[buildKind]) ? '   ' + keyName(KB.rotate) + ': TURN' : '') +
          '   DRAG: DRAW A LINE   RIGHT DRAG: REMOVE   ' +
          keyName(KB.interact) +
          ' (HOLD): WORK   ' +
          keyName(KB.build) +
          ': DONE'
      );
    drawPlanTag();
    ctx.textAlign = 'right';
  }
  if (state === 'play') {
    const wt = weather ? weather.type.toUpperCase() : 'SUNNY';
    const muffledTag = isDungeonUnderground() && (wt === 'RAINY' || wt === 'THUNDER') ? ' (MUFFLED)' : '';
    let labelTxt = isDungeonUnderground() && delving() ? floorTitle() : 'WEATHER: ' + wt + muffledTag;
    let badgeCol = wt === 'THUNDER' ? '#7fe3ff' : wt === 'RAINY' ? '#4ba8e1' : wt === 'WINDY' ? '#cfd6de' : '#f0ede4';
    if (wavesMode()) {
      const cyc = ((dayTime % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
      const nightNow = cyc >= DAY_SECONDS;
      const rem = Math.ceil(nightNow ? CYCLE_SECONDS - cyc : DAY_SECONDS - cyc);
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      const torchWarn = nightNow && ctrl && light(ctrl) <= 0 ? '  [NO LIGHT!]' : '';
      labelTxt = waveMapNow()?.endlessDay
        ? 'DAY  ·  ' + wt
        : (nightNow ? 'NIGHT ' : 'DAY ') + mm + ':' + ss + '  ·  ' + wt + torchWarn;
      if (nightNow) badgeCol = torchWarn ? '#e14b4b' : '#f0ede4';
    }
    // the dev-test stage has two rows of dev tiles above this tag
    if (!touchOn || wavesMode())
      drawUiTag(
        touchOn ? touchSafe.l + (wavesMode() ? 385 : 300) : VW / 2, // waves: past the infection meters
        (mode === 'devtest' ? 58 : wavesMode() && !touchOn ? 42 : 12) + 11,
        labelTxt,
        {
          color: badgeCol === '#f0ede4' ? UI.paper : badgeCol,
          accent: badgeCol === '#f0ede4' ? '' : badgeCol,
          h: 22,
        }
      );
    ctx.textAlign = 'left';
  }
  // on a phone the buttons themselves say all of this
  if ((state === 'play' || state === 'dead') && !touchOn) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px system-ui';
    const K = a => keyName(KB[a]);
    const kit = [
      ctrl.c.spells || ctrl.c.clerical
        ? K('ability') +
          ' spells   ' +
          (ctrl.hand === 'spell'
            ? isClericPrayer(ctrl)
              ? 'hold LMB HEALING PRAYER' + (ctrl.prayerCd > 0 ? ' (CD ' + Math.ceil(ctrl.prayerCd) + 'S)' : ' (READY)')
              : isClericFatigueSapping(ctrl)
                ? 'LMB/drag 2nd cursor FATIGUE SAPPING'
                : isClericSimpleHeal(ctrl)
                  ? 'hover+LMB SIMPLE HEAL'
                  : (() => {
                      const sid = curSpell(),
                        scd = spellCooldownLeft(ctrl, sid);
                      return (
                        'hold LMB ' +
                        (SP[sid].name || '').toUpperCase() +
                        (isSpecialSpell(sid) ? ' [SPECIAL]' : '') +
                        (scd > 0 ? ' (CD ' + Math.ceil(scd) + 'S)' : isSpecialSpell(sid) ? ' (READY)' : '')
                      );
                    })()
            : 'pick a spell to cast')
        : null,
      isBard(ctrl) ? bardHint(ctrl) : null,
      ctrl.c.glyphs ? 'hold ' + K('ultimate') + ' draw a glyph' : null,
    ]
      .filter(Boolean)
      .join('   ');
    const weaponLine =
      (ctrl.hand === 'heal'
        ? 'Healing'
        : ctrl.hand === 'spell'
          ? SP[curSpell()].name || 'Spell'
          : ctrl.hand === 'offhand'
            ? 'Torch'
            : ctrl.hand === 'instrument'
              ? instrumentOf(ctrl).name
              : weaponId(ctrl)
                ? weaponLabel(ctrl, weaponId(ctrl))
                : 'Unarmed'
      ).toUpperCase() + (kit ? '   ' + kit : '');
    ctx.fillStyle = invOpen ? 'transparent' : '#e9e4d4'; // the satchel panel covers the weapon line
    ctx.fillText(weaponLine, 16, VH - 18, Math.max(60, (VW - beltWidth()) / 2 - 24));
    const spdNow = Math.hypot(ctrl.vx || 0, ctrl.vy || 0);
    const spdRatio = ctrl.c.speed > 0 ? spdNow / ctrl.c.speed : 0;
    if (ctrl.crouch || ctrl.sliding || airZ(ctrl) > 0.05 || spdRatio > 1.25) {
      const mw = 176,
        mh = 24,
        mx = VW - mw - 16,
        my = VH - (VW < 990 ? 198 : 102);
      const tag = ctrl.sliding
        ? 'SLIDE'
        : ctrl.crouch
          ? 'CROUCH'
          : ctrl.bhopChain > 0
            ? 'SLIDE JUMP x' + ctrl.bhopChain
            : airZ(ctrl) > 0.05
              ? 'AIR'
              : 'MOMENTUM';
      drawUiTile(mx, my, mw, mh, { cur: true, accent: ctrl.sliding || ctrl.bhopChain > 0 ? UI.paper : '#7fe3ff' });
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = '#e9e4d4';
      ctx.fillText(
        ctrl.crouch
          ? tag + '  STAMINA ' + +(D.crouch.staminaRegen * homeRegen()).toFixed(1) + 'X'
          : tag + '  ' + spdRatio.toFixed(1) + 'X',
        mx + 12,
        my + 16
      );
    }
    const vAbility = activeAbility(ctrl);
    const pathKey = ABIL[vAbility || ''] || !classAbilities(ctrl).length ? 'ability' : 'pathAbility';
    drawCapstoneTile(ctrl, !!vAbility);
    if (vAbility === 'dualWield') {
      const on = !!ctrl.dualWieldOn;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - (VW < 990 ? 168 : 72);
      drawUiTile(bx, by, bw, bh, { cur: on });
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = on ? '#f0ede4' : '#b8b0a0';
      ctx.fillText('[' + K('ability') + '] DUAL WIELD ' + (on ? 'ON' : 'OFF'), bx + 9, by + 17);
    } else if (ABIL[vAbility]) {
      const cd = (ctrl.abilityCd && ctrl.abilityCd[vAbility]) || 0;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - (VW < 990 ? 168 : 72);
      drawUiTile(bx, by, bw, bh, { cur: cd <= 0 });
      if (cd > 0) {
        ctx.fillStyle = UI.lift;
        ctx.fillRect(bx + 1, by + 1, Math.round((bw - 2) * (1 - cd / ABIL[vAbility].cooldown)), bh - 2);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = cd > 0 ? '#b8b0a0' : '#f0ede4';
      ctx.fillText(
        '[' + K(pathKey) + '] ' + ABILITY_NAME[vAbility].toUpperCase() + (cd > 0 ? '  ' + Math.ceil(cd) + 's' : ''),
        bx + 9,
        by + 17
      );
    } else if (vAbility === 'kickOff' && typeof rangerSkillData === 'function') {
      const cd = rangerSkillData(ctrl).kickCd || 0;
      const max = /** @type {any} */ ((D.rangerSkills && D.rangerSkills.kickOff) || {}).cooldown || 6;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - (VW < 990 ? 168 : 72);
      drawUiTile(bx, by, bw, bh, { cur: cd <= 0 });
      if (cd > 0) {
        ctx.fillStyle = UI.lift;
        ctx.fillRect(bx + 1, by + 1, Math.round((bw - 2) * (1 - cd / max)), bh - 2);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = cd > 0 ? '#b8b0a0' : '#f0ede4';
      ctx.fillText(
        '[' + keyName(KB.pathAbility) + '] KICK OFF' + (cd > 0 ? '  ' + Math.ceil(cd) + 's' : ''),
        bx + 9,
        by + 17
      );
    } else if (vAbility === 'swordFlurry') {
      const cd = ctrl.abilityCd ? ctrl.abilityCd.swordFlurry || 0 : 0;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - (VW < 990 ? 168 : 72);
      drawUiTile(bx, by, bw, bh, { cur: cd <= 0 });
      if (cd > 0) {
        ctx.fillStyle = UI.lift;
        ctx.fillRect(bx + 1, by + 1, Math.round(((bw - 2) * (17 - cd)) / 17), bh - 2);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = cd > 0 ? '#b8b0a0' : '#f0ede4';
      ctx.fillText('[' + K(pathKey) + '] SWORD FLURRY ' + (cd > 0 ? cd.toFixed(1) + 's' : 'READY'), bx + 9, by + 17);
    }
    ctx.fillStyle = '#f0ede4';
    ctx.textAlign = 'right';
    ctx.fillText(
      'FACING ' + String(((Math.round((ctrl.face * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0') + '\u00b0',
      VW - 16,
      VH - 18
    );
    ctx.textAlign = 'left';

    if (
      !book &&
      beltHit(mouse.sx, mouse.sy) < 0 &&
      weapon(ctrl).shape !== 'musket' &&
      !(weapon(ctrl).shape === 'crossbow' && ctrl.aimTime !== null) &&
      !ctrl.bowDrawing
    ) {
      // direction indicator at cursor
      ctx.fillStyle = ctrl.blocking ? '#9fb0c8' : '#f0ede4';
      ctx.fillRect(mouse.sx + 14, mouse.sy + 10, 22, 20);
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.font = 'bold 15px system-ui';
      ctx.fillText(DIRSYM[mouse.dir], mouse.sx + 25, mouse.sy + 25);
    }
  }
  if (bannerT > 0 && state === 'play') {
    ctx.globalAlpha = Math.min(1, bannerT);
    ctx.textAlign = 'center';
    const { w, by, px } = bannerBox();
    ctx.font = uiDisplay(px);
    drawSlate(VW / 2 - w / 2, by, w, 52, UI.line);
    ctx.fillStyle = UI.frame;
    for (const left of [VW / 2 - w / 2, VW / 2 + w / 2 - 6]) ctx.fillRect(left, by, 6, 52);
    ctx.fillStyle = bannerC;
    ctx.fillRect(VW / 2 - w / 2 + 6, by + 49, w - 12, 3);
    ctx.fillStyle = UI.paper;
    ctx.fillText(bannerS, VW / 2, by + 26 + px * 0.32);
    ctx.globalAlpha = 1;
  }
  if (fallShowing()) return; // js/59-falls.js
  if (state === 'dead' && mode === 'waves') drawWaveDeath();
  else if (state === 'dead' && delving()) drawDelveEnd();
  else if (state === 'dead') {
    ctx.fillStyle = 'rgba(0,0,0,.8)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e3b3ad';
    ctx.font = uiDisplay(48);
    ctx.fillText(
      (story ? 'YOU DIED ' : 'PARTY LOST ') +
        (wavesMode()
          ? 'ON WAVE ' + wave
          : story
            ? depth === 0
              ? 'IN THE VILLAGE'
              : 'ON VENTURE ' + story.visits
            : depth === 0
              ? 'IN THE FOREST'
              : 'ON FLOOR ' + depth),
      VW / 2,
      VH / 2 - 10
    );
    ctx.fillStyle = '#e9e4d4';
    ctx.font = '17px system-ui';
    ctx.fillText(
      story
        ? 'Returning to your last save. ' + (touchOn ? 'Tap' : 'Press R') + ' to go now.'
        : (wavesMode() ? 'Best wave ' + bestWave : 'Best depth ' + best) +
            (touchOn ? '. Tap' : '. Press R') +
            ' to pick a new party.',
      VW / 2,
      VH / 2 + 26
    );
    if (!story && VH / 2 + 64 + tallyHeight() < VH) drawTally(VW / 2, VH / 2 + 52);
  }
}

// Rough-UI musket status: bayonet badge, fix/remove progress, and a hip-fire / aimed tag by the cursor.
function drawBayonetHud() {
  if (!ctrl || state !== 'play') return;
  // Progress bars above every party musketeer that is fixing / removing the bayonet
  for (const m of party) {
    if (m.hp <= 0 || !m.bayonetAction || !holdingMusket(m)) continue;
    const s = toScreenZ(m.x, m.y, m.z),
      y = s.y - 78,
      w = 84,
      h = 8;
    const done = m.bayonetAction === 'fixing' ? bayonetProgress(m) : 1 - bayonetProgress(m);
    drawSlate(s.x - w / 2, y - 16, w, h + 16);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(m.bayonetAction === 'fixing' ? 'FIXING BAYONET' : 'REMOVING BAYONET', s.x, y - 5);
    ctx.fillStyle = '#3a3631';
    ctx.fillRect(s.x - w / 2 + 3, y, w - 6, h - 2);
    ctx.fillStyle = '#e9e4d4';
    ctx.fillRect(s.x - w / 2 + 3, y, Math.round((w - 6) * done), h - 2);
  }
  if (!holdingMusket(ctrl)) return;
  const key = keyName(KB.bayonet);
  let text, col;
  if (ctrl.bayonetAction) {
    const done = ctrl.bayonetAction === 'fixing' ? bayonetProgress(ctrl) : 1 - bayonetProgress(ctrl);
    text = (ctrl.bayonetAction === 'fixing' ? 'FIXING BAYONET ' : 'REMOVING BAYONET ') + Math.round(done * 100) + '%';
    col = '#f0ede4';
  } else if (ctrl.bayonetFixed) {
    text = '[' + key + '] BAYONET: FIXED  ·  LMB THRUST  ·  NO SHOOTING';
    col = '#e9e4d4';
  } else {
    text = isMageMusketeer(ctrl)
      ? '[' + key + '] BAYONET'
      : '[' + key + '] BAYONET: READY (OFF)  ·  ' + (ctrl.aimTime !== null ? 'AIMING' : 'LOW READY');
    col = ctrl.aimTime !== null ? '#f0ede4' : '#b8b0a0';
  }
  if (!touchOn) {
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'left';
    const w = Math.ceil(ctx.measureText(text).width) + 18,
      x = 16,
      y = VH - 168;
    drawUiTile(x, y, w, 24, { cur: !!ctrl.bayonetFixed });
    ctx.fillStyle = col;
    ctx.fillText(text, x + 9, y + 16);
  }
  // Cursor reticle: wide box for hip fire, tight cross while aiming, bayonet mark when fixed
  const cx = mouse.sx,
    cy = mouse.sy;
  ctx.strokeStyle = ctrl.aimTime !== null ? '#f0ede4' : '#b8b0a0';
  ctx.lineWidth = 2;
  if (ctrl.bayonetFixed || ctrl.bayonetAction) {
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy + 7);
    ctx.lineTo(cx + 7, cy - 7);
    ctx.stroke();
  } else if (ctrl.aimTime !== null) {
    const g = 3,
      l = 9;
    ctx.beginPath();
    ctx.moveTo(cx - g - l, cy);
    ctx.lineTo(cx - g, cy);
    ctx.moveTo(cx + g, cy);
    ctx.lineTo(cx + g + l, cy);
    ctx.moveTo(cx, cy - g - l);
    ctx.lineTo(cx, cy - g);
    ctx.moveTo(cx, cy + g);
    ctx.lineTo(cx, cy + g + l);
    ctx.stroke();
  } else {
    ctx.strokeRect(cx - 11, cy - 11, 22, 22);
  }
  ctx.lineWidth = 1;
}
// ---------- dev-test gym: bay labels and the top-centre Dev Bays jump bar (?stage=devtest only) ----------
// Rough UI: hard edges, flat colours, chunky borders. No rounded corners, no gradients, no purple.
let devBarRects = [];
function devBayLabels() {
  if (mode !== 'devtest') return;
  for (const b of devBays()) {
    const [x0, y0] = b.rect;
    const lx = x0 + 0.5 + (b.rect[2] - x0) / 2,
      ly = y0 + 0.6;
    const sp = toScreen(lx, ly);
    if (sp.x < 90 || sp.x > VW - 90 || sp.y < 0 || sp.y > VH + 40) continue; // skip labels outside the view
    label(x0 + 0.5 + (b.rect[2] - x0) / 2, y0 + 0.6, 46 * ZS, 'BAY: ' + String(b.id).toUpperCase());
  }
}
function devBarLayout() {
  const items = [];
  for (const b of devBays()) items.push({ kind: 'bay', id: b.id, text: b.label });
  items.push({ kind: 'time', id: 'time', text: isNight() ? 'NIGHT' : 'DAY' });
  items.push({ kind: 'torch', id: 'torch', text: ctrl && light(ctrl) > 0 ? 'LIGHT ON' : 'LIGHT OFF' });
  const lv = ctrl ? ctrl.level : 1;
  const levels = [
    { kind: 'level', id: 'down', text: '−', to: lv - 1 },
    { kind: 'level', id: 'up', text: '+', to: lv + 1 },
    ...[1, 5, 10, 15, LV.maxLevel]
      .filter((n, i, all) => n <= LV.maxLevel && all.indexOf(n) === i)
      .map(n => ({ kind: 'level', id: 'lv' + n, text: String(n), to: n })),
  ];
  return [...devBarRow('DEV BAYS', items, 8), ...devBarRow('LEVEL ' + lv, levels, 33)];
}
/** Lay out one centered row of dev bar tiles after its title. */
function devBarRow(title, items, y) {
  ctx.font = 'bold 12px system-ui';
  const h = 22,
    gap = 4;
  const ws = items.map(it => Math.ceil(ctx.measureText(it.text).width) + 16);
  const total = ws.reduce((a, w) => a + w, 0) + gap * (items.length - 1) + 70;
  const titleX = Math.round(VW / 2 - total / 2);
  let x = titleX + 70;
  return items.map((it, i) => {
    const r = Object.assign({ x, y, w: ws[i], h, title: i ? '' : title, titleX }, it);
    x += ws[i] + gap;
    return r;
  });
}
function drawDevBar() {
  devBarRects = [];
  if (mode !== 'devtest' || state !== 'play' || !devBays().length) return;
  const rects = devBarLayout();
  ctx.font = 'bold 12px system-ui';
  for (const r of rects) {
    if (r.title) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f0ede4';
      ctx.fillText(r.title, r.titleX, r.y + 15);
    }
    const active =
      (r.kind === 'bay' && devBayCur === r.id) ||
      (r.kind === 'time' && isNight()) ||
      (r.kind === 'torch' && ctrl && light(ctrl) > 0) ||
      (r.kind === 'level' && r.id.startsWith('lv') && !!ctrl && ctrl.level === r.to);
    drawUiTile(r.x, r.y, r.w, r.h, { on: active });
    ctx.fillStyle = uiTileInk({ on: active });
    ctx.textAlign = 'center';
    ctx.fillText(r.text, r.x + r.w / 2, r.y + 15);
  }
  ctx.textAlign = 'left';
  devBarRects = rects;
}
/** Click on the Dev Bays bar. Returns true when the click was consumed. */
function devBarClick(sx, sy) {
  if (mode !== 'devtest' || state !== 'play') return false;
  for (const r of devBarRects) {
    if (sx < r.x || sx > r.x + r.w || sy < r.y || sy > r.y + r.h) continue;
    if (r.kind === 'bay') tpBay(r.id);
    else if (r.kind === 'level') setPartyLevel(clamp(r.to, 1, LV.maxLevel));
    else if (r.kind === 'time') {
      dayTime = isNight() ? 60 : DAY_SECONDS + 120;
      computeVis();
    } else if (r.kind === 'torch') toggleLight();
    return true;
  }
  return false;
}

/** A path ability's tile, above the class ability's when there is one: its key, its name and how long it still rests. */
function drawCapstoneTile(m, above) {
  const id = pathCapstone(m);
  if (!id) return;
  const cd = m.abilityCd[id] || 0,
    w = 210,
    h = 26,
    x = VW - w - 16,
    y = VH - (VW < 990 ? 168 : 72) - (above ? 60 : 0);
  drawUiTile(x, y, w, h, { cur: cd <= 0, accent: PATH_ABILITIES[id].color });
  if (cd > 0) {
    ctx.fillStyle = UI.lift;
    ctx.fillRect(x + 1, y + 1, Math.round((w - 2) * (1 - cd / PSK()[id].cooldown)), h - 2);
  }
  ctx.textAlign = 'left';
  ctx.font = uiText(11, true);
  ctx.fillStyle = cd > 0 ? UI.bright : UI.paper;
  ctx.fillText('[' + keyName(KB.pathAbility) + '] ' + ABILITY_NAME[id].toUpperCase() + (cd > 0 ? '  ' + Math.ceil(cd) + 's' : ''), x + 9, y + 17); // prettier-ignore
}
