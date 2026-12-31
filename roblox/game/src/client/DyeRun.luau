--!strict
-- Builds T1 + difference-layer films for a worn outfit, one atlas sheet per frame.
-- Shared by everyone in that outfit; freed when the last wearer leaves.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Data = Shared:WaitForChild("data")
local Pixels = require(Shared.Pixels)
local OutfitDiff = require(Shared.OutfitDiff)

local bound = false
local function bind()
	if bound then
		return
	end
	bound = true
	OutfitDiff.bind({
		requireData = function(name: string): any
			return (require :: any)(Data:WaitForChild(name))
		end,
		unpackSheet = function(n: number): (buffer, number, number)
			local sheet: Pixels.Sheet = (require :: any)(Data:WaitForChild(`Sheet{n}`))
			local rgba = Pixels.unpack(sheet, function(k: number)
				local text = (require :: any)(Data:WaitForChild(`Sheet{n}Part{k}`))
				task.wait()
				return text
			end)
			return rgba, sheet.width, sheet.height
		end,
		image = {
			create = function(w: number, h: number, rgba: buffer): any
				local image = AssetService:CreateEditableImage({ Size = Vector2.new(w, h) })
				if image then
					image:WritePixelsBuffer(Vector2.zero, Vector2.new(w, h), rgba)
				end
				return image
			end,
			promote = function(img: any): (any, boolean)
				local content = Content.fromObject(img)
				local ok, result, fixed = pcall(function()
					return AssetService:CreateDataModelContentAsync(content)
				end)
				if ok and result == Enum.CreateContentResult.Success then
					img:Destroy()
					return fixed, false
				end
				return content, true
			end,
			destroy = function(img: any)
				if img and img.Destroy then
					img:Destroy()
				end
			end,
		},
	})
end

local DyeRun = {}

function DyeRun.hold(key: string)
	bind()
	return OutfitDiff.hold(key)
end

function DyeRun.release(key: string)
	OutfitDiff.release(key)
end

function DyeRun.ready(key: string?): boolean
	return OutfitDiff.ready(key)
end

function DyeRun.pic(key: string?, name: string): Content?
	return OutfitDiff.pic(key, name)
end

function DyeRun.art(key: string?, name: string): OutfitDiff.Art?
	return OutfitDiff.art(key, name)
end

function DyeRun.job(key: string): OutfitDiff.Job?
	return OutfitDiff.job(key)
end

function DyeRun.busy(): boolean
	return OutfitDiff.busy()
end

function DyeRun.step()
	if not OutfitDiff.busy() then
		return
	end
	bind()
	OutfitDiff.step()
end

function DyeRun.pending(): number
	return OutfitDiff.pending()
end

-- Finish every held job during Load. Play then sees busy() == false.
function DyeRun.finish(pause: (() -> ())?)
	if not OutfitDiff.busy() then
		return
	end
	bind()
	OutfitDiff.finish(pause)
end

function DyeRun.warm(keys: { string }, pause: (() -> ())?)
	bind()
	for _, key in keys do
		OutfitDiff.hold(key)
	end
	OutfitDiff.finish(pause)
end

function DyeRun.clothesKey(className: string?, body: string?, feminine: boolean): string?
	return OutfitDiff.clothesKey(className, body, feminine)
end

return DyeRun
