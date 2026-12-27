--!strict
-- Knight crossbow: click fires at once. RMB raises aim (js/27-crossbow.js). Auto-reload while held until the gesture film.
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

-- Seconds to span, from data/defaults.json loot items. Faster crouched (dt / crouch.musketReload).
local RELOAD: { [string]: number } = {
	crossbow = 2.6,
	knight_steel_crossbow = 2.5,
	knight_siege_crossbow = 2.45,
	knight_arbalest = 2.35,
	knight_mythril_arbalest = 2.2,
}
local SPIKE = 0.7 -- Knight level-5 reload
local HIP = (17 * math.pi) / 180 -- CROSSBOW_HIP_SPREAD_DEG
local TIGHT = (2.5 * math.pi) / 180
local AIM_RAISE = 1.15 -- XB.aimRaise
local RANGE = 10
local SPEED = 40
local CROUCH = ((Numbers :: any).crouch and (Numbers :: any).crouch.musketReload) or 0.8

local Crossbow = {}

function Crossbow.held(m: { weapon: string?, mind: any? }): boolean
	return Gear.shape(m) == "crossbow"
end

function Crossbow.reloadSeconds(weaponId: string, level: number): number
	local t = RELOAD[weaponId] or 2.6
	if level >= (Numbers.levels.spike or 5) then
		t *= SPIKE
	end
	return t
end

function Crossbow.range(): number
	return RANGE
end

function Crossbow.speed(): number
	return SPEED
end

-- Hip fire is wide; holding RMB tightens to 2.5° over aimRaise seconds (js/27-crossbow.js).
function Crossbow.spread(aimTime: number?): number
	if aimTime == nil then
		return HIP
	end
	local t = math.clamp(aimTime / AIM_RAISE, 0, 1)
	return HIP - (HIP - TIGHT) * t
end

function Crossbow.maxTargets(weaponId: string): number
	local it = Gear.item(weaponId)
	local tier = if it then it.tier else 1
	return if tier >= 7 then 3 else 2
end

function Crossbow.damage(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it then it.damage else 46
end

-- Seconds to subtract this frame. Pauses while sprinting or stunned; quicker crouched.
function Crossbow.tick(left: number, dt: number, crouch: boolean, sprinting: boolean, stunned: boolean): number
	if left <= 0 then
		return 0
	end
	if stunned or sprinting then
		return left
	end
	local step = if crouch then dt / CROUCH else dt
	return math.max(0, left - step)
end

function Crossbow.share(left: number, weaponId: string, level: number): number
	local full = Crossbow.reloadSeconds(weaponId, level)
	if full <= 0 then
		return 1
	end
	return math.clamp(1 - left / full, 0, 1)
end

return Crossbow
