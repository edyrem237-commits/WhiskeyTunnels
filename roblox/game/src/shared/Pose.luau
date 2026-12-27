--!strict
-- Which atlas picture a body or zombie shows. Names match tools/roblox-game.js; missing ones fall back so a panel never asks for a blank.
local Atlas = require("./data/Atlas")
local Move = require("./Move")

local Pose = {}

local FEWER = { [0] = 0, 2, 2, 3, 3 }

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
	return className .. "_"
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
	local idle = `{p}idle_{d}`
	if s.dead then
		return Pose.pick({ `{p}down_{d}`, idle, "idle_0" })
	end
	if s.down then
		if (s.help or 0) > 0 then
			local g = if s.help :: number > 0.5 then 1 else 0
			return Pose.pick({ `{p}getup{g}_{d}`, `{p}down_{d}`, idle, "idle_0" })
		end
		return Pose.pick({ `{p}down_{d}`, idle, "idle_0" })
	end
	-- A cut keeps its pictures; web hurt is a face/flash overlay, not a replacement body (js/24-characters.js).
	if s.swingN > 0 then
		local cell = s.swingCell
		if not s.playerCut then
			cell = FEWER[cell] or cell
		end
		local cut = `{p}cut{s.swingN - 1}{cell}_{d}`
		return Pose.pick({ cut, `{p}cut{s.swingN - 1}0_{d}`, idle })
	end
	if s.hurt then
		return Pose.pick({ `{p}hurt_{d}`, idle })
	end
	if s.casting then
		local breath = Move.idleCell(s.clock)
		return Pose.pick({ `{p}cast{breath % 2}_{d}`, `{p}block_{d}`, idle })
	end
	if s.blocking then
		return Pose.pick({ `{p}block_{d}`, idle })
	end
	if s.sliding then
		local cell = Move.walkCell(s.stride)
		return Pose.pick({ `{p}slide_{d}`, `{p}crouch{cell}_{d}`, `{p}crouch_{d}`, `{p}walk{cell}_{d}`, idle })
	end
	if s.crouching then
		local cell = Move.walkCell(s.stride)
		if s.moving then
			return Pose.pick({ `{p}crouch{cell}_{d}`, `{p}crouch_{d}`, `{p}walk{cell}_{d}`, idle })
		end
		local breath = Move.idleCell(s.clock)
		return Pose.pick({ `{p}crouchidle{breath}_{d}`, `{p}crouch_{d}`, `{p}crouch0_{d}`, idle })
	end
	if s.moving then
		local cell = Move.walkCell(s.stride)
		if s.sprinting then
			return Pose.pick({ `{p}run{cell}_{d}`, `{p}walk{cell}_{d}`, idle })
		end
		return Pose.pick({ `{p}walk{cell}_{d}`, idle })
	end
	local breath = Move.idleCell(s.clock)
	return Pose.pick({ `{p}idle{breath}_{d}`, idle })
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
		local n = math.clamp(((z.fallAge or 0) * 4) // 1, 0, 2)
		return Pose.pick({ `{base}{7 + n}`, `{base}6`, `{base}0` })
	end
	local cell = if z.state == 0 then z.walked // 1 % 4 else z.state + 3
	return Pose.pick({ `{base}{cell}`, `{base}0` })
end

function Pose.classes(): { string }
	return { "knight", "mage", "cleric", "barbarian" }
end

return Pose
