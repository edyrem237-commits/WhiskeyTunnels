// How Zombie Waves grow (data `waves.tiers`, the designer's plan of 2026-12-26). The rounds after the warmup come in
// stretches of seven. The first three are the campaign's power tiers, which your level reaches at the same time; from
// then on the pattern repeats without end. A stretch opens with a small crowd of tough zombies and closes with a huge
// one of weak ones. What makes the party stronger is experience: levels go on past `levels.maxLevel` here, and give
// health, stamina, damage, the higher spells and stronger buildings. Nothing of it can be bought.
const WTI = WV.tiers;

/** Where scaled round s falls: `k` is the stretch (0, 1, 2 for the power tiers, then on), `u` how far through it, 0 to 1. */
function waveStretch(s) {
  const at = Math.max(0, s - 1);
  return { k: Math.floor(at / WTI.rounds), u: (at % WTI.rounds) / (WTI.rounds - 1) };
}
/** Zombies in scaled round s for a party of one. */
function tierCrowd(s) {
  const { k, u } = waveStretch(s),
    [a, b] = WTI.counts[k] || WTI.endless.counts;
  return a + (b - a) * u;
}
/** Ordinary swings of `hitDamage` a zombie of scaled round s takes. Past the last power tier each stretch multiplies it, for ever. */
function tierHits(s) {
  const { k, u } = waveStretch(s),
    pair = WTI.hits[k];
  if (pair) return pair[0] * (pair[1] / pair[0]) ** u;
  return WTI.endless.hits * WTI.endless.hitsGrowth ** (k - WTI.hits.length);
}
/** What the wave multiplies a zombie's blows by. */
function waveBite(w) {
  if (isPrelimWave(w)) return 1;
  const { k } = waveStretch(waveScale(w));
  return WTI.bite[k] || WTI.endless.bite * WTI.endless.biteGrowth ** (k - WTI.bite.length);
}
/** Whether display wave w opens a stretch of tougher zombies. */
const tougherWave = w => !isPrelimWave(w) && waveScale(w) > 1 && waveStretch(waveScale(w)).u === 0;
/** The level zombies of display wave w fight at: the round's, never of a power tier nobody in the party has reached. */
const waveLevel = w =>
  isPrelimWave(w) ? 1 : clamp(waveScale(w), 1, Math.min(LV.maxLevel, tierEnd(powerTier(leadLevel()))));
/** The highest level there is: Zombie Waves go on past the usual one. */
const levelCap = () => (mode === 'waves' ? WTI.endless.maxLevel : LV.maxLevel);
/** XP one member gets out of clearing the round: `levelsPerRound` levels, until levels run past the usual highest and come slower and slower. */
function waveXpFor(w) {
  if (isPrelimWave(w)) return xpNeed(1) * WV.prelim.xpScale * WTI.levelsPerRound;
  const s = waveScale(w),
    past = s - LV.maxLevel,
    one = past < 0 ? xpNeed(s) : xpNeed(LV.maxLevel) * WTI.endless.xp * WTI.endless.xpGrowth ** past;
  return one * WTI.levelsPerRound;
}
function waveXp() {
  return waveXpFor(wave);
}
/** The power tier wave weapons and prices go by. */
const waveTier = () => Math.min(WTI.counts.length, waveStretch(waveScale(wave)).k + 1);
/** The tier of the weapon in the gamble chest: it follows the power tier, up to the best of that tier. */
function chestTier(bonus) {
  const best = tier => clampTier(1 + (tierEnd(tier) - 1) * PT.lootPerLevel),
    s = Math.min(LV.maxLevel, waveScale(wave));
  return Math.min(best(waveTier()), clampTier(1 + (s - 1) * PT.lootPerLevel + bonus));
}
const chestPrice = () => WV.gamble.price[waveTier() - 1];

// ---------- equal-share XP (data `waves.shareXp` and `waves.xpFloor`) ----------
// Last hits do not decide who levels. Anyone who qualifies this round gets the same XP, paid as the party removes
// zombies. Clear bonus and the warmup catch-up floor still pay at the end, to the same people.
let waveClock = 0; // seconds this round has been fought
let waveXpLockN = 1; // party size, companions included, locked when the round starts
let waveXpTotalHp = 0; // fair-share health: this round's zombies plus leftover HP from a skip
let waveXpPaid = 0; // share XP already paid to each qualifier
/** Everyone still in the run: standing, down, or dead and waiting to be bought back. */
const waveRoster = () => [...party, ...downed.map(d => d.m), ...waveDead];
const waveShareHost = () => mode === 'waves' && MP.role !== 'guest';
const waveShareTune = n => {
  const a = WV.shareXp.perSize;
  return a[Math.max(0, Math.min(a.length, n) - 1)] || 1;
};
/** Ordinary shambler health for display wave w (specials are tankier; fair share uses this). */
const waveShareTypicalHp = w => EN.zombie.hp * waveHp(Math.max(1, w)) * wavePartyHp(Math.max(1, w));
function waveShareResetMember(m) {
  m.waveDmg = 0;
  m.waveDmgPlaced = 0;
  m.waveHeal = 0;
  m.waveBlock = 0;
  m.waveBuffT = 0;
  m.waveRevive = 0;
  m.waveXpGot = 0;
  m.waveHereAt = undefined;
  m.seen = 0;
  m.seenWave = 0;
  m.actedWave = 0;
}
/** A new round: nobody has been here for any of it yet. Party size is locked here. */
function resetWaveShare() {
  waveClock = 0;
  waveXpPaid = 0;
  waveXpLockN = Math.max(1, waveRoster().length);
  let carryHp = 0;
  for (const e of ents) if (e.zombie && e.hp > 0 && e.waveCarry) carryHp += e.hp;
  for (const b of waveCarryBatches) carryHp += waveShareTypicalHp(b.w) * Math.max(0, b.n);
  const own = (waveTotal > 0 ? waveTotal : waveSize(Math.max(1, wave), waveXpLockN)) * waveShareTypicalHp(wave);
  waveXpTotalHp = own + carryHp;
  for (const m of waveRoster()) waveShareResetMember(m);
}
/** m did damage, healed, buffed or revived during this round (kept for tests; share XP uses the thresholds). */
function waveActed(m) {
  if (wavesMode() && wphase === 'fight' && m) m.actedWave = wave;
}
/** Someone bought back or joining mid-round: presence is half the time since they returned. */
function waveShareRejoin(m) {
  if (!wavesMode() || !m) return;
  m.seenWave = wave;
  m.seen = 0;
  m.waveHereAt = waveClock;
}
function tickWaveShare(dt) {
  const t0 = waveClock;
  waveClock += dt;
  for (const m of waveRoster()) {
    if (m.seenWave !== wave) {
      m.seenWave = wave;
      m.seen = 0;
      m.waveHereAt = t0;
    }
    m.seen += dt;
  }
  tickWaveBuffShare(dt);
}
function tickWaveBuffShare(dt) {
  if (!waveShareHost() || wphase !== 'fight') return;
  const living = party.filter(p => p.hp > 0);
  if (living.length < 2) return;
  for (const m of waveRoster()) {
    const helped = living.some(p => {
      if (p === m) return false;
      if (typeof helpedBy === 'function' && helpedBy(p, m)) return true;
      if (p.buffs) for (const k in p.buffs) if (p.buffs[k].t > 0 && p.buffs[k].by === m) return true;
      return false;
    });
    if (!helped) continue;
    m.waveBuffT = (m.waveBuffT || 0) + dt;
    waveShareTryPay(m);
  }
}
/** Damage a member must deal (turret/trap/fire count up to `placedCap` of this). */
function waveShareDmgNeed() {
  const n = Math.max(1, waveXpLockN);
  return (waveXpTotalHp / n) * WV.shareXp.damageShare;
}
function waveShareQualifyWhy(m) {
  if (!m) return '';
  const X = WV.shareXp,
    dmgNeed = waveShareDmgNeed(),
    dmg = (m.waveDmg || 0) + Math.min(m.waveDmgPlaced || 0, dmgNeed * X.placedCap);
  if (dmg >= dmgNeed && dmgNeed > 0) return 'damage';
  if ((m.waveHeal || 0) >= X.healShare) return 'heal';
  if ((m.waveBlock || 0) >= (m.maxhp || 0) * X.blockShare && m.maxhp > 0) return 'block';
  if ((m.waveBuffT || 0) >= X.buffSeconds) return 'buff';
  if (m.waveRevive) return 'revive';
  return '';
}
function waveSharePresent(m) {
  const F = WV.xpFloor,
    from = m.waveHereAt || 0,
    elapsed = waveClock - from;
  return m.seenWave === wave && elapsed > 0 && m.seen >= elapsed * F.present;
}
function waveShareReady(m) {
  return !!(waveSharePresent(m) && waveShareQualifyWhy(m));
}
/** XP one zombie of the wave being fought is worth to each qualifier. Leftovers from a skip use this wave. */
function waveShareZombieXp() {
  return (waveXpFor(wave) * waveShareTune(waveXpLockN)) / Math.max(1, waveTotal);
}
function waveShareGrant(m, n) {
  if (!n || n <= 0 || !m) return;
  const hp = m.hp;
  addXp(m, n);
  m.waveXpGot = (m.waveXpGot || 0) + n;
  if (hp <= 0) m.hp = hp;
}
function waveShareTryPay(m) {
  if (!waveShareHost() || wphase !== 'fight' || !waveShareReady(m)) return;
  const miss = waveXpPaid - (m.waveXpGot || 0);
  if (miss > 0) waveShareGrant(m, miss);
}
/** Party-removed health on a zombie pays every qualifier; rotting the rest pays nothing. */
function waveSharePayRemoved(t, taken) {
  if (!waveShareHost() || wphase !== 'fight' || !t || !t.zombie || !(taken > 0)) return;
  const max = Math.max(1, t.maxhp || taken);
  const n = waveShareZombieXp() * (taken / max);
  if (!(n > 0)) return;
  waveXpPaid += n;
  for (const m of waveRoster()) if (waveShareReady(m)) waveShareGrant(m, n);
}
function waveSharePlacedHit(src, o) {
  if (o && o.placed) return true;
  if (o && o.die === 'impale') return true;
  if (o && o.noZombieHit && o.die === 'fire') return true;
  if (src && (src.kind === 'ballista' || src.fortShot || src.field)) return true;
  return false;
}
function waveShareOnDamage(att, taken, t, placed) {
  if (!waveShareHost() || wphase !== 'fight' || !isMember(att) || !(taken > 0) || (t && t.dummy)) return;
  if (placed) att.waveDmgPlaced = (att.waveDmgPlaced || 0) + taken;
  else att.waveDmg = (att.waveDmg || 0) + taken;
  waveActed(att);
  waveSharePayRemoved(t, taken);
  waveShareTryPay(att);
}
/** Actual missing-health restored, as a share of the patient's max health. */
function waveShareOnHeal(m, hp, patient) {
  if (!waveShareHost() || wphase !== 'fight' || !isMember(m) || !(hp > 0)) return;
  const max = (patient && patient.maxhp) || m.maxhp || 0;
  if (max > 0) m.waveHeal = (m.waveHeal || 0) + hp / max;
  waveActed(m);
  waveShareTryPay(m);
}
function waveShareOnBlock(m, dmg) {
  if (!waveShareHost() || wphase !== 'fight' || !isMember(m) || !(dmg > 0)) return;
  m.waveBlock = (m.waveBlock || 0) + dmg;
  waveActed(m);
  waveShareTryPay(m);
}
function waveShareOnRevive(m) {
  if (!waveShareHost() || wphase !== 'fight' || !isMember(m)) return;
  m.waveRevive = (m.waveRevive || 0) + 1;
  waveActed(m);
  waveShareTryPay(m);
}
/** The sum clearing wave `w` pays after the floors are done: `tiers.clearLevels` of one level of that round. */
const waveClearXp = w =>
  w > WV.xpFloor.levels.length ? Math.round((waveXpFor(w) / WTI.levelsPerRound) * WTI.clearLevels) : 0;
/**
 * Pays whoever qualified in the cleared round, once: the first rounds bring them up to a level floor, later ones give
 * everyone the same sum. Returns that sum. Only the machine running the game does this: a multiplayer guest never does.
 */
function payWaveClear() {
  const F = WV.xpFloor,
    floor = F.levels[wave - 1],
    sum = waveClearXp(wave);
  if (mode !== 'waves' || MP.role === 'guest') return 0;
  for (const m of waveRoster()) {
    if (m.paidWave === wave || !waveShareReady(m)) continue;
    m.paidWave = wave;
    let xp = sum;
    if (floor) {
      if (m.level >= floor) continue;
      xp = -m.xp;
      for (let l = m.level; l < floor; l++) xp += xpNeed(l);
    }
    const hp = m.hp;
    addXp(m, xp);
    if (hp <= 0) m.hp = hp; // a level does not get anyone back on their feet
  }
  return sum;
}

// ---------- buildings ----------
/** What the party's experience multiplies a building's damage by; the level gap adds what lies past the usual levels. */
const fortSkill = () => (wavesMode() ? 1 + WTI.fortPerLevel * (Math.min(LV.maxLevel, leadLevel()) - 1) : 1);
/** The same for its health, which has no level of its own and so gets all of it. */
const fortGrade = () => fortSkill() * Math.max(1, levelPower(leadLevel()) / levelPower(LV.maxLevel));
/** How buildings look: 1, 2 or 3 for the party's power tier. */
const fortLook = () => (tiered() && wavesMode() ? powerTier(leadLevel()) : 1);
/** After a level-up: what stands gets as strong as what you would build now. */
function gradeForts() {
  if (!wavesMode() || !forts.length) return;
  const grade = fortGrade();
  for (const f of forts) {
    if (f.kind === 'barrier') continue;
    const k = grade / (f.grade || 1);
    if (k <= 1) continue;
    f.hp *= k;
    f.maxhp *= k;
    f.grade = grade;
    f.look = fortLook();
  }
}

// ---------- late help (data `waves.late`) ----------
// Only in Zombie Waves: the classes whose weapons take the fewest at once hit more of them as the crowds grow.
/** A Knight's sword, a Cleric's mace and a Carpenter's axe from `bladeFrom`: more targets, more of them in full, more damage. */
function waveLateSwing(m, a) {
  if (mode !== 'waves' || !isMember(m) || wave < WV.late.bladeFrom) return;
  const L = WV.late[isCarpenter(m) ? 'carpenter' : m.cid];
  if (!L || !a.maxTargets) return;
  a.maxTargets = Math.max(a.maxTargets, L.targets);
  a.fullCleave = Math.max(a.fullCleave, L.full);
  a.dmg *= L.damage;
}
/** Extra zombies a musket ball or crossbow bolt goes through by this wave. */
function wavePierce() {
  if (mode !== 'waves') return 0;
  let n = 0;
  for (const [from, more] of WV.late.pierce) if (wave >= from) n = more;
  return n;
}
