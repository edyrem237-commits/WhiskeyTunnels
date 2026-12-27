--!strict
--!native
--!optimize 2
-- Three ways to draw the same figures. Each view has place(i, x, y, col, row), called for every figure each frame with its
-- spot in tiles and its cell on the sprite sheet, then flush(count), which hides the rest.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Art = require(Shared.Art)
local Config = require(Shared.Config)

export type View = {
	name: string,
	place: (i: number, x: number, y: number, col: number, row: number) -> (),
	flush: (count: number) -> (),
	destroy: () -> (),
}

local TILE = Config.tile
-- The web game draws a tile 88 pixels wide, corner to corner.
local STUDS_PER_PIXEL = TILE * math.sqrt(2) / 88
local CELL = Vector2.new(Art.cellWidth, Art.cellHeight) * STUDS_PER_PIXEL
local AWAY = Vector3.new(0, -1000, 0)

local function holder(name: string): Folder
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = workspace
	return folder
end

local function board(parent: Instance): Part
	local part = Instance.new("Part")
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Transparency = 1
	part.Size = Vector3.new(CELL.X, CELL.Y, 0.05)
	part.Position = AWAY
	part.Parent = parent
	return part
end

-- From the feet to the middle of the cell, along the picture, and a little toward the camera so the ground can't cut into it.
local function offset(camera: CFrame): Vector3
	local across = (Art.cellWidth / 2 - Art.feetX) * STUDS_PER_PIXEL
	local up = (Art.feetY - Art.cellHeight / 2) * STUDS_PER_PIXEL
	return camera.RightVector * across + camera.UpVector * up - camera.LookVector * 1.5
end

-- Flat panels standing in the 3D world, all turned to the camera and moved in one go.
local function panels(sheet: Content, camera: CFrame): View
	local folder = holder("Panels")
	local parts: { BasePart } = {}
	local decals: { Decal } = {}
	local frames: { CFrame } = {}
	local cells: { number } = {}
	local shown = 0
	-- a part's front looks along -Z, so the panel faces back at the camera
	local turn = CFrame.lookAt(Vector3.zero, -camera.LookVector, camera.UpVector)
	local shift = offset(camera)
	local function place(i: number, x: number, y: number, col: number, row: number)
		if not parts[i] then
			local part = board(folder)
			local decal = Instance.new("Decal")
			decal.Face = Enum.NormalId.Front
			decal.TextureContent = sheet
			decal.UVScale = Vector2.new(Art.cellWidth / Art.width, Art.cellHeight / Art.height)
			decal.Parent = part
			parts[i], decals[i], cells[i] = part, decal, -1
		end
		frames[i] = turn + Vector3.new(x * TILE, 0, y * TILE) + shift
		local cell = row * 8 + col
		if cells[i] ~= cell then
			cells[i] = cell
			decals[i].UVOffset = Vector2.new(col * Art.cellWidth / Art.width, row * Art.cellHeight / Art.height)
		end
	end
	local function flush(count: number)
		for i = count + 1, shown do
			frames[i] = CFrame.new(AWAY)
		end
		if #parts > 0 then
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		end
		shown = count
	end
	return {
		name = "Panels in 3D",
		place = place,
		flush = flush,
		destroy = function()
			folder:Destroy()
		end,
	}
end

-- Roblox's own always-face-the-camera labels, one on a hidden part per figure.
local function billboards(sheet: Content, camera: CFrame): View
	local folder = holder("Billboards")
	local gui = Instance.new("Folder")
	gui.Name = "BillboardLabels"
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	local parts: { BasePart } = {}
	local images: { ImageLabel } = {}
	local frames: { CFrame } = {}
	local cells: { number } = {}
	local shown = 0
	local shift = offset(camera)
	local function place(i: number, x: number, y: number, col: number, row: number)
		if not parts[i] then
			local part = board(folder)
			local label = Instance.new("BillboardGui")
			label.Adornee = part
			label.Size = UDim2.fromScale(CELL.X, CELL.Y)
			label.LightInfluence = 0
			label.ResetOnSpawn = false
			local image = Instance.new("ImageLabel")
			image.BackgroundTransparency = 1
			image.Size = UDim2.fromScale(1, 1)
			image.ImageContent = sheet
			image.ImageRectSize = Vector2.new(Art.cellWidth, Art.cellHeight)
			image.Parent = label
			label.Parent = gui
			parts[i], images[i], cells[i] = part, image, -1
		end
		frames[i] = CFrame.new(Vector3.new(x * TILE, 0, y * TILE) + shift)
		local cell = row * 8 + col
		if cells[i] ~= cell then
			cells[i] = cell
			images[i].ImageRectOffset = Vector2.new(col * Art.cellWidth, row * Art.cellHeight)
		end
	end
	local function flush(count: number)
		for i = count + 1, shown do
			frames[i] = CFrame.new(AWAY)
		end
		if #parts > 0 then
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		end
		shown = count
	end
	return {
		name = "Billboards in 3D",
		place = place,
		flush = flush,
		destroy = function()
			folder:Destroy()
			gui:Destroy()
		end,
	}
end

-- Everything as pictures on the screen, like the web game. `look` gives the tile in the middle of the screen.
local function flat(sheet: Content, look: () -> (number, number)): View
	local gui = Instance.new("ScreenGui")
	gui.Name = "Flat"
	gui.IgnoreGuiInset = true
	gui.ResetOnSpawn = false
	gui.DisplayOrder = -10
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	local back = Instance.new("Frame")
	back.Size = UDim2.fromScale(1, 1)
	back.BorderSizePixel = 0
	back.BackgroundColor3 = Color3.fromRGB(74, 84, 58)
	back.ClipsDescendants = true
	back.Parent = gui
	-- tile edges, so the ground is seen to move
	local lines: { Frame } = {}
	for i = 1, 64 do
		local line = Instance.new("Frame")
		line.AnchorPoint = Vector2.new(0.5, 0.5)
		line.BorderSizePixel = 0
		line.BackgroundColor3 = Color3.fromRGB(62, 71, 49)
		line.Rotation = if i <= 32 then math.deg(math.atan(0.5)) else -math.deg(math.atan(0.5))
		line.Parent = back
		lines[i] = line
	end
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	local labels: { ImageLabel } = {}
	local cells: { number } = {}
	local depths: { number } = {}
	local shown = 0
	local scale, midX, midY, lookX, lookY = 1, 0, 0, 0, 0
	local function aim()
		local view = (workspace.CurrentCamera :: Camera).ViewportSize
		if scale ~= view.Y / 800 then
			scale = view.Y / 800
			for _, label in labels do
				label.Size = UDim2.fromOffset(Art.cellWidth * scale, Art.cellHeight * scale)
			end
		end
		midX, midY = view.X / 2, view.Y / 2
		lookX, lookY = look()
	end
	aim()
	local function place(i: number, x: number, y: number, col: number, row: number)
		local label = labels[i]
		if not label then
			label = Instance.new("ImageLabel")
			label.BackgroundTransparency = 1
			label.AnchorPoint = Vector2.new(Art.feetX / Art.cellWidth, Art.feetY / Art.cellHeight)
			label.ImageContent = sheet
			label.ImageRectSize = Vector2.new(Art.cellWidth, Art.cellHeight)
			label.Parent = back
			labels[i], cells[i], depths[i] = label, -1, -1
		end
		if i > shown then
			label.Visible = true
			label.Size = UDim2.fromOffset(Art.cellWidth * scale, Art.cellHeight * scale)
		end
		local dx, dy = x - lookX, y - lookY
		label.Position = UDim2.fromOffset(midX + (dx - dy) * 44 * scale, midY + (dx + dy) * 22 * scale)
		local cell = row * 8 + col
		if cells[i] ~= cell then
			cells[i] = cell
			label.ImageRectOffset = Vector2.new(col * Art.cellWidth, row * Art.cellHeight)
		end
		local depth = 10 + math.floor((x + y) * 8)
		if depths[i] ~= depth then
			depths[i] = depth
			label.ZIndex = depth
		end
	end
	local function flush(count: number)
		for i = count + 1, shown do
			labels[i].Visible = false
		end
		shown = count
		aim()
		-- 32 lines each way, a tile apart, centred on the tile being looked at
		for i, line in lines do
			local k = (i - 1) % 32 - 16
			local off = if i <= 32 then math.floor(lookY) + k - lookY else math.floor(lookX) + k - lookX
			local side = if i <= 32 then -1 else 1
			line.Position = UDim2.fromOffset(midX + side * off * 44 * scale, midY + off * 22 * scale)
			line.Size = UDim2.fromOffset(4000 * scale, 2)
		end
	end
	return {
		name = "Flat 2D",
		place = place,
		flush = flush,
		destroy = function()
			gui:Destroy()
		end,
	}
end

return { panels = panels, billboards = billboards, flat = flat }
