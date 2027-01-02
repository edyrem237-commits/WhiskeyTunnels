--!strict
-- The Mage, Barbarian, Engineer and Bard path skills (web js/44-paths.js and js/44-path-abilities.js). Numbers are
-- data/defaults.json `pathSkills`. Game, Magic, Fort and Companion call these hooks; `rules.hit` deals the damage.
-- Nothing here stuns or shoves a boss.
local Perks = require("./Perks")
local Bard = require("./Bard")
local Common = require("./Common")
local Field = require("./Field")
local Fort = require("./Fort")
local Gear = require("./Gear")
local MenuParty = require("./MenuParty")
local Numbers = require("./data/Numbers")
local Paths = require("./Paths")
local Data = require("./data/Skills")

local S = (Numbers :: any).pathSkills
local Rage = Numbers.companions.rage
local apart = Common.apart

local ClassPaths = {}

local CLASSES: { [string]: boolean } = { mage = true, barbarian = true, engineer = true, bard = true }
local has = Paths.has

function ClassPaths.classOf(m: any): string?
	local cls = if m.mind then m.mind.class elseif m.subclass then MenuParty.parentOf(m.subclass) else nil
	if cls == "glyph_engineer" or cls == "carpenter" then
		cls = "engineer"
	end
	return if cls and CLASSES[cls] then cls else nil
end

function ClassPaths.learned(class: string, level: number): { [string]: boolean }
	return Paths.learned(class, level)
end

-- The ability on Y: the one picked, else the first learned in the tree's order.
function ClassPaths.capstone(m: any): string?
	local cls = ClassPaths.classOf(m)
	if not cls or not m.pathSk then
		return nil
	end
	if m.pathPick and has(m, m.pathPick) then
		return m.pathPick
	end
	for _, n in (Data :: any)[cls].tree.nodes do
		local id = n.key and string.match(n.key, "%.(%w+)$")
		if id and has(m, id) and string.match(n.entry or "", "^Ability") then
			return id
		end
	end
	return nil
end

---------- foes ----------
local function boss(z: any): boolean
	return z.boss == true or z.kind.boss == true
end
local function sturdy(z: any): boolean
	return z.kind.sturdy == true
end
local function heft(z: any): number
	return if sturdy(z) or z.kind.ai == "heavy" or z.name == "armored" then 0.4 else 1
end

-- Stun a foe. Big ones take half, and nobody is held twice in a row.
function ClassPaths.hold(run: any, z: any, seconds: number): boolean
	if z.hp <= 0 or boss(z) or run.clock < (z.holdReady or 0) then
		return false
	end
	local s = if sturdy(z) then seconds / 2 else seconds
	z.holdReady = run.clock + s + S.holdImmunity
	z.stun = math.max(z.stun or 0, s)
	z.state, z.t = "stun", z.stun
	return true
end

function ClassPaths.shove(z: any, from: any, push: number)
	if boss(z) then
		return
	end
	local a = math.atan2(z.y - from.y, z.x - from.x)
	z.pushX += math.cos(a) * push * heft(z)
	z.pushY += math.sin(a) * push * heft(z)
end

local function ring(run: any, at: any, r: number, color: string, seconds: number?)
	table.insert(run.news, { "ring", at.x, at.y, r, color, seconds or 0.45 })
end

local function around(run: any, at: any, r: number, clear: boolean?): { any }
	local list = {}
	for _, z in run.zombies do
		if z.hp > 0 and apart(z, at) <= r + z.kind.size and (not clear or Field.clear(at.x, at.y, z.x, z.y)) then
			table.insert(list, z)
		end
	end
	return list
end

---------- damage ----------
-- Mixed Elements: a hit with another element than the last one is a combo.
local function combo(run: any, m: any, z: any, element: string): number
	local X = S.mixedElements
	local was = z.lastEl
	z.lastEl = { el = element, at = run.clock }
	if not has(m, "mixedElements") or run.clock - (z.comboAt or -9) < X.gap then
		return 1
	end
	if (m.prismT or 0) <= 0 and not (was and was.el ~= element and run.clock - was.at < X.window) then
		return 1
	end
	z.comboAt = run.clock
	if has(m, "returningFlow") then
		m.mana = math.min(m.maxMana, m.mana + S.returningFlow.mana)
	end
	return 1 + X.bonus
end

local function tuneWith(m: any, id: string): boolean
	if not m.tunes then
		return false
	end
	for _, t in m.tunes do
		if t.left > 0 and t.by and has(t.by, id) then
			return true
		end
	end
	return false
end

-- What path skills, m's and others', multiply a blow on z by.
function ClassPaths.hitMul(run: any, m: any, z: any, how: string): number
	local k = 1
	if run.element and (how == "blow" or how == "tick") then
		k *= combo(run, m, z, run.element)
	end
	if how == "swing" and has(m, "relentless") then
		local R = S.relentless
		local s = m.streak
		if not (s and s.z == z and run.clock - s.at < R.keep) then
			s = { z = z, n = 0 }
		end
		k *= 1 + R.perHit * s.n
		m.streak = { z = z, n = math.min(R.most, s.n + 1), at = run.clock }
	end
	if how == "swing" then
		m.pathFoe = { z = z, at = run.clock }
	end
	if has(m, "recklessRage") and ClassPaths.rage(m) > 0 then
		k *= 1 + S.recklessRage.deal
	end
	if run.worked and has(m, "spotter") and ClassPaths.spotted(run, m) == z then
		k *= 1 + S.spotter.bonus
	end
	if tuneWith(m, "battleHymn") then
		k *= 1 + S.battleHymn.power
	end
	if (m.beatT or 0) > 0 then
		k *= 1 + S.drivingBeat.power
	end
	return k
end

-- What is left of a hit from `foe` on party member t.
function ClassPaths.guardMul(run: any, t: any, foe: any): number
	local k = 1
	if (t.beatWardT or 0) > 0 then
		k *= 1 - t.beatWard
	end
	local armor = Perks.trait(t, "fortArmor")
	if armor > 0 then
		for _, f in Fort.pieces do
			if f.by == t and f.built and apart(f, t) <= ((Numbers :: any).levels.traitFortTiles or 2.5) then
				k *= 1 - armor
				break
			end
		end
	end
	if has(t, "recklessRage") and ClassPaths.rage(t) > 0 then
		k *= 1 + S.recklessRage.take
	end
	if (t.wardT or 0) > 0 then
		k *= 1 - S.rallyingRoar.ward
	end
	-- a Juggernaut and a dirge both cow a foe; only the stronger counts
	local cowed = 0
	if foe and foe.kind then
		for _, m in run.members do
			if m.hp <= 0 then
				continue
			end
			if has(m, "dreadPresence") and apart(m, foe) <= S.dreadPresence.range then
				cowed = math.max(cowed, S.dreadPresence.cut)
			end
			if has(m, "dirge") and m.playing and apart(m, foe) <= S.dirge.range then
				cowed = math.max(cowed, S.dirge.cut)
			end
		end
	end
	return k * (1 - cowed)
end

-- A sleeper wakes when something hurts it.
function ClassPaths.wake(z: any)
	if z.asleep then
		z.asleep = false
		z.stun, z.t = 0, 0
	end
end

-- m made a kill.
function ClassPaths.onKill(run: any, m: any, z: any)
	if ClassPaths.rage(m) > 0 then
		m.hp = math.min(m.maxHp, m.hp + Perks.trait(m, "rageHpOnKill"))
	end
	if (z.burn or 0) > 0 then
		m.mana = math.min(m.maxMana, m.mana + Perks.trait(m, "burnKillMana"))
		if Perks.trait(m, "burnSpread") > 0 then
			local L = (Numbers :: any).levels
			for _, o in around(run, z, L.traitBurnSpreadTiles or 2.2) do
				if o ~= z then
					o.burn = math.max(o.burn or 0, L.traitBurnSpreadSeconds or 2.5)
				end
			end
		end
	end
	if not has(m, "shockingKill") then
		return
	end
	local K = S.shockingKill
	local n = 0
	for _, o in around(run, z, K.radius) do
		if o ~= z and ClassPaths.hold(run, o, K.stun) then
			n += 1
		end
	end
	if n > 0 then
		ring(run, z, K.radius, "#e08a4a", 0.35)
	end
end

---------- Rage ----------
-- Companions keep theirs on the mind; a player Barbarian on the body.
function ClassPaths.rage(m: any): number
	local r = m.mind or m
	return if (r.rageLeft or 0) > 0 then r.rage else 0
end
local function setRage(m: any, stacks: number)
	local r = m.mind or m
	r.rage, r.rageLeft = stacks, Rage.time + Perks.trait(m, "rageTime")
end

---------- casting ----------
-- Spell Guard: what a block still costs in stamina once mana has paid.
function ClassPaths.blockCost(m: any, cost: number): number
	if not has(m, "spellGuard") or m.mana <= 0 then
		return cost
	end
	local k = S.spellGuard.manaPerStamina
	local paid = math.min(m.mana, cost * k)
	m.mana -= paid
	return cost - paid / k
end

-- m paid for a cast: a Prismatic Cast that was waiting goes into it.
function ClassPaths.onCast(m: any)
	if (m.prismReady or 0) > 0 then
		m.prismReady = 0
		m.prismT = S.prismaticCast.window
	end
end

function ClassPaths.reach(m: any): number
	return if has(m, "stillFocus") and (m.stillT or 0) >= S.stillFocus.after then 1 + S.stillFocus.range else 1
end
function ClassPaths.lasting(m: any): number
	return 1 + Paths.add(m, "lastingHold", "last")
end

---------- the Engineer ----------
-- The foe m last hit by hand, while that is fresh.
function ClassPaths.spotted(run: any, m: any): any
	local f = m.pathFoe
	return if f and f.z.hp > 0 and run.clock - f.at < S.spotter.keep then f.z else nil
end

local function barraging(m: any, f: any): boolean
	return (m.barrageT or 0) > 0 and apart(f, m) <= S.barrage.range
end

-- How much faster than usual a gun of `owner` fires, and whether it spends no shots.
function ClassPaths.gunRate(run: any, owner: any, gun: any): (number, boolean)
	local k = 1
	for _, m in run.members do
		if m.hp > 0 and has(m, "oiledGears") and apart(m, gun) <= S.oiledGears.range then
			k = 1 + S.oiledGears.speed
			break
		end
	end
	local free = barraging(owner, gun)
	if free then
		k += S.barrage.speed
	end
	return k, free
end

-- A foe struck this build by hand.
function ClassPaths.fortStruck(run: any, rules: any, f: any, z: any)
	if f and f.by and has(f.by, "spikedWalls") and z.hp > 0 then
		rules.hit(run, f.by, z, S.spikedWalls.damage * Fort.skill(f.by.level), 1, f, "blow")
	end
end

---------- the Bard ----------
local function playing(m: any): boolean
	return m.playing == true and ClassPaths.classOf(m) == "bard" and (m.instrument or 0) > 0
end

-- What a listener is handed: Fading Note makes a rhythm linger.
function ClassPaths.give(by: any, tunes: any, inst: any)
	Bard.apply(tunes, inst, true)
	local t = tunes[inst.buff]
	if t then
		t.by = by
		if inst.kind ~= "song" and has(by, "fadingNote") then
			t.left += S.fadingNote.seconds
		end
	end
	if t and inst.kind == "song" then
		t.left += Perks.trait(by, "songExtend")
	end
	if inst.kind == "song" then
		by.lastSong = inst
	end
end

-- Right click in a rhythm (web js/63-bard.js bardAccent): shove back whoever is close, harder on the beat.
function ClassPaths.accent(run: any, m: any): boolean
	if not playing(m) or Bard.at(m.instrument).kind ~= "rhythm" then
		return false
	end
	local A = Bard.accent
	if (m.accentCd or 0) > 0 then
		table.insert(run.news, { "xbSay", m.id, `Accent: {math.ceil(m.accentCd)}s` })
		return true
	end
	local off = (m.playT or 0) % Bard.beat
	local good = math.min(off, Bard.beat - off) <= A.beatWindow
	local k = if good then A.onBeat else 1
	m.accentCd = A.cooldown
	for _, z in around(run, m, A.range, true) do
		local finish = if z.hp < z.maxHp * 0.3 then 1 + Perks.trait(m, "accentExecute") else 1
		ClassPaths.shove(z, m, A.push * k * finish)
		if not boss(z) and heft(z) == 1 then
			z.stun = math.max(z.stun, A.stun * k)
		end
		if has(m, "draggingBeat") then
			z.slow = math.max(z.slow, S.draggingBeat.slow)
		end
	end
	if good and has(m, "drivingBeat") then
		for _, p in run.members do
			if p.hp > 0 and apart(p, m) <= Bard.range then
				p.beatT = S.drivingBeat.seconds
			end
		end
	end
	local ward = Perks.trait(m, "wardOnBeat")
	if good and ward > 0 then
		for _, p in run.members do
			if p ~= m and p.hp > 0 and apart(p, m) <= Bard.range then
				p.beatWard, p.beatWardT = ward, ward
			end
		end
	end
	ring(run, m, A.range * (if good then 1.2 else 1), "#f0ede4", 0.35)
	table.insert(run.news, { "xbSay", m.id, if good then "On the beat!" else "Accent" })
	return true
end

---------- every frame ----------
function ClassPaths.tick(run: any, m: any, dt: number)
	m.idleT = (m.idleT or 99) + dt
	for _, k in { "pathCd", "prismReady", "prismT", "wardT", "beatT", "barrageT", "accentCd", "beatWardT" } do
		local left = (m :: any)[k]
		if left and left > 0 then
			m[k] = math.max(0, left - dt)
		end
	end
	if playing(m) then
		m.playT = (m.playT or 0) + dt
	else
		m.playT = 0
	end
	-- a player's rage runs down here; a companion's in Companion
	if not m.mind and (m.rageLeft or 0) > 0 then
		m.rageLeft -= dt
	end
	if not m.pathSk then
		m.closeSpeed = nil
		return
	end
	if has(m, "stillFocus") then
		local w = m.stoodAt
		m.stillT = if w and math.sqrt((w.x - m.x) ^ 2 + (w.y - m.y) ^ 2) < 0.6 * dt then (m.stillT or 0) + dt else 0
		m.stoodAt = { x = m.x, y = m.y }
	end
	m.closeSpeed = if has(m, "closeCasting") and #around(run, m, S.closeCasting.range) > 0 then S.closeCasting.speed else nil
	if has(m, "unstoppable") and ClassPaths.rage(m) > 0 then
		m.stun = 0
	end
	local cd = m.mind and m.mind.cooldowns
	if has(m, "oiledGears") and cd and (cd.throwingAxe or 0) > 0 then
		cd.throwingAxe -= dt * S.oiledGears.speed
	end
	if has(m, "workshop") then
		local W = S.workshop
		for _, p in run.members do
			if p.hp <= 0 then
				continue
			end
			for _, f in Fort.pieces do
				if f.built and f.by == m and apart(f, p) <= W.range then
					p.stamina = math.min(p.maxStamina, p.stamina + W.stamina * dt)
					break
				end
			end
		end
	end
	if has(m, "quickHands") then
		local Q = S.quickHands
		for _, g in run.guns do
			if g.hp < g.maxHp and apart(g, m) <= Q.range then
				g.hp = math.min(g.maxHp, g.hp + g.maxHp * Q.mend * dt)
			end
		end
	end
end

-- Once a frame: Slow Fields, shock traps and Hold Fast.
function ClassPaths.tickWorld(run: any, rules: any, dt: number)
	for _, f in Fort.pieces do
		local a = f :: any
		if a.safeT then
			a.safeT = if a.safeT > dt then a.safeT - dt else nil
		end
	end
	local zones = run.slowFields
	if zones then
		for i = #zones, 1, -1 do
			local zone = zones[i]
			zone.t -= dt
			for _, z in around(run, zone, zone.r) do
				z.slow = math.max(z.slow, 1)
			end
			if zone.t <= 0 then
				table.remove(zones, i)
			end
		end
	end
	local traps = run.shockTraps
	if not traps then
		return
	end
	local A = S.shockTrap
	for i = #traps, 1, -1 do
		local t = traps[i]
		t.t -= dt
		if t.armT > 0 then
			t.armT -= dt
		elseif #around(run, t, A.trigger - 0.3) > 0 then
			t.t = 0
			for _, z in around(run, t, A.radius) do
				ClassPaths.hold(run, z, A.stun)
				rules.hit(run, t.by, z, A.damage * Fort.skill(t.by.level), 1, t, "blow")
			end
			ring(run, t, A.radius, "#7fe3ff")
		end
		if t.t <= 0 then
			table.remove(traps, i)
		end
	end
end

---------- the abilities ----------
local function swingPower(m: any): number
	local item = Gear.item(Gear.weaponOf(m)) :: any
	return (if item and item.damage then item.damage else 23) * (1 + m.stats.damage + ClassPaths.rage(m) * Rage.damage)
end

local function blast(run: any, rules: any, m: any, r: number, damage: number, push: number, stun: number, color: string)
	for _, z in around(run, m, r, true) do
		ClassPaths.shove(z, m, push)
		if stun > 0 then
			ClassPaths.hold(run, z, stun)
		end
		rules.hit(run, m, z, damage, 0, m, "blow")
	end
	ring(run, m, r, color)
end

local function clamp(m: any, x: number, y: number, range: number): (number, number)
	local d = math.sqrt((x - m.x) ^ 2 + (y - m.y) ^ 2)
	if d <= range or d == 0 then
		return x, y
	end
	return m.x + (x - m.x) / d * range, m.y + (y - m.y) / d * range
end

-- `volley` looses one of Barrage's bolts when no gun is near; Game passes it.
type Use = (run: any, rules: any, m: any, A: any, x: number, y: number, volley: any) -> string?

local USE: { [string]: Use } = {
	prismaticCast = function(_, _, m, A)
		m.prismReady = A.ready
		return nil
	end,
	forcePulse = function(run, rules, m, A)
		blast(run, rules, m, A.radius, A.damage, A.push, A.stun, "#cfd6de")
		return nil
	end,
	slowField = function(run, _, m, A, x, y)
		local tx, ty = clamp(m, x, y, A.range)
		local long = A.duration * ClassPaths.lasting(m)
		run.slowFields = run.slowFields or {}
		table.insert(run.slowFields, { x = tx, y = ty, r = A.radius, t = long })
		ring(run, { x = tx, y = ty }, A.radius, "#cfd6de", long)
		return nil
	end,
	deathBlow = function(run, rules, m, A, x, y)
		local best, near = nil, math.huge
		for _, z in around(run, m, A.range, true) do
			local d = apart(z, { x = x, y = y })
			if d < near then
				best, near = z, d
			end
		end
		if not best then
			return "No foe in reach"
		end
		m.face = math.atan2(best.y - m.y, best.x - m.x)
		local ends = not boss(best) and not sturdy(best) and best.hp < best.maxHp * A.finish
		ring(run, best, 1.1, "#d9665c", 0.35)
		rules.hit(run, m, best, if ends then best.hp * 100 else swingPower(m) * A.damage, 6, m, "tick")
		return nil
	end,
	groundStomp = function(run, rules, m, A)
		blast(run, rules, m, A.radius, swingPower(m) * A.damage, A.push, A.stun, "#e08a4a")
		return nil
	end,
	rallyingRoar = function(run, _, m, A)
		for _, p in run.members do
			if p.hp > 0 and apart(p, m) <= A.range then
				p.wardT = A.seconds
				p.stamina = math.min(p.maxStamina, p.stamina + p.maxStamina * A.stamina)
				ring(run, p, 0.7, "#8fb0d8")
			end
		end
		setRage(m, Rage.max)
		table.insert(run.news, { "rage", m.id })
		ring(run, m, A.range, "#e14b4b")
		return nil
	end,
	barrage = function(run, _, m, A, x, y, volley)
		local guns = false
		for _, g in run.guns do
			guns = guns or (g.by == m.id and g.kind == "turret" and apart(g, m) <= A.range)
		end
		for _, f in Fort.pieces do
			guns = guns or (f.built and f.by == m and f.kind == "ballista" and apart(f, m) <= A.range)
		end
		if guns then
			m.barrageT = A.seconds
			ring(run, m, 2, "#e08a4a")
		elseif volley then
			local a = math.atan2(y - m.y, x - m.x)
			m.face = a
			for i = 0, A.shots - 1 do
				volley(a + (i - (A.shots - 1) / 2) * 0.09, swingPower(m) * A.damage)
			end
		end
		return nil
	end,
	holdFast = function(run, _, m, A)
		local n = 0
		for _, f in Fort.pieces do
			if f.built and apart(f, m) <= A.range then
				n += 1
				(f :: any).safeT = A.seconds
				if n < 14 then
					ring(run, f, 0.7, "#8fb0d8")
				end
			end
		end
		if n == 0 then
			return "Nothing built near you"
		end
		ring(run, m, A.range, "#8fb0d8")
		return nil
	end,
	shockTrap = function(run, _, m, A, x, y)
		local tx, ty = clamp(m, x, y, A.ahead)
		if Field.solid(tx, ty) then
			return "No room"
		end
		local traps = run.shockTraps or {}
		for i = #traps, 1, -1 do
			if traps[i].by == m then
				table.remove(traps, i)
			end
		end
		table.insert(traps, { x = tx, y = ty, by = m, armT = A.arm, t = A.lasts })
		run.shockTraps = traps
		ring(run, { x = tx, y = ty }, A.trigger * 0.6, "#7fe3ff", A.lasts)
		return nil
	end,
	crescendo = function(run, rules, m, A)
		blast(run, rules, m, A.radius, A.damage, A.push, 0, "#d9665c")
		return nil
	end,
	sleepSong = function(run, _, m, A)
		local n = 0
		for _, z in around(run, m, A.radius, true) do
			if ClassPaths.hold(run, z, A.seconds) then
				z.asleep = true
				n += 1
			end
		end
		ring(run, m, A.radius, "#8fb0d8", 0.7)
		return if n > 0 then nil else "Nobody here will sleep"
	end,
	grandEncore = function(run, _, m, A)
		local inst = m.lastSong or Bard.at(1)
		for _, p in run.members do
			if p.hp > 0 then
				p.tunes = p.tunes or {}
				p.tunes[inst.buff] = { buff = inst.buff, amount = inst.amount, left = A.seconds, kind = "song", by = m }
				p.stamina = math.min(p.maxStamina, p.stamina + p.maxStamina * A.stamina)
				ring(run, p, 0.9, inst.color)
			end
		end
		return nil
	end,
}

local function nameOf(m: any, id: string): string
	for _, n in (Data :: any)[ClassPaths.classOf(m)].tree.nodes do
		if n.key and string.match(n.key, "%.(%w+)$") == id then
			return n.name
		end
	end
	return id
end

-- Y. Aims at (x, y). Says why when it can't.
function ClassPaths.use(run: any, rules: any, m: any, x: number, y: number, volley: any): boolean
	local id = ClassPaths.capstone(m)
	if not id or m.hp <= 0 or m.stun > 0 or not USE[id] then
		return false
	end
	local name = nameOf(m, id)
	if (m.pathCd or 0) > 0 then
		table.insert(run.news, { "xbSay", m.id, `{name}: {math.ceil(m.pathCd)}s` })
		return false
	end
	local A = S[id]
	local why = USE[id](run, rules, m, A, x, y, volley)
	if why then
		table.insert(run.news, { "xbSay", m.id, why })
		return false
	end
	m.pathCd = A.cooldown
	table.insert(run.news, { "xbSay", m.id, name .. "!" })
	return true
end

-- Whether a companion would do good with theirs, and what they aim at.
local function want(run: any, m: any, id: string): (boolean, number, number)
	local A = S[id]
	local function near(r: number): { any }
		return around(run, m, r, true)
	end
	local fx, fy = m.x + math.cos(m.face), m.y + math.sin(m.face)
	local function crowd(list: { any }, n: number): (boolean, number, number)
		if #list < n then
			return false, fx, fy
		end
		return true, list[1].x, list[1].y
	end
	if id == "prismaticCast" then
		return crowd(near(8), 2)
	elseif id == "forcePulse" then
		return crowd(near(A.radius * 0.75), 2)
	elseif id == "slowField" then
		for i, z in near(A.range) do
			if i > 12 then
				break
			end
			if #around(run, z, A.radius) >= 3 then
				return true, z.x, z.y
			end
		end
		return false, fx, fy
	elseif id == "deathBlow" then
		for _, z in near(A.range) do
			if sturdy(z) or boss(z) or z.hp < z.maxHp * A.finish then
				return true, z.x, z.y
			end
		end
		return false, fx, fy
	elseif id == "groundStomp" or id == "crescendo" then
		return crowd(near(A.radius * 0.8), 3)
	elseif id == "rallyingRoar" then
		local list = near(5)
		return crowd(list, if m.hp < m.maxHp / 2 then 1 else 3)
	elseif id == "barrage" then
		local list = near(8)
		local big = false
		for _, z in list do
			big = big or sturdy(z) or boss(z)
		end
		return crowd(list, if big then 1 else 3)
	elseif id == "holdFast" then
		for _, f in Fort.pieces do
			if f.built and apart(f, m) <= A.range and f.hp < f.maxHp * 0.6 and #around(run, f, 1.6) > 1 then
				return true, f.x, f.y
			end
		end
		return false, fx, fy
	elseif id == "shockTrap" then
		local list = {}
		for _, z in near(5) do
			if not z.kind.ranged then
				table.insert(list, z)
			end
		end
		return crowd(list, 2)
	elseif id == "sleepSong" then
		local list = {}
		for _, z in near(A.radius) do
			if not boss(z) then
				table.insert(list, z)
			end
		end
		return crowd(list, 3)
	elseif id == "grandEncore" then
		local n = 0
		for _, p in run.members do
			if p ~= m and p.hp > 0 and #around(run, p, 5, true) > 0 then
				n += 1
			end
		end
		return n > 1, fx, fy
	end
	return false, fx, fy
end

function ClassPaths.ai(run: any, rules: any, m: any, volley: any)
	local id = ClassPaths.capstone(m)
	if not id or m.hp <= 0 or m.stun > 0 or (m.pathCd or 0) > 0 or run.clock < (m.pathThink or 0) then
		return
	end
	m.pathThink = run.clock + 0.4
	local ok, x, y = want(run, m, id)
	if ok then
		ClassPaths.use(run, rules, m, x, y, volley)
	end
end

return ClassPaths
