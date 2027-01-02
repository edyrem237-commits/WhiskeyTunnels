--!strict
--!native
--!optimize 2
-- Dark slabs on unexplored and dim explored tiles, merged into horizontal strips so a 37×47
-- window is tens of Parts, not one per tile. Fully visible tiles get no overlay.
-- Lighting.Fog* stays behind the camera (Look.haze); it is not this FoW.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Pool = require(Shared.Pool)
local Vision = require(Shared.Vision)

local TILE, STEP = Config.tile, Config.step

type Cover = { part: BasePart, t: number, w: number, seen: number, at: Vector3 }

local folder: Folder? = nil
local placed: { [number]: Cover } = {}
local turn = 0
local lastCount = 0
local moved: { BasePart } = {}
local frames: { CFrame } = {}

local Fog = {}

local function folderOf(): Folder
	if folder and folder.Parent then
		return folder
	end
	local f = Instance.new("Folder")
	f.Name = "FogCover"
	f.Parent = workspace
	folder = f
	return f
end

local pool = Pool.new(function(): BasePart
	local p = Instance.new("Part")
	p.Name = "Fog"
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.SmoothPlastic
	p.Color = Color3.fromRGB(4, 6, 16)
	p.Size = Vector3.new(TILE, 0.16, TILE)
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	return p
end)

local function take(): BasePart
	local p = pool.take()
	p.Parent = folderOf()
	return p
end

local function give(p: BasePart)
	p.CFrame = CFrame.new(0, -500, 0)
	pool.give(p)
end

local function keyOf(x: number, y: number): number
	return y * 4096 + x
end

function Fog.lastCount(): number
	return lastCount
end

function Fog.fill(n: number)
	local got = table.create(n)
	for i = 1, n do
		got[i] = take()
	end
	for i = n, 1, -1 do
		give(got[i])
	end
end

function Fog.frame(spotX: number, spotY: number, dim: number, nightTint: number)
	turn += 1
	table.clear(moved)
	table.clear(frames)
	local strips = Vision.strips(spotX, spotY, dim, nightTint)
	lastCount = #strips
	for _, s in strips do
		local i = keyOf(s.x, s.y)
		local had = placed[i]
		local h = s.h * STEP + 0.12
		local at = Vector3.new((s.x + s.w * 0.5) * TILE, h, (s.y + 0.5) * TILE)
		if not had then
			local part = take()
			part.Size = Vector3.new(s.w * TILE, 0.16, TILE)
			table.insert(moved, part)
			table.insert(frames, CFrame.new(at))
			part.Transparency = s.t
			placed[i] = { part = part, t = s.t, w = s.w, seen = turn, at = at }
		else
			had.seen = turn
			if had.w ~= s.w then
				had.part.Size = Vector3.new(s.w * TILE, 0.16, TILE)
				had.w = s.w
			end
			local d = at - had.at
			if d:Dot(d) > 0.0025 then
				table.insert(moved, had.part)
				table.insert(frames, CFrame.new(at))
				had.at = at
			end
			if math.abs(had.t - s.t) > 0.02 then
				had.part.Transparency = s.t
				had.t = s.t
			end
		end
	end
	for i, had in placed do
		if had.seen ~= turn then
			give(had.part)
			placed[i] = nil
		end
	end
	if #moved > 0 then
		workspace:BulkMoveTo(moved, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

function Fog.clear()
	for i, had in placed do
		give(had.part)
		placed[i] = nil
	end
	-- The folder takes its parts with it, and a destroyed part cannot be parented again.
	pool.clear()
	if folder then
		folder:Destroy()
		folder = nil
	end
end

return Fog
