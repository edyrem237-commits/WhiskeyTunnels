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

-- Web #323 + #327: knight + sword + Duelist Riposte node.
function Melee.knightRiposteKit(m: Body): any?
	if Gear.classOf(m) ~= "knight" then
		return nil
	end
	local it = Gear.item(Gear.weaponOf(m))
	if not it or it.shape ~= "sword" then
		return nil
	end
	local KnightSkills = require("./KnightSkills")
	if not KnightSkills.hasRiposte(m) then
		return nil
	end
	return (Numbers.intensity :: any).knightRiposte
end

-- Combo-shaped step from combatIntensity.knightRiposte (web knightRiposteStep).
function Melee.knightRiposteStep(K: any): Step
	return {
		reach = (K.reach or 1.12) * (if (K.dir or "thrust") == "thrust" then 1.2 else 1),
		forward = K.forward or 0.48,
		side = K.side or 0,
		land = K.land or 0.3,
		arc = K.arc or 0.52,
		knockback = (K.knockback or 4.2) * (K.knockbackMul or 1),
		damage = K.damage or 1,
		hitStop = K.hitStop or 0.07,
		wind = K.wind or 0.52,
		strike = K.strike or 1.15,
		recover = K.recover or 0.4,
		thrust = (K.dir or "thrust") == "thrust",
		crouch = K.crouch or 0.26,
	} :: any
end

-- Web startSwing dmg * S.damage * damageMul. Combo bake is skipped, so this is weapon × meleeDamage, not step.damage.
function Melee.knightRiposteDamage(m: Body, vigor: number, statsDamage: number, rage: number, K: any): number
	local it = Gear.item(Gear.weaponOf(m))
	local melee = (Numbers.knight :: any).meleeDamage or 0.7
	local dmg = if it and it.damage then it.damage else 28
	return dmg * melee * vigor * (1 + statsDamage + rage) * (K.damage or 1) * (K.damageMul or 1.5)
end

-- Overwrite combo-step clocks with web skip-choreograph bases (SW.windup / 0.13 / SW.recover) × kit.
function Melee.applyKnightRiposteSwing(s: { vigor: number, quick: number, wind: number, strike: number, recover: number, last: number, combo: { steps: { any } } }, haste: number?, light: number?, K: any)
	local pace = (0.6 + 0.4 * s.vigor) * (haste or 1)
	local MS = (Numbers :: any).meleeSwing or { windup = 0.16, strike = 0.13, recover = 0.22 }
	s.wind = (MS.windup / pace) * s.quick * (light or 1) * (K.wind or 0.52)
	s.strike = (MS.strike / math.sqrt(pace)) * (K.strike or 1.15)
	s.recover = (MS.recover / pace) * (K.recover or 0.4)
	s.last = #s.combo.steps
end

-- Web js/03-party.js subclassProfile + classes.*.meleeDamage / meleeSpeed.
function Melee.statsOf(m: Body): { meleeDamage: number, meleeSpeed: number }
	local by = (Numbers :: any).meleeClass or {}
	local sub = (m :: any).subclass
	if type(sub) == "string" and type(by[sub]) == "table" then
		return by[sub]
	end
	local cls = Gear.classOf(m)
	if type(by[cls]) == "table" then
		return by[cls]
	end
	return { meleeDamage = (Numbers.knight :: any).meleeDamage or 0.7, meleeSpeed = (Numbers.knight :: any).meleeSpeed or 0.9 }
end

-- Web meleeStyle (js/07-melee.js): first style whose shapes include the weapon and twoHanded matches.
function Melee.styleOf(it: { shape: string?, twoHanded: boolean? }?): any?
	local styles = (Numbers :: any).meleeStyles
	if type(styles) ~= "table" or not it or type(it.shape) ~= "string" then
		return nil
	end
	local two = Gear.twoHanded(it)
	for i = 1, #styles do
		local s = styles[i]
		if type(s) == "table" and type(s.shapes) == "table" then
			local ok = false
			for _, sh in s.shapes do
				if sh == it.shape then
					ok = true
					break
				end
			end
			if ok and (s.twoHanded == nil or s.twoHanded == two) then
				return s
			end
		end
	end
	return nil
end

-- Web comboOf / startSwing + applyStep: clocks and damage from the equipped weapon, not the parent kit's film.
function Melee.comboOf(m: Body): any?
	local it = Gear.item(Gear.weaponOf(m))
	local style = Melee.styleOf(it)
	if not it or not style or type(style.steps) ~= "table" or #style.steps == 0 then
		return nil
	end
	local st = Melee.statsOf(m)
	local MS = (Numbers :: any).meleeSwing or { windup = 0.16, strike = 0.13, recover = 0.22 }
	local firstWind = if type(MS.firstStrikeWind) == "number" then MS.firstStrikeWind else 0.65
	local v = 1
	local sp = (st.meleeSpeed or 1) * (it.speed or 1) * (0.6 + 0.4 * v)
	if sp <= 0 then
		return nil
	end
	local steps = {}
	for n, S in style.steps do
		local wind = (MS.windup / sp) * (S.wind or 1)
		if n == 1 and firstWind then
			wind *= firstWind
		end
		local reach = (it.reach or 1) * (S.reach or 1)
		if S.dir == "thrust" then
			reach *= 1.2
		end
		table.insert(steps, {
			wind = wind,
			strike = (MS.strike / math.sqrt(sp)) * (S.strike or 1),
			recover = (MS.recover / sp) * (S.recover or 1),
			damage = (it.damage or 0) * (st.meleeDamage or 1) * v * (S.damage or 1),
			reach = reach,
			arc = S.arc or 1.15,
			knockback = S.knockback or 3,
			land = S.land or 0,
			hitStop = S.hitStop or 0.04,
			maxTargets = S.maxTargets or 0,
			fullCleave = S.fullCleave or 1,
			forward = S.forward or 0,
			side = S.side or 0,
			thrust = S.dir == "thrust",
		})
	end
	return {
		reset = style.reset or 0.5,
		link = style.link or 0.1,
		assist = style.assist or 3,
		assistExtra = style.assistExtra or 1.1,
		assistGap = style.assistGap or 0.25,
		assistSpacing = style.assistSpacing or 0.85,
		steps = steps,
	}
end

return Melee
