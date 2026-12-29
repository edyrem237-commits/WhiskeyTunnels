--!strict
--!native
--!optimize 2
-- Enemy pose pick: js/59-foeart.js pick() / poseFor / WALK IDLE WIND STRIKE REC.
-- Web paints parts into a baked canvas and stamps one image. Roblox shows that filmed cell.
-- Do not invent in-between motion: n is web's count(k, n) on the same clocks.
-- Atlas only (not Pose): Pose.zombie calls FoePose.pic, so this file must not require Pose.
local Atlas = require("./data/Atlas")

local FoePose = {}

-- js/59-foeart.js
local WALK, IDLE, WIND, STRIKE, REC = 8, 4, 4, 3, 3
-- ownPace recover window (claws / bow / caster) in pick()
local CLAW_STRIKE, CLAW_REC, CLAW_WINDOW = 0.15, 0.25, 0.4
-- js/11-update.js melee e.anim for armed dungeon foes (no ownPace)
local ARMED_STRIKE, ARMED_REC_CAP, ARMED_REC_SHARE = 0.12, 0.35, 0.5
-- js/02-core.js DIRS — z.side 0..3
local DIRS = { "left", "right", "over", "thrust" }

-- Wave looks 0–4 are CLAWS. Dungeon bows / caster from Delve.looks / FOE_LOOKS.
local BOW: { [number]: boolean } = { [12] = true, [15] = true, [17] = true, [21] = true }

function FoePose.walkFrames(): number
	return WALK
end

function FoePose.idleFrames(): number
	return IDLE
end

function FoePose.windFrames(): number
	return WIND
end

function FoePose.strikeFrames(): number
	return STRIKE
end

function FoePose.recFrames(): number
	return REC
end

function FoePose.dirs(): { string }
	return DIRS
end

function FoePose.dirOf(side: number): string
	return DIRS[(math.clamp(side, 0, 3) :: number) + 1] or "over"
end

function FoePose.claws(look: number): boolean
	return look >= 0 and look <= 4
end

function FoePose.bow(look: number): boolean
	return BOW[look] == true
end

function FoePose.caster(look: number): boolean
	return look == 18
end

-- js/59-foeart.js ownPace = L.claws || L.bow || L.caster
function FoePose.ownPace(look: number): boolean
	return FoePose.claws(look) or FoePose.bow(look) or FoePose.caster(look)
end

-- js/59-foeart.js count = clamp(floor(k * n), 0, n - 1)
function FoePose.count(k: number, n: number): number
	if n <= 0 then
		return 0
	end
	return math.clamp(math.floor(k * n), 0, n - 1)
end

local function has(name: string): boolean
	return Atlas.pics[name] ~= nil
end

local function pick(names: { string }): string
	for _, name in names do
		if has(name) then
			return name
		end
	end
	return names[#names]
end

export type Action = { act: string, n: number, dir: string }

export type Sim = {
	look: number,
	state: string, -- chase / wind / recover / stun
	t: number,
	hurt: number,
	side: number,
	kind: { windup: number, recover: number },
}

-- Packet state 0 chase, 1 wind, 2 strike-or-rec, 3 hurt. n: wind 0–3; recover strike 0–2 then rec as 3–5.
export type Net = { state: number, n: number, side: number }

function FoePose.fromSim(z: Sim): Net
	local look, side = z.look, z.side
	if z.hurt > 0 and z.state ~= "wind" then
		return { state = 3, n = 0, side = side }
	end
	if z.state == "stun" then
		return { state = 3, n = 0, side = side }
	end
	if z.state == "wind" then
		local wind = math.max(1e-6, z.kind.windup)
		local elapsed = math.max(0, wind - z.t)
		return { state = 1, n = FoePose.count(elapsed / wind, WIND), side = side }
	end
	if z.state == "recover" then
		local rec = math.max(1e-6, z.kind.recover)
		local into = math.max(0, rec - z.t)
		if FoePose.ownPace(look) then
			if into < CLAW_WINDOW then
				if into < CLAW_STRIKE then
					return { state = 2, n = FoePose.count(into / CLAW_STRIKE, STRIKE), side = side }
				end
				return { state = 2, n = 3 + FoePose.count((into - CLAW_STRIKE) / CLAW_REC, REC), side = side }
			end
		else
			if into < ARMED_STRIKE then
				return { state = 2, n = FoePose.count(into / ARMED_STRIKE, STRIKE), side = side }
			end
			local recDur = math.min(ARMED_REC_CAP, rec * ARMED_REC_SHARE)
			if recDur > 0 and into < ARMED_STRIKE + recDur then
				return { state = 2, n = 3 + FoePose.count((into - ARMED_STRIKE) / recDur, REC), side = side }
			end
		end
	end
	return { state = 0, n = 0, side = side }
end

export type Draw = {
	look: number,
	face: number,
	state: number,
	n: number?,
	side: number?,
	walked: number,
	falling: boolean,
	fallAge: number?,
	flip: number?,
	back: number?,
	still: number?,
	clock: number?,
	blocking: boolean?,
}

function FoePose.action(z: Draw): Action
	local look = z.look
	local dir = if FoePose.ownPace(look) then "" else FoePose.dirOf(z.side or 0)
	if z.falling then
		local n = math.clamp(((z.fallAge or 0) * 5) // 1, 0, 4)
		return { act = "fall", n = n, dir = "" }
	end
	if z.state == 3 then
		return { act = "hurt", n = 0, dir = "" }
	end
	if z.state == 1 then
		return { act = "wind", n = math.clamp(z.n or 0, 0, WIND - 1), dir = dir }
	end
	if z.state == 2 then
		local n = z.n or 0
		if n < STRIKE then
			return { act = "strike", n = math.clamp(n, 0, STRIKE - 1), dir = dir }
		end
		return { act = "rec", n = math.clamp(n - STRIKE, 0, REC - 1), dir = dir }
	end
	if z.blocking == true and not FoePose.ownPace(look) then
		return { act = "block", n = 0, dir = "" }
	end
	-- nil still: walk (tests and old callers). Web still starts at 9 (idle) once the client tracks it.
	local still = z.still
	if still ~= nil and still >= 5 then
		local seed = look
		local clock = z.clock or 0
		return { act = "idle", n = math.floor(clock * 2 + seed) % IDLE, dir = "" }
	end
	return { act = "walk", n = math.floor(z.walked * WALK) % WALK, dir = "" }
end

local function baseOf(z: Draw): string
	local c, s = math.cos(z.face), math.sin(z.face)
	local across, down = c - s, c + s
	local lastFlip = z.flip or 0
	local lastBack = z.back or 0
	local flip = if across < (if lastFlip > 0 then 0.15 else -0.15) then 1 else 0
	local back = if down < (if lastBack > 0 then 0.05 else -0.25) then 1 else 0
	z.flip, z.back = flip, back
	return `foe{z.look}_{back}{flip}_`
end

local function dirTag(dir: string): string
	if dir == "" or dir == "over" then
		return ""
	end
	return dir
end

function FoePose.pic(z: Draw): string
	local a = FoePose.action(z)
	local base = baseOf(z)
	local d = dirTag(a.dir)
	local n = a.n
	if a.act == "fall" then
		if n % 2 == 1 then
			return pick({ `{base}fall{n}`, `{base}f{n}`, `{base}{7 + n // 2}`, `{base}6`, `{base}0` })
		end
		return pick({ `{base}fall{n}`, `{base}{7 + n // 2}`, `{base}6`, `{base}0` })
	end
	if a.act == "hurt" then
		return pick({ `{base}hurt0`, `{base}6`, `{base}0` })
	end
	if a.act == "wind" then
		return pick({ `{base}wind{n}{d}`, `{base}wind{n}`, `{base}4`, `{base}0` })
	end
	if a.act == "strike" then
		return pick({ `{base}strike{n}{d}`, `{base}strike{n}`, `{base}5`, `{base}0` })
	end
	if a.act == "rec" then
		return pick({ `{base}rec{n}{d}`, `{base}rec{n}`, `{base}5`, `{base}0` })
	end
	if a.act == "block" then
		return pick({ `{base}block0`, `{base}0` })
	end
	if a.act == "land" then
		return pick({ `{base}land0`, `{base}6`, `{base}0` })
	end
	if a.act == "idle" then
		return pick({ `{base}idle{n}`, `{base}0` })
	end
	-- walk: even k 0..3, odd additive _w{n} (already filmed). Prefer walk{n} if packed.
	if n % 2 == 1 then
		return pick({ `{base}walk{n}`, `{base}w{n}`, `{base}{n // 2}`, `{base}0` })
	end
	return pick({ `{base}walk{n}`, `{base}{n // 2}`, `{base}0` })
end

return FoePose
