--!strict
-- Flintlock musket (js/27-musket.js). Loaded by default; fire empties it; R/G step the reload.
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

local ML = ((Numbers :: any).musketLoad) or {
	cockTime = 0.35,
	panTime = 0.55,
	barrelTime = 0.4,
	ramTime = 0.45,
	fullCockTime = 0.3,
	transition = 0.12,
	baseReload = 2.4,
	panTolerance = 0.12,
	stepStamina = 2,
	opening = 1.35,
}
local CROUCH = ((Numbers :: any).crouch and (Numbers :: any).crouch.musketReload) or 0.8

local STEPS = {
	{ id = "cock", time = ML.cockTime, gap = true },
	{ id = "pan", time = ML.panTime, gap = true },
	{ id = "powder", time = ML.barrelTime, gap = false },
	{ id = "ram", time = ML.ramTime, gap = true },
	{ id = "full", time = ML.fullCockTime, gap = false },
}

export type Load = {
	step: number,
	act: string,
	t: number,
	dur: number,
	gap: number,
	pan: number,
	charge: string,
	foul: string,
}

local Musket = {}

function Musket.held(m: { weapon: string?, mind: any? }): boolean
	return Gear.shape(m) == "musket"
end

function Musket.newLoad(): Load
	return { step = 0, act = "", t = 0, dur = 0, gap = 0, pan = 0, charge = "ok", foul = "" }
end

function Musket.loaded(m: { weapon: string?, mind: any?, loads: any? }): boolean
	if not Musket.held(m) then
		return false
	end
	local loads = m.loads
	if not loads then
		return true
	end
	return loads[Gear.weaponOf(m)] == nil
end

function Musket.range(): number
	return 16
end

function Musket.speed(): number
	return 28
end

-- js/07-combat.js: extra targets beyond the first, capped by musketLoad.maxTargets (the ranger spike included).
function Musket.pierce(m: { weapon: string?, mind: any?, level: number? }): number
	local it = Gear.item(Gear.weaponOf(m)) :: any
	local spike = if Gear.classOf(m :: any) == "ranger" and (m.level or 1) >= Numbers.levels.spike then 1 else 0
	local cap = (Numbers :: any).musketLoad.maxTargets
	return math.min(((it and it.maxTargets) or 1) - 1 + spike, cap - 1)
end

function Musket.damage(m: { weapon: string?, mind: any?, stats: { damage: number } }): number
	local it = Gear.item(Gear.weaponOf(m))
	local base = if it then it.damage else 28
	return base * (1 + m.stats.damage)
end

function Musket.opening(): number
	return ML.opening or 1.35
end

function Musket.spread(crouch: boolean): number
	return if crouch then 10 * math.pi / 180 else 18 * math.pi / 180
end

function Musket.autoReload(m: { level: number, crouch: boolean? }): number
	local scale = if m.crouch then CROUCH else 1
	if m.level >= (Numbers.levels.spike or 5) then
		scale *= 0.6
	end
	return ML.baseReload * scale
end

local function scaleOf(m: { level: number, crouch: boolean? }): number
	return Musket.autoReload(m) / ML.baseReload
end

function Musket.beginStep(ld: Load, m: { level: number, crouch: boolean?, stamina: number, maxStamina: number }): string
	if ld.step >= #STEPS then
		return "loaded"
	end
	local s = STEPS[ld.step + 1]
	ld.act = s.id
	ld.dur = s.time * scaleOf(m)
	ld.t = ld.dur
	if s.id == "pan" then
		ld.pan = 0
	end
	m.stamina = math.max(0, m.stamina - (ML.stepStamina or 2))
	return s.id
end

function Musket.finishStep(ld: Load, m: { level: number, crouch: boolean? }): boolean
	local s = STEPS[ld.step + 1]
	ld.act = ""
	ld.step += 1
	if s.gap then
		ld.gap = (ML.transition or 0.12) * scaleOf(m)
	end
	return ld.step >= #STEPS and ld.charge == "ok"
end

function Musket.snapPan(ld: Load, m: { level: number, crouch: boolean? }): string
	local tol = (ML.panTolerance or 0.12) * (if m.crouch then 1.4 else 1)
	ld.charge = if ld.pan < (ML.panTime or 0.55) - tol then "low" elseif ld.pan > (ML.panTime or 0.55) + tol then "high" else "ok"
	Musket.finishStep(ld, m)
	return ld.charge
end

-- R (reloadA) odd steps, G (reloadB) even. Returns a HUD tag.
function Musket.key(ld: Load, which: string, m: { level: number, crouch: boolean?, stamina: number, maxStamina: number }): string
	if ld.gap > 0 or ld.act ~= "" then
		return "busy"
	end
	local s = STEPS[ld.step + 1]
	if not s then
		return "loaded"
	end
	local want = if s.id == "pan" or s.id == "ram" then "B" else "A"
	if which ~= want then
		return "wrong"
	end
	return Musket.beginStep(ld, m)
end

function Musket.dump(ld: Load)
	ld.step, ld.act, ld.t, ld.dur, ld.gap, ld.pan, ld.charge, ld.foul = 0, "", 0, 0, 0, 0, "ok", ""
end

function Musket.step(ld: Load, dt: number, pouring: boolean): string?
	if ld.gap > 0 then
		ld.gap = math.max(0, ld.gap - dt)
		return nil
	end
	if ld.act == "" then
		return nil
	end
	if ld.act == "pan" then
		if pouring then
			ld.pan += dt
			return nil
		end
		return "snap"
	end
	ld.t -= dt
	if ld.t <= 0 then
		return "done"
	end
	return nil
end

return Musket
