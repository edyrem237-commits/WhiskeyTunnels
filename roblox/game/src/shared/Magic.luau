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
local Ranger = require("./Ranger")
local ClassPaths = require("./ClassPaths")
local Perks = require("./Perks")
local ELEMENT: { [string]: string } = { fire_bolt = "fire", fireball = "fire", freeze = "water", earth = "earth" }

local Spells, M = Numbers.companions.spells, Numbers.companions.magic
-- The other book spells and the special-spell rules, from data/defaults.json (`patch-numbers` writes both).
local BOOK: { [string]: any } = (Numbers :: any).book
local RULES: any = (Numbers :: any).spellRules
-- The Cleric's and the Nun's own (src/shared/Divine.luau casts them).
local DIVINE: { [string]: any } = (Numbers :: any).divine.spells
local OLD_CLERICAL: { [string]: boolean } = { simple_heal = true, big_heal = true, healing_prayer = true, fatigue_sapping = true, smite = true }
local function spec(id: string): any
	return DIVINE[id] or (Spells :: any)[id] or BOOK[id]
end
local SHOTS: { [string]: { speed: number, size: number } } = {
	fire_bolt = { speed = Spells.fire_bolt.speed, size = Spells.fire_bolt.size },
	fireball = { speed = Spells.fireball.speed, size = 0.26 },
	freeze = { speed = BOOK.freeze.speed, size = BOOK.freeze.size },
	earth = { speed = BOOK.earth.speed, size = BOOK.earth.size },
}
-- What the blow being dealt is, for the path skills (run.element, run.worked).
local function tag(run: any, key: string, value: any)
	run[key] = value
end

type Member = Common.Member
type Zombie = Common.Zombie
type Run = Common.Run
type Rules = Common.Rules

local Magic = {}

function Magic.spec(id: string): any
	return spec(id)
end

function Magic.ids(): { string }
	local out: { string } = {}
	local had: { [string]: boolean } = {}
	for id, s in Spells :: { [string]: any } do
		if type(s) == "table" and not had[id] and not OLD_CLERICAL[id] then
			had[id] = true
			table.insert(out, id)
		end
	end
	for id, s in DIVINE do
		if not s.prayer and not had[id] then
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

function Magic.isSpecial(id: string): boolean
	return RULES.specials[id] == true
end

-- How many special spells the wheel holds at this level (web maxWheelSpecials).
function Magic.maxSpecials(level: number): number
	local n = 0
	for _, from in RULES.specialLimits do
		n += if level >= from then 1 else 0
	end
	return n
end

Magic.swapRange = RULES.specialSwapRange :: number

-- Cooldowns run this much faster, never past the web's cap (web spellRechargeRate).
function Magic.rechargeRate(m: Member): number
	return 1 + math.clamp((m.stats :: any).spellQuick or 0, 0, RULES.maxRechargeBonus)
end

-- Spells come back; other abilities keep their own time.
function Magic.recharge(m: Member, cooldowns: { [string]: number }, dt: number)
	local rate = Magic.rechargeRate(m) * (1 + ((m :: any).closeSpeed or 0))
	for id, left in cooldowns do
		cooldowns[id] = left - dt * (if spec(id) then rate else 1)
	end
end

function Magic.caster(m: Member): any
	return m.mind or (m :: any).castMind
end

-- A Mage picked on the menu has no mind (the server calls that body the Knight), so the subclass says what they are.
function Magic.classOf(m: Member): string
	if m.mind then
		return m.mind.class
	end
	return if m.subclass == "mage" then "mage" else "knight"
end

function Magic.knows(m: Member, id: string): boolean
	if (m :: any).devSpells == true and spec(id) ~= nil then
		return true
	end
	if OLD_CLERICAL[id] then
		return false
	end
	local s = DIVINE[id]
	if s then
		-- web riteOpen: by class, rite and level
		local cls = if m.mind then m.mind.class elseif m.subclass == "nun" or m.subclass == "cleric" then "cleric" else "knight"
		local rite = if m.subclass == "nun" then "nun" else "cleric"
		return cls == "cleric" and (s.rite == nil or s.rite == rite) and m.level >= (s.level or 1)
	end
	return m.stats.spells[id] == true
end
-- Held while the button is down (web js/58-held.js and clerical channels). Instant bolts fire on release.
function Magic.channeled(id: string): boolean
	return id == "firebolt" or id == "firewall" or id == "stream" or id == "water" or DIVINE[id] ~= nil
end
function Magic.bolt(id: string): boolean
	return id == "fire_bolt" or id == "fireball" or id == "freeze" or id == "earth"
end
-- Whether m knows a spell, has it ready, and can pay for it with this much left over.
function Magic.ready(m: Member, id: string, reserve: number): boolean
	local mind = Magic.caster(m)
	local s = spec(id)
	if not s then
		return false
	end
	local mana = if (s.mana or 0) > 0 then s.mana elseif s.manaPerTile then s.manaPerTile * 0.34 else (s.manaPerSecond or 0) * 0.2
	return Magic.knows(m, id) and mind ~= nil and (mind.cooldowns[id] or 0) <= 0 and Perks.canPay(m, mana * m.stats.manaCost + reserve)
end
function Magic.pay(m: Member, mana: number): boolean
	mana *= m.stats.manaCost
	if not Perks.pay(m, mana) then
		return false
	end
	ClassPaths.onCast(m)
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
	Fire.douse(run, x, y)
	local wet = (run :: any).wet
	if type(wet) ~= "table" then
		wet = {}
		;(run :: any).wet = wet
	end
	local k = tileKey(x, y)
	local had = wet[k] or 0
	wet[k] = math.max(had, seconds)
	if had > seconds - 1 then
		return -- the client has it already
	end
	table.insert(run.news, { "wet", math.floor(x), math.floor(y), seconds })
end

-- The power tier of a level (web powerTier): 1, 2 or 3. Dungeons keep the plain look.
local function powerTier(run: Run, level: number): number
	if run.mode == "delve" or run.mode == "dungeons" then
		return 1
	end
	local scaling: any = (Numbers :: any).scaling
	local from = (scaling and scaling.powerTiers and scaling.powerTiers.from) or { 1, 8, 15 }
	local tier = 1
	for i, at in from do
		if level >= at then
			tier = i
		end
	end
	return tier
end

-- The water that touches (x, y): tile -> how far the current runs to get there (web waterFrom, on whole tiles).
local function waterFrom(run: Run, x: number, y: number, range: number): ({ [number]: number }, number)
	local out: { [number]: number } = {}
	if not Magic.wetAt(run, x, y) then
		return out, 0
	end
	local line = { { math.floor(x), math.floor(y), 0 } }
	out[tileKey(x, y)] = 0
	local far, i = 0, 1
	while i <= #line do
		local cx, cy, d = line[i][1], line[i][2], line[i][3]
		i += 1
		for dy = -1, 1 do
			for dx = -1, 1 do
				local nx, ny = cx + dx, cy + dy
				local nd = d + math.sqrt(dx * dx + dy * dy)
				if not out[tileKey(nx, ny)] and nd <= range and not Field.baseSolid(nx + 0.5, ny + 0.5) and Magic.wetAt(run, nx + 0.5, ny + 0.5) then
					out[tileKey(nx, ny)] = nd
					far = math.max(far, nd)
					table.insert(line, { nx, ny, nd })
				end
			end
		end
	end
	return out, far
end

local SURGE_SPEED, SURGE_LINGER = 26, 0.35 -- js/63-stream.js
local FROST_SPEED, FROST_HEAVY = 20, 0.4 -- js/63-freeze.js

local function heavy(z: Zombie): boolean
	return (z :: any).boss ~= nil and (z :: any).boss ~= false or (z.kind :: any).ai == "heavy"
end

local function surge(run: Run, s: any)
	local list = (run :: any).waterRuns
	if type(list) ~= "table" then
		list = {}
		;(run :: any).waterRuns = list
	end
	table.insert(list, s)
end

local function freeze(run: Run, z: Zombie, by: Member, s: any)
	local a = z :: any
	if (a.frozenT or 0) > 0 or (a.frostRest or 0) > run.clock then
		return
	end
	a.frozenT = s.freeze * (if heavy(z) then FROST_HEAVY else 1)
	z.lastBy = by
	z.burn = 0 -- it went out; new fire thaws them
	z.pushX, z.pushY = 0, 0
end

-- A shard has come down, or hit someone: the first one in a pool freezes all of it.
local function iceLands(run: Run, x: number, y: number, by: Member, s: any)
	local water, far = waterFrom(run, x, y, s.waterRange)
	if not next(water) then
		return
	end
	for _, u in (run :: any).waterRuns or {} do
		if u.ice and u.water[tileKey(x, y)] then
			return
		end
	end
	surge(run, { ice = true, by = by, s = s, water = water, far = far, front = 0 })
end

-- Lightning's current and Freeze's frost run through water.
local function surges(run: Run, rules: Rules, dt: number)
	local list = (run :: any).waterRuns
	if type(list) ~= "table" then
		return
	end
	for i = #list, 1, -1 do
		local u = list[i]
		u.front += (if u.ice then FROST_SPEED else SURGE_SPEED) * dt
		for _, z in table.clone(run.zombies) do
			local d = u.water[tileKey(z.x, z.y)]
			if z.hp > 0 and d and d <= u.front then
				if u.ice then
					freeze(run, z, u.by, u.s)
				elseif not u.hit[z] then
					u.hit[z] = true
					z.stun = math.max(z.stun, u.s.stun)
					rules.hit(run, u.by, z, u.s.damage, u.s.knockback, u.by, "blow")
				end
			end
		end
		if u.front >= u.far + (if u.ice then 0 else SURGE_LINGER * SURGE_SPEED) then
			table.remove(list, i)
		end
	end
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

-- A held spell is over. Its cooldown starts now, if it ever went off.
function Magic.endStream(m: Member)
	local mind = Magic.caster(m)
	local stream = mind and mind.stream
	if not mind or not stream then
		return
	end
	local id = (stream :: any).kind
	local s = spec(id)
	if (stream :: any).acted and s and s.cooldown then
		mind.cooldowns[id] = s.cooldown
	end
	mind.stream = nil
end

function Magic.cast(run: Run, m: Member, id: string, at: { x: number, y: number, hp: number? })
	local s = spec(id)
	if not s or id == "firewall" or not Magic.pay(m, s.mana or 0) then
		return -- a Firewall is laid while held (Fire.lay)
	end
	local mind = Magic.caster(m)
	-- held spells start their cooldown when they end
	if mind and s.cooldown and not s.manaPerSecond then
		mind.cooldowns[id] = s.cooldown
	end
	m.face = math.atan2(at.y - m.y, at.x - m.x)
	if id == "firebolt" or id == "stream" then
		if mind then
			mind.stream = { at = at, left = s.maxBurst or 1, tick = 0 }
			local st = mind.stream :: any
			st.kind, st.auto, st.t = id, true, 0
		end
		return
	end
	if id == "freeze" then
		local n = s.count
		local spread = math.rad(s.spread)
		-- ice comes down in the water aimed at
		local down = if Magic.wetAt(run, at.x, at.y) then (Common.apart(m, at) - 0.4) / s.speed else M.life
		for k = 1, n do
			local face = m.face + (k - (n + 1) / 2) * (spread / math.max(1, n - 1))
			fireShot(run, m, "freeze", face, s.speed, s.size, math.clamp(down, 0.02, M.life) * ClassPaths.reach(m))
		end
		return
	end
	if id == "lightning" then
		Magic.strike(run, m, at, s)
		return
	end
	if id == "air" then
		local rules = (run :: any)._rules
		local far = (s.range or 6) * ClassPaths.reach(m)
		tag(run, "element", "air")
		for _, z in near(run, m.x, m.y, far) do
			local a = math.atan2(z.y - m.y, z.x - m.x)
			if math.abs(Common.turn(m.face, a)) < math.rad(s.arc or 60) / 2 + 0.2 then
				z.pushX += math.cos(a) * (s.knockback or 8)
				z.pushY += math.sin(a) * (s.knockback or 8)
				if rules and rules.hit then
					rules.hit(run, m, z, s.damage or 12, 0, m, "blow")
				end
			end
		end
		tag(run, "element", nil)
		table.insert(run.news, { "gust", m.id, m.face })
		return
	end
	local shot = SHOTS[id]
	if not shot then
		return
	end
	local new = fireShot(run, m, id, m.face, shot.speed, shot.size, (s.life or M.life) * ClassPaths.reach(m)) :: any
	if id == "fire_bolt" then
		-- passes through more enemies in a higher tier: it hits 1, 2, then 4
		local look = math.max(powerTier(run, m.level), math.min(3, s.tier))
		new.pierce = math.floor(s.piercePerTier * (look - 1) + 0.5)
		new.falloff = s.pierceFalloff
		new.hurt, new.seen = s.damage, {}
	elseif id == "fireball" then
		new.pierce, new.falloff = s.killPierce, s.killPierceFalloff
		new.hurt, new.seen = s.damage, {}
	end
end

function Magic.strike(run: Run, m: Member, at: { x: number, y: number }, s: any)
	local rules = (run :: any)._rules
	local angle = math.atan2(at.y - m.y, at.x - m.x)
	local ux, uy = math.cos(angle), math.sin(angle)
	local reach = math.min(s.range * ClassPaths.reach(m), math.max(0.5, Common.apart(m, at)))
	local first: Zombie? = nil
	local best = math.huge
	for _, z in near(run, m.x, m.y, reach + 0.5) do
		local along = (z.x - m.x) * ux + (z.y - m.y) * uy
		local off = math.abs((z.x - m.x) * uy - (z.y - m.y) * ux)
		if z.hp > 0 and along > 0 and along < best and off <= z.kind.size + 0.25 and Field.clear(m.x, m.y, z.x, z.y) then
			first, best = z, along
		end
	end
	local hx, hy = if first then first.x else m.x + ux * reach, if first then first.y else m.y + uy * reach
	table.insert(run.news, { "bolt", m.id, angle })
	local hit: { [Zombie]: boolean } = {}
	if first then
		hit[first] = true
		first.stun = math.max(first.stun, s.stun)
		if rules and rules.hit then
			tag(run, "element", "air")
			rules.hit(run, m, first, s.damage, s.knockback, m, "blow")
			tag(run, "element", nil)
		end
	end
	local water, far = waterFrom(run, hx, hy, s.waterRange)
	if next(water) then
		surge(run, { by = m, s = s, water = water, far = far, front = 0, hit = hit })
	end
end

local function lands(run: Run, rules: Rules, shot: Common.Shot, z: Zombie?, on: boolean?)
	-- a shot is judged by where it came from, since by now it is on top of the target
	if not z and (shot.spell == "bow" or shot.spell == "crossbow" or shot.spell == "musket") then
		local why = (shot :: any).missWhy or "lifetime"
		if why == "wall" and Field.isTree(shot.x, shot.y) then
			why = "tree"
		end
		table.insert(run.news, { "arrowMiss", if shot.by then shot.by.id else 0, shot.spell, why, shot.x, shot.y })
	end
	local from = { x = shot.x - shot.goX, y = shot.y - shot.goY }
	local long = if shot.by then ClassPaths.lasting(shot.by) else 1
	tag(run, "element", ELEMENT[shot.spell])
	tag(run, "worked", shot.spell == "turret" or shot.spell == "ballista")
	if shot.spell == "fireball" then
		local s = Spells.fireball
		local spare = (shot :: any).spare
		for _, o in near(run, shot.x, shot.y, s.radius) do
			if o ~= spare and o.hp > 0 then
				o.burn = s.burnTime
				rules.hit(run, shot.by, o, (shot.hurt or s.damage) * (1 - 0.5 * Common.apart(o, shot) / s.radius), 4, from, "blow")
			end
		end
		Fire.area(run, shot.x, shot.y, s.fireRadius, shot.by, 1.6)
	elseif shot.spell == "freeze" then
		local s = spec("freeze")
		if z then
			z.slow = math.max(z.slow, s.slowTime * long)
			rules.hit(run, shot.by, z, s.damage, s.knockback, from, "blow")
		end
		-- one that stands in water freezes it, wherever on them the shard struck
		local on = z ~= nil and Magic.wetAt(run, z.x, z.y)
		iceLands(run, if on and z then z.x else shot.x, if on and z then z.y else shot.y, shot.by, s)
	elseif shot.spell == "earth" then
		local s = spec("earth")
		if z then
			rules.hit(run, shot.by, z, s.damage or 9, 1.2, from, "blow")
			z.stun = math.max(z.stun, s.stun or 0.25)
		end
	elseif z then
		if shot.spell == "fire_bolt" then
			local s = Spells.fire_bolt
			z.burn = math.max(z.burn, s.burnTime)
			rules.hit(run, shot.by, z, shot.hurt or s.damage, s.knockback, from, "blow")
			Fire.light(run, z.x, z.y, shot.by, 0, false)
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
	tag(run, "element", nil)
	tag(run, "worked", nil)
	if not on then
		table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
	end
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
					local from = { x = shot.x - shot.goX, y = shot.y - shot.goY, heavy = shot.heavy == true, fort = shot.spell == "turret" }
					local kb = if shot.heavy then 6 else 1.5
					rules.hit(run, shot.by, z, shot.hurt or 32, kb, from, "blow")
					Ranger.struck(run, rules, shot, z)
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
				elseif shot.spell == "fireball" then
					local seen = shot.seen or {}
					if seen[z.slot] then
						continue
					end
					seen[z.slot] = true
					-- a ball that kills what it touches flies on without bursting
					rules.hit(run, shot.by, z, shot.hurt or Spells.fireball.damage, 4, { x = shot.x - shot.goX, y = shot.y - shot.goY }, "blow")
					if z.hp <= 0 and (shot.pierce or 0) > 0 then
						shot.pierce = (shot.pierce or 0) - 1
						shot.hurt = (shot.hurt or 0) * ((shot :: any).falloff or 1)
						continue
					end
					if z.hp > 0 then
						z.burn = Spells.fireball.burnTime;
						(shot :: any).spare = z
					end
					lands(run, rules, shot, z)
					return false
				else
					local seen = shot.seen
					if seen and seen[z.slot] then
						continue
					end
					local on = shot.spell == "fire_bolt" and (shot.pierce or 0) > 0
					lands(run, rules, shot, z, on)
					if not on then
						return false
					end
					if seen then
						seen[z.slot] = true
					end
					shot.pierce = (shot.pierce or 0) - 1
					shot.hurt = (shot.hurt or 0) * ((shot :: any).falloff or 1)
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
	while #reached > s.maxTargets do
		table.remove(reached)
	end
	return reached
end

-- The jet of Stream (js/63-stream.js): water comes down at the cursor, soaking the way there, and goes through
-- `pierce` enemies at most.
local function hose(run: Run, rules: Rules, m: Member, at: { x: number, y: number }, s: any, dt: number)
	local ux, uy = math.cos(m.face), math.sin(m.face)
	local reach = math.clamp(Common.apart(m, at), 1, s.range)
	local met: { { any } } = {}
	for _, z in near(run, m.x, m.y, reach + 1) do
		local along = (z.x - m.x) * ux + (z.y - m.y) * uy
		local off = math.abs((z.x - m.x) * uy - (z.y - m.y) * ux)
		if z.hp > 0 and along > 0 and along <= reach + z.kind.size and off <= z.kind.size + 0.12 then
			table.insert(met, { along, z })
		end
	end
	table.sort(met, function(a, b)
		return a[1] < b[1]
	end)
	if #met >= s.pierce then
		reach = math.min(reach, met[s.pierce][1])
	end
	local far = 0.5
	while far <= reach do
		local x, y = m.x + ux * far, m.y + uy * far
		if Field.baseSolid(x, y) then
			reach = far - 0.5
			break
		end
		if far >= 1 then
			Magic.wet(run, x, y, s.wetDuration)
		end
		far += 0.5
	end
	local endX, endY = m.x + ux * reach, m.y + uy * reach
	Magic.wet(run, endX, endY, s.wetDuration)
	if (run :: any).powder then
		Powder.douse(run, endX, endY, 1.1)
	end
	for i = 1, math.min(#met, s.pierce) do
		local z = met[i][2] :: Zombie
		if met[i][1] <= reach + z.kind.size then
			local heft = if heavy(z) or z.name == "armored" then 0.4 else 1
			rules.hit(run, m, z, s.damagePerSecond * dt, s.knockback * dt * heft, m, "tick")
		end
	end
end

-- A held stream of fire (or water) goes on while it is held and follows its target.
function Magic.stream(run: Run, rules: Rules, m: Member, dt: number)
	local mind = Magic.caster(m)
	local stream = mind and mind.stream
	if not mind or not stream then
		return
	end
	local st = stream :: any
	local kind = st.kind
	local isHose = kind == "stream"
	local water = kind == "water"
	local s = if isHose then spec("stream") elseif water then spec("water") else Spells.firebolt
	stream.left -= dt
	st.t = (st.t or 0) + dt
	local hp = stream.at.hp
	if s.maxBurst and st.auto and type(hp) == "number" and hp <= 0 then
		-- a flame moves on to the next one (web channelAim)
		local best: Zombie? = nil
		for _, z in near(run, m.x, m.y, s.range * 1.2) do
			if z.hp > 0 and Field.clear(m.x, m.y, z.x, z.y) and (not best or Common.apart(z, m) < Common.apart(best, m)) then
				best = z
			end
		end
		if best then
			stream.at = best
			hp = best.hp
		else
			stream.at = { x = stream.at.x, y = stream.at.y }
			hp = nil
		end
	end
	if
		stream.left <= 0
		or (s.maxBurst and st.t >= s.maxBurst)
		or (type(hp) == "number" and hp <= 0)
		or m.stun > 0
		or not Magic.pay(m, (s.manaPerSecond or 10) * dt)
	then
		Magic.endStream(m)
		return
	end
	st.acted = true
	m.face = math.atan2(stream.at.y - m.y, stream.at.x - m.x)
	stream.tick -= dt
	if stream.tick > 0 then
		return
	end
	stream.tick = 0.2
	local reach, long = ClassPaths.reach(m), ClassPaths.lasting(m)
	tag(run, "element", if isHose or water then "water" else "fire")
	if isHose or water then
		table.insert(run.news, { if water then "water" else "hose", m.id, m.face, m.x, m.y })
		if isHose then
			hose(run, rules, m, stream.at, s, 0.2)
			tag(run, "element", nil)
			return
		end
		local far = math.min(s.range * reach, Common.apart(m, stream.at))
		local x, y = m.x + math.cos(m.face) * far, m.y + math.sin(m.face) * far
		Magic.wet(run, x, y, s.wetDuration)
		if (run :: any).powder then
			Powder.douse(run, x, y, 1.4)
		end
		for _, z in near(run, x, y, 1.4) do
			rules.hit(run, m, z, s.damage * s.interval, s.knockback * 0.2, m, "tick")
			z.slow = math.max(z.slow, (s.slowTime or 0) * long)
		end
		tag(run, "element", nil)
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
		z.burn = math.max(z.burn, s.burnTime)
		rules.hit(run, m, z, s.damagePerSecond * 0.2, s.knockback, m, "tick")
	end
	tag(run, "element", nil)
end

function Magic.step(run: Run, rules: Rules, dt: number)
	(run :: any)._rules = rules
	for i = #run.shots, 1, -1 do
		if not fly(run, rules, run.shots[i], dt) then
			table.remove(run.shots, i)
		end
	end
	surges(run, rules, dt)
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
