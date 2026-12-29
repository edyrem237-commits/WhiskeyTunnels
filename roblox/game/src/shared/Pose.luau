--!strict
-- Which atlas picture a body or zombie shows. Names match tools/roblox-game.js; missing ones fall back so a panel never asks for a blank.
local Atlas = require("./data/Atlas")
local Move = require("./Move")
local Clothes = require("./Clothes")

local Pose = {}

-- Companion cuts are five cells. Knight has all five; missing cells still fall back to 0, 2, 3.
local function filmedCut(cell: number): number
	if cell <= 1 then
		return 0
	elseif cell >= 4 then
		return 3
	end
	return 2
end

local function has(name: string): boolean
	return Atlas.pics[name] ~= nil
end

function Pose.has(name: string): boolean
	return has(name)
end

function Pose.pick(names: { string }): string
	for _, name in names do
		if has(name) then
			return name
		end
	end
	return names[#names]
end

function Pose.facing(face: number): number
	return (face / (math.pi / 4) + 0.5) // 1 % 8
end

-- Stay on the last octant until the aim is clearly past the boundary, so a cut does not flicker between cells.
-- Strip visual-tier infix so mage_t3_ / ft2_ fall back to the T1 film.
function Pose.baseArt(art: string): string
	return (string.gsub(art, "t[2-5]_", ""))
end

function Pose.facingHeld(face: number, last: number?): number
	local d = Pose.facing(face)
	if last == nil then
		return d
	end
	local a = face / (math.pi / 4)
	local delta = (a - last + 4) % 8 - 4
	if math.abs(delta) < 0.65 then
		return last
	end
	return d
end

function Pose.prefix(className: string?): string
	if className == nil or className == "" or className == "knight" then
		return ""
	end
	local wears = Clothes.wear(className)
	if wears == "knight" or wears == "" then
		return ""
	end
	-- Carpenter uses its own film when those pictures exist; otherwise the engineer film.
	if wears == "carpenter" then
		if has("carpenter_idle_0") then
			return "carpenter_"
		end
		wears = "engineer"
	end
	return wears .. "_"
end

export type Party = {
	art: string,
	face: number,
	down: boolean,
	dead: boolean,
	hurt: boolean,
	help: number?, -- 0..1 while a friend is lifting them
	swingN: number,
	swingCell: number,
	blocking: boolean,
	casting: boolean,
	sprinting: boolean,
	crouching: boolean?,
	sliding: boolean?,
	moving: boolean,
	stride: number,
	clock: number,
	playerCut: boolean, -- full five pictures of a cut; companions have three
	lastFacing: number?,
}

function Pose.party(s: Party): string
	local d = Pose.facingHeld(s.face, s.lastFacing)
	s.lastFacing = d
	local p = s.art
	local p0 = Pose.baseArt(p)
	local idle = `{p}idle_{d}`
	local idle0 = `{p0}idle_{d}`
	if s.dead then
		return Pose.pick({ `{p}down_{d}`, `{p0}down_{d}`, idle, idle0, "idle_0" })
	end
	if s.down then
		if (s.help or 0) > 0 then
			local g = if s.help :: number > 0.5 then 1 else 0
			return Pose.pick({ `{p}getup{g}_{d}`, `{p0}getup{g}_{d}`, `{p}down_{d}`, `{p0}down_{d}`, idle, idle0, "idle_0" })
		end
		return Pose.pick({ `{p}down_{d}`, `{p0}down_{d}`, idle, idle0, "idle_0" })
	end
	-- A cut keeps its pictures; web hurt is a face/flash overlay, not a replacement body (js/24-characters.js).
	if s.swingN > 0 then
		local n = s.swingN - 1
		local cell = s.swingCell
		return Pose.pick({
			`{p}cut{n}{cell}_{d}`,
			`{p0}cut{n}{cell}_{d}`,
			`{p}cut{n}{filmedCut(cell)}_{d}`,
			`{p0}cut{n}{filmedCut(cell)}_{d}`,
			`{p}cut{n}0_{d}`,
			`{p0}cut{n}0_{d}`,
			idle,
			idle0,
		})
	end
	-- Hurt tints the current pose on the client; do not swap the body for hurt_.
	if s.casting then
		local breath = Move.idleCell(s.clock)
		return Pose.pick({ `{p}cast{breath % 2}_{d}`, `{p0}cast{breath % 2}_{d}`, `{p}block_{d}`, `{p0}block_{d}`, idle, idle0 })
	end
	if s.blocking then
		return Pose.pick({ `{p}block_{d}`, `{p0}block_{d}`, idle, idle0 })
	end
	if s.sliding then
		local cell = Move.walkCell(s.stride)
		return Pose.pick({
			`{p}slide_{d}`,
			`{p0}slide_{d}`,
			`{p}crouch{cell}_{d}`,
			`{p0}crouch{cell}_{d}`,
			`{p}crouch_{d}`,
			`{p0}crouch_{d}`,
			`{p}walk{cell}_{d}`,
			`{p0}walk{cell}_{d}`,
			idle,
			idle0,
		})
	end
	if s.crouching then
		local cell = Move.walkCell(s.stride)
		if s.moving then
			return Pose.pick({ `{p}crouch{cell}_{d}`, `{p0}crouch{cell}_{d}`, `{p}crouch_{d}`, `{p0}crouch_{d}`, `{p}walk{cell}_{d}`, `{p0}walk{cell}_{d}`, idle, idle0 })
		end
		local breath = Move.idleCell(s.clock)
		return Pose.pick({
			`{p}crouchidle{breath}_{d}`,
			`{p0}crouchidle{breath}_{d}`,
			`{p}crouch_{d}`,
			`{p0}crouch_{d}`,
			`{p}crouch0_{d}`,
			`{p0}crouch0_{d}`,
			idle,
			idle0,
		})
	end
	if s.moving then
		local cell = Move.walkCell(s.stride)
		if s.sprinting then
			return Pose.pick({ `{p}run{cell}_{d}`, `{p0}run{cell}_{d}`, `{p}walk{cell}_{d}`, `{p0}walk{cell}_{d}`, idle, idle0 })
		end
		return Pose.pick({ `{p}walk{cell}_{d}`, `{p0}walk{cell}_{d}`, idle, idle0 })
	end
	local breath = Move.idleCell(s.clock)
	return Pose.pick({ `{p}idle{breath}_{d}`, `{p0}idle{breath}_{d}`, idle, idle0 })
end

export type Zombie = {
	look: number,
	face: number,
	state: number, -- 0 chase, 1 wind, 2 strike, 3 hurt
	walked: number,
	falling: boolean,
	fallAge: number?,
	flip: number?,
	back: number?,
}

function Pose.zombie(z: Zombie): string
	local c, s = math.cos(z.face), math.sin(z.face)
	local across, down = c - s, c + s
	-- js/59-foeart.js: keep the last side near a boundary so a walk along it does not flicker.
	local lastFlip = z.flip or 0
	local lastBack = z.back or 0
	local flip = if across < (if lastFlip > 0 then 0.15 else -0.15) then 1 else 0
	local back = if down < (if lastBack > 0 then 0.05 else -0.25) then 1 else 0
	z.flip, z.back = flip, back
	local base = `foe{z.look}_{back}{flip}_`
	if z.falling then
		-- Web CLAWS.fall has 5 poses (n 0–4). Atlas k 7/8/9 are even cells; odd cells are `_f1` `_f3`.
		local n = math.clamp(((z.fallAge or 0) * 5) // 1, 0, 4)
		if n % 2 == 1 then
			return Pose.pick({ `{base}f{n}`, `{base}{7 + n // 2}`, `{base}6`, `{base}0` })
		end
		return Pose.pick({ `{base}{7 + n // 2}`, `{base}6`, `{base}0` })
	end
	if z.state ~= 0 then
		local cell = z.state + 3
		return Pose.pick({ `{base}{cell}`, `{base}0` })
	end
	local phase = Pose.zombieWalkCell(z.walked)
	-- Even phases stay on filmed k 0,1,2,3 (walk 0,2,4,6). Odds are additive `_w{n}`.
	if phase % 2 == 1 then
		return Pose.pick({ `{base}w{phase}`, `{base}{phase // 2}`, `{base}0` })
	end
	return Pose.pick({ `{base}{phase // 2}`, `{base}0` })
end

-- js/59-foeart.js: s.walk += moved * 2.7 / L.size / 2, L.size 0.45 for zombies.
function Pose.zombieWalk(walked: number, moved: number, size: number?): number
	local s = size or 0.45
	if moved > 0.0008 and moved < 1 then
		return walked + moved * 2.7 / s / 2
	end
	return walked
end

-- Web WALK=8. Atlas has even cells at k 0..3 and odd cells as `_w1` `_w3` `_w5` `_w7`.
function Pose.zombieWalkCell(walked: number): number
	return math.floor(walked * 8) % 8
end

function Pose.classes(): { string }
	return { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard" }
end

return Pose
