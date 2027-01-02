// Zombie Waves: when N may skip, hold-to-confirm, co-op votes, and per-wave payout once all that wave's zombies are dead.

/** @returns {WTData['waves']['skip']} */
const WV_SKIP = () => WV.skip;
let waveSkipLock = false; // until the current wave has fully spawned
/** @type {Set<number>} waves ended by skip (no clear credit when they pay out) */
let waveSkipped = new Set();
/** @type {Set<number>} waves that already paid wood/iron/heal through the ledger */
let waveLedgerPaid = new Set();
let waveSkipHoldT = 0;
/** @type {Set<string>} */
let waveSkipVotes = new Set();
let waveSkipVoteNeed = 1;
let waveSkipVoteCount = 0;

function resetWaveSkip() {
  waveSkipLock = false;
  waveSkipped = new Set();
  waveLedgerPaid = new Set();
  waveSkipHoldT = 0;
  waveSkipVotes = new Set();
  waveSkipVoteNeed = 1;
  waveSkipVoteCount = 0;
}

/** Which display wave a zombie belongs to for tally, payouts and UI. */
function waveZombieWave(e) {
  if (!e || !e.zombie) return wave;
  return e.waveCarry ? e.waveCarryWave : wave;
}

function waveBossWave(w) {
  const S = WV_SKIP();
  if (S.bossRule === 'stretchEnd') return tougherWave(w);
  const list = S.bossWaves;
  return Array.isArray(list) && list.includes(w);
}

function waveZombiesAliveOnField() {
  return ents.reduce((n, e) => n + (e.zombie && e.hp > 0 ? 1 : 0), 0);
}

function waveRemainingFor(w) {
  let n = waveCarryBatches.reduce((s, b) => s + (b.w === w ? b.n : 0), 0);
  for (const e of ents) if (e.zombie && e.hp > 0 && waveZombieWave(e) === w) n++;
  if (w === wave && wphase === 'fight') {
    n += toSpawn;
    if (waveSurge) n += waveSurge.left;
  }
  return n;
}

function waveSkipBlockedCommon() {
  if (!wavesMode() || state !== 'play') return 'Not in Zombie Waves';
  if (cutscene) return 'Cutscene';
  if (dialogue) return 'Dialogue';
  if (waveShop) return 'Supply post open';
  if (downed.length) return 'Someone is down';
  if (typeof waveDead !== 'undefined' && waveDead.length) return 'Waiting on the dead';
  if (waveSkipLock) return 'Wave still arriving';
  return '';
}

function waveSkipReasonFight() {
  const common = waveSkipBlockedCommon();
  if (common) return { ok: false, reason: common };
  if (waveBossWave(wave)) return { ok: false, reason: 'Boss wave' };
  for (const e of ents)
    if (e.zombie && e.hp > 0 && waveBossWave(waveZombieWave(e))) return { ok: false, reason: 'Boss zombies still up' };
  if (waveBossWave(wave + 1) && waveZombiesAliveOnField() > 0)
    return { ok: false, reason: 'Clear the field before the boss' };
  if (toSpawn > 0) return { ok: false, reason: 'Zombies still arriving' };
  const max = WV_SKIP().fightAliveMax ?? 3;
  const alive = waveZombiesAliveOnField();
  if (alive > max) return { ok: false, reason: alive + ' zombies left' };
  return { ok: true, reason: '' };
}

function waveSkipReasonBuild() {
  const common = waveSkipBlockedCommon();
  if (common) return { ok: false, reason: common };
  if (waveBossWave(wave + 1) && waveZombiesAliveOnField() > 0)
    return { ok: false, reason: 'Clear the field before the boss' };
  return { ok: true, reason: '' };
}

/** Single gate for keyboard, touch and future controller bindings. */
function waveSkipGate() {
  if (!wavesMode()) return { ok: false, reason: '' };
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest')
    return wphase === 'build' ? waveSkipReasonBuild() : waveSkipReasonFight();
  if (wphase === 'build') return waveSkipReasonBuild();
  if (wphase === 'fight') return waveSkipReasonFight();
  return { ok: false, reason: '' };
}

function waveSkipMpNeed() {
  if (typeof MP === 'undefined' || !MP.running) return 1;
  if (MP.role === 'guest') return waveSkipVoteNeed || 1;
  return 1 + (MP.slotOfPeer ? MP.slotOfPeer.size : 0);
}

function waveSkipResetVotes() {
  waveSkipVotes = new Set();
  waveSkipVoteNeed = waveSkipMpNeed();
  waveSkipVoteCount = 0;
}

function waveSkipMpBroadcast() {
  if (typeof MP === 'undefined' || !MP.running || MP.role !== 'host' || !MP.transport) return;
  MP.transport.broadcast({
    t: 'wave_skip_n',
    votes: waveSkipVotes.size,
    need: waveSkipVoteNeed,
  });
}

function waveSkipTryCommit() {
  const gate = waveSkipGate();
  if (!gate.ok) {
    waveSkipHoldT = 0;
    return;
  }
  const hold = WV_SKIP().holdSeconds ?? 0.55;
  if (waveSkipHoldT < hold) return;
  if (typeof MP !== 'undefined' && MP.running) {
    if (MP.role === 'guest') {
      if (!waveSkipVotes.has('self')) {
        MP.transport?.send('host', { t: 'wave_skip' });
        waveSkipVotes.add('self');
      }
      return;
    }
    waveSkipVotes.add('host');
    if (waveSkipVotes.size < waveSkipVoteNeed) {
      waveSkipMpBroadcast();
      return;
    }
  }
  waveSkipHoldT = 0;
  waveSkipResetVotes();
  commitSkipWave();
}

function commitSkipWave() {
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') return;
  const gate = waveSkipGate();
  if (!gate.ok) return;
  if (wphase === 'build') {
    wT = 0;
    return;
  }
  waveSkipped.add(wave);
  if (toSpawn > 0) waveCarryBatches.push({ w: wave, total: waveTotal, n: toSpawn, feature: waveFeature });
  toSpawn = 0;
  for (const e of ents) {
    if (e.zombie && e.hp > 0 && !e.waveCarry) {
      e.waveCarry = true;
      e.waveCarryWave = wave;
      e.waveCarryTotal = waveTotal;
    }
  }
  waveSkipLock = true;
  beginWave();
}

function waveSkipHoldTick(dt) {
  if (!wavesMode() || state !== 'play' || settingsOpen()) {
    waveSkipHoldT = 0;
    return;
  }
  if (cutscene || dialogue) {
    waveSkipHoldT = 0;
    return;
  }
  const gate = waveSkipGate();
  const holdKey = keys[KB.nextWave];
  if (!holdKey) {
    waveSkipHoldT = 0;
    if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') waveSkipVotes.delete('self');
    return;
  }
  if (!gate.ok) {
    waveSkipHoldT = 0;
    return;
  }
  waveSkipHoldT += dt;
  if (MP?.running && MP.role === 'host') waveSkipVoteNeed = waveSkipMpNeed();
  waveSkipTryCommit();
}

function waveSkipMpOnMessage(peerId) {
  if (MP.role !== 'host') return;
  const gate = waveSkipGate();
  if (!gate.ok) return;
  waveSkipVotes.add(peerId);
  waveSkipMpBroadcast();
  const hold = WV_SKIP().holdSeconds ?? 0.55;
  if (waveSkipVotes.size >= waveSkipVoteNeed && waveSkipHoldT >= hold) {
    waveSkipHoldT = 0;
    waveSkipResetVotes();
    commitSkipWave();
  }
}

function waveSkipMpApply(msg) {
  if (MP.role !== 'guest' || msg.t !== 'wave_skip_n') return;
  waveSkipVoteNeed = msg.need || 1;
  waveSkipVoteCount = msg.votes || 0;
}

function waveLedgerPay(w) {
  if (w < 1 || waveLedgerPaid.has(w) || waveRemainingFor(w) > 0) return;
  if (typeof MP !== 'undefined' && MP.role === 'guest') return;
  waveLedgerPaid.add(w);
  const skipped = waveSkipped.has(w);
  const wood = Math.floor(WV.rewardWood + WV.rewardWoodPerWave * w),
    iron = Math.floor(WV.rewardIron + WV.rewardIronPerWave * w);
  res.wood += wood;
  res.iron += iron;
  growSaplings(s => s.wave <= w);
  if (!skipped && typeof washIslandPiles === 'function') washIslandPiles(w);
  const heal = WV.healBetweenWaves,
    // with no Cleric or Nun up, the break does more against infection
    push = party.some(m => m.cid === 'cleric') ? WV.infection.breakPush : WV.infection.breakPushNoHealer;
  for (const m of party) {
    m.hp = Math.min(m.maxhp, m.hp + m.maxhp * heal);
    m.infection = Math.max(0, (m.infection || 0) - push);
  }
  const saveWave = wave;
  wave = w;
  if (!skipped) {
    payWaveClear();
    if (typeof knightRechargeLastStand === 'function') knightRechargeLastStand('wave');
    if (mode === 'waves' && w > bestWave && !sandbox) {
      bestWave = w;
      try {
        localStorage.setItem('wt-best-wave', String(bestWave));
      } catch (e) {}
    }
  }
  wave = saveWave;
  sfx('wave_clear');
  const pn = wavePrelimN();
  const opened =
    !skipped &&
    mode === 'waves' &&
    w > pn &&
    (w - pn) % WV.unlockEvery === 0 &&
    w - pn <= WV.unlockEvery * WV.unlockTiers.length;
  banner(
    'WAVE ' +
      w +
      (skipped ? ' DONE  +' : ' CLEARED  +') +
      wood +
      ' WOOD  +' +
      iron +
      ' IRON' +
      (skipped
        ? ''
        : '  · ' + waveKillCount + ' KILLS  +' + Math.round(waveRoundPoints) + ' POINTS  · LEVEL ' + leadLevel()) +
      (opened ? '  · NEW STARTING WEAPONS' : ''),
    '#f0ede4'
  );
  bannerT = 5; // long enough to read what the round paid
  waveKillCount = waveRoundPoints = 0;
}

function tickWaveLedger() {
  if (!wavesMode() || (typeof MP !== 'undefined' && MP.role === 'guest')) return;
  const seen = new Set();
  for (const b of waveCarryBatches) seen.add(b.w);
  for (const e of ents) if (e.zombie && e.hp > 0) seen.add(waveZombieWave(e));
  for (const w of waveSkipped) seen.add(w);
  seen.add(wave);
  for (const w of seen) if (!waveLedgerPaid.has(w)) waveLedgerPay(w);
}

function waveSkipAfterSpawnTick() {
  if (!waveSkipLock || wphase !== 'fight') return;
  if (toSpawn > 0 || waveSurge) return;
  waveSkipLock = false;
}

function drawWaveSkipHud(baseY) {
  if (!wavesMode()) return baseY;
  const gate = waveSkipGate();
  const hold = WV_SKIP().holdSeconds ?? 0.55;
  const pct = gate.ok && keys[KB.nextWave] ? clamp(waveSkipHoldT / hold, 0, 1) : 0;
  const right = VW - touchSafe.r - 24;
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'right';
  if (!gate.ok) ctx.fillStyle = '#8c8578';
  else ctx.fillStyle = wphase === 'fight' ? '#e14b4b' : '#e9e4d4';
  const key = touchOn ? 'MENU' : keyName(KB.nextWave);
  let line =
    wphase === 'fight'
      ? key + ': SKIP WAVE' + (gate.reason ? ' — ' + gate.reason : '')
      : 'NEXT WAVE IN ' + Math.ceil(wT) + 'S  (' + key + (gate.ok ? ': NOW' : ': ' + gate.reason) + ')';
  if (typeof MP !== 'undefined' && MP.running && waveSkipMpNeed() > 1 && (pct > 0 || waveSkipVoteCount > 0))
    line += ' · ' + Math.max(waveSkipVotes.size, waveSkipVoteCount) + '/' + waveSkipVoteNeed;
  ctx.fillText(line, right, baseY, 268);
  if (pct > 0) {
    const bw = 160,
      bx = right - bw,
      by = baseY + 6;
    drawSlate(bx, by, bw, 6, UI.iron);
    ctx.fillStyle = UI.accent;
    ctx.fillRect(bx + 1, by + 1, (bw - 2) * pct, 4);
    baseY += 14;
  }
  return baseY;
}
