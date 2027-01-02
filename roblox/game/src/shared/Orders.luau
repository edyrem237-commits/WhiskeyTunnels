--!strict
-- RimWorld-style companion orders (js/54-orders.js): where they stand, whom they fight, and one-off tasks.
local Common = require("./Common")
local Field = require("./Field")
local Magic = require("./Magic")
local Divine = require("./Divine")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")
local Bard = require("./Bard")
local Engineer = require("./Engineer")

local apart = Common.apart
local Spells = Numbers.companions.spells
local Healer = Numbers.companions.cleric
local Down = Numbers.down
local W = Numbers.waves

local ORD = {
	tap = 0.25, -- seconds: a longer right press is a guard
	row = 26,
	head = 24,
	title = 40,
	col = 250,
	point = 4.5,
	guard = 5,
	near = 3.5,
	farHit = 9,
}

export type Rts = {
	post: string,
	fire: string,
	dist: string,
	target: string?,
	allowed: { [string]: boolean },
}

export type Task =
	{ type: "heal", who: Common.Member, dry: boolean? }
	| { type: "focus", foe: Common.Zombie }
	| { type: "prayer", list: { string }, begun: boolean }
	| { type: "song", id: number, begun: boolean? }
	| { type: "fold" }
	| { type: "revive", who: Common.Member }

type Member = Common.Member
type Run = Common.Run
type Rules = Common.Rules

local DIST = {
	close = { min = 0, max = 1.5, formOffset = -1.35 },
	mid = { min = 2.2, max = 4.0, formOffset = 0.7 },
	far = { min = 4.5, max = 6.5, formOffset = 2.3 },
}

-- Web AI_CLASS_DEFAULTS (js/01-config.js). Missing flags count as on (`allows`).
local DEFAULTS: { [string]: Rts } = {
	barbarian = { post = "follow", fire = "free", dist = "close", allowed = { melee = true, ranged = false, clerical = false, magic = false } },
	knight = { post = "follow", fire = "free", dist = "close", allowed = { melee = true, ranged = true, clerical = false, magic = false } },
	engineer = { post = "follow", fire = "free", dist = "mid", allowed = { melee = true, ranged = false, clerical = false, magic = false, build = true } },
	glyph_engineer = { post = "follow", fire = "free", dist = "far", allowed = { melee = true, ranged = false, clerical = false, magic = false, build = true } },
	cleric = {
		post = "follow",
		fire = "free",
		dist = "mid",
		allowed = { melee = true, ranged = false, clerical = true, magic = false, heal = true },
	},
	mage = { post = "follow", fire = "free", dist = "far", allowed = { melee = false, ranged = false, clerical = false, magic = true } },
	ranger = { post = "follow", fire = "free", dist = "far", allowed = { melee = false, ranged = true, clerical = false, magic = false } },
	-- Web: no AI_CLASS_DEFAULTS.bowman, so knight flags; dist from alternateStats.aiDist (data tool).
	bowman = { post = "follow", fire = "free", dist = "mid", allowed = { melee = true, ranged = true, clerical = false, magic = false } },
	musketeer = { post = "follow", fire = "free", dist = "mid", allowed = { melee = true, ranged = true, clerical = false, magic = false } },
	mage_musketeer = { post = "follow", fire = "free", dist = "far", allowed = { melee = true, ranged = true, clerical = false, magic = false, runes = true } },
	bard = { post = "follow", fire = "free", dist = "mid", allowed = { melee = true, ranged = false, clerical = false, magic = false, music = true } },
	-- Web engineer.alternateStats.aiDist is close (data/defaults.json); overlay from Numbers.aiDist.
	carpenter = { post = "follow", fire = "free", dist = "close", allowed = { melee = true, ranged = false, clerical = false, magic = false, build = true } },
	nun = {
		post = "follow",
		fire = "free",
		dist = "far",
		allowed = { melee = true, ranged = false, clerical = true, magic = false, heal = true },
	},
	darkpriest = {
		post = "follow",
		fire = "free",
		dist = "mid",
		allowed = { melee = true, ranged = false, clerical = true, magic = true, heal = true },
	},
}

local Orders = {}

local function shift(m: Member, dx: number, dy: number)
	Field.moveBody(m, dx, dy)
end

local function classOf(m: Member): string
	if m.subclass and DEFAULTS[m.subclass] then
		return m.subclass
	end
	if m.mind then
		return m.mind.class
	end
	return "knight"
end

local POST_TEXT = { follow = "Follow me", point = "Take point", guard = "Stay at my side", hold = "Hold here" }
local FIRE_TEXT = { free = "Any enemy", near = "Only close ones", hold = "Nobody" }
local DIST_TEXT = { close = "Up close", mid = "A step back", far = "From afar" }
local TARGET_TEXT = { threat = "Biggest threat", near = "Closest", strong = "Highest HP", weak = "Lowest HP" }
local FIRE_KEYS = { "free", "near", "hold" }
local DIST_KEYS = { "close", "mid", "far" }
local TARGET_KEYS = { "threat", "near", "strong", "weak" }
local ABILITY_ORDER = {
	shoulderCharge = "Charge the nearest enemy",
	throwingAxe = "Throw your axe",
	markTarget = "Mark the toughest enemy",
	swivelGun = "Set up a swivel gun here",
	glyphTurret = "Set up a turret here",
	quickBarricade = "Put up a barricade here",
}

local function nextOf(keys: { string }, now: string): string
	for i, k in keys do
		if k == now then
			return keys[i % #keys + 1]
		end
	end
	return keys[1]
end

function Orders.classAbilities(m: Member): { string }
	local cls = classOf(m)
	if cls == "barbarian" then
		return { "shoulderCharge" }
	elseif cls == "ranger" or cls == "bowman" then
		return { "markTarget" }
	elseif cls == "engineer" then
		return { "swivelGun" }
	elseif cls == "glyph_engineer" then
		return { "glyphTurret" }
	elseif cls == "carpenter" then
		return { "quickBarricade", "throwingAxe" }
	end
	return {}
end

local function clerical(m: Member): boolean
	local cls = classOf(m)
	return cls == "cleric" or cls == "nun" or cls == "darkpriest"
end

local function bardOf(m: Member): boolean
	return classOf(m) == "bard" or Bard.of(m)
end

function Orders.ensure(m: Member)
	-- js/03-party.js makeMember always sets rts, including the held body.
	if not m.rts then
		local cls = classOf(m)
		local d = DEFAULTS[cls] or DEFAULTS.knight
		-- js/03-party.js: dist is c.aiDist || AI_CLASS_DEFAULTS[subclass||cid].dist
		local overlay = ((Numbers.companions :: any).aiDist or {})[cls]
		m.rts = {
			post = d.post,
			fire = d.fire,
			dist = overlay or d.dist,
			allowed = table.clone(d.allowed),
		}
	end
end

local function allows(m: Member, flag: string): boolean
	Orders.ensure(m)
	local a = (m.rts :: Rts).allowed
	if a[flag] ~= nil then
		return a[flag] :: boolean
	end
	if flag == "heal" then
		local clerical = a.clerical
		if clerical ~= nil then
			return clerical
		end
	end
	return true
end

local function postOf(m: Member): string
	Orders.ensure(m)
	return (m.rts :: Rts).post
end

function Orders.holding(m: Member): boolean
	return m.holdAt ~= nil and m.mind ~= nil
end

-- js/53-companionai.js targetOf: rts.target, else Venor strong, else threat.
function Orders.targetOf(m: Member): string
	Orders.ensure(m)
	local t = (m.rts :: Rts).target
	if type(t) == "string" and (TARGET_TEXT :: any)[t] then
		return t
	end
	local kit = m.kit
	if kit and (kit :: any).id == "venor" then
		return "strong"
	end
	return "threat"
end

function Orders.focusFoe(m: Member): Common.Zombie?
	local t = m.task
	if t and t.type == "focus" and t.foe.hp > 0 then
		return t.foe
	end
	return nil
end

function Orders.mayFight(m: Member, e: Common.Zombie, ctrl: Member): boolean
	Orders.ensure(m)
	local rts = m.rts :: Rts
	local fire = rts.fire
	if fire == "hold" then
		return false
	end
	local own = apart(e, m)
	local yours = if ctrl then apart(e, ctrl) else own
	if fire == "near" and own > ORD.near and yours > ORD.near then
		return false
	end
	if postOf(m) == "guard" and not Orders.holding(m) and yours > ORD.guard and own > 2.5 then
		return false
	end
	return true
end

function Orders.postSpot(m: Member, ctrl: Member, side: number): { x: number, y: number }?
	local post = postOf(m)
	if post == "guard" then
		local a = ctrl.face + (math.pi / 2) * side
		return { x = ctrl.x + math.cos(a), y = ctrl.y + math.sin(a) }
	end
	if post ~= "point" then
		return nil
	end
	local heading = ctrl.heading
	local a = heading + 0.22 * side
	for _, far in { ORD.point, 3, 1.8 } do
		local x = ctrl.x + math.cos(a) * far
		local y = ctrl.y + math.sin(a) * far
		if Field.clear(ctrl.x, ctrl.y, x, y) and Field.passableParty(x, y, x, y) then
			return { x = x, y = y }
		end
	end
	return nil
end

function Orders.clearTask(m: Member)
	m.task = nil
	m.way = nil
	if m.mind then
		m.mind.lifting = nil
	end
	m.helping = false
end

local function endTask(m: Member, word: string?)
	if not m.task then
		return
	end
	Orders.clearTask(m)
	if word then
		-- news handled by caller if needed
	end
end

-- js/54-orders.js clearOrders: drop the one-off task and hold-here; standing rts stay.
function Orders.clearNow(m: Member)
	endTask(m)
	m.holdAt = nil
	m.held = false
end

-- Walks m to within `reach` of p, by a path when there is no straight way (web orderWalk).
local function walkTo(run: Run, m: Member, p: { x: number, y: number }, sp: number, dt: number, reach: number): boolean
	local d = apart(m, p)
	if d <= reach and (Field.clear(m.x, m.y, p.x, p.y) or d < 0.3) then
		return true
	end
	if Field.clear(m.x, m.y, p.x, p.y) then
		local dx, dy = p.x - m.x, p.y - m.y
		local l = math.sqrt(dx * dx + dy * dy)
		if l < 1e-4 then
			return true
		end
		local step = math.min(l, sp * dt)
		m.face = math.atan2(dy, dx)
		shift(m, dx / l * step, dy / l * step)
		return false
	end
	local trail = m.orderTrail
	if not trail or trail.tx ~= p.x or trail.ty ~= p.y or run.clock - trail.at > 0.35 then
		trail = { tx = p.x, ty = p.y, flow = Field.flow({ p }, 60), at = run.clock }
		m.orderTrail = trail
	end
	local x, y = Field.follow(trail.flow, m.x, m.y)
	if x and y then
		m.face = math.atan2(y - m.y, x - m.x)
		shift(m, math.cos(m.face) * sp * dt, math.sin(m.face) * sp * dt)
	end
	return false
end

Orders.walkTo = walkTo

-- The Nun's three rows (web orderRows).
local PRAYERS = {
	{ id = "prayRestore", label = "Pray: health and stamina", list = { "restore_health", "restore_stamina" } },
	{ id = "prayShield", label = "Pray: Divine Shield", list = { "divine_shield" } },
	{ id = "prayStrength", label = "Pray: more health and stamina", list = { "bless_health", "bless_stamina" } },
}

-- A barrier two tiles ahead of you, across the way you look, or the way the nearest enemy comes (web orderBarrier).
local function orderBarrier(run: Run, m: Member, ctrl: Member)
	local near, d = nil :: Common.Zombie?, 9
	for _, z in run.zombies do
		local far = apart(z, ctrl)
		if z.hp > 0 and far < d and Field.clear(ctrl.x, ctrl.y, z.x, z.y) then
			near, d = z, far
		end
	end
	local a = if near then math.atan2(near.y - ctrl.y, near.x - ctrl.x) else ctrl.face
	local at = if near then math.min(2, d * 0.5) else 2
	local why = Divine.raiseAcross(run :: any, m, ctrl.x + math.cos(a) * at, ctrl.y + math.sin(a) * at, Divine.spells.divine_barrier.segments)
	return why == ""
end

-- One frame of a standing order. True when the task used the frame.
function Orders.runTask(run: Run, rules: Rules, m: Member, ctrl: Member, sp: number, dt: number): boolean
	local T = m.task
	if not T then
		return false
	end
	local busy = false
	local function hold(): boolean
		m.blocking = false
		busy = true
		return true
	end
	if T.type == "heal" then
		local p = T.who
		if p.hp <= 0 or not Common.standing(p) or (p.hp >= p.maxHp - 0.01 and p.infection <= 0.01) then
			endTask(m)
			return false
		end
		-- out of mana: carry on as usual until there is enough for a few seconds of it
		local cost = Divine.healCost(m)
		if m.mana < cost * (if T.dry then 4 else 0.2) then
			T.dry = true
			return false
		end
		T.dry = false
		local reach = Divine.healReach(m)
		if p ~= m and not walkTo(run, m, p, sp, dt, reach * 0.8) then
			return hold()
		end
		if p ~= m then
			m.face = math.atan2(p.y - m.y, p.x - m.x)
		end
		Divine.healTick(run, rules, m, p, dt)
		return hold()
	end
	if T.type == "focus" then
		local e = T.foe
		if e.hp <= 0 then
			endTask(m)
			return false
		end
		local item = Gear.item(Gear.weaponOf(m))
		local range = if item then (item :: any).range else nil
		local reach = math.max((if type(range) == "number" then range else 0) * 0.9, ORD.farHit)
		if Orders.holding(m) or (apart(e, m) <= reach and Field.clear(m.x, m.y, e.x, e.y)) then
			return false
		end
		walkTo(run, m, e, sp, dt, 1)
		return hold()
	end
	if T.type == "revive" then
		local p = T.who
		if p.down <= 0 then
			endTask(m)
			return false
		end
		if walkTo(run, m, p, sp, dt, Down.reach * 0.7) then
			m.helping = true
		end
		return hold()
	end
	if T.type == "prayer" then
		local a = m :: any
		if a.pray then
			return hold()
		end
		if T.begun then
			endTask(m, "Amen")
			return false
		end
		if not walkTo(run, m, ctrl, sp, dt, 1.2) then
			return hold()
		end
		a.prayers = table.clone(T.list)
		T.begun = true
		if Divine.startPrayer(run, m) ~= "" then
			endTask(m)
			return false
		end
		return hold()
	end
	if T.type == "song" then
		if not m.playing then
			if T.begun then
				endTask(m)
				return false
			end
			m.instrument = T.id
			m.playing = true
			T.begun = true
		end
		walkTo(run, m, ctrl, sp, dt, Bard.range * 0.5)
		return hold()
	end
	if T.type == "fold" then
		local guns = (run :: any).guns
		if type(guns) ~= "table" then
			endTask(m)
			return false
		end
		local g = Engineer.near(guns, m, m.id)
		if not g then
			endTask(m)
			return false
		end
		if walkTo(run, m, { x = g.x, y = g.y }, sp, dt, Engineer.works.reach * 0.9) then
			local mind = m.mind
			if mind then
				Engineer.pickup(guns, g, mind.cooldowns)
			end
			endTask(m)
		end
		return hold()
	end
	return false
end

-- Apply a menu choice from a player. Returns false if refused.
function Orders.apply(run: Run, m: Member, ctrl: Member, id: string, extra: any): boolean
	if not m.mind or not Common.standing(m) then
		return false
	end
	Orders.ensure(m)
	local rts = m.rts :: Rts
	if id == "follow" or id == "point" or id == "guard" then
		endTask(m)
		m.holdAt = nil
		m.held = false
		rts.post = id
		table.insert(run.news, { "say", m.id, "orders", id })
		return true
	end
	-- Hold here is a post, not Fight: Nobody. Web `POST_TEXT.hold` vs `FIRE_TEXT.hold`.
	if id == "hold" then
		endTask(m)
		m.holdAt = { x = m.x, y = m.y }
		m.held = false
		table.insert(run.news, { "say", m.id, "orders", "hold" })
		return true
	end
	if id == "stop" then
		endTask(m)
		return true
	end
	if id == "healMe" then
		if not Magic.knows(m, "heal") then
			return false
		end
		m.task = { type = "heal", who = ctrl, dry = false }
		table.insert(run.news, { "say", m.id, "task", "heal" })
		return true
	end
	if id == "healWorst" then
		if not Magic.knows(m, "heal") then
			return false
		end
		local who = extra
		if type(who) ~= "table" then
			who = nil
			local most = -1
			for _, p in run.members do
				if p ~= ctrl and Common.standing(p) and (p.hp < p.maxHp or p.infection > 0.01) then
					local b = 1 - p.hp / p.maxHp
					if b > most then
						who, most = p, b
					end
				end
			end
		end
		if not who then
			return false
		end
		m.task = { type = "heal", who = who, dry = false }
		table.insert(run.news, { "say", m.id, "task", "heal" })
		return true
	end
	if id == "barrier" and Divine.rite(m) == "cleric" and extra == nil then
		return orderBarrier(run, m, ctrl)
	end
	for _, row in PRAYERS do
		if id == row.id then
			local list: { string } = {}
			for _, want in row.list do
				if Magic.knows(m, want) then
					table.insert(list, want)
				end
			end
			if #list == 0 then
				return false
			end
			m.task = { type = "prayer", list = list, begun = false }
			table.insert(run.news, { "say", m.id, "task", "prayer" })
			return true
		end
	end
	if id == "fold" then
		m.task = { type = "fold" }
		table.insert(run.news, { "say", m.id, "task", "fold" })
		return true
	end
	if string.sub(id, 1, 5) == "song_" then
		local name = string.sub(id, 6)
		for i, inst in Bard.list() do
			if inst.id == name and inst.kind == "song" then
				m.task = { type = "song", id = i, begun = false }
				table.insert(run.news, { "say", m.id, "task", "song" })
				return true
			end
		end
		return false
	end
	if string.sub(id, 1, 7) == "revive_" then
		local want = tonumber(string.sub(id, 8))
		for _, p in run.members do
			if p.down > 0 and (want == nil or p.id == want) then
				m.task = { type = "revive", who = p }
				table.insert(run.news, { "say", m.id, "task", "revive" })
				return true
			end
		end
		return false
	end
	-- Fight / Stand cycle (web `cycle('fire'/'dist')`). Value in `extra`, else the next choice.
	if id == "fire" then
		local v = if type(extra) == "string" and (FIRE_TEXT :: any)[extra] then extra else nextOf(FIRE_KEYS, rts.fire)
		rts.fire = v
		table.insert(run.news, { "say", m.id, "orders", "fire:" .. v })
		return true
	end
	if id == "dist" then
		if type(extra) == "string" and (DIST_TEXT :: any)[extra] then
			rts.dist = extra
		else
			rts.dist = nextOf(DIST_KEYS, rts.dist)
		end
		table.insert(run.news, { "say", m.id, "orders", "dist:" .. rts.dist })
		return true
	end
	if id == "target" then
		local now = Orders.targetOf(m)
		local v = if type(extra) == "string" and (TARGET_TEXT :: any)[extra] then extra else nextOf(TARGET_KEYS, now)
		rts.target = v
		table.insert(run.news, { "say", m.id, "orders", "target:" .. v })
		return true
	end
	-- leftover ids from the old one-button list
	if id == "free" or id == "near" then
		rts.fire = id
		return true
	end
	if id == "fire_hold" then
		rts.fire = "hold"
		return true
	end
	if id == "close" or id == "mid" or id == "far" then
		rts.dist = id
		return true
	end
	local function toggle(flag: string, on: boolean?): boolean
		if on == nil then
			rts.allowed[flag] = not allows(m, flag)
		else
			rts.allowed[flag] = on
		end
		return true
	end
	if id == "magic" or id == "melee" or id == "heal" or id == "ranged" or id == "music" or id == "items" or id == "build" or id == "runes" or id == "divinity" or id == "barrier" or id == "prayers" then
		local on = extra
		if type(on) ~= "boolean" then
			on = nil
		end
		return toggle(id, on)
	end
	if (ABILITY_ORDER :: any)[id] then
		local on = extra
		if type(on) ~= "boolean" then
			on = nil
		end
		return toggle(id, on)
	end
	if id == "magic_on" then
		return toggle("magic", true)
	elseif id == "magic_off" then
		return toggle("magic", false)
	elseif id == "melee_on" then
		return toggle("melee", true)
	elseif id == "melee_off" then
		return toggle("melee", false)
	elseif id == "heal_on" then
		return toggle("heal", true)
	elseif id == "heal_off" then
		return toggle("heal", false)
	end
	return false
end

function Orders.goHold(run: Run, m: Member, x: number, y: number): boolean
	local gx, gy = math.floor(x), math.floor(y)
	if gx < 0 or gy < 0 or gx >= Field.size or gy >= Field.size or not Field.passableParty(gx + 0.5, gy + 0.5, gx + 0.5, gy + 0.5) then
		return false
	end
	endTask(m)
	m.holdAt = { x = x, y = y }
	m.held = false
	table.insert(run.news, { "say", m.id, "task", "go" })
	return true
end

function Orders.attackFoe(run: Run, m: Member, slot: number): boolean
	for _, z in run.zombies do
		if z.slot == slot then
			m.task = { type = "focus", foe = z }
			table.insert(run.news, { "say", m.id, "task", "focus" })
			return true
		end
	end
	return false
end

export type Row = {
	id: string,
	label: string,
	group: string,
	on: boolean?,
	off: string?,
	value: any,
	next: any,
	text: string?,
	pick: string?,
}

function Orders.rows(m: Member, ctrl: Member, run: Run?): { Row }
	Orders.ensure(m)
	local rows: { Row } = {}
	local function add(group: string, id: string, label: string, more: { [string]: any }?)
		local row: Row = { group = group, id = id, label = label }
		if more then
			row.on = more.on
			row.off = more.off
			row.value = more.value
			row.next = more.next
			row.text = more.text
			row.pick = more.pick
		end
		table.insert(rows, row)
	end
	for _, post in { "follow", "point", "guard", "hold" } do
		add("where", post, POST_TEXT[post] :: string, {
			on = if post == "hold" then m.holdAt ~= nil else m.holdAt == nil and postOf(m) == post,
		})
	end
	add("where", "go", "Go and hold a spot…", { pick = "spot" })
	if m.task then
		add("now", "stop", "Stop current order")
	end
	if clerical(m) then
		local no = if Magic.knows(m, "heal") then "" else "not learned"
		local whole = ctrl.hp >= ctrl.maxHp and ctrl.infection <= 0.01
		add("now", "healMe", "Heal me", { off = if no ~= "" then no elseif whole then "unhurt" else nil })
		local worst: Member? = nil
		local most = -1
		if run then
			for _, p in run.members do
				if p ~= ctrl and Common.standing(p) and (p.hp < p.maxHp or p.infection > 0.01) then
					local b = 1 - p.hp / p.maxHp
					if b > most then
						worst, most = p, b
					end
				end
			end
		end
		if worst then
			local label = if worst == m then "Heal yourself" else "Heal " .. ((worst.kit and worst.kit.name) or "ally")
			add("now", "healWorst", label, { off = if no ~= "" then no else nil })
		end
	end
	if Divine.rite(m) == "cleric" then
		local why = if run then Divine.barrierBlocked(run :: any, m) else ""
		add("now", "barrier", "Raise a barrier in front of me", { off = if why ~= "" then string.lower(why) else nil })
	elseif Divine.rite(m) == "nun" then
		for _, row in PRAYERS do
			local off = if (m :: any).pray then "praying" elseif m.mana < Divine.prayerMana(m, row.list) then "low mana" else nil
			add("now", row.id, row.label, { off = off })
		end
	end
	local seenFoe = false
	if run then
		for _, z in run.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - ctrl.x) ^ 2 + (z.y - ctrl.y) ^ 2)
				if d < 14 then
					seenFoe = true
					break
				end
			end
		end
	end
	add("now", "attack", "Attack a target…", { pick = "foe", off = if seenFoe then nil else "none in sight" })
	for _, ab in Orders.classAbilities(m) do
		add("now", ab, ABILITY_ORDER[ab] or ab)
	end
	if run then
		local guns = (run :: any).guns
		if type(guns) == "table" and Engineer.owned(guns, m.id) > 0 then
			add("now", "fold", "Pick up the turret")
		end
	end
	if bardOf(m) then
		for _, inst in Bard.list() do
			if inst.kind == "song" then
				add("now", "song_" .. inst.id, "Play the " .. string.lower(inst.name))
			end
		end
	end
	if run then
		for _, p in run.members do
			if p.down > 0 then
				local name = if p == ctrl then "you" else ((p.kit and p.kit.name) or "ally")
				add("now", "revive_" .. tostring(p.id), "Get " .. name .. " up")
			end
		end
	end
	if m.hp < m.maxHp then
		add("now", "useHeal", "Use a bandage")
	end
	add("now", "control", "Let me take over")
	local fireNow = (m.rts :: Rts).fire
	add("fight", "fire", "Fight", {
		value = fireNow,
		next = nextOf(FIRE_KEYS, fireNow),
		text = (FIRE_TEXT :: any)[fireNow],
	})
	local targetNow = Orders.targetOf(m)
	add("fight", "target", "Target", {
		value = targetNow,
		next = nextOf(TARGET_KEYS, targetNow),
		text = (TARGET_TEXT :: any)[targetNow],
	})
	local distNow = (m.rts :: Rts).dist
	add("fight", "dist", "Stand", {
		value = distNow,
		next = nextOf(DIST_KEYS, distNow),
		text = (DIST_TEXT :: any)[distNow],
	})
	local function own(flag: string, label: string)
		add("own", flag, label, { value = allows(m, flag), next = not allows(m, flag) })
	end
	if clerical(m) then
		own("heal", "Heal allies")
	end
	if Divine.rite(m) == "cleric" then
		own("divinity", "Use Melee Divinity")
		own("barrier", "Raise barriers")
	elseif Divine.rite(m) == "nun" then
		own("prayers", "Pray when it is quiet")
	end
	if bardOf(m) then
		own("music", "Play music")
	end
	local cls = classOf(m)
	if cls == "mage" or cls == "mage_musketeer" then
		own("magic", if cls == "mage" then "Cast attack spells" else "Cast glyphs")
	end
	if cls == "ranger" or cls == "bowman" or cls == "musketeer" or cls == "mage_musketeer" or cls == "knight" then
		own("ranged", "Shoot")
	end
	if cls == "mage_musketeer" then
		own("runes", "Inscribe runes")
	end
	own("melee", if cls == "musketeer" or cls == "mage_musketeer" then "Bayonet charges" else "Fight hand to hand")
	for _, ab in Orders.classAbilities(m) do
		own(ab, "Use " .. (ABILITY_ORDER[ab] or ab))
	end
	-- Web `canBuild()` is waves mode; missing flags count as on, so everyone has this switch.
	own("build", "Build and repair")
	own("items", "Use potions and bandages")
	return rows
end

function Orders.band(m: Member): typeof(DIST.mid)
	Orders.ensure(m)
	local dist = (m.rts :: Rts).dist
	return (DIST :: any)[dist] or DIST.mid
end

function Orders.allowsMagic(m: Member): boolean
	return allows(m, "magic")
end

function Orders.allowsMelee(m: Member): boolean
	return allows(m, "melee")
end

function Orders.allowsRanged(m: Member): boolean
	return allows(m, "ranged")
end

function Orders.allowsItems(m: Member): boolean
	return allows(m, "items")
end

function Orders.allowsMusic(m: Member): boolean
	return allows(m, "music")
end

function Orders.allowsBuild(m: Member): boolean
	return allows(m, "build")
end

function Orders.allowsHeal(m: Member): boolean
	return allows(m, "heal")
end

function Orders.allows(m: Member, flag: string): boolean
	return allows(m, flag)
end

Orders.POST_TEXT = POST_TEXT
Orders.FIRE_TEXT = FIRE_TEXT
Orders.TARGET_TEXT = TARGET_TEXT
Orders.DIST_TEXT = DIST_TEXT
Orders.ABILITY_ORDER = ABILITY_ORDER
Orders.TAP = ORD.tap
Orders.ROW = ORD.row
Orders.HEAD = ORD.head
Orders.TITLE = ORD.title
Orders.COL = ORD.col

return Orders