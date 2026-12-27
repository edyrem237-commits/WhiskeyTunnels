--!strict
--!native
--!optimize 2
-- The rules: waves, zombies, sword, guard, falling and getting up. Only the server runs it. It knows nothing of Roblox:
-- the server script tells it where players stand and what they press, and passes on what it puts in `news`.
local Config = require("./Config")
local Field = require("./Field")
local Numbers = require("./data/Numbers")
local Swing = require("./Swing")

local TAU = 2 * math.pi
local Knight, Guard, Down = Numbers.knight, Numbers.guard, Numbers.down
local LAST_WAVE = #Numbers.waves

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
	blocking: boolean,
	blockFor: number,
	sprinting: boolean,
	helping: boolean,
	stun: number,
	rest: number, -- a pause before stamina returns
	down: number, -- seconds left to be helped up, 0 while standing
	help: number, -- how far someone has helped them up, 0 to 1
	dead: boolean,
	kills: number,
	damage: number,
	revives: number,
}
export type Zombie = {
	slot: number,
	kind: typeof(Numbers.zombie),
	look: number, -- 0 and 1 are clothes, 2 is a runner
	x: number,
	y: number,
	face: number,
	hp: number,
	state: string, -- chase, wind, recover, stun
	t: number,
	pushX: number,
	pushY: number,
	target: Member?,
	stillX: number,
	stillY: number,
	still: number,
}

local Game = {}
Game.__index = Game

function Game.new()
	return setmetatable({
		members = {} :: { Member },
		zombies = {} :: { Zombie },
		free = {} :: { number }, -- slots nobody uses, longest unused first
		slots = 0,
		wave = 0,
		phase = "rest", -- rest, fight, lost, won
		timer = Config.firstRest,
		toCome = 0,
		total = 0,
		owed = 0,
		news = {} :: { { any } },
		flow = nil :: Field.Flow?,
		flowAge = 1,
	}, Game)
end
export type Game = typeof(Game.new())

local function turn(a: number, b: number): number
	return (b - a + math.pi) % TAU - math.pi
end
local function standing(m: Member): boolean
	return m.hp > 0 and not m.dead
end

---------- players ----------
local function fresh(m: Member)
	m.level, m.xp = 1, 0
	m.maxHp, m.maxStamina = Knight.hp, Knight.stamina
	m.hp, m.stamina = m.maxHp, m.maxStamina
	m.stun, m.rest, m.down, m.help, m.dead = 0, 0, 0, 0, false
	m.kills, m.damage, m.revives = 0, 0, 0
	m.swing:stop()
end

function Game.join(self: Game, id: number): Member
	local m: Member = {
		id = id, x = Field.size / 2 + 0.5, y = Field.size / 2 + 0.5, face = 0,
		hp = 0, maxHp = 0, stamina = 0, maxStamina = 0, level = 1, xp = 0,
		swing = Swing.new(), hit = {}, struck = 0,
		blocking = false, blockFor = 0, sprinting = false, helping = false,
		stun = 0, rest = 0, down = 0, help = 0, dead = false,
		kills = 0, damage = 0, revives = 0,
	}
	fresh(m)
	-- whoever joins a run under way starts at the level of the others
	for _, other in self.members do
		if other.level > m.level then
			m.level = other.level
			m.maxHp += Knight.hpPerLevel * (m.level - 1)
			m.maxStamina += Knight.staminaPerLevel * (m.level - 1)
			m.hp, m.stamina = m.maxHp, m.maxStamina
			break
		end
	end
	table.insert(self.members, m)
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
		z.target = nil
	end
	-- an empty server starts over
	if #self.members == 0 then
		self:restart()
	end
end

local function beginSwing(self: Game, m: Member, face: number)
	if m.stamina < Knight.swingCost then
		table.insert(self.news, { "winded", m.id })
		return
	end
	m.stamina -= Knight.swingCost
	m.rest = 0.4
	m.swing:begin(face)
	m.face = face
	m.hit, m.struck = {}, 0
	table.insert(self.news, { "swing", m.id, m.swing.n, face })
end

function Game.attack(self: Game, m: Member, face: number)
	if not standing(m) or m.stun > 0 or m.blocking then
		return
	end
	if m.swing.n > 0 then
		m.swing:press(face)
	else
		beginSwing(self, m, face)
	end
end

function Game.block(_self: Game, m: Member, on: boolean, face: number)
	if on and not m.blocking then
		m.blockFor = 0
	end
	m.blocking = on and standing(m)
	m.face = face
end

local function gainXp(self: Game, amount: number)
	for _, m in self.members do
		if not m.dead then
			m.xp += amount
			while m.level < #Numbers.xpNeed and m.xp >= Numbers.xpNeed[m.level] do
				m.xp -= Numbers.xpNeed[m.level]
				m.level += 1
				m.maxHp += Knight.hpPerLevel
				m.maxStamina += Knight.staminaPerLevel
				if standing(m) then
					m.hp, m.stamina = m.maxHp, m.maxStamina
				end
				table.insert(self.news, { "level", m.id, m.level })
			end
		end
	end
end

---------- blows ----------
local function remove(self: Game, z: Zombie)
	local at = table.find(self.zombies, z)
	if at then
		self.zombies[at] = self.zombies[#self.zombies]
		self.zombies[#self.zombies] = nil
		table.insert(self.free, z.slot)
	end
end

local function hitZombie(self: Game, m: Member, z: Zombie, damage: number, push: number)
	local wave = Numbers.waves[self.wave]
	damage *= Numbers.power[m.level] / Numbers.power[wave.level]
	damage = math.max(1, math.round(damage))
	m.damage += math.min(damage, math.ceil(z.hp))
	z.hp -= damage
	local a = math.atan2(z.y - m.y, z.x - m.x)
	z.pushX += math.cos(a) * push
	z.pushY += math.sin(a) * push
	if z.hp > 0 then
		table.insert(self.news, { "hit", z.slot, damage })
		if z.state ~= "stun" then
			z.state, z.t = "stun", 0.2
		end
		return
	end
	m.kills += 1
	m.stamina = math.min(m.maxStamina, m.stamina + Knight.swingCost * 0.35)
	table.insert(self.news, { "die", z.slot, damage, a })
	remove(self, z)
	gainXp(self, wave.xp / math.max(1, self.total))
end

local function fall(self: Game, m: Member)
	m.hp, m.blocking, m.sprinting = 0, false, false
	m.swing:stop()
	local others = false
	for _, other in self.members do
		others = others or standing(other)
	end
	if others then
		m.down, m.help = Down.time, 0
	else
		m.dead = true
	end
	table.insert(self.news, { "fall", m.id })
end

local function hitMember(self: Game, z: Zombie, m: Member)
	local wave = Numbers.waves[self.wave]
	local gap = math.max(Numbers.weakest, Numbers.power[wave.level] / Numbers.power[m.level])
	local damage = z.kind.damage * wave.bite * gap
	local from = math.atan2(z.y - m.y, z.x - m.x)
	if m.blocking and m.stun <= 0 and math.abs(turn(m.face, from)) < 1.3 then
		local cost = damage * Guard.cost * Knight.blockCost
		if m.blockFor <= Guard.parry then
			z.state, z.t = "stun", Guard.parryStun
			table.insert(self.news, { "parry", m.id })
			return
		end
		m.rest = 0.7
		if cost <= m.stamina then
			m.stamina -= cost
			z.state, z.t = "stun", Guard.blockStun
			table.insert(self.news, { "block", m.id })
			return
		end
		-- too tired to hold the guard: the rest of the blow lands
		damage *= 1 - m.stamina / cost
		m.stamina, m.blocking, m.stun = 0, false, Guard.breakStun
		table.insert(self.news, { "broken", m.id })
	end
	damage = math.max(1, math.round(damage * (1 - Knight.armor)))
	m.hp -= damage
	m.help = 0
	table.insert(self.news, { "hurt", m.id, damage })
	if m.hp <= 0 then
		fall(self, m)
	end
end

type Struck = { z: Zombie, d: number }
local function cut(self: Game, m: Member)
	local step = m.swing:step()
	local u = m.swing:through()
	if not step or u < step.land or u > 1 then
		return
	end
	local struck: { Struck } = {}
	for _, z in self.zombies do
		local dx, dy = z.x - m.x, z.y - m.y
		local d = math.sqrt(dx * dx + dy * dy)
		if d - z.kind.size <= step.reach and not m.hit[z] then
			if math.abs(turn(m.swing.face, math.atan2(dy, dx))) <= step.arc then
				table.insert(struck, { z = z, d = d })
			end
		end
	end
	table.sort(struck, function(a: Struck, b: Struck)
		return a.d < b.d
	end)
	for _, s in struck do
		m.hit[s.z] = true
		local share = math.max(Numbers.pierce.min, Numbers.pierce.keep ^ m.struck)
		m.struck += 1
		hitZombie(self, m, s.z, step.damage * share, step.knockback)
	end
end

local function stepMember(self: Game, m: Member, dt: number)
	if m.dead then
		return
	end
	if m.down > 0 then
		local helper: Member? = nil
		for _, other in self.members do
			if other ~= m and standing(other) and other.helping and math.sqrt((other.x - m.x) ^ 2 + (other.y - m.y) ^ 2) < Down.reach then
				helper = other
			end
		end
		if helper then
			m.help += dt / Down.hold
			if m.help >= 1 then
				m.down, m.help, m.hp = 0, 0, m.maxHp * Down.hp
				helper.revives += 1
				table.insert(self.news, { "up", m.id })
			end
			return
		end
		m.help = math.max(0, m.help - dt / Down.hold / 2)
		m.down -= dt
		if m.down <= 0 then
			m.down, m.dead = 0, true
			table.insert(self.news, { "dead", m.id })
		end
		return
	end
	m.stun = math.max(0, m.stun - dt)
	m.blockFor += dt
	m.rest = math.max(0, m.rest - dt)
	if m.sprinting and m.stamina > 0 then
		m.stamina = math.max(0, m.stamina - Knight.sprintCost * dt)
		m.rest = 0.3
	elseif m.rest <= 0 and not m.blocking then
		m.stamina = math.min(m.maxStamina, m.stamina + Knight.regen * (m.maxStamina / Knight.stamina) * dt)
	end
	local queuedFace = m.swing.queuedFace
	if m.swing:tick(dt) then
		if m.blocking or m.stun > 0 then
			m.swing:stop()
		else
			beginSwing(self, m, queuedFace)
		end
	end
	cut(self, m)
end

---------- zombies ----------
local function spawn(self: Game): boolean
	local flow = self.flow
	if not flow then
		return false
	end
	-- out of sight, but not at the other end of the field, and only where a path leads to someone
	for _ = 1, 12 do
		local p = Field.spawns[math.random(#Field.spawns)]
		local x, y = p[1] + math.random() * 3 - 1, p[2] + math.random() * 3 - 1
		local near = math.huge
		for _, m in self.members do
			if standing(m) then
				near = math.min(near, math.sqrt((m.x - x) ^ 2 + (m.y - y) ^ 2))
			end
		end
		if near > 19 and near < 52 and not Field.solid(x, y) and Field.follow(flow, x, y) then
			local wave = Numbers.waves[self.wave]
			local runner = math.random() < wave.runners
			local kind = if runner then Numbers.runner else Numbers.zombie
			local slot = 0
			-- a slot rests a while before it is used again, so late messages can't mix up two zombies
			if #self.free > 60 then
				slot = table.remove(self.free, 1) :: number
			else
				self.slots += 1
				slot = self.slots
			end
			table.insert(self.zombies, {
				slot = slot, kind = kind, look = if runner then 2 else math.random(0, 1),
				x = x, y = y, face = 0, hp = wave.hits * kind.hp / Numbers.zombie.hp,
				state = "chase", t = 0, pushX = 0, pushY = 0, target = nil,
				stillX = x, stillY = y, still = 0,
			})
			return true
		end
	end
	return false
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
	if not self.flow or self.flowAge > 0.35 then
		self.flowAge = 0
		self.flow = Field.flow(living :: any, 80)
	end
	local flow = self.flow :: Field.Flow
	local first: { [number]: number }, after = {}, table.create(#self.zombies, 0)
	for i, z in self.zombies do
		local cell = z.y // 1 * GRID + z.x // 1
		after[i] = first[cell] or 0
		first[cell] = i
	end
	local keep = 0.02 ^ dt
	local rotten: { Zombie } = {}
	for i, z in self.zombies do
		local kind = z.kind
		local target, best = living[1], math.huge
		for _, m in living do
			local d = (m.x - z.x) ^ 2 + (m.y - z.y) ^ 2
			if d < best then
				target, best = m, d
			end
		end
		best = math.sqrt(best)
		z.t -= dt
		local walkX, walkY = 0, 0
		if z.state == "wind" then
			if z.t <= 0 then
				z.state, z.t = "recover", kind.recover
				local prey = z.target
				if prey and standing(prey) and math.sqrt((prey.x - z.x) ^ 2 + (prey.y - z.y) ^ 2) < kind.reach + Knight.size + 0.2 then
					hitMember(self, z, prey)
				end
			end
		elseif z.state ~= "chase" then
			if z.t <= 0 then
				z.state = "chase"
			end
		else
			local toX, toY = target.x, target.y
			if best > 2.2 then
				local fx, fy = Field.follow(flow, z.x, z.y)
				if fx and fy then
					toX, toY = fx, fy
				end
			end
			local dx, dy = toX - z.x, toY - z.y
			local d = math.max(0.001, math.sqrt(dx * dx + dy * dy))
			z.face = z.face + turn(z.face, math.atan2(dy, dx)) * math.min(1, 10 * dt)
			if best < kind.reach + Knight.size * 0.5 and math.abs(Field.height(z.x, z.y) - Field.height(target.x, target.y)) <= 2 then
				z.state, z.t, z.target = "wind", kind.windup, target
				z.face = math.atan2(target.y - z.y, target.x - z.x)
			else
				local pace = kind.speed * (if Field.water(z.x, z.y) then 0.55 else 1)
				walkX, walkY = dx / d * pace, dy / d * pace
			end
		end
		-- pushed off its neighbours; with one in the way it presses on slowly, or the crowd is squeezed flat
		local shoveX, shoveY, blocked = 0, 0, false
		local cx, cy = z.x // 1, z.y // 1
		for gy = cy - 1, cy + 1 do
			for gx = cx - 1, cx + 1 do
				local j = first[gy * GRID + gx] or 0
				while j ~= 0 do
					local other = self.zombies[j]
					if j ~= i then
						local ox, oy = z.x - other.x, z.y - other.y
						local d = ox * ox + oy * oy
						local room = kind.size + other.kind.size
						if d < room * room and d > 1e-8 then
							d = math.sqrt(d)
							local push = (room - d) / d * 5
							shoveX += ox * push
							shoveY += oy * push
							blocked = blocked or ox * walkX + oy * walkY < 0
						end
					end
					j = after[j]
				end
			end
		end
		local pace = if blocked then 0.35 else 1
		local x = z.x + (walkX * pace + shoveX + z.pushX) * dt
		local y = z.y + (walkY * pace + shoveY + z.pushY) * dt
		z.pushX *= keep
		z.pushY *= keep
		if Field.passable(z.x, z.y, x, z.y) then
			z.x = x
		end
		if Field.passable(z.x, z.y, z.x, y) then
			z.y = y
		end
		-- one that gets nowhere, far from everybody, rots away instead of holding up the wave
		if best < 12 or math.abs(z.x - z.stillX) + math.abs(z.y - z.stillY) > 1.5 then
			z.stillX, z.stillY, z.still = z.x, z.y, 0
		else
			z.still += dt
			if z.still > 12 then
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
	local wave = Numbers.waves[self.wave]
	local n = math.clamp(#self.members, 1, #wave.counts)
	self.total = math.max(1, math.round(wave.counts[n] * Config.crowd))
	self.toCome, self.owed, self.phase = self.total, 0, "fight"
	table.insert(self.news, { "wave", self.wave, wave.tougher })
end

local function clearWave(self: Game)
	for _, m in self.members do
		if m.dead or m.down > 0 then
			m.dead, m.down, m.help = false, 0, 0
			m.hp = m.maxHp * Numbers.heal
			table.insert(self.news, { "up", m.id })
		else
			m.hp = math.min(m.maxHp, m.hp + m.maxHp * Numbers.heal)
		end
	end
	if self.wave >= LAST_WAVE then
		self.phase, self.timer = "won", Config.overSeconds
	else
		self.phase, self.timer = "rest", Config.rest
	end
	table.insert(self.news, { "cleared", self.wave })
end

function Game.restart(self: Game)
	for _, z in self.zombies do
		table.insert(self.free, z.slot)
	end
	table.clear(self.zombies)
	for _, m in self.members do
		fresh(m)
	end
	self.wave, self.phase, self.timer, self.toCome = 0, "rest", Config.firstRest, 0
	table.insert(self.news, { "restart" })
end

-- Cuts a break short, or the end screen.
function Game.skip(self: Game)
	if self.phase ~= "fight" then
		self.timer = 0
	end
end

function Game.step(self: Game, dt: number)
	if #self.members == 0 then
		return
	end
	for _, m in self.members do
		stepMember(self, m, dt)
	end
	if self.phase ~= "fight" then
		self.timer -= dt
		if self.timer <= 0 then
			if self.phase == "rest" then
				beginWave(self)
			else
				self:restart()
			end
		end
		return
	end
	stepZombies(self, dt)
	local wave = Numbers.waves[self.wave]
	if self.toCome > 0 then
		self.owed += self.total / wave.seconds * dt
		while self.owed >= 1 and self.toCome > 0 and #self.zombies < wave.alive do
			self.owed -= 1
			if spawn(self) then
				self.toCome -= 1
			else
				break
			end
		end
	elseif #self.zombies == 0 then
		clearWave(self)
		return
	end
	local anyone = false
	for _, m in self.members do
		anyone = anyone or standing(m)
	end
	if not anyone then
		self.phase, self.timer = "lost", Config.overSeconds
		for _, m in self.members do
			m.down, m.dead = 0, true
		end
		table.insert(self.news, { "lost", self.wave })
	end
end

return Game
