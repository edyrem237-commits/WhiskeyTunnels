--!strict
-- Islands albedo from js/67-islandlook.js islandGround, one picture mapped onto each
-- collision box's top (world UV). Raised docks keep their height; this is not a Y=0 overlay.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local IslandPaint = require(Shared.IslandPaint)

local TILE = Config.tile
local PX = 6 -- 168*6 = 1008, under the 1024 EditableImage cap

local IslandFloor = {}
local painted: { [Instance]: boolean } = {}
local albedo: Content? = nil
local albedoId: string? = nil

local function makeAlbedo(): Content?
	if Field.id ~= "islands" then
		return nil
	end
	if albedo and albedoId == Field.id then
		return albedo
	end
	IslandPaint.rebuild()
	local SIZE = Field.size
	local px = PX
	local w = SIZE * px
	if w > 1024 then
		px = 1024 // SIZE
		w = SIZE * px
	end
	if w < 8 then
		return nil
	end
	local image = AssetService:CreateEditableImage({ Size = Vector2.new(w, w) })
	if not image then
		return nil
	end
	local buf = buffer.create(w * w * 4)
	for ty = 0, SIZE - 1 do
		for tx = 0, SIZE - 1 do
			for py = 0, px - 1 do
				for qx = 0, px - 1 do
					local X = tx + (qx + 0.5) / px
					local Y = ty + (py + 0.5) / px
					local r, g, b = IslandPaint.rgbAt(X, Y)
					local i = ((ty * px + py) * w + (tx * px + qx)) * 4
					buffer.writeu8(buf, i, r // 1)
					buffer.writeu8(buf, i + 1, g // 1)
					buffer.writeu8(buf, i + 2, b // 1)
					buffer.writeu8(buf, i + 3, 255)
				end
			end
		end
		if ty % 4 == 0 then
			task.wait()
		end
	end
	image:WritePixelsBuffer(Vector2.zero, Vector2.new(w, w), buf)
	local content = Content.fromObject(image)
	local ok, result, fixed = pcall(function()
		return AssetService:CreateDataModelContentAsync(content)
	end)
	if ok and result == Enum.CreateContentResult.Success then
		image:Destroy()
		content = fixed
	end
	albedo, albedoId = content, Field.id
	return content
end

local function dress(part: BasePart, content: Content)
	if painted[part] then
		return
	end
	if part.Name == "walk_beam" or part.Name == "walk_post" then
		return
	end
	painted[part] = true
	local SIZE = Field.size
	local mapStuds = SIZE * TILE
	local x0 = part.Position.X - part.Size.X * 0.5
	local z0 = part.Position.Z - part.Size.Z * 0.5
	local tx = part:GetAttribute("TileX")
	local ty = part:GetAttribute("TileY")
	if type(tx) == "number" and type(ty) == "number" then
		x0, z0 = tx * TILE, ty * TILE
	end
	local texture = Instance.new("Texture")
	texture.Name = "IslandAlbedo"
	texture.Face = Enum.NormalId.Top
	texture.TextureContent = content
	texture.StudsPerTileU = mapStuds
	texture.StudsPerTileV = mapStuds
	texture.OffsetStudsU = x0
	texture.OffsetStudsV = z0
	texture.Parent = part
end

function IslandFloor.clear()
	table.clear(painted)
	albedo, albedoId = nil, nil
end

function IslandFloor.paint(ground: Instance)
	if Field.id ~= "islands" then
		IslandFloor.clear()
		return
	end
	task.spawn(function()
		local content = makeAlbedo()
		if not content then
			return
		end
		local function onChild(ch: Instance)
			if ch:IsA("BasePart") then
				dress(ch, content)
			end
		end
		ground.ChildAdded:Connect(onChild)
		for i, ch in ground:GetChildren() do
			onChild(ch)
			if i % 80 == 0 then
				task.wait()
			end
		end
	end)
end

return IslandFloor
