--!strict
-- Knight crossbow: click fires at once. RMB raises aim. Player reload is the pull-and-bolt
-- gesture from js/27-crossbow.js; AI companions keep the timer.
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
local SEAT_DIST = 38
local PULL_DAMP = 0.84
local DOWN_FRAC = 0.88

export type Load = {
	stage: string,
	progress: number,
	pullVel: number,
	active: boolean,
	latched: boolean,
	boltHeld: boolean,
	boltSeat: number,
	boltIdx: number,
	boltX: number,
	boltY: number,
	qHover: number,
	tick: number,
	done: boolean,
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
	quiverX: number,
	quiverY: number,
	quiverW: number,
	quiverH: number,
	bolts: { { number } },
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

function Crossbow.newLoad(latched: boolean?): Load
	local on = latched == true
	return {
		stage = if on then "bolt" else "pull",
		progress = if on then 1 else 0,
		pullVel = 0,
		active = false,
		latched = on,
		boltHeld = false,
		boltSeat = 0,
		boltIdx = 0,
		boltX = 0,
		boltY = 0,
		qHover = 0,
		tick = 0,
		done = false,
	}
end

function Crossbow.gestureScale(level: number, crouch: boolean): number
	local base = if level >= (Numbers.levels.spike or 5) then 1 / SPIKE else 1
	return base * (if crouch then 1 / CROUCH else 1)
end

function Crossbow.widget(vw: number, vh: number): Layout
	local pw, ph = 304, 200
	local x0 = math.round(vw / 2 - pw / 2)
	local y0 = math.round(math.clamp(vh * 0.5 - ph / 2, 72, vh - ph - 48))
	local cx, cy = x0 + 118, y0 + 104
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
		quiverX = x0 + 216,
		quiverY = y0 + 58,
		quiverW = 68,
		quiverH = 96,
		bolts = {
			{ x0 + 230, y0 + 72 },
			{ x0 + 248, y0 + 84 },
			{ x0 + 236, y0 + 100 },
			{ x0 + 254, y0 + 112 },
			{ x0 + 242, y0 + 128 },
		},
	}
end

function Crossbow.quiverHit(L: Layout, sx: number, sy: number): number
	for i, b in L.bolts do
		if math.sqrt((sx - b[1]) ^ 2 + (sy - b[2]) ^ 2) < 16 then
			return i
		end
	end
	if sx >= L.quiverX and sx <= L.quiverX + L.quiverW and sy >= L.quiverY and sy <= L.quiverY + L.quiverH then
		return 3
	end
	return 0
end

function Crossbow.drawAmount(ld: Load): number
	if ld.stage == "bolt" then
		local frac = 0
		if ld.boltHeld or ld.boltSeat > 0 then
			frac = if ld.boltHeld and ld.boltSeat < 0.05 then 0.12 else 0.12 + 0.88 * math.clamp(ld.boltSeat, 0, 1)
		end
		return math.clamp(0.92 + 0.08 * frac, 0.92, 1)
	end
	return math.clamp(ld.progress, 0, 0.95)
end

local function latch(ld: Load)
	if ld.latched then
		return
	end
	ld.latched = true
	ld.stage = "bolt"
	ld.progress = 1
	ld.pullVel = 0
	ld.boltSeat = 0
	ld.boltHeld = false
	ld.qHover = 0
end

function Crossbow.pull(ld: Load, dx: number, dy: number, scale: number): boolean
	if ld.stage ~= "pull" or ld.latched then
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
	if ld.progress >= 1 then
		latch(ld)
		return true
	end
	return false
end

function Crossbow.pickBolt(ld: Load, idx: number, x: number, y: number)
	if ld.stage ~= "bolt" or ld.boltHeld then
		return
	end
	ld.boltHeld = true
	ld.boltIdx = idx
	ld.boltX = x
	ld.boltY = y
	ld.qHover = 0
end

function Crossbow.dragBolt(ld: Load, x: number, y: number, dx: number, dy: number, scale: number, L: Layout): boolean
	if ld.stage ~= "bolt" then
		return false
	end
	if not ld.boltHeld then
		if dy > 0.4 then
			local b = L.bolts[3]
			Crossbow.pickBolt(ld, 3, b[1], b[2])
		else
			return false
		end
	end
	if math.sqrt(dx * dx + dy * dy) > 0.2 or dy > 0 then
		ld.boltX = x
		ld.boltY = y
		local inRail = ld.boltX >= L.railX - 8
			and ld.boltX <= L.railX + L.railW + 8
			and ld.boltY >= L.railY - 12
			and ld.boltY <= L.railY + L.railH + 16
		if inRail then
			local push = math.max(0, ld.boltY - L.railY + dy * scale * 0.15)
			ld.boltSeat = math.max(ld.boltSeat, math.clamp(push / SEAT_DIST, 0, 1))
		elseif dy > 0.35 then
			ld.boltSeat += (dy * scale) / (SEAT_DIST * 6)
		end
		if ld.boltSeat >= 1 then
			ld.done = true
			return true
		end
	end
	return false
end

function Crossbow.boltFromPointer(ld: Load, sx: number, sy: number, L: Layout): boolean
	if not ld.active or ld.stage ~= "bolt" or not ld.boltHeld then
		return false
	end
	ld.boltX = sx
	ld.boltY = sy
	local inRail = ld.boltX >= L.railX - 6
		and ld.boltX <= L.railX + L.railW + 6
		and ld.boltY >= L.railY - 4
		and ld.boltY <= L.railY + L.railH + 10
	if inRail then
		ld.boltSeat = math.max(ld.boltSeat, math.clamp((ld.boltY - L.railY) / SEAT_DIST, 0, 1))
		if ld.boltSeat >= 1 then
			ld.done = true
			return true
		end
	end
	return false
end

function Crossbow.hover(ld: Load, dt: number, sx: number, sy: number, L: Layout)
	if not ld.active or ld.stage ~= "bolt" or ld.boltHeld then
		return
	end
	local idx = Crossbow.quiverHit(L, sx, sy)
	if idx > 0 then
		ld.qHover += dt
		if ld.qHover > 0.12 then
			Crossbow.pickBolt(ld, idx, sx, sy)
		end
	else
		ld.qHover = 0
	end
end

function Crossbow.exit(ld: Load, snap: boolean)
	ld.active = false
	if snap and ld.stage == "pull" and not ld.latched then
		ld.progress = 0
		ld.pullVel = 0
	elseif ld.latched and ld.stage == "pull" then
		ld.stage = "bolt"
		ld.progress = 1
	end
end

function Crossbow.gesture(ld: Load, dx: number, dy: number, scale: number, sx: number, sy: number, L: Layout): boolean
	if ld.stage == "pull" and not ld.latched then
		Crossbow.pull(ld, dx, dy, scale)
		return false
	end
	if ld.stage == "bolt" then
		if Crossbow.dragBolt(ld, sx, sy, dx, dy, scale, L) then
			return true
		end
		return Crossbow.boltFromPointer(ld, sx, sy, L)
	end
	return false
end

function Crossbow.reloadLeft(ld: Load, full: number): number
	if ld.done then
		return 0
	end
	if ld.latched or ld.stage == "bolt" then
		local frac = if ld.boltHeld or ld.boltSeat > 0 then math.clamp(ld.boltSeat, 0, 1) else 0
		return full * (1 - frac) * 0.18
	end
	return full * (1 - math.clamp(ld.progress, 0, 1))
end

return Crossbow
