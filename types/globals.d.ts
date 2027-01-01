// Types for the globals that js/boot.js and js/data.js put on window, so TypeScript can check the plain JS files
// (npm run types). No build step: this file is only read by the type checker.

/** The shape of data/defaults.json. Property typos in the game's data access become type errors. */
type WTData = typeof import('../data/defaults.json');

interface WTPrefabBox {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  part: 'base' | 'wall' | 'roof' | 'prop' | string;
  solid?: boolean;
  /** A material from PATTERNS (js/31-materials.js). */
  tex?: string;
}
interface WTPrefab {
  name: string;
  category?: 'building' | 'prop' | string;
  biome?: 'forest' | 'snow' | 'desert' | 'ash' | 'any' | string;
  enterable?: boolean;
  w: number;
  d: number;
  boxes: WTPrefabBox[];
}
interface WTMapBridge {
  x: number;
  y: number;
  z: number;
  thick?: number;
  color?: string;
  mat?: string;
}
interface WTMapPrefab {
  id: string;
  x: number;
  y: number;
  rot?: number;
}
interface WTMap {
  name: string;
  kind: 'waves' | 'dungeon' | 'devtest' | string;
  rows: string[];
  biomes?: string[];
  elev?: number[][];
  bridges?: WTMapBridge[];
  prefabs?: WTMapPrefab[];
  /** devtest only: random seed, seconds between waves, zombies per scripted wave (the last one repeats) */
  seed?: number;
  intermission?: number;
  waves?: number[];
  palette?: string;
  fx?: string;
  supplyAt?: [number, number];
  weather?: string;
  dayTime?: number;
  lights?: { x: number; y: number; c?: string }[];
  forts?: { kind: string; mat?: string; x: number; y: number; rot?: number; built?: boolean }[];
}
interface WTProblem {
  level: 'error' | 'warn';
  path: string;
  msg: string;
}

declare var WT_BUILD: string;
declare var WT_EDITS_KEY: string;
declare var WT_EDITS_FORMAT: string;
declare var WT_V: string;
declare var WT_DEFAULTS: WTData;
declare var WT_SCHEMA: any;
declare var WT_LEGEND: Record<string, string>;
declare var WT_MAPS_DEFAULT: Record<string, WTMap>;
declare var WT_ORIGINS_DEFAULT: any;
declare var WT_ANIMS_SAVED: Record<string, any>;
/** data/sounds.json */
declare var WT_SOUNDS_DEFAULT: { mix: Record<string, number>; sounds: Record<string, WTSound> };
/** data/skills.json */
interface WTSkillNode {
  /** Out of play, kept for later. */
  archived?: boolean;
  id: number;
  x: number;
  y: number;
  name: string;
  level: number;
  entry: string;
  key?: string;
  icon?: string;
  /** Owned from the start (the oath at the root). */
  free?: boolean;
}
interface WTSkillBoard {
  nodes: WTSkillNode[];
  links: { from: number; to: number }[];
  nextId?: number;
}
interface WTSkillClassDraft {
  className: string;
  tree: WTSkillBoard;
  skills: WTSkillBoard;
  notes: { levels: Record<string, string>; floors: Record<string, string> };
}
declare var WT_SKILLS_DEFAULT: {
  format: string;
  coordinates: string;
  links: string;
  floorZero: string;
  classes: Record<string, WTSkillClassDraft>;
};
interface WTSound {
  label: string;
  cat: string;
  bus: 'sfx' | 'ui' | 'ambience' | string;
  files: string[];
  volume: number;
  pitchVar: number;
  volVar: number;
  maxVoices: number;
  cooldown: number;
  priority: number;
  loop: boolean;
  /** Looping repo files only: length of one round, see WT_SND.loopSource() */
  loopSeconds?: number;
  positional: boolean;
  synth: any;
}
declare var WT_KEY: string;
declare var WT_MAPS_KEY: string;
declare var WT_ANIMS_KEY: string;
declare var WT_PREFABS_KEY: string;
declare var WT_PREFABS_DEFAULT: Record<string, WTPrefab>;
declare var WT_STORY_DEFAULT: any;
declare var WT_VILLAGE_DEFAULT: any;
declare var WT_CUTSCENES_DEFAULT: Record<string, any>;
declare var cutscene: any;
declare var cutscenePreviewMode: boolean;
declare function cutscenePreviewBootFromUrl(): boolean;
declare function cutscenePreviewOnKey(k: string): boolean;
declare function cutscenePreviewDrawEndCard(): void;
declare function cutsceneApplySavedOverrides(extra?: Record<string, any>): void;
declare function cutsceneTick(dt: number): boolean;
declare function cutsceneTrySkip(dt: number): void;
declare function cutsceneKey(k: string): boolean;
declare function cutsceneClick(): void;
declare function cutsceneCamera(): void;
declare function cutsceneLetterbox(ctx: CanvasRenderingContext2D): void;
declare function cutsceneDrawSkipHud(): void;
declare function cutsceneListWatched(): string[];
declare function cutsceneShouldPlayEvent(ev: any): boolean;
declare function playCutscene(id: string, onEnd: (() => void) | null, opts?: any): void;
declare function cutsceneFitScene(raw: any): any;
declare var cutEscT: number;
declare function cutsceneZoom(): number;
declare function cutsceneAmbientTick(dt: number): void;
declare function endCutscene(skipped: boolean): void;
declare function cutsceneMpSnap(): any;
declare function cutsceneMpApplySnap(snap: any): void;
declare function cutsceneMpOnMessage(peerId: string, msg: any): void;
declare function cutUI(): void;

declare var MP: any;
declare var WT_MP: any;
declare var WT_MP_TRANSPORT: any;
declare function processNetEdges(m: any): void;
declare function applyNetInToMember(m: any, dt: number): void;
declare function netInputDir(m: any): { x: number; y: number } | null;
declare function netCrouchHeld(m: any): boolean;
declare function netSprintHeld(m: any): boolean;
declare function netGuardHeld(m: any): boolean;
declare function hostNetTick(dt: number): void;
declare function guestNetSendInput(dt: number): void;
declare function guestInterpTick(dt: number): void;
declare function mpLeaveLobby(): void;
declare function mpLatchInputEdge(bit: number): void;
declare function mpAskSpend(kind: string, id: any): boolean;
declare function updateGamepad(dt: number): void;
declare function mpGuestControlledMember(): any | null;
declare function mpBindGuestCtrl(): boolean;
declare function mpBindHostCtrl(): boolean;
declare function mpGuestAnimTick(dt: number): void;
declare function mpMemberTakenByPeer(m: any): boolean;
declare function mpCosmeticAtk(m: any): any;
declare function mpRecordProjStop(p: any, reason: string, x: number, y: number, z: number): void;
declare function mpGuestSlotUiSync(slot: number): void;
declare function mpGuestRequestSlot(slot: number): void;
declare function mpOnDataChannelOpen(peerId: string): void;
declare function mpBeginGuestHello(): void;
declare function mpQueueGuestHello(): void;
declare function mpClassLabel(cid: string, subclass?: string): string;
declare function mpRefreshPlayers(): void;
declare function menuScreenMp(screen: string): void;
declare function drawMpConnHud(): void;
declare function drawMpChatHud(): void;
declare function mpChatCapturing(): boolean;
declare function mpChatKeydown(e: KeyboardEvent, k: string): boolean;
declare function mpChatOnWire(peerId: string, msg: { t?: string; text?: string; from?: string }): void;
declare function mpChatClose(flush?: boolean): void;
declare function mpChatSyncChrome(): void;
declare function mpChatApplyLayout(): void;
declare function mpChatForbiddenRects(): { x: number; y: number; w: number; h: number; id?: string; soft?: boolean }[];
declare function mpChatRectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  gap?: number
): boolean;
declare function mpChatLayoutAudit(): {
  chat: { x: number; y: number; w: number; h: number } | null;
  toggle: { x: number; y: number; w: number; h: number } | null;
  forbidden: { x: number; y: number; w: number; h: number; id?: string; soft?: boolean }[];
  open: boolean;
  touchOn: boolean;
};
declare const mpChat: { open: boolean; lines: unknown[] };

declare const mapPage: HTMLDialogElement;
declare const mapBar: () => void;
declare const freshWaveSeed: () => void;
declare const WAVE_MAP_OPTIONS: { id: string; label: string; blurb: string }[];
declare function waveMapsAvailable(): { id: string; label: string; blurb: string }[];
declare function loadWavesMapChoice(): string;
declare function saveWavesMapChoice(id: string): void;
declare function applyWavesMapChoice(id: string): void;
declare function setWaveMapFx(kind: string): void;
declare function applyAuthoredWaveScene(m: WTMap): void;
declare function waveMapTileColor(t: number, x: number, y: number): string;
declare function tickWaveMapFx(dt: number): void;
declare function drawWaveMapFx(x0: number, x1: number, y0: number, y1: number): void;
declare function CI(): any;
declare var waveSurge: { left: number; edge: number; t: number; bed: number; label: string } | null;
declare var lastSpawnEdge: number;
declare function resetIntensity(): void;
declare function intensityOnBeginWave(): void;
declare function intensityRangedDetonate(t: any, src: any, o: any): boolean;
declare function bomberFuseFlash(e: any): boolean;
declare function bomberKegSpark(e: any): boolean;
declare function waveKindSurge(): string;
declare function tickHordeSurge(dt: number): number;
declare function tryStartSurge(): void;
declare function drawSurgeBanner(): void;
declare function markFortBreachRepair(x: number, y: number, z?: number): void;
declare function noteWaveBreach(x: number, y: number, z?: number): void;
declare function resetPowderTrail(): void;
declare function powderTrailClearWave(): void;
declare function tickPowderTrail(dt: number): void;
declare function dropPowderPiece(e: any): void;
declare function ignitePowderAt(x: number, y: number, by: any): boolean;
declare function powderTrailRaceBack(e: any, by: any): void;
declare function powderTrailTouchesFire(x: number, y: number): void;
declare function dousePowderTrail(wx: number, wy: number, radius: number): number;
declare function drawPowderTrail(): void;
declare function drawPowderTrailBright(): void;
declare function queuePowderFlames(): void;
declare function powderTrailSnap(): any;
declare function applyPowderTrailSnap(s: any): void;
declare function powderTrailDangerAt(x: number, y: number, who: any): number;
declare function ensureBomberBid(e: any): number;
declare var powderPieces: any[];
declare function gunpowderBlastFx(x: number, y: number, z: number, radius: number): void;
declare function drawWaveBreaches(): void;
declare function drawWaveLastHighlights(): void;
declare function waveLastCap(total: number): number;
declare function waveLastGroupActive(w: number, total: number, own: boolean): boolean;
declare function waveLastCanvasState(): {
  world: { gco: string; alpha: number; blur: number } | null;
  ui: { gco: string; alpha: number; blur: number } | null;
  active: string;
};
declare function enemyWaveLastMarked(e: any): boolean;
declare function breachDangerNear(f: any): boolean;
declare function fortBreachScore(f: any): number;
declare function knightSkillUnlock(m: any, key: string): void;
declare function hasKnightSkill(m: any, id: string): boolean;
declare function knightSkillData(m: any): any;
declare function rangerSkillUnlock(m: any, key: string): void;
declare function hasRangerSkill(m: any, id: string): boolean;
declare function rangerShortbow(m: any): boolean;
declare function rangerUsesArrowRain(m: any): boolean;
declare function rangerApplyPin(m: any, t: any): void;
declare function rangerSafeHop(m: any, dx: number, dy: number): boolean;
declare function rangerExecutionResists(e: any): boolean;
declare function rangerTryArrowRain(m: any): boolean;
declare function tickRangerSkills(m: any, dt: number): void;
declare function tickRangerWorld(dt: number): void;
declare function rangerWeakPointMul(att: any, t: any): number;
declare function rangerPinDamageMul(t: any): number;
declare function rangerTryPerfectDodge(m: any, incoming: number): number;
declare function rangerDrawMoveMul(m: any): number;
declare function rangerDrawDamageMul(m: any, bowMetrics: any): number;
declare function rangerConsumeInstantShot(m: any): boolean;
declare function rangerPierceBonus(m: any, bowMetrics: any): number;
declare function rangerExpandBowShot(m: any, shot: any, angle: number): any[];
declare function rangerOnProjectileHit(p: any, t: any, dealt: number): void;
declare function rangerHeartseekerOnHit(p: any, t: any): void;
declare function rangerOnSlideStart(m: any): void;
declare function rangerKickOff(m: any): boolean;
declare function rangerTryStartHeartseeker(m: any): boolean;
declare function rangerSkillData(m: any): any;
declare function aiRangerTree(m: any): void;
declare function pressAbilityKey(m: any): boolean;
declare function triggerPathAbility(m: any): boolean;
declare function knightCoverMul(def: any, src: any): number;
declare function knightTryLastStand(m: any, dmg: number): number;
declare function knightRechargeLastStand(reason: string): void;
declare function knightReflectProjectile(def: any, p: any): any;
declare function tickKnightSkills(m: any, dt: number): void;
declare function knightParryShock(def: any): void;
declare function knightFlurryParryExtend(m: any): void;
declare function knightFlurryCfg(): {
  hits: number;
  duration: number;
  interval: number;
  damageMul: number;
  cooldown: number;
  parryExtend: number;
  parryHits: number;
};
declare function knightHasRiposteUpgrade(m: any): boolean;
declare function knightHasExecution(m: any): boolean;
declare function knightFinisherArc(m: any, a: any): any;
declare function startWheelStrike(m: any): boolean;
declare function updateWheelStrike(m: any, dt: number): void;
declare function markRiposte(def: any, att: any): void;
declare function consumeRiposte(m: any): void;
declare function exposeArmoredBack(e: any, toward: any): void;
declare function intensityMoveMul(m: any): number;
declare function gainAggression(m: any, finisher: boolean): void;
declare function isGalvanianKnight(m: any): boolean;
declare function executionResists(e: any): boolean;
declare function canKnightExecute(m: any, e: any): boolean;
declare function knightExecPick(m: any): any;
declare function triggerKnightExecution(m: any): boolean;
declare function updateKnightExecution(m: any, dt: number): void;
declare function endKnightExecution(m: any): void;
declare function drawKnightExecutionPrompts(): void;
declare function drawKnightHiltGrip(o: any, handZ: number, side: number, pass: string): void;
declare function tickIntensity(dt: number): void;
declare function drawAggressionMeter(): void;
declare function drawRiposteWindowCue(): void;
declare function knightRiposteOpen(m: any): boolean;
declare function tickRiposteWindows(dt: number): void;
declare function applyKnightRiposteSwing(m: any, a: any): boolean;
declare function mpRiposteAtkFlags(a: any): number;
declare function mpApplyRiposteAtkFlags(m: any, a: any, flags: number): void;
declare function intensitySnapExtra(): any;
declare function applyIntensitySnap(x: any): void;
declare function detonateBomberKeg(e: any, by: any): void;
declare function blastDangerAt(x: number, y: number, who?: any): number;
declare function aiDodgeBlasts(m: any, sp: number, dt: number): boolean;
declare function foesAround(m: any, radius: number): number;
declare function foePriority(m: any, e: any): number;
declare function keepFoe(m: any, best: any, bd: number, kept: number, maxD: number, better?: number): any;
declare function targetOf(m: any): string;
declare function targetPick(m: any): any;
declare function pickedFoe(m: any, maxD: number, pick: any, fits: (e: any) => boolean): any;
declare function aiFaceBegin(m: any): number;
declare function aiFaceEnd(m: any, from: number, dt: number): void;
declare function aiStride(m: any, x0: number, y0: number, dt: number): void;
declare function armoredFlankOpen(e: any, m: any): boolean;
declare function smiteWorthy(e: any): boolean;
declare function aiCleric(m: any, sp: number, dt: number, foe: any, allow: any, held: boolean): boolean;

declare function openCodex(opts?: any): void;
declare function closeCodex(): void;
declare function codexIsOpen(): boolean;
declare function drawCodexSkillCard(m: any, box: any, row: any): number;
declare function attackForSkill(row: any): any;
declare function cycleCodexPreset(dir: number): void;
declare function cycleCodexPowerMode(dir: number): void;
declare function codexDummyDpsLine(entry: any, level: number): string;
declare function codexPreviewTierLevel(tier: number): number;
declare function codexPreviewTierForLevel(level: number): number;
declare function codexModeLabel(): string;
declare function weaponLevels(): number[];
declare function setCodexPreset(id: string): void;
declare var codexPreset: string;
declare function codexPreviewOpen(entry: any): void;
declare function codexPreviewClose(): void;
declare function codexPreviewOn(): boolean;
declare function codexPreviewTimeScale(): number | null;
declare function codexPreviewTick(dt: number): void;
declare function drawCodexPreview(): void;
declare function skillCardBeginHold(): boolean;
declare function skillCardEndHold(): boolean;
declare var AttackMath: any;
declare var ATTACK_CLASSES_OFF: string[];
declare var ATTACK_CLASS_EXTRA: any;
declare var ATTACK_LEGEND: Record<string, string>;
declare var ATTACK_DATA_FORMAT: string;
declare function attackMathFrom(D: any, opts?: any): any;
declare function packAttackData(full: any): any;
declare function expandAttackData(packed: any): any;
declare function adoptAttackData(raw: any): any;
declare function formatPackedAttackData(packed: any): string;
interface Window {
  __game: any;
  WT_DEV: any;
  WT_ATTACK_DATA: any;
}
interface Performance {
  /** Chrome only */
  memory?: { usedJSHeapSize: number };
}
declare function waveMapNow(): any;
declare function waveLanes(): { name: string; spots: [number, number][]; drop?: number }[];
declare function pickWaveLane(n: number): number;
declare function attractCamera(): void;
declare function attractFrame(dt: number): void;
declare function buildDeepWater(m: any): void;
declare function clearDeepWater(): void;
declare function deepTile(i: number): boolean;
declare let ropePosts: any[];
declare function drawRopePost(post: any): void;
declare function ropeStops(o: any, x0: number, y0: number, x1: number, y1: number): boolean;
declare const ropeRim: Set<number>;
declare const ropeBars: Map<number, number>;
declare function ropeSlide(o: any, dx: number, dy: number): number[] | null;
declare function openDeep(x: number, y: number): boolean;
declare function inDeep(o: any): boolean;
declare function shunsDeep(o: any, x: number, y: number): boolean;
declare function tickDeepWater(m: any, dt: number): void;
declare function driftDowned(m: any, dt: number): void;
declare function fallFromShip(e: any, dt: number): boolean;
declare function drawRopeRail(dk: any, near: boolean): void;
declare function drawRopeDeck(dk: any): void;
declare function standSolids(S: any, rects: any[], z: number): void;

declare function allClassPerkIds(): string[];
declare function traitAdd(m: any, key: string): number;
declare function traitSafeStaRegenMul(m: any): number;
declare function engineerFortArmor(m: any): number;
declare function traitOnEnemyKill(killer: any, victim: any): void;
declare function traitOnHeal(healer: any, patient: any, hp: number): void;
declare function traitNoteSpellCast(m: any, spellId: string): void;
declare function traitCastWindupMul(m: any): number;
declare function traitHealManaMul(healer: any, patient: any, baseCost: number): number;
declare function traitExposeFortShot(att: any, opts: any): boolean;

/** A picture that may be copied onto a shared sheet (js/12-actors.js), and where it is there. */
interface HTMLCanvasElement {
  keep?: boolean;
  at?: { c: HTMLCanvasElement; x: number; y: number; gen: number } | null;
}
interface CanvasImageSource {
  keep?: boolean;
  at?: { c: HTMLCanvasElement; x: number; y: number; gen: number } | null;
}
