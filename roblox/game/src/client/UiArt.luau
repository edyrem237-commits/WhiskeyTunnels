--!strict
-- Unpack packed web UI pictures into EditableImage contents. Client only.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Pixels = require(Shared.Pixels)
local Index = require(script.Parent:WaitForChild("uiart"))

local UiArt = {}
UiArt.pics = Index.pics

local ready: { [string]: any } = {}
local folder = script.Parent:WaitForChild("uiart")

local function partModule(id: string, k: number): string
	return (require :: any)(folder:WaitForChild(id .. "Part" .. k))
end

function UiArt.buffer(id: string): buffer?
	local pic = Index.pics[id]
	if not pic then
		return nil
	end
	return Pixels.unpack({ width = pic.width, height = pic.height, parts = pic.parts }, function(k: number)
		return partModule(id, k)
	end)
end

function UiArt.content(id: string): any?
	if ready[id] ~= nil then
		return ready[id]
	end
	local pic = Index.pics[id]
	if not pic then
		return nil
	end
	local buf = UiArt.buffer(id)
	if not buf then
		return nil
	end
	local size = Vector2.new(pic.width, pic.height)
	local image = AssetService:CreateEditableImage({ Size = size })
	if not image then
		return nil
	end
	image:WritePixelsBuffer(Vector2.zero, size, buf)
	local content = (Content :: any).fromObject(image)
	local ok, result, fixed = pcall(function()
		return AssetService:CreateDataModelContentAsync(content)
	end)
	if ok and result == Enum.CreateContentResult.Success then
		image:Destroy()
		ready[id] = fixed
		return fixed
	end
	ready[id] = content
	return content
end

function UiArt.themePic(theme: string, piece: string): string
	if theme == "plain" then
		return ""
	end
	if theme == "classic" then
		if piece == "back" then
			return "wood"
		end
		return piece
	end
	return theme .. "_" .. piece
end

return UiArt
