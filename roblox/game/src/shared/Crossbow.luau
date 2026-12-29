--!strict
-- Knight crossbow: click fires at once. RMB raises aim. Player reload is the drawstring
-- pull from js/27-crossbow.js (main `cd67459`); latching the string finishes the load.
-- AI companions keep the timer.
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
local PULL_WORK = 118
local PULL_DAMP = 0.84
local DOWN_FRAC = 0.88

export type Load = {
	progress: number,
	pullVel: number,
	active: boolean,
	tick: number,
}

export type Layout = {
	x0: number,
	y0: number,
	pw: number,
	ph: number,
	cx: number,
	cy: number,
	prodW: number,
	stockL: number,
	railX: number,
	railY: number,
	railW: number,
	railH: number,
	latchY: number,
}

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
-- Crouching multiplies that time by crouch.spread (0.7), so the cone settles faster.
function Crossbow.spread(aimTime: number?, crouch: boolean?): number
	if aimTime == nil then
		return HIP
	end
	local rate = 1
	if crouch == true then
		local c = (Numbers :: any).crouch
		rate = if c and type(c.spread) == "number" then c.spread else 0.7
	end
	local t = math.clamp(aimTime / (AIM_RAISE * rate), 0, 1)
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

function Crossbow.newLoad(): Load
	return {
		progress = 0,
		pullVel = 0,
		active = false,
		tick = 0,
	}
end

function Crossbow.gestureScale(level: number, crouch: boolean): number
	local base = if level >= (Numbers.levels.spike or 5) then 1 / SPIKE else 1
	return base * (if crouch then 1 / CROUCH else 1)
end

function Crossbow.widget(vw: number, vh: number): Layout
	local pw, ph = 220, 200
	local x0 = math.round(vw / 2 - pw / 2)
	local y0 = math.round(math.clamp(vh * 0.5 - ph / 2, 72, vh - ph - 48))
	local cx, cy = x0 + pw / 2, y0 + 104
	return {
		x0 = x0,
		y0 = y0,
		pw = pw,
		ph = ph,
		cx = cx,
		cy = cy,
		prodW = 86,
		stockL = 62,
		railX = cx - 10,
		railY = cy - 6,
		railW = 20,
		railH = 58,
		latchY = cy + 46,
	}
end

function Crossbow.drawAmount(ld: Load): number
	return math.clamp(ld.progress, 0, 0.95)
end

function Crossbow.pull(ld: Load, dx: number, dy: number, scale: number): boolean
	if ld.progress >= 1 then
		return false
	end
	local down = dy > 0.35
	local mostlyDown = math.abs(dx) < math.max(6, dy * 0.65)
	if down and mostlyDown then
		local tension = 1 + ld.progress * 3.2
		local want = (dy * scale * DOWN_FRAC) / (PULL_WORK * tension)
		ld.pullVel = ld.pullVel * PULL_DAMP + want * (1 - PULL_DAMP)
		ld.pullVel = math.min(ld.pullVel, 0.052 * scale)
		ld.progress = math.min(1, ld.progress + ld.pullVel)
	elseif not down then
		ld.pullVel *= 0.75
	end
	return ld.progress >= 1
end

function Crossbow.exit(ld: Load, snap: boolean)
	ld.active = false
	if snap and ld.progress < 1 then
		ld.progress = 0
		ld.pullVel = 0
	end
end

function Crossbow.gesture(ld: Load, dx: number, dy: number, scale: number): boolean
	return Crossbow.pull(ld, dx, dy, scale)
end

function Crossbow.reloadLeft(ld: Load, full: number): number
	return full * (1 - math.clamp(ld.progress, 0, 1))
end

return Crossbow
