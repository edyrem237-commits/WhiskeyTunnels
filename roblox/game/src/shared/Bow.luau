--!strict
-- Mount & Blade bow (js/07-combat.js BOW_DRAW / bowDrawMetrics). RMB draws, LMB looses.
local Gear = require("./Gear")

local FULL = 0.55
local SWEET_END = 1.8
local MAX_OVER = 4.0
local BASE_SPREAD = 16 * math.pi / 180
local SWEET_SPREAD = 1.8 * math.pi / 180
local MAX_SPREAD = 18 * math.pi / 180
local MAX_SWAY = 8 * math.pi / 180
local MIN_SPEED = 0.7
local RANGE = 10
local SPEED = 40
local HW, HH = 44, 22

export type Metrics = {
	t: number,
	spread: number,
	sway: number,
	power: number,
	phase: string,
	over: number,
}

local Bow = {}

function Bow.held(m: { weapon: string?, mind: any? }): boolean
	return Gear.shape(m) == "bow"
end

function Bow.range(): number
	return RANGE
end

function Bow.speed(): number
	return SPEED
end

-- Web screenBearing: iso screen angle from a world facing.
function Bow.screenBearing(face: number): number
	local x, y = math.cos(face), math.sin(face)
	return math.atan2((x + y) * HH, (x - y) * HW)
end

function Bow.metrics(t: number?, steady: number?): Metrics
	local dt = math.max(0, t or 0)
	local hold = if steady ~= nil then steady else 1
	local spread, power, sway, phase, over = BASE_SPREAD, 0.55, 0, "drawing", 0
	if dt <= FULL then
		local frac = dt / FULL
		spread = BASE_SPREAD - (BASE_SPREAD - SWEET_SPREAD) * frac
		power = 0.55 + 0.45 * frac
		phase = "drawing"
	elseif dt <= SWEET_END then
		spread = SWEET_SPREAD
		power = 1
		phase = "sweet"
	else
		over = math.clamp((dt - SWEET_END) / (MAX_OVER - SWEET_END), 0, 1)
		spread = SWEET_SPREAD + (MAX_SPREAD - SWEET_SPREAD) * over
		power = 1 - 0.12 * over
		sway = (math.sin(dt * 17) * 0.65 + math.cos(dt * 29) * 0.35) * over * MAX_SWAY
		phase = "overhold"
	end
	return {
		t = dt,
		spread = spread * hold,
		sway = sway * hold,
		power = power,
		phase = phase,
		over = over,
	}
end

function Bow.speedFrac(power: number): number
	return MIN_SPEED + (1 - MIN_SPEED) * math.clamp(power, 0, 1)
end

function Bow.damage(m: { weapon: string?, mind: any?, stats: { damage: number } }): number
	local it = Gear.item(Gear.weaponOf(m))
	local dmg = if it then it.damage else 18
	-- Web projectile dmg is w.damage * (1 + mul). damageScale is for melee vs the class start weapon.
	return dmg * (1 + (m.stats and m.stats.damage or 0))
end

function Bow.reloadOf(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it and (it :: any).reload then (it :: any).reload else 1
end

function Bow.maxTargets(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it and (it :: any).maxTargets then (it :: any).maxTargets else 1
end

function Bow.shotRange(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it and (it :: any).range then (it :: any).range else RANGE
end

function Bow.shotSpeed(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it and (it :: any).projectileSpeed then (it :: any).projectileSpeed else SPEED
end

return Bow
