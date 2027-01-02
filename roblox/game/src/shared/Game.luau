--!strict
--!native
--!optimize 2
-- The rules: waves, zombies, sword, guard, infection, falling and getting up, as in the web game. `Companion` holds how
-- companions think, `Magic` what their spells do and `Fire` what burns. Only the server runs it.
-- It knows nothing of Roblox: the server script tells it where players stand and what they press, and passes on what it
-- puts in `news`.
local Common = require("./Common")
local Clothes = require("./Clothes")
local Companion = require("./Companion")
local KnightAuto = require("./KnightAuto")
local Orders = require("./Orders")
local Config = require("./Config")
local Field = require("./Field")
local Fire = require("./Fire")
local Gear = require("./Gear")
local Melee = require("./Melee")
local KnightSkills = require("./KnightSkills")
local KnightExec = require("./KnightExec")
local ClassTree = require("./ClassTree")
local Perks = require("./Perks")
local Magic = require("./Magic")
local Divine = require("./Divine")
local Numbers = require("./data/Numbers")
local Swing = require("./Swing")
local Pickups = require("./Pickups")
local WaveKit = require("./WaveKit")
local Waves = require("./Waves")
local Ranger = require("./Ranger")
local Paths = require("./Paths")
local ClassPaths = require("./ClassPaths")
local Skills = require("./Skills")
local Fort = require("./Fort")
local Move = require("./Move")
local Stance = require("./Stance")
local SimMove = require("./SimMove")
local Crossbow = require("./Crossbow")
local Bow = require("./Bow")
local Engineer = require("./Engineer")
local Bard = require("./Bard")
local Maps = require("./Maps")
local Water = require("./Water")
local Delve = require("./Delve")
local Loot = require("./Loot")
local Musket = require("./Musket")
local Runes = require("./Runes")
local Glyphs = require("./Glyphs")
local Bayonet = require("./Bayonet")
local Inv = require("./Inv")
local Ships = require("./Ships")
local Vision = require("./Vision")
local Tickets = require("./Tickets")
local Looks = require("./Looks")
local ShareXp = require("./ShareXp")
local Powder = require("./Powder")
local MenuParty = require("./MenuParty")
local Dev = require("./Dev")
local Orb = require("./Orb")
local CombatLog = require("./CombatLog")

local apart, turn, standing = Common.apart, Common.turn, Common.standing

local W, Scale, Hot = Numbers.waves, Numbers.scaling, Numbers.intensity
local C, Rage = Numbers.companions, Numbers.companions.rage
local Knight, Guard, Down, Infection = Numbers.knight, Numbers.guard, Numbers.down, W.infection

local function walkOf(m: Common.Member): number
	local stats = m.stats
	local base = if m.kit and stats and stats.speed > 0 then stats.speed else Knight.speed
	local pace = Bard.amount(m.tunes, "pace")
	local song = 1
	if m.playing == true and ClassPaths.classOf(m) == "bard" and not Paths.has(m, "lightFeet") then
		song = Bard.at(m.instrument or 1).walk
	end
	if m.playing == true then
		song *= 1 + Perks.trait(m, "playWalk")
	end
	-- Steady Draw walks slowly with the string back (web rangerDrawWalkMul)
	if m.bowDrawing == true and Ranger.has(m, "steadyDraw") then
		song *= (Numbers :: any).rangerSkills.steadyDraw.walkSpeedMul or 0.42
	end
	return base * (1 + pace) * song * (1 + Clothes.bodyBonus(m).speed)
end

local RULES: any -- filled below, once the blows are defined

export type Member = Common.Member
export type Zombie = Common.Zombie
type Kind = Common.Kind
type Fuse = Common.Fuse
type Kit = Common.Kit
type Stats = Common.Stats

local PLAIN: Stats = {
	hp = Knight.hp, stamina = Knight.stamina, mana = 0, speed = Knight.speed, armor = Knight.armor,
	damage = 0, haste = 0, windup = 0, blockCost = 0, manaRegen = 1, manaCost = 1, staminaRegen = 0,
	parryStun = 0, execute = 0, hpOnKill = 0, staOnKill = 0, spells = {},
}

local Game = {}
Game.__index = Game

-- With `friends`, companions fill the party up to four.
local function bindFortMove(self: any)
	Field.setFortMove(function(x: number, y: number, r: number, ox: number, oy: number, party: boolean, z: number): boolean
		if Fort.blocksBody(x, y, r, ox, oy, party, z) then
			return true
		end
		-- js/44-engineer.js makeField barricades: forts with blocksParty false; the horde still meets fortPen.
		for _, g in self.guns do
			if g.kind ~= "barricade" then
				continue
			end
			if party then
				continue
			end
			local piece: Fort.Piece = {
				kind = "barricade",
				mat = "wood",
				x = g.x,
				y = g.y,
				hp = g.hp,
				maxHp = g.maxHp,
				built = true,
				effort = 0,
				effortMax = 0,
				cd = 0,
				open = false,
			}
			local pn = Fort.pen(piece, x, y, r)
			if pn <= 0 then
				continue
			end
			if pn >= Fort.pen(piece, ox, oy, r) - 1e-6 then
				return true
			end
		end
		return false
	end)
end

function Game.new(friends: boolean?)
	table.clear(Fort.pieces)
	Field.setFortBlock(Fort.blocks)
	Field.setFortCost(Fort.pathCost)
	Field.setFortRise(Fort.rise)
	Vision.reset()
	Tickets.reset()
	local self = setmetatable({
		friends = friends == true,
		members = {} :: { Member },
		fought = 0, -- seconds this round has been fought
		paid = {} :: { [number]: number }, -- the last round each id got its catch-up
		skipLock = false, -- until the round skipped into has fully arrived
		lockN = 1, -- party size, companions included, locked when the round starts
		shareHp = 0, -- the round's fair-share health
		sharePaid = 0, -- share XP already paid to each qualifier
		ledger = {} :: { [number]: { skipped: boolean } }, -- rounds still owing their payout
		roundKills = 0,
		roundPoints = 0,
		powder = Powder.new(),
		skipVotes = {} :: { [number]: boolean },
		lastMarked = "", -- the highlighted slots last sent
		lastAge = 0,
		zombies = {} :: { Zombie },
		free = {} :: { number }, -- slots nobody uses, longest unused first
		slots = 0,
		wave = 0,
		phase = "rest", -- rest, fight, offer, lost
		timer = W.intermission :: number,
		toCome = 0,
		total = 0,
		owed = 0,
		feature = nil :: string?,
		surges = {} :: { number }, -- shares of the wave after which a rush comes
		rush = nil :: { left: number, t: number }?,
		fuses = {} :: { Fuse }, -- dead bombers about to go up
		barriers = {} :: { any },
		angels = {} :: { any },
		shots = {} :: { Common.Shot },
		shotId = 0,
		trails = {} :: { [Member]: { flow: Field.Flow, at: number } },
		news = {} :: { { any } },
		flow = nil :: Field.Flow?,
		flowRun = nil :: Field.FlowRun?,
		flowAge = 1,
		simFrame = 0,
		lodSeed = 0,
		strayAge = 0,
		clock = 0,
		fires = { tiles = {}, burnt = {}, count = 0, tick = 0 } :: any,
		kit = WaveKit.new(),
		pickups = {} :: { Pickups.Pickup },
		pickupId = 0,
		pilots = {} :: { [number]: number },
		hostId = nil :: number?,
		partySlots = Config.maxPlayers,
		carryBatches = {} :: { { w: number, total: number, n: number, feature: string? } },
		guns = {} :: { Engineer.Gun },
		mapId = Field.id,
		waveSeed = 7,
		waveLane = 0,
		laneLeft = 0,
		mode = "waves" :: string, -- waves | delve
		begun = true, -- tests start mid-run; the live server sets false until Play
		delveFloor = 0,
		delveSeed = 0,
		delveOpen = false,
		delveKey = false,
		delveKills = 0,
		delveBosses = 0,
		stairs = nil :: { x: number, y: number }?,
		furniture = {} :: { any },
		fountain = {} :: { { x: number, y: number, used: boolean } },
		graves = {} :: { { x: number, y: number, used: boolean } },
		chests = {} :: { { x: number, y: number, locked: boolean, mimic: boolean, opened: boolean, vault: boolean } },
		spikes = {} :: { { x: number, y: number, t: number, up: number } },
		blasts = {} :: { { x: number, y: number, r: number, wait: number, t: number, by: any } },
		traps = {} :: { Glyphs.Trap },
		secret = nil :: Delve.Secret?,
		wet = {} :: { [number]: number },
		delvePool = 0,
		glyphPick = "light",
		delve = nil :: any,
		devGod = false,
		guestPick = {} :: { [number]: number },
		guestLooks = {} :: { [number]: string },
		poseRing = {} :: { any },
	}, Game)
	bindFortMove(self)
	return self
end
export type Game = typeof(Game.new())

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
	local grown = (if m.kit then m.kit.staminaPerLevel else Knight.staminaPerLevel) * (m.level - 1)
	return points * m.maxStamina / Scale.reference * (1 - grown / m.maxStamina) * (1 - Bard.amount(m.tunes, "thrift"))
end

---------- the party ----------
-- A newly learned spell, waiting for a free place on the wheel (web slotSpell).
local function learned(m: Member, id: string)
	local a = m :: any
	a.newSpells = a.newSpells or {}
	table.insert(a.newSpells, id)
end

-- Web js/21-story.js autoSpendPoints: a companion buys class perks first, then the general board.
-- Only the ranks are bought here; the level's stats and maximums pick them up in setLevel.
local function autoPerks(m: Member, level: number)
	local cid = Gear.classOf(m)
	local who: any = { level = level, ranks = (m :: any).ranks or {}, points = 0, stats = {}, maxMana = m.maxMana }
	who.cid = cid
	who.points = Perks.unspent(who, level)
	local function buyOne(): boolean
		for _, pk in Perks.classOf(cid) do
			if Perks.buyClass(who, pk) then
				return true
			end
		end
		for _, sk in Perks.general(who) do
			if Perks.buyGeneral(who, sk) then
				return true
			end
		end
		return false
	end
	while who.points > 0 and buyOne() do
	end
	local a = m :: any
	a.ranks, a.points = who.ranks, who.points
end

local function setLevel(m: Member, level: number)
	local had: { [string]: boolean }? = m.stats and m.stats.spells
	local old = m.level or 0
	local kit = m.kit
	if kit and m.mind then
		autoPerks(m, level)
	end
	if kit then
		-- the web game worked these out with the skills a companion picks; past the last one only the levels add up
		m.stats = kit.levels[math.min(level, #kit.levels)]
		local over = math.max(0, level - #kit.levels)
		m.maxHp = m.stats.hp + kit.hpPerLevel * over
		m.maxStamina = m.stats.stamina + kit.staminaPerLevel * over
		m.maxMana = m.stats.mana + kit.manaPerLevel * over
	else
		m.maxHp = Knight.hp + Knight.hpPerLevel * (level - 1)
		m.maxStamina = Knight.stamina + Knight.staminaPerLevel * (level - 1)
	end
	-- health, stamina and mana bought on the general board stay through a level-up
	m.maxHp += Perks.flat(m, "hp")
	m.maxStamina += Clothes.bodyBonus(m).stamina + Perks.flat(m, "stamina")
	if kit then
		m.maxMana += Perks.flat(m, "mana")
	else
		m.maxMana = math.max(m.maxMana or 0, Perks.flat(m, "mana"))
	end
	if Divine.rite(m) == "nun" then
		m.maxMana += (Numbers :: any).divine.nunMana
	end
	Divine.regrow(m)
	-- a companion's spells are the ones its points have bought by this level, never the whole book
	if m.kit and m.mind and m.mind.class == "mage" then
		m.stats = table.clone(m.stats)
		m.stats.spells = Skills.companionSpells("mage", level)
		for id in m.stats.spells do
			if not (had and had[id]) then
				learned(m, id)
			end
		end
	end
	if m.kit and m.mind and m.mind.class == "ranger" then
		Ranger.setup(m, level)
	else
		(m :: any).rangerSk = nil
	end
	-- a menu-picked class spends its own path and perk points on the Levels screen
	if m.kit and not m.mind then
		local a = m :: any
		local spent = 0
		for key in m.ranks or {} do
			spent += if string.sub(key, 1, 5) == "node:" then 1 else 0
		end
		local earned = 0
		for _, l in (Numbers :: any).levels.pathPointLevels do
			earned += if l <= level then 1 else 0
		end
		m.ranks = m.ranks or {}
		m.pathPts, m.points, m.treePts = math.max(0, earned - spent), Perks.unspent(m, level), 0
		-- the level row is shared by everyone of the class, so perks go on a copy
		m.stats = table.clone(m.stats)
		Perks.reapply(m, Gear.classOf(m))
		a.pathSk = nil
		ClassTree.apply(m)
		m.level, m.hp, m.stamina, m.mana = level, m.maxHp, m.maxStamina, m.maxMana
		if Magic.classOf(m) == "mage" then
			Skills.menuMage(m)
		else
			m.tree = {}
		end
		return
	end
	local rite = if m.kit then Divine.rite(m) else nil
	local cls = if m.kit then ClassPaths.classOf(m) else nil
	if m.kit and m.mind then
		-- the level row is shared by everyone of the class, so perks go on a copy
		m.stats = table.clone(m.stats)
		Perks.reapply(m, Gear.classOf(m))
	end
	m.pathSk = if rite then Paths.learned(rite, level) elseif cls then ClassPaths.learned(cls, level) else nil
	m.level, m.hp, m.stamina, m.mana = level, m.maxHp, m.maxStamina, m.maxMana
	-- Companions already have their web-recorded kit stats (including tree spends). The radial tree is for the Knight.
	if not m.kit then
		m.treePts = m.treePts or 0
		m.tree = m.tree or {}
		m.treeStats = m.treeStats or {}
		m.points = m.points or 0
		m.ranks = m.ranks or {}
		m.pathPts = m.pathPts or 0
		Perks.grant(m, old, level)
		Skills.onLevel(m, old, level)
		KnightSkills.migrate(m)
	end
end
local function fresh(m: Member)
	-- Keep the player's numbered input stream across restart / class change.
	-- Zeroing it here made the next client seq look "too far ahead" and froze walking.
	local keepSeq = m.inputSeq or 0
	m.xp = 0
	-- a companion starts the run with nothing bought
	if m.kit and m.mind then
		(m :: any).ranks = {}
	end
	setLevel(m, 1)
	m.stun, m.hurt, m.slow, m.rest, m.down, m.help, m.dead = 0, 0, 0, 0, 0, 0, false
	m.riposte, m.riposteOn, m.follow, m.fury, m.burst = 0, nil, 0, 0, 0
	m.knightRip = nil
	m.knightExec = nil
	;(m :: any).riposteAnnounced = nil
	m.burn = 0
	m.infection, m.sick, m.bandages = 0, 0, if m.kit then m.kit.bandages else Numbers.bandage.count
	m.potions = if m.kit then m.kit.potions else 0
	m.kills, m.damage, m.knocks, m.revives = 0, 0, 0, 0
	m.blocking = false
	m.auto = false
	m.wantCrouch, m.crouch = false, false
	m.slide, m.slideCd = 0, 0
	m.sliding, m.slideT, m.slideSp, m.slideGrace, m.hopSp = false, 0, 0, 0, 0
	m.sprintHeld, m.airT, m.lastSp = false, 0, 0
	m.coyoteT, m.jumpBufT, m.vx, m.vy = Stance.MOVE.coyote, 0, 0, 0
	m.z, m.vz = SimMove.groundZ(m.x, m.y), 0
	m.inputSeq = keepSeq
	m.moveQueue = {}
	m.aimTime = nil
	m.anchorX, m.anchorY = nil, nil
	m.healOn = nil
	Divine.fell(m)
	local a = m :: any
	a.mul, a.add, a.idleCast, a.idleT = nil, nil, nil, nil
	if a.castMind then
		a.castMind.stream, a.castMind.dash = nil, nil
		table.clear(a.castMind.cooldowns)
	end
	a.buffs, a.divCd, a.prayers, a.barrierPen, a.castLatch = nil, nil, {}, nil, false
	m.rts, m.task, m.holdAt, m.way, m.orderTrail = nil, nil, nil, nil, nil
	m.held = false
	m.spellPick = 0
	m.slots, m.spell = nil, nil
	;(m :: any).newSpells = nil
	if m.kit and not m.mind then
		m.ranks, m.pathPts, m.pathSk, m.rangerSk, m.pathPick = {}, 0, nil, nil, nil
		m.tree, m.treePts = {}, 0
	end
	if not m.kit then
		m.points, m.pathPts, m.ranks = 0, 0, {}
		m.treePts, m.tree, m.treeStats = 0, {}, {}
		m.stats = table.clone(PLAIN)
		m.stats.spells = {}
	end
	m.steerX, m.steerY, m.pushX, m.pushY, m.glideCovered = 0, 0, 0, 0, 0
	m.reload, m.aiming, m.xb = 0, false, nil
	m.bowDraw, m.bowDrawing = nil, false
	m.tunes = {}
	m.instrument = 1
	m.playing = false
	m.markOn, m.markLeft = nil, 0
	m.quickNockT = 0
	m.loads = {}
	-- Knight loadout includes a torch; companions do not start with one (js/03-party.js light).
	m.torch = m.kit == nil
	m.lamp = m.kit == nil
	;(m :: any).bayonet = Bayonet.new()
	m.weapon = Gear.defaultWeapon(m)
	table.clear(m.pack)
	m.packTurn = 0
	m.inv = {}
	m.eq = {
		weapon = m.weapon,
		secondary = nil,
		offhand = if m.kit == nil then "torch" else nil,
		body = Clothes.kitOf(Gear.classOf(m)),
	}
	m.gw, m.gh = Inv.WIDTH, Inv.HEIGHT
	m.held = nil
	Inv.ensure(m)
	-- js/03-party.js startingItems: bandages and health_potion go in inv, not only counters.
	Inv.stockConsumables(m)
	m.maxStamina += Clothes.bodyBonus(m).stamina
	m.stamina = m.maxStamina
	m.swing:stop()
	if m.mind and m.kit then
		m.mind = Companion.mind(m.mind.class)
		m.mind.potions = m.kit.potions
	end
end

local function add(self: Game, id: number, class: string?): Member
	local kit: Kit? = if class then Companion.kit(class) else nil
	-- js/04-world.js placeParty: 0.8-tile grid from the home tile centre, i = party index.
	local i = #self.members
	local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
	local x = hx + ((i % 3) - 1) * 0.8
	local y = hy + (i // 3) * 0.8
	if not Field.passableParty(hx, hy, x, y) then
		x, y = hx, hy
	end
	local m: Member = {
		id = id, x = x, y = y, face = 0,
		hp = 0, maxHp = 0, stamina = 0, maxStamina = 0, level = 1, xp = 0,
		-- companions carry on a combo for longer
		swing = if kit then Swing.new(kit.combo, kit.combo.reset * 2) else Swing.new(),
		hit = {}, struck = 0, refunded = 0, aimed = 0,
		pressing = false, nextFace = 0, nextAimed = 0,
		guard = false, blocking = false, side = 1, parry = 0, sprinting = false, sprintHeld = false, airT = 0, lastSp = 0, coyoteT = 0, jumpBufT = 0, vx = 0, vy = 0, z = 0, vz = 0, inputSeq = 0, helping = false,
		stun = 0, hurt = 0, slow = 0, rest = 0, riposte = 0, riposteOn = nil, knightRip = nil, knightExec = nil, follow = 0, fury = 0, burst = 0,
		infection = 0, sick = 0, bandages = 0, potions = 0, weapon = nil, pack = {}, packTurn = 0, inv = {}, eq = { weapon = nil, secondary = nil, offhand = if class == nil then "torch" else nil, body = nil }, gw = 7, gh = 7, held = nil, down = 0, help = 0, dead = false,
		kills = 0, damage = 0, knocks = 0, revives = 0, acted = false, seen = 0,
		size = if kit then kit.size else Knight.size, heading = 0, lastX = x, lastY = y,
		kit = kit, stats = table.clone(PLAIN), burn = 0, burnTick = 0, mana = 0, maxMana = 0,
		mind = if class then Companion.mind(class) else nil,
		auto = false,
		wantCrouch = false,
		crouch = false,
		slide = 0,
		slideCd = 0,
		sliding = false,
		slideT = 0,
		slideSp = 0,
		slideGrace = 0,
		hopSp = 0,
		anchorX = nil,
		anchorY = nil,
		healOn = nil,
		slots = nil,
		spell = nil,
		points = if kit then nil else 0,
		ranks = if kit then nil else {},
		treePts = 0,
		tree = {},
		treeStats = {},
		steerX = 0,
		steerY = 0,
		pushX = 0,
		pushY = 0,
		glideCovered = 0,
		glideFwd = 0,
		glideSide = 0,
		torch = class == nil,
		lamp = class == nil,
		rts = nil,
		task = nil,
		holdAt = nil,
		held = false,
		way = nil,
		orderTrail = nil,
		spellPick = 0,
		subclass = class,
		bowDraw = nil,
		bowDrawing = false,
		tunes = {},
		instrument = 1,
		playing = false,
		markOn = nil,
		markLeft = 0,
		quickNockT = 0,
		loads = {},
		runes = nil,
	}
	m.stats.spells = {}
	-- whoever joins a run under way starts at the level of the others
	local level = lead(self)
	fresh(m)
	Orders.ensure(m)
	table.insert(self.members, m)
	setLevel(m, level)
	return m
end
local function dismiss(self: Game, m: Member)
	table.remove(self.members, table.find(self.members, m) :: number)
	for _, z in self.zombies do
		z.target = if z.target == m then nil else z.target
		z.lastBy = if z.lastBy == m then nil else z.lastBy
	end
	for _, f in self.fuses do
		f.by = if f.by == m then nil else f.by
	end
	for i = #self.shots, 1, -1 do
		if self.shots[i].by == m then
			table.remove(self.shots, i)
		end
	end
	for i, f in self.fires.tiles do
		if f.by == m then
			self.fires.tiles[i] = nil
			self.fires.count -= 1
		end
	end
	for _, other in self.members do
		local mind = other.mind
		if mind then
			mind.patient, mind.lifting = nil, nil
		end
	end
	self.trails[m] = nil
end
-- Companions make up for missing players and make room for new ones.
local function fill(self: Game)
	if not self.friends then
		return
	end
	local players = 0
	for _, m in self.members do
		players += if m.mind then 0 else 1
	end
	local cap = self.partySlots or Config.maxPlayers
	local wanted = if players > 0 then math.max(0, cap - players) else 0
	-- Party size (web PARTY_MAX) is independent of Config.maxPlayers (Roblox server seats).
	local roster = Companion.roster
	for i, class in roster do
		local cid = Companion.idFor(i)
		local there: Member? = nil
		for _, m in self.members do
			there = if m.id == cid then m else there
		end
		if i <= wanted and not there then
			add(self, cid, class)
		elseif i > wanted and there then
			dismiss(self, there)
		end
	end
end

function Game.join(self: Game, id: number): Member
	local m = add(self, id)
	self.pilots[id] = id
	if not self.hostId then
		self.hostId = id
	end
	fill(self)
	return m
end

function Game.hostIdOf(self: Game): number?
	if self.hostId then
		for _, m in self.members do
			if m.id == self.hostId and not m.mind then
				return self.hostId
			end
		end
	end
	for _, m in self.members do
		if not m.mind then
			self.hostId = m.id
			return m.id
		end
	end
	return self.hostId
end

function Game.steer(self: Game, m: Member, dx: number, dy: number, seq: number?)
	if dx ~= dx then
		dx = 0
	end
	if dy ~= dy then
		dy = 0
	end
	local len = math.sqrt(dx * dx + dy * dy)
	if len > 1 then
		dx, dy = dx / len, dy / len
	end
	m.steerX, m.steerY = dx, dy
	if seq then
		m.inputSeq = seq
	end
end

local QUEUE_CAP = 48
type QueuedMove = { seq: number, dx: number, dy: number, crouch: boolean, sprint: boolean, jump: boolean, face: number? }

local function clampSteer(dx: number, dy: number): (number, number)
	if type(dx) ~= "number" or dx ~= dx then
		dx = 0
	end
	if type(dy) ~= "number" or dy ~= dy then
		dy = 0
	end
	local len = math.sqrt(dx * dx + dy * dy)
	if len > 1 then
		dx, dy = dx / len, dy / len
	end
	return dx, dy
end

-- Copy the player's last processed seq onto the body they are about to walk.
local function adoptMoveSeq(from: Member?, to: Member)
	if not from or from == to then
		return
	end
	to.inputSeq = math.max(to.inputSeq or 0, from.inputSeq or 0)
	from.moveQueue = {}
	to.moveQueue = {}
end

-- Numbered locomotion sample. Clients send only inputs (never a position).
-- Queues until Game.step so a burst cannot skip a jump or a stop, and seq is
-- acknowledged only after the sample is processed (at most one per sim tick).
function Game.applyMove(self: Game, m: Member, seq: number, dx: number, dy: number, crouch: boolean, sprint: boolean, jump: boolean, face: number?): boolean
	if type(seq) ~= "number" or seq ~= seq or seq < 1 then
		return false
	end
	local last = m.inputSeq or 0
	if seq <= last then
		return false
	end
	if seq > last + QUEUE_CAP then
		return false
	end
	dx, dy = clampSteer(dx, dy)
	local q = m.moveQueue :: { QueuedMove }?
	if q == nil then
		q = {}
		m.moveQueue = q
	end
	for _, s in q do
		if s.seq == seq then
			return false
		end
	end
	local faceOk: number? = nil
	if type(face) == "number" and face == face and math.abs(face) < 20 then
		faceOk = face
	end
	if #q >= QUEUE_CAP then
		-- Keep the rate limit, but do not throw away a jump or a full stop.
		local tail = q[#q]
		if jump then
			tail.jump = true
		end
		if dx == 0 and dy == 0 then
			tail.dx, tail.dy = 0, 0
		end
		return false
	end
	local at = #q + 1
	for i, s in q do
		if seq < s.seq then
			at = i
			break
		end
	end
	table.insert(q, at, {
		seq = seq,
		dx = dx,
		dy = dy,
		crouch = crouch == true,
		sprint = sprint == true,
		jump = jump == true,
		face = faceOk,
	})
	return true
end

-- Spend at most one queued sample. Seq advances only here, so a burst cannot
-- ack a jump the sim has not taken.
local function takeQueuedMove(self: Game, m: Member)
	local q: { QueuedMove }? = m.moveQueue :: { QueuedMove }?
	local last = m.inputSeq or 0
	while q and #q > 0 and q[1].seq <= last do
		table.remove(q, 1)
	end
	if not q or #q == 0 then
		m.moveInbox = 0
		return
	end
	local s: QueuedMove = table.remove(q, 1) :: QueuedMove
	self:steer(m, s.dx, s.dy, s.seq)
	if s.face ~= nil then
		m.face = s.face
	end
	self:crouch(m, s.crouch, s.sprint)
	m.sprintHeld = s.sprint
	if s.sprint then
		m.sprinting = true
	end
	if s.jump then
		self:jump(m)
	end
	m.moveInbox = 1
end

function Game.pilotId(self: Game, userId: number): number
	return self.pilots[userId] or userId
end

function Game.pilotOf(self: Game, userId: number): Member?
	local want = self:pilotId(userId)
	for _, m in self.members do
		if m.id == want then
			return m
		end
	end
	return nil
end

function Game.memberFor(self: Game, userId: number): Member?
	for _, m in self.members do
		if m.id == userId then
			return m
		end
	end
	return nil
end

function Game.piloted(self: Game, m: Member): boolean
	for _user, id in self.pilots do
		if id == m.id then
			return true
		end
	end
	return false
end

local function pilotTaken(self: Game, memberId: number, except: number): boolean
	for uid, pid in self.pilots do
		if uid ~= except and pid == memberId then
			return true
		end
	end
	return false
end

local function switchable(self: Game, userId: number): { Member }
	local list: { Member } = {}
	local knight = self:memberFor(userId)
	if knight and standing(knight) and not knight.dead then
		table.insert(list, knight)
	end
	for _, m in self.members do
		if m.mind and standing(m) and not m.dead and not pilotTaken(self, m.id, userId) then
			table.insert(list, m)
		end
	end
	-- Web ~ walks party array order (knight, then companions as joined: mage, cleric, barbarian).
	-- Do not sort by id: companion ids are negative, so id-order jumped knight → barbarian.
	return list
end

-- Portrait, ~, and "Let me take over": health / swing / guard stay on each body.
local function takeOver(self: Game, userId: number, next: Member): boolean
	if not standing(next) or next.dead then
		return false
	end
	local knight = self:memberFor(userId)
	if not knight then
		return false
	end
	if next.mind then
		if pilotTaken(self, next.id, userId) then
			return false
		end
	elseif next ~= knight then
		return false
	end
	local prev = self:pilotOf(userId)
	if prev == next then
		return true
	end
	adoptMoveSeq(prev, next)
	if prev and prev ~= next then
		-- js/10-input.js switchControl: the body you leave drops the guard; swing/reload/hp stay on it.
		prev.guard, prev.blocking = false, false
		if prev.playing then
			prev.playing = false
		end
	end
	-- js/43-downed.js takeControl: clearOrders on the body you take; rts stay.
	Orders.clearNow(next)
	knight.auto = next.id ~= knight.id
	if next.id == knight.id then
		local parked = knight :: any
		parked._autoMind = nil
		table.insert(self.news, { "snap", userId, knight.x, knight.y })
	end
	self.pilots[userId] = next.id
	table.insert(self.news, { "pilot", userId, next.id })
	return true
end

function Game.takeOver(self: Game, userId: number, targetId: number): boolean
	for _, m in self.members do
		if m.id == targetId then
			return takeOver(self, userId, m)
		end
	end
	return false
end

-- ~ : the next party member you may control (your Knight and free companions), party order.
function Game.switch(self: Game, userId: number)
	local order = switchable(self, userId)
	if #order < 2 then
		return
	end
	local now = self:pilotId(userId)
	local at = 1
	for i, m in order do
		if m.id == now then
			at = i
			break
		end
	end
	takeOver(self, userId, order[at % #order + 1])
end

function Game.order(self: Game, userId: number, targetId: number, orderId: string, extra: any, everyone: boolean?): boolean
	local ctrl = self:pilotOf(userId) or self:memberFor(userId)
	if not ctrl then
		return false
	end
	local target: Member? = nil
	for _, m in self.members do
		if m.id == targetId then
			target = m
			break
		end
	end
	if not target then
		return false
	end
	if orderId == "control" then
		return takeOver(self, userId, target)
	end
	if not target.mind then
		return false
	end
	local crew: { Member } = { target }
	if everyone == true then
		crew = {}
		for _, m in self.members do
			if m.mind and standing(m) then
				table.insert(crew, m)
			end
		end
	end
	local function one(who: Member): boolean
		if orderId == "attack" and type(extra) == "number" then
			return Orders.attackFoe(self :: any, who, extra)
		end
		if orderId == "go" and type(extra) == "table" then
			return Orders.goHold(self :: any, who, extra.x, extra.y)
		end
		-- DO NOW ability (extra nil). The same ids as ON THEIR OWN toggles pass a boolean `extra`.
		if
			extra == nil
			and (
				orderId == "shoulderCharge"
				or orderId == "throwingAxe"
				or orderId == "markTarget"
				or orderId == "swivelGun"
				or orderId == "glyphTurret"
				or orderId == "quickBarricade"
			)
		then
			return self:ability(who)
		end
		if orderId == "useHeal" then
			self:heal(who)
			return true
		end
		if Orders.apply(self :: any, who, ctrl, orderId, extra) then
			return true
		end
		return false
	end
	local ok = false
	for _, who in crew do
		if one(who) then
			ok = true
		end
	end
	return ok
end

local applyHeal: (self: Game, by: Member, to: Member, amount: number) -> number

local function ensureSlots(m: Member)
	local book: { [string]: boolean }? = nil
	if m.stats ~= nil then
		book = m.stats.spells
	end
	if not m.mind and not (book and next(book)) and not Divine.rite(m) and Magic.classOf(m) ~= "mage" then
		return
	end
	-- F4 All spells: every web id is on the wheel, not only the first eight alphabetically.
	if (m :: any).devSpells == true then
		m.slots = Magic.ids()
		if not m.spell or m.spell == "" then
			m.spell = m.slots[1]
		end
		return
	end
	local n = (Numbers :: any).spellSlots or 8
	local limit = Magic.maxSpecials(m.level)
	local a = m :: any
	local fresh = not m.slots or a.slotsBuilt ~= m.slots
	-- what was just learned takes a free place; what the player took off stays off
	if not fresh and a.newSpells then
		for _, id in a.newSpells do
			if not table.find(m.slots :: any, id) and not Magic.isSpecial(id) then
				for i = 1, n do
					if not (m.slots :: any)[i] then
						(m.slots :: any)[i] = id
						break
					end
				end
			end
		end
		a.slotLimit = -1
	end
	a.newSpells = nil
	if not fresh and limit <= (a.slotLimit or 0) and not (Divine.rite(m) and a.slotLevel ~= m.level) then
		return
	end
	local known: { string } = {}
	local mage = Magic.classOf(m) == "mage"
	for id, on in book or {} do
		-- a kit's list carries other classes' spells; a Mage's wheel takes only a Mage's
		if on and (not mage or require("./SpellWheel").catOpen(id, "mage")) then
			table.insert(known, id)
		end
	end
	-- the starter holds the first place (web startingSpells)
	table.sort(known, function(a, b)
		if (a == "fire_bolt") ~= (b == "fire_bolt") then
			return a == "fire_bolt"
		end
		return a < b
	end)
	if Divine.rite(m) then
		-- a rite's spells open by level; the kit's old clerical list is not used
		known = Divine.wheel(m)
		fresh = fresh or a.slotLevel ~= m.level
		a.slotLevel = m.level
	end
	local slots: { any } = if fresh and not (Divine.rite(m) and m.slots) then table.create(n) else m.slots :: any
	local specials = 0
	for i = 1, n do
		if slots[i] and Magic.isSpecial(slots[i]) then
			specials += 1
		end
	end
	-- everyday spells take their places first; specials only as many as the level allows (web slotSpell)
	for _, special in { false, true } do
		for _, id in known do
			if Magic.isSpecial(id) == special and not table.find(slots, id) and (fresh or special) and (not special or specials < limit) then
				for i = 1, n do
					if not slots[i] then
						slots[i] = id
						specials += if special then 1 else 0
						break
					end
				end
			end
		end
	end
	m.slots = slots
	a.slotsBuilt, a.slotLimit = slots, limit
	if not m.spell then
		m.spell = m.slots[1]
	end
end

function Game.spellWheelCsv(m: Member): string
	ensureSlots(m)
	local SpellWheel = require("./SpellWheel")
	local slots: { string? } = if m.slots then m.slots else {}
	return SpellWheel.encode(slots)
end

function Game.pickSpell(self: Game, m: Member, spellId: string, index: number?)
	ensureSlots(m)
	if index and m.slots and m.slots[index] then
		m.spell = m.slots[index]
	elseif spellId ~= "" and Magic.knows(m, spellId) then
		m.spell = spellId
	elseif spellId ~= "" then
		m.spell = spellId
	end
end

local function wheelFollowsHand(m: Member)
	if not m.slots then
		return
	end
	local on = false
	for _, id in m.slots do
		if id == m.spell then
			on = true
			break
		end
	end
	if not on then
		local SpellWheel = require("./SpellWheel")
		local id = SpellWheel.cycle(m.slots, 0)
		m.spell = id
	end
end

local function foeNear(self: Game, m: Member): boolean
	for _, z in self.zombies do
		if z.hp > 0 and apart(z, m) < Magic.swapRange then
			return true
		end
	end
	return false
end

-- Web placeSpell: a known spell goes on place i; one already on the wheel swaps.
function Game.placeSpell(self: Game, m: Member, spellId: string, index: number): boolean
	ensureSlots(m)
	if type(spellId) ~= "string" or spellId == "" or type(index) ~= "number" then
		return false
	end
	local i = index // 1
	if i < 1 or not m.slots then
		return false
	end
	if not Magic.knows(m, spellId) then
		return false
	end
	local SpellWheel = require("./SpellWheel")
	local cls = Magic.classOf(m)
	if not SpellWheel.catOpen(spellId, cls, (m :: any).devSpells == true) then
		return false
	end
	local old = m.slots[i]
	if not table.find(m.slots, spellId) and (Magic.isSpecial(spellId) or (old and Magic.isSpecial(old))) and (m :: any).devSpells ~= true then
		if foeNear(self, m) then
			table.insert(self.news, { "wheelDenied", m.id, "Cannot swap specials while enemies are near" })
			return false
		end
		local count = 0
		for k = 1, (Numbers :: any).spellSlots or 8 do
			local id = m.slots[k]
			count += if k ~= i and id and Magic.isSpecial(id) then 1 else 0
		end
		local limit = Magic.maxSpecials(m.level)
		if Magic.isSpecial(spellId) and count >= limit then
			local said = if limit == 0 then "Specials unlock at level 5" else `Max {limit} special{if limit > 1 then "s" else ""} on the wheel`
			table.insert(self.news, { "wheelDenied", m.id, said })
			return false
		end
	end
	if not SpellWheel.place(m.slots, spellId, i) then
		return false
	end
	wheelFollowsHand(m)
	return true
end

-- Web takeOffSpell: the last spell stays.
function Game.takeOffSpell(self: Game, m: Member, index: number): boolean
	ensureSlots(m)
	if type(index) ~= "number" or not m.slots then
		return false
	end
	local SpellWheel = require("./SpellWheel")
	local old = m.slots[index // 1]
	if old and Magic.isSpecial(old) and (m :: any).devSpells ~= true and foeNear(self, m) then
		table.insert(self.news, { "wheelDenied", m.id, "Cannot swap specials while enemies are near" })
		return false
	end
	if not SpellWheel.takeOff(m.slots, index // 1) then
		return false
	end
	wheelFollowsHand(m)
	return true
end

local function memberById(self: Game, id: number?): Member?
	if not id then
		return nil
	end
	for _, p in self.members do
		if p.id == id then
			return p
		end
	end
	return nil
end

local function aimPoint(self: Game, m: Member, slot: number, tx: number?, ty: number?): (number, number, Common.Zombie?)
	if slot > 0 then
		for _, z in self.zombies do
			if z.slot == slot then
				return z.x, z.y, z
			end
		end
	end
	if tx and ty then
		return tx, ty, nil
	end
	return m.x + math.cos(m.face) * 4, m.y + math.sin(m.face) * 4, nil
end

function Game.cancelSpell(self: Game, m: Member)
	Divine.cancel(self, m)
	local mind = Magic.caster(m)
	if mind then
		Magic.endStream(m)
	end
	Fire.finish(self :: any, m)
end

function Game.setGod(self: Game, on: boolean)
	self.devGod = on == true
	table.insert(self.news, Dev.godNews(self.devGod))
end

function Game.unlockSpells(self: Game, m: Member): number
	local n = Dev.unlockAll(m)
	ensureSlots(m)
	table.insert(self.news, { "devSpells", m.id, n })
	return n
end

-- Web: hold left click to aim (or channel), let go to cast instant bolts. No zombie under the cursor is required.
function Game.cast(self: Game, m: Member, spellId: string, slot: number, allyId: number?, tx: number?, ty: number?, held: boolean?)
	if not standing(m) or m.stun > 0 then
		return
	end
	local id = if spellId ~= "" then spellId else m.spell or ""
	if id == "" then
		return
	end
	ensureSlots(m)
	local s = Magic.spec(id)
	if not s then
		return
	end
	local ax, ay, foe = aimPoint(self, m, slot, tx, ty)
	m.face = math.atan2(ay - m.y, ax - m.x)
	local down = held == true
	local a = m :: any
	if down and not Divine.spells[id] and (a.cast or a.barrierPen or m.healOn) then
		Divine.cancel(self, m)
	end
	-- a special spell is cast from the wheel, where the level limits it
	if Magic.isSpecial(id) and (m :: any).devSpells ~= true and not (m.slots and table.find(m.slots, id)) then
		return
	end
	local mindNow = Magic.caster(m)
	local left = mindNow and mindNow.cooldowns[id] or 0
	if left > 0 and down and self.clock >= ((m :: any).cdSaid or 0) then
		(m :: any).cdSaid = self.clock + 1.5
		table.insert(self.news, { "spellWait", m.id, id, math.ceil(left) })
	end
	if id == "firewall" then
		if not down then
			Fire.finish(self :: any, m)
		elseif Magic.knows(m, id) and left <= 0 and m.stun <= 0 then
			Fire.lay(self :: any, m, if tx then tx else ax, if ty then ty else ay, s, function(tiles: number): boolean
				return Magic.pay(m, s.manaPerTile * tiles)
			end)
		end
		return
	end

	if Divine.spells[id] then
		local px, py = if tx then tx else ax, if ty then ty else ay
		Divine.cast(self, RULES, m, id, down, px, py, memberById(self, allyId))
		return
	end
	if id == "firebolt" or id == "stream" or id == "water" then
		local mind = Magic.caster(m)
		if not down then
			Magic.endStream(m)
			return
		end
		if mind and Magic.ready(m, id, 0) then
			local at: { x: number, y: number, hp: number? } = if foe then foe else { x = ax, y = ay }
			if mind.stream and (mind.stream :: any).kind == id then
				mind.stream.at = at
				mind.stream.left = 1
			else
				Magic.endStream(m)
				mind.stream = { at = at, left = 1, tick = 0 }
				;(mind.stream :: any).kind = id
			end
		end
		return
	end
	if id == "big_heal" then
		if down then
			return
		end
		local reach = s.range or 5
		local rad = s.radius or 1.3
		local who: Member? = nil
		local worst = math.huge
		for _, p in self.members do
			if standing(p) and Common.apart(p, { x = ax, y = ay }) <= rad + p.size and Common.apart(p, m) <= reach then
				local need = if p.hp < p.maxHp then p.hp / p.maxHp else 1 + Common.apart(p, { x = ax, y = ay })
				if p.hp < p.maxHp and need < worst then
					who, worst = p, need
				end
			end
		end
		if not who then
			return
		end
		if not Magic.ready(m, id, 0) or not Magic.pay(m, s.mana * Perks.triage(m, who)) then
			return
		end
		local mind = Magic.caster(m)
		if mind then
			mind.cooldowns.big_heal = s.cooldown
		end
		applyHeal(self, m, who, (s.heal or 28) + (s.healPerLevel or 0) * (m.level - 1))
		table.insert(self.news, { "bless", who.x, who.y, 0.8, m.id })
		return
	end
	if Magic.bolt(id) or id == "lightning" or id == "air" then
		if down then
			return
		end
		if Magic.ready(m, id, 0) then
			(self :: any)._rules = RULES
			Magic.cast(self :: any, m, id, if foe then foe else { x = ax, y = ay })
		end
	end
end

function Game.castSpell(self: Game, m: Member, spellId: string, slot: number, tx: number?, ty: number?)
	self:cast(m, spellId, slot, nil, tx, ty, false)
end

function Game.build(self: Game, m: Member, kind: string, tx: number, ty: number, mat: string)
	local wood, iron = Fort.cost(kind, mat)
	if self.kit.wood < wood or self.kit.iron < iron then
		return false
	end
	local f = Fort.place(kind, tx + 0.5, ty + 0.5, mat, m.level, m)
	if not f then
		return false
	end
	self.kit.wood -= wood
	self.kit.iron -= iron
	self.flow, self.flowRun = nil, nil
	table.insert(self.news, { "build", m.id, kind, tx, ty })
	return true
end

function Game.buySkill(self: Game, m: Member, nodeId: any)
	-- "equip:id" puts a learned ability on its key
	local equip = if type(nodeId) == "string" then string.match(nodeId, "^equip:(%w+)$") else nil
	if equip then
		local a = m :: any
		if Paths.has(m, equip) then
			a.pathPick = equip
			return true
		end
		return false
	end
	if ClassTree.buy(m, nodeId) then
		table.insert(self.news, { "skill", m.id, nodeId })
		return true
	end
	if Perks.buy(m, nodeId) then
		table.insert(self.news, { "skill", m.id, nodeId })
		return true
	end
	if not Skills.buy(m, nodeId) then
		return false
	end
	local bought = Skills.treeFor(Skills.classOf(m)).byId[tostring(nodeId)]
	learned(m, bought.spell)
	ensureSlots(m)
	table.insert(self.news, { "skill", m.id, nodeId })
	return true
end
function Game.leave(self: Game, id: number)
	self.pilots[id] = nil
	if self.hostId == id then
		self.hostId = nil
	end
	for _, m in self.members do
		if m.id == id then
			dismiss(self, m)
			break
		end
	end
	fill(self)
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

-- Web aimSwing: with a target, stop near the end of the weapon's reach.
local function aimLunge(self: Game, m: Member)
	local step = m.swing:step()
	if not step then
		m.glideFwd, m.glideSide, m.glideCovered = 0, 0, 0
		return
	end
	local A = m.swing.combo
	local dist: number? = nil
	local foeSize: number? = nil
	if m.aimed > 0 then
		for _, z in self.zombies do
			if z.slot == m.aimed and z.hp > 0 then
				dist = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
				foeSize = z.kind.size
				break
			end
		end
	end
	m.glideFwd, m.glideSide = Melee.planLunge(m, step, A, dist, foeSize)
	m.glideCovered = 0
end

local POSE_CAP_SECONDS = 0.2

local function snapPoses(self: Game)
	local snap = { clock = self.clock, seq = {} :: { [number]: number }, mem = {} :: { [number]: any }, zom = {} :: { [number]: any } }
	for _, mem in self.members do
		snap.seq[mem.id] = mem.inputSeq or 0
		snap.mem[mem.id] = { x = mem.x, y = mem.y, z = mem.z or 0, face = mem.face }
	end
	for _, z in self.zombies do
		snap.zom[z.slot] = { x = z.x, y = z.y }
	end
	local ring = self.poseRing
	table.insert(ring, snap)
	local cap = math.ceil(POSE_CAP_SECONDS * Config.simRate) + 1
	while #ring > cap do
		table.remove(ring, 1)
	end
end

local function poseAt(self: Game, m: Member, seq: number?): any?
	if type(seq) ~= "number" then
		return nil
	end
	local ring = self.poseRing
	local exact: any = nil
	local older: any = nil
	for _, snap in ring do
		if self.clock - snap.clock > POSE_CAP_SECONDS + 1e-4 then
			continue
		end
		local s = snap.seq[m.id]
		if type(s) ~= "number" then
			continue
		end
		-- First (oldest) snap at this seq: later idle ticks keep the same seq but a new pose.
		if s == seq and exact == nil then
			exact = snap
		elseif s < seq then
			older = snap
		end
	end
	return exact or older
end

local function beginSwing(self: Game, m: Member, face: number, held: boolean)
	local share = m.stamina / m.maxStamina
	if not pay(m, costOf(m, Gear.swingCostPoints(m)), 0.7) then
		table.insert(self.news, { "winded", m.id })
		CombatLog.push({ ev = "refuse", kind = "winded", dst = m.id, seq = (m :: any).cutSeq })
		return
	end
	-- Web startSwing + choreograph: combo from the equipped weapon, not a parent-kit film.
	local live = Melee.comboOf(m)
	;(m :: any).liveMelee = live ~= nil
	if live then
		m.swing.combo = live
	end
	local haste = 1 + m.stats.haste + KnightSkills.attackSpeedBonus(m) + Companion.rage(m) * Rage.attackSpeed
	if not live then
		haste *= Gear.hasteScale(m)
	end
	local quick = quickness(m)
	m.swing:begin(face, held, share, quick, haste, 1 - math.min(0.5, m.stats.windup))
	m.face = face
	m.hit, m.struck, m.refunded = {}, 0, 0
	local K = if quick == Hot.riposteWindup then Melee.knightRiposteKit(m) else nil
	m.knightRip = K
	;(m :: any).riposteAnnounced = nil
	if K then
		local light = 1 - math.min(0.5, m.stats.windup)
		Melee.applyKnightRiposteSwing(m.swing, haste, light, K)
		local step = Melee.knightRiposteStep(K)
		local dist: number? = nil
		local foeSize: number? = nil
		if m.aimed > 0 then
			for _, z in self.zombies do
				if z.slot == m.aimed and z.hp > 0 then
					dist = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
					foeSize = z.kind.size
					break
				end
			end
		end
		m.glideFwd, m.glideSide = Melee.planLunge(m, step, m.swing.combo, dist, foeSize)
		m.glideCovered = 0
	else
		aimLunge(self, m)
	end
	local flags = 0
	if quick == Hot.riposteWindup then
		flags = bit32.bor(flags, 1)
	end
	if K then
		flags = bit32.bor(flags, 2)
	end
	table.insert(self.news, { "swing", m.id, m.swing.n, face, flags })
end

-- Web startFlurryThrust / knightWheelSwing: clocks, no combo stamina pay.
local function beginSpecialCut(self: Game, m: Member, wind: number, strike: number, rec: number, dmg: number, reach: number, arc: number)
	m.swing.n = 1
	m.swing.t = 0
	m.swing.wind = wind
	m.swing.strike = strike
	m.swing.recover = rec
	m.swing.face = m.face
	m.swing.held = false
	m.swing.queued = false
	m.swing.freeze = 0
	m.swing.vigor = 1
	m.swing.quick = 1
	m.hit, m.struck, m.refunded = {}, 0, 0
	;(m :: any).specialAtk = { dmg = dmg, reach = reach, arc = arc, land = 0 }
	table.insert(self.news, { "swing", m.id, 1, m.face, 0 })
end

local function beginFlurryThrust(self: Game, m: Member)
	local it = Gear.item(Gear.weaponOf(m))
	local reach = (if it and it.reach then it.reach else 1.62) * Gear.reachScale(m)
	local dmg = KnightSkills.flurryDamage(m, 1, m.stats.damage, Companion.rage(m) * Rage.damage)
	beginSpecialCut(self, m, 0.04, 0.1, 0.04, dmg, reach, 0.48)
end

local function beginWheelCut(self: Game, m: Member)
	local W = KnightSkills.wheelCfg()
	local dmg = KnightSkills.wheelDamage(m, 1, m.stats.damage, Companion.rage(m) * Rage.damage)
	beginSpecialCut(self, m, 0.02, 0.12, 0.06, dmg, KnightSkills.wheelReach(m), W.arc or 3.6)
end

-- Web startKnightExecSwing: clocks from sword.knightExecution / speed; no combo stamina.
local function beginExecution(self: Game, m: Member, foe: Zombie)
	local wind, strike, rec = KnightExec.clocks(m)
	m.face = math.atan2(foe.y - m.y, foe.x - m.x)
	m.knightExec = { foe = foe, resolved = false }
	m.blocking = false
	m.parry = 0
	m.flurry = nil
	m.swing.n = 1
	m.swing.t = 0
	m.swing.wind = wind
	m.swing.strike = strike
	m.swing.recover = rec
	m.swing.face = m.face
	m.swing.held = false
	m.swing.queued = false
	m.swing.freeze = 0
	m.swing.vigor = 1
	m.swing.quick = 1
	m.hit, m.struck, m.refunded = {}, 0, 0
	m.glideFwd = KnightExec.lunge(m, foe)
	m.glideSide, m.glideCovered = 0, 0
	table.insert(self.news, { "swing", m.id, 1, m.face, 4 })
end

local function fireBolt(self: Game, m: Member, x: number, y: number, face: number, damage: number, range: number, pierce: number, speed: number, tag: string, explode: number?)
	local c, sn = math.cos(face), math.sin(face)
	self.shotId += 1
	local shot: Common.Shot = {
		id = self.shotId,
		spell = tag,
		-- js/07-combat.js arrows/bullets spawn on the shooter; spell bolts keep the 0.4 muzzle.
		x = x + c * (if tag == "bow" or tag == "crossbow" or tag == "musket" then 0 else 0.4),
		y = y + sn * (if tag == "bow" or tag == "crossbow" or tag == "musket" then 0 else 0.4),
		goX = c * speed,
		goY = sn * speed,
		left = range / math.max(1, speed),
		-- js/07-combat.js arrows/bullets r: 0.15; ballista/turret keep a fatter bolt.
		size = if tag == "bow" or tag == "crossbow" or tag == "musket" then 0.15 else 0.35,
		by = m,
		pierce = pierce,
		hurt = damage,
		seen = {},
		heavy = tag == "crossbow",
	}
	if (tag == "bow" or tag == "musket") and m.sprinting and Gear.classOf(m) == "ranger" then
		(shot :: any).sprintShot = true
	end
	if explode and explode > 0 then
		(shot :: any).explode = explode
	end
	-- js/07-combat.js: every bolt/arrow/bullet gets aimProjectile3D so trees and ledges miss by height.
	Magic.aimShot(shot, m, m.x + c * range, m.y + sn * range, speed, face)
	table.insert(self.shots, shot)
	table.insert(self.news, { "shot", shot.id, tag, shot.x, shot.y, shot.goX, shot.goY, m.id })
end

local function shootCrossbow(self: Game, m: Member, face: number)
	if (m.reload or 0) > 0 then
		return
	end
	local id = Gear.weaponOf(m)
	if not pay(m, costOf(m, Gear.swingCostPoints(m)), 0.7) then
		table.insert(self.news, { "winded", m.id })
		return
	end
	local sway = (math.random() * 2 - 1) * Crossbow.spread(m.aimTime, m.crouch == true)
	local aim = face + sway
	m.face = face
	m.reload = Crossbow.reloadSeconds(id, m.level)
	if not m.mind then
		m.xb = Crossbow.newLoad()
	end
	fireBolt(self, m, m.x, m.y, aim, Crossbow.damage(m), Crossbow.range(), Crossbow.maxTargets(id) - 1 + Waves.latePierce(self.mode, self.wave), Crossbow.speed(), "crossbow")
	m.firedAt = self.clock
	table.insert(self.news, { "bolt", m.id, aim })
end

local function shootBow(self: Game, m: Member, face: number)
	local free = m.rangerSk ~= nil and ((m.rangerSk.instantShots or 0) > 0 or (m.rangerSk.quickstepT or 0) > 0)
	if (m.reload or 0) > 0 and not free then
		return
	end
	local quick = (m.quickNockT or 0) > 0 and m.level >= (Numbers.levels.spike or 5)
	local ready = m.rangerSk ~= nil and ((m.rangerSk.instantShots or 0) > 0 or (m.rangerSk.quickstepT or 0) > 0)
	if not m.bowDrawing and not quick and not ready then
		return
	end
	if not pay(m, costOf(m, Gear.swingCostPoints(m)), 0.7) then
		table.insert(self.news, { "winded", m.id })
		return
	end
	if Ranger.instant(m) then
		quick = true
	end
	local bm = Bow.metrics(if quick then 0.55 else m.bowDraw, 1)
	local sway = bm.sway + (math.random() * 2 - 1) * bm.spread
	local aim = face + sway
	local speed = Bow.shotSpeed(m) * Bow.speedFrac(bm.power)
	m.face = face
	m.reload = Bow.reloadOf(m)
	m.bowDrawing = false
	m.bowDraw = nil
	m.quickNockT = 0
	fireBolt(self, m, m.x, m.y, aim, Bow.damage(m) * bm.power * Ranger.drawDamage(m, bm, 0.55), Bow.shotRange(m), Bow.maxTargets(m) - 1 + Ranger.drawPierce(m, bm, 0.55), speed, "bow")
	Ranger.loosed(self :: any, m, self.shots[#self.shots])
	m.firedAt = self.clock
	table.insert(self.news, { "bolt", m.id, aim })
end

local function shootMusket(self: Game, m: Member, face: number)
	if not Musket.loaded(m) then
		table.insert(self.news, { "xbSay", m.id, "Not loaded" })
		return
	end
	if not pay(m, costOf(m, Gear.swingCostPoints(m)), 0.7) then
		table.insert(self.news, { "winded", m.id })
		return
	end
	local spent = { explode = 0, pierce = 0, volley = 0 }
	if m.runes and Runes.mage(m) then
		spent = Runes.spend(m.runes)
	end
	local n = Runes.volleyCount(spent)
	local pierce = Musket.pierce(m) + Runes.pierceExtra(spent) + Waves.latePierce(self.mode, self.wave)
	local spread = Musket.spread(m.crouch == true)
	m.face = face
	m.loads = m.loads or {}
	m.loads[Gear.weaponOf(m)] = Musket.newLoad()
	for i = 1, n do
		local sway = (math.random() * 2 - 1) * spread
		local aim = face + sway
		local hurt = Musket.damage(m)
		if spent.volley > 0 then
			hurt *= 0.4
		end
		fireBolt(self, m, m.x, m.y, aim, hurt, Musket.range(), pierce, Musket.speed(), "musket", Runes.explodeRadius(spent))
	end
	m.firedAt = self.clock
	table.insert(self.news, { "bolt", m.id, face })
end

-- R toggles the reload widget. Returns a short tag for the HUD.
function Game.xbKey(_self: Game, m: Member): string
	if not Crossbow.held(m) or m.hp <= 0 then
		return "no"
	end
	if (m.reload or 0) <= 0 and not m.xb then
		return "loaded"
	end
	if not m.xb then
		m.xb = Crossbow.newLoad()
	end
	if m.xb.active then
		Crossbow.exit(m.xb, true)
		return "closed"
	end
	m.xb.active = true
	m.aimTime = nil
	return "pull"
end

function Game.xbMove(_self: Game, m: Member, dx: number, dy: number, _sx: number, _sy: number, _vw: number, _vh: number, _dt: number?): boolean
	if not m.xb or not m.xb.active then
		return false
	end
	local scale = Crossbow.gestureScale(m.level, m.crouch == true)
	if Crossbow.gesture(m.xb, dx, dy, scale) then
		m.reload = 0
		m.xb = nil
		return true
	end
	return false
end

-- The button goes down. The swing waits at the end of its wind-up until it is let go.
-- `seq` is the client's MoveSeq at the click, for lag-compensated cut (capped ~200 ms).
function Game.attack(self: Game, m: Member, face: number, aimed: number, seq: number?)
	if not standing(m) or m.stun > 0 or m.guard or m.knightExec then
		table.insert(self.news, { "winded", m.id })
		CombatLog.push({ ev = "refuse", kind = "blocked", dst = m.id, seq = seq })
		return
	end
	(m :: any).cutSeq = seq or m.inputSeq or 0
	m.pressing, m.nextFace, m.nextAimed = true, face, aimed
	if Crossbow.held(m) then
		shootCrossbow(self, m, face)
		return
	end
	if Musket.held(m) then
		if Bayonet.busy(m) then
			return
		end
		if Bayonet.fixed(m) then
			if not pay(m, costOf(m, Bayonet.T.staCost), 0.7) then
				table.insert(self.news, { "winded", m.id })
				return
			end
			if Bayonet.beginThrust(m) then
				table.insert(self.news, { "xbSay", m.id, "Thrust" })
			end
			return
		end
		shootMusket(self, m, face)
		return
	end
	if Bow.held(m) then
		shootBow(self, m, face)
		return
	end
	if m.playing == true or (Gear.classOf(m) == "bard" and (m.instrument or 0) > 0) then
		-- Bard: E has an instrument out; LMB held plays (js/63-bard.js).
		if (m.instrument or 0) > 0 then
			m.playing = true
			return
		end
	end
	if m.swing.n > 0 then
		m.swing.queued = true
	else
		m.aimed = aimed
		beginSwing(self, m, face, true)
	end
end
-- The button is let go, or a queued swing begins: this is where it goes.
function Game.strike(self: Game, m: Member, face: number, aimed: number)
	m.pressing, m.nextFace, m.nextAimed = false, face, aimed
	m.playing = false
	m.swing.held = false
	if m.swing.n > 0 and m.swing:through() < 0.2 then
		m.swing.face, m.face, m.aimed = face, face, aimed
		if m.knightRip then
			local step = Melee.knightRiposteStep(m.knightRip)
			local dist: number? = nil
			local foeSize: number? = nil
			if m.aimed > 0 then
				for _, z in self.zombies do
					if z.slot == m.aimed and z.hp > 0 then
						dist = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
						foeSize = z.kind.size
						break
					end
				end
			end
			m.glideFwd, m.glideSide = Melee.planLunge(m, step, m.swing.combo, dist, foeSize)
			m.glideCovered = 0
		else
			aimLunge(self, m)
		end
	end
end

function Game.block(_self: Game, m: Member, on: boolean, side: number)
	if Crossbow.held(m) then
		-- Web js/27-crossbow.js: RMB aims a crossbow; hip fire if the string is not raised.
		m.aiming = on
		if on then
			m.aimTime = m.aimTime or 0
		else
			m.aimTime = nil
		end
		m.guard = false
		m.blocking = false
		return
	end
	if Bow.held(m) then
		m.bowDrawing = on
		if on then
			m.bowDraw = m.bowDraw or 0
		else
			m.bowDraw = nil
		end
		m.guard = false
		m.blocking = false
		return
	end
	if on and ClassPaths.accent(_self, m) then
		return
	end
	if on and not m.guard then
		m.parry = Guard.parry
	end
	m.guard, m.side = on, side
end

-- Space only arms the web jump buffer. The sim spends it after this frame's ground blend (js/11-update.js).
function Game.jump(_self: Game, m: Member)
	if not standing(m) then
		return
	end
	m.jumpBufT = Stance.MOVE.jumpBuf
end

function Game.crouch(_self: Game, m: Member, on: boolean, sprinting: boolean)
	m.wantCrouch = on
	if sprinting then
		m.sprintHeld = true
		m.sprinting = true
	end
end

-- Belt slot 3 / key 3: js/04-world.js setTorch. Toggles eq.offhand torch.
-- E: Mage/Cleric wheel is client-side. Ranger marks, Engineer deploys, Bard cycles, Barbarian charges.
-- Where the player's cursor was when they pressed the key.
function Game.aimAt(_self: Game, m: Member, x: number, y: number)
	local a = m :: any
	a.aimX, a.aimY = x, y
end

-- One bolt of an Engineer's hand volley (Barrage with no gun near).
local function volleyOf(self: Game, m: Member): (number, number) -> ()
	return function(angle: number, damage: number)
		fireBolt(self, m, m.x, m.y, angle, damage, 9, 1, 17, "turret")
	end
end

function Game.pathAbility(self: Game, m: Member)
	if not standing(m) then
		return
	end
	if m.rangerSk then
		Ranger.kickOff(self :: any, RULES, m)
		return
	end
	local a = m :: any
	local x, y = a.aimX or m.x + math.cos(m.face), a.aimY or m.y + math.sin(m.face)
	ClassPaths.use(self, RULES, m, x, y, volleyOf(self, m))
end

-- A piloted Ranger's Kick Off (Y) and Heartseeker (Q).
function Game.rangerPath(self: Game, m: Member, heart: boolean)
	if not standing(m) then
		return
	end
	if heart then
		Ranger.heartseeker(m)
	else
		Ranger.kickOff(self :: any, RULES, m)
	end
end

function Game.ability(self: Game, m: Member, face: number?): boolean
	if not standing(m) then
		return false
	end
	if face then
		m.face = face
	end
	if Divine.rite(m) then
		return Divine.key(self, m)
	end
	local sub = if m.subclass and m.subclass ~= "" then m.subclass else nil
	-- a class picked on the menu has no mind, so the subclass says what they are
	local cls = Gear.classOf(m)
	local cd = if cls == "knight" then nil else Dev.ensureCaster(m).cooldowns
	if sub == "carpenter" then
		local aimX = m.x + math.cos(m.face) * 6
		local aimY = m.y + math.sin(m.face) * 6
		if cd and (cd.throwingAxe or 0) > 0 then
			return false
		end
		if not Companion.throwAxe(self :: any, m, aimX, aimY) then
			return false
		end
		if cd then
			cd.throwingAxe = 8
		end
		return true
	elseif cls == "ranger" then
		if Ranger.usesRain(m) then
			-- at the cursor, no farther than a mark reaches (web useClassAbility)
			local A = (Numbers :: any).rangerSkills.arrowRain
			local am = m :: any
			local x, y = am.aimX or m.x + math.cos(m.face) * 6, am.aimY or m.y + math.sin(m.face) * 6
			local d = math.sqrt((x - m.x) ^ 2 + (y - m.y) ^ 2)
			if d > A.markRange then
				x, y = m.x + (x - m.x) / d * A.markRange, m.y + (y - m.y) / d * A.markRange
			end
			return Ranger.arrowRain(self :: any, m, x, y)
		end
		if cd and (cd.markTarget or 0) > 0 then
			return false
		end
		local best: Zombie? = nil
		local bd = 14
		for _, z in self.zombies do
			if z.hp > 0 then
				local d = apart(z, m)
				local off = math.abs(turn(m.face, math.atan2(z.y - m.y, z.x - m.x)))
				if d < bd and off < 0.55 then
					best, bd = z, d
				end
			end
		end
		if not best then
			return false
		end
		for _, o in self.zombies do
			o.markT = 0
		end
		local mark = 8 + Perks.trait(m, "markTime")
		best.markT = mark
		m.markOn, m.markLeft = best, mark
		if cd then
			cd.markTarget = 12
		end
		table.insert(self.news, { "mark", m.id, best.slot })
		return true
	elseif cls == "engineer" then
		if cd and (cd.swivelGun or 0) > 0 then
			return false
		end
		local auto = m.subclass == "glyph_engineer"
		local g = Engineer.place(self.guns, m, auto)
		if not g then
			return false
		end
		if cd then
			cd.swivelGun = math.max(3, Engineer.spec(auto).cooldown * (1 - math.min(0.35, Perks.trait(m, "deployCd"))))
		end
		table.insert(self.news, { "turret", g.x, g.y, m.id, if auto then 1 else 0 })
		return true
	elseif cls == "bard" then
		m.instrument = Bard.nextIndex(m.instrument or 1)
		local inst = Bard.at(m.instrument or 1)
		table.insert(self.news, { "tune", m.id, inst.id, inst.name })
		return true
	elseif cls == "barbarian" then
		if cd and (cd.charge or 0) > 0 then
			return false
		end
		Companion.beginCharge(self :: any, m, Dev.ensureCaster(m), m.face)
		return true
	elseif cls == "knight" then
		local ok, note = KnightSkills.triggerAbility(m)
		if note then
			table.insert(self.news, { "say", m.id, note })
		end
		if ok and m.flurry then
			beginFlurryThrust(self, m)
		end
		return ok
	end
	return false
end

-- Web triggerKnightExecution: `;` / Exec. Server picks and resolves.
function Game.execution(self: Game, m: Member, face: number?, aimX: number?, aimY: number?): boolean
	if not standing(m) then
		return false
	end
	if face then
		m.face = face
	end
	if m.knightExec or (m.swing.n > 0) then
		return false
	end
	if not KnightSkills.hasExecution(m) or Gear.classOf(m) ~= "knight" then
		return false
	end
	local foe = KnightExec.pick(m, self.zombies, aimX, aimY)
	if not foe then
		table.insert(self.news, { "xbSay", m.id, "No execution target" })
		return false
	end
	beginExecution(self, m, foe)
	return true
end

function Game.execCue(self: Game, m: Member): number
	if m.knightExec then
		return 0
	end
	local foe = KnightExec.pick(m, self.zombies)
	return if foe then foe.slot else 0
end

-- Apply a menu-chosen class to a body. Companions keep a mind; the player does not.
local function applyOutfit(self: Game, who: Member, classId: string, asCompanion: boolean): string?
	if not MenuParty.allowed(classId) then
		return nil
	end
	local parent = MenuParty.parentOf(classId)
	if parent == "knight" then
		who.kit = nil
		if asCompanion then
			return nil
		end
		who.mind = nil
		who.subclass = "knight"
		who.size = Knight.size
		who.swing = Swing.new()
		who.runes = nil
		who.rts = nil
		fresh(who)
		local level = lead(self)
		setLevel(who, level)
		table.insert(self.news, { "class", who.id, "knight" })
		return "knight"
	end
	local kit = Companion.kit(parent)
	if not kit then
		return nil
	end
	who.kit = kit
	if asCompanion then
		who.mind = Companion.mind(parent)
		who.mind.potions = kit.potions
	else
		who.mind = nil
		if parent == "mage" then
			Dev.ensureCaster(who) -- holds their cooldowns and held spells
		end
	end
	who.subclass = classId
	who.size = kit.size
	who.swing = Swing.new(kit.combo, kit.combo.reset * 2)
	fresh(who)
	if classId == "musketeer" or classId == "mage_musketeer" then
		who.weapon = "musket"
		who.runes = if classId == "mage_musketeer" then Runes.new() else nil
	elseif classId == "bowman" then
		-- web knight.alternateItems: crossbow
		who.weapon = "crossbow"
		who.runes = nil
	elseif classId == "carpenter" then
		who.weapon = "one_handed_axe"
		who.runes = nil
	else
		who.runes = nil
	end
	who.rts = nil
	Orders.ensure(who)
	if classId == "nun" then
		who.weapon = Gear.defaultWeapon(who)
	end
	-- Kit combo is the parent class film (engineer was filmed as knight sword). Web startSwing uses the equipped weapon.
	local live = Melee.comboOf(who)
	if live then
		who.swing = Swing.new(live, live.reset * 2)
	end
	local level = lead(self)
	setLevel(who, level)
	table.insert(self.news, { "class", who.id, classId })
	return classId
end

-- Click a companion card to cycle that slot through the Waves roster (mage/cleric/barbarian/ranger/engineer/bard).
function Game.cycleClass(self: Game, id: number): string?
	local who: Member? = nil
	for _, m in self.members do
		if m.id == id then
			who = m
			break
		end
	end
	if not who or not who.mind then
		return nil
	end
	local CYCLE = { "mage", "cleric", "nun", "barbarian", "ranger", "bowman", "musketeer", "mage_musketeer", "engineer", "glyph_engineer", "carpenter", "bard" }
	local now = who.subclass or who.mind.class
	local at = 1
	for i, name in CYCLE do
		if name == now then
			at = i
			break
		end
	end
	return applyOutfit(self, who, CYCLE[at % #CYCLE + 1], true)
end

function Game.pickSlot(self: Game, userId: number, slot: number, looks: string?): boolean
	local host = self:hostIdOf()
	if host == userId then
		return false
	end
	self.guestPick[userId] = math.clamp(math.floor(slot), 2, MenuParty.MAX)
	if type(looks) == "string" and looks ~= "" then
		self.guestLooks[userId] = looks
	end
	return true
end

-- Boot menu: the host's chosen classes, subclasses and looks, checked against the allowed list.
-- Guests keep their own slot pick and looks; remaining slots are companions.
function Game.applyMenuParty(self: Game, coded: string): boolean
	local spec = MenuParty.decode(coded)
	if not spec then
		return false
	end
	self.partySlots = #spec.members
	fill(self)
	local player: Member? = nil
	local guests: { Member } = {}
	local bots: { Member } = {}
	for _, m in self.members do
		if m.mind then
			table.insert(bots, m)
		elseif not player then
			player = m
		else
			table.insert(guests, m)
		end
	end
	if not player then
		return false
	end
	if not applyOutfit(self, player, spec.members[1].subclass, false) then
		return false
	end
	self.waveSeed = spec.seed or 7
	self:setLooks(player, spec.members[1].looks)
	local claimed: { [number]: boolean } = { [1] = true }
	for _, g in guests do
		local want = self.guestPick[g.id]
		if not want or claimed[want] or want < 2 or want > #spec.members then
			want = nil
			for i = 2, #spec.members do
				if not claimed[i] then
					want = i
					break
				end
			end
		end
		if want and spec.members[want] then
			claimed[want] = true
			if applyOutfit(self, g, spec.members[want].subclass, false) then
				self:setLooks(g, self.guestLooks[g.id] or spec.members[want].looks)
			end
		end
	end
	local botI = 1
	for i = 2, #spec.members do
		if not claimed[i] then
			local bot = bots[botI]
			botI += 1
			if bot and applyOutfit(self, bot, spec.members[i].subclass, true) then
				self:setLooks(bot, spec.members[i].looks)
			end
		end
	end
	for i = botI, #bots do
		dismiss(self, bots[i])
	end
	return true
end

local function orbUser(m: Member): boolean
	return Orb.user(m)
end

function Game.orbOf(m: Member): string?
	return Orb.of(m)
end

local function twoHanded(m: Member): boolean
	local it = Gear.item(Gear.weaponOf(m))
	return it ~= nil and (it :: any).twoHanded == true
end

-- Web js/03-party.js light(): orb 3, else a torch in the offhand unless both hands are busy.
function Game.lightOf(m: Member): number
	if m.lamp and orbUser(m) then
		return 3
	end
	if m.lamp and m.eq.offhand and not twoHanded(m) and m.playing ~= true then
		return 3
	end
	return 0
end

local function setLamp(m: Member, on: boolean)
	if on and not orbUser(m) and not m.eq.offhand then
		for _, e in m.inv do
			local it = Inv.item(e.id)
			if it and it.type == "light" then
				Inv.equipFromGrid(m, e)
				break
			end
		end
		if not m.eq.offhand and not m.mind then
			m.eq.offhand = "torch"
		end
	end
	m.lamp = on and (orbUser(m) or m.eq.offhand ~= nil)
	m.torch = Game.lightOf(m) > 0 and not orbUser(m)
end

-- Belt slot 3 / key 3: js/04-world.js setTorch. Toggles the controlled member's offhand torch.
function Game.torch(_self: Game, m: Member, on: boolean?)
	local want = if on == nil then not (m.torch == true or m.lamp == true) else on
	if want then
		m.eq.offhand = m.eq.offhand or "torch"
	elseif m.eq.offhand == "torch" then
		m.eq.offhand = nil
	end
	setLamp(m, want)
end

-- L: your light and your companions' lights go on or off together (js/03-party.js toggleLight).
function Game.light(self: Game, by: Member)
	local mine: { Member } = {}
	for _, m in self.members do
		if m == by or m.mind then
			table.insert(mine, m)
		end
	end
	local any = false
	for _, m in mine do
		if m.lamp then
			any = true
			break
		end
	end
	local on = not any
	for _, m in mine do
		setLamp(m, on)
	end
	local shown = Game.lightOf(by)
	local tag = if on and not by.lamp then "noTorch" elseif on and shown <= 0 then "stowed" else if on then "on" else "off"
	table.insert(self.news, { "light", by.id, on, tag })
end

function Game.slideSpeed(m: Member, _dt: number): number
	local walkSp = walkOf(m)
	if m.sliding then
		return m.lastSp or m.slideSp
	end
	return if m.crouch then Stance.crouchSpeed(walkSp, m.stats.crouchSpeed) else walkSp
end

function Game.stepCrouch(self: Game, m: Member, dt: number)
	local walkSp = walkOf(m)
	-- lastX is snapped to x at the end of the previous step, so this frame's crouch must use lastSp (web vx/vy).
	local speed = m.lastSp or 0
	if m.sliding then
		speed = math.max(speed, m.slideSp)
	end
	local steered = (m.steerX or 0) ~= 0 or (m.steerY or 0) ~= 0
	local canSprint = (m.sprintHeld == true or m.sprinting) and steered and not m.blocking and m.swing.n == 0 and m.stamina > 0
	local aheadX = m.x + math.cos(m.face) * 0.65
	local aheadY = m.y + math.sin(m.face) * 0.65
	local downhill = Field.height(aheadX, aheadY) < Field.height(m.x, m.y) - 0.1
	local beforeSlide = m.sliding
	local out = Stance.tick(m, {
		dt = dt,
		walkSp = walkSp,
		wantCrouch = m.wantCrouch,
		canSprint = canSprint,
		speed = speed,
		grounded = SimMove.onGround(m),
		inWater = Field.water(m.x, m.y),
		blocking = m.blocking,
		stamina = m.stamina,
		downhill = downhill,
		crouchExtra = m.stats.crouchSpeed,
		aiming = m.aiming == true,
	})
	if out.startedSlide then
		pay(m, costOf(m, Stance.slideCost()), Numbers.jump.delay)
	elseif m.sliding and beforeSlide then
		m.stamina = math.max(0, m.stamina - costOf(m, Stance.slideCostPerSec()) * dt)
		m.rest = math.max(m.rest, 0.25)
	end
	-- slideSp stays the sprint the slide started from (web m.slideSp). Current speed is lastSp / out.pace.
	if m.sliding then
		m.lastSp = out.pace
	end
	local crouch = Stance.crouchData()
	if m.crouch and not m.sliding and crouch and m.rest <= 0 and not m.blocking then
		local regen = (Knight.regen + m.stats.staminaRegen) * m.maxStamina / Scale.reference * dt
		m.stamina = math.min(m.maxStamina, m.stamina + regen * (crouch.regen - 1) * Divine.staminaGain(m))
	end
	if Fort.work(m, dt) then
		self.flow = nil
	end
end

function Game.bandage(self: Game, m: Member)
	if not standing(m) or (m.hp >= m.maxHp and m.infection <= 0) then
		return
	end
	if Inv.quickUse(m :: any, "bandage") then
		table.insert(self.news, { "bandage", m.id })
		return
	end
	if m.bandages <= 0 then
		return
	end
	m.bandages -= 1
	m.hp = math.min(m.maxHp, m.hp + Numbers.bandage.heal)
	m.infection = math.max(0, m.infection - Infection.itemPush)
	table.insert(self.news, { "bandage", m.id })
end

function Game.heal(self: Game, m: Member)
	if m.potions > 0 or Inv.countId(m :: any, "health_potion") > 0 then
		self:potion(m)
	else
		self:bandage(m)
	end
end

function Game.potion(self: Game, m: Member)
	if not standing(m) or (m.hp >= m.maxHp and m.infection <= 0) then
		return
	end
	local hp0 = m.hp
	if Inv.quickUse(m :: any, "health_potion") then
		table.insert(self.news, { "potion", m.id, shown(m.hp - hp0, fightLevel(self, m)) })
		return
	end
	if m.potions <= 0 then
		return
	end
	m.potions -= 1
	if m.mind then
		m.mind.potions = math.max(0, (m.mind.potions or 0) - 1)
	end
	local heal = Numbers.loot.potionHeal
	m.hp = math.min(m.maxHp, m.hp + heal)
	m.infection = math.max(0, m.infection - Infection.itemPush)
	table.insert(self.news, { "potion", m.id, shown(heal, fightLevel(self, m)) })
end

local function addXp(self: Game, m: Member, amount: number, evenDead: boolean?)
	if (m.dead and not evenDead) or m.level >= W.tiers.endless.maxLevel then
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

---------- healing ----------
-- How much of an infection the Clerics nearby hold back, up to all of it.
local function ward(self: Game, m: Member): number
	local best = 0
	for _, c in self.members do
		if c.mind and c.mind.class == "cleric" and standing(c) and apart(c, m) <= Infection.clericTiles then
			local power = if c.subclass == "nun" then (Numbers :: any).divine.clericalPower else 1
			best = math.max(best, c.level * power / Infection.fullWardLevel)
		end
	end
	return math.min(1, best)
end
-- A Cleric's healing also pushes an infection back, and is what they learn from.
local function heal(self: Game, by: Member, to: Member, amount: number): number
	local given = math.min(amount, to.maxHp - to.hp)
	if given > 0 then
		by.acted = true
		to.hp += given
		-- Steady Pulse: a second of healing is worth the whole amount of stamina
		local sta = Perks.trait(by, "healSta") * math.min(1, given / ((Numbers.levels :: any).traitHealStaHp or 2.5))
		to.stamina = math.min(to.maxStamina, to.stamina + sta)
		to.infection = math.max(0, to.infection - given / to.maxHp * Infection.healPush * (1 + ward(self, to)))
		if self.mode == "waves" then
			ShareXp.heal(self, by, given / to.maxHp)
		else
			addXp(self, by, given * C.magic.xpPerHeal)
		end
		table.insert(self.news, { "heal", to.id, shown(given, fightLevel(self, to)) })
	elseif to.infection > 0 then
		by.acted = true
		to.infection = math.max(0, to.infection - Infection.healPush * (1 + ward(self, to)) / to.maxHp)
		if self.mode ~= "waves" then
			addXp(self, by, C.magic.xpPerHeal)
		end
	end
	if by.level >= Numbers.levels.spike then
		to.slow, to.burn = 0, 0
	end
	return given
end
applyHeal = heal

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
local function killed(self: Game, z: Zombie, away: number, damage: number, how: string)
	table.insert(self.news, { "die", z.slot, damage, away, if z.lastBy then z.lastBy.id else 0, how })
	remove(self, z)
	local by = z.lastBy
	-- js/23-progress.js onPartyKill: addTally(kills) even when the killer is down (hp<=0);
	-- hp/stamina/rage only apply while they still stand.
	if by then
		by.kills += 1
		local rw = if z.carry then z.carryWave else self.wave
		local rt = if z.carry then z.carryTotal else self.total
		local before = self.kit.earned
		WaveKit.onKill(self.kit, rw :: number, rt :: number, z.name, by.id, self.news, self.lockN)
		self.roundKills += 1
		self.roundPoints += self.kit.earned - before
		if standing(by) then
			by.hp = math.min(by.maxHp, by.hp + by.stats.hpOnKill)
			by.stamina = math.min(by.maxStamina, by.stamina + by.stats.staOnKill)
			by.mana = math.min(by.maxMana, by.mana + Perks.stat(by, "manaOnKill"))
			Companion.enrage(self, by)
			ClassPaths.onKill(self, by, z)
		end
	end
	if z.name == "bomber" and not (z :: any).kegBlown then
		Powder.raceBack(self, z, by)
		table.insert(self.fuses, { x = z.x, y = z.y, t = W.bomber.deathFuse, by = by, bite = z.bite, level = z.level })
	end
	-- Zombie Waves pays its XP as health is removed (ShareXp); only dungeons pay by the kill.
	if self.mode == "delve" then
		local n = math.max(1, countStanding(self))
		local xp
		local part = (z :: any).xpPart
		if type(part) == "number" then
			xp = (self.delvePool or 0) * part
		else
			local kindXp = ((z.kind :: any).xp or 20)
			if (z :: any).boss then
				kindXp = math.max(kindXp, 80)
			end
			xp = kindXp
		end
		xp = xp * n / (1 + Numbers.levels.share * (n - 1))
		self.delveKills += 1
		if (z :: any).bearer then
			self.delveKey = true
			table.insert(self.news, { "key", if by then by.id else 0 })
		end
		if (z :: any).boss then
			self.delveBosses += 1
			table.insert(self.news, { "boss", z.name, z.x, z.y })
			local cls = if by then (if by.mind then by.mind.class else "knight") else "knight"
			local w = Loot.pick(cls, math.min(Numbers.loot.maxTier or 10, 3 + self.delveFloor // 3), nil, math.random())
			if w then
				self:dropPickup(z.x, z.y, w)
			end
			self:dropPickup(z.x + 0.4, z.y, "health_potion")
			WaveKit.onKill(self.kit, math.max(1, self.delveFloor), 1, z.name, if by then by.id else 0, self.news)
		end
		for _, m in self.members do
			if standing(m) then
				addXp(self, m, if m == by then xp else xp * Numbers.levels.share)
			end
		end
	end
end

-- `from` is where the blow comes from.
local function hitZombie(self: Game, m: Member, z: Zombie, damage: number, push: number, from: { x: number, y: number }, how: Common.How)
	if z.hp <= 0 then
		return
	end
	if z.hp < z.maxHp * 0.3 then
		damage *= 1 + m.stats.execute
	end
	-- js/07-combat.js damage: markT on the enemy, ABIL.markTarget.bonus 0.15.
	if (z.markT or 0) > 0 and not Ranger.usesRain(m) then
		damage *= 1.15
	end
	damage *= Ranger.hitMul(m, z)
	damage *= ClassPaths.hitMul(self, m, z, how)
	local bolt = (from :: any).spell
	if (bolt == "bow" or bolt == "musket") and Gear.classOf(m) == "ranger" and apart(m, z) > ((Numbers.levels :: any).traitFarShotTiles or 6) then
		damage *= 1 + Perks.trait(m, "farShotBonus")
	end
	if (from :: any).sprintShot then
		damage *= 1 + Perks.trait(m, "sprintShotBonus")
	end
	if how ~= "swing" and how ~= "burn" and (m :: any).idleCast then
		damage *= 1 + Perks.trait(m, "idleCastDmg")
	end
	if how ~= "burn" then
		(m :: any).idleCast = nil
	end
	ClassPaths.wake(z)
	damage *= 1 + Bard.amount(m.tunes, "power")
	if how == "swing" then
		damage *= Divine.mul(m)
	end
	damage *= Waves.power(fightLevel(self, m)) / Waves.power(z.level)
	local away = math.atan2(z.y - from.y, z.x - from.x)
	local last = how == "swing" and m.swing:finisher()
	-- js/07-combat.js: plated = !o.heavy && plateStops. Crossbow shots set heavy.
	local plated = how ~= "burn" and not (from :: any).heavy and Common.plated(z, from)
	if plated then
		damage *= W.armored.plate
	end
	damage = math.round(damage)
	if damage <= 0 then
		return
	end
	local taken = math.min(damage, z.hp)
	m.damage += shown(taken, z.level)
	m.acted = true
	z.hp -= damage
	z.lastBy = m
	if z.hp <= 0 and (m :: any).divinity then
		m.mana = math.min(m.maxMana, m.mana + Paths.add(m, "zealousKills", "mana"))
	end
	ShareXp.damage(self, m, taken, z, how == "burn" or (from :: any).placed == true)
	if z.name == "armored" then
		push *= 0.4
	end
	z.pushX += math.cos(away) * push
	z.pushY += math.sin(away) * push
	if z.hp > 0 then
		z.hurt = 0.2
		if z.name == "armored" and how == "swing" and (last or m.swing.quick == Hot.riposteWindup) then
			-- a heavy blow spins it round and opens its back
			z.face = away
			z.stun = math.max(z.stun, 0.15)
		end
		-- Breach Sight (web traitExposeFortShot): a field gun's shot turns a plated zombie's back to the Engineer
		if z.name == "armored" and (from :: any).fort and Gear.classOf(m) == "engineer" and Perks.trait(m, "fortExpose") > 0 then
			z.face = math.atan2(z.y - m.y, z.x - m.x)
			z.stun = math.max(z.stun, 0.15)
		end
		if damage >= W.zombieHit.minDamage and (how == "swing" or how == "blow") and Melee.horde(z) then
			z.dazed = math.max(z.dazed, W.zombieHit.strikeStunSeconds)
			z.slow = math.max(z.slow, W.zombieHit.slowSeconds)
			if z.state == "wind" or z.state == "recover" then
				z.state, z.t = "chase", 0
			end
		end
		if how == "swing" or how == "blow" then
			if Melee.flinch(z :: any, self.clock) then
				(z :: any).tktCut = true -- js/07-combat.js flinch → js/41-tickets.js
			end
		end
		local kind = if m.mind then "companion" else how
		table.insert(self.news, { "hit", z.slot, shown(damage, z.level), m.id, plated, how, (m :: any).cutSeq or m.inputSeq or 0 })
		CombatLog.push({
			ev = "hit",
			kind = kind,
			src = m.id,
			dst = z.slot,
			dmg = shown(damage, z.level),
			seq = (m :: any).cutSeq or m.inputSeq or 0,
		})
		return
	end
	if how == "swing" and not m.knightExec then
		local cost = costOf(m, Gear.swingCostPoints(m))
		local back = math.min(cost - m.refunded, cost * Scale.refund)
		if back > 0 then
			m.refunded += back
			m.stamina = math.min(m.maxStamina, m.stamina + back)
		end
	end
	gainFury(self, m, if last then Hot.finisherGain else Hot.killGain)
	killed(self, z, away, shown(damage, z.level), how)
end

local function resolveExecution(self: Game, m: Member)
	local ke = m.knightExec
	if not ke or ke.resolved then
		return
	end
	ke.resolved = true
	local foe = ke.foe
	ke.foe = nil
	local C = KnightExec.cfg()
	if not foe or foe.hp <= 0 then
		return
	end
	if (foe.stun or 0) <= 0 or foe.hp / math.max(1, foe.maxHp) >= (C.healthThreshold or 0.3) then
		return
	end
	m.swing.freeze = C.hitStop or 0.11
	if KnightExec.resists(foe) then
		hitZombie(self, m, foe, KnightExec.heavyDamage(m), C.heavyKnockback or 4, m, "swing")
		table.insert(self.news, { "xbSay", m.id, "Execution!" })
	else
		hitZombie(self, m, foe, foe.hp, 0, m, "swing")
		local restore = C.staminaRestore or 0.35
		m.stamina = math.min(m.maxStamina, m.stamina + m.maxStamina * restore)
		table.insert(self.news, { "xbSay", m.id, "Execution!" })
	end
end

type Struck = { z: Zombie, d: number }
local function cut(self: Game, m: Member)
	local spec = (m :: any).specialAtk
	local K = m.knightRip
	local step = if K then Melee.knightRiposteStep(K) else m.swing:step()
	local u = m.swing:through()
	local land = if spec then (spec.land or 0) elseif step then ((step :: any).land or 0) else 0
	if not spec and not step then
		return
	end
	if u <= 0 or u < land or u >= 1 then
		return
	end
	-- from level 5 a Barbarian's axe goes wider and farther
	local cleaves = Gear.classOf(m) == "barbarian" and m.level >= Numbers.levels.spike
	local reach = 0
	local arc = 1.15
	if spec then
		reach = spec.reach
		arc = spec.arc
	else
		reach = (step.reach or 0) * (if cleaves then C.magic.cleaveReach else 1)
		if not K and not (m :: any).liveMelee then
			reach *= Gear.reachScale(m)
		elseif K then
			local it = Gear.item(Gear.weaponOf(m))
			reach = (if it and it.reach then it.reach else 1.62) * (K.reach or 1.12)
			if (K.dir or "thrust") == "thrust" then
				reach *= 1.2
			end
		end
		arc = (step.arc or 1.15) * (if cleaves then C.magic.cleaveArc else 1)
		if K then
			arc = K.arc or 0.52
		end
	end
	local knock = Numbers.tiers.knockback[Waves.tier(fightLevel(self, m))]
	local damage = if spec
		then spec.dmg
		elseif K
		then Melee.knightRiposteDamage(m, m.swing.vigor, m.stats.damage, Companion.rage(m) * Rage.damage, K)
		else step.damage * m.swing.vigor * (1 + m.stats.damage + Companion.rage(m) * Rage.damage) * (if (m :: any).liveMelee then 1 else Gear.damageScale(m))
	if not spec and not K then
		damage *= KnightSkills.damageMul(m)
	end
	local last = not spec and not K and m.swing:finisher()
	local sweep = KnightSkills.finisherArc(m, last == true, reach, damage)
	if sweep then
		arc, reach, damage = sweep.arc, sweep.reach, sweep.dmg
	end
	-- How many one swing reaches, and how many of those in full (js/07-melee.js applyStep). The riposte has no cap.
	local cap = if spec or K then 0 else ((step :: any).maxTargets or 0)
	local full = if spec or K then 1 else ((step :: any).fullCleave or 1)
	-- js/54-wavetiers.js waveLateSwing: late in Zombie Waves a sword, mace or carpenter's axe hits more, harder.
	local late = (Numbers.waves :: any).late
	if cap > 0 and self.mode == "waves" and self.wave >= late.bladeFrom then
		local L = late[if m.subclass == "carpenter" then "carpenter" else Gear.classOf(m)]
		if L then
			cap = math.max(cap, L.targets)
			full = math.max(full, L.full)
			damage *= L.damage
		end
	end
	local struck: { Struck } = {}
	local savedM: { x: number, y: number, z: number }? = nil
	local savedZ: { [any]: { x: number, y: number } }? = nil
	local snap = poseAt(self, m, (m :: any).cutSeq)
	if snap and snap.mem[m.id] then
		savedM = { x = m.x, y = m.y, z = m.z or 0 }
		m.x, m.y, m.z = snap.mem[m.id].x, snap.mem[m.id].y, snap.mem[m.id].z
		savedZ = {}
		for _, z in self.zombies do
			local p = snap.zom[z.slot]
			if p then
				savedZ[z] = { x = z.x, y = z.y }
				z.x, z.y = p.x, p.y
			end
		end
	end
	for _, z in self.zombies do
		local dx, dy = z.x - m.x, z.y - m.y
		local d = math.sqrt(dx * dx + dy * dy)
		if d - z.kind.size <= reach and not m.hit[z] then
			if math.abs(turn(m.swing.face, math.atan2(dy, dx))) <= arc then
				-- the one it was aimed at takes the full blow, then the nearest
				table.insert(struck, { z = z, d = if z.slot == m.aimed then -1 else d })
			end
		end
	end
	local who = m :: any
	if #struck == 0 then
		local nearest = math.huge
		for _, z in self.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2) - z.kind.size
				if d < nearest then
					nearest = d
				end
			end
		end
		who.reachMiss = if nearest < math.huge then math.max(0, nearest - reach) else reach
	else
		who.reachMiss = 0
	end
	table.sort(struck, function(a: Struck, b: Struck)
		return a.d < b.d
	end)
	local kb = ((if step then step.knockback else nil) or 3) * knock
	for _, s in struck do
		if cap > 0 and m.struck >= cap then
			break
		end
		m.hit[s.z] = true
		local share = if m.struck < full then 1 else math.max(Numbers.pierce.min, Numbers.pierce.keep ^ (m.struck - (full - 1)))
		m.struck += 1
		hitZombie(self, m, s.z, damage * share, kb, m, "swing")
		m.swing:hit()
		if K and not (m :: any).riposteAnnounced then
			(m :: any).riposteAnnounced = true
			table.insert(self.news, { "riposteHit", m.id, K.hitCueSeconds or 0.85 })
		end
	end
	if savedM then
		m.x, m.y, m.z = savedM.x, savedM.y, savedM.z
	end
	if savedZ then
		for z, p in savedZ do
			z.x, z.y = p.x, p.y
		end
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

local function raiseOne(self: Game, m: Member, by: Member?)
	m.down, m.help, m.dead = 0, 0, false
	m.hp = math.max(1, math.round(m.maxHp * Down.hp))
	m.infection = math.min(m.infection, Infection.afterRevive)
	m.stun, m.hurt, m.slow, m.burn = 0, 0, 0, 0
	m.blocking, m.guard, m.sprinting, m.helping = false, false, false, false
	m.swing:stop()
	if by then
		m.x, m.y = by.x, by.y
		m.lastX, m.lastY = m.x, m.y
	end
	local mind = m.mind
	if mind then
		mind.lifting, mind.patient = nil, nil
		mind.stream, mind.dash = nil, nil
	end
	table.insert(self.news, { "up", m.id })
end

local spawnAt: (self: Game, name: string, x: number, y: number, atWave: number?, carry: boolean?, carryTotal: number?, extra: any?) -> ()

local function die(self: Game, m: Member)
	m.down, m.dead = 0, true
	table.insert(self.news, { "dead", m.id })
	local players = false
	for _, p in self.members do
		players = players or not (p.mind or p.dead)
	end
	-- companions do not fight on alone
	if countStanding(self) == 0 or not players then
		if self.phase ~= "lost" then
			lose(self)
		end
	elseif m.infection >= 1 then
		-- the fully infected get up again on the other side
		spawnAt(self, "runner", m.x, m.y, nil, nil, nil, { turned = true })
		table.insert(self.news, { "turned", m.id })
	end
end

-- `power` is the attacker's level gap and bite; `from` is where it came from, and nothing for an illness.
-- `kind` is bite / infect / fire / blast / trap / companion for F3; `src` is a zombie slot or member id.
local function hurtMember(self: Game, m: Member, damage: number, from: { x: number, y: number }?, push: number, kind: string?, src: number?)
	if (self :: any).devGod == true then
		return
	end
	if (m :: any).voidDash then
		return
	end
	if from and damage > 0 and standing(m) and kind ~= "fire" and kind ~= "infect" and Divine.blocks(self, m) then
		return
	end
	Inv.ensure(m)
	local armor = Inv.armor(m)
	armor = math.min(0.9, armor + Bard.amount(m.tunes, "guard"))
	local foe: any = nil
	if src then
		for _, z in self.zombies do
			if z.slot == src then
				foe = z
				break
			end
		end
	end
	damage = math.round(damage * (1 - armor) * ClassPaths.guardMul(self, m, foe))
	if from then
		damage = math.round(damage * KnightSkills.coverMul(m, self.members, from.x, from.y))
	end
	if damage <= 0 or not standing(m) then
		return
	end
	damage = Ranger.dodge(m, damage)
	damage = KnightSkills.tryLastStand(m, damage)
	if damage <= 0 then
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
	if m.mind then
		m.mind.pushX += math.cos(away) * push
		m.mind.pushY += math.sin(away) * push
	else
		m.pushX = (m.pushX or 0) + math.cos(away) * push
		m.pushY = (m.pushY or 0) + math.sin(away) * push
	end
	local tag = kind or "hurt"
	table.insert(self.news, { "hurt", m.id, shown(damage, fightLevel(self, m)), away, push, hard, tag, src or 0 })
	CombatLog.push({
		ev = "hurt",
		kind = tag,
		src = src or 0,
		dst = m.id,
		dmg = shown(damage, fightLevel(self, m)),
	})
	if m.hp > 0 then
		return
	end
	m.hp, m.blocking, m.guard, m.sprinting = 0, false, false, false
	m.stun, m.slow, m.burn = 0, 0, 0
	m.swing:stop()
	m.knightExec = nil
	if m.mind then
		m.mind.stream, m.mind.dash = nil, nil
	elseif (m :: any).castMind then
		(m :: any).castMind.stream, (m :: any).castMind.dash = nil, nil
	end
	Divine.fell(m)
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
		local cost, had = damage * gap * Guard.cost, m.stamina
		cost *= if m.kit then m.kit.blockCost * (1 - math.min(0.7, m.stats.blockCost)) else Knight.blockCost
		cost = ClassPaths.blockCost(m, cost)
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
				stagger(z, Guard.parryStun + m.stats.parryStun)
			elseif z.level - fightLevel(self, m) < Numbers.stunLead then
				stagger(z, Guard.blockStun)
			end
			if z.stun > 0 then
				m.riposte, m.riposteOn = Hot.riposteWindow, z
			end
			if parried then
				KnightSkills.parryShock(m, self.zombies, stagger)
				KnightSkills.flurryParryExtend(m)
			end
			ShareXp.block(self, m, damage * gap)
			table.insert(self.news, { if parried then "parry" else "block", m.id })
			return
		else
			damage *= math.max(0.1, Numbers.wrongGuard - Perks.trait(m, "wrongGuard"))
			table.insert(self.news, { "wrong", m.id })
		end
	end
	local had = m.hp
	hurtMember(self, m, damage * gap, z, push, "bite", z.slot)
	if m.hp < had and m.hp > 0 and Waves.warmup(self.wave) then
		if z.name == "runner" then
			m.slow = math.max(m.slow, W.runner.slowSeconds)
		end
	elseif m.hp < had and m.hp > 0 then
		if m.infection <= 0 then
			table.insert(self.news, { "infected", m.id })
		end
		m.infection = math.min(1, m.infection + (if z.name == "runner" then Infection.runnerWound else Infection.wound) * (1 - ward(self, m)))
		if z.name == "runner" then
			m.slow = math.max(m.slow, W.runner.slowSeconds)
		end
	end
end

-- A bomber's keg goes up.
local function blast(self: Game, at: Fuse)
	local reach = W.bomber.blastRadius
	table.insert(self.news, { "blast", at.x, at.y })
	local near = W.bomber.fortBlastRadius
	for _, f in table.clone(Fort.pieces) do
		local deep = Fort.pen(f, at.x, at.y, near)
		if deep > 0 then
			Fort.hit(f, W.bomber.pieceDamage * at.bite * (1 - 0.5 * math.max(0, near - deep) / near))
		end
	end
	for _, m in self.members do
		local d = apart(m, at) - m.size
		if standing(m) and d < reach then
			local fall = 1 - 0.5 * math.max(0, d) / reach
			hurtMember(self, m, Numbers.bomber.damage * fall * gapOn(self, at.level, at.bite, m), at, 6, "blast", 0)
		end
	end
	local hit = Waves.health(math.max(1, self.wave)) * W.bomber.hordeHealth
	for _, z in table.clone(self.zombies) do
		local d = apart(z, at) - z.kind.size
		if d < reach and z.hp > 0 then
			local damage = math.round(hit * (1 - 0.5 * math.max(0, d) / reach))
			local away = math.atan2(z.y - at.y, z.x - at.x)
			z.lastBy = at.by or z.lastBy
			local taken = math.min(damage, z.hp)
			z.hp -= damage
			if at.by then
				ShareXp.damage(self, at.by, taken, z, false)
			end
			z.pushX += math.cos(away) * 5
			z.pushY += math.sin(away) * 5
			if z.hp <= 0 then
				killed(self, z, away, shown(damage, z.level), "blast")
			else
				table.insert(self.news, { "hit", z.slot, shown(damage, z.level), 0, false })
			end
		end
	end
	Powder.ignite(self, at.x, at.y, at.by, 0.8)
end

-- A living bomber whose trail burned back to it goes up where it is, or on the piece it is planting against.
local function detonate(self: Game, z: any, by: any)
	local at = if z.state == "wind" and z.tf then z.tf else z
	z.kegBlown = true
	z.state, z.t = "chase", 0
	z.lastBy = by or z.lastBy
	blast(self, { x = at.x, y = at.y, t = 0, by = by, bite = z.bite, level = z.level })
end

-- A breaching target that shields the party, not a lone decoy stub (web bomberGoal).
local function bomberGoal(z: any, target: any): any
	local B = W.bomber
	local aim = math.atan2(target.y - z.y, target.x - z.x)
	local best, score = nil, -1e9
	local dx, dy = target.x - z.x, target.y - z.y
	local long = dx * dx + dy * dy
	for _, f in Fort.pieces do
		local kind = (Numbers.build :: any)[f.kind]
		if not f.built or f.hp <= 0 or (kind and kind.floor) then
			continue
		end
		local d = math.sqrt((f.x - z.x) ^ 2 + (f.y - z.y) ^ 2)
		if d > B.seekTiles then
			continue
		end
		local u = if long > 0 then math.clamp(((f.x - z.x) * dx + (f.y - z.y) * dy) / long, 0, 1) else 0
		local onLine = math.sqrt((f.x - z.x - u * dx) ^ 2 + (f.y - z.y - u * dy) ^ 2) < 0.6
		local linked = false
		for _, o in Fort.pieces do
			if o ~= f and math.abs(o.x - f.x) <= 1 and math.abs(o.y - f.y) <= 1 then
				linked = true
				break
			end
		end
		if not onLine and not linked then
			continue
		end
		local off = math.abs((math.atan2(f.y - z.y, f.x - z.x) - aim + math.pi) % (2 * math.pi) - math.pi)
		local sc = -d + (if onLine then 14 else 0) + (if linked then 4 else 0)
		if off >= math.rad(B.flankAngleMin) and off <= math.rad(B.flankAngleMax) then
			sc += 7
		end
		if sc > score then
			best, score = f, sc
		end
	end
	return best
end

---------- a member's moment ----------
-- Breathing Space: stamina comes back faster with no zombie within 4 tiles.
local function safeRegen(self: Game, m: Member): number
	local b = Perks.trait(m, "safeStaRegen")
	if b <= 0 then
		return 1
	end
	for _, z in self.zombies do
		if z.hp > 0 and apart(z, m) < 4 then
			return 1
		end
	end
	return 1 + b
end

local function stepDowned(self: Game, m: Member, dt: number)
	local helper: Member? = nil
	for _, other in self.members do
		if other ~= m and standing(other) and other.helping and (not other.mind or other.mind.lifting == m) and apart(other, m) < Down.reach then
			helper = other
		end
	end
	if helper then
		-- Web js/43-downed.js: stun pauses the lift; a blow only slows it (DOWN.hitSlow).
		local rate = 1
		if helper.stun > 0 then
			rate = 0
		elseif helper.hurt > 0 then
			rate = (Down :: any).hitSlow or 0.5
		end
		m.help += dt * rate * (1 + Perks.trait(helper, "reviveHaste")) / Down.hold
		if m.help >= 1 then
			m.down, m.help, m.hp = 0, 0, math.max(1, math.round(m.maxHp * Down.hp))
			m.infection = math.min(m.infection, Infection.afterRevive)
			helper.revives += 1
			ShareXp.revive(self, helper)
			helper.acted = true
			table.insert(self.news, { "up", m.id })
			return
		end
	else
		m.help = math.max(0, m.help - dt * 0.5 / Down.hold)
	end
	if Field.deep(m.x, m.y) then
		local d0 = Field.shoreDist(m.x, m.y)
		if d0 > 1 then
			local best, bx, by = d0, m.x, m.y
			for _, d in { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } } do
				local nx, ny = m.x + d[1], m.y + d[2]
				local nd = Field.shoreDist(nx, ny)
				if nd < best then
					best, bx, by = nd, nx, ny
				end
			end
			local dx, dy = bx - m.x, by - m.y
			local len = math.sqrt(dx * dx + dy * dy)
			if len > 0.01 then
				local step = math.min(Water.driftSpeed * dt, len)
				m.x += dx / len * step
				m.y += dy / len * step
			end
		end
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
	local held = ward(self, m)
	local change = if held < 1 then Infection.growthPerSecond * (1 - held) else -Infection.wardRecovery
	m.infection = math.clamp(m.infection + change * dt, 0, 1)
	if m.infection < Infection.sickAt then
		m.sick = 0
		return
	end
	m.sick += dt
	if m.sick >= 1 then
		m.sick -= 1
		local worst = (m.infection - Infection.sickAt) / (1 - Infection.sickAt)
		hurtMember(self, m, m.maxHp * Infection.drainPerSecond * worst, nil, 0, "infect", 0)
	end
end

local function scorch(self: Game, m: Member, damage: number, by: Member?)
	hurtMember(self, m, damage, nil, 0, "fire", if by then by.id else 0)
end
RULES = {
		pathAi = function(run: any, m: any)
			ClassPaths.ai(run, RULES, m, volleyOf(run, m))
		end, hit = hitZombie :: any, heal = heal :: any, swing = beginSwing :: any, cost = costOf, scorch = scorch :: any, shift = Companion.shift :: any }

local function playerDriven(self: Game, m: Member): boolean
	if m.mind then
		return self:piloted(m)
	end
	return not m.auto
end

local function walkSteer(self: Game, m: Member, dt: number, _grounded: boolean)
	if not standing(m) or m.stun > 0 or (m :: any).voidDash then
		SimMove.fall(m, dt)
		return
	end
	local walkSp = walkOf(m)
	local jumped, cost = SimMove.locomote(m, dt, walkSp, if m.mind then Field.passableParty else Field.passablePlayer)
	if jumped then
		pay(m, costOf(m, cost), Numbers.jump.delay)
	end
	if m.swing.n > 0 then
		local covered = m.glideCovered or 0
		local part = m.swing:glide() - covered
		m.glideCovered = covered + part
		local c, sn = math.cos(m.swing.face), math.sin(m.swing.face)
		local ahead = (m.glideFwd or 0) * part
		for _, z in self.zombies do
			if z.hp > 0 then
				local along = (z.x - m.x) * c + (z.y - m.y) * sn
				local across = math.abs((z.y - m.y) * c - (z.x - m.x) * sn)
				local room = z.kind.size + m.size + 0.08
				if along > 0 and across < room then
					ahead = math.min(ahead, math.max(0, along - room))
				end
			end
		end
		local aside = (m.glideSide or 0) * part
		local nx = m.x + c * ahead - sn * aside
		local ny = m.y + sn * ahead + c * aside
		Field.moveBody(m, nx - m.x, ny - m.y)
	else
		m.glideCovered = 0
	end
	local px, py = m.pushX or 0, m.pushY or 0
	if px ~= 0 or py ~= 0 then
		Field.moveBody(m, px * dt, py * dt)
		local keep = 0.02 ^ dt
		m.pushX, m.pushY = px * keep, py * keep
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
	if playerDriven(self, m) then
		takeQueuedMove(self, m)
	end
	m.hurt = math.max(0, m.hurt - dt)
	m.slow = math.max(0, m.slow - dt)
	m.stun = math.max(0, m.stun - dt)
	local grounded = SimMove.onGround(m)
	m.coyoteT = if grounded then Stance.MOVE.coyote else math.max(0, (m.coyoteT or 0) - dt)
	m.jumpBufT = math.max(0, (m.jumpBufT or 0) - dt)
	if m.aiming == true then
		m.aimTime = (m.aimTime or 0) + dt
	else
		m.aimTime = nil
	end
	do
		local sh = Gear.shape(m)
		local want = if (sh == "musket" or sh == "crossbow") and m.aimTime ~= nil then 1 else 0
		local k = 1 - math.exp(-dt / (Bayonet.T.aimRaise * 0.5))
		local blend = m.aimBlend or 0
		blend += (want - blend) * k
		if math.abs(want - blend) < 0.005 then
			blend = want
		end
		m.aimBlend = blend
	end
	if m.bowDrawing == true then
		m.bowDraw = (m.bowDraw or 0) + dt
	end
	m.quickNockT = math.max(0, (m.quickNockT or 0) - dt)
	m.markLeft = math.max(0, (m.markLeft or 0) - dt)
	if Musket.held(m) then
		local was = Bayonet.of(m)
		local before = was.action
		Bayonet.tick(m, dt)
		if before and not Bayonet.of(m).action then
			table.insert(self.news, { "xbSay", m.id, if Bayonet.of(m).fixed then "Bayonet fixed" else "Bayonet removed" })
		end
		if Bayonet.striking(m) then
			local reach = Bayonet.reach(m)
			local dmg = Bayonet.damage(m)
			local s = Bayonet.of(m)
			for _, z in self.zombies do
				if z.hp > 0 and not s.hit[z] then
					local d = apart(z, m)
					if d - z.kind.size <= reach then
						local dx, dy = z.x - m.x, z.y - m.y
						if math.abs(turn(m.face, math.atan2(dy, dx))) <= 0.7 then
							s.hit[z] = true
							hitZombie(self, m, z, dmg, 0.4, m, "swing")
						end
					end
				end
			end
		end
	end
	if (m.markLeft or 0) <= 0 then
		m.markOn = nil
	end
	if m.tunes then
		Bard.tick(m.tunes, dt)
	end
	ClassPaths.tick(self, m, dt)
	if m.playing == true and ClassPaths.classOf(m) == "bard" then
		local inst = Bard.at(m.instrument or 1)
		for _, p in self.members do
			if standing(p) and apart(p, m) <= Bard.range then
				p.tunes = p.tunes or {}
				ClassPaths.give(m, p.tunes, inst)
				if p ~= m and #self.zombies > 0 then
					ShareXp.buff(self, m, dt / math.max(1, countStanding(self) - 1))
				end
			end
		end
	end
	KnightSkills.tick(m, dt)
	Ranger.tick(self :: any, m, dt)
	if KnightSkills.tickWheel(m, dt) then
		beginWheelCut(self, m)
	end
	if KnightSkills.tickFlurry(m, dt) then
		beginFlurryThrust(self, m)
	end
	m.riposte = math.max(0, m.riposte - dt)
	m.follow = math.max(0, m.follow - dt)
	m.burst = math.max(0, m.burst - dt)
	-- pressed during a swing, the parry waits for the guard to go up
	if not (m.swing.n > 0 and m.guard) then
		m.parry = math.max(0, m.parry - dt)
	end
	stepInfection(self, m, dt)
	if Field.deep(m.x, m.y) and not m.mind then
		m.stamina = math.max(0, m.stamina - m.maxStamina * Water.deepStaminaShare * dt)
		m.rest = math.max(m.rest, 0.5)
		if m.stamina <= 0 then
			m.drownT = (m.drownT or 0) + dt
			if m.drownT >= Water.drownSeconds then
				m.hp = 0
				m.drownT = 0
				if countStanding(self) == 0 then
					die(self, m)
				else
					m.knocks += 1
					m.down, m.help = Down.time, 0
					table.insert(self.news, { "fall", m.id })
				end
				return
			end
		else
			m.drownT = 0
		end
	else
		m.drownT = 0
	end
	if m.hp <= 0 then
		return
	end
	self:stepCrouch(m, dt)
	if Crossbow.held(m) then
		if m.mind or m.auto or not m.xb then
			m.reload = Crossbow.tick(m.reload or 0, dt, m.crouch == true, m.sprinting, m.stun > 0)
			if (m.reload or 0) <= 0 then
				m.xb = nil
			end
		else
			if m.sprinting or m.stun > 0 or Field.water(m.x, m.y) then
				if m.xb.active then
					Crossbow.exit(m.xb, true)
				end
			end
			m.reload = Crossbow.reloadLeft(m.xb, Crossbow.reloadSeconds(Gear.weaponOf(m), m.level))
			if m.xb.progress >= 1 then
				m.reload = 0
				m.xb = nil
			end
		end
	elseif Bow.held(m) then
		m.reload = math.max(0, (m.reload or 0) - dt)
	elseif Musket.held(m) and m.mind then
		-- Web AI muskets tick m.reloads as a timer (js/07-combat.js). The R/G minigame is the player.
		m.reload = math.max(0, (m.reload or 0) - dt)
	else
		m.reload = 0
		m.xb = nil
	end
	Divine.tickMember(self, RULES, m, dt)
	-- Move the held body before the stream/shot so firebolt leaves the current pose, not last tick's.
	if playerDriven(self, m) then
		walkSteer(self, m, dt, grounded)
	end
	if m.mind then
		Companion.tick(self :: any, RULES, m, dt, self:piloted(m))
	else
		if Magic.classOf(m) == "mage" then
			-- a companion's mana comes back in Companion.tick
			m.mana = math.min(m.maxMana, m.mana + Numbers.companions.magic.regen * Perks.regen(m) * dt)
		end
		if Magic.caster(m) then
			Companion.charge(self :: any, RULES, m, Magic.caster(m), dt)
			Magic.recharge(m, Magic.caster(m).cooldowns, dt)
			Magic.stream(self :: any, RULES, m, dt)
		end
		if m.auto then
			-- the body this knight's player is holding, as web AI follows `ctrl`
			KnightAuto.act(self :: any, RULES, m, self:pilotOf(m.id) or m, dt)
		end
	end
	if not playerDriven(self, m) then
		SimMove.fall(m, dt)
	end
	if not SimMove.onGround(m) then
		m.airT = math.max(0, (m.airT or 0) - dt)
	end
	if (m.x - m.lastX) ^ 2 + (m.y - m.lastY) ^ 2 > 0.03 ^ 2 then
		m.heading = math.atan2(m.y - m.lastY, m.x - m.lastX)
	end
	if not playerDriven(self, m) then
		local gone = math.sqrt((m.x - m.lastX) ^ 2 + (m.y - m.lastY) ^ 2)
		m.lastSp = if dt > 0 then gone / dt else 0
	end
	m.lastX, m.lastY = m.x, m.y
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
	if m.sprinting and not m.crouch and not m.sliding and m.stamina > 0 and not m.blocking and m.swing.n == 0 then
		m.stamina = math.max(0, m.stamina - costOf(m, Knight.sprintCost) * (1 - Perks.stat(m, "sprintSave")) * dt)
		m.rest = 0.5
	end
	m.rest -= dt
	if m.rest <= 0 and not m.blocking then
		m.stamina = math.min(m.maxStamina, m.stamina + (Knight.regen + m.stats.staminaRegen) * m.maxStamina / Scale.reference * dt * Divine.staminaGain(m) * safeRegen(self, m))
	end
	if m.knightExec then
		if m.swing.n == 0 then
			m.knightExec = nil
		elseif not m.knightExec.resolved and m.swing.t >= KnightExec.landAt(m) then
			resolveExecution(self, m)
		end
	else
		cut(self, m)
	end
	local ended, again = m.swing:tick(dt, if m.knightExec then false else m.guard)
	if ended then
		if (m.struck or 0) == 0 and not m.knightExec then
			local miss = (m :: any).reachMiss
			if type(miss) == "number" then
				local seq = (m :: any).cutSeq or m.inputSeq or 0
				table.insert(self.news, { "miss", m.id, seq, miss })
				CombatLog.push({ ev = "miss", kind = "swing", src = m.id, seq = seq, miss = miss })
			end
		end
		if m.knightExec then
			m.knightExec = nil
			again = false
		end
		m.knightRip = nil
		;(m :: any).riposteAnnounced = nil
		;(m :: any).specialAtk = nil
		;(m :: any).cutSeq = nil
		;(m :: any).reachMiss = nil
		local learns = not m.mind or m.mind.class == "barbarian"
		if learns and m.struck > 0 and m.level >= Numbers.levels.spike then
			m.follow = Numbers.levels.followWindow + Perks.trait(m, "followWindow")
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
	if m.mind then
		if not self:piloted(m) then
			local host = self.hostId
			local held = if host then self:pilotOf(host) else nil
			Companion.act(self :: any, RULES, m, dt, held or Companion.leader(self :: any, m))
		end
		return
	end
	if m.auto then
		-- KnightAuto / Companion.guard already set blocking. Player guard lives on the held body.
		return
	end
	m.blocking = m.guard and m.swing.n == 0 and m.stamina > 0
end

---------- zombies ----------
local LOOKS = { runner = 2, bomber = 3, armored = 4 } :: { [string]: number }
for name, look in Delve.looks do
	LOOKS[name] = look
end

spawnAt = function(self: Game, name: string, x: number, y: number, atWave: number?, carry: boolean?, carryTotal: number?, extra: any?)
	atWave = atWave or self.wave
	local kind = (Numbers :: any)[name] :: Kind
	if not kind then
		return
	end
	local slot = 0
	-- a slot rests a while before it is used again, so late messages can't mix up two zombies
	if #self.free > 60 then
		slot = table.remove(self.free, 1) :: number
	else
		self.slots += 1
		slot = self.slots
	end
	local hp = Waves.health(atWave) * kind.hp / Numbers.zombie.hp
	if not (extra and extra.turned) then
		hp *= ShareXp.partyHp(self, atWave :: number)
	end
	if self.mode == "delve" then
		hp = kind.hp * (if extra and extra.hpMul then extra.hpMul else 1)
		local lv = Delve.floorLevel(self.delveFloor)
		atWave = lv
	end
	local z = {
		slot = slot, name = name, kind = kind, look = LOOKS[name] or math.random(0, 1),
		x = x, y = y, face = 0, hp = hp, maxHp = hp,
		level = if self.mode == "delve" then Delve.floorLevel(self.delveFloor) else Waves.level(atWave, lead(self)),
		bite = Waves.bite(atWave),
		state = "idle", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
		pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
		stillX = x, stillY = y, still = 0, strayX = x, strayY = y, stillT = 0, lonely = 0,
		markT = 0,
		carry = carry, carryWave = if carry then atWave else nil, carryTotal = carryTotal,
		tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6,
		boss = if extra then extra.boss else nil,
		bearer = if extra then extra.bearer else nil,
		xpPart = if extra then extra.xpPart else nil,
		called = 0,
		angry = false,
		moveT = 4,
		frozenT = 0,
		drop = nil,
		-- js/11-update.js placeZombieEdge: z.z = elevAt(x, y). z=0 on a hill collides with the floor and never walks.
		z = Field.floorZ(x, y),
		-- js/54-wavekit.js spawnZombieEdge: aggro=true. stepZombies still chases without it
		-- (web updateZombie has no aggro gate); companions / markPick read this flag.
		aggro = true,
	}
	table.insert(self.zombies, z)
end

local function spawnKind(self: Game, atWave: number, feature: string?, surge: boolean): boolean
	local name = Waves.kind(atWave, feature, surge)
	local p = Field.spawns[math.random(#Field.spawns)]
	if (self.laneLeft or 0) > 0 and Field.lanes and Field.lanes[self.waveLane] then
		local spots = Field.lanes[self.waveLane].spots
		if #spots > 0 then
			p = spots[math.random(#spots)]
			self.laneLeft -= 1
		end
	end
	-- the whole body inside the tile
	local room = math.max(0, 0.5 - ((Numbers :: any)[name] :: Kind).size - 0.02) * 2
	spawnAt(self, name, p[1] + 0.5 + (math.random() - 0.5) * room, p[2] + 0.5 + (math.random() - 0.5) * room, atWave)
	local lane = if Field.lanes then Field.lanes[self.waveLane] else nil
	if lane and lane.drop and #self.zombies > 0 then
		local z = self.zombies[#self.zombies]
		Ships.board(z, z.x, z.y, lane.spots)
	end
	return true
end

local function spawn(self: Game, surge: boolean)
	spawnKind(self, self.wave, self.feature, surge)
end

local function carryQueued(self: Game): number
	local n = 0
	for _, b in self.carryBatches do
		n += b.n
	end
	return n
end

local function spawnOneCarry(self: Game): boolean
	while #self.carryBatches > 0 and self.carryBatches[1].n <= 0 do
		table.remove(self.carryBatches, 1)
	end
	if #self.carryBatches == 0 then
		return false
	end
	local b = self.carryBatches[1]
	if not spawnKind(self, b.w, b.feature, false) then
		return false
	end
	local z = self.zombies[#self.zombies]
	z.carry = true
	z.carryWave = b.w
	z.carryTotal = b.total
	b.n -= 1
	return true
end

local function flushCarrySpawns(self: Game)
	while carryQueued(self) > 0 and #self.zombies < Waves.alive(self.wave) do
		if not spawnOneCarry(self) then
			break
		end
	end
end

local function ownAlive(self: Game): number
	local n = 0
	for _, z in self.zombies do
		if not z.carry then
			n += 1
		end
	end
	return n
end

local function ownRemaining(self: Game): number
	return self.toCome + ownAlive(self)
end

local function ownKillShare(self: Game): number
	if self.total <= 0 then
		return 0
	end
	return math.clamp(1 - ownRemaining(self) / self.total, 0, 1)
end

local GRID = 512
local ZOMBIE_LOD_NEAR = Config.zombieLodNear
local ZOMBIE_LOD_FAR = Config.zombieLodFar

local function zombieLodStep(z: Zombie, living: { Member }): number
	local d = 1e9
	for _, m in living do
		local dd = math.max(math.abs(m.x - z.x), math.abs(m.y - z.y))
		if dd < d then
			d = dd
		end
	end
	return if d < ZOMBIE_LOD_NEAR then 1 elseif d < ZOMBIE_LOD_FAR then 2 else 4
end

local function sepZombieActive(self: Game, z: Zombie, living: { Member }): boolean
	local step = zombieLodStep(z, living)
	if step == 1 then
		return true
	end
	if z.lodPh == nil then
		z.lodPh = self.lodSeed % 4
		self.lodSeed += 1
	end
	return (self.simFrame + z.lodPh) % step == 0
end

local function sepPairOk(self: Game, A: Zombie, B: Zombie, living: { Member }): boolean
	local step = math.max(zombieLodStep(A, living), zombieLodStep(B, living))
	if step == 1 then
		return true
	end
	local ph = ((A.lodPh or 0) + (B.lodPh or 0)) % 4
	return (self.simFrame + ph) % step == 0
end

local function stepZombies(self: Game, dt: number)
	self.simFrame += 1
	local living: { Member } = {}
	for _, m in self.members do
		if standing(m) then
			table.insert(living, m)
		end
	end
	if #living == 0 then
		return
	end
	Tickets.tick(self.clock, self.wave, living, self.zombies)
	self.flowAge += dt
	local due = self.flowAge > W.flowRebuildSeconds
	if not self.flow then
		self.flow = Field.flow(living :: any, 1e9)
		self.flowRun = nil
	elseif due then
		self.flowAge = 0
		self.flowRun = Field.flowBegin(living :: any, 1e9)
	end
	if self.flowRun and not self.flowRun.done then
		local built = Field.flowStep(self.flowRun, Field.FLOW_STEPS)
		if built then
			self.flow = built
			self.flowRun = nil
		end
	end
	local flow = self.flow :: Field.Flow
	local keep = 0.02 ^ dt
	local gone: { Zombie } = {}
	for _, z in self.zombies do
		local stepLod = zombieLodStep(z, living)
		local ldt = dt
		if stepLod > 1 then
			if z.lodPh == nil then
				z.lodPh = self.lodSeed % 4
				self.lodSeed += 1
			end
			z.lodDt = (z.lodDt or 0) + dt
			if (self.simFrame + z.lodPh) % stepLod ~= 0 then
				continue
			end
			ldt = math.min(z.lodDt, 0.2)
			z.lodDt = 0
		elseif z.lodDt and z.lodDt > 0 then
			ldt = math.min(z.lodDt + dt, 0.2)
			z.lodDt = 0
		end
		local kind = z.kind
		z.stun = math.max(0, z.stun - ldt)
		z.dazed = math.max(0, z.dazed - ldt)
		z.slow = math.max(0, z.slow - ldt)
		z.hurt = math.max(0, z.hurt - ldt)
		z.markT = math.max(0, (z.markT or 0) - ldt)
		Ranger.tickFoe(z, ldt)
		if Ships.step(z, ldt) then
			continue
		end
		if ((z :: any).frozenT or 0) > 0 then
			local a = z :: any
			a.frozenT -= ldt * (if z.burn > 0 then 4 else 1) -- fire thaws them faster
			if a.frozenT <= 0 then
				a.frozenT, a.frostRest = 0, self.clock + 4
				z.slow = math.max(z.slow, 1)
			end
			continue
		end
		local moveX, moveY = z.pushX * ldt, z.pushY * ldt
		if ldt == dt then
			z.pushX *= keep
			z.pushY *= keep
		else
			z.pushX *= keep ^ (ldt / dt)
			z.pushY *= keep ^ (ldt / dt)
		end
		z.t -= ldt
		if z.state == "stun" then
			if z.t <= 0 and z.stun <= 0 then
				z.state = "chase"
			end
		elseif z.state == "wind" then
			if z.t <= 0 then
				if z.name == "bomber" and not (z :: any).kegBlown then
					table.insert(gone, z)
				else
					if z.tf and z.tf.built and z.tf.hp > 0 then
						local mul = if z.name == "armored" then (W.armored.pieceMultiplier or 4) else 1
						local struck = z.tf
						Fort.hit(struck, kind.damage * mul)
						ClassPaths.fortStruck(self, RULES, struck, z)
						z.tf = nil
					else
						local prey = z.target
						if prey and standing(prey) and apart(prey, z) < kind.reach + prey.size + 0.2 then
							bite(self, z, prey)
						end
					end
					if z.state == "wind" then
						z.state, z.t = "recover", kind.recover
					end
				end
			end
		elseif z.state == "chase" or z.state == "idle" or z.t <= 0 then
			if z.state ~= "idle" then
				z.state = "chase"
			end
			if (z :: any).boss then
				local share = z.hp / math.max(1, z.maxHp)
				if not (z :: any).angry and share < 1 / 3 then
					(z :: any).angry = true
					table.insert(self.news, { "xbSay", 0, "Enraged" })
				end
				if ((z :: any).called or 0) < 2 and share < (2 - ((z :: any).called or 0)) / 3 then
					(z :: any).called = ((z :: any).called or 0) + 1
					local A = Delve.areaAt(self.delveFloor)
					local d = Delve.numbers() and Delve.numbers()[A.id]
					local mix = if d then Delve.parseMix(d.summon or "", "", 9) else { { "goblin", 2 } }
					for _, row in mix do
						for _ = 1, row[2] :: number do
							local a = math.random() * math.pi * 2
							spawnAt(self, row[1] :: string, z.x + math.cos(a) * 1.4, z.y + math.sin(a) * 1.4, self.delveFloor, nil, nil, { hpMul = 1, xpPart = 0 })
						end
					end
					table.insert(self.news, { "summon", z.slot })
				end
				(z :: any).moveT = ((z :: any).moveT or 4) - ldt
				if ((z :: any).moveT or 0) <= 0 then
					(z :: any).moveT = if (z :: any).angry then 4.5 else 6.5
					local moves = string.split((Delve.numbers() and Delve.numbers()[Delve.areaAt(self.delveFloor).id] and Delve.numbers()[Delve.areaAt(self.delveFloor).id].bossMoves) or "quake", ",")
					local move = (string.match(moves[1 + math.floor(math.random() * #moves)] or "quake", "^%s*(%S+)") or "quake")
					if move == "quake" then
						for i, mem in living do
							for k = 0, 2 do
								table.insert(self.blasts, { x = mem.x, y = mem.y, r = 1.35, wait = k * 0.55 + (i - 1) * 0.1, t = 0.8, by = z })
							end
						end
					elseif move == "volley" then
						local n = if (z :: any).angry then 16 else 12
						local turn = math.random() * math.pi * 2
						local dmg = z.kind.damage * 0.6
						for k = 0, n - 1 do
							local a = turn + (k / n) * math.pi * 2
							fireBolt(self, living[1], z.x, z.y, a, dmg, 7, 1, 6, "boss_volley")
						end
					elseif move == "blink" then
						local prey = living[1]
						z.x, z.y = prey.x + (math.random() - 0.5) * 3, prey.y + (math.random() - 0.5) * 3
					end
				end
			end
			-- Web updateZombie: nearest living party member by d², first in party order on a tie (strict <).
			local target, best = living[1], math.huge
			for _, m in living do
				local d = (m.x - z.x) ^ 2 + (m.y - z.y) ^ 2
				if d < best then
					target, best = m, d
				end
			end
			best = math.sqrt(best)
			z.target = target
			z.tfCommit = z.tfCommit or 0
			z.stuckT = z.stuckT or 0.6
			z.chokeT = z.chokeT or 0
			z.stillX = z.stillX or z.x
			z.stillY = z.stillY or z.y
			if z.tfCommit > 0 then
				z.tfCommit -= ldt
			end
			z.stuckT -= ldt
			if z.stuckT <= 0 then
				z.stuck = math.sqrt((z.x - z.stillX) ^ 2 + (z.y - z.stillY) ^ 2) < 0.15
				z.stillX, z.stillY = z.x, z.y
				z.stuckT = 0.6
			end
			if z.stuck then
				z.chokeT += ldt
			else
				z.chokeT = 0
			end
			local wall = Fort.blocksSegment(z.x, z.y, target.x, target.y)
			local chewed = false
			if z.name == "bomber" and not (z :: any).kegBlown and #Fort.pieces > 0 then
				local zb = z :: any
				zb.goalCommit = (zb.goalCommit or 0) - ldt
				if zb.goalCommit <= 0 or not zb.goal or zb.goal.hp <= 0 then
					zb.goal, zb.goalCommit = bomberGoal(z, target), W.bomber.goalCommitSeconds
				end
				local goal = zb.goal
				if goal then
					z.tf = goal
					z.face = math.atan2(goal.y - z.y, goal.x - z.x)
					if math.sqrt((goal.x - z.x) ^ 2 + (goal.y - z.y) ^ 2) > kind.reach + 0.4 then
						local pace = kind.speed * (if z.slow > 0 then W.zombieHit.slowSpeed else 1)
						moveX += math.cos(z.face) * pace * ldt
						moveY += math.sin(z.face) * pace * ldt
					else
						z.state, z.t, z.side = "wind", kind.windup, math.random(0, 3)
					end
					chewed = true
				end
			end
			if wall and best > kind.reach + 0.3 and z.name ~= "bomber" and z.dazed <= 0 then
				local bf = wall
				if z.tfCommit > 0 and z.tf and z.tf.built and z.tf.hp > 0 then
					bf = z.tf
				end
				z.tf = bf
				z.face = math.atan2(bf.y - z.y, bf.x - z.x)
				local d = math.sqrt((bf.x - z.x) ^ 2 + (bf.y - z.y) ^ 2)
					local pace = kind.speed
					* (if z.slow > 0 then W.zombieHit.slowSpeed else 1)
					* (if Field.water(z.x, z.y) then Numbers.water else 1)
					* (if (z :: any).angry then 1.25 else 1)
					* Tickets.pace(z, self.clock)
				if d > kind.reach + 0.4 then
					moveX += math.cos(z.face) * pace * ldt
					moveY += math.sin(z.face) * pace * ldt
				else
					z.tfCommit = W.fortAttackCommitSeconds or 0.9
					z.state, z.t, z.side = "wind", kind.windup, math.random(0, 3)
				end
				chewed = true
			end
			if not chewed then
				local choke = z.chokeT >= (W.chokeOverflowSeconds or 1)
				if (z.stuck or choke or Fort.at(z.x, z.y)) and z.dazed <= 0 then
					local reach = kind.size + kind.reach * 0.5
					local bf = Fort.nearest(z.x, z.y, if choke then reach + 2 else reach + 1)
					if bf then
						z.tf = bf
						z.tfCommit = W.fortAttackCommitSeconds or 0.9
						z.state, z.t, z.side = "wind", kind.windup, math.random(0, 3)
						z.face = math.atan2(bf.y - z.y, bf.x - z.x)
						chewed = true
					end
				end
			end
			if not chewed then
				-- js/11-update.js updateZombie (wave), not updateEnemy (dungeon td<4).
				-- clear is forts, not LoS. above is perched. Soak has neither.
				-- Windup: td - r < reach - 0.1. Walk at the body if td < 2, else
				-- stepFlow; if follow returns nil, walk at the body.
				-- #343 tickets: web updateZombie holds at td<approach (2.5) via ticketHold
				-- (ring zombieRing+r ~1.97, shuffle, spread). ticketFor only queues inside
				-- 2.5. Farther than 2.5 they chase / stepFlow, then hold once they arrive.
				-- js/11-update.js: forts.length && tgt.z-e.z > perch.heightGap && perched(tgt)
				local P = (Numbers :: any).perch
				local heightGap = if P then P.heightGap else 0.7
				local above = ((target.z or 0) - (z.z or 0) > heightGap) and Fort.perched(target)
				local midFort = Fort.at((z.x + target.x) / 2, (z.y + target.y) / 2)
				local clear = not wall and not midFort
				local pace = kind.speed
					* (if z.slow > 0 then W.zombieHit.slowSpeed else 1)
					* (if Field.water(z.x, z.y) then Numbers.water else 1)
					* (if (z :: any).angry then 1.25 else 1)
					* Tickets.pace(z, self.clock)
				if
					Tickets.horde(z)
					and z.name ~= "bomber"
					and best < Tickets.NEAR
					and clear
					and not above
					and not Tickets.forEnemy(z, target, best, ldt, self.clock)
				then
					local a = math.atan2(target.y - z.y, target.x - z.x)
					local dx, dy = Tickets.hold(z, target, best, a, pace * ldt, ldt)
					moveX += dx
					moveY += dy
					-- web ticketHold does not change st: spawn idle stays idle; a cut-off swing stays chase.
					-- waiting is not being stuck
					z.stillX, z.stillY = z.x, z.y
					z.stuckT = 0.6
					z.stuck = false
					z.chokeT = 0
				elseif best - target.size < kind.reach - 0.1 and z.dazed <= 0 then
					z.state, z.t, z.target, z.side = "wind", kind.windup, target, math.random(0, 3)
					z.face = math.atan2(target.y - z.y, target.x - z.x)
				else
					-- web updateZombie does not set st=chase when walking or ticket-holding;
					-- spawn idle stays idle until wind (js/11-update.js). Recover already
					-- became chase at the top of this branch when t ran out.
					local toX, toY = target.x, target.y
					if best >= 2 then
						local fx, fy = Field.follow(flow, z.x, z.y)
						if fx and fy then
							toX, toY = fx, fy
						end
					end
					z.face = math.atan2(toY - z.y, toX - z.x)
					moveX += math.cos(z.face) * pace * ldt
					moveY += math.sin(z.face) * pace * ldt
				end
			end
		end
		local ox, oy = z.x, z.y
		local zr = z :: any
		zr.r = kind.size
		Field.moveBody(z, moveX, moveY)
		if math.abs(z.x - ox) + math.abs(z.y - oy) < 1e-8 and (moveX ~= 0 or moveY ~= 0) then
			if z.state == "chase" and z.dazed <= 0 and z.t <= 0 then
				local f = Fort.at(ox + moveX, oy) or Fort.at(ox, oy + moveY) or Fort.at(ox + moveX, oy + moveY)
				if f then
					z.tf = f
					z.tfCommit = W.fortAttackCommitSeconds or 0.9
					z.state, z.t, z.side = "wind", kind.windup, math.random(0, 3)
				end
			end
		end
	end
	for _, z in gone do
		-- it blows itself up at whoever it reached: no kill, no XP
		table.insert(self.news, { "rot", z.slot })
		remove(self, z)
		blast(self, { x = z.x, y = z.y, t = 0, by = nil, bite = z.bite, level = z.level })
	end

	-- js/11-update.js: one spatial hash of party + horde, A.r+B.r, both halves queued, one moveBody each.
	-- Party is always sepBodyActive. Attack range (td - r < reach - 0.1) is outside the body sum.
	local horde = self.zombies
	local nP, nH = #living, #horde
	local N = nP + nH
	local bodies: { any } = table.create(N)
	local isZ: { boolean } = table.create(N, false)
	local outX, outY = table.create(N, 0), table.create(N, 0)
	for i, m in living do
		bodies[i] = m
		outX[i], outY[i] = 0, 0
	end
	for i, z in horde do
		bodies[nP + i] = z
		isZ[nP + i] = true
		outX[nP + i], outY[nP + i] = 0, 0
	end
	local first: { [number]: number }, after = {}, table.create(N, 0)
	for i = 1, N do
		local o = bodies[i]
		local cell = o.y // 1 * GRID + o.x // 1
		after[i] = first[cell] or 0
		first[cell] = i
	end
	for i = 1, N do
		local A = bodies[i]
		if (A :: any).hp <= 0 then
			continue
		end
		if isZ[i] and not sepZombieActive(self, A :: Zombie, living) then
			continue
		end
		local cx, cy = A.x // 1, A.y // 1
		local rad = if isZ[i] and zombieLodStep(A :: Zombie, living) >= 4 then 0 else 1
		local rA = if isZ[i] then (A :: Zombie).kind.size else (A :: Member).size
		for gy = cy - rad, cy + rad do
			for gx = cx - rad, cx + rad do
				local j = first[gy * GRID + gx] or 0
				while j ~= 0 do
					if j > i then
						local B = bodies[j]
						-- Web allBuf: party + horde, both halves. Party–party is the same push as zombie pairs.
						if (B :: any).hp > 0 then
							local pairOk = not isZ[i] or not isZ[j] or sepPairOk(self, A :: Zombie, B :: Zombie, living)
							if pairOk then
								local rB = if isZ[j] then (B :: Zombie).kind.size else (B :: Member).size
								local dx, dy = B.x - A.x, B.y - A.y
								local d = dx * dx + dy * dy
								local room = rA + rB
								if d < room * room and d > 0 then
									d = math.sqrt(d)
									local push = (room - d) / 2 / d
									outX[i] -= dx * push
									outY[i] -= dy * push
									outX[j] += dx * push
									outY[j] += dy * push
								end
							end
						end
					end
					j = after[j]
				end
			end
		end
	end
	for i = 1, N do
		local dx, dy = outX[i], outY[i]
		if dx ~= 0 or dy ~= 0 then
			local o = bodies[i]
			if isZ[i] then
				(o :: any).r = (o :: Zombie).kind.size
			else
				(o :: any).r = (o :: Member).size
			end
			Field.moveBody(o, dx, dy)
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
		-- Chew stuck uses stillX (reset every 0.6s). Stray rot uses strayX/stillT, as web e.strayX / e.stillT.
		local fromX, fromY = z.strayX or z.x, z.strayY or z.y
		if fight or z.strayX == nil or math.sqrt((z.x - fromX) ^ 2 + (z.y - fromY) ^ 2) > STRAY.move then
			z.strayX, z.strayY, z.stillT = z.x, z.y, 0
		else
			z.stillT = (z.stillT or 0) + step
		end
		local lonely = self.toCome == 0 and carryQueued(self) == 0 and others < STRAY.crowd
		for _, m in self.members do
			lonely = lonely and not (standing(m) and apart(m, z) < STRAY.party)
		end
		z.lonely = if lonely then z.lonely + step else 0
		if (z.stillT or 0) >= W.stuckSeconds or z.lonely >= W.lonelySeconds then
			z.hp -= z.maxHp * step / W.decaySeconds
			if z.hp <= 0 then
				table.insert(rotten, z)
			end
		end
	end
	for _, z in rotten do
		local why = if (z.stillT or 0) >= W.stuckSeconds then "stuck" else "lonely"
		local near = 1e9
		for _, m in self.members do
			if standing(m) then
				near = math.min(near, apart(m, z))
			end
		end
		table.insert(self.news, { "rot", z.slot, why, near, z.x, z.y })
		remove(self, z)
	end
end

---------- waves ----------
local function beginWave(self: Game)
	self.wave += 1
	self.lockN = math.max(1, #self.members)
	self.total = Waves.size(self.wave, math.max(1, countStanding(self)))
	self.toCome, self.owed, self.phase = self.total, 0, "fight"
	self.feature = Waves.feature(self.wave)
	ShareXp.begin(self)
	self.ledger[self.wave] = { skipped = false }
	table.clear(self.skipVotes)
	Powder.clear(self)
	for _, m in self.members do
		m.acted = false
	end
	self.rush, self.surges = nil, {}
	local scaled = Waves.scale(self.wave)
	if scaled >= W.surge.fromWave then
		for i = 0, if scaled >= W.surge.twiceFromWave then 1 else 0 do
			table.insert(self.surges, 0.28 + math.random() * 0.38 + i * 0.12)
		end
		table.sort(self.surges)
	end
	self.flow, self.flowRun, self.flowAge = nil, nil, 0
	self.simFrame = 0
	self.lodSeed = 0
	flushCarrySpawns(self)
	if Field.lanes and #Field.lanes > 0 then
		self.waveLane = (self.waveLane % #Field.lanes) + 1
		self.laneLeft = math.floor(self.total * ((Numbers.waves :: any).laneShare or 0.45))
	else
		self.waveLane, self.laneLeft = 0, 0
	end
	table.insert(self.news, { "wave", self.wave, Waves.tougher(self.wave) })
end

-- Whoever qualified in the cleared round, once: warmup floors, later a quarter-level (web payWaveClear). The server
-- runs the rules, so no client has a say. Down and dead members stay in `members`.
local function payFloor(self: Game, wave: number)
	local F = W.xpFloor
	local floor = F.levels[wave]
	local sum = Waves.clearXp(wave)
	if not floor and sum == 0 then
		return
	end
	for _, m in self.members do
		if self.paid[m.id] ~= wave and ShareXp.ready(self, m) then
			self.paid[m.id] = wave
			local xp = sum
			if floor then
				if m.level >= floor then
					continue
				end
				xp = -m.xp
				for level = m.level, floor - 1 do
					xp += Waves.xpNeed(level)
				end
			end
			addXp(self, m, xp, true)
		end
	end
end

-- Zombies of round `wave` not yet dead: on the field, still to come, or carried over from a skip.
local function remaining(self: Game, wave: number): number
	local n = 0
	for _, b in self.carryBatches do
		n += if b.w == wave then b.n else 0
	end
	for _, z in self.zombies do
		local of = if z.carry then z.carryWave else self.wave
		n += if of == wave then 1 else 0
	end
	if wave == self.wave and self.phase == "fight" then
		n += self.toCome + (if self.rush then self.rush.left else 0)
	end
	return n
end

-- Wood, iron, the between-wave heal and infection relief, once per round when all of it is dead. A skipped round is
-- never a clear: no clear XP and no Last Stand back (web waveLedgerPay).
local function payWave(self: Game, wave: number)
	local row = self.ledger[wave]
	if not row then
		return
	end
	self.ledger[wave] = nil
	local wood = math.floor(W.rewardWood + W.rewardWoodPerWave * wave)
	local iron = math.floor(W.rewardIron + W.rewardIronPerWave * wave)
	self.kit.wood += wood
	self.kit.iron += iron
	local healer = false
	for _, m in self.members do
		local class = if m.mind then m.mind.class else Gear.classOf(m)
		healer = healer or (class == "cleric" and standing(m))
	end
	local push = if healer then Infection.breakPush else (Infection :: any).breakPushNoHealer
	for _, m in self.members do
		if standing(m) then
			m.hp = math.min(m.maxHp, m.hp + m.maxHp * W.healBetweenWaves)
			m.infection = math.max(0, m.infection - push)
		end
	end
	if not row.skipped then
		payFloor(self, wave)
		KnightSkills.rechargeLastStand(self.members)
	end
	local level = lead(self)
	table.insert(self.news, { "cleared", wave, row.skipped, wood, iron, self.roundKills, math.floor(self.roundPoints + 0.5), level })
	self.roundKills, self.roundPoints = 0, 0
end

local function tickLedger(self: Game)
	for wave, row in table.clone(self.ledger) do
		if row.skipped and remaining(self, wave) <= 0 then
			payWave(self, wave)
		end
	end
end

local function clearWave(self: Game)
	payWave(self, self.wave)
	self.phase, self.timer = "rest", W.intermission
end

-- A boss round opens a stretch of tougher zombies (web waveBossWave, `skip.bossRule`).
local function bossWave(wave: number): boolean
	local S = (W :: any).skip
	if S.bossRule == "stretchEnd" then
		return Waves.tougher(wave)
	end
	return table.find(S.bossWaves, wave) ~= nil
end

-- Why N may not skip right now, or nil when it may (web waveSkipGate).
function Game.skipBlocked(self: Game): string?
	if next(self.kit.shops) then
		return "Supply post open"
	end
	for _, m in self.members do
		if m.dead then
			return "Waiting on the dead"
		elseif not standing(m) then
			return "Someone is down"
		end
	end
	local fight = self.phase == "fight"
	if fight and (self.toCome > 0 or self.rush) and self.skipLock then
		return "Wave still arriving"
	end
	local alive = #self.zombies
	if fight then
		if bossWave(self.wave) then
			return "Boss wave"
		end
		for _, z in self.zombies do
			if bossWave((if z.carry then z.carryWave else self.wave) :: number) then
				return "Boss zombies still up"
			end
		end
	end
	if bossWave(self.wave + 1) and alive > 0 then
		return "Clear the field before the boss"
	end
	if fight then
		if self.toCome > 0 or self.rush then
			return "Zombies still arriving"
		end
		if alive > (W :: any).skip.fightAliveMax then
			return `{alive} zombies left`
		end
	end
	return nil
end

-- Everyone playing has to hold N: a vote each, dropped when they let go.
function Game.voteSkip(self: Game, userId: number, on: boolean)
	if not on then
		self.skipVotes[userId] = nil
		return
	end
	local m = self:memberFor(userId)
	if self.phase == "lost" then
		self:skip(m)
		return
	end
	local why = self:skipBlocked()
	if why then
		table.insert(self.news, { "skipNo", userId, why })
		return
	end
	self.skipVotes[userId] = true
	local need, have = 0, 0
	for id in self.pilots do
		need += 1
		have += if self.skipVotes[id] then 1 else 0
	end
	if have < need then
		table.insert(self.news, { "skipVote", have, need })
		return
	end
	table.clear(self.skipVotes)
	self:skip()
end

-- The last few of a round (`lastFew.percent`) once all of it has arrived, each round counted by itself.
function Game.lastMarkedSlots(self: Game): { number }
	local out = {}
	if self.mode ~= "waves" or self.phase ~= "fight" then
		return out
	end
	local groups: { [number]: { slots: { number }, total: number, coming: number } } = {}
	for _, z in self.zombies do
		local of = (if z.carry then z.carryWave else self.wave) :: number
		local total = (if z.carry then z.carryTotal else self.total) :: number
		local g = groups[of]
		if not g then
			local coming = if of == self.wave then self.toCome + (if self.rush then self.rush.left else 0) else 0
			for _, b in self.carryBatches do
				coming += if b.w == of then b.n else 0
			end
			g = { slots = {}, total = total, coming = coming }
			groups[of] = g
		end
		table.insert(g.slots, z.slot)
	end
	for _, g in groups do
		if g.coming == 0 and #g.slots <= math.max(1, math.ceil(g.total * (W :: any).lastFew.percent / 100)) then
			for _, slot in g.slots do
				table.insert(out, slot)
			end
		end
	end
	table.sort(out)
	return out
end

-- Sent when the set changes, and now and then besides for anyone who joined since.
local function tellMarked(self: Game, dt: number)
	local slots = self:lastMarkedSlots()
	local said = table.concat(slots, ",")
	self.lastAge += dt
	if said ~= self.lastMarked or (said ~= "" and self.lastAge >= 2) then
		self.lastMarked, self.lastAge = said, 0
		table.insert(self.news, { "lastFew", slots })
	end
end

-- Client pred starts at Field.size/2 until plantRoot. After setMap the party is at
-- Field.home; without this snap, Studio showed the PC at map centre while zombies
-- walked to home ("not attracted to the PC").
local function snapPlayers(self: Game)
	for _, m in self.members do
		if not m.mind then
			m.z = SimMove.groundZ(m.x, m.y)
			m.vz = 0
			table.insert(self.news, { "snap", m.id, m.x, m.y })
		end
	end
end

local function enterFloor(self: Game)
	local f = Delve.generate(self.delveSeed, self.delveFloor)
	self.delve = f
	local rng = Delve.rng(self.delveSeed * 31 + self.delveFloor * 7919)
	self.secret = Delve.secret(f, rng)
	local map = Delve.toMap(f)
	Field.load(map)
	self.mapId = "delve"
	self.furniture = Delve.furnish(f, rng)
	local solids: { { number } } = {}
	self.fountain, self.graves, self.chests, self.spikes, self.blasts, self.traps = {}, {}, {}, {}, {}, {}
	self.wet = {}
	for _, d in self.furniture do
		if d.solid then
			for ty = d.y, d.y + d.d - 1 do
				for tx = d.x, d.x + d.w - 1 do
					table.insert(solids, { tx, ty })
				end
			end
		end
		if d.kind == "fountain" then
			table.insert(self.fountain, { x = d.x + d.w * 0.5, y = d.y + d.d * 0.5, used = false })
		elseif d.kind == "grave" then
			table.insert(self.graves, { x = d.x + 0.5, y = d.y + 1, used = false })
		end
	end
	Field.setPropSolid(solids)
	local hx, hy = Delve.hatchAt(f)
	self.stairs = { x = hx + 0.5, y = hy + 0.5 }
	self.delveOpen = not Delve.areaAt(self.delveFloor).last
	self.delveKey = false
	for _, z in self.zombies do
		table.insert(self.free, z.slot)
	end
	table.clear(self.zombies)
	table.clear(self.pickups)
	local spawns = Delve.populate(f, math.max(1, #self.members), rng)
	for _, s in spawns do
		spawnAt(self, s.name, s.x, s.y, self.delveFloor, nil, nil, { boss = s.boss, bearer = s.bearer, hpMul = s.hpMul })
	end
	local vx, vy = Delve.vaultAt(f)
	table.insert(self.chests, { x = vx + 0.5, y = vy + 0.5, locked = true, mimic = false, opened = false, vault = true })
	if self.secret then
		table.insert(self.chests, {
			x = self.secret.x + 1.5,
			y = self.secret.y + 1.5,
			locked = false,
			mimic = false,
			opened = false,
			vault = false,
		})
	end
	local dg = Delve.numbers() or {}
	if self.delveFloor > 1 then
		for _, c in self.chests do
			if not c.vault and rng() < (dg.mimicChance or 0.12) then
				c.mimic = true
			end
		end
	end
	local trapsN = dg.trapsPerFloor or 7
	for _ = 1, trapsN do
		for _try = 1, 20 do
			local r = f.rooms[1 + math.floor(rng() * #f.rooms)]
			local x = r.x + 1 + math.floor(rng() * math.max(1, r.w - 2))
			local y = r.y + 1 + math.floor(rng() * math.max(1, r.h - 2))
			if Delve.walkable(f, x, y) then
				table.insert(self.spikes, { x = x + 0.5, y = y + 0.5, t = 0, up = 0 })
				break
			end
		end
	end
	local weight = function(z: Zombie): number
		if (z :: any).boss then
			return 0
		end
		return ((z.kind :: any).xp or 1) * (if (z :: any).bearer then 2 else 1)
	end
	local all = 0
	for _, z in self.zombies do
		all += weight(z)
	end
	all = math.max(1, all)
	local bossShare = if (function()
		for _, z in self.zombies do
			if (z :: any).boss then
				return true
			end
		end
		return false
	end)()
		then (dg.bossXpShare or 0.35)
		else 0
	for _, z in self.zombies do
		(z :: any).xpPart = if (z :: any).boss then bossShare else ((1 - bossShare) * weight(z)) / all
	end
	self.delvePool = Delve.floorXp(self.delveFloor, Waves.xpNeed)
	local home = Field.home
	for _, m in self.members do
		m.x, m.y = home[1] + 0.5, home[2] + 0.5
		m.lastX, m.lastY = m.x, m.y
		if m.dead or m.down > 0 then
			m.down, m.dead, m.help = 0, false, 0
			m.hp = math.max(1, math.round(m.maxHp * (Delve.reviveHealth or 0.5)))
		end
	end
	self.phase = "fight"
	self.flow, self.flowRun = nil, nil
	KnightSkills.rechargeLastStand(self.members)
	table.insert(self.news, { "delve", self.delveFloor, self.delveSeed, Delve.areaAt(self.delveFloor).name, if self.delveOpen then 1 else 0 })
	snapPlayers(self)
end

function Game.startDelve(self: Game, seed: number?): boolean
	if self.mode == "delve" and self.begun == true and (self.delveFloor or 0) >= 1 then
		return true
	end
	if self.phase ~= "rest" and self.mode ~= "delve" then
		return false
	end
	self.begun = true
	self.mode = "delve"
	table.clear(Fort.pieces)
	self.delveSeed = seed or math.random(1, 2147483646)
	self.delveFloor = 1
	self.delveKills, self.delveBosses = 0, 0
	self.wave, self.toCome, self.timer = 0, 0, 0
	Ships.reset({})
	enterFloor(self)
	return true
end

function Game.takeStairs(self: Game, m: Member): boolean
	if self.mode ~= "delve" or not self.delveOpen or not self.stairs then
		return false
	end
	if not standing(m) then
		return false
	end
	local d = math.sqrt((m.x - self.stairs.x) ^ 2 + (m.y - self.stairs.y) ^ 2)
	if d > 1.6 then
		return false
	end
	if self.delveFloor >= Delve.floors then
		self.kit.coins += 200
		self.mode = "waves"
		self.delveFloor = 0
		Field.load(Maps.get("field", self.waveSeed or 7))
		self.mapId = Field.id
		Field.clearPropSolid()
		self.phase, self.timer = "rest", W.intermission
		for _, mem in self.members do
			mem.x, mem.y = Field.home[1] + 0.5, Field.home[2] + 0.5
			mem.lastX, mem.lastY = mem.x, mem.y
		end
		table.insert(self.news, { "won", Delve.floors, self.delveKills })
		table.insert(self.news, { "map", Field.id, self.waveSeed or 7 })
		return true
	end
	self.delveFloor += 1
	enterFloor(self)
	return true
end

function Game.glyph(self: Game, m: Member, el: string?, tx: number, ty: number, trap: boolean?, paid: boolean?): boolean
	if not m or (not paid and (not standing(m) or not Glyphs.has(m))) then
		return false
	end
	local id = el or self.glyphPick or "light"
	if el and el ~= "" then
		self.glyphPick = el
		id = el
	end
	local s = Glyphs.spec(id)
	if not s then
		return false
	end
	if not paid and not Glyphs.pay(m, id) then
		return false
	end
	local power = Glyphs.power()
	if trap then
		while #self.traps >= ((Numbers :: any).glyphs and (Numbers :: any).glyphs.trap and (Numbers :: any).glyphs.trap.max or 3) do
			table.remove(self.traps, 1)
		end
		table.insert(self.traps, { el = id, x = tx, y = ty, by = m, arm = 0.5, power = power })
		table.insert(self.news, { "trap", m.id, id, tx, ty })
		return true
	end
	local rad = (s.radius or 3) * power
	local dmg = (s.damage or 16) * power
	for _, z in self.zombies do
		if z.hp > 0 and Common.apart(z, { x = tx, y = ty }) <= rad + z.kind.size then
			local mul = if Glyphs.undead(z) then (s.undeadMultiplier or 1) else 1
			local taken = math.min(dmg * mul, z.hp)
			z.hp -= dmg * mul
			z.stun = math.max(z.stun, s.stun or 0)
			z.lastBy = m
			ShareXp.damage(self, m, taken, z, false)
			if z.hp <= 0 then
				killed(self, z, math.atan2(z.y - ty, z.x - tx), dmg * mul, "blow")
			end
		end
	end
	if id == "dark" then
		local n = 0
		for _, z in self.zombies do
			if z.hp > 0 and n < (s.drainHits or 3) and Common.apart(z, { x = tx, y = ty }) <= rad then
				m.hp = math.min(m.maxHp, m.hp + dmg * (s.drain or 0.5))
				n += 1
			end
		end
	end
	table.insert(self.news, { "glyph", m.id, id, tx, ty })
	return true
end

function Game.cycleGlyph(self: Game, m: Member): string
	self.glyphPick = Glyphs.next(self.glyphPick)
	table.insert(self.news, { "xbSay", m.id, self.glyphPick })
	return self.glyphPick
end

function Game.musketKey(self: Game, m: Member, which: string): string
	if not standing(m) or not Musket.held(m) then
		return "no"
	end
	if which == "V" then
		local tag = Bayonet.toggle(m)
		table.insert(self.news, { "xbSay", m.id, tag })
		return tag
	end
	if Runes.canInscribe(m) then
		m.runes = m.runes or Runes.new()
		local id = if which == "A" then "explode" elseif which == "B" then "pierce" elseif which == "dump" then "volley" else nil
		if id and Runes.inscribe(m.runes, id) then
			table.insert(self.news, { "xbSay", m.id, id })
			return id
		end
	end
	if which == "dump" then
		m.loads = m.loads or {}
		m.loads[Gear.weaponOf(m)] = Musket.newLoad()
		table.insert(self.news, { "xbSay", m.id, "Dumped" })
		return "dump"
	end
	if Musket.loaded(m) then
		return "loaded"
	end
	m.loads = m.loads or {}
	local ld = m.loads[Gear.weaponOf(m)] or Musket.newLoad()
	m.loads[Gear.weaponOf(m)] = ld
	local tag = Musket.key(ld, which, m)
	table.insert(self.news, { "xbSay", m.id, tag })
	return tag
end

function Game.restart(self: Game)
	for _, z in self.zombies do
		table.insert(self.free, z.slot)
	end
	table.clear(self.zombies)
	table.clear(self.fuses)
	table.clear((self :: any).barriers)
	table.clear((self :: any).angels)
	table.clear(self.shots)
	Fire.clear(self :: any)
	-- One input stream per player: keep the highest seq and sit them back on the Knight.
	for userId, _id in self.pilots do
		local knight = self:memberFor(userId)
		local pilot = self:pilotOf(userId)
		local seq = 0
		if knight then
			seq = math.max(seq, knight.inputSeq or 0)
		end
		if pilot then
			seq = math.max(seq, pilot.inputSeq or 0)
		end
		if knight then
			knight.inputSeq = seq
		end
		self.pilots[userId] = userId
	end
	for _, m in self.members do
		fresh(m)
	end
	table.clear(self.paid)
	Waves.reset()
	table.clear(self.pickups)
	self.pickupId = 0
	table.clear(Fort.pieces)
	self.flow, self.flowRun, self.simFrame, self.lodSeed = nil, nil, 0, 0
	self.wave, self.phase, self.timer, self.toCome = 0, "rest", W.intermission, 0
	table.clear(self.carryBatches)
	table.clear(self.ledger)
	table.clear(self.skipVotes)
	self.roundKills, self.roundPoints, self.lockN = 0, 0, 1
	Powder.clear(self)
	WaveKit.reset(self.kit)
	WaveKit.start(self.kit, self.members)
	if self.mode == "delve" then
		self.mode = "waves"
		self.delveFloor = 0
		self.delve = nil
		self.stairs = nil
		table.clear(self.furniture)
		Field.clearPropSolid()
		Field.load(Maps.get("field", self.waveSeed or 7))
		self.mapId = Field.id
		for _, mem in self.members do
			mem.x, mem.y = Field.home[1] + 0.5, Field.home[2] + 0.5
			mem.lastX, mem.lastY = mem.x, mem.y
		end
		table.insert(self.news, { "map", Field.id, self.waveSeed or 7 })
		snapPlayers(self)
	end
	table.insert(self.news, { "restart" })
end

function Game.setMap(self: Game, id: string, seed: number?): boolean
	if self.phase ~= "rest" then
		return false
	end
	self.begun = true
	if id ~= "islands" and id ~= "delve" then
		local land = if type(seed) == "number" then seed else (self.waveSeed or 7)
		self.waveSeed = math.clamp(math.floor(land), 1, 2147483646)
	end
	local data = Maps.get(id, self.waveSeed)
	Field.load(data)
	self.mapId = Field.id
	self.flow, self.flowRun = nil, nil
	table.clear(Fort.pieces)
	for _, m in self.members do
		m.x, m.y = Field.home[1] + 0.5, Field.home[2] + 0.5
		m.lastX, m.lastY = m.x, m.y
	end
	Ships.reset(Ships.forMap(Field.id))
	table.insert(self.news, { "map", Field.id, self.waveSeed or 7 })
	snapPlayers(self)
	return true
end

function Game.bootKit(self: Game)
	Field.setFortBlock(Fort.blocks)
	Field.setFortCost(Fort.pathCost)
	Field.setFortRise(Fort.rise)
	bindFortMove(self)
	Ships.reset(Ships.forMap(Field.id))
	if not self.kit.gamble then
		WaveKit.start(self.kit, self.members)
	end
end

function Game.setLooks(self: Game, m: Member, coded: string)
	local o = Looks.decode(coded)
	m.looks = Looks.encode(o)
	m.gender = o.gender
	m.hair = o.hair
end

-- Cuts a break short, skips the end screen, or during a round jumps ahead with leftovers carried forward.
function Game.skip(self: Game, by: Member?)
	if self.phase == "lost" then
		local host = self:hostIdOf()
		if not by or not host or by.id == host then
			self.timer = 0
		end
		return
	end
	if self:skipBlocked() then
		return
	end
	if self.phase ~= "fight" then
		self.timer = 0
		return
	end
	local row = self.ledger[self.wave]
	if row then
		row.skipped = true
	end
	for _, z in self.zombies do
		if not z.carry then
			z.carry = true
			z.carryWave = self.wave
			z.carryTotal = self.total
		end
	end
	beginWave(self)
	self.skipLock = true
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
	while carryQueued(self) > 0 and #self.zombies < Waves.alive(self.wave) do
		if not spawnOneCarry(self) then
			break
		end
	end
	if self.toCome > 0 then
		self.owed += self.total / Waves.seconds(self.wave) * dt
		while self.owed >= 1 and self.toCome > 0 and #self.zombies < Waves.alive(self.wave) do
			self.owed -= 1
			spawn(self, false)
			self.toCome -= 1
		end
	elseif ownRemaining(self) <= 0 then
		clearWave(self)
	end
end

-- Boot menu: Waves, The Islands, or Dungeons. Does not start the rest timer until this runs.
function Game.beginPlay(self: Game, id: string, seed: number?): boolean
	if id == "delve" then
		return self:startDelve()
	end
	self.begun = true
	if type(seed) == "number" then
		self.waveSeed = math.clamp(math.floor(seed), 1, 2147483646)
	end
	if id == "islands" then
		return self:setMap("islands")
	end
	if id == "field" or id == "waves" then
		return self:setMap("field", self.waveSeed or 7)
	end
	return false
end

function Game.step(self: Game, dt: number)
	if #self.members == 0 then
		return
	end
	for _, mem in self.members do
		mem.moveInbox = 0
	end
	-- Queued samples stay; takeQueuedMove spends one per player-driven body after this.
	if not self.begun then
		self.clock += dt
		return
	end
	(self :: any)._rules = RULES
	;(self :: any)._hurt = hurtMember
	self.clock += dt
	if self.phase == "lost" then
		self.timer -= dt
		if self.timer <= 0 then
			self:restart()
		end
		return
	end
	if self.mode == "delve" then
		-- Dungeons: no wave clock. Stairs open once the floor's boss (if any) is dead.
		local bossUp = false
		for _, z in self.zombies do
			if (z :: any).boss and z.hp > 0 then
				bossUp = true
				break
			end
		end
		if not bossUp and not self.delveOpen then
			local hx = if self.stairs then self.stairs.x else -9
			local hy = if self.stairs then self.stairs.y else -9
			local onHatch = false
			for _, mem in self.members do
				if standing(mem) and math.sqrt((mem.x - hx) ^ 2 + (mem.y - hy) ^ 2) < 1.6 then
					onHatch = true
					break
				end
			end
			if not onHatch then
				self.delveOpen = true
				table.insert(self.news, { "stairs", 1 })
			end
		end
	elseif self.phase == "rest" then
		self.timer -= dt
		if self.timer <= 0 then
			beginWave(self)
		end
	else
		self.fought += dt
		for _, m in self.members do
			m.seen += dt
		end
		stepStrays(self, dt)
		stepArrivals(self, dt)
		if self.toCome == 0 and not self.rush then
			self.skipLock = false
		end
		tickLedger(self)
		tellMarked(self, dt)
	end
	for i = #self.fuses, 1, -1 do
		local f = self.fuses[i]
		f.t -= dt
		if f.t <= 0 then
			table.remove(self.fuses, i)
			blast(self, f)
		end
	end
	if self.devGod then
		Dev.tick(self.members)
	end
	-- js/05-physics.js computeVis: markPick and sense use vis[]. Day waves, nightF 0.
	do
		local eyes = {}
		for _, mem in self.members do
			table.insert(eyes, {
				x = mem.x,
				y = mem.y,
				face = mem.face,
				ctrl = self:piloted(mem),
				hp = mem.hp,
				mz = mem.z or 0,
			})
		end
		Vision.compute(eyes, 0)
	end
	for _, m in self.members do
		stepMember(self, m, dt)
		if m.loads and Musket.held(m) then
			local ld = m.loads[Gear.weaponOf(m)]
			if ld and not Bayonet.busy(m) and not Field.water(m.x, m.y) then
				local tag = Musket.step(ld, dt, false)
				if tag == "done" then
					if Musket.finishStep(ld, m) then
						m.loads[Gear.weaponOf(m)] = nil
						table.insert(self.news, { "xbSay", m.id, "Loaded" })
					end
				elseif tag == "snap" then
					local charge = Musket.snapPan(ld, m)
					table.insert(self.news, { "xbSay", m.id, if charge == "ok" then "Good measure" elseif charge == "low" then "Too little powder" else "Too much powder" })
					if ld.step >= 5 and ld.charge == "ok" then
						m.loads[Gear.weaponOf(m)] = nil
					end
				end
			end
		end
		if m.runes then
			Runes.step(m.runes, dt)
		end
	end
	Fire.step(self :: any, RULES, dt)
	for i = #self.traps, 1, -1 do
		local tr = self.traps[i]
		tr.arm -= dt
		if tr.arm > 0 then
			continue
		end
		local sprung = false
		for _, z in self.zombies do
			if z.hp > 0 and Common.apart(z, tr) < 0.9 then
				sprung = true
				break
			end
		end
		if sprung then
			self:glyph(tr.by, tr.el, tr.x, tr.y, false, true)
			table.remove(self.traps, i)
		end
	end
	local dg = Delve.numbers() or {}
	for _, sp in self.spikes do
		if sp.up > 0 then
			sp.up -= dt
			continue
		end
		if sp.t > 0 then
			sp.t -= dt
			if sp.t <= 0 then
				sp.up = 0.4
				for _, mem in self.members do
					if standing(mem) and Common.apart(mem, sp) < 0.7 then
						hurtMember(self, mem, dg.trapDamage or 22, nil, 0, "trap", 0)
					end
				end
				for _, z in self.zombies do
					if z.hp > 0 and Common.apart(z, sp) < 0.7 then
						z.hp -= dg.trapDamage or 22
						if z.hp <= 0 then
							killed(self, z, 0, dg.trapDamage or 22, "blow")
						end
					end
				end
			end
		else
			for _, mem in self.members do
				if standing(mem) and Common.apart(mem, sp) < 0.55 then
					sp.t = dg.trapDelay or 0.45
					break
				end
			end
		end
	end
	for i = #self.blasts, 1, -1 do
		local b = self.blasts[i]
		if b.wait > 0 then
			b.wait -= dt
			continue
		end
		b.t -= dt
		if b.t <= 0 then
			table.remove(self.blasts, i)
			continue
		end
		for _, mem in self.members do
			if standing(mem) and Common.apart(mem, b) < b.r then
				hurtMember(self, mem, (b.by and b.by.kind.damage) or 10, b.by, 2, "blast", 0)
			end
		end
	end
	local living: { { x: number, y: number } } = {}
	for _, mem in self.members do
		if standing(mem) then
			table.insert(living, mem)
		end
	end
	Fort.openGates(living)
	local spikeBy: Member? = nil
	for _, mem in self.members do
		if standing(mem) then
			spikeBy = mem
			break
		end
	end
	Fort.tickSpikes(self.clock, dt, self.zombies :: any, function(z, amount, f)
		-- Web `f.by = m`: the builder, not whoever happens to be members[1].
		local owner = (f :: any).by or spikeBy
		if owner and z.hp > 0 then
			local dmg = amount * Fort.skill(lead(self))
			hitZombie(self, owner, z, dmg, 0, f, "tick")
			table.insert(self.news, { "spike", owner.id, dmg })
		end
	end)
	local ballista = (Numbers.build :: any).ballista
	if ballista then
		for _, f in Fort.pieces do
			if f.kind ~= "ballista" or not f.built then
				continue
			end
			local owner = (f :: any).by or spikeBy
			f.cd = math.max(0, (f.cd or 0) - dt)
			if f.cd > 0 or not owner then
				continue
			end
			local best: Zombie? = nil
			local bd = ballista.range or 10
			for _, z in self.zombies do
				if z.hp <= 0 then
					continue
				end
				local dist = math.sqrt((z.x - f.x) ^ 2 + (z.y - f.y) ^ 2)
				if dist < bd then
					best, bd = z, dist
				end
			end
			if best then
				f.cd = ballista.reload or 1.1
				local face = math.atan2(best.y - f.y, best.x - f.x)
				fireBolt(self, owner, f.x, f.y, face, ballista.damage or 32, ballista.range or 10, ballista.pierce or 2, ballista.boltSpeed or 16, "ballista")
			end
		end
	end
	for i = #self.guns, 1, -1 do
		local g = self.guns[i]
		local owned: Member? = nil
		for _, mem in self.members do
			if mem.id == g.by then
				owned = mem
				break
			end
		end
		local rate, free = 1, false
		if owned and g.kind == "turret" then
			rate, free = ClassPaths.gunRate(self, owned, g)
		end
		g.cd = math.max(0, g.cd - dt * rate)
		if g.kind == "barricade" then
			g.left -= dt
			-- js/44-engineer.js barricadeSpikes: carpenter extra, 0.15s ticks.
			if g.spikes then
				g.spikeAcc = (g.spikeAcc or 0) + dt
				if g.spikeAcc >= 0.15 then
					local tick = g.spikeAcc
					g.spikeAcc = 0
					local hit = Engineer.works.barricadeSpike * tick * Fort.skill(lead(self))
					local owner: Member? = nil
					for _, mem in self.members do
						if mem.id == g.by then
							owner = mem
							break
						end
					end
					if owner then
						for _, z in self.zombies do
							if z.hp > 0 and math.abs(z.x - g.x) <= 0.55 and math.abs(z.y - g.y) <= 0.55 then
								hitZombie(self, owner, z, hit, 0.5, { x = g.x, y = g.y, placed = true } :: any, "blow")
								z.slow = math.max(z.slow, Engineer.works.barricadeSlow)
								table.insert(self.news, { "spike", owner.id, hit })
							end
						end
					end
				end
			end
			if g.left <= 0 then
				table.remove(self.guns, i)
			end
			continue
		end
		local owner: Member? = nil
		for _, mem in self.members do
			if mem.id == g.by then
				owner = mem
				break
			end
		end
		if not owner or owner.dead then
			table.remove(self.guns, i)
			continue
		end
		local manned = false
		if not g.auto then
			for _, mem in self.members do
				if standing(mem) and mem.helping and Engineer.near({ g }, mem, g.by) == g then
					g.face = mem.face
					manned = true
					break
				end
			end
			if not manned then
				continue
			end
		end
		g.idle = (g.idle or 0) + dt
		if g.cd > 0 or g.left <= 0 then
			continue
		end
		local spec = Engineer.spec(g.auto)
		local best: Zombie? = nil
		local bd = spec.range
		for _, z in self.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - g.x) ^ 2 + (z.y - g.y) ^ 2)
				if d < bd then
					best, bd = z, d
				end
			end
		end
		-- Spotter: the foe its owner last hit comes first
		local spot = if Paths.has(owner, "spotter") then ClassPaths.spotted(self, owner) else nil
		if spot and apart(spot, g) < spec.range then
			best = spot
		end
		if best then
			g.idle = 0
			g.cd = spec.reload
			g.left -= if free then 0 else 1
			g.face = math.atan2(best.y - g.y, best.x - g.x)
			local dmg = Gear.item(Gear.weaponOf(owner))
			local hurt = (if dmg then dmg.damage else 23) * spec.damage * (1 + owner.stats.damage)
			fireBolt(self, owner, g.x, g.y, g.face, hurt, spec.range, spec.pierce, spec.boltSpeed, "turret")
			if g.left <= 0 then
				table.remove(self.guns, i)
			end
		end
	end
	ClassPaths.tickWorld(self, RULES, dt)
	stepZombies(self, dt)
	-- Web update(): members → enemies → overlap → projectiles. Overlap is inside stepZombies.
	-- Flying before zombies move made arrows hit every time; web misses ~20% on moving bodies.
	Magic.step(self :: any, RULES, dt)
	Divine.tickRun(self, RULES, dt)
	if self.mode == "waves" then
		Powder.step(self, {
			fireAt = function(x: number, y: number): (boolean, any)
				local f = self.fires.tiles[y // 1 * Field.size + x // 1 + 1]
				return f ~= nil, if f then f.by else nil
			end,
			detonate = function(z: any, by: any)
				detonate(self, z, by)
			end,
			burnZombie = function(z: any, share: number, by: any)
				local damage = Waves.health(math.max(1, self.wave)) * share
				local taken = math.min(damage, z.hp)
				z.hp -= damage
				if by then
					z.lastBy = by
					ShareXp.damage(self, by, taken, z, true)
				end
				if z.hp <= 0 then
					killed(self, z, 0, shown(damage, z.level), "burn")
				end
			end,
			burnMember = function(m: Member, damage: number)
				hurtMember(self, m, damage, nil, 0, "fire", 0)
			end,
		}, dt)
	end
	WaveKit.tick(self.kit, self.wave, lead(self), self.members, self.news, dt, self:weaponPlace())
	snapPoses(self)
end

function Game.weaponPlace(self: Game): Gear.Place
	return {
		pack = function(mem: Gear.Member, id: string)
			Inv.ensure(mem)
			if Inv.autoPlace(mem, id) then
				return true
			end
			if #mem.pack >= Pickups.PACK_MAX then
				return false
			end
			table.insert(mem.pack, id)
			return true
		end,
		drop = function(x: number, y: number, id: string)
			self.pickupId += 1
			table.insert(self.pickups, { id = self.pickupId, x = x, y = y, item = id })
		end,
	}
end

function Game.dropPickup(self: Game, x: number, y: number, item: string)
	self:weaponPlace().drop(x, y, item)
end

function Game.takePickup(self: Game, m: Member): boolean
	local p = Pickups.nearMember(self.pickups, m)
	if not p or m.dead or m.down > 0 then
		return false
	end
	if not Gear.receiveWeapon(m, p.item, self.news, self:weaponPlace(), false) then
		table.insert(self.news, { "full", m.id })
		return false
	end
	for i, other in self.pickups do
		if other.id == p.id then
			table.remove(self.pickups, i)
			break
		end
	end
	return true
end

function Game.swapFromPack(self: Game, m: Member, want: number?): boolean
	Inv.ensure(m)
	if Inv.swapWeapon(m, want) then
		local it = Gear.item(Gear.weaponOf(m))
		table.insert(self.news, { "equip", m.id, m.weapon, if it then it.name else m.weapon })
		return true
	end
	return Gear.swapFromPack(m, self.news, want)
end

function Game.invAct(self: Game, m: Member, op: string, a: any, b: any)
	Inv.ensure(m)
	if op == "pick" and type(a) == "number" and type(b) == "number" then
		Inv.pickCell(m, a // 1, b // 1)
	elseif op == "slot" and type(a) == "string" then
		Inv.pickSlot(m, a)
	elseif op == "rot" then
		Inv.rotateHeld(m)
	elseif op == "use" and type(a) == "number" and type(b) == "number" then
		local e = Inv.at(m, a // 1, b // 1)
		if e then
			Inv.useItem(m, e)
		end
	elseif op == "close" then
		Inv.close(m)
	end
end

function Game.interact(self: Game, m: Member): boolean
	local gun = Engineer.near(self.guns, m, m.id)
	if gun and not gun.auto then
		Engineer.pickup(self.guns, gun, Dev.ensureCaster(m).cooldowns)
		table.insert(self.news, { "fold", m.id, gun.x, gun.y })
		return true
	end
	if self:takePickup(m) then
		return true
	end
	if self.mode == "delve" then
		if self:takeStairs(m) then
			return true
		end
		if self.secret and not self.secret.open then
			local d = math.sqrt((m.x - (self.secret.doorX + 0.5)) ^ 2 + (m.y - (self.secret.doorY + 0.5)) ^ 2)
			if d < 1.6 then
				Delve.openSecret(self.delve, self.secret)
				Field.setOpen(self.secret.doorX, self.secret.doorY)
				table.insert(self.news, { "secret", self.secret.doorX, self.secret.doorY })
				return true
			end
		end
		for _, c in self.chests do
			if not c.opened and math.sqrt((m.x - c.x) ^ 2 + (m.y - c.y) ^ 2) < 1.5 then
				if c.mimic then
					c.opened = true
					spawnAt(self, "brute", c.x, c.y, self.delveFloor, nil, nil, { hpMul = 1.4 })
					table.insert(self.news, { "xbSay", m.id, "Mimic!" })
					return true
				end
				if c.locked and not self.delveKey then
					table.insert(self.news, { "xbSay", m.id, "Locked. Someone on this floor has the key" })
					return true
				end
				c.opened, c.locked = true, false
				if c.vault then
					self.delveKey = false
				end
				local cls = if m.mind then m.mind.class else "knight"
				local w = Loot.pick(cls, math.min(Numbers.loot.maxTier or 10, 2 + self.delveFloor // 3), nil, math.random())
				if w then
					self:dropPickup(c.x, c.y, w)
				end
				self.kit.coins += 8 + self.delveFloor * 2
				table.insert(self.news, { "chest", m.id, c.x, c.y })
				return true
			end
		end
		for _, o in self.fountain do
			if not o.used and math.sqrt((m.x - o.x) ^ 2 + (m.y - o.y) ^ 2) < 1.4 then
				o.used = true
				local dg = Delve.numbers() or {}
				local roll = math.random()
				if roll < (dg.fountainFoul or 0.25) then
					m.hp = math.max(1, m.hp - math.round(m.maxHp * (dg.fountainFoulDamage or 0.25)))
					table.insert(self.news, { "xbSay", m.id, "Foul water" })
				elseif roll < (dg.fountainFoul or 0.25) + (dg.fountainGift or 0.2) then
					addXp(self, m, Waves.xpNeed(math.min(m.level, (Numbers.levels.max or 20) - 1)) * 0.5)
					table.insert(self.news, { "xbSay", m.id, "You feel wiser" })
				else
					m.hp = m.maxHp
					m.stamina = m.maxStamina
					m.mana = m.maxMana
					table.insert(self.news, { "xbSay", m.id, "Refreshed" })
				end
				return true
			end
		end
		for _, o in self.graves do
			if not o.used and math.sqrt((m.x - o.x) ^ 2 + (m.y - o.y) ^ 2) < 1.4 then
				o.used = true
				self.kit.coins += math.random(5, 15)
				table.insert(self.news, { "coin", m.id, 10 })
				local dg = Delve.numbers() or {}
				if math.random() < (dg.graveItemChance or 0.5) then
					local w = Loot.pick(if m.mind then m.mind.class else "knight", 2, nil, math.random())
					if w then
						self:dropPickup(o.x, o.y + 0.5, w)
					end
				end
				if math.random() < (dg.graveUndead or 0.5) then
					spawnAt(self, "undead", o.x, o.y + 0.4, self.delveFloor)
				end
				return true
			end
		end
		return false
	end
	if WaveKit.nearGamble(self.kit, m) then
		return WaveKit.beginGamble(self.kit, self.wave, m)
	end
	if WaveKit.nearSupply(m) then
		return WaveKit.toggleShop(self.kit, m)
	end
	return false
end

function Game.buy(self: Game, m: Member, index: number): boolean
	if not WaveKit.shopOpen(self.kit, m) then
		return false
	end
	if index == 5 then
		local dead: Member? = nil
		for _, one in self.members do
			if one.dead then
				dead = one
				break
			end
		end
		if not dead then
			return false
		end
		local cost = WaveKit.payRevive(self.kit)
		if not cost then
			return false
		end
		raiseOne(self, dead, m)
		ShareXp.rejoin(self, dead)
		ShareXp.revive(self, m)
		table.insert(self.news, { "shop", m.id, "Revive", dead.kit and dead.kit.name or "Ally" })
		return true
	end
	return WaveKit.buy(self.kit, index, m, self.news)
end

ShareXp.grant = function(run: any, m: any, n: number)
	addXp(run, m, n, true)
end

return Game
