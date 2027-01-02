--!strict
-- What the rules pass around: party members, zombies and what is under way, with a few sums everyone needs.
local Field = require("./Field")
local Numbers = require("./data/Numbers")
local Swing = require("./Swing")

export type Spells = { [string]: boolean }
-- What a companion's level and skills give, worked out by the web game for each level.
export type Stats = {
	hp: number,
	stamina: number,
	mana: number,
	speed: number,
	armor: number,
	crouchArmor: number?,
	crouchSpeed: number?,
	damage: number, -- this and the rest are shares on top, unless noted
	haste: number,
	windup: number, -- share taken off
	blockCost: number, -- share taken off
	manaRegen: number, -- times
	manaCost: number, -- times
	staminaRegen: number, -- points
	parryStun: number, -- seconds
	parryWindow: number?,
	sprintSave: number?,
	execute: number,
	hpOnKill: number,
	staOnKill: number,
	spells: Spells,
}
export type Kit = {
	name: string,
	size: number,
	distance: string, -- close, mid or far
	melee: boolean,
	blockCost: number,
	swingCost: number,
	reach: number,
	charge: number, -- damage of the Shoulder Charge
	hpPerLevel: number,
	staminaPerLevel: number,
	manaPerLevel: number,
	bandages: number,
	potions: number,
	levels: { Stats },
	combo: Swing.Combo,
}
-- What a companion is up to.
export type Mind = {
	class: string, -- mage, cleric or barbarian
	think: number, -- seconds until the next swing, spell and bandage
	cast: number,
	item: number,
	potions: number,
	foe: Zombie?,
	foeAt: number,
	guessFor: Zombie?, -- whose blow the guard is set for
	dodge: { angle: number, till: number }?,
	patient: Member?,
	lifting: Member?,
	prayer: number, -- how far into a Healing Prayer
	cooldowns: { [string]: number },
	stream: { at: { x: number, y: number, hp: number? }, left: number, tick: number }?,
	dash: { x: number, y: number, left: number, hit: { [Zombie]: boolean }, far: number? }?,
	rage: number,
	rageLeft: number,
	forward: number, -- tiles this step of the combo goes
	sideways: number,
	covered: number,
	pushX: number,
	pushY: number,
	paceX: number?,
	paceY: number?,
	dodgedAt: number?,
}
export type Member = {
	id: number,
	x: number,
	y: number,
	face: number,
	hp: number,
	maxHp: number,
	stamina: number,
	maxStamina: number,
	level: number,
	xp: number,
	swing: Swing.Swing,
	hit: { [Zombie]: boolean },
	struck: number, -- zombies this cut has gone through
	refunded: number, -- stamina its kills have given back
	aimed: number, -- slot of the zombie the cut was aimed at
	pressing: boolean, -- the attack button is down
	nextFace: number, -- where the player last pointed, for the swing after this one
	nextAimed: number,
	guard: boolean, -- the block button
	blocking: boolean,
	side: number, -- which way the guard is held: 0 left, 1 right, 2 over, 3 low
	parry: number, -- seconds left in which a block parries
	sprinting: boolean,
	sprintHeld: boolean?,
	airT: number?,
	lastSp: number?,
	coyoteT: number?,
	jumpBufT: number?,
	vx: number?,
	vy: number?,
	z: number?, -- web blocks (js/11-update.js m.z); Field.height is half-steps
	vz: number?,
	inputSeq: number?, -- last numbered client input this body processed (not merely queued)
	moveQueue: { any }?, -- unprocessed move samples; Game.step takes one per tick
	moveInbox: number?, -- samples processed this sim step (at most one)
	aimTime: number?,
	aimBlend: number?, -- musket/crossbow pose 0 low-ready → 1 shouldered (js/07-combat.js)
	firedAt: number?, -- sim clock of the last shot, for recoil (js/13-anim.js)
	helping: boolean,
	stun: number,
	hurt: number,
	slow: number,
	rest: number, -- a pause before stamina returns
	riposte: number, -- after a block or parry, how long a swing at that zombie is nearly instant
	riposteOn: Zombie?,
	knightRip: any?, -- web atk.knightRip: combatIntensity.knightRiposte while this swing is the counter
	knightExec: any?, -- web m.knightExec: sword.knightExecution finisher in progress
	follow: number, -- the same after any hit, from level 5
	fury: number, -- fills with kills, and then bursts
	burst: number,
	infection: number,
	sick: number,
	bandages: number,
	potions: number,
	weapon: string?, -- equipped gamble or start weapon (alias of eq.weapon)
	pack: { string }, -- derived from inv, plus overflow
	packTurn: number, -- cycles wieldable satchel entries on I / pack button
	inv: { { id: string, x: number, y: number, rot: number } }?,
	eq: { weapon: string?, secondary: string?, offhand: string?, body: string? }?,
	gw: number?,
	gh: number?,
	held: { id: string, rot: number }?,
	gender: string?,
	hair: string?,
	looks: string?,
	paceX: number?,
	paceY: number?,
	dodgedAt: number?,
	down: number, -- seconds left to be helped up, 0 while standing
	help: number, -- how far someone has helped them up, 0 to 1
	dead: boolean,
	kills: number,
	damage: number,
	knocks: number,
	revives: number,
	-- catch-up XP: did damage, healed or revived this round, and seconds of it here
	acted: boolean,
	seen: number,
	size: number,
	heading: number, -- the way they last walked
	lastX: number,
	lastY: number,
	kit: Kit?, -- what a companion is and does; nothing for a player's Knight
	stats: Stats, -- what the level and the skills of a companion add
	burn: number, -- seconds left on fire
	burnTick: number,
	mana: number,
	maxMana: number,
	mind: Mind?,
	auto: boolean, -- knight AI while you control someone else
	wantCrouch: boolean, -- crouch key held (C / touch / gamepad B)
	crouch: boolean,
	slide: number,
	slideCd: number,
	rts: { post: string, fire: string, dist: string, target: string?, allowed: { [string]: boolean } }?,
	task: any?,
	holdAt: { x: number, y: number }?,
	held: boolean,
	way: any?,
	orderTrail: { tx: number, ty: number, flow: Field.Flow, at: number }?,
	spellPick: number, -- index in a caster's known attack spells
	slots: { string? }?,
	spell: string?,
	points: number?,
	ranks: { [string]: number }?,
	treePts: number?,
	tree: { [string]: number }?,
	treeStats: { [string]: number }?,
	steerX: number?,
	steerY: number?,
	reload: number?, -- seconds left spanning a crossbow
	xb: any?, -- player pull-and-bolt load (js/27-crossbow.js); AI keeps the timer
	aiming: boolean?,
	pushX: number?,
	pushY: number?,
	glideCovered: number?,
	glideFwd: number?, -- tiles this combo step carries (web aimSwing fwd)
	glideSide: number?,
	anchorX: number?,
	anchorY: number?,
	sliding: boolean,
	slideT: number,
	slideSp: number,
	slideGrace: number,
	hopSp: number,
	torch: boolean?, -- visible torch (js/03-party.js torchLit)
	lamp: boolean?, -- L toggle (js/03-party.js setLamp); mages keep a ball of light
	healOn: Member?,
	fatigueAt: { x: number, y: number }?,
	prayerHold: boolean?,
	bowDraw: number?,
	bowDrawing: boolean?,
	tunes: { [string]: any }?,
	instrument: number?,
	playing: boolean?,
	markOn: Zombie?,
	markLeft: number?,
	quickNockT: number?,
	subclass: string?,
	loads: any?,
	runes: any?,
}
export type Kind = typeof(Numbers.zombie)
export type Zombie = {
	slot: number,
	name: string,
	kind: Kind,
	look: number, -- 0 and 1 are clothes, 2 a runner, 3 a bomber, 4 armored
	x: number,
	y: number,
	face: number,
	hp: number,
	maxHp: number,
	level: number,
	bite: number,
	state: string, -- chase, wind, recover, stun
	side: number, -- where its blow comes from
	t: number,
	stun: number,
	flinchReady: number?, -- web e.flinchReady: next time a light hit can put it off a wind-up
	dazed: number, -- cannot start a blow
	slow: number,
	hurt: number,
	pushX: number,
	pushY: number,
	target: Member?,
	lastBy: Member?,
	burn: number, -- seconds left on fire
	burnTick: number,
	stillX: number,
	stillY: number,
	still: number,
	strayX: number?,
	strayY: number?,
	stillT: number?,
	lonely: number,
	lodPh: number?,
	lodDt: number?,
	carry: boolean?, -- skipped forward from an earlier wave; does not count toward clearing the current wave
	carryWave: number?,
	carryTotal: number?,
	tf: any,
	tfCommit: number,
	chokeT: number,
	stuck: boolean,
	stuckT: number,
	drop: any?,
	z: number?,
	markT: number?,
	aggro: boolean?, -- web spawnZombieEdge; wave zombies chase without this, companions read it
}
export type Fuse = { x: number, y: number, t: number, by: Member?, bite: number, level: number }
export type Shot = {
	id: number,
	spell: string,
	x: number,
	y: number,
	goX: number, -- tiles a second
	goY: number,
	left: number, -- seconds
	size: number,
	by: Member,
	pierce: number?,
	hurt: number?,
	seen: { [number]: boolean }?,
	heavy: boolean?,
	-- js/05-physics.js aimProjectile3D / applyAim3D (hits and misses).
	aim3d: boolean?,
	z: number?,
	z0: number?,
	tz: number?,
	aimDist: number?,
	arc: number?,
	traveled: number?,
	px: number?,
	py: number?,
	pz: number?,
}
type Spot = { x: number, y: number }
-- How a blow lands: "swing", "blow" (anything else that shoves), "tick" (too light to stop a zombie) or "burn".
export type How = "swing" | "blow" | "tick" | "burn"
-- A tile on fire.
export type Flame = {
	x: number,
	y: number,
	light: boolean, -- small, and leaves no mark
	left: number,
	life: number,
	spread: number, -- seconds until it may spread
	boost: number,
	rank: number, -- how hot, 1 to 4
	by: Member,
}
-- The parts of a run that companions and spells look at.
export type Run = {
	members: { Member },
	zombies: { Zombie },
	mode: string?,
	wave: number?,
	fuses: { Fuse },
	shots: { Shot },
	shotId: number,
	news: { { any } },
	clock: number,
	fires: { tiles: { [number]: Flame }, burnt: { [number]: boolean }, count: number, tick: number },
	trails: { [Member]: { flow: Field.Flow, at: number } }, -- ways to the players
	-- who each player is holding (`~`): user id → member id. Companions form up on that body, as `ctrl` does on the web.
	pilots: { [number]: number }?,
	guns: { any }?,
}
-- What they need done by the rules in Game.
export type Rules = {
	hit: (run: any, by: Member, z: Zombie, damage: number, push: number, from: Spot, how: How) -> (),
	heal: (run: any, by: Member, to: Member, amount: number) -> number,
	swing: (run: any, m: Member, face: number, held: boolean) -> (),
	scorch: (run: any, m: Member, damage: number, by: Member?) -> (),
	cost: (m: Member, points: number) -> number,
}

local Common = {}

-- The turn from one angle to another, from -pi to pi.
function Common.turn(a: number, b: number): number
	return (b - a + math.pi) % (2 * math.pi) - math.pi
end
function Common.apart(a: Spot, b: Spot): number
	return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end
function Common.standing(m: Member): boolean
	return m.hp > 0 and not m.dead
end
-- Whether an armored zombie's plate is between it and whatever comes from there.
function Common.plated(z: Zombie, from: Spot): boolean
	return z.name == "armored"
		and z.stun <= 0
		and math.cos(math.atan2(from.y - z.y, from.x - z.x) - z.face)
			> math.cos(math.rad(Numbers.waves.armored.plateDegrees) / 2)
end

return Common
