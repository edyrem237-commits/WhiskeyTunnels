--!strict
-- RimWorld-style companion orders (js/54-orders.js): where they stand, whom they fight, and one-off tasks.
local Common = require("./Common")
local Field = require("./Field")
local Magic = require("./Magic")
local Numbers = require("./data/Numbers")

local apart = Common.apart
local Spells = Numbers.companions.spells
local Healer = Numbers.companions.cleric
local Down = Numbers.down
local W = Numbers.waves

local ORD = {
	point = 4.5,
	guard = 5,
	near = 3.5,
	farHit = 9,
}

export type Rts = {
	post: string,
	fire: string,
	dist: string,
	allowed: { [string]: boolean },
}

export type Task =
	{ type: "heal", who: Common.Member, dry: boolean? }
	| { type: "focus", foe: Common.Zombie }
	| { type: "stamina" }
	| { type: "revive", who: Common.Member }

type Member = Common.Member
type Run = Common.Run
type Rules = Common.Rules

local DIST = {
	close = { min = 0, max = 1.5, formOffset = -1.35 },
	mid = { min = 2.2, max = 4.0, formOffset = 0.7 },
	far = { min = 4.5, max = 6.5, formOffset = 2.3 },
}

local DEFAULTS: { [string]: Rts } = {
	barbarian = { post = "follow", fire = "free", dist = "close", allowed = { melee = true, magic = false, heal = false, smite = false, stamina = false } },
	knight = { post = "follow", fire = "free", dist = "close", allowed = { melee = true, magic = false } },
	cleric = {
		post = "follow",
		fire = "free",
		dist = "mid",
		allowed = { melee = true, magic = false, heal = true, smite = true, stamina = true },
	},
	mage = { post = "follow", fire = "free", dist = "far", allowed = { melee = false, magic = true } },
}

local Orders = {}

local function shift(m: Member, dx: number, dy: number)
	if Field.passableParty(m.x, m.y, m.x + dx, m.y + dy) then
		m.x += dx
	end
	if Field.passableParty(m.x, m.y, m.x, m.y + dy) then
		m.y += dy
	end
end

local function classOf(m: Member): string
	if m.mind then
		return m.mind.class
	end
	return "knight"
end

function Orders.ensure(m: Member)
	if not m.mind then
		return
	end
	if not m.rts then
		local d = DEFAULTS[classOf(m)] or DEFAULTS.knight
		m.rts = {
			post = d.post,
			fire = d.fire,
			dist = d.dist,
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
	if flag == "heal" or flag == "smite" or flag == "stamina" then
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
		local s = Spells.simple_heal
		if p.hp <= 0 or not Common.standing(p) then
			endTask(m)
			return false
		end
		if p.hp >= p.maxHp - 0.01 and p.infection <= 0.01 then
			endTask(m)
			return false
		end
		local reserve = Healer.manaReserve * 0.25
		local cost = s.manaPerSecond * m.stats.manaCost + reserve
		if m.mana < cost then
			T.dry = true
			return false
		end
		T.dry = false
		if p ~= m and not walkTo(run, m, p, sp, dt, s.maxRange * 0.8) then
			return hold()
		end
		if p ~= m then
			m.face = math.atan2(p.y - m.y, p.x - m.x)
		end
		local mind = m.mind
		if mind and mind.cast <= 0 then
			local healed = rules.heal(run, m, p, s.healPerSecond * dt)
			if healed > 0 then
				m.mana -= s.manaPerSecond * m.stats.manaCost * dt
				mind.cast = Healer.healEvery
			end
		end
		return hold()
	end
	if T.type == "stamina" then
		local s = Spells.fatigue_sapping
		if ctrl.stamina >= ctrl.maxStamina - 0.5 then
			endTask(m)
			return false
		end
		if m.mana < s.manaPerSecond * m.stats.manaCost then
			return false
		end
		if not walkTo(run, m, ctrl, sp, dt, s.maxRange * 0.8) then
			return hold()
		end
		m.face = math.atan2(ctrl.y - m.y, ctrl.x - m.x)
		ctrl.stamina = math.min(ctrl.maxStamina, ctrl.stamina + s.staminaPerSecond * dt)
		m.mana -= s.manaPerSecond * m.stats.manaCost * dt
		return hold()
	end
	if T.type == "focus" then
		local e = T.foe
		if e.hp <= 0 then
			endTask(m)
			return false
		end
		local reach = math.max(3, ORD.farHit)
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
	return false
end

-- Apply a menu choice from a player. Returns false if refused.
function Orders.apply(run: Run, m: Member, ctrl: Member, id: string): boolean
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
		if not Magic.ready(m, "simple_heal", 0) then
			return false
		end
		m.task = { type = "heal", who = ctrl, dry = false }
		table.insert(run.news, { "say", m.id, "task", "heal" })
		return true
	end
	if id == "stamina" then
		if not allows(m, "stamina") or not Magic.knows(m, "fatigue_sapping") then
			return false
		end
		m.task = { type = "stamina" }
		return true
	end
	if id == "free" or id == "near" or id == "hold" then
		rts.fire = id
		return true
	end
	if id == "close" or id == "mid" or id == "far" then
		rts.dist = id
		return true
	end
	if id == "magic_on" then
		rts.allowed.magic = true
		return true
	elseif id == "magic_off" then
		rts.allowed.magic = false
		return true
	elseif id == "melee_on" then
		rts.allowed.melee = true
		return true
	elseif id == "melee_off" then
		rts.allowed.melee = false
		return true
	elseif id == "heal_on" then
		rts.allowed.heal = true
		return true
	elseif id == "heal_off" then
		rts.allowed.heal = false
		return true
	elseif id == "smite_on" then
		rts.allowed.smite = true
		return true
	elseif id == "smite_off" then
		rts.allowed.smite = false
		return true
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

function Orders.rows(m: Member, ctrl: Member): { { id: string, label: string, group: string } }
	Orders.ensure(m)
	local rows: { { id: string, label: string, group: string } } = {}
	local function add(group: string, id: string, label: string)
		table.insert(rows, { group = group, id = id, label = label })
	end
	for _, post in { "follow", "point", "guard", "hold" } do
		add("where", post, ({ follow = "Follow me", point = "Take point", guard = "Stay at my side", hold = "Hold here" })[post] :: string)
	end
	if m.task then
		add("now", "stop", "Stop current order")
	end
	if m.mind and m.mind.class == "cleric" then
		add("now", "healMe", "Heal me")
		if Magic.knows(m, "fatigue_sapping") then
			add("now", "stamina", "Restore my stamina")
		end
	end
	add("now", "attack", "Attack a target…")
	add("fight", "free", "Fight: any enemy")
	add("fight", "near", "Fight: only close")
	add("fight", "hold", "Fight: hold fire")
	add("dist", "close", "Stand: up close")
	add("dist", "mid", "Stand: a step back")
	add("dist", "far", "Stand: from afar")
	if m.mind and m.mind.class == "mage" then
		add("own", "magic_on", "Cast attack spells: on")
		add("own", "magic_off", "Cast attack spells: off")
	end
	if m.mind and (m.mind.class == "barbarian" or m.mind.class == "cleric") then
		add("own", "melee_on", "Fight hand to hand: on")
		add("own", "melee_off", "Fight hand to hand: off")
	end
	if m.mind and m.mind.class == "cleric" then
		add("own", "heal_on", "Heal allies: on")
		add("own", "heal_off", "Heal allies: off")
		add("own", "smite_on", "Smite enemies: on")
		add("own", "smite_off", "Smite enemies: off")
	end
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

return Orders