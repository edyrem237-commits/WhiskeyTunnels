--!strict
-- Walk speed, isometric WASD, stride and bob: the same numbers as js/11-update.js and js/16-audio.js.
local Numbers = require("./data/Numbers")
local Classes = require("./data/Classes")
local Config = require("./Config")

local TILE = Config.tile
-- js/01-config.js: a tile is 88 px corner to corner, 44 wide and 22 tall on screen.
local HW, HH = 44, 22
-- js/16-audio.js AUD.stepDistance: tiles per footstep (one cycle is two steps).
local STEP = 1.15
-- js/19-hair.js BOB.height (px at ZS = 1). js/24-characters.js idle lift is 2 px.
local BOB_PX, IDLE_PX = 6, 2
local STUDS_PER_PIXEL = TILE * math.sqrt(2) / 88

local Move = {}
Move.stepDistance = STEP
Move.walkFrames = 6
Move.idleFrames = 4
Move.isoHW, Move.isoHH = HW, HH

export type Dir = { x: number, y: number }

function Move.classSpeed(className: string?, level: number): number
	if className == nil or className == "knight" or className == "" then
		return Numbers.knight.speed
	end
	local kit = (Numbers.companions.kits :: any)[className] or ((Classes :: any).kits and (Classes :: any).kits[className])
	if not kit or not kit.levels then
		return Numbers.knight.speed
	end
	local lv = math.clamp(math.floor(level), 1, #kit.levels)
	local row = kit.levels[lv]
	return if row and row.speed then row.speed else Numbers.knight.speed
end

export type PaceOpts = {
	speed: number,
	up: boolean,
	stunned: boolean,
	rooted: boolean,
	swinging: boolean,
	blocking: boolean,
	sprinting: boolean,
	crouching: boolean,
	sliding: boolean,
	slow: boolean,
	fury: boolean,
	water: boolean,
}

-- Tiles a second, matching updateMemberMove in js/11-update.js (walk / sprint / crouch / water / block).
function Move.tilesPerSecond(o: PaceOpts): number
	if not o.up or o.stunned or o.rooted then
		return 0
	end
	local sp = o.speed
	if o.swinging or o.blocking then
		sp *= 0.5
	elseif o.sprinting and not o.crouching and not o.sliding then
		sp *= Numbers.knight.sprint
	end
	local crouch = (Numbers :: any).crouch
	if o.crouching and not o.sliding and crouch then
		sp *= crouch.speed
	end
	if o.slow then
		sp *= 0.5
	end
	if o.fury then
		sp *= Numbers.intensity.burstSpeed
	end
	if o.water then
		sp *= Numbers.water
	end
	return sp
end

function Move.studsPerSecond(o: PaceOpts): number
	return Move.tilesPerSecond(o) * TILE
end

-- Screen WASD (ux right, uy down, as in inputDir) to a unit world vector. Roblox Z is the web game's Y.
function Move.isoDir(ux: number, uy: number): Dir?
	if ux == 0 and uy == 0 then
		return nil
	end
	local x = (ux / HW + uy / HH) / 2
	local y = (uy / HH - ux / HW) / 2
	local len = math.sqrt(x * x + y * y)
	if len < 1e-8 then
		return nil
	end
	return { x = x / len, y = y / len }
end

function Move.advance(x: number, y: number, dir: Dir, tiles: number, passable: (number, number, number, number) -> boolean): (number, number)
	local nx, ny = x + dir.x * tiles, y + dir.y * tiles
	if passable(x, y, nx, ny) then
		return nx, ny
	end
	if passable(x, y, nx, y) then
		return nx, y
	end
	if passable(x, y, x, ny) then
		return x, ny
	end
	return x, y
end

-- How far along the 6-frame walk (or run) sheet. `tiles` is distance actually covered.
function Move.walkCell(tiles: number): number
	local cycle = STEP * 2
	return (tiles / cycle * Move.walkFrames) // 1 % Move.walkFrames
end

function Move.idleCell(clock: number): number
	-- js/24-characters.js lift uses sin(t * 3); four pictures cover one breath.
	return (clock * 3 / (2 * math.pi) * Move.idleFrames) // 1 % Move.idleFrames
end

function Move.walkBob(phase: number, sprinting: boolean): number
	local gait = if sprinting then 1.22 else 1
	return math.sin(math.pi * phase) * BOB_PX * STUDS_PER_PIXEL * gait
end

function Move.idleBob(clock: number): number
	return math.sin(clock * 3) * IDLE_PX * STUDS_PER_PIXEL
end

function Move.stridePhase(tiles: number): number
	return (tiles % STEP) / STEP
end

-- HumanoidRootPart height above the soles, matching feetOf in the client.
function Move.rootLift(hipHeight: number, rootHeight: number, r15: boolean): number
	return if r15 then hipHeight + rootHeight / 2 else 3
end

-- Downed bodies in js/24-characters.js rotate by this, not a full quarter turn.
Move.downRoll = math.pi * 0.45

return Move
