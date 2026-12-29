--!strict
-- Builds the Zombie Field out of plain boxes. Clients lay the painted ground over them and draw the trees.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local IslandLook = require(Shared.IslandLook)
local IslandPrefabs = require(Shared.IslandPrefabs)
local IslandPaint = require(Shared.IslandPaint)
local Numbers = require(Shared.data.Numbers)

local TILE, STEP = Config.tile, Config.step
local DEEP = 6 -- studs of earth under the lowest ground

-- the web game's colours for the sides of a ledge; the painted ground covers the tops
local EARTH = {
	["."] = Color3.fromRGB(74, 59, 42),
	["*"] = Color3.fromRGB(123, 138, 153),
	["="] = Color3.fromRGB(78, 72, 66),
	["#"] = Color3.fromRGB(74, 59, 42),
	["~"] = Color3.fromRGB(44, 56, 60),
	["w"] = Color3.fromRGB(159, 122, 67),
}
local ISLANDS = {
	["."] = Color3.fromRGB(120, 108, 80),
	["*"] = Color3.fromRGB(168, 150, 112),
	["="] = Color3.fromRGB(117, 96, 63),
	["#"] = Color3.fromRGB(107, 102, 92),
	["~"] = Color3.fromRGB(33, 63, 78),
	["w"] = Color3.fromRGB(138, 98, 56),
}
-- Dungeon stone (world.md slate / basalt), stained later per area.
local STONE = {
	["."] = Color3.fromRGB(90, 88, 82),
	["*"] = Color3.fromRGB(123, 138, 153),
	["="] = Color3.fromRGB(78, 72, 66),
	["#"] = Color3.fromRGB(62, 58, 54),
	["~"] = Color3.fromRGB(47, 78, 84),
	["w"] = Color3.fromRGB(159, 122, 67),
}
local NAMES = { ["."] = "grass", ["*"] = "snow", ["="] = "road", ["#"] = "grass", ["~"] = "bed", ["w"] = "bridge" }

local function rgb(c: IslandLook.Rgb): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function block(parent: Instance, name: string, from: Vector3, to: Vector3, color: Color3, tile: { number }?): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CastShadow = false
	part.Material = Enum.Material.SmoothPlastic
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Color = color
	part.Size = to - from
	part.Position = (from + to) * 0.5
	if tile then
		part:SetAttribute("TileX", tile[1])
		part:SetAttribute("TileY", tile[2])
		part:SetAttribute("TileW", tile[3])
		part:SetAttribute("TileL", tile[4])
	end
	part.Parent = parent
	return part
end

local function wall(parent: Instance, from: Vector3, to: Vector3)
	local part = block(parent, "Wall", from, to, EARTH["#"])
	part.Transparency = 1
	part.CanQuery = false
end

local function wipe()
	for _, name in { "Ground", "Walls", "IslandProps", "Decor" } do
		local old = workspace:FindFirstChild(name)
		if old then
			old:Destroy()
		end
	end
	local spawn = workspace:FindFirstChildWhichIsA("SpawnLocation")
	if spawn then
		spawn:Destroy()
	end
end

return function()
	wipe()
	local SIZE = Field.size
	local islands = Field.id == "islands"
	local palette = if islands then ISLANDS elseif Field.id == "delve" then STONE else EARTH
	if islands then
		IslandPaint.rebuild()
	end
	-- a jump rises and falls as in the web game, where a whole step of height is two of our half steps
	workspace.Gravity = Numbers.jump.gravity * STEP * 2
	local ground = Instance.new("Folder")
	ground.Name = "Ground"
	local walls = Instance.new("Folder")
	walls.Name = "Walls"
	local boxes = if islands then IslandLook.boxes() else Field.boxes()
	for _, b in boxes do
		local x0, y0, x1, y1 = b.x * TILE, b.y * TILE, (b.x + b.wide) * TILE, (b.y + b.long) * TILE
		local top = b.height * STEP
		local band = if islands then (b :: any).band :: string else b.ground
		local color = palette[b.ground] or palette["."]
		if islands then
			local r, g, bl = IslandPaint.rgbAt(b.x + b.wide * 0.5, b.y + b.long * 0.5)
			color = Color3.fromRGB(r, g, bl)
		end
		local tex = if islands then IslandLook.textureName(band) else (NAMES[b.ground] or "grass")
		local tile = { b.x, b.y, b.wide, b.long }
		if b.ground == "w" or band == "plank" then
			block(ground, "bridge", Vector3.new(x0, top - 0.6, y0), Vector3.new(x1, top, y1), if islands then rgb(IslandLook.colorOf("plank")) else palette["w"], tile)
			-- js/67-islandlook.js walkSides: beam + post on an open south/east edge.
			if islands then
				local openS = Field.ground(b.x, b.y + 1) ~= "w"
				local openE = Field.ground(b.x + 1, b.y) ~= "w"
				local timber = Color3.fromRGB(74, 56, 38)
				local post = Color3.fromRGB(91, 70, 48)
				if openS then
					block(ground, "walk_beam", Vector3.new(x0, top - 1.4, y1 - 0.22), Vector3.new(x1, top - 0.55, y1), timber, tile)
					if b.x % 2 == 0 then
						block(ground, "walk_post", Vector3.new(x0 + TILE * 0.1, -0.4, y1 - 0.35), Vector3.new(x0 + TILE * 0.32, top - 0.5, y1), post, tile)
					end
				end
				if openE then
					block(ground, "walk_beam", Vector3.new(x1 - 0.22, top - 1.4, y0), Vector3.new(x1, top - 0.55, y1), timber, tile)
					if b.y % 2 == 0 then
						block(ground, "walk_post", Vector3.new(x1 - 0.35, -0.4, y0 + TILE * 0.1), Vector3.new(x1, top - 0.5, y0 + TILE * 0.32), post, tile)
					end
				end
			end
			top -= STEP
		end
		local wet = b.ground == "~" or b.ground == "w" or (islands and (band == "foam" or band == "shallows" or band == "water1" or band == "water2" or band == "water3" or band == "deep"))
		if wet then
			local water = block(ground, tex, Vector3.new(x0, top - 0.7, y0), Vector3.new(x1, top - 0.3, y1), color, tile)
			water.CanCollide = false
			top -= 0.9
		end
		block(ground, if wet then "bed" else tex, Vector3.new(x0, -DEEP, y0), Vector3.new(x1, top, y1), if wet then (palette["~"] or color) else color, tile)
	end
	if islands then
		local props = Instance.new("Folder")
		props.Name = "IslandProps"
		local dark = Color3.fromRGB(59, 42, 28)
		for _, p in IslandLook.pieces() do
			local boxes = IslandPrefabs.boxes(p.id)
			local high = Field.height(p.x, p.y) * STEP
			local rot = p.rot or 0
			if #boxes == 0 then
				local sz = IslandLook.propSize(p.id)
				local from = Vector3.new(p.x * TILE, high, p.y * TILE)
				local to = from + Vector3.new(sz[1] * TILE, sz[3] * STEP * 2, sz[2] * TILE)
				local part = block(props, p.id, from, to, rgb(IslandLook.colorOf("plank")))
				part.CanCollide = false
				part.CanQuery = false
				continue
			end
			for _, b in boxes do
				local x, y, w, d = b.x, b.y, b.w, b.d
				if rot % 2 == 1 then
					x, y, w, d = b.y, b.x, b.d, b.w
				end
				local col = if p.state == "burnt" then dark else Color3.fromRGB(b.r, b.g, b.b)
				local from = Vector3.new((p.x + x) * TILE, high + b.z * STEP * 2, (p.y + y) * TILE)
				local to = from + Vector3.new(math.max(0.08, w) * TILE, math.max(0.08, b.h) * STEP * 2, math.max(0.08, d) * TILE)
				local part = block(props, p.id, from, to, col)
				part.CanCollide = false
				part.CanQuery = false
				-- web js/31-materials.js: wood grain / metal / cloth. Roblox has no filmed isometric
				-- prefab sheet, so the original box colours sit on Wood / Metal faces.
				if math.abs(b.r - b.g) < 14 and math.abs(b.g - b.b) < 14 then
					part.Material = Enum.Material.Metal
				elseif b.r > 160 and b.g > 150 and b.b > 130 then
					part.Material = Enum.Material.Fabric
				else
					part.Material = Enum.Material.Wood
				end
			end
		end
		props.Parent = workspace
	end
	for y = 0, SIZE - 1 do
		for x = 0, SIZE - 1 do
			if Field.baseSolid(x, y) and Field.ground(x, y) ~= "#" then
				local top = Field.height(x, y) * STEP
				local at = Vector3.new((x + 0.5) * TILE, top, (y + 0.5) * TILE)
				wall(walls, at - Vector3.new(TILE / 2, 0, TILE / 2), at + Vector3.new(TILE / 2, 12, TILE / 2))
			end
		end
	end
	local edge = SIZE * TILE
	wall(walls, Vector3.new(0, -DEEP, 0), Vector3.new(edge, 60, TILE))
	wall(walls, Vector3.new(0, -DEEP, edge - TILE), Vector3.new(edge, 60, edge))
	wall(walls, Vector3.new(0, -DEEP, 0), Vector3.new(TILE, 60, edge))
	wall(walls, Vector3.new(edge - TILE, -DEEP, 0), Vector3.new(edge, 60, edge))
	ground.Parent = workspace
	walls.Parent = workspace

	local start = Instance.new("SpawnLocation")
	start.Anchored = true
	start.CanCollide = false
	start.Transparency = 1
	start.Neutral = true
	start.Duration = 0
	start.Size = Vector3.new(TILE * 2, 1, TILE * 2)
	local hx, hy = Field.home[1], Field.home[2]
	start.Position = Vector3.new((hx + 0.5) * TILE, Field.height(hx, hy) * STEP + 0.5, (hy + 0.5) * TILE)
	start.Parent = workspace
end
