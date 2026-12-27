--!strict
--!native
--!optimize 2
-- Dark slabs on unexplored and dim explored tiles. Fully visible tiles get no overlay, so the isometric
-- playfield stays clear. Lighting.Fog* stays behind the camera (Look.haze); it is not this FoW.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Vision = require(Shared.Vision)

local TILE, STEP = Config.tile, Config.step
local ROUND, DOWN, STRIP = 18, 10, 22
-- Skip the slab when the tile is almost fully lit (day vis = 1).
local CLEAR = 0.97

type Cover = { part: BasePart, t: number, seen: number }

local folder: Folder? = nil
local pool: { BasePart } = {}
local placed: { [number]: Cover } = {}
local turn = 0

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

local function take(): BasePart
	local p = table.remove(pool)
	if p then
		p.Parent = folderOf()
		return p
	end
	p = Instance.new("Part")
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
	p.Parent = folderOf()
	return p
end

local function give(p: BasePart)
	p.CFrame = CFrame.new(0, -500, 0)
	table.insert(pool, p)
end

function Fog.frame(spotX: number, spotY: number, dim: number, nightTint: number)
	local sx, sy = spotX // 1, spotY // 1
	turn += 1
	for y = math.max(0, sy - ROUND), math.min(Field.size - 1, sy + ROUND + DOWN) do
		for x = math.max(0, sx - ROUND), math.min(Field.size - 1, sx + ROUND + DOWN) do
			if math.abs((x - sx) - (y - sy)) >= STRIP then
				continue
			end
			local i = y * Field.size + x
			local t = Vision.overlayT(Vision.explored(x + 0.5, y + 0.5), Vision.fadeAt(x + 0.5, y + 0.5), dim, nightTint)
			if t >= CLEAR then
				local had = placed[i]
				if had then
					give(had.part)
					placed[i] = nil
				end
				continue
			end
			local had = placed[i]
			if not had then
				local part = take()
				local h = Field.height(x + 0.5, y + 0.5) * STEP + 0.12
				part.CFrame = CFrame.new((x + 0.5) * TILE, h, (y + 0.5) * TILE)
				part.Transparency = t
				placed[i] = { part = part, t = t, seen = turn }
			else
				had.seen = turn
				if math.abs(had.t - t) > 0.02 then
					had.part.Transparency = t
					had.t = t
				end
			end
		end
	end
	for i, had in placed do
		if had.seen ~= turn then
			give(had.part)
			placed[i] = nil
		end
	end
end

return Fog
