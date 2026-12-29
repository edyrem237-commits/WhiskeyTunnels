--!strict
-- 2D menu previews from Doll.plan. Does not change Doll / DollDraw.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Doll = require(Shared.Doll)
local DollPose = require(Shared.DollPose)
local Looks = require(Shared.Looks)
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)

local MenuDoll = {}

local ART_W = DollPose.artW
local ART_H = DollPose.artH

export type Slot = { class: string, subclass: string?, look: Looks.Look, x: number, stride: number, index: number }

local function layer(box: GuiObject, name: string): ImageLabel
	local existing = box:FindFirstChild(name)
	if existing and existing:IsA("ImageLabel") then
		return existing
	end
	local n = Instance.new("ImageLabel")
	n.Name = name
	n.BackgroundTransparency = 1
	n.BorderSizePixel = 0
	n.ScaleType = Enum.ScaleType.Stretch
	n.ZIndex = box.ZIndex + 1
	n.Parent = box
	return n
end

local function hideRest(box: GuiObject, keep: { [string]: boolean })
	for _, ch in box:GetChildren() do
		if ch:IsA("ImageLabel") and not keep[ch.Name] then
			ch.Visible = false
		end
	end
end

function MenuDoll.drawOne(
	box: GuiObject,
	className: string,
	subclass: string?,
	look: Looks.Look,
	clock: number,
	partyIndex: number,
	stride: number,
	feetX: number,
	feetY: number,
	scale: number,
	prefix: string
)
	local view = DollPose.newState()
	local plan = Doll.plan({
		face = math.pi * 0.5,
		stride = stride,
		clock = if stride <= 0.02 then 0 else clock,
		partyIndex = partyIndex,
		still = true,
	}, view, {
		className = className,
		subclass = subclass,
		feminine = Looks.feminine(look),
		tier = 1,
		bodyScale = 1,
		headScale = 1,
		customHair = not Looks.hairOnFilm(look),
	})
	local keep: { [string]: boolean } = {}
	for i, L in plan.layers do
		local name = prefix .. i
		keep[name] = true
		local im = layer(box, name)
		local pic = Atlas.pics[L.pic]
		if not pic then
			im.Visible = false
			continue
		end
		im.Visible = true
		im.ZIndex = box.ZIndex + i
		Panels.picture(im, L.pic)
		local ox = pic[6] or pic[4] / 2
		local oy = pic[7] or pic[5]
		im.AnchorPoint = Vector2.new(ox / math.max(1, pic[4]), oy / math.max(1, pic[5]))
		im.Position = UDim2.fromOffset(feetX + (L.px - 64) * scale, feetY + (L.py - ART_H) * scale)
		im.Size = UDim2.fromOffset(pic[4] * scale * math.abs(L.sx), pic[5] * scale * math.abs(L.sy))
		im.Rotation = math.deg(L.angle)
	end
	local function overlay(kind: string, id: string?, skip: boolean?)
		if skip or not id or id == "" or id == "none" then
			return
		end
		local name = Looks.pic(kind, id, 2)
		if not name then
			return
		end
		keep[prefix .. kind] = true
		local im = layer(box, prefix .. kind)
		local pic = Atlas.pics[name]
		if not pic then
			return
		end
		im.Visible = true
		im.ZIndex = box.ZIndex + 40
		Panels.picture(im, name)
		local ox = pic[6] or pic[4] / 2
		local oy = pic[7] or pic[5]
		im.AnchorPoint = Vector2.new(ox / math.max(1, pic[4]), oy / math.max(1, pic[5]))
		im.Position = UDim2.fromOffset(feetX, feetY - ART_H * 0.56 * scale)
		im.Size = UDim2.fromOffset(pic[4] * scale, pic[5] * scale)
	end
	overlay("hair", look.hair, Looks.hairOnFilm(look))
	overlay("eyes", look.eyes)
	overlay("mouth", look.mouth)
	overlay("beard", look.beard)
	hideRest(box, keep)
end

function MenuDoll.portrait(box: GuiObject, className: string, subclass: string?, look: Looks.Look, clock: number)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	local scale = math.min(w / ART_W, h / ART_H) * 0.92
	MenuDoll.drawOne(box, className, subclass, look, clock, 0, 0, w * 0.5, h * 0.92, scale, "d")
end

local ATTRACT = {
	{ class = "knight", subclass = "knight", gender = "Male" },
	{ class = "ranger", subclass = "musketeer", gender = "Female" },
	{ class = "cleric", subclass = "cleric", gender = "Male" },
	{ class = "engineer", subclass = "glyph_engineer", gender = "Female" },
}

function MenuDoll.attract(box: GuiObject, clock: number)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	box.ClipsDescendants = true
	local scale = math.min(w / 420, h / 300)
	for i, who in ATTRACT do
		local look = Looks.blank(who.gender)
		local phase = clock * 1.4 + i * 1.1
		local stride = 0.55 + 0.35 * math.abs(math.sin(phase))
		local clump = 0.38 + (i - 2.5) * 0.07
		local fx = w * (clump + 0.04 * math.sin(clock * 0.9 + i))
		local fy = h * (0.82 + 0.03 * math.sin(clock * 2.2 + i * 0.8) + (i % 2) * 0.04)
		local holder = box:FindFirstChild("a" .. i)
		if not (holder and holder:IsA("Frame")) then
			local f = Instance.new("Frame")
			f.Name = "a" .. i
			f.BackgroundTransparency = 1
			f.BorderSizePixel = 0
			f.Size = UDim2.fromScale(1, 1)
			f.Parent = box
			holder = f
		end
		MenuDoll.drawOne(holder, who.class, who.subclass, look, clock, i, stride, fx, fy, scale, "d")
	end
end

return MenuDoll
