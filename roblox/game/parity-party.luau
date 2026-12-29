--!strict
-- Unpinned Zombie Waves traces for tools/roblox-party-parity.js.
-- Nobody is pinned. Enemies think. Companions run Companion.act. The player is driven
-- by the same recorded inputs as the web harness (stand / front / wander).
-- Env: PARTY_SEEDS (default 20), PARTY_SECONDS (15), PARTY_QUICK (1 = 2 seeds, 8s, stand+front, knight).
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Orders = require("./src/shared/Orders")
local OrdersMenu = require("./src/shared/OrdersMenu")
local Numbers = require("./src/shared/data/Numbers")
local HudView = require("./src/shared/HudView")

local DT = 1 / Config.simRate

local argv = { ... }
local QUICK = argv[1] == "quick"
local SEEDS = math.floor(tonumber(argv[2]) or (if QUICK then 2 else 20))
local SECONDS = tonumber(argv[3]) or (if QUICK then 12 else 20)
local BEHAVIORS: { string } = if QUICK then { "stand", "front" } else { "stand", "front", "wander" }
local CTRLS: { string } = if QUICK then { "knight" } else { "knight", "companion" }

local function esc(s: string): string
	return (string.gsub(s, '[\\"]', "\\%0"))
end

local function json(v: any): string
	local t = type(v)
	if t == "nil" then
		return "null"
	elseif t == "boolean" then
		return if v then "true" else "false"
	elseif t == "number" then
		if v ~= v or v == math.huge or v == -math.huge then
			return "null"
		end
		return string.format("%.6g", v)
	elseif t == "string" then
		return '"' .. esc(v) .. '"'
	elseif t == "table" then
		local isArr = true
		local n = 0
		for k in v do
			n += 1
			if type(k) ~= "number" then
				isArr = false
			end
		end
		if isArr then
			local parts = {}
			for i = 1, n do
				table.insert(parts, json(v[i]))
			end
			return "[" .. table.concat(parts, ",") .. "]"
		end
		local parts = {}
		for k, val in v do
			table.insert(parts, '"' .. esc(tostring(k)) .. '":' .. json(val))
		end
		return "{" .. table.concat(parts, ",") .. "}"
	end
	return "null"
end

local function emit(kind: string, payload: any)
	print("JSON " .. kind .. " " .. json(payload))
end

local function classOf(m: Game.Member): string
	if m.subclass and m.subclass ~= "" then
		return m.subclass
	end
	if m.mind then
		return m.mind.class
	end
	return "knight"
end

local function memberNamed(g: Game.Game, class: string): Game.Member?
	for _, m in g.members do
		if classOf(m) == class then
			return m
		end
	end
	return nil
end

local function companionOf(g: Game.Game): Game.Member?
	for _, m in g.members do
		if m.mind then
			return m
		end
	end
	return nil
end

local function startRun(seed: number): (Game.Game, Game.Member)
	math.randomseed(seed)
	local g = Game.new(true)
	local knight = g:join(1)
	g.begun = true
	g:skip()
	g:step(DT)
	return g, knight
end

local function switchToCompanion(g: Game.Game, knight: Game.Member)
	local n = 0
	while g:pilotId(knight.id) == knight.id and n < 8 do
		g:switch(knight.id)
		n += 1
	end
end

local function cycleTo(g: Game.Game, who: Game.Member, want: string)
	local n = 0
	while classOf(who) ~= want and n < 20 do
		g:cycleClass(who.id)
		n += 1
	end
end

type Drive = { dx: number, dy: number, attack: boolean, face: number }

local function drive(g: Game.Game, body: Game.Member, behavior: string, clock: number): Drive
	if behavior == "stand" then
		return { dx = 0, dy = 0, attack = false, face = body.face }
	end
	local home = Field.home
	local hx, hy = home[1] + 0.5, home[2] + 0.5
	if behavior == "wander" then
		local wx = hx + math.cos(clock * 0.7) * 4
		local wy = hy + math.sin(clock * 0.7) * 4
		local a = math.atan2(wy - body.y, wx - body.x)
		return { dx = math.cos(a), dy = math.sin(a), attack = false, face = a }
	end
	-- front: walk toward the nearest living zombie and cut when close (same idea as test.luau play()).
	local near, nx, ny = 9.0, body.x, body.y
	for _, z in g.zombies do
		if z.hp > 0 then
			local d = math.sqrt((z.x - body.x) ^ 2 + (z.y - body.y) ^ 2)
			if d < near then
				near, nx, ny = d, z.x, z.y
			end
		end
	end
	local a = math.atan2(ny - body.y, nx - body.x)
	if near >= 40 then
		return { dx = 0, dy = 0, attack = false, face = body.face }
	end
	if near < 1.7 then
		return { dx = 0, dy = 0, attack = true, face = a }
	end
	return { dx = math.cos(a), dy = math.sin(a), attack = near < 2.1, face = a }
end

local function nearestZombie(g: Game.Game, body: Game.Member): number
	local near = 1e9
	for _, z in g.zombies do
		if z.hp > 0 then
			near = math.min(near, math.sqrt((z.x - body.x) ^ 2 + (z.y - body.y) ^ 2))
		end
	end
	return near
end

local function warmup(g: Game.Game, knight: Game.Member, body: Game.Member)
	-- Wave 1 spawns at the field edge. Wait until one is on the party, or 45s.
	local t = 0
	while t < 45 and nearestZombie(g, body) > 12 do
		t += DT
		g:steer(body, 0, 0)
		g:step(DT)
		table.clear(g.news)
		body = g:pilotOf(knight.id) or knight
	end
end

type Acc = {
	id: number,
	class: string,
	ctrl: boolean,
	hits: number,
	taken: number,
	dealt0: number,
	dealt: number,
	swings: number,
	shots: number,
	casts: number,
	heals: number,
	revives: number,
	items: number,
	builds: number,
	retreat: number,
	switches: number,
	foe: any,
	dLead: number,
	dLeadN: number,
	dFoe: number,
	dFoeN: number,
	reviveWait: number,
	downAt: number,
	hp: number,
	castWas: number,
}

local function accOf(m: Game.Member, ctrlId: number): Acc
	return {
		id = m.id,
		class = classOf(m),
		ctrl = m.id == ctrlId,
		hits = 0,
		taken = 0,
		dealt0 = m.damage,
		dealt = 0,
		swings = 0,
		shots = 0,
		casts = 0,
		heals = 0,
		revives = 0,
		items = 0,
		builds = 0,
		retreat = 0,
		switches = 0,
		foe = nil,
		dLead = 0,
		dLeadN = 0,
		dFoe = 0,
		dFoeN = 0,
		reviveWait = 0,
		downAt = 0,
		hp = m.hp,
		castWas = 0,
	}
end

local function tickAcc(g: Game.Game, accs: { Acc }, leader: Game.Member, dt: number)
	local byId: { [number]: Acc } = {}
	for _, a in accs do
		byId[a.id] = a
	end
	for _, n in g.news do
		local kind = n[1]
		-- shot news is { "shot", shotId, spell, x, y, goX, goY, memberId }; most others put member at [2]
		local actor = n[2]
		if kind == "shot" then
			actor = n[8]
		elseif kind == "turret" then
			actor = n[4]
		end
		local a = if type(actor) == "number" then byId[actor] else nil
		if kind == "hurt" and a then
			a.hits += 1
		elseif kind == "swing" and a then
			a.swings += 1
		elseif kind == "bolt" and a then
			a.shots += 1
		elseif kind == "shot" and a then
			if n[3] == "musket" or n[3] == "bow" then
				a.shots += 1
			end
		elseif kind == "cast" and a then
			a.casts += 1
		elseif kind == "heal" and a then
			a.heals += 1
		elseif kind == "bandage" or kind == "potion" then
			if a then
				a.items += 1
			end
		elseif kind == "turret" and a then
			a.builds += 1
		end
	end
	for _, m in g.members do
		local a = byId[m.id]
		if not a then
			continue
		end
		if m.hp < a.hp then
			a.taken += a.hp - m.hp
		end
		a.hp = m.hp
		a.dealt = m.damage - a.dealt0
		if m.hp > 0 and m.hp < m.maxHp * 0.25 then
			a.retreat += dt
		end
		if m.down > 0 then
			if a.downAt == 0 then
				a.downAt = 1
			end
		elseif a.downAt == 1 then
			a.revives += 1
			a.downAt = 0
		end
		if a.downAt == 1 then
			a.reviveWait += dt
		end
		-- web counts a cast when castT rises from 0 (js/11-update.js). Musket uses mind.cast as shot pacing, not a spell.
		local cls = classOf(m)
		local magic = cls == "mage" or cls == "cleric" or cls == "nun" or cls == "darkpriest"
		local castNow = if magic and m.mind then m.mind.cast else 0
		if castNow > 0 and a.castWas <= 0 then
			a.casts += 1
		end
		a.castWas = castNow
		local dL = math.sqrt((m.x - leader.x) ^ 2 + (m.y - leader.y) ^ 2)
		a.dLead += dL
		a.dLeadN += 1
		local foe = if m.mind then m.mind.foe else nil
		if foe and foe.hp > 0 then
			if foe ~= a.foe then
				a.switches += 1
				a.foe = foe
			end
			a.dFoe += math.sqrt((m.x - foe.x) ^ 2 + (m.y - foe.y) ^ 2)
			a.dFoeN += 1
		end
	end
end

local function finishAcc(accs: { Acc }, seconds: number): { any }
	local out = {}
	local takenAll = 0
	local hitsAll = 0
	for _, a in accs do
		takenAll += a.taken
		hitsAll += a.hits
	end
	for _, a in accs do
		table.insert(out, {
			id = a.id,
			class = a.class,
			ctrl = a.ctrl,
			hits = a.hits,
			taken = a.taken,
			hitShare = if hitsAll > 0 then a.hits / hitsAll else 0,
			takenShare = if takenAll > 0 then a.taken / takenAll else 0,
			dealt = a.dealt,
			swingsPm = a.swings / seconds * 60,
			shotsPm = a.shots / seconds * 60,
			castsPm = a.casts / seconds * 60,
			heals = a.heals,
			revives = a.revives,
			reviveWait = a.reviveWait,
			items = a.items,
			builds = a.builds,
			retreat = a.retreat,
			switches = a.switches,
			dLead = if a.dLeadN > 0 then a.dLead / a.dLeadN else 0,
			dFoe = if a.dFoeN > 0 then a.dFoe / a.dFoeN else 0,
		})
	end
	return out
end

local function runFight(seed: number, behavior: string, ctrlKind: string, seconds: number, classWant: string?): any
	local g, knight = startRun(seed)
	local body: Game.Member = knight
	if classWant then
		local who = companionOf(g)
		if who then
			cycleTo(g, who, classWant)
		end
	end
	if ctrlKind == "companion" then
		switchToCompanion(g, knight)
		body = g:pilotOf(knight.id) or knight
	end
	warmup(g, knight, body)
	body = g:pilotOf(knight.id) or knight
	local ctrlId = body.id
	local accs: { Acc } = {}
	for _, m in g.members do
		table.insert(accs, accOf(m, ctrlId))
	end
	local clock = 0
	local frames = math.floor(seconds / DT + 0.5)
	for _ = 1, frames do
		clock += DT
		body = g:pilotOf(knight.id) or knight
		local d = drive(g, body, behavior, clock)
		g:steer(body, d.dx, d.dy)
		if d.attack then
			if body.swing.n == 0 then
				g:attack(body, d.face, 0)
			else
				g:strike(body, d.face, 0)
			end
		end
		g:step(DT)
		tickAcc(g, accs, body, DT)
		table.clear(g.news)
	end
	return {
		seed = seed,
		behavior = behavior,
		ctrl = ctrlKind,
		class = classWant or "default",
		seconds = seconds,
		wave = g.wave,
		zombies = (function()
			local n = 0
			for _, z in g.zombies do
				if z.hp > 0 then
					n += 1
				end
			end
			return n
		end)(),
		members = finishAcc(accs, seconds),
	}
end

-- Item 2: damage share, three behaviors × knight / companion.
for seed = 1, SEEDS do
	for _, behavior in BEHAVIORS do
		for _, ctrl in CTRLS do
			emit("share", runFight(seed, behavior, ctrl, SECONDS, nil))
		end
	end
end

-- Item 3: every playable class as the first companion, stand still, knight controlled.
-- Quick: mage/cleric/barbarian already in the default party of the share runs.
if not QUICK then
	local CLASSES = { "mage", "cleric", "nun", "barbarian", "ranger", "bowman", "musketeer", "mage_musketeer", "engineer", "glyph_engineer", "carpenter", "bard" }
	local classSeeds = math.min(SEEDS, 8)
	local classSeconds = math.min(SECONDS, 12)
	for _, cls in CLASSES do
		for seed = 1, classSeeds do
			emit("class", runFight(seed, "stand", "knight", classSeconds, cls))
		end
	end
end

-- Item 4: each standing order from the same start, snapshot at 5s and 15s.
local ORDER_IDS = { "follow", "point", "guard", "hold", "fire", "dist" }
local ORDER_EXTRA: { [string]: any } = { fire = "hold", dist = "far" }
local orderSeeds = if QUICK then 1 else 3
for seed = 1, orderSeeds do
	for _, oid in ORDER_IDS do
		local g, knight = startRun(seed)
		local mage = memberNamed(g, "mage")
		if not mage then
			continue
		end
		-- 2s of standing so a few zombies exist, then the order.
		for _ = 1, math.floor(2 / DT) do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		Orders.apply(g :: any, mage, knight, oid, ORDER_EXTRA[oid])
		local function snap(at: number): any
			return {
				at = at,
				x = mage.x,
				y = mage.y,
				post = if mage.rts then mage.rts.post else "",
				fire = if mage.rts then mage.rts.fire else "",
				dist = if mage.rts then mage.rts.dist else "",
				hold = mage.holdAt ~= nil,
				dx = mage.x - knight.x,
				dy = mage.y - knight.y,
				d = math.sqrt((mage.x - knight.x) ^ 2 + (mage.y - knight.y) ^ 2),
			}
		end
		local s5, s15
		local clock = 0
		local untilT = if QUICK then 5 else 15
		while clock < untilT + 0.001 do
			clock += DT
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
			if not s5 and clock >= 5 - DT * 0.5 then
				s5 = snap(5)
			end
		end
		s15 = if untilT >= 15 then snap(15) else snap(clock)
		emit("order", { seed = seed, id = oid, extra = ORDER_EXTRA[oid] or "", t5 = s5, t15 = s15 })
	end
end

-- Layout dump for the order-menu picture (Source Sans labels, no fancy glyphs).
do
	local g, knight = startRun(1)
	local mage = memberNamed(g, "mage")
	if mage then
		local rows = Orders.rows(mage, knight, g :: any)
		local L = OrdersMenu.layout(rows, 640, 120, 1280, 720)
		local out = {}
		for _, o in L.out do
			if o.head then
				table.insert(out, { head = o.head, x = o.x, y = o.y, w = o.w, h = o.h })
			elseif o.row then
				table.insert(out, {
					id = o.row.id,
					label = o.row.label,
					group = o.row.group,
					text = o.row.text,
					on = o.row.on == true,
					x = o.x,
					y = o.y,
					w = o.w,
					h = o.h,
				})
			end
		end
		emit("menu", {
			x = L.x,
			y = L.y,
			w = L.w,
			h = L.h,
			title = (mage.kit and mage.kit.name) or "Mage",
			font = "SourceSans",
			out = out,
		})
		local phone = OrdersMenu.layout(rows, 195, 80, 390, 844)
		local phoneOut = {}
		for _, o in phone.out do
			if o.head then
				table.insert(phoneOut, { head = o.head, x = o.x, y = o.y, w = o.w, h = o.h })
			elseif o.row then
				table.insert(phoneOut, {
					id = o.row.id,
					label = o.row.label,
					group = o.row.group,
					text = o.row.text,
					on = o.row.on == true,
					x = o.x,
					y = o.y,
					w = o.w,
					h = o.h,
				})
			end
		end
		emit("menuPhone", {
			x = phone.x,
			y = phone.y,
			w = phone.w,
			h = phone.h,
			title = (mage.kit and mage.kit.name) or "Mage",
			font = "SourceSans",
			out = phoneOut,
		})
	end
end

-- HudView: companion health bars and hit flash still follow the body that was hit.
do
	local cards = HudView.partyCards({
		{ id = 1, name = "Knight", class = "knight", hp = 80, maxHp = 100, stamina = 50, maxStamina = 100, mana = 0, maxMana = 0, xp = 0, level = 1, infection = 0, dead = false, hit = false },
		{ id = -101, name = "Mage", class = "mage", hp = 40, maxHp = 80, stamina = 40, maxStamina = 80, mana = 30, maxMana = 50, xp = 0, level = 1, infection = 0, dead = false, hit = true },
	}, 1)
	emit("hud", {
		companionBars = cards[2].showBars == true,
		companionHit = cards[2].stroke == "hit" or cards[2].health < 1,
		hurtOther = HudView.hurtNumberOther(-101, 1, 1) == true,
		screenSelf = HudView.screenFlash(-101, -101) == true,
		screenParked = HudView.screenFlash(1, -101) == false,
	})
end

-- Class defaults (labels only; the fight traces are the proof).
do
	local defs = {}
	for _, class in { "barbarian", "knight", "engineer", "glyph_engineer", "cleric", "mage", "ranger", "bowman", "musketeer", "mage_musketeer", "bard", "carpenter", "nun", "darkpriest" } do
		local g = Game.new(true)
		local k = g:join(1)
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		if who then
			local n = 0
			while classOf(who) ~= class and n < 20 do
				g:cycleClass(who.id)
				n += 1
			end
			Orders.ensure(who)
			local rts = who.rts
			if rts then
				defs[class] = { post = rts.post, fire = rts.fire, dist = rts.dist }
			end
		end
		table.clear(g.members)
	end
	emit("defs", defs)
end

print("ok roblox party traces")
