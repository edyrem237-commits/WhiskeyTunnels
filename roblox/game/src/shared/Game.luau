--!strict
--!native
--!optimize 2
-- The rules: waves, zombies, sword, guard, infection, falling and getting up, as in the web game. Only the server runs it.
-- It knows nothing of Roblox: the server script tells it where players stand and what they press, and passes on what it
-- puts in `news`.
local Config = require("./Config")
local Field = require("./Field")
local Numbers = require("./data/Numbers")
local Swing = require("./Swing")
local Waves = require("./Waves")

local TAU = 2 * math.pi
local W, Scale, Hot = Numbers.waves, Numbers.scaling, Numbers.intensity
local Knight, Guard, Down, Infection = Numbers.knight, Numbers.guard, Numbers.down, W.infection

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
	helping: boolean,
	stun: number,
	hurt: number,
	slow: number,
	rest: number, -- a pause before stamina returns
	riposte: number, -- after a block or parry, how long a swing at that zombie is nearly instant
	riposteOn: Zombie?,
	follow: number, -- the same after any hit, from level 5
	fury: number, -- fills with kills, and then bursts
	burst: number,
	infection: number,
	sick: number,
	bandages: number,
	down: number, -- seconds left to be helped up, 0 while standing
	help: number, -- how far someone has helped them up, 0 to 1
	dead: boolean,
	kills: number,
	damage: number,
	knocks: number,
	revives: number,
}
type Kind = typeof(Numbers.zombie)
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
	dazed: number, -- cannot start a blow
	slow: number,
	hurt: number,
	pushX: number,
	pushY: number,
	target: Member?,
	lastBy: Member?,
	stillX: number,
	stillY: number,
	still: number,
	lonely: number,
}
type Fuse = { x: number, y: number, t: number, by: Member?, bite: number, level: number }

local Game = {}
Game.__index = Game

function Game.new()
	return setmetatable({
		members = {} :: { Member },
		zombies = {} :: { Zombie },
		free = {} :: { number }, -- slots nobody uses, longest unused first
		slots = 0,
		wave = 0,
		phase = "rest", -- rest, fight, lost
		timer = W.intermission :: number,
		toCome = 0,
		total = 0,
		owed = 0,
		feature = nil :: string?,
		surges = {} :: { number }, -- shares of the wave after which a rush comes
		rush = nil :: { left: number, t: number }?,
		fuses = {} :: { Fuse }, -- dead bombers about to go up
		news = {} :: { { any } },
		flow = nil :: Field.Flow?,
		flowAge = 1,
		strayAge = 0,
		clock = 0,
	}, Game)
end
export type Game = typeof(Game.new())

local function turn(a: number, b: number): number
	return (b - a + math.pi) % TAU - math.pi
end
local function apart(a: { x: number, y: number }, b: { x: number, y: number }): number
	return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end
local function standing(m: Member): boolean
	return m.hp > 0 and not m.dead
end
local function countStanding(self: Game): number
	local n = 0
	for _, m in self.members do
		n += if standing(m) then 1 else 0
	end
	return n
end

---------- strength ----------
local function lead(self: Game): number
	local n = 1
	for _, m in self.members do
		if not m.dead then
			n = math.max(n, m.level)
		end
	end
	return n
end
-- Nobody trails the best of the party by more than a level, nor by a power tier.
local function fightLevel(self: Game, m: Member): number
	local best = lead(self)
	return math.max(m.level, best - Scale.lag, Numbers.tiers.from[Waves.tier(best)])
end
-- A stored number as it is shown, for someone of that level.
local function shown(v: number, level: number): number
	return math.max(1, math.round(v * Scale.base * Waves.power(level)))
end
-- What levels gave in stamina makes more swings, so a swing does not cost more of it.
local function costOf(m: Member, points: number): number
	return points * m.maxStamina / Scale.reference * (1 - Knight.staminaPerLevel * (m.level - 1) / m.maxStamina)
end

---------- players ----------
local function setLevel(m: Member, level: number)
	m.maxHp += Knight.hpPerLevel * (level - m.level)
	m.maxStamina += Knight.staminaPerLevel * (level - m.level)
	m.level, m.hp, m.stamina = level, m.maxHp, m.maxStamina
end
local function fresh(m: Member)
	m.level, m.xp = 1, 0
	m.maxHp, m.maxStamina = Knight.hp, Knight.stamina
	m.hp, m.stamina = m.maxHp, m.maxStamina
	m.stun, m.hurt, m.slow, m.rest, m.down, m.help, m.dead = 0, 0, 0, 0, 0, 0, false
	m.riposte, m.riposteOn, m.follow, m.fury, m.burst = 0, nil, 0, 0, 0
	m.infection, m.sick, m.bandages = 0, 0, Numbers.bandage.count
	m.kills, m.damage, m.knocks, m.revives = 0, 0, 0, 0
	m.blocking = false
	m.swing:stop()
end

function Game.join(self: Game, id: number): Member
	local m: Member = {
		id = id, x = Field.size / 2 + 0.5, y = Field.size / 2 + 0.5, face = 0,
		hp = 0, maxHp = 0, stamina = 0, maxStamina = 0, level = 1, xp = 0,
		swing = Swing.new(), hit = {}, struck = 0, refunded = 0, aimed = 0,
		pressing = false, nextFace = 0, nextAimed = 0,
		guard = false, blocking = false, side = 1, parry = 0, sprinting = false, helping = false,
		stun = 0, hurt = 0, slow = 0, rest = 0, riposte = 0, riposteOn = nil, follow = 0, fury = 0, burst = 0,
		infection = 0, sick = 0, bandages = 0, down = 0, help = 0, dead = false,
		kills = 0, damage = 0, knocks = 0, revives = 0,
	}
	fresh(m)
	-- whoever joins a run under way starts at the level of the others
	local level = lead(self)
	table.insert(self.members, m)
	setLevel(m, level)
	return m
end

function Game.leave(self: Game, id: number)
	for i, m in self.members do
		if m.id == id then
			table.remove(self.members, i)
			break
		end
	end
	for _, z in self.zombies do
		z.target, z.lastBy = nil, nil
	end
	for _, f in self.fuses do
		f.by = nil
	end
	-- an empty server starts over
	if #self.members == 0 then
		self:restart()
	end
end

local function pay(m: Member, cost: number, pause: number): boolean
	if m.stamina < cost then
		return false
	end
	m.stamina -= cost
	m.rest = math.max(m.rest, pause)
	return true
end

-- How much of its wind-up the next swing keeps, given what happened just before.
local function quickness(m: Member): number
	local at = m.riposteOn
	if m.riposte > 0 and at and at.hp > 0 and at.stun > 0 then
		m.riposte, m.riposteOn, m.follow = 0, nil, 0
		return Hot.riposteWindup
	end
	local follow = m.follow > 0
	m.follow = 0
	return if follow then Numbers.levels.followWindup else 1
end

local function beginSwing(self: Game, m: Member, face: number, held: boolean)
	local share = m.stamina / m.maxStamina
	if not pay(m, costOf(m, Knight.swingCost), 0.7) then
		table.insert(self.news, { "winded", m.id })
		return
	end
	m.swing:begin(face, held, share, quickness(m))
	m.face = face
	m.hit, m.struck, m.refunded = {}, 0, 0
	table.insert(self.news, { "swing", m.id, m.swing.n, face })
end

-- The button goes down. The swing waits at the end of its wind-up until it is let go.
function Game.attack(self: Game, m: Member, face: number, aimed: number)
	if not standing(m) or m.stun > 0 or m.guard then
		return
	end
	m.pressing, m.nextFace, m.nextAimed = true, face, aimed
	if m.swing.n > 0 then
		m.swing.queued = true
	else
		m.aimed = aimed
		beginSwing(self, m, face, true)
	end
end
-- The button is let go, or a queued swing begins: this is where it goes.
function Game.strike(_self: Game, m: Member, face: number, aimed: number)
	m.pressing, m.nextFace, m.nextAimed = false, face, aimed
	m.swing.held = false
	if m.swing.n > 0 and m.swing:through() < 0.2 then
		m.swing.face, m.face, m.aimed = face, face, aimed
	end
end

function Game.block(_self: Game, m: Member, on: boolean, side: number)
	if on and not m.guard then
		m.parry = Guard.parry
	end
	m.guard, m.side = on, side
end

function Game.jump(_self: Game, m: Member)
	if standing(m) then
		pay(m, costOf(m, Numbers.jump.cost), Numbers.jump.delay)
	end
end

function Game.bandage(self: Game, m: Member)
	if not standing(m) or m.bandages <= 0 or (m.hp >= m.maxHp and m.infection <= 0) then
		return
	end
	m.bandages -= 1
	m.hp = math.min(m.maxHp, m.hp + Numbers.bandage.heal)
	m.infection = math.max(0, m.infection - Infection.itemPush)
	table.insert(self.news, { "bandage", m.id })
end

local function addXp(self: Game, m: Member, amount: number)
	if m.dead or m.level >= W.tiers.endless.maxLevel then
		return
	end
	m.xp += amount
	while m.level < W.tiers.endless.maxLevel and m.xp >= Waves.xpNeed(m.level) do
		m.xp -= Waves.xpNeed(m.level)
		local fallen = m.hp <= 0
		setLevel(m, m.level + 1)
		if fallen then
			m.hp = 0
		end
		table.insert(self.news, { "level", m.id, m.level })
	end
end

---------- blows on zombies ----------
local function remove(self: Game, z: Zombie)
	z.hp = 0
	local at = table.find(self.zombies, z)
	if at then
		self.zombies[at] = self.zombies[#self.zombies]
		self.zombies[#self.zombies] = nil
		table.insert(self.free, z.slot)
	end
end

local function gainFury(self: Game, m: Member, amount: number)
	m.fury = math.min(1, m.fury + amount)
	if m.fury >= 1 and m.burst <= 0 then
		m.fury, m.burst = 0, Hot.burstSeconds
		m.stamina = math.min(m.maxStamina, m.stamina + m.maxStamina * Hot.burstSta)
		table.insert(self.news, { "fury", m.id })
	end
end

-- What a dead zombie leaves: XP for the killer, a little for the others, and a bomber's keg.
local function killed(self: Game, z: Zombie, away: number, damage: number)
	table.insert(self.news, { "die", z.slot, damage, away, if z.lastBy then z.lastBy.id else 0 })
	remove(self, z)
	local by = z.lastBy
	if by then
		by.kills += 1
	end
	if z.name == "bomber" then
		table.insert(self.fuses, { x = z.x, y = z.y, t = W.bomber.deathFuse, by = by, bite = z.bite, level = z.level })
	end
	local n = math.max(1, countStanding(self))
	local xp = Waves.xp(self.wave) / math.max(1, self.total) * n / (1 + Numbers.levels.share * (n - 1))
	for _, m in self.members do
		if standing(m) then
			addXp(self, m, if m == by then xp else xp * Numbers.levels.share)
		end
	end
end

local function hitZombie(self: Game, m: Member, z: Zombie, damage: number, push: number)
	damage *= Waves.power(fightLevel(self, m)) / Waves.power(z.level)
	local away = math.atan2(z.y - m.y, z.x - m.x)
	local last = m.swing.n == #Numbers.combo.steps
	local plated = z.name == "armored"
		and z.stun <= 0
		and math.cos(away + math.pi - z.face) > math.cos(math.rad(W.armored.plateDegrees) / 2)
	if plated then
		damage *= W.armored.plate
	end
	damage = math.round(damage)
	if damage <= 0 then
		return
	end
	m.damage += shown(math.min(damage, z.hp), z.level)
	z.hp -= damage
	z.lastBy = m
	if z.name == "armored" then
		push *= 0.4
	end
	z.pushX += math.cos(away) * push
	z.pushY += math.sin(away) * push
	if z.hp > 0 then
		z.hurt = 0.2
		if z.name == "armored" and (last or m.swing.quick == Hot.riposteWindup) then
			-- a heavy blow spins it round and opens its back
			z.face = away
			z.stun = math.max(z.stun, 0.15)
		end
		if damage >= W.zombieHit.minDamage then
			z.dazed = math.max(z.dazed, W.zombieHit.strikeStunSeconds)
			z.slow = math.max(z.slow, W.zombieHit.slowSeconds)
			if z.state == "wind" or z.state == "recover" then
				z.state, z.t = "chase", 0
			end
		end
		table.insert(self.news, { "hit", z.slot, shown(damage, z.level), m.id, plated })
		return
	end
	local cost = costOf(m, Knight.swingCost)
	local back = math.min(cost - m.refunded, cost * Scale.refund)
	if back > 0 then
		m.refunded += back
		m.stamina = math.min(m.maxStamina, m.stamina + back)
	end
	gainFury(self, m, if last then Hot.finisherGain else Hot.killGain)
	killed(self, z, away, shown(damage, z.level))
end

type Struck = { z: Zombie, d: number }
local function cut(self: Game, m: Member)
	local step = m.swing:step()
	local u = m.swing:through()
	if not step or u <= 0 or u < step.land or u >= 1 then
		return
	end
	local struck: { Struck } = {}
	for _, z in self.zombies do
		local dx, dy = z.x - m.x, z.y - m.y
		local d = math.sqrt(dx * dx + dy * dy)
		if d - z.kind.size <= step.reach and not m.hit[z] then
			if math.abs(turn(m.swing.face, math.atan2(dy, dx))) <= step.arc then
				-- the one it was aimed at takes the full blow, then the nearest
				table.insert(struck, { z = z, d = if z.slot == m.aimed then -1 else d })
			end
		end
	end
	table.sort(struck, function(a: Struck, b: Struck)
		return a.d < b.d
	end)
	local knock = Numbers.tiers.knockback[Waves.tier(fightLevel(self, m))]
	for _, s in struck do
		m.hit[s.z] = true
		local share = math.max(Numbers.pierce.min, Numbers.pierce.keep ^ m.struck)
		m.struck += 1
		hitZombie(self, m, s.z, step.damage * m.swing.vigor * share, step.knockback * knock)
		m.swing:hit()
	end
end

---------- blows on players ----------
local function lose(self: Game)
	self.phase, self.timer = "lost", Config.overSeconds
	for _, m in self.members do
		m.down, m.dead = 0, true
	end
	table.insert(self.news, { "lost", self.wave })
end

local spawnAt: (self: Game, name: string, x: number, y: number) -> ()

local function die(self: Game, m: Member)
	m.down, m.dead = 0, true
	table.insert(self.news, { "dead", m.id })
	if countStanding(self) == 0 then
		lose(self)
	elseif m.infection >= 1 then
		-- the fully infected get up again on the other side
		spawnAt(self, "runner", m.x, m.y)
		table.insert(self.news, { "turned", m.id })
	end
end

-- `power` is the attacker's level gap and bite; `from` is where it came from, and nothing for an illness.
local function hurtMember(self: Game, m: Member, damage: number, from: { x: number, y: number }?, push: number)
	damage = math.round(damage * (1 - Knight.armor))
	if damage <= 0 or not standing(m) then
		return
	end
	m.hp -= damage
	m.hurt = 0.2
	local hard = false
	local away = 0
	if from then
		away = math.atan2(m.y - from.y, m.x - from.x)
		-- a hit worth a good share of your health throws you back; a light one hardly moves you
		if damage > m.maxHp * Numbers.recoil.share then
			push, hard = math.max(push, Numbers.recoil.push), true
		elseif push <= 3 then
			push = math.min(push, Numbers.recoil.lightPush)
		end
	end
	table.insert(self.news, { "hurt", m.id, shown(damage, fightLevel(self, m)), away, push, hard })
	if m.hp > 0 then
		return
	end
	m.hp, m.blocking, m.guard, m.sprinting = 0, false, false, false
	m.stun, m.slow = 0, 0
	m.swing:stop()
	if countStanding(self) == 0 then
		die(self, m)
	else
		m.knocks += 1
		m.down, m.help = Down.time, 0
		table.insert(self.news, { "fall", m.id })
	end
end

local function gapOn(self: Game, level: number, bite: number, m: Member): number
	return math.max(Scale.weakest, bite * Waves.power(level) / Waves.power(fightLevel(self, m)))
end

local function stagger(z: Zombie, seconds: number)
	z.stun = math.max(z.stun, seconds)
	z.state, z.t = "stun", z.stun
end

local function bite(self: Game, z: Zombie, m: Member)
	local damage = z.kind.damage
	local gap = gapOn(self, z.level, z.bite, m)
	local push = 3
	if m.blocking and m.stun <= 0 then
		local right = m.side == z.side
		local cost, had = damage * gap * Guard.cost * Knight.blockCost, m.stamina
		m.stamina = math.max(0, had - cost)
		m.rest = 0.7
		if cost > had then
			-- too tired to hold the guard: the rest of the blow lands
			m.blocking, m.stun = false, math.max(m.stun, Guard.breakStun)
			m.swing:stop()
			table.insert(self.news, { "broken", m.id })
			damage *= 1 - had / cost
			push = 4
		elseif right then
			local parried = m.parry > 0
			if parried then
				stagger(z, Guard.parryStun)
			elseif z.level - fightLevel(self, m) < Numbers.stunLead then
				stagger(z, Guard.blockStun)
			end
			if z.stun > 0 then
				m.riposte, m.riposteOn = Hot.riposteWindow, z
			end
			table.insert(self.news, { if parried then "parry" else "block", m.id })
			return
		else
			damage *= math.max(0.1, Numbers.wrongGuard)
			table.insert(self.news, { "wrong", m.id })
		end
	end
	local had = m.hp
	hurtMember(self, m, damage * gap, z, push)
	if m.hp < had and m.hp > 0 then
		if m.infection <= 0 then
			table.insert(self.news, { "infected", m.id })
		end
		m.infection = math.min(1, m.infection + (if z.name == "runner" then Infection.runnerWound else Infection.wound))
		if z.name == "runner" then
			m.slow = math.max(m.slow, W.runner.slowSeconds)
		end
	end
end

-- A bomber's keg goes up.
local function blast(self: Game, at: Fuse)
	local reach = W.bomber.blastRadius
	table.insert(self.news, { "blast", at.x, at.y })
	for _, m in self.members do
		local d = apart(m, at) - Knight.size
		if standing(m) and d < reach then
			local fall = 1 - 0.5 * math.max(0, d) / reach
			hurtMember(self, m, Numbers.bomber.damage * fall * gapOn(self, at.level, at.bite, m), at, 6)
		end
	end
	local hit = Waves.health(math.max(1, self.wave)) * W.bomber.hordeHealth
	for _, z in table.clone(self.zombies) do
		local d = apart(z, at) - z.kind.size
		if d < reach and z.hp > 0 then
			local damage = math.round(hit * (1 - 0.5 * math.max(0, d) / reach))
			local away = math.atan2(z.y - at.y, z.x - at.x)
			z.lastBy = at.by or z.lastBy
			z.hp -= damage
			z.pushX += math.cos(away) * 5
			z.pushY += math.sin(away) * 5
			if z.hp <= 0 then
				killed(self, z, away, shown(damage, z.level))
			else
				table.insert(self.news, { "hit", z.slot, shown(damage, z.level), 0, false })
			end
		end
	end
end

---------- a player's moment ----------
local function stepDowned(self: Game, m: Member, dt: number)
	local helper: Member? = nil
	for _, other in self.members do
		if other ~= m and standing(other) and other.helping and other.stun <= 0 and other.hurt <= 0 and apart(other, m) < Down.reach then
			helper = other
		end
	end
	if helper then
		m.help += dt / Down.hold
		if m.help >= 1 then
			m.down, m.help, m.hp = 0, 0, math.max(1, math.round(m.maxHp * Down.hp))
			m.infection = math.min(m.infection, Infection.afterRevive)
			helper.revives += 1
			table.insert(self.news, { "up", m.id })
			return
		end
	else
		m.help = math.max(0, m.help - dt * 0.5 / Down.hold)
	end
	m.down -= dt
	if m.down <= 0 then
		die(self, m)
	end
end

local function stepInfection(self: Game, m: Member, dt: number)
	if m.infection <= 0 then
		return
	end
	m.infection = math.min(1, m.infection + Infection.growthPerSecond * dt)
	if m.infection < Infection.sickAt then
		m.sick = 0
		return
	end
	m.sick += dt
	if m.sick >= 1 then
		m.sick -= 1
		local worst = (m.infection - Infection.sickAt) / (1 - Infection.sickAt)
		hurtMember(self, m, m.maxHp * Infection.drainPerSecond * worst, nil, 0)
	end
end

local function stepMember(self: Game, m: Member, dt: number)
	if m.dead then
		return
	end
	if m.down > 0 then
		stepDowned(self, m, dt)
		return
	end
	m.hurt = math.max(0, m.hurt - dt)
	m.slow = math.max(0, m.slow - dt)
	m.stun = math.max(0, m.stun - dt)
	m.riposte = math.max(0, m.riposte - dt)
	m.follow = math.max(0, m.follow - dt)
	m.burst = math.max(0, m.burst - dt)
	-- pressed during a swing, the parry waits for the guard to go up
	if not (m.swing.n > 0 and m.guard) then
		m.parry = math.max(0, m.parry - dt)
	end
	stepInfection(self, m, dt)
	if m.hp <= 0 then
		return
	end
	if m.fury > 0 then
		local near = false
		for _, z in self.zombies do
			if apart(z, m) < Hot.combatRange then
				near = true
				break
			end
		end
		if not near then
			m.fury = math.max(0, m.fury - Hot.decay * dt)
		end
	end
	if m.sprinting and m.stamina > 0 and not m.blocking and m.swing.n == 0 then
		m.stamina = math.max(0, m.stamina - costOf(m, Knight.sprintCost) * dt)
		m.rest = 0.5
	end
	m.rest -= dt
	if m.rest <= 0 and not m.blocking then
		m.stamina = math.min(m.maxStamina, m.stamina + Knight.regen * m.maxStamina / Scale.reference * dt)
	end
	cut(self, m)
	local ended, again = m.swing:tick(dt, m.guard)
	if ended then
		if m.struck > 0 and m.level >= Numbers.levels.spike then
			m.follow = Numbers.levels.followWindow
		end
		if again and m.stun <= 0 then
			m.aimed = m.nextAimed
			beginSwing(self, m, m.nextFace, m.pressing)
		end
	end
	if m.stun > 0 then
		m.blocking = false
		return
	end
	m.blocking = m.guard and m.swing.n == 0 and m.stamina > 0
end

---------- zombies ----------
local LOOKS = { runner = 2, bomber = 3, armored = 4 } :: { [string]: number }
function spawnAt(self: Game, name: string, x: number, y: number)
	local kind = (Numbers :: any)[name] :: Kind
	local slot = 0
	-- a slot rests a while before it is used again, so late messages can't mix up two zombies
	if #self.free > 60 then
		slot = table.remove(self.free, 1) :: number
	else
		self.slots += 1
		slot = self.slots
	end
	local hp = Waves.health(self.wave) * kind.hp / Numbers.zombie.hp
	table.insert(self.zombies, {
		slot = slot, name = name, kind = kind, look = LOOKS[name] or math.random(0, 1),
		x = x, y = y, face = 0, hp = hp, maxHp = hp,
		level = Waves.level(self.wave, lead(self)), bite = Waves.bite(self.wave),
		state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
		pushX = 0, pushY = 0, target = nil, lastBy = nil,
		stillX = x, stillY = y, still = 0, lonely = 0,
	})
end

local function spawn(self: Game, surge: boolean)
	local name = Waves.kind(self.wave, self.feature, surge)
	local p = Field.spawns[math.random(#Field.spawns)]
	-- the whole body inside the tile
	local room = math.max(0, 0.5 - ((Numbers :: any)[name] :: Kind).size - 0.02) * 2
	spawnAt(self, name, p[1] + 0.5 + (math.random() - 0.5) * room, p[2] + 0.5 + (math.random() - 0.5) * room)
end

local GRID = 512
local function stepZombies(self: Game, dt: number)
	local living: { Member } = {}
	for _, m in self.members do
		if standing(m) then
			table.insert(living, m)
		end
	end
	if #living == 0 then
		return
	end
	self.flowAge += dt
	if not self.flow or self.flowAge > W.flowRebuildSeconds then
		self.flowAge = 0
		self.flow = Field.flow(living :: any, 1e9)
	end
	local flow = self.flow :: Field.Flow
	local keep = 0.02 ^ dt
	local gone: { Zombie } = {}
	for _, z in self.zombies do
		local kind = z.kind
		z.stun = math.max(0, z.stun - dt)
		z.dazed = math.max(0, z.dazed - dt)
		z.slow = math.max(0, z.slow - dt)
		z.hurt = math.max(0, z.hurt - dt)
		local moveX, moveY = z.pushX * dt, z.pushY * dt
		z.pushX *= keep
		z.pushY *= keep
		z.t -= dt
		if z.state == "stun" then
			if z.t <= 0 and z.stun <= 0 then
				z.state = "chase"
			end
		elseif z.state == "wind" then
			if z.t <= 0 then
				if z.name == "bomber" then
					table.insert(gone, z)
				else
					local prey = z.target
					if prey and standing(prey) and apart(prey, z) < kind.reach + Knight.size + 0.2 then
						bite(self, z, prey)
					end
					if z.state == "wind" then
						z.state, z.t = "recover", kind.recover
					end
				end
			end
		elseif z.state == "chase" or z.t <= 0 then
			z.state = "chase"
			local target, best = living[1], math.huge
			for _, m in living do
				local d = (m.x - z.x) ^ 2 + (m.y - z.y) ^ 2
				if d < best then
					target, best = m, d
				end
			end
			best = math.sqrt(best)
			if best - Knight.size < kind.reach - 0.1 and z.dazed <= 0 then
				z.state, z.t, z.target, z.side = "wind", kind.windup, target, math.random(0, 3)
				z.face = math.atan2(target.y - z.y, target.x - z.x)
			else
				local toX, toY = target.x, target.y
				if best >= 2 then
					local fx, fy = Field.follow(flow, z.x, z.y)
					if fx and fy then
						toX, toY = fx, fy
					end
				end
				z.face = math.atan2(toY - z.y, toX - z.x)
				local pace = kind.speed
					* (if z.slow > 0 then W.zombieHit.slowSpeed else 1)
					* (if Field.water(z.x, z.y) then Numbers.water else 1)
				moveX += math.cos(z.face) * pace * dt
				moveY += math.sin(z.face) * pace * dt
			end
		end
		if Field.passable(z.x, z.y, z.x + moveX, z.y) then
			z.x += moveX
		end
		if Field.passable(z.x, z.y, z.x, z.y + moveY) then
			z.y += moveY
		end
	end
	for _, z in gone do
		-- it blows itself up at whoever it reached: no kill, no XP
		table.insert(self.news, { "rot", z.slot })
		remove(self, z)
		blast(self, { x = z.x, y = z.y, t = 0, by = nil, bite = z.bite, level = z.level })
	end

	-- nobody stands inside anybody: each overlap pushes both halfway out of it
	local all = self.zombies
	local n = #all
	local first: { [number]: number }, after = {}, table.create(n, 0)
	local outX, outY = table.create(n, 0), table.create(n, 0)
	for i, z in all do
		local cell = z.y // 1 * GRID + z.x // 1
		after[i] = first[cell] or 0
		first[cell] = i
	end
	for i, z in all do
		local cx, cy, size = z.x // 1, z.y // 1, z.kind.size
		for gy = cy - 1, cy + 1 do
			for gx = cx - 1, cx + 1 do
				local j = first[gy * GRID + gx] or 0
				while j ~= 0 do
					if j > i then
						local other = all[j]
						local dx, dy = other.x - z.x, other.y - z.y
						local d = dx * dx + dy * dy
						local room = size + other.kind.size
						if d < room * room and d > 0 then
							d = math.sqrt(d)
							local push = (room - d) / 2 / d
							outX[i] -= dx * push
							outY[i] -= dy * push
							outX[j] += dx * push
							outY[j] += dy * push
						end
					end
					j = after[j]
				end
			end
		end
		for _, m in living do
			local dx, dy = z.x - m.x, z.y - m.y
			local d = dx * dx + dy * dy
			local room = size + Knight.size
			if d < room * room and d > 0 then
				d = math.sqrt(d)
				outX[i] += dx / d * (room - d) / 2
				outY[i] += dy / d * (room - d) / 2
			end
		end
	end
	for i, z in all do
		local dx, dy = outX[i], outY[i]
		if dx ~= 0 or dy ~= 0 then
			if Field.passable(z.x, z.y, z.x + dx, z.y) then
				z.x += dx
			end
			if Field.passable(z.x, z.y, z.x, z.y + dy) then
				z.y += dy
			end
		end
	end
end

-- Zombies that would hold up a round rot away. One is stuck after a while on the same spot with no fight nearby. Once the
-- whole round has arrived, one is also lost after a longer while far from the party with hardly any others around.
local STRAY = { tick = 0.5, move = 1.5, cell = 8, crowd = 3, party = 16, fight = 4 }
local strayFights: { [number]: number } = {}
local function stepStrays(self: Game, dt: number)
	self.strayAge += dt
	if self.strayAge < STRAY.tick then
		return
	end
	local step = self.strayAge
	self.strayAge = 0
	local crowd: { [number]: number } = {}
	for _, z in self.zombies do
		local c = z.y // STRAY.cell * 1000 + z.x // STRAY.cell
		crowd[c] = (crowd[c] or 0) + 1
		if z.state == "wind" or z.state == "recover" then
			strayFights[c] = self.clock
		end
	end
	local rotten: { Zombie } = {}
	for _, z in self.zombies do
		if z.stun > 0 then
			continue
		end
		local c = z.y // STRAY.cell * 1000 + z.x // STRAY.cell
		local fight, others = false, -1
		for y = -1000, 1000, 1000 do
			for x = -1, 1 do
				others += crowd[c + y + x] or 0
				local at = strayFights[c + y + x]
				fight = fight or (at ~= nil and at <= self.clock and self.clock - at < STRAY.fight)
			end
		end
		if fight or math.sqrt((z.x - z.stillX) ^ 2 + (z.y - z.stillY) ^ 2) > STRAY.move then
			z.stillX, z.stillY, z.still = z.x, z.y, 0
		else
			z.still += step
		end
		local lonely = self.toCome == 0 and others < STRAY.crowd
		for _, m in self.members do
			lonely = lonely and not (standing(m) and apart(m, z) < STRAY.party)
		end
		z.lonely = if lonely then z.lonely + step else 0
		if z.still >= W.stuckSeconds or z.lonely >= W.lonelySeconds then
			z.hp -= z.maxHp * step / W.decaySeconds
			if z.hp <= 0 then
				table.insert(rotten, z)
			end
		end
	end
	for _, z in rotten do
		table.insert(self.news, { "rot", z.slot })
		remove(self, z)
	end
end

---------- waves ----------
local function beginWave(self: Game)
	self.wave += 1
	self.total = Waves.size(self.wave, math.max(1, countStanding(self)))
	self.toCome, self.owed, self.phase = self.total, 0, "fight"
	self.feature = Waves.feature(self.wave)
	self.rush, self.surges = nil, {}
	local scaled = Waves.scale(self.wave)
	if scaled >= W.surge.fromWave then
		for i = 0, if scaled >= W.surge.twiceFromWave then 1 else 0 do
			table.insert(self.surges, 0.28 + math.random() * 0.38 + i * 0.12)
		end
		table.sort(self.surges)
	end
	table.insert(self.news, { "wave", self.wave, Waves.tougher(self.wave) })
end

local function clearWave(self: Game, share: number, skipped: boolean)
	for _, m in self.members do
		if standing(m) then
			m.hp = math.min(m.maxHp, m.hp + m.maxHp * W.healBetweenWaves * share)
			m.infection = math.max(0, m.infection - Infection.breakPush * share)
		end
	end
	self.phase, self.timer = "rest", W.intermission
	table.insert(self.news, { "cleared", self.wave, skipped })
end

function Game.restart(self: Game)
	for _, z in self.zombies do
		table.insert(self.free, z.slot)
	end
	table.clear(self.zombies)
	table.clear(self.fuses)
	for _, m in self.members do
		fresh(m)
	end
	self.wave, self.phase, self.timer, self.toCome = 0, "rest", W.intermission, 0
	table.insert(self.news, { "restart" })
end

-- Cuts a break short, or the end screen. In a round it ends the round: what is left falls apart, for no XP.
function Game.skip(self: Game)
	if self.phase ~= "fight" then
		self.timer = 0
		return
	end
	local left = self.toCome + #self.zombies + (if self.rush then self.rush.left else 0)
	for _, z in table.clone(self.zombies) do
		table.insert(self.news, { "rot", z.slot })
		remove(self, z)
	end
	table.clear(self.fuses)
	self.toCome, self.rush = 0, nil
	clearWave(self, math.clamp(1 - left / math.max(1, self.total), 0, 1), true)
end

local function stepArrivals(self: Game, dt: number)
	local rush = self.rush
	if not rush and #self.surges > 0 and self.toCome > 0 and (self.total - self.toCome) / self.total >= self.surges[1] then
		table.remove(self.surges, 1)
		local share = W.surge.shareMin + math.random() * (W.surge.shareMax - W.surge.shareMin)
		local left = math.min(self.toCome, math.max(1, self.total * share // 1))
		self.toCome -= left
		self.rush, self.owed = { left = left, t = W.surge.seconds }, 0
		table.insert(self.news, { "surge" })
		return
	end
	if rush then
		rush.t -= dt
		local rate = rush.left / math.max(0.35, rush.t + dt)
		local n = 0
		while rush.left > 0 and #self.zombies < Waves.alive(self.wave) and n < math.ceil(rate * dt * 3) do
			spawn(self, true)
			rush.left -= 1
			n += 1
		end
		if rush.left <= 0 or rush.t <= 0 then
			self.rush = nil
		end
		return
	end
	if self.toCome > 0 then
		self.owed += self.total / Waves.seconds(self.wave) * dt
		while self.owed >= 1 and self.toCome > 0 and #self.zombies < Waves.alive(self.wave) do
			self.owed -= 1
			spawn(self, false)
			self.toCome -= 1
		end
	elseif #self.zombies == 0 then
		clearWave(self, 1, false)
	end
end

function Game.step(self: Game, dt: number)
	if #self.members == 0 then
		return
	end
	self.clock += dt
	if self.phase == "lost" then
		self.timer -= dt
		if self.timer <= 0 then
			self:restart()
		end
		return
	end
	if self.phase == "rest" then
		self.timer -= dt
		if self.timer <= 0 then
			beginWave(self)
		end
	else
		stepStrays(self, dt)
		stepArrivals(self, dt)
	end
	for i = #self.fuses, 1, -1 do
		local f = self.fuses[i]
		f.t -= dt
		if f.t <= 0 then
			table.remove(self.fuses, i)
			blast(self, f)
		end
	end
	for _, m in self.members do
		stepMember(self, m, dt)
	end
	stepZombies(self, dt)
end

return Game
