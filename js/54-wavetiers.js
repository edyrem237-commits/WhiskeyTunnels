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

// ---------- catch-up XP (data `waves.xpFloor`) ----------
let waveClock = 0; // seconds this round has been fought
/** A new round: nobody has been here for any of it yet. */
function resetWaveShare() {
  waveClock = 0;
}
/** Everyone still in the run: standing, down, or dead and waiting to be bought back. */
const waveRoster = () => [...party, ...downed.map(d => d.m), ...waveDead];
/** m did damage, healed, buffed or revived during this round. */
function waveActed(m) {
  if (wavesMode() && wphase === 'fight' && m) m.actedWave = wave;
}
function tickWaveShare(dt) {
  waveClock += dt;
  for (const m of waveRoster()) {
    if (m.seenWave !== wave) {
      m.seenWave = wave;
      m.seen = 0;
    }
    m.seen += dt;
  }
}
/** The sum clearing wave `w` pays after the floors are done: `tiers.clearLevels` of one level of that round. */
const waveClearXp = w =>
  w > WV.xpFloor.levels.length ? Math.round((waveXpFor(w) / WTI.levelsPerRound) * WTI.clearLevels) : 0;
/**
 * Pays whoever took part in the cleared round, once: the first rounds bring them up to a level floor, later ones give
 * everyone the same sum. Returns that sum. Only the machine running the game does this: a multiplayer guest never does.
 */
function payWaveClear() {
  const F = WV.xpFloor,
    floor = F.levels[wave - 1],
    sum = waveClearXp(wave);
  if (mode !== 'waves' || MP.role === 'guest') return 0;
  for (const m of waveRoster()) {
    if (m.paidWave === wave || m.actedWave !== wave) continue;
    if (m.seenWave !== wave || m.seen < waveClock * F.present) continue;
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
    const k = grade / (f.grade || 1);
    if (k <= 1) continue;
    f.hp *= k;
    f.maxhp *= k;
    f.grade = grade;
    f.look = fortLook();
  }
}
