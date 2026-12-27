--!strict
--!native
--!optimize 2
-- The game's pictures: unpacks the sheets, and shows any picture on a flat panel that stands in the world facing the camera.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Data = Shared:WaitForChild("data")
local Atlas = require(Data.Atlas)

local Panels = {}

-- The web game draws a tile 88 pixels wide, corner to corner.
local STUDS_PER_PIXEL = Config.tile * math.sqrt(2) / 88
local AWAY = CFrame.new(0, -1000, 0)
local NUDGE = 1.5 -- studs toward the camera, so the ground can't cut into a picture

---------- unpacking ----------
local value = buffer.create(256)
do
	local letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	for i = 1, 64 do
		buffer.writeu8(value, string.byte(letters, i), i - 1)
	end
end

type Sheet = { width: number, height: number, parts: number, palette: { number } }

-- Runs of (colour, length) in base64, three bytes to four letters, painted straight into the picture.
local function unpack64(n: number, sheet: Sheet): buffer
	local colors = table.create(256, 0)
	for i = 0, #sheet.palette // 4 - 1 do
		local p = sheet.palette
		colors[i + 1] = p[i * 4 + 1] + p[i * 4 + 2] * 256 + p[i * 4 + 3] * 65536 + p[i * 4 + 4] * 16777216
	end
	local out = buffer.create(sheet.width * sheet.height * 4)
	local at, size = 0, sheet.width * sheet.height * 4
	local color, half = 0, false
	local function byte(b: number)
		if half then
			for _ = 1, b do
				if at < size then
					buffer.writeu32(out, at, color)
					at += 4
				end
			end
		else
			color = colors[b + 1]
		end
		half = not half
	end
	for k = 1, sheet.parts do
		local text = buffer.fromstring((require :: any)(Data:WaitForChild(`Sheet{n}Part{k}`)))
		for i = 0, buffer.len(text) - 4, 4 do
			local c, d = buffer.readu8(text, i + 2), buffer.readu8(text, i + 3)
			local bits = buffer.readu8(value, buffer.readu8(text, i)) * 262144
				+ buffer.readu8(value, buffer.readu8(text, i + 1)) * 4096
				+ buffer.readu8(value, c) * 64
				+ buffer.readu8(value, d)
			byte(bits // 65536)
			if c ~= 61 then -- "=" fills up the end
				byte(bits // 256 % 256)
			end
			if d ~= 61 then
				byte(bits % 256)
			end
		end
		task.wait()
	end
	return out
end

local function loadSheet(n: number): Content
	local sheet: Sheet = (require :: any)(Data:WaitForChild(`Sheet{n}`))
	local size = Vector2.new(sheet.width, sheet.height)
	local image = AssetService:CreateEditableImage({ Size = size })
	assert(image, "no memory left for the picture")
	image:WritePixelsBuffer(Vector2.zero, size, unpack64(n, sheet))
	local content = Content.fromObject(image)
	-- a finished picture is much cheaper to keep once it can no longer be edited
	local ok, result, fixed = pcall(function()
		return AssetService:CreateDataModelContentAsync(content)
	end)
	if ok and result == Enum.CreateContentResult.Success then
		image:Destroy()
		return fixed
	end
	return content
end

local sheets: { Content } = {}
-- Waits until everything is unpacked, and reports how far it is from 0 to 1.
function Panels.load(progress: (number) -> ())
	for n = 1, Atlas.sheets do
		sheets[n] = loadSheet(n)
		progress(n / Atlas.sheets)
		task.wait()
	end
end

-- Lays the painted ground over the boxes the server built.
function Panels.paintGround(ground: Instance)
	local function paint(part: Instance)
		local n = (Atlas.grounds :: { [string]: number })[part.Name]
		if n and part:IsA("BasePart") then
			local texture = Instance.new("Texture")
			texture.Face = Enum.NormalId.Top
			texture.TextureContent = sheets[n]
			texture.StudsPerTileU = 8 * Config.tile
			texture.StudsPerTileV = 8 * Config.tile
			texture.Parent = part
		end
	end
	ground.ChildAdded:Connect(paint)
	for i, part in ground:GetChildren() do
		paint(part)
		if i % 100 == 0 then
			task.wait()
		end
	end
end

-- What asked for its picture before the sheets were ready.
local early: { [ImageLabel | ImageButton]: number } = {}
function Panels.dress()
	for label, n in early do
		label.ImageContent = sheets[n]
	end
	table.clear(early)
end
-- Puts a picture on something flat on the screen.
function Panels.picture(label: ImageLabel | ImageButton, name: string)
	local p = Atlas.pics[name]
	if not p then
		return
	end
	if sheets[p[1]] then
		label.ImageContent = sheets[p[1]]
	else
		early[label] = p[1]
	end
	label.ImageRectOffset = Vector2.new(p[2], p[3])
	label.ImageRectSize = Vector2.new(p[4], p[5])
end

---------- panels ----------
type Picture = { sheet: number, size: Vector3, shift: Vector3, offset: Vector2, scale: Vector2, wide: number, tall: number }
local pictures: { [string]: Picture } = {}
local turn = CFrame.new()

-- `camera` is the fixed direction the game is looked at from.
function Panels.aim(camera: CFrame)
	-- a part's front looks along -Z, so the panel faces back at the camera and its own right is the picture's left
	turn = CFrame.lookAt(Vector3.zero, -camera.LookVector, camera.UpVector)
	-- how far toward the camera a stud under the feet has to come to clear the ground
	local slope = math.abs(camera.UpVector.Y / camera.LookVector.Y)
	for name, p in Atlas.pics do
		local sheet: Sheet = (require :: any)(Data:WaitForChild(`Sheet{p[1]}`))
		local w, h = p[4], p[5]
		local scale = STUDS_PER_PIXEL / (p[8] or 1) -- large ones are kept small
		local near = NUDGE
		if Atlas.films[(string.gsub(name, "_%d+$", ""))] then
			near = math.max(NUDGE, (h - p[7]) * scale * slope + 0.3)
		end
		pictures[name] = {
			sheet = p[1],
			size = Vector3.new(w * scale, h * scale, 0.05),
			shift = Vector3.new(-(w / 2 - p[6]) * scale, (p[7] - h / 2) * scale, -near),
			offset = Vector2.new(p[2] / sheet.width, p[3] / sheet.height),
			scale = Vector2.new(w / sheet.width, h / sheet.height),
			wide = w * scale,
			tall = h * scale,
		}
	end
end

export type Panel = {
	part: Part,
	decals: { [number]: Decal }, -- one a sheet, since a new sheet on a decal can flicker
	name: string,
	sheet: number,
	clear: number,
	frame: CFrame,
}

local folder = Instance.new("Folder")
folder.Name = "Pictures"
folder.Parent = workspace

-- Everything that moved this frame, moved together by Panels.flush.
local moved: { BasePart }, frames: { CFrame } = {}, {}
local spare: { Panel } = {}

function Panels.take(): Panel
	local used = table.remove(spare)
	if used then
		return used
	end
	local part = Instance.new("Part")
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Transparency = 1
	part.CFrame = AWAY
	part.Parent = folder
	return { part = part, decals = {}, name = "", sheet = 0, clear = 0, frame = AWAY }
end

function Panels.give(panel: Panel)
	table.insert(moved, panel.part)
	table.insert(frames, AWAY)
	panel.frame = AWAY
	table.insert(spare, panel)
end

function Panels.size(name: string): (number, number)
	local p = pictures[name]
	return p.wide, p.tall
end

-- Stands the named picture with its feet at a spot. `clear` is 0 for solid to 1 for unseen; `roll` tips it over its feet.
function Panels.show(panel: Panel, name: string, feet: Vector3, clear: number, roll: number?)
	local p = pictures[name]
	if not p then
		p = pictures["idle_0"]
		name = "idle_0"
	end
	if not p then
		return
	end
	if panel.name ~= name then
		panel.name = name
		panel.part.Size = p.size
		if panel.sheet ~= p.sheet then
			local old = panel.decals[panel.sheet]
			if old then
				old.Transparency = 1
			end
			panel.sheet, panel.clear = p.sheet, -1
		end
		local decal = panel.decals[p.sheet]
		if not decal then
			decal = Instance.new("Decal")
			decal.Face = Enum.NormalId.Front
			decal.TextureContent = sheets[p.sheet]
			decal.Parent = panel.part
			panel.decals[p.sheet] = decal
		end
		decal.UVOffset = p.offset
		decal.UVScale = p.scale
	end
	if panel.clear ~= clear then
		panel.clear = clear
		panel.decals[p.sheet].Transparency = clear
	end
	local stand = if roll and roll ~= 0 then turn * CFrame.Angles(0, 0, roll) else turn
	local frame = (stand + feet) * CFrame.new(p.shift)
	if frame ~= panel.frame then
		panel.frame = frame
		table.insert(moved, panel.part)
		table.insert(frames, frame)
	end
end

function Panels.flush()
	if #moved > 0 then
		workspace:BulkMoveTo(moved, frames, Enum.BulkMoveMode.FireCFrameChanged)
		table.clear(moved)
		table.clear(frames)
	end
end

return Panels
