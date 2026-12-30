--!strict
-- Web #330 (js/07-melee.js aimSwing keep, js/07-combat.js flinch). Numbers from sword.flinch / assist.spacing.
local Numbers = require("./data/Numbers")
local Gear = require("./Gear")

local Melee = {}

export type Step = { reach: number?, forward: number?, side: number? }
export type Assist = { assistGap: number?, assistSpacing: number?, assistExtra: number? }
export type Body = { size: number?, weapon: string?, mind: any? }
export type Foe = {
	name: string,
	hp: number,
	state: string,
	t: number,
	kind: any,
	stun: number,
	flinchReady: number?,
	boss: boolean?,
	elite: boolean?,
	dummy: boolean?,
	sturdy: boolean?,
}

-- Baked combo step.reach already includes the thrust 1.2 (web applyStep then swingReach). Live weapons scale from the class start.
function Melee.swingReach(m: Body, step: Step): number
	return (step.reach or 0) * Gear.reachScale(m)
end

-- Stop this far from the enemy's edge: spacing of weapon reach, never closer than gap between the bodies.
function Melee.keep(m: Body, step: Step, A: Assist?): number
	local gap = (A and A.assistGap) or 0.25
	local spacing = (A and A.assistSpacing) or 0
	local size = m.size or Numbers.knight.size
	return math.max(size + gap, Melee.swingReach(m, step) * spacing)
end

function Melee.lunge(m: Body, dist: number, foeSize: number, step: Step, A: Assist?): number
	local extra = (A and A.assistExtra) or 0
	local fwd = step.forward or 0
	return math.clamp(dist - foeSize - Melee.keep(m, step, A), 0, fwd + extra)
end

function Melee.planLunge(m: Body, step: Step, A: Assist?, dist: number?, foeSize: number?): (number, number)
	local fwd, side = step.forward or 0, step.side or 0
	if dist ~= nil and foeSize ~= nil then
		return Melee.lunge(m, dist, foeSize, step, A), 0
	end
	return fwd, side
end

function Melee.horde(z: { name: string }): boolean
	local n = z.name
	return n == "zombie" or n == "runner" or n == "bomber" or n == "armored"
end

function Melee.flinchResists(z: Foe): boolean
	local F = (Numbers :: any).flinch
	if not F then
		return true
	end
	local k = z.kind
	local name = z.name
	if name == "armored" then
		name = "zombie_armored"
	end
	for _, flag in F.immuneFlags do
		if (z :: any)[flag] or (k and k[flag]) then
			return true
		end
	end
	if k and type(k.ai) == "string" then
		for _, ai in F.immuneAi do
			if k.ai == ai then
				return true
			end
		end
	end
	for _, t in F.immuneTypes do
		if name == t then
			return true
		end
	end
	if z.dummy then
		return true
	end
	return false
end

-- A light enemy hit in its wind-up loses that attack. Not a stun: stun stays put, so it opens no Riposte or Execution.
function Melee.flinch(z: Foe, clock: number): boolean
	local F = (Numbers :: any).flinch
	if not F or z.hp <= 0 or z.state ~= "wind" then
		return false
	end
	if clock < (z.flinchReady or 0) then
		return false
	end
	if Melee.flinchResists(z) then
		return false
	end
	z.flinchReady = clock + F.immunity
	z.state = "recover"
	z.t = F.seconds
	return true
end

return Melee
