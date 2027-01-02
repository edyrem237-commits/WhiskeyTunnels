--!strict
--!native
--!optimize 2
-- Spells on the server: what flies, bursts and streams (js/08-magic.js, js/20-spells.js and js/58-held.js in the web game).
-- `Fire` has what they set alight.
local Common = require("./Common")
local Field = require("./Field")
local Fire = require("./Fire")
local Powder = require("./Powder")
local Fort = require("./Fort")
local Numbers = require("./data/Numbers")

local Spells, M = Numbers.companions.spells, Numbers.companions.magic
-- Remaining book spells from data/defaults.json (patch-numbers writes Numbers.book; this fallback matches it).
local BOOK: { [string]: any } = (Numbers :: any).book or {
	stream = { manaPerSecond = 8, damagePerSecond = 8, range = 12, speed = 18, pierce = 3, knockback = 14, wetDuration = 14 },
	freeze = { mana = 16, damage = 6, count = 3, spread = 12, speed = 14, size = 0.16, slowTime = 3, knockback = 0.5, freeze = 3.5, waterRange = 16, cooldown = 1.2 },
	lightning = { mana = 18, damage = 45, range = 9, waterRange = 16, stun = 0.9, knockback = 0.5, cooldown = 0.8 },
	firewall = { manaPerTile = 6, duration = 6, damagePerSecond = 12, burnTime = 1, maxRange = 8 },
	water = { manaPerSecond = 6, damage = 8, interval = 0.45, range = 5, slowTime = 1.2 },
	air = { mana = 14, hold = 1, knockback = 8, range = 6 },
	earth = { mana = 2, damage = 9, gather = 0.11, max = 6, stun = 0.25, speed = 16, size = 0.18 },
}
local function spec(id: string): any
	return (Spells :: any)[id] or BOOK[id]
end
local SHOTS: { [string]: { speed: number, size: number } } = {
	fire_bolt = { speed = Spells.fire_bolt.speed, size = Spells.fire_bolt.size },
	fireball = { speed = Spells.fireball.speed, size = 0.26 },
	smite = { speed = Spells.smite.speed, size = 0.16 },
	freeze = { speed = (BOOK.freeze and BOOK.freeze.speed) or 14, size = (BOOK.freeze and BOOK.freeze.size) or 0.16 },
	earth = { speed = (BOOK.earth and BOOK.earth.speed) or 16, size = (BOOK.earth and BOOK.earth.size) or 0.18 },
}
type Member = Common.Member
type Zombie = Common.Zombie
type Run = Common.Run
type Rules = Common.Rules

local Magic = {}

local EXTRA: { [string]: boolean } = { stream = true, freeze = true, lightning = true, firewall = true, water = true, air = true, earth = true }

function Magic.spec(id: string): any
	return spec(id)
end

function Magic.ids(): { string }
	local out: { string } = {}
	local had: { [string]: boolean } = {}
	for id, s in Spells :: { [string]: any } do
		if type(s) == "table" and not had[id] then
			had[id] = true
			table.insert(out, id)
		end
	end
	for id, s in BOOK do
		if type(s) == "table" and not had[id] then
			had[id] = true
			table.insert(out, id)
		end
	end
	table.sort(out)
	return out
end

function Magic.caster(m: Member): any
	return m.mind or (m :: any).castMind
end

function Magic.knows(m: Member, id: string): boolean
	if (m :: any).devSpells == true and spec(id) ~= nil then
		return true
	end
	if m.stats.spells[id] == true then
		return true
	end
	local cls = if m.mind then m.mind.class else "knight"
	return cls == "mage" and EXTRA[id] == true
end
-- Held while the button is down (web js/58-held.js and clerical channels). Instant bolts fire on release.
function Magic.channeled(id: string): boolean
	return id == "firebolt" or id == "stream" or id == "water" or id == "simple_heal" or id == "fatigue_sapping" or id == "healing_prayer"
end
function Magic.bolt(id: string): boolean
	return id == "fire_bolt" or id == "fireball" or id == "smite" or id == "freeze" or id == "earth"
end
-- Whether m knows a spell, has it ready, and can pay for it with this much left over.
function Magic.ready(m: Member, id: string, reserve: number): boolean
	local mind = Magic.caster(m)
	local s = spec(id)
	if not s then
		return false
	end
	local mana = if (s.mana or 0) > 0 then s.mana else (s.manaPerSecond or 0)
	return Magic.knows(m, id) and mind ~= nil and (mind.cooldowns[id] or 0) <= 0 and m.mana >= mana * m.stats.manaCost + reserve
end
function Magic.pay(m: Member, mana: number): boolean
	mana *= m.stats.manaCost
	if m.mana < mana then
		return false
	end
	m.mana -= mana
	return true
end

local function near(run: Run, x: number, y: number, reach: number): { Zombie }
	local found: { Zombie } = {}
	for _, z in run.zombies do
		if (z.x - x) ^ 2 + (z.y - y) ^ 2 <= (reach + z.kind.size) ^ 2 then
			table.insert(found, z)
		end
	end
	return found
end

local function tileKey(x: number, y: number): number
	return math.floor(y) * 1024 + math.floor(x)
end

function Magic.wetAt(run: Run, x: number, y: number): boolean
	if Field.water(x, y) then
		return true
	end
	local wet = (run :: any).wet
	if type(wet) ~= "table" then
		return false
	end
	return (wet[tileKey(x, y)] or 0) > 0
end

function Magic.wet(run: Run, x: number, y: number, seconds: number)
	local wet = (run :: any).wet
	if type(wet) ~= "table" then
		wet = {}
		;(run :: any).wet = wet
	end
	local k = tileKey(x, y)
	wet[k] = math.max(wet[k] or 0, seconds)
	table.insert(run.news, { "wet", math.floor(x), math.floor(y), seconds })
end

-- js/05-physics.js: 3D aim that decides whether a shot clears terrain and hits a body.
local TARGET_Z = 0.5 -- PROJECTILE_TARGET_Z_OFFSET
local LAUNCH_Z = 0.55 -- PROJECTILE_LAUNCH_Z
local CLEAR_Z = 0.3 -- PROJECTILE_CLEAR_Z
local SUBSTEP = 0.2 -- PROJECTILE_SUBSTEP

function Magic.aimProjectile3D(shooter: { x: number, y: number, z: number? }, tx: number, ty: number, speed: number, angle: number?): {
	tx: number,
	ty: number,
	floorZ: number,
	targetZ: number,
	z0: number,
	dist: number,
	angle: number,
	ux: number,
	uy: number,
	arc: number,
	speed: number,
}
	local floorZ = Field.elev(tx, ty)
	local targetZ = floorZ + TARGET_Z
	local z0 = (shooter.z or 0) + LAUNCH_Z
	local dx, dy = tx - shooter.x, ty - shooter.y
	local dist = math.sqrt(dx * dx + dy * dy)
	local ang = if dist > 1e-4 then math.atan2(dy, dx) else (shooter :: any).face or 0
	if angle ~= nil then
		ang = angle
	end
	if dist < 0.5 then
		dist = 0.5
	end
	local ux, uy = math.cos(ang), math.sin(ang)
	local arc = 0
	local n = math.max(2, math.ceil(dist / 0.2))
	for i = 1, n - 1 do
		local f = i / n
		local px = shooter.x + ux * dist * f
		local py = shooter.y + uy * dist * f
		local lineZ = z0 + (targetZ - z0) * f
		local terr = Field.elev(px, py)
		local need = terr + CLEAR_Z - lineZ
		if need > 0 then
			arc = math.max(arc, need / (4 * f * (1 - f)))
		end
	end
	arc = math.min(arc, 1.5)
	return { tx = tx, ty = ty, floorZ = floorZ, targetZ = targetZ, z0 = z0, dist = dist, angle = ang, ux = ux, uy = uy, arc = arc, speed = speed }
end

function Magic.applyAim3D(shot: Common.Shot, aim: { z0: number, targetZ: number, dist: number, arc: number, tx: number, ty: number })
	shot.z = aim.z0
	shot.pz = aim.z0
	shot.z0 = aim.z0
	shot.tz = aim.targetZ
	shot.aimDist = aim.dist
	shot.arc = aim.arc
	shot.traveled = 0
	shot.aim3d = true
	shot.px = shot.x
	shot.py = shot.y
end

function Magic.aim3DHeight(shot: Common.Shot, traveled: number): number
	local aimDist = math.max(0.01, shot.aimDist or 1)
	local f = math.min(1, traveled / aimDist)
	local z0, tz, arc = shot.z0 or 0, shot.tz or 0, shot.arc or 0
	local z = z0 + (tz - z0) * f + arc * 4 * f * (1 - f)
	if traveled > aimDist then
		z = tz
		local terr = Field.elev(shot.x, shot.y)
		if terr + CLEAR_Z > z and not Field.baseSolid(shot.x, shot.y) then
			z = terr + CLEAR_Z
		end
	end
	return z
end

-- js/05-physics.js projectileTerrainHit: solidT(tile) below its top; not blocked()/collides().
-- Forts that block shots are a separate projLoop test, before this.
function Magic.terrainHit(shot: Common.Shot): string?
	local SIZE = Field.size
	local tx, ty = math.floor(shot.x), math.floor(shot.y)
	if tx < 0 or ty < 0 or tx >= SIZE or ty >= SIZE then
		return "wall"
	end
	-- web solidAt / solidT: walls, trees (plants a–z), keep, tile 6 props. Not Field.solid forts.
	local tileSolid = Field.baseSolid(shot.x, shot.y) or Field.isTree(shot.x, shot.y) or Field.blocksShot(shot.x, shot.y)
	if not shot.aim3d then
		return if tileSolid then "wall" else nil
	end
	local z = shot.z or 0
	if tileSolid then
		return if z < Field.solidTopZ(shot.x, shot.y) then "wall" else nil
	end
	local surf = Field.elev(shot.x, shot.y)
	if surf > z + 0.02 then
		return "terrain"
	end
	return nil
end

-- js/05-physics.js projectileHitsHeight: feet .. feet + 1.15, with a 0.15 pad.
function Magic.hitsHeight(shot: Common.Shot, t: { z: number? }): boolean
	if not shot.aim3d or shot.z == nil then
		return true
	end
	local bz = t.z or 0
	return shot.z >= bz - 0.15 and shot.z <= bz + 1.2
end

function Magic.aimShot(shot: Common.Shot, shooter: Member, tx: number, ty: number, speed: number, angle: number)
	Magic.applyAim3D(shot, Magic.aimProjectile3D(shooter, tx, ty, speed, angle))
end

-- `at` is a point (a zombie is fine: it has x, y). Bolts fly that way even with nobody there.
local function fireShot(run: Run, m: Member, id: string, face: number, speed: number, size: number, life: number)
	local c, sn = math.cos(face), math.sin(face)
	run.shotId += 1
	local new: Common.Shot = {
		id = run.shotId, spell = id, x = m.x + c * 0.4, y = m.y + sn * 0.4, goX = c * speed, goY = sn * speed,
		left = life, size = size, by = m,
	}
	local range = speed * math.max(0.05, life)
	Magic.aimShot(new, m, m.x + c * range, m.y + sn * range, speed, face)
	table.insert(run.shots, new)
	table.insert(run.news, { "shot", new.id, id, new.x, new.y, new.goX, new.goY, m.id })
	return new
end

function Magic.cast(run: Run, m: Member, id: string, at: { x: number, y: number, hp: number? })
	local s = spec(id)
	if not s or not Magic.pay(m, s.mana or 0) then
		return
	end
	local mind = Magic.caster(m)
	if mind and s.cooldown then
		mind.cooldowns[id] = s.cooldown
	end
	m.face = math.atan2(at.y - m.y, at.x - m.x)
	if id == "firebolt" or id == "stream" then
		if mind then
			mind.stream = { at = at, left = 1, tick = 0 }
			;(mind.stream :: any).kind = id
		end
		return
	end
	if id == "freeze" then
		local n = s.count or 3
		local spread = math.rad(s.spread or 12)
		for k = 1, n do
			local face = m.face + (k - (n + 1) / 2) * (spread / math.max(1, n - 1))
			fireShot(run, m, "freeze", face, s.speed or 14, s.size or 0.16, M.life)
		end
		return
	end
	if id == "lightning" then
		Magic.strike(run, m, at, s)
		return
	end
	if id == "firewall" then
		local far = math.min(s.maxRange or 8, Common.apart(m, at))
		local steps = math.max(1, math.round(far))
		local extra = (s.manaPerTile or 6) * steps
		if extra > 0 and not Magic.pay(m, extra) then
			return
		end
		for i = 1, steps do
			local u = i / steps
			local x, y = m.x + (at.x - m.x) * u, m.y + (at.y - m.y) * u
			Fire.area(run, x, y, 0.7, m, s.duration or 6)
		end
		return
	end
	if id == "air" then
		local rules = (run :: any)._rules
		for _, z in near(run, m.x, m.y, s.range or 6) do
			local a = math.atan2(z.y - m.y, z.x - m.x)
			if math.abs(Common.turn(m.face, a)) < math.rad(s.arc or 60) / 2 + 0.2 then
				z.pushX += math.cos(a) * (s.knockback or 8)
				z.pushY += math.sin(a) * (s.knockback or 8)
				if rules and rules.hit then
					rules.hit(run, m, z, s.damage or 12, 0, m, "blow")
				end
			end
		end
		table.insert(run.news, { "gust", m.id, m.face })
		return
	end
	local shot = SHOTS[id]
	if not shot then
		return
	end
	fireShot(run, m, id, m.face, shot.speed, shot.size, M.life)
end

function Magic.strike(run: Run, m: Member, at: { x: number, y: number }, s: any)
	local rules = (run :: any)._rules
	local first: Zombie? = nil
	local bd = (s.range or 9) + 0.5
	for _, z in run.zombies do
		if z.hp > 0 then
			local d = Common.apart(m, z)
			local off = math.abs(Common.turn(m.face, math.atan2(z.y - m.y, z.x - m.x)))
			if d < bd and off < 0.35 and Field.clear(m.x, m.y, z.x, z.y) then
				first, bd = z, d
			end
		end
	end
	local hx, hy = if first then first.x else at.x, if first then first.y else at.y
	table.insert(run.news, { "bolt", m.id, m.face })
	local hit: { [Zombie]: boolean } = {}
	local function shock(z: Zombie)
		if hit[z] then
			return
		end
		hit[z] = true
		z.stun = math.max(z.stun, s.stun or 0.9)
		if rules and rules.hit then
			rules.hit(run, m, z, s.damage or 45, s.knockback or 0.5, m, "blow")
		end
	end
	if first then
		shock(first)
	end
	if Magic.wetAt(run, hx, hy) then
		for _, z in run.zombies do
			if z.hp > 0 and Magic.wetAt(run, z.x, z.y) and Common.apart(z, { x = hx, y = hy }) <= (s.waterRange or 16) then
				shock(z)
			end
		end
	end
end

local function lands(run: Run, rules: Rules, shot: Common.Shot, z: Zombie?)
	-- a shot is judged by where it came from, since by now it is on top of the target
	if not z and (shot.spell == "bow" or shot.spell == "crossbow" or shot.spell == "musket") then
		local why = (shot :: any).missWhy or "lifetime"
		if why == "wall" and Field.isTree(shot.x, shot.y) then
			why = "tree"
		end
		table.insert(run.news, { "arrowMiss", if shot.by then shot.by.id else 0, shot.spell, why, shot.x, shot.y })
	end
	local from = { x = shot.x - shot.goX, y = shot.y - shot.goY }
	if shot.spell == "fireball" then
		local s = Spells.fireball
		for _, o in near(run, shot.x, shot.y, s.radius) do
			rules.hit(run, shot.by, o, s.damage * (1 - 0.5 * Common.apart(o, shot) / s.radius), 4, from, "blow")
			o.burn = s.burnTime
		end
		Fire.area(run, shot.x, shot.y, math.max(1.8, s.radius * 0.85), shot.by, 1.6)
	elseif shot.spell == "freeze" then
		local s = spec("freeze")
		if z then
			rules.hit(run, shot.by, z, s.damage or 6, s.knockback or 0.5, from, "blow")
			z.slow = math.max(z.slow, s.slowTime or 3)
			if Magic.wetAt(run, z.x, z.y) then
				(z :: any).frozenT = math.max((z :: any).frozenT or 0, s.freeze or 3.5)
			end
		elseif Magic.wetAt(run, shot.x, shot.y) then
			for _, o in run.zombies do
				if o.hp > 0 and Magic.wetAt(run, o.x, o.y) and Common.apart(o, shot) <= (s.waterRange or 16) then
					(o :: any).frozenT = math.max((o :: any).frozenT or 0, s.freeze or 3.5)
					o.slow = math.max(o.slow, s.slowTime or 3)
				end
			end
		end
	elseif shot.spell == "earth" then
		local s = spec("earth")
		if z then
			rules.hit(run, shot.by, z, s.damage or 9, 1.2, from, "blow")
			z.stun = math.max(z.stun, s.stun or 0.25)
		end
	elseif z then
		if shot.spell == "fire_bolt" then
			local s = Spells.fire_bolt
			rules.hit(run, shot.by, z, s.damage, s.knockback, from, "blow")
			z.burn = math.max(z.burn, s.burnTime)
			Fire.light(run, z.x, z.y, shot.by, 0, false)
		elseif shot.spell == "smite" then
			rules.hit(run, shot.by, z, Spells.smite.damage + Spells.smite.undeadDamage, 1.5, from, "blow")
		end
	end
	local boom = (shot :: any).explode
	if type(boom) == "number" and boom > 0 then
		for _, o in near(run, shot.x, shot.y, boom) do
			if o ~= z then
				rules.hit(run, shot.by, o, (shot.hurt or 28) * 0.75, 4, from, "blow")
			end
		end
	end
	table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
end

local function fly(run: Run, rules: Rules, shot: Common.Shot, dt: number): boolean
	local speed2d = math.sqrt(shot.goX ^ 2 + shot.goY ^ 2)
	local stepLen = if shot.aim3d then SUBSTEP else 0.15
	local steps = math.max(1, math.ceil(speed2d * dt / stepLen))
	shot.px, shot.py, shot.pz = shot.x, shot.y, shot.z
	for _ = 1, steps do
		shot.x += shot.goX * dt / steps
		shot.y += shot.goY * dt / steps
		if shot.aim3d then
			shot.traveled = (shot.traveled or 0) + speed2d * dt / steps
			shot.z = Magic.aim3DHeight(shot, shot.traveled or 0)
		end
		-- js/11-update.js projLoop per sub-step: move, aim3d z, life, forts, terrainHit, THEN bodies.
		-- Terrain wins when the new point is in a solid tile, even if a body is also in range this sub-step.
		-- Do not rewind: web leaves the bolt on the blocking tile (aoe is the only rewind).
		shot.left -= dt / steps
		-- js/11-update.js projLoop: forts with blocksShots, unless shotOver (perch).
		if shot.spell ~= "ballista" then
			local f = Fort.at(shot.x, shot.y)
			if f then
				local d = (Numbers :: any).build and (Numbers :: any).build[f.kind]
				if d and d.blocksShots and not Fort.shotOver(shot, f) then
					local miss = shot :: any
					miss.missWhy = "fort"
					lands(run, rules, shot, nil)
					return false
				end
			end
		end
		local terrain = Magic.terrainHit(shot)
		if terrain then
			local miss = shot :: any
			miss.missWhy = terrain
			lands(run, rules, shot, nil)
			return false
		end
		if shot.spell == "boss_volley" then
			local hurtFn = (run :: any)._hurt
			for _, mem in run.members do
				if Common.standing(mem) and Common.apart(mem, shot) <= (shot.size or 0.35) + (mem.size or 0.3) and Magic.hitsHeight(shot, mem) then
					if hurtFn then
						hurtFn(run, mem, shot.hurt or 8, { x = shot.x - shot.goX, y = shot.y - shot.goY }, 1.2)
					end
					table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
					return false
				end
			end
		end
		if shot.spell ~= "boss_volley" then
			for _, z in near(run, shot.x, shot.y, shot.size) do
				if not Magic.hitsHeight(shot, z) then
					continue
				end
				if shot.spell == "crossbow" or shot.spell == "ballista" or shot.spell == "bow" or shot.spell == "turret" or shot.spell == "musket" then
					local seen = shot.seen
					if seen and seen[z.slot] then
						continue
					end
					if seen then
						seen[z.slot] = true
					end
					-- js/11-update.js: src is (p.x-p.vx, p.y-p.vy) with o.heavy from p.heavy.
					local from = { x = shot.x - shot.goX, y = shot.y - shot.goY, heavy = shot.heavy == true }
					local kb = if shot.heavy then 6 else 1.5
					rules.hit(run, shot.by, z, shot.hurt or 32, kb, from, "blow")
					if shot.spell == "bow" or shot.spell == "crossbow" or shot.spell == "musket" then
						table.insert(run.news, { "arrowHit", if shot.by then shot.by.id else 0, shot.spell })
					end
					-- pierce starts at maxTargets-1; 0 means stop after this hit.
					local left = shot.pierce or 0
					shot.pierce = left - 1
					if left <= 0 then
						table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
						return false
					end
				else
					lands(run, rules, shot, z)
					return false
				end
			end
		end
		if shot.left <= 0 then
			local miss = shot :: any
			miss.missWhy = "lifetime"
			lands(run, rules, shot, nil)
			return false
		end
	end
	return true
end

-- Who a stream of fire reaches: along each of a fan of lines, the nearest few bodies.
local function streamed(run: Run, m: Member, angle: number): { Zombie }
	local s = Spells.firebolt
	local half = math.rad(s.arc) / 2
	local list: { Zombie } = {}
	for _, z in near(run, m.x, m.y, s.range) do
		local off = math.abs(Common.turn(angle, math.atan2(z.y - m.y, z.x - m.x)))
		-- a body close by is wider than the arc
		if off <= half + math.atan2(z.kind.size, math.max(0.3, Common.apart(z, m))) and Field.clear(m.x, m.y, z.x, z.y) then
			table.insert(list, z)
		end
	end
	if #list <= s.penetrate then
		return list
	end
	table.sort(list, function(a: Zombie, b: Zombie)
		return Common.apart(a, m) < Common.apart(b, m)
	end)
	local hit: { [Zombie]: boolean } = {}
	for k = -4, 4 do
		local dx, dy = math.cos(angle + half * k / 4), math.sin(angle + half * k / 4)
		local n = 0
		for _, z in list do
			if n < s.penetrate and math.abs(dx * (z.y - m.y) - dy * (z.x - m.x)) < z.kind.size then
				hit[z] = true
				n += 1
			end
		end
	end
	local reached: { Zombie } = {}
	for _, z in list do
		if hit[z] then
			table.insert(reached, z)
		end
	end
	return reached
end

-- A held stream of fire (or water) goes on for its second and follows its target.
function Magic.stream(run: Run, rules: Rules, m: Member, dt: number)
	local mind = Magic.caster(m)
	local stream = mind and mind.stream
	if not mind or not stream then
		return
	end
	local kind = (stream :: any).kind
	local hose = kind == "stream"
	local water = kind == "water"
	local s = if hose then spec("stream") elseif water then spec("water") else Spells.firebolt
	stream.left -= dt
	local hp = stream.at.hp
	if stream.left <= 0 or (type(hp) == "number" and hp <= 0) or m.stun > 0 or not Magic.pay(m, (s.manaPerSecond or 10) * dt) then
		mind.stream = nil
		return
	end
	m.face = math.atan2(stream.at.y - m.y, stream.at.x - m.x)
	stream.tick -= dt
	if stream.tick > 0 then
		return
	end
	stream.tick = 0.2
	if hose or water then
		table.insert(run.news, { if water then "water" else "hose", m.id, m.face, m.x, m.y })
		local far = math.min(s.range or 12, Common.apart(m, stream.at))
		local x, y = m.x + math.cos(m.face) * far, m.y + math.sin(m.face) * far
		Magic.wet(run, x, y, s.wetDuration or 14)
		if (run :: any).powder then
			Powder.douse(run, x, y, if water then 1.4 else 1.1)
		end
		local dmg = if water then (s.damage or 14) * (s.interval or 0.75) else (s.damagePerSecond or 8) * 0.2
		for _, z in near(run, x, y, if water then 1.4 else 1.1) do
			rules.hit(run, m, z, dmg, (s.knockback or 8) * 0.2, m, "tick")
			z.slow = math.max(z.slow, s.slowTime or 0)
		end
		return
	end
	table.insert(run.news, { "flame", m.id, m.face, m.x, m.y })
	if (run :: any).powder then
		for far = 1, math.floor(s.range) do
			Powder.ignite(run, m.x + math.cos(m.face) * far, m.y + math.sin(m.face) * far, m, 0.7)
		end
	end
	-- now and then the ground under the stream catches
	if math.random() < 0.5 then
		local far = s.range * (0.4 + math.random() * 0.6)
		local x, y = m.x + math.cos(m.face) * far, m.y + math.sin(m.face) * far
		if Field.clear(m.x, m.y, x, y) then
			Fire.light(run, x, y, m, 0, true)
		end
	end
	for _, z in streamed(run, m, m.face) do
		rules.hit(run, m, z, s.damagePerSecond * 0.2, s.knockback, m, "tick")
		z.burn = math.max(z.burn, s.burnTime)
	end
end

function Magic.step(run: Run, rules: Rules, dt: number)
	(run :: any)._rules = rules
	for i = #run.shots, 1, -1 do
		if not fly(run, rules, run.shots[i], dt) then
			table.remove(run.shots, i)
		end
	end
	local wet = (run :: any).wet
	if type(wet) == "table" then
		for k, left in wet do
			local n = left - dt
			if n <= 0 then
				wet[k] = nil
			else
				wet[k] = n
			end
		end
	end
end

return Magic
