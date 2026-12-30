--!strict
-- Galvanian Knight Execution (web js/64-knight-execution.js). Numbers: sword.knightExecution.
local Field = require("./Field")
local Gear = require("./Gear")
local KnightSkills = require("./KnightSkills")
local Numbers = require("./data/Numbers")

local KnightExec = {}

export type Cfg = {
	healthThreshold: number,
	reachMul: number,
	staminaRestore: number,
	heavyHitShare: number,
	heavyKnockback: number,
	wind: number,
	strike: number,
	recover: number,
	land: number,
	hitStop: number,
	forward: number,
	immuneAi: { string },
	immuneTypes: { string },
	immuneFlags: { string },
	pose: { { number } },
	crouch: number?,
}

function KnightExec.cfg(): Cfg
	local C = (Numbers :: any).knightExecution
	return C
end

function KnightExec.pose(): { { number } }
	return KnightExec.cfg().pose
end

function KnightExec.speed(m: any): number
	local it = Gear.item(Gear.weaponOf(m))
	local wSpeed = if it then it.speed else 1
	local melee = (Numbers.knight :: any).meleeSpeed or 1
	local haste = 1 + (m.stats and m.stats.haste or 0) + KnightSkills.attackSpeedBonus(m)
	return melee * wSpeed * haste * Gear.hasteScale(m)
end

function KnightExec.reach(m: any): number
	local it = Gear.item(Gear.weaponOf(m))
	local base = if it and it.reach then it.reach else 1.65
	return base * Gear.reachScale(m) * (KnightExec.cfg().reachMul or 1)
end

function KnightExec.resists(z: any): boolean
	if not z then
		return false
	end
	local C = KnightExec.cfg()
	if z.boss or z.elite then
		return true
	end
	local k = z.kind
	if k and k.sturdy then
		return true
	end
	if z.sturdy then
		return true
	end
	if k and type(k.ai) == "string" then
		for _, ai in C.immuneAi do
			if k.ai == ai then
				return true
			end
		end
	end
	local name = z.name
	for _, t in C.immuneTypes do
		if name == t then
			return true
		end
	end
	for _, flag in C.immuneFlags do
		if z[flag] or (k and k[flag]) then
			return true
		end
	end
	return false
end

function KnightExec.heavyDamage(m: any): number
	local it = Gear.item(Gear.weaponOf(m))
	local melee = (Numbers.knight :: any).meleeDamage or 0.7
	local dmg = if it and it.damage then it.damage else 28
	local mul = 1 + (m.stats and m.stats.damage or 0)
	-- Web: w.damage * meleeDamage * (1 + mul.damage + swordDamage) * share. Equipped w.damage, not loot scale twice.
	return math.max(1, math.round(dmg * melee * mul * (KnightExec.cfg().heavyHitShare or 0.45)))
end

function KnightExec.can(m: any, z: any): boolean
	if not KnightSkills.hasExecution(m) then
		return false
	end
	if not m or Gear.classOf(m) ~= "knight" then
		return false
	end
	if not z or z.hp <= 0 or z.dummy then
		return false
	end
	if (z.stun or 0) <= 0 then
		return false
	end
	local C = KnightExec.cfg()
	local thr = C.healthThreshold or 0.3
	if z.hp / math.max(1, z.maxHp) >= thr then
		return false
	end
	local dist = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
	if dist - (z.kind and z.kind.size or 0.3) > KnightExec.reach(m) then
		return false
	end
	if Gear.shape(m) ~= "sword" then
		return false
	end
	if m.hp <= 0 or (m.stun or 0) > 0 or m.flurry or m.dash then
		return false
	end
	if m.swing and m.swing.n > 0 and not m.knightExec then
		return false
	end
	if m.knightExec then
		return false
	end
	if not Field.los(m.x, m.y, z.x, z.y) then
		return false
	end
	if math.abs((z.z or 0) - (m.z or 0)) > 0.6 then
		return false
	end
	return true
end

function KnightExec.pick(m: any, zombies: { any }, aimX: number?, aimY: number?): any?
	local best: any? = nil
	local score = math.huge
	for _, z in zombies do
		if KnightExec.can(m, z) then
			local s = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
			if aimX and aimY then
				s = math.sqrt((z.x - aimX) ^ 2 + (z.y - aimY) ^ 2)
			end
			if s < score then
				score = s
				best = z
			end
		end
	end
	return best
end

function KnightExec.clocks(m: any): (number, number, number)
	local C = KnightExec.cfg()
	local sp = math.max(0.2, KnightExec.speed(m))
	return (C.wind or 0.38) / sp, (C.strike or 0.22) / sp, (C.recover or 0.34) / sp
end

function KnightExec.landAt(m: any): number
	local C = KnightExec.cfg()
	local wind, strike = KnightExec.clocks(m)
	return wind + strike * (C.land or 0.52)
end

function KnightExec.lunge(m: any, z: any): number
	local C = KnightExec.cfg()
	local fwd = C.forward or 0.42
	if not z then
		return fwd
	end
	local dist = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
	local room = (z.kind and z.kind.size or 0.3) + (m.size or 0.3) + 0.2
	return math.min(fwd, math.max(0, dist - room))
end

-- Web drawKnightExecutionPrompts: `[` + key + `] EXECUTION`, #e14b4b.
function KnightExec.prompt(key: string, touch: boolean): string
	local name = if touch then "EXECUTE" else key
	return "[" .. name .. "] EXECUTION"
end

return KnightExec
