--!strict
--!native
--!optimize 2
-- Spells on the server: what flies, bursts and streams (js/08-magic.js, js/20-spells.js and js/58-held.js in the web game).
-- `Fire` has what they set alight.
local Common = require("./Common")
local Field = require("./Field")
local Fire = require("./Fire")
local Numbers = require("./data/Numbers")

local Spells, M = Numbers.companions.spells, Numbers.companions.magic
local SHOTS: { [string]: { speed: number, size: number } } = {
	fire_bolt = { speed = Spells.fire_bolt.speed, size = Spells.fire_bolt.size },
	fireball = { speed = Spells.fireball.speed, size = 0.26 },
	smite = { speed = Spells.smite.speed, size = 0.16 },
}
type Member = Common.Member
type Zombie = Common.Zombie
type Run = Common.Run
type Rules = Common.Rules

local Magic = {}

function Magic.knows(m: Member, id: string): boolean
	return m.stats.spells[id] == true
end
-- Held while the button is down (web js/58-held.js and clerical channels). Instant bolts fire on release.
function Magic.channeled(id: string): boolean
	return id == "firebolt" or id == "simple_heal" or id == "fatigue_sapping" or id == "healing_prayer"
end
function Magic.bolt(id: string): boolean
	return id == "fire_bolt" or id == "fireball" or id == "smite"
end
-- Whether m knows a spell, has it ready, and can pay for it with this much left over.
function Magic.ready(m: Member, id: string, reserve: number): boolean
	local mind = m.mind
	local s = (Spells :: any)[id]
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

-- `at` is a point (a zombie is fine: it has x, y). Bolts fly that way even with nobody there.
function Magic.cast(run: Run, m: Member, id: string, at: { x: number, y: number, hp: number? })
	local s = (Spells :: any)[id]
	if not s or not Magic.pay(m, s.mana or 0) then
		return
	end
	local mind = m.mind
	if mind and s.cooldown then
		mind.cooldowns[id] = s.cooldown
	end
	m.face = math.atan2(at.y - m.y, at.x - m.x)
	if id == "firebolt" then
		if mind then
			mind.stream = { at = at, left = 1, tick = 0 }
		end
		return
	end
	local shot = SHOTS[id]
	if not shot then
		return
	end
	local c, sn = math.cos(m.face), math.sin(m.face)
	run.shotId += 1
	local new: Common.Shot = {
		id = run.shotId, spell = id, x = m.x + c * 0.4, y = m.y + sn * 0.4, goX = c * shot.speed, goY = sn * shot.speed,
		left = M.life, size = shot.size, by = m,
	}
	table.insert(run.shots, new)
	table.insert(run.news, { "shot", new.id, id, new.x, new.y, new.goX, new.goY, m.id })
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

local function lands(run: Run, rules: Rules, shot: Common.Shot, z: Zombie?)
	-- a shot is judged by where it came from, since by now it is on top of the target
	local from = { x = shot.x - shot.goX, y = shot.y - shot.goY }
	if shot.spell == "fireball" then
		local s = Spells.fireball
		for _, o in near(run, shot.x, shot.y, s.radius) do
			rules.hit(run, shot.by, o, s.damage * (1 - 0.5 * Common.apart(o, shot) / s.radius), 4, from, "blow")
			o.burn = s.burnTime
		end
		Fire.area(run, shot.x, shot.y, math.max(1.8, s.radius * 0.85), shot.by, 1.6)
	elseif z then
		if shot.spell == "fire_bolt" then
			local s = Spells.fire_bolt
			rules.hit(run, shot.by, z, s.damage, s.knockback, from, "blow")
			z.burn = math.max(z.burn, s.burnTime)
			Fire.light(run, z.x, z.y, shot.by, 0, false)
		else
			-- every zombie is undead
			rules.hit(run, shot.by, z, Spells.smite.damage + Spells.smite.undeadDamage, 1.5, from, "blow")
		end
	end
	table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
end

local function fly(run: Run, rules: Rules, shot: Common.Shot, dt: number): boolean
	local steps = math.ceil(math.sqrt(shot.goX ^ 2 + shot.goY ^ 2) * dt / 0.15)
	for _ = 1, steps do
		shot.x += shot.goX * dt / steps
		shot.y += shot.goY * dt / steps
		if Field.solid(shot.x, shot.y) then
			shot.x -= shot.goX * dt / steps
			shot.y -= shot.goY * dt / steps
			lands(run, rules, shot, nil)
			return false
		end
		local z = near(run, shot.x, shot.y, shot.size)[1]
		if z then
			if shot.spell == "crossbow" or shot.spell == "ballista" or shot.spell == "bow" or shot.spell == "turret" then
				local seen = shot.seen
				if seen and seen[z.slot] then
					continue
				end
				if seen then
					seen[z.slot] = true
				end
				local from = { x = shot.x - shot.goX, y = shot.y - shot.goY }
				rules.hit(run, shot.by, z, shot.hurt or 32, 1.2, from, "blow")
				shot.pierce = (shot.pierce or 1) - 1
				if (shot.pierce or 0) <= 0 then
					table.insert(run.news, { "shotEnd", shot.id, shot.x, shot.y })
					return false
				end
			else
				lands(run, rules, shot, z)
				return false
			end
		end
	end
	shot.left -= dt
	if shot.left <= 0 then
		lands(run, rules, shot, nil)
		return false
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

-- A held stream of fire goes on for its second and follows its target.
function Magic.stream(run: Run, rules: Rules, m: Member, dt: number)
	local mind = m.mind
	local stream = mind and mind.stream
	if not mind or not stream then
		return
	end
	local s = Spells.firebolt
	stream.left -= dt
	local hp = stream.at.hp
	if stream.left <= 0 or (type(hp) == "number" and hp <= 0) or m.stun > 0 or not Magic.pay(m, s.manaPerSecond * dt) then
		mind.stream = nil
		return
	end
	m.face = math.atan2(stream.at.y - m.y, stream.at.x - m.x)
	stream.tick -= dt
	if stream.tick > 0 then
		return
	end
	stream.tick = 0.2
	table.insert(run.news, { "flame", m.id, m.face })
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
	for i = #run.shots, 1, -1 do
		if not fly(run, rules, run.shots[i], dt) then
			table.remove(run.shots, i)
		end
	end
end

return Magic
