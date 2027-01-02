--!strict
-- The Ranger's path skills (web js/44-ranger.js): Deadeye, Warden and Volley, for the starter shortbow only. Numbers
-- are data/defaults.json `rangerSkills`. Companions learn them as they level; Game and Magic call the hooks.
local Common = require("./Common")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")
local Data = require("./data/Skills")

local S = (Numbers :: any).rangerSkills

local Ranger = {}

-- The nodes a Ranger has bought by this level: a path point at each path level, spent on the furthest skill open
-- (web js/21-story.js autoSpendPoints).
function Ranger.learned(level: number): { [string]: boolean }
	local tree = (Data :: any).ranger.tree
	local byLevel = table.clone(tree.nodes)
	local order: { [any]: number } = {}
	for i, n in tree.nodes do
		order[n] = i
	end
	table.sort(byLevel, function(a: any, b: any)
		local x, y = a.level or 1, b.level or 1
		if x ~= y then
			return x > y
		end
		return order[a] < order[b]
	end)
	local byId: { [any]: any } = {}
	for _, n in tree.nodes do
		byId[n.id] = n
	end
	local owned: { [any]: boolean } = {}
	local out: { [string]: boolean } = {}
	for l = 1, level do
		if not table.find((Numbers.levels :: any).pathPointLevels, l) then
			continue
		end
		for _, n in byLevel do
			if n.free or owned[n.id] or l < (n.level or 1) or not n.key then
				continue
			end
			local open = true
			for _, e in tree.links do
				if e.to == n.id and not byId[e.from].free and not owned[e.from] then
					open = false
				end
			end
			if open then
				owned[n.id] = true
				out[string.match(n.key, "%.(%w+)$") :: string] = true
				break
			end
		end
	end
	return out
end

function Ranger.setup(m: any, level: number)
	local old = m.rangerSk or {}
	local new: any = Ranger.learned(level)
	for _, k in { "kickCd", "heartCd", "rainCd", "instantShots", "quickstepT" } do
		new[k] = old[k]
	end
	m.rangerSk = new
end

function Ranger.shortbow(m: any): boolean
	return m ~= nil and m.rangerSk ~= nil and Gear.weaponOf(m) == "shortbow"
end

function Ranger.has(m: any, id: string): boolean
	return Ranger.shortbow(m) and m.rangerSk[id] == true
end

-- Arrow Rain takes Mark Target's place, and its owner no longer gains from marks.
function Ranger.usesRain(m: any): boolean
	return Ranger.has(m, "arrowRain")
end

-- What this blow is multiplied by: pinned foes take more from everyone, weak points only from the Ranger.
function Ranger.hitMul(m: any, z: any): number
	local mul = 1
	if (z.pinT or 0) > 0 then
		mul *= 1 + S.pinningShot.bonusDamage
	end
	if Ranger.has(m, "weakPoint") and ((z.stun or 0) > 0 or (z.slow or 0) > 0 or (z.pinT or 0) > 0) then
		mul *= 1 + S.weakPoint.critDamage
	end
	return mul
end

local function resists(z: any): boolean
	local H = S.heartseeker
	return z.boss == true or z.elite == true or z.kind.sturdy == true or table.find(H.immuneAi, z.kind.ai) ~= nil or table.find(H.immuneTypes, z.name) ~= nil
end

-- Untouchable: a blow that lands as a slide begins misses, and the next arrows need no draw.
function Ranger.dodge(m: any, damage: number): number
	if damage <= 0 or not Ranger.has(m, "untouchable") or not m.sliding or (m.slideT or 0) > S.untouchable.perfectWindow then
		return damage
	end
	m.rangerSk.instantShots = S.untouchable.instantShots
	return 0
end

-- Spends a free shot from Untouchable or Quickstep, if one is ready.
function Ranger.instant(m: any): boolean
	local r = m.rangerSk
	if not r then
		return false
	end
	if (r.instantShots or 0) > 0 then
		r.instantShots -= 1
		return true
	end
	if (r.quickstepT or 0) > 0 then
		r.quickstepT = 0
		return true
	end
	return false
end

-- Steady Draw and Pierce act on a drawn bow, so only on an arrow a player draws.
function Ranger.drawDamage(m: any, bm: any, full: number): number
	if not Ranger.has(m, "steadyDraw") or bm.t < full then
		return 1
	end
	local mul = 1 + S.steadyDraw.fullDrawBonus
	if bm.phase == "overhold" then
		mul += (bm.over or 0) * S.steadyDraw.overholdBonusPerFrac
	end
	return mul
end

function Ranger.drawPierce(m: any, bm: any, full: number): number
	return if Ranger.has(m, "pierce") and bm.t >= full then S.pierce.extraTargets else 0
end

local function copy(run: any, base: any, angle: number, speed: number): any
	run.shotId += 1
	local s = table.clone(base)
	s.id = run.shotId
	s.goX, s.goY = math.cos(angle) * speed, math.sin(angle) * speed
	s.seen = table.clone(base.seen or {})
	return s
end

-- A shot just loosed from the shortbow: Split Shot turns it into a fan of arrows that don't pierce.
function Ranger.loosed(run: any, m: any, shot: any)
	if not Ranger.shortbow(m) then
		return
	end
	shot.ranger = true
	if not Ranger.has(m, "splitShot") then
		return
	end
	local n = S.splitShot.count
	local spread = math.rad(S.splitShot.spreadDeg)
	local angle = math.atan2(shot.goY, shot.goX)
	local speed = math.sqrt(shot.goX * shot.goX + shot.goY * shot.goY)
	shot.pierce, shot.noPierce = 0, true
	for i = 1, n - 1 do
		local s = copy(run, shot, angle + ((i) / (n - 1) - 0.5) * spread, speed)
		table.insert(run.shots, s)
		table.insert(run.news, { "shot", s.id, "bow", s.x, s.y, s.goX, s.goY, m.id })
	end
	local a = angle - spread / 2
	shot.goX, shot.goY = math.cos(a) * speed, math.sin(a) * speed
end

local function burning(run: any): number
	local n = 0
	for _, z in run.zombies do
		if z.hp > 0 and z.rangerBurn and (z.burn or 0) > 0 then
			n += 1
		end
	end
	return n
end

local function ignite(run: any, z: any, seconds: number): boolean
	if not (z.rangerBurn and (z.burn or 0) > 0) and burning(run) >= S.fireArrows.maxBurning then
		return false
	end
	z.rangerBurn = true
	z.burn = math.max(z.burn or 0, seconds)
	return true
end

-- An arrow of the shortbow has hit `z`: Pinning Shot, Fire Arrows, Ricochet, Heartseeker's finisher.
function Ranger.struck(run: any, rules: any, shot: any, z: any)
	local m = shot.by
	if not shot.ranger or not Ranger.shortbow(m) then
		return
	end
	if Ranger.has(m, "pinningShot") and (z.pinImmuneT or 0) <= 0 then
		local P = S.pinningShot
		z.pinT, z.pinImmuneT = P.duration, P.immunity
		z.slow = math.max(z.slow or 0, P.slowSeconds)
	end
	if Ranger.has(m, "fireArrows") and not shot.noBurnSpread then
		local F = S.fireArrows
		if ignite(run, z, F.burnSeconds) then
			local spread = 0
			for _, o in run.zombies do
				if o ~= z and o.hp > 0 and spread < F.spreadMax and Common.apart(o, z) <= F.spreadRadius and ignite(run, o, F.spreadBurnSeconds * 0.85) then
					spread += 1
				end
			end
		end
	end
	if Ranger.has(m, "ricochet") and not shot.ricochetDone and not shot.noPierce and (shot.pierce or 0) <= 0 then
		local R = S.ricochet
		local best: any, near = nil, R.range
		for _, o in run.zombies do
			local d = Common.apart(o, z)
			if o ~= z and o.hp > 0 and d < near and not (shot.seen and shot.seen[o.slot]) then
				best, near = o, d
			end
		end
		if best then
			local speed = math.sqrt(shot.goX * shot.goX + shot.goY * shot.goY) * R.speedMul
			local s = copy(run, shot, math.atan2(best.y - z.y, best.x - z.x), speed)
			s.x, s.y = z.x, z.y
			s.hurt *= R.damageMul
			s.pierce, s.noPierce, s.noBurnSpread, s.ricochetDone = 0, true, true, true
			s.seen[z.slot] = true
			s.left = math.max(s.left, R.range / speed)
			table.insert(run.shots, s)
			table.insert(run.news, { "shot", s.id, "bow", s.x, s.y, s.goX, s.goY, m.id })
		end
	end
	if shot.heartseeker and z.hp > 0 and not resists(z) and z.hp / z.maxHp < S.heartseeker.executeThreshold then
		rules.hit(run, m, z, z.hp * 100, 0, { x = shot.x - shot.goX, y = shot.y - shot.goY }, "blow")
	end
end

function Ranger.heartseeker(m: any): boolean
	local r = m.rangerSk
	if not Ranger.has(m, "heartseeker") or m.hp <= 0 or m.stun > 0 or (r.heartCd or 0) > 0 or (r.chargeT or 0) > 0 then
		return false
	end
	r.chargeT = S.heartseeker.chargeSeconds
	m.bowDrawing, m.bowDraw = false, nil
	return true
end

local function loose(run: any, m: any, x: number, y: number, face: number, speed: number, left: number, hurt: number): any
	run.shotId += 1
	local s = {
		id = run.shotId, spell = "bow", x = x, y = y, goX = math.cos(face) * speed, goY = math.sin(face) * speed,
		left = left, size = 0.15, by = m, pierce = 0, hurt = hurt, seen = {}, heavy = false,
	}
	table.insert(run.shots, s)
	table.insert(run.news, { "shot", s.id, "bow", s.x, s.y, s.goX, s.goY, m.id })
	return s
end

function Ranger.kickOff(run: any, rules: any, m: any): boolean
	local r = m.rangerSk
	if not Ranger.has(m, "kickOff") or m.hp <= 0 or m.stun > 0 or (r.kickCd or 0) > 0 then
		return false
	end
	local K = S.kickOff
	local target: any, near = nil, K.range
	for _, z in run.zombies do
		local d = Common.apart(z, m)
		if z.hp > 0 and d < near then
			target, near = z, d
		end
	end
	if not target or (target.shoveImmuneT or 0) > 0 then
		return false
	end
	local a = math.atan2(target.y - m.y, target.x - m.x)
	target.pushX += math.cos(a) * K.knockback
	target.pushY += math.sin(a) * K.knockback
	target.shoveImmuneT = K.shoveImmune
	rules.shift(m, -math.cos(a) * K.hopDistance, -math.sin(a) * K.hopDistance)
	r.kickCd = K.cooldown
	m.bowDrawing, m.bowDraw = false, nil
	return true
end

function Ranger.arrowRain(run: any, m: any, x: number, y: number): boolean
	local r = m.rangerSk
	local A = S.arrowRain
	if not Ranger.usesRain(m) or m.hp <= 0 or m.stun > 0 or (r.rainCd or 0) > 0 or Common.apart(m, { x = x, y = y }) > A.markRange then
		return false
	end
	r.rain = { x = x, y = y, t = A.duration, tick = 0 }
	r.rainCd = A.cooldown
	return true
end

-- Cooldowns, the Heartseeker charge and the falling arrows.
function Ranger.tick(run: any, m: any, dt: number)
	local r = m.rangerSk
	if not r then
		return
	end
	for _, k in { "kickCd", "heartCd", "rainCd", "quickstepT" } do
		if (r[k] or 0) > 0 then
			r[k] = math.max(0, r[k] - dt)
		end
	end
	if m.sliding and not r.wasSliding and Ranger.has(m, "quickstep") then
		r.quickstepT = S.quickstep.readySeconds
	end
	r.wasSliding = m.sliding == true
	local bow = Gear.item("shortbow") :: any
	if (r.chargeT or 0) > 0 then
		r.chargeT -= dt
		if r.chargeT <= 0 then
			r.chargeT = 0
			if Ranger.shortbow(m) and m.hp > 0 then
				local speed = bow.projectileSpeed
				local s = loose(run, m, m.x, m.y, m.face, speed, bow.range / speed, bow.damage * (1 + (m.stats.damage or 0)) * S.heartseeker.damageMul)
				s.ranger, s.heartseeker = true, true
				r.heartCd = S.heartseeker.cooldown
			end
		end
	end
	local rain = r.rain
	if not rain then
		return
	end
	local A = S.arrowRain
	rain.t -= dt
	rain.tick -= dt
	local live = 0
	for _, s in run.shots do
		if (s :: any).rain then
			live += 1
		end
	end
	if rain.tick <= 0 and rain.t > 0 and live < A.activeArrowCap then
		rain.tick = A.tick
		local a = math.random() * math.pi * 2
		local rad = A.radius * (0.35 + math.random() * 0.65)
		local vx, vy = (math.random() - 0.5) * 2, (math.random() - 0.5) * 2 + 8
		local s = loose(run, m, rain.x + math.cos(a) * rad, rain.y + math.sin(a) * rad, math.atan2(vy, vx), math.sqrt(vx * vx + vy * vy), 0.55, bow.damage * A.damageMul * (1 + (m.stats.damage or 0)))
		s.ranger, s.rain, s.size = true, true, 0.12
	end
	if rain.t <= 0 then
		r.rain = nil
	end
end

-- The marks a Ranger leaves on foes wear off.
function Ranger.tickFoe(z: any, dt: number)
	if z.pinT then
		z.pinT = math.max(0, z.pinT - dt)
	end
	if z.pinImmuneT then
		z.pinImmuneT = math.max(0, z.pinImmuneT - dt)
	end
	if z.shoveImmuneT then
		z.shoveImmuneT = math.max(0, z.shoveImmuneT - dt)
	end
end

-- Companions kick off when crowded and send Heartseeker at a weak foe in view.
function Ranger.ai(run: any, rules: any, m: any, clear: (number, number, number, number) -> boolean)
	if not Ranger.shortbow(m) or m.stun > 0 or m.hp <= 0 then
		return
	end
	local r = m.rangerSk
	if Ranger.has(m, "kickOff") and (r.kickCd or 0) <= 0 then
		for _, z in run.zombies do
			if z.hp > 0 and Common.apart(z, m) < 1.5 and clear(m.x, m.y, z.x, z.y) then
				m.face = math.atan2(z.y - m.y, z.x - m.x)
				Ranger.kickOff(run, rules, m)
				return
			end
		end
	end
	if Ranger.has(m, "heartseeker") and (r.heartCd or 0) <= 0 and (r.chargeT or 0) <= 0 then
		local pick: any = nil
		for _, z in run.zombies do
			if z.hp > 0 and not resists(z) and z.hp / z.maxHp < S.heartseeker.executeThreshold and Common.apart(z, m) <= (S.heartseeker.range or 14) and clear(m.x, m.y, z.x, z.y) then
				if not pick or z.hp < pick.hp then
					pick = z
				end
			end
		end
		if pick then
			m.face = math.atan2(pick.y - m.y, pick.x - m.x)
			Ranger.heartseeker(m)
		end
	end
end

return Ranger
