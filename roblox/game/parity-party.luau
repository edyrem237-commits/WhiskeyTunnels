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
local Bard = require("./src/shared/Bard")
local Fort = require("./src/shared/Fort")
local Gear = require("./src/shared/Gear")
local Inv = require("./src/shared/Inv")
local Tickets = require("./src/shared/Tickets")

local DT = 1 / Config.simRate

local argv = { ... }
local QUICK = argv[1] == "quick"
local TRACE = argv[1] == "trace"
local WAVES5 = argv[1] == "waves5"
local STAND = argv[1] == "stand"
local NOCLASS = false
for _, a in argv do
	if a == "hz60" then
		DT = 1 / 60
	elseif a == "hz30" then
		DT = 1 / 30
	elseif a == "noclass" then
		NOCLASS = true
	end
end
local SEEDS = math.floor(tonumber(argv[2]) or (if QUICK then 2 else 20))
local SECONDS = tonumber(argv[3]) or (if QUICK then 12 else 20)
local BEHAVIORS: { string } = if STAND then { "stand" } elseif QUICK then { "stand", "front" } else { "stand", "front", "wander" }
-- Choose the held body by class on both sides (web ~ was mage, Roblox id-sort was barbarian).
local CTRLS: { string } = if QUICK or STAND then { "knight" } else { "knight", "mage", "cleric", "barbarian" }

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
	-- Same land as web WT_DEV.load('waves-1', { seed }): WaveLand(seed), not the packed Field.luau export.
	g:setMap("field", seed)
	g.begun = true
	g:skip()
	g:step(DT)
	return g, knight
end

local function switchToClass(g: Game.Game, knight: Game.Member, want: string)
	local n = 0
	while n < 8 do
		local body = g:pilotOf(knight.id) or knight
		if classOf(body) == want then
			return body
		end
		g:switch(knight.id)
		n += 1
	end
	return g:pilotOf(knight.id) or knight
end

local function switchOrder(g: Game.Game, knight: Game.Member): { string }
	local seq: { string } = { classOf(g:pilotOf(knight.id) or knight) }
	for _ = 1, 4 do
		g:switch(knight.id)
		table.insert(seq, classOf(g:pilotOf(knight.id) or knight))
	end
	return seq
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
	if behavior == "kite" then
		-- Same script both sides: hold ~4 tiles from the nearest zombie, orbit the pack, cut in reach.
		-- Front and all-AI both wipe wave 1 before waves 2–5.
		local near, nx, ny = 40.0, body.x, body.y
		local sx, sy, n = 0.0, 0.0, 0
		for _, z in g.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - body.x) ^ 2 + (z.y - body.y) ^ 2)
				if d < near then
					near, nx, ny = d, z.x, z.y
				end
				if d < 10 then
					sx += z.x
					sy += z.y
					n += 1
				end
			end
		end
		if near >= 40 then
			return { dx = 0, dy = 0, attack = false, face = body.face }
		end
		local face = math.atan2(ny - body.y, nx - body.x)
		local ax = if n > 2 then sx / n else nx
		local ay = if n > 2 then sy / n else ny
		local away = math.atan2(body.y - ay, body.x - ax)
		local want = 4.0
		local dx, dy
		if near < want then
			dx, dy = math.cos(away), math.sin(away)
		elseif near > want + 1.5 then
			dx, dy = math.cos(face), math.sin(face)
		else
			dx, dy = math.cos(away + math.pi / 2), math.sin(away + math.pi / 2)
		end
		return { dx = dx, dy = dy, attack = near < 2.1, face = face }
	end
	-- front: walk toward the nearest living zombie (web __drive searches 40) and cut when close.
	local near, nx, ny = 40.0, body.x, body.y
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

local function applyDrive(g: Game.Game, body: Game.Member, d: Drive)
	g:steer(body, d.dx, d.dy)
	if d.face == d.face then
		body.face = d.face
	end
	if d.attack then
		if body.swing.n == 0 then
			g:attack(body, d.face, 0)
		else
			g:strike(body, d.face, 0)
		end
	end
end

local function warmup(g: Game.Game, knight: Game.Member, body: Game.Member)
	-- Wave 1 spawns at the field edge. Wait until one is on the party, or 45s.
	-- Keep spawn face (web stand: cursor on the held body, steerFacing deadzone 0.15).
	local t = 0
	while t < 45 and nearestZombie(g, body) > 12 do
		t += DT
		applyDrive(g, body, { dx = 0, dy = 0, attack = false, face = body.face })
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
	potions: number,
	potionN: number,
	bandN: number,
	retreats: number,
	wasLow: boolean,
	builds: number,
	fortsWas: number,
	shotHits: number,
	shotMiss: number,
	missWhy: { [string]: number }?,
	spikeDealt: number,
	wShape: string,
	wDmg: number,
	wReload: number,
	wRange: number,
	axes: number,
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
	kills0: number,
	kills: number,
	xp0: number,
	xp: number,
	healed: number,
	dNear: number,
	dNearN: number,
	crowd: number,
	crowdN: number,
	targeted: number,
	ties: number,
	tieWins: number,
	hpMin: number,
}

local function accOf(m: Game.Member, ctrlId: number): Acc
	local it = Gear.item(Gear.weaponOf(m))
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
		potions = 0,
		potionN = Inv.countId(m :: any, "health_potion"),
		bandN = Inv.countId(m :: any, "bandage"),
		retreats = 0,
		wasLow = false,
		builds = 0,
		fortsWas = -1,
		shotHits = 0,
		shotMiss = 0,
		missWhy = {},
		spikeDealt = 0,
		wShape = if it then (it.shape or "") else "",
		wDmg = if it then (it.damage or 0) else 0,
		wReload = if it then ((it :: any).reload or 0) else 0,
		wRange = if it then ((it :: any).range or 0) else 0,
		axes = 0,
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
		kills0 = m.kills,
		kills = 0,
		xp0 = m.xp,
		xp = 0,
		healed = 0,
		dNear = 0,
		dNearN = 0,
		crowd = 0,
		crowdN = 0,
		targeted = 0,
		ties = 0,
		tieWins = 0,
		hpMin = m.hp,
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
		elseif kind == "xbSay" and a and n[3] == "Thrust" then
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
		elseif kind == "arrowHit" and a then
			a.shotHits += 1
		elseif kind == "arrowMiss" and a then
			a.shotMiss += 1
			a.missWhy = a.missWhy or {}
			local why = if type(n[4]) == "string" then n[4] else "lifetime"
			a.missWhy[why] = (a.missWhy[why] or 0) + 1
		elseif kind == "spike" and a then
			a.spikeDealt += if type(n[3]) == "number" then n[3] else 0
		elseif kind == "axe" and a then
			a.axes += 1
		end
	end
	-- Web Acc.builds: forts.length rising edge, including field barricades (js/44-engineer.js makeField).
	local nForts = #Fort.pieces
	if type((g :: any).guns) == "table" then
		nForts += #(g :: any).guns
	end
	for _, a in accs do
		if a.fortsWas < 0 then
			a.fortsWas = nForts
		elseif nForts > a.fortsWas then
			a.builds += nForts - a.fortsWas
		end
		a.fortsWas = nForts
	end
	for _, m in g.members do
		local a = byId[m.id]
		if not a then
			continue
		end
		if m.hp < a.hp then
			a.taken += a.hp - m.hp
		elseif m.hp > a.hp + 0.5 then
			a.healed += m.hp - a.hp
			a.heals += 1
		end
		a.hp = m.hp
		if m.hp > 0 and m.hp < a.hpMin then
			a.hpMin = m.hp
		end
		a.dealt = m.damage - a.dealt0
		a.kills = m.kills - a.kills0
		a.xp = m.xp - a.xp0
		-- web Acc: inv shrink of health_potion / bandage (js/03-party.js quickUse)
		local pots = Inv.countId(m :: any, "health_potion")
		local bands = Inv.countId(m :: any, "bandage")
		if pots < a.potionN then
			local n = a.potionN - pots
			a.potions += n
			a.items += n
		end
		if bands < a.bandN then
			a.items += a.bandN - bands
		end
		a.potionN = pots
		a.bandN = bands
		local low = m.hp > 0 and m.hp < m.maxHp * 0.25
		if low then
			a.retreat += dt
			if not a.wasLow then
				a.retreats += 1
			end
		end
		a.wasLow = low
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
		local nZ, crowd = 1e9, 0
		for _, z in g.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
				if d < nZ then
					nZ = d
				end
				if d < 2 then
					crowd += 1
				end
			end
		end
		if nZ < 1e9 then
			a.dNear += nZ
			a.dNearN += 1
		end
		a.crowd += crowd
		a.crowdN += 1
	end
	local living: { Game.Member } = {}
	for _, m in g.members do
		if m.hp > 0 and m.down <= 0 then
			table.insert(living, m)
		end
	end
	for _, z in g.zombies do
		if z.hp <= 0 or #living == 0 then
			continue
		end
		local best, bd, second = living[1], 1e9, 1e9
		for _, m in living do
			local d = (m.x - z.x) ^ 2 + (m.y - z.y) ^ 2
			if d < bd then
				second = bd
				bd = d
				best = m
			elseif d < second then
				second = d
			end
		end
		local a = byId[best.id]
		if a then
			a.targeted += 1
			if math.sqrt(second) - math.sqrt(bd) < 0.05 then
				a.ties += 1
				a.tieWins += 1
			end
		end
	end
end

local function finishAcc(accs: { Acc }, seconds: number): { any }
	local out = {}
	local takenAll = 0
	local hitsAll = 0
	local targetedAll = 0
	for _, a in accs do
		takenAll += a.taken
		hitsAll += a.hits
		targetedAll += a.targeted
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
			kills = a.kills,
			xp = a.xp,
			healed = a.healed,
			swingsPm = a.swings / seconds * 60,
			shotsPm = a.shots / seconds * 60,
			castsPm = a.casts / seconds * 60,
			shotHits = a.shotHits,
			shotMiss = a.shotMiss,
			missWhy = a.missWhy or {},
			hitRate = if a.shots > 0 then a.shotHits / a.shots else 0,
			spikeDealt = a.spikeDealt,
			swingDealt = math.max(0, a.dealt - a.spikeDealt),
			wShape = a.wShape,
			wDmg = a.wDmg,
			wReload = a.wReload,
			wRange = a.wRange,
			heals = a.heals,
			revives = a.revives,
			reviveWait = a.reviveWait,
			items = a.items,
			potions = a.potions,
			retreats = a.retreats,
			builds = a.builds,
			axes = a.axes,
			retreat = a.retreat,
			switches = a.switches,
			dLead = if a.dLeadN > 0 then a.dLead / a.dLeadN else 0,
			dFoe = if a.dFoeN > 0 then a.dFoe / a.dFoeN else 0,
			dNear = if a.dNearN > 0 then a.dNear / a.dNearN else 0,
			crowd = if a.crowdN > 0 then a.crowd / a.crowdN else 0,
			targetShare = if targetedAll > 0 then a.targeted / targetedAll else 0,
			ties = a.ties,
			tieWins = a.tieWins,
		})
	end
	return out
end

local function memberSnap(g: Game.Game, ctrlId: number): { any }
	local out = {}
	for _, m in g.members do
		table.insert(out, {
			class = classOf(m),
			ctrl = m.id == ctrlId,
			x = m.x,
			y = m.y,
			face = m.face,
			hp = m.hp,
			maxHp = m.maxHp,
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
	body = switchToClass(g, knight, ctrlKind)
	warmup(g, knight, body)
	body = g:pilotOf(knight.id) or knight
	local ctrlId = body.id
	local ctrlClass = classOf(body)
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
		applyDrive(g, body, d)
		g:step(DT)
		tickAcc(g, accs, body, DT)
		table.clear(g.news)
	end
	return {
		seed = seed,
		behavior = behavior,
		ctrl = ctrlKind,
		ctrlClass = ctrlClass,
		ctrlOk = ctrlClass == ctrlKind,
		class = classWant or "default",
		seconds = seconds,
		coins = if g.kit then g.kit.coins else 0,
		start = memberSnap(g, ctrlId),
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

-- Don't empty the horde: phase=fight with zero zombies pays healBetweenWaves and skips drink/retreat.
local function parkHorde(g: Game.Game, x: number, y: number)
	g.toCome = 0
	g.owed = 0
	for _, z in g.zombies do
		if z.hp > 0 then
			z.x, z.y = x + 40, y
			z.state = "idle"
			z.target = nil
			;(z :: any).tkt = nil
		end
	end
	if #g.zombies == 0 then
		g.toCome = 1
	end
end

local function dumpTick(g: Game.Game, knight: Game.Member, clock: number)
	local body = g:pilotOf(knight.id) or knight
	local members = {}
	for _, m in g.members do
		local foe = if m.mind then m.mind.foe else (m :: any).foeT
		local foeD = if foe and foe.hp > 0 then math.sqrt((m.x - foe.x) ^ 2 + (m.y - foe.y) ^ 2) else nil
		if m.mind or m.auto then
			Orders.ensure(m)
		end
		local rts = m.rts
		local distId = if rts then (rts :: any).dist else nil
		local band = if distId then Orders.band(m) else nil
		local patient = if m.mind then m.mind.patient else nil
		local nZ = 1e9
		for _, z in g.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
				if d < nZ then
					nZ = d
				end
			end
		end
		local goal = "idle"
		if m.blocking then
			goal = "block"
		elseif patient and patient.hp < patient.maxHp * 0.58 then
			goal = "heal"
		elseif foe and foe.hp > 0 and band then
			if foeD and foeD < band.min then
				goal = "back"
			elseif foeD and foeD > band.max then
				goal = "in"
			else
				goal = "band"
			end
		elseif m.mind then
			goal = "form"
		else
			goal = "stand"
		end
		table.insert(members, {
			c = classOf(m),
			id = m.id,
			ctrl = m.id == body.id,
			x = tonumber(string.format("%.3f", m.x)),
			y = tonumber(string.format("%.3f", m.y)),
			face = tonumber(string.format("%.3f", m.face)),
			hp = tonumber(string.format("%.2f", m.hp)),
			foe = if foe and foe.hp > 0 then foe.slot else nil,
			foeD = if foeD then tonumber(string.format("%.3f", foeD)) else nil,
			dist = distId,
			bMin = if band then band.min else nil,
			bMax = if band then band.max else nil,
			goal = goal,
			heal = if patient then classOf(patient) else nil,
			dLead = tonumber(string.format("%.3f", math.sqrt((m.x - body.x) ^ 2 + (m.y - body.y) ^ 2))),
			dNear = if nZ < 1e9 then tonumber(string.format("%.3f", nZ)) else nil,
			tune = if m.playing then Bard.at(m.instrument or 1).id else nil,
		})
	end
	local zT: { [string]: number } = {}
	local zN = 0
	local knightCrowd = 0
	local nearList: { any } = {}
	local tktOnKnight = 0
	local closestD = 1e9
	local closest: any = nil
	for _, z in g.zombies do
		if z.hp > 0 then
			zN += 1
			local t = z.target
			local cls = if t then classOf(t) else "?"
			zT[cls] = (zT[cls] or 0) + 1
			local dK = math.sqrt((z.x - body.x) ^ 2 + (z.y - body.y) ^ 2)
			if dK < closestD then
				closestD = dK
				closest = z
			end
			if dK < 2 then
				knightCrowd += 1
			end
			local tkt = (z :: any).tkt
			local tktClass = if tkt then classOf(tkt) else nil
			if tktClass == "knight" then
				tktOnKnight += 1
			end
			if dK < 2.5 then
				table.insert(nearList, {
					d = dK,
					st = z.state,
					tgt = cls,
					x = z.x,
					y = z.y,
					slot = z.slot,
					tkt = tktClass,
					wait = (z :: any).tktWait or 0,
					swung = (z :: any).tktSwung == true,
					rush = clock < ((z :: any).tktRush or 0),
				})
			end
		end
	end
	table.sort(nearList, function(a, b)
		return a.d < b.d
	end)
	local near = {}
	for i = 1, #nearList do
		local n = nearList[i]
		table.insert(near, {
			d = tonumber(string.format("%.2f", n.d)),
			st = n.st,
			tgt = n.tgt,
			slot = n.slot,
			tkt = n.tkt,
			wait = tonumber(string.format("%.3f", n.wait)),
			swung = n.swung,
			rush = n.rush,
		})
	end
	local desk = Tickets.of(body)
	emit("tick", {
		t = tonumber(string.format("%.3f", clock)),
		ctrlFace = tonumber(string.format("%.3f", body.face)),
		members = members,
		zN = zN,
		zT = zT,
		knightCrowd = knightCrowd,
		near5 = near,
		near = near,
		tktUsed = desk.used,
		tktHeld = desk.held,
		tktRush = desk.rush,
		tktOnKnight = tktOnKnight,
		closestD = if closest then tonumber(string.format("%.2f", closestD)) else nil,
		closestSt = if closest then closest.state else nil,
		closestTkt = if closest and (closest :: any).tkt then classOf((closest :: any).tkt) else nil,
		closestTgt = if closest and closest.target then classOf(closest.target) else nil,
	})
end

print("ok hz=" .. tostring(1 / DT) .. " noclass=" .. tostring(NOCLASS))
if TRACE then
	local seed = math.floor(tonumber(argv[2]) or 1)
	local seconds = tonumber(argv[3]) or 8
	local classWant = argv[4]
	local g, knight = startRun(seed)
	local body: Game.Member = knight
	if classWant and classWant ~= "" then
		local who = companionOf(g)
		if who then
			cycleTo(g, who, classWant)
		end
	end
	body = switchToClass(g, knight, "knight")
	-- Horde approach: spawn, time-to-5 / 2.5, walk speeds, water, knockback, party closing.
	type HordeRec = { t0: number, x: number, y: number, t5: number?, t25: number? }
	local recs: { [number]: HordeRec } = {}
	local lastXY: { [number]: { x: number, y: number } } = {}
	local lastParty: { x: number, y: number }? = nil
	local lastHorde: { x: number, y: number }? = nil
	local acc = {
		water = 0,
		walk = 0,
		idleS = 0,
		idleN = 0,
		lurchS = 0,
		lurchN = 0,
		flowS = 0,
		flowN = 0,
		knock = 0,
		knockN = 0,
		partyIn = 0,
		partyN = 0,
		spawns = {} :: { any },
	}
	local function centroids(game: Game.Game): ({ x: number, y: number }?, { x: number, y: number }?)
		local px, py, pn = 0, 0, 0
		for _, m in game.members do
			if m.hp > 0 then
				px += m.x
				py += m.y
				pn += 1
			end
		end
		local hx, hy, hn = 0, 0, 0
		for _, z in game.zombies do
			if z.hp > 0 then
				hx += z.x
				hy += z.y
				hn += 1
			end
		end
		local p = if pn > 0 then { x = px / pn, y = py / pn } else nil
		local h = if hn > 0 then { x = hx / hn, y = hy / hn } else nil
		return p, h
	end
	local function minPartyD(game: Game.Game, z: any): number
		local d = 1e9
		for _, m in game.members do
			if m.hp > 0 then
				d = math.min(d, math.sqrt((m.x - z.x) ^ 2 + (m.y - z.y) ^ 2))
			end
		end
		return d
	end
	local function hordeTick(game: Game.Game, clock: number, dt: number)
		local p, h = centroids(game)
		if p and h and lastParty and lastHorde then
			local hx, hy = h.x - p.x, h.y - p.y
			local hl = math.sqrt(hx * hx + hy * hy)
			if hl > 1e-6 then
				local pdx, pdy = p.x - lastParty.x, p.y - lastParty.y
				acc.partyIn += (pdx * hx + pdy * hy) / hl
				acc.partyN += 1
			end
		end
		lastParty, lastHorde = p, h
		for _, z in game.zombies do
			if z.hp <= 0 then
				continue
			end
			if not recs[z.slot] then
				local rec = { t0 = clock, x = z.x, y = z.y, t5 = nil, t25 = nil }
				recs[z.slot] = rec
				if #acc.spawns < 20 then
					table.insert(acc.spawns, {
						t = tonumber(string.format("%.2f", clock)),
						x = tonumber(string.format("%.2f", z.x)),
						y = tonumber(string.format("%.2f", z.y)),
						wet = Field.water(z.x, z.y),
					})
				end
			end
			local rec = recs[z.slot]
			local d = minPartyD(game, z)
			if rec.t5 == nil and d < 5 then
				rec.t5 = clock
			end
			if rec.t25 == nil and d < 2.5 then
				rec.t25 = clock
			end
			local prev = lastXY[z.slot]
			local moved = if prev then math.sqrt((z.x - prev.x) ^ 2 + (z.y - prev.y) ^ 2) else 0
			local spd = if dt > 0 then moved / dt else 0
			lastXY[z.slot] = { x = z.x, y = z.y }
			acc.walk += 1
			if Field.water(z.x, z.y) then
				acc.water += 1
			end
			local tkt = (z :: any).tkt
			if z.state == "idle" and not tkt then
				acc.idleS += spd
				acc.idleN += 1
			elseif tkt and (z.state == "idle" or z.state == "chase") then
				acc.lurchS += spd
				acc.lurchN += 1
			elseif z.state == "chase" or z.state == "idle" then
				acc.flowS += spd
				acc.flowN += 1
			end
			if p then
				local ax, ay = z.x - p.x, z.y - p.y
				local al = math.sqrt(ax * ax + ay * ay)
				if al > 1e-6 then
					acc.knock += (z.pushX * ax + z.pushY * ay) / al
					acc.knockN += 1
				end
			end
		end
	end
	local absClock = 0
	local warm = 0
	while warm < 45 and nearestZombie(g, body) > 12 do
		warm += DT
		absClock += DT
		applyDrive(g, body, { dx = 0, dy = 0, attack = false, face = body.face })
		g:step(DT)
		hordeTick(g, absClock, DT)
		table.clear(g.news)
		body = g:pilotOf(knight.id) or knight
	end
	body = g:pilotOf(knight.id) or knight
	emit("start", {
		seed = seed,
		ctrl = classOf(body),
		members = memberSnap(g, body.id),
		zN = (function()
			local n = 0
			for _, z in g.zombies do
				if z.hp > 0 then
					n += 1
				end
			end
			return n
		end)(),
		warmup = tonumber(string.format("%.2f", warm)),
	})
	dumpTick(g, knight, 0)
	local clock = 0
	local frames = math.floor(seconds / DT + 0.5)
	local shotLog: { any } = {}
	local weapons = {}
	for _, mem in g.members do
		local it = Gear.item(Gear.weaponOf(mem))
		table.insert(weapons, {
			id = mem.id,
			class = classOf(mem),
			weapon = Gear.weaponOf(mem),
			shape = if it then it.shape else "",
			reload = if it then ((it :: any).reload or 0) else 0,
			range = if it then ((it :: any).range or 0) else 0,
		})
	end
	emit("weapons", weapons)
	for _ = 1, frames do
		clock += DT
		absClock += DT
		body = g:pilotOf(knight.id) or knight
		g:steer(body, 0, 0)
		g:step(DT)
		hordeTick(g, absClock, DT)
		for _, n in g.news do
			local kind = n[1]
			local actor = n[2]
			local spell = n[3]
			if kind == "shot" then
				actor = n[8]
			end
			if kind == "bolt" or (kind == "shot" and (spell == "bow" or spell == "musket" or spell == "crossbow")) then
				for _, mem in g.members do
					if mem.id == actor then
						table.insert(shotLog, {
							t = tonumber(string.format("%.3f", clock)),
							class = classOf(mem),
							kind = kind,
							spell = if kind == "shot" then spell else "bolt",
							reload = tonumber(string.format("%.3f", mem.reload or 0)),
							firedAt = mem.firedAt,
						})
						break
					end
				end
			end
		end
		dumpTick(g, knight, clock)
		table.clear(g.news)
	end
	emit("shots", shotLog)
	local n5, n25, s5, s25, nRec = 0, 0, 0, 0, 0
	for _, rec in recs do
		nRec += 1
		if rec.t5 ~= nil then
			n5 += 1
			s5 += rec.t5 - rec.t0
		end
		if rec.t25 ~= nil then
			n25 += 1
			s25 += rec.t25 - rec.t0
		end
	end
	emit("horde", {
		n = nRec,
		spawns = acc.spawns,
		waterPct = if acc.walk > 0 then acc.water / acc.walk else 0,
		idleSp = if acc.idleN > 0 then acc.idleS / acc.idleN else 0,
		lurchSp = if acc.lurchN > 0 then acc.lurchS / acc.lurchN else 0,
		flowSp = if acc.flowN > 0 then acc.flowS / acc.flowN else 0,
		t5 = if n5 > 0 then s5 / n5 else nil,
		t5n = n5,
		t25 = if n25 > 0 then s25 / n25 else nil,
		t25n = n25,
		knockAway = if acc.knockN > 0 then acc.knock / acc.knockN else 0,
		partyIn = if acc.partyN > 0 then acc.partyIn / acc.partyN else 0,
	})
	print("ok roblox ai trace")
	return
end

if WAVES5 then
	-- Same kite script on the held Knight both sides. All-AI and front both wipe wave 1
	-- (seed 1: 104/113 kills, dieWave 1). No warmup so the trickle is fought from t=0.
	local TRACE5 = false
	for _, a in argv do
		if a == "trace" then
			TRACE5 = true
		end
	end
	local nSeeds = math.floor(tonumber(argv[2]) or 10)
	local cap = tonumber(argv[3]) or 900
	local HOLD = "knight"
	local SCRIPT = "kite"
	for seed = 1, nSeeds do
		local g, knight = startRun(seed)
		local body = switchToClass(g, knight, HOLD)
		body = g:pilotOf(knight.id) or knight
		local accs: { Acc } = {}
		for _, m in g.members do
			table.insert(accs, accOf(m, body.id))
		end
		local lastPot: { [number]: number } = {}
		local lastRet: { [number]: number } = {}
		local lastDown: { [number]: boolean } = {}
		local lastWave = g.wave
		local prevSlot: { [number]: boolean } = {}
		local spawned: { [string]: number } = {}
		local rotN, dieN, dieNoBy, stuckRot, lonelyRot, rotDist = 0, 0, 0, 0, 0, 0.0
		local waveTotal, waveStand = g.total, 0
		for _, m in g.members do
			if m.hp > 0 and m.down <= 0 and not m.dead then
				waveStand += 1
			end
		end
		local census: { any } = {}
		local clock = 0
		local function spawnN(): number
			local n = 0
			for _, c in spawned do
				n += c
			end
			return n
		end
		local function standN(): number
			local n = 0
			for _, m in g.members do
				if m.hp > 0 and m.down <= 0 and not m.dead then
					n += 1
				end
			end
			return n
		end
		local function flushCensus(why: string)
			local alive = 0
			for _, z in g.zombies do
				if z.hp > 0 then
					alive += 1
				end
			end
			local row = {
				wave = lastWave,
				why = why,
				total = waveTotal,
				standing = waveStand,
				spawned = spawned,
				spawnN = spawnN(),
				rot = rotN,
				stuckRot = stuckRot,
				lonelyRot = lonelyRot,
				rotDist = if rotN > 0 then tonumber(string.format("%.1f", rotDist / rotN)) else 0,
				die = dieN,
				dieNoBy = dieNoBy,
				toCome = g.toCome,
				alive = alive,
			}
			table.insert(census, row)
			if TRACE5 then
				emit("trace", {
					t = tonumber(string.format("%.2f", clock)),
					kind = "census",
					wave = lastWave,
					why = why,
					total = waveTotal,
					standing = waveStand,
					spawned = spawned,
					spawnN = spawnN(),
					rot = rotN,
					stuckRot = stuckRot,
					lonelyRot = lonelyRot,
					rotDist = row.rotDist,
					die = dieN,
					dieNoBy = dieNoBy,
					toCome = g.toCome,
					alive = alive,
				})
			end
			spawned, rotN, dieN, dieNoBy, stuckRot, lonelyRot, rotDist = {}, 0, 0, 0, 0, 0, 0.0
		end
		if TRACE5 then
			local pots = {}
			for _, a in accs do
				table.insert(pots, { who = a.class, n = a.potionN })
				lastPot[a.id] = a.potions
				lastRet[a.id] = a.retreats
				lastDown[a.id] = false
			end
			emit("trace", { t = 0, kind = "start", pots = pots, knightAuto = knight.auto == true, total = g.total, standing = waveStand })
		end
		for _, z in g.zombies do
			prevSlot[z.slot] = true
			spawned[z.name] = (spawned[z.name] or 0) + 1
		end
		local dieWave: number? = nil
		local nTrace = 1
		while clock < cap do
			clock += DT
			body = g:pilotOf(knight.id) or knight
			applyDrive(g, body, drive(g, body, SCRIPT, clock))
			g:step(DT)
			tickAcc(g, accs, body, DT)
			for _, n in g.news do
				if n[1] == "rot" then
					rotN += 1
					if n[3] == "lonely" then
						lonelyRot += 1
					else
						stuckRot += 1
					end
					rotDist += (n[4] or 0) :: number
				elseif n[1] == "die" then
					dieN += 1
					if (n[5] or 0) == 0 then
						dieNoBy += 1
					end
				end
			end
			if g.wave ~= lastWave then
				flushCensus("clear")
				lastWave = g.wave
				waveTotal = g.total
				waveStand = standN()
				if TRACE5 and nTrace < 240 then
					emit("trace", { t = tonumber(string.format("%.2f", clock)), kind = "wave", wave = g.wave, phase = g.phase })
					nTrace += 1
				end
			end
			local nowSlot: { [number]: boolean } = {}
			for _, z in g.zombies do
				nowSlot[z.slot] = true
				if not prevSlot[z.slot] then
					spawned[z.name] = (spawned[z.name] or 0) + 1
				end
			end
			prevSlot = nowSlot
			if TRACE5 and nTrace < 240 then
				for _, a in accs do
					if nTrace >= 240 then
						break
					end
					if a.potions > (lastPot[a.id] or 0) then
						local m = nil
						for _, mem in g.members do
							if mem.id == a.id then
								m = mem
								break
							end
						end
						emit("trace", {
							t = tonumber(string.format("%.2f", clock)),
							kind = "potion",
							who = a.class,
							n = a.potions - (lastPot[a.id] or 0),
							hp = if m then math.round(m.hp) else nil,
							max = if m then m.maxHp else nil,
						})
						nTrace += 1
					end
					if a.retreats > (lastRet[a.id] or 0) then
						local m = nil
						for _, mem in g.members do
							if mem.id == a.id then
								m = mem
								break
							end
						end
						emit("trace", {
							t = tonumber(string.format("%.2f", clock)),
							kind = "retreat",
							who = a.class,
							hp = if m then math.round(m.hp) else nil,
							max = if m then m.maxHp else nil,
						})
						nTrace += 1
					end
					local nowDown = a.downAt == 1
					if nowDown and not lastDown[a.id] then
						emit("trace", { t = tonumber(string.format("%.2f", clock)), kind = "down", who = a.class })
						nTrace += 1
					elseif lastDown[a.id] and not nowDown then
						emit("trace", { t = tonumber(string.format("%.2f", clock)), kind = "up", who = a.class })
						nTrace += 1
					end
					lastPot[a.id] = a.potions
					lastRet[a.id] = a.retreats
					lastDown[a.id] = nowDown
				end
			end
			table.clear(g.news)
			if g.phase == "lost" or g.phase == "offer" then
				dieWave = g.wave
				flushCensus("die")
				break
			end
			if g.phase == "rest" and g.wave >= 5 then
				flushCensus("rest")
				break
			end
		end
		if dieWave == nil and (g.phase ~= "rest" or g.wave < 5) then
			flushCensus("cap")
		end
		local kills, potions, retreats = 0, 0, 0
		for _, a in accs do
			kills += a.kills
			potions += a.potions
			retreats += a.retreats
		end
		-- Lifter tally (js/43-downed.js addTally(by, 'revives')), not "someone got up".
		local revives = 0
		for _, m in g.members do
			revives += m.revives
		end
		local hpMin = {}
		for _, a in accs do
			table.insert(hpMin, { who = a.class, min = tonumber(string.format("%.1f", a.hpMin)), kills = a.kills })
		end
		emit("waves", {
			seed = seed,
			dieWave = dieWave,
			wave = g.wave,
			phase = g.phase,
			seconds = tonumber(string.format("%.1f", clock)),
			kills = kills,
			potions = potions,
			revives = revives,
			retreats = retreats,
			hpMin = hpMin,
			census = census,
			ctrl = HOLD,
			knightAuto = (g:pilotOf(knight.id) or knight).auto == true,
			standing = (function()
				local n = 0
				for _, m in g.members do
					if m.hp > 0 and m.down <= 0 and not m.dead then
						n += 1
					end
				end
				return n
			end)(),
		})
	end
	print("ok roblox waves5")
	return
end

-- Item 2: damage share, three behaviors × knight / companion.
emit("meta", { hz = 1 / DT, seeds = SEEDS, seconds = SECONDS, stand = STAND, noclass = NOCLASS })
for seed = 1, SEEDS do
	for _, behavior in BEHAVIORS do
		for _, ctrl in CTRLS do
			emit("share", runFight(seed, behavior, ctrl, SECONDS, nil))
		end
	end
end

-- Item 3: every playable class as the first companion, stand still, knight controlled.
-- Quick: mage/cleric/barbarian already in the default party of the share runs.
if not QUICK and not NOCLASS then
	local CLASSES = if STAND
		then { "ranger", "bowman", "carpenter", "bard" }
		else { "mage", "cleric", "nun", "barbarian", "ranger", "bowman", "musketeer", "mage_musketeer", "engineer", "glyph_engineer", "carpenter", "bard" }
	local classSeeds = math.min(SEEDS, 8)
	local classSeconds = math.min(SECONDS, 12)
	for _, cls in CLASSES do
		for seed = 1, classSeeds do
			emit("class", runFight(seed, "stand", "knight", classSeconds, cls))
		end
	end
end

-- Item 4: each standing order from the same start, snapshot at 5s and 15s.
local ORDER_IDS = { "follow", "point", "guard", "hold", "fire", "dist", "go", "attack", "control", "healMe", "stamina", "heal_on", "heal_off" }
local ORDER_EXTRA: { [string]: any } = { fire = "hold", dist = "far", go = { x = 0, y = 0 }, attack = 1 }
local orderSeeds = if STAND then 0 elseif QUICK then 1 else 8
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
		if oid == "go" then
			Orders.goHold(g :: any, mage, knight.x + 4, knight.y)
		elseif oid == "attack" then
			local slot = 0
			for _, z in g.zombies do
				if z.hp > 0 then
					slot = z.slot
					break
				end
			end
			if slot ~= 0 then
				Orders.attackFoe(g :: any, mage, slot)
			end
		elseif oid == "control" then
			g:order(knight.id, mage.id, "control", nil, false)
		else
			Orders.apply(g :: any, mage, knight, oid, ORDER_EXTRA[oid])
		end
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

-- Whole-party Hold, bard song, ~ cycle order.
if not QUICK then
	for seed = 1, orderSeeds do
		local g, knight = startRun(seed)
		for _ = 1, math.floor(2 / DT) do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		g:order(knight.id, (companionOf(g) :: Game.Member).id, "hold", nil, true)
		local held = 0
		for _, m in g.members do
			if m.mind and m.holdAt then
				held += 1
			end
		end
		emit("order", { seed = seed, id = "hold_everyone", extra = "", t5 = { at = 5, d = 0, hold = held > 0, post = "hold", fire = "", dist = "", everyone = held }, t15 = { at = 15, d = 0, hold = held > 0, post = "hold", fire = "", dist = "", everyone = held } })
	end
	do
		local g, knight = startRun(1)
		local who = companionOf(g)
		if who then
			cycleTo(g, who, "bard")
			Orders.apply(g :: any, who, knight, "song_1", nil)
			emit("order", { seed = 1, id = "song", extra = "", t5 = { at = 5, d = 0, hold = false, post = if who.rts then who.rts.post else "", fire = "", dist = "", playing = who.playing == true, instrument = who.instrument }, t15 = { at = 15, d = 0, hold = false, post = if who.rts then who.rts.post else "", fire = "", dist = "", playing = who.playing == true, instrument = who.instrument } })
		end
	end
end

do
	local g, knight = startRun(1)
	emit("switch", { order = switchOrder(g, knight), web = { "knight", "mage", "cleric", "barbarian", "knight" } })
end

-- Hurt / downed / potion / retreat setups (wave-1 never produced these).
do
	local function after(g: Game.Game, knight: Game.Member, seconds: number, body: Game.Member): any
		local t = 0
		local firstHeal, firstItem, firstRevive, firstRetreat = nil, nil, nil, nil
		local hx, hy = body.x, body.y
		while t < seconds do
			t += DT
			g:steer(knight, 0, 0)
			g:step(DT)
			for _, n in g.news do
				if n[1] == "heal" and n[2] == body.id and not firstHeal then
					firstHeal = t
				elseif (n[1] == "bandage" or n[1] == "potion") and n[2] == body.id and not firstItem then
					firstItem = t
				elseif n[1] == "up" and n[2] == body.id and not firstRevive then
					firstRevive = t
				end
			end
			table.clear(g.news)
			if body.hp > 0 and body.hp < body.maxHp * 0.25 then
				local d = math.sqrt((body.x - hx) ^ 2 + (body.y - hy) ^ 2)
				if d > 1 and not firstRetreat then
					firstRetreat = t
				end
			end
		end
		return { heal = firstHeal, item = firstItem, revive = firstRevive, retreat = firstRetreat, hp = body.hp, down = body.down, dead = body.dead, x = body.x, y = body.y }
	end
	-- Hurt party: cleric should heal.
	do
		local g, knight = startRun(1)
		local cleric = memberNamed(g, "cleric")
		knight.hp = knight.maxHp * 0.45
		if cleric then
			cleric.hp = cleric.maxHp * 0.5
			cleric.mana = cleric.maxMana
		end
		emit("scene", { name = "hurt", class = "cleric", result = after(g, knight, 8, knight) })
	end
	-- Downed companion with a zombie near.
	do
		local g, knight = startRun(1)
		local mage = memberNamed(g, "mage")
		if mage then
			mage.hp = 0
			mage.down = (Numbers.down and Numbers.down.time) or 12
			mage.help = 0
			local zed = g.zombies[1]
			if zed then
				zed.x, zed.y = mage.x + 2, mage.y
			end
			emit("scene", { name = "downed", class = "mage", result = after(g, knight, 10, mage) })
		end
	end
	-- 32% hp: above retreat (25%), below drink (40%). Potion from inv like web quickUse.
	do
		local g, knight = startRun(1)
		local barb = memberNamed(g, "barbarian")
		local cleric = memberNamed(g, "cleric")
		if cleric then
			cleric.mana = 0
		end
		if barb and barb.mind then
			barb.hp = barb.maxHp * 0.32
			Inv.autoPlace(barb :: any, "health_potion")
			barb.potions = 1
			barb.mind.potions = 1
			barb.mind.item = 0
			parkHorde(g, knight.x, knight.y)
			emit("scene", { name = "potion", class = "barbarian", result = after(g, knight, 6, barb) })
		end
	end
	-- Under 25% they fall back and skip the drink (js/11-update.js). Start on the knight so the walk is >1 tile.
	do
		local g, knight = startRun(1)
		local mage = memberNamed(g, "mage")
		local cleric = memberNamed(g, "cleric")
		if cleric then
			cleric.mana = 0
		end
		if mage then
			local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
			knight.x, knight.y, knight.face = hx, hy, 0
			mage.x, mage.y = hx, hy
			mage.hp = mage.maxHp * 0.18
			parkHorde(g, hx, hy)
			emit("scene", { name = "retreat", class = "mage", result = after(g, knight, 6, mage) })
		end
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
					off = o.row.off,
					value = o.row.value,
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
					off = o.row.off,
					value = o.row.value,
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
