// Bars, hotbar, prompts and on-screen text.

function drawRoster() {
  let y = 12;
  const large = VW >= 940 && VH >= 600;
  for (const m of party) {
    const me = m === ctrl,
      expanded = me && large,
      w = expanded ? 292 : 208,
      h = expanded ? (m.c.ink ? 164 : 144) : 66;
    drawSlate(12, y, w, h, me ? '#aaa9a4' : '#555558');
    const icon = m.classless ? null : gameArt[m.cid];
    const size = m.classless ? 0 : expanded ? 54 : 28;
    if (icon?.naturalWidth) ctx.drawImage(icon, 20, y + 5, size, size);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f0ede4';
    ctx.font = expanded ? '24px Cormorant, Georgia' : '16px Cormorant, Georgia';
    const level = 'Lv ' + m.level + (m.points ? '  +' + m.points : '') + (m.ai ? '   AI' : '');
    ctx.fillText(
      (me && !expanded ? '◆ ' : '') + (m.name || m.c.name) + (expanded ? '' : '   ' + level),
      28 + size,
      y + (expanded ? 29 : 22),
      w - size - 26
    );
    if (expanded) {
      ctx.font = '12px system-ui';
      ctx.fillText(level, 28 + size, y + 48);
    }
    function meter(label, value, limit, color, index) {
      const x = expanded ? 24 : 20 + (index % 2) * 97,
        top = y + (expanded ? 73 + 20 * index : 39 + 13 * Math.floor(index / 2)),
        track = x + (expanded ? 68 : 23),
        width = expanded ? 152 : 42;
      ctx.fillStyle = '#f0ede4';
      ctx.font = expanded ? '13px system-ui' : '10px system-ui';
      ctx.fillText(label, x, top);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.ceil(value)), x + (expanded ? 264 : 91), top);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#505055';
      ctx.fillRect(track, top - 7, width, 5);
      ctx.fillStyle = color;
      ctx.fillRect(track, top - 7, width * clamp(limit ? value / limit : 0, 0, 1), 5);
    }
    meter(expanded ? 'Health' : 'HP', m.hp, m.maxhp, '#d49387', 0);
    meter(expanded ? 'Stamina' : 'ST', m.sta, maxSta(m), '#cac09f', 1);
    meter(expanded ? 'Mana' : 'MP', m.mana, m.c.mana, '#92b1c8', 2);
    if (m.c.ink) meter('Ink', m.ink, m.c.ink, '#dbd8d2', 3);
    ctx.fillStyle = '#f0ede4';
    ctx.fillRect(13, y + h - 4, (w - 2) * clamp(m.level >= LV.maxLevel ? 1 : m.xp / xpNeed(m.level), 0, 1), 3);
    y += h + 6;
  }
}
function hud() {
  if (!party) return;
  drawRoster();
  drawSlate(VW - 292, 10, 280, 72);
  ctx.font = '19px Cormorant, Georgia';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f0ede4';
  if (wavesMode()) {
    ctx.fillText(
      'WAVE ' + wave + ' / BEST ' + Math.max(bestWave, wave - (wphase === 'fight' ? 1 : 0)),
      VW - 24,
      30,
      264
    );
    ctx.font = 'bold 13px system-ui';
    ctx.fillStyle = wphase === 'fight' ? '#e14b4b' : '#e9e4d4';
    ctx.fillText(
      wphase === 'fight'
        ? 'ZOMBIES ' + ents.reduce((n, e) => n + (e.zombie ? 1 : 0), 0) + (toSpawn ? ' + ' + toSpawn + ' COMING' : '')
        : 'NEXT WAVE IN ' + Math.ceil(wT) + 'S  (' + keyName(KB.nextWave) + ': NOW)',
      VW - 16,
      44
    );
  } else if (story)
    ctx.fillText((depth === 0 ? 'HOME VILLAGE' : 'DUNGEON') + ' / VISITS ' + story.visits, VW - 24, 30, 264);
  else
    ctx.fillText((depth === 0 ? 'SURFACE' : 'FLOOR ' + depth) + ' / BEST ' + Math.max(best, depth), VW - 24, 30, 264);
  {
    // resources
    ctx.font = 'bold 13px system-ui';
    /** @type {[string, number, string][]} */
    const items = [
      ['WOOD', res.wood, '#a0723c'],
      ['IRON', res.iron, '#8fa3b8'],
      ['SEEDS', res.seeds, '#6fae4a'],
    ];
    let x = VW - 16;
    for (let i = items.length - 1; i >= 0; i--) {
      const [n, v, c] = items[i],
        t = n + ' ' + v,
        w = ctx.measureText(t).width + 14;
      x -= w;
      ctx.fillStyle = '#212124';
      ctx.fillRect(x, 54, w - 4, 20);
      ctx.fillStyle = c;
      ctx.fillRect(x, 54, 4, 20);
      ctx.fillStyle = '#e9e4d4';
      ctx.textAlign = 'left';
      ctx.fillText(t, x + 8, 68);
    }
    ctx.textAlign = 'right';
  }
  if (buildOn && state === 'play') {
    // build panel
    const n = PIECES.length,
      bw = 150,
      bx = VW / 2 - (bw * n + 8 * (n - 1)) / 2,
      by = VH - 136;
    PIECES.forEach((k, i) => {
      const d = BU[k],
        on = i === buildKind,
        x = bx + i * (bw + 8);
      ctx.fillStyle = on ? '#f0ede4' : '#242426';
      ctx.fillRect(x, by, bw, 58);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, by, bw, 58);
      ctx.lineWidth = 1;
      ctx.fillStyle = on ? '#000' : '#e9e4d4';
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px system-ui';
      ctx.fillText(i + 1 + ' ' + d.name.toUpperCase(), x + 8, by + 18);
      ctx.font = '12px system-ui';
      if (d.manaCost) {
        ctx.fillText('wood ' + d.woodCost + ' iron ' + d.ironCost, x + 8, by + 34);
        ctx.fillText('mana ' + d.manaCost + ' / hp ' + d.hp, x + 8, by + 49);
      } else {
        ctx.fillText('wood ' + d.woodCost + ' / hp ' + d.woodHp, x + 8, by + 34);
        ctx.fillText('iron ' + d.ironCost + ' / hp ' + d.ironHp, x + 8, by + 49);
      }
    });
    ctx.fillStyle = '#000';
    ctx.fillRect(bx, by - 26, bw * n + 8 * (n - 1), 22);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(
      'BUILD  ' +
        keyName(KB.buildMaterial) +
        ': ' +
        buildMat.toUpperCase() +
        '   ' +
        keyName(KB.buildGrid) +
        ': ' +
        (buildGrid && !keys.alt ? 'GRID (ALT=FREE)' : 'FREE') +
        '   ' +
        keyName(KB.rotate) +
        ': ROTATE   CLICK: PLACE   RIGHT CLICK: REMOVE   ' +
        keyName(KB.build) +
        ': DONE',
      VW / 2,
      by - 11
    );
    ctx.textAlign = 'right';
  }
  if (state === 'play') {
    const wt = weather ? weather.type.toUpperCase() : 'SUNNY';
    const muffledTag = isDungeonUnderground() && (wt === 'RAINY' || wt === 'THUNDER') ? ' (MUFFLED)' : '';
    let labelTxt = 'WEATHER: ' + wt + muffledTag;
    let badgeCol = wt === 'THUNDER' ? '#7fe3ff' : wt === 'RAINY' ? '#4ba8e1' : wt === 'WINDY' ? '#cfd6de' : '#f0ede4';
    if (wavesMode()) {
      const cyc = ((dayTime % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
      const nightNow = cyc >= DAY_SECONDS;
      const rem = Math.ceil(nightNow ? CYCLE_SECONDS - cyc : DAY_SECONDS - cyc);
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      const torchWarn = nightNow && ctrl && light(ctrl) <= 0 ? '  [NO TORCH!]' : '';
      labelTxt = (nightNow ? 'NIGHT ' : 'DAY ') + mm + ':' + ss + '  ·  ' + wt + torchWarn;
      if (nightNow) badgeCol = torchWarn ? '#e14b4b' : '#f0ede4';
    }
    ctx.font = 'bold 12px system-ui';
    const tw = Math.ceil(ctx.measureText(labelTxt).width) + 20;
    const tx = Math.round(VW / 2 - tw / 2);
    const ty = wavesMode() ? 42 : 12;
    ctx.fillStyle = '#000';
    ctx.fillRect(tx - 2, ty - 2, tw + 4, 24);
    ctx.fillStyle = '#242426';
    ctx.fillRect(tx, ty, tw, 20);
    ctx.strokeStyle = badgeCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx, ty, tw, 20);
    ctx.lineWidth = 1;
    ctx.fillStyle = badgeCol;
    ctx.textAlign = 'center';
    ctx.fillText(labelTxt, tx + tw / 2, ty + 14);
    ctx.textAlign = 'left';
  }
  if (state === 'play' || state === 'dead') {
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px system-ui';
    const K = a => keyName(KB[a]);
    const kit = [
      ctrl.c.spells || ctrl.c.clerical
        ? K('ability') +
          ' radial   ' +
          (ctrl.hand === 'spell'
            ? isClericPrayer(ctrl)
              ? 'hold LMB HEALING PRAYER' + (ctrl.prayerCd > 0 ? ' (CD ' + Math.ceil(ctrl.prayerCd) + 'S)' : ' (READY)')
              : isClericFatigueSapping(ctrl)
                ? 'LMB/drag 2nd cursor FATIGUE SAPPING'
                : isClericSimpleHeal(ctrl)
                  ? 'hover+LMB SIMPLE HEAL'
                  : 'hold LMB ' + (SP[curSpell()].name || '').toUpperCase()
            : 'pick a spell to cast')
        : null,
      ctrl.c.glyphs ? K('ultimate') + ' spellbook / hold ' + K('ultimate') + ' burst' : null,
      party.length > 1 ? K('rts') + ' RTS' : null,
    ]
      .filter(Boolean)
      .join('   ');
    ctx.fillStyle = '#e9e4d4';
    ctx.fillText(
      FM[memberForm(ctrl)].name.toUpperCase() +
        '   ' +
        (ctrl.hand === 'heal'
          ? 'Healing'
          : ctrl.hand === 'spell'
            ? SP[curSpell()].name || 'Spell'
            : ctrl.hand === 'offhand'
              ? 'Torch'
              : weaponId(ctrl)
                ? weapon(ctrl).name
                : 'Unarmed'
        ).toUpperCase() +
        '   ' +
        kit,
      16,
      VH - 40
    );
    const spdNow = Math.hypot(ctrl.vx || 0, ctrl.vy || 0);
    const spdRatio = ctrl.c.speed > 0 ? spdNow / ctrl.c.speed : 0;
    if (ctrl.sliding || (ctrl.z || 0) > 0.05 || spdRatio > 1.25) {
      const mw = 176,
        mh = 24,
        mx = VW - mw - 16,
        my = VH - 102;
      const tag = ctrl.sliding
        ? 'SLIDE'
        : ctrl.bhopChain > 0
          ? 'BHOP x' + ctrl.bhopChain
          : (ctrl.z || 0) > 0.05
            ? 'AIR'
            : 'MOMENTUM';
      ctx.fillStyle = '#242426';
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = ctrl.sliding || ctrl.bhopChain > 0 ? '#f0ede4' : '#7fe3ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, my, mw, mh);
      ctx.lineWidth = 1;
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = '#e9e4d4';
      ctx.fillText(tag + '  ' + spdRatio.toFixed(1) + 'X / 5.0X', mx + 8, my + 16);
    }
    const vAbility = activeAbility(ctrl);
    if (vAbility === 'dualWield') {
      const on = !!ctrl.dualWieldOn;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - 72;
      ctx.fillStyle = on ? '#3a3118' : '#242426';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = on ? '#f0ede4' : '#5e5850';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.lineWidth = 1;
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = on ? '#f0ede4' : '#b8b0a0';
      ctx.fillText('[' + K('ability') + '] DUAL WIELD ' + (on ? 'ON' : 'OFF'), bx + 8, by + 17);
    } else if (vAbility === 'swordFlurry') {
      const cd = ctrl.abilityCd ? ctrl.abilityCd.swordFlurry || 0 : 0;
      const bw = 210,
        bh = 26,
        bx = VW - bw - 16,
        by = VH - 72;
      ctx.fillStyle = '#242426';
      ctx.fillRect(bx, by, bw, bh);
      if (cd > 0) {
        ctx.fillStyle = '#3a3631';
        ctx.fillRect(bx + 2, by + 2, Math.round(((bw - 4) * (17 - cd)) / 17), bh - 4);
      }
      ctx.strokeStyle = cd > 0 ? '#5e5850' : '#f0ede4';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.lineWidth = 1;
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px system-ui';
      ctx.fillStyle = cd > 0 ? '#b8b0a0' : '#f0ede4';
      ctx.fillText('[' + K('ability') + '] SWORD FLURRY ' + (cd > 0 ? cd.toFixed(1) + 's' : 'READY'), bx + 8, by + 17);
    }
    ctx.fillStyle = '#f0ede4';
    ctx.textAlign = 'right';
    ctx.fillText(
      'FACING ' + String(((Math.round((ctrl.face * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0') + '\u00b0',
      VW - 16,
      VH - 18
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = '#bbb8b1';
    ctx.fillText(
      (wheelMode ? 'WHEEL TURNING' : 'FACING CURSOR') +
        ' (' +
        K('facingMode') +
        ')   ' +
        K('interact') +
        ' interact   ' +
        (weapon(ctrl).shape === 'bow' ? 'RMB draw  LMB fire   ' : K('block') + ' block   ') +
        K('inventory') +
        ' pack   ' +
        K('bandage') +
        ' bandage x' +
        ctrl.inv.filter(e => e.id === 'bandage').length +
        '   ' +
        (canOpenMagicRadial(ctrl)
          ? ctrl.c.glyphs
            ? ''
            : K('ultimate') + ' ability   '
          : K('ability') + ' ability   ' + K('ultimate') + ' ultimate   ') +
        K('build') +
        ' build   ' +
        K('plant') +
        ' plant   ' +
        K('switchChar') +
        ' switch   ' +
        K('settings') +
        ' settings',
      16,
      VH - 18,
      Math.max(120, VW - 160)
    );
    if (weapon(ctrl).shape !== 'musket' && !ctrl.bowDrawing) {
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
    ctx.font = 'bold 34px system-ui';
    const w = ctx.measureText(bannerS).width + 30;
    ctx.fillStyle = '#000';
    ctx.fillRect(VW / 2 - w / 2, 70, w, 50);
    ctx.fillStyle = bannerC;
    ctx.fillRect(VW / 2 - w / 2, 116, w, 4);
    ctx.fillText(bannerS, VW / 2, 106);
    ctx.globalAlpha = 1;
  }
  if (state === 'dead') {
    ctx.fillStyle = 'rgba(0,0,0,.8)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e14b4b';
    ctx.font = 'bold 40px system-ui';
    ctx.fillText(
      'PARTY LOST ' +
        (wavesMode()
          ? 'ON WAVE ' + wave
          : story
            ? depth === 0
              ? 'IN THE VILLAGE'
              : 'ON DUNGEON VISIT ' + story.visits
            : depth === 0
              ? 'IN THE FOREST'
              : 'ON FLOOR ' + depth),
      VW / 2,
      VH / 2 - 10
    );
    ctx.fillStyle = '#e9e4d4';
    ctx.font = '17px system-ui';
    ctx.fillText(
      (wavesMode() ? 'Best wave ' + bestWave : 'Best depth ' + best) + '. Press R to pick a new party.',
      VW / 2,
      VH / 2 + 26
    );
  }
}

// Rough-UI musket status: bayonet badge, fix/remove progress, and a hip-fire / aimed tag by the cursor.
function drawBayonetHud() {
  if (!ctrl || state !== 'play') return;
  // Progress bars above every party musketeer that is fixing / removing the bayonet
  for (const m of party) {
    if (m.hp <= 0 || !m.bayonetAction || !holdingMusket(m)) continue;
    const s = toScreen(m.x, m.y),
      y = s.y - 78,
      w = 84,
      h = 8;
    const done = m.bayonetAction === 'fixing' ? bayonetProgress(m) : 1 - bayonetProgress(m);
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - w / 2 - 3, y - 19, w + 6, h + 22);
    ctx.fillStyle = '#242426';
    ctx.fillRect(s.x - w / 2, y - 16, w, h + 16);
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
    text = '[' + key + '] BAYONET: READY (OFF)  ·  ' + (ctrl.aimTime !== null ? 'AIMING' : 'LOW READY');
    col = ctrl.aimTime !== null ? '#f0ede4' : '#b8b0a0';
  }
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'left';
  const w = Math.ceil(ctx.measureText(text).width) + 18,
    x = 16,
    y = VH - 96;
  ctx.fillStyle = '#000';
  ctx.fillRect(x + 3, y + 3, w, 24);
  ctx.fillStyle = '#242426';
  ctx.fillRect(x, y, w, 24);
  ctx.strokeStyle = ctrl.bayonetFixed ? '#e9e4d4' : '#4a453e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, 24);
  ctx.lineWidth = 1;
  ctx.fillStyle = col;
  ctx.fillText(text, x + 9, y + 16);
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
    label(
      x0 + 0.5 + (b.rect[2] - x0) / 2,
      y0 + 0.6,
      46 * ZS,
      'BAY: ' + String(b.id).toUpperCase(),
      '#e9e4d4',
      '#242426'
    );
  }
}
function devBarLayout() {
  const items = [];
  for (const b of devBays()) items.push({ kind: 'bay', id: b.id, text: b.label });
  items.push({ kind: 'time', id: 'time', text: isNight() ? 'NIGHT' : 'DAY' });
  items.push({ kind: 'torch', id: 'torch', text: ctrl && light(ctrl) > 0 ? 'TORCH ON' : 'TORCH OFF' });
  ctx.font = 'bold 12px system-ui';
  const h = 22,
    gap = 4,
    y = 8;
  const ws = items.map(it => Math.ceil(ctx.measureText(it.text).width) + 16);
  const total = ws.reduce((a, w) => a + w, 0) + gap * (items.length - 1) + 70;
  let x = Math.round(VW / 2 - total / 2) + 70;
  return items.map((it, i) => {
    const r = Object.assign({ x, y, w: ws[i], h, titleX: Math.round(VW / 2 - total / 2) }, it);
    x += ws[i] + gap;
    return r;
  });
}
function drawDevBar() {
  devBarRects = [];
  if (mode !== 'devtest' || state !== 'play' || !devBays().length) return;
  const rects = devBarLayout();
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0ede4';
  ctx.fillText('DEV BAYS', rects[0].titleX, rects[0].y + 15);
  for (const r of rects) {
    const active =
      (r.kind === 'bay' && devBayCur === r.id) ||
      (r.kind === 'time' && isNight()) ||
      (r.kind === 'torch' && ctrl && light(ctrl) > 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(r.x + 3, r.y + 3, r.w, r.h);
    ctx.fillStyle = active ? '#f0ede4' : '#242426';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#e9e4d4';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.lineWidth = 1;
    ctx.fillStyle = active ? '#242426' : '#e9e4d4';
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
    else if (r.kind === 'time') {
      dayTime = isNight() ? 60 : DAY_SECONDS + 120;
      computeVis();
    } else if (r.kind === 'torch') setTorch(!(ctrl && light(ctrl) > 0));
    return true;
  }
  return false;
}
