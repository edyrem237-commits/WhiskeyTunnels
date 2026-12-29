--!strict
-- 2D menu previews from Doll.plan. Easy to replace when a shared 2D doll drawer lands.
-- Size is packed px / atlas k (p[8]), matching Panels.showDoll. Do not skip k.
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
		clock = clock,
		partyIndex = partyIndex,
		still = stride <= 0.02,
	}, view, {
		className = className,
		subclass = subclass,
		feminine = Looks.feminine(look),
		tier = 1,
		customHair = not Looks.hairOnFilm(look),
		hair = look.hair,
		eyes = look.eyes,
		mouth = look.mouth,
		beard = look.beard,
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
		local k = pic[8] or 1
		if k < 1 then
			k = 1
		end
		local ox = pic[6] or pic[4] / 2
		local oy = pic[7] or pic[5]
		im.AnchorPoint = Vector2.new(ox / math.max(1, pic[4]), oy / math.max(1, pic[5]))
		im.Position = UDim2.fromOffset(feetX + (L.px - 64) * scale, feetY + (L.py - ART_H) * scale)
		im.Size = UDim2.fromOffset(pic[4] / k * scale * math.abs(L.sx), pic[5] / k * scale * math.abs(L.sy))
		im.Rotation = math.deg(L.angle)
	end
	hideRest(box, keep)
end

function MenuDoll.portrait(
	box: GuiObject,
	className: string,
	subclass: string?,
	look: Looks.Look,
	clock: number,
	partyIndex: number?
)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	local scale = math.min(w / ART_W, h / ART_H) * 0.88
	MenuDoll.drawOne(box, className, subclass, look, clock, partyIndex or 0, 0, w * 0.5, h * 0.96, scale, "d")
end

-- Web drawRosterTile zoom 1/34, feet 1.84: head and shoulders in the 48×48 tab.
function MenuDoll.bust(
	box: GuiObject,
	className: string,
	subclass: string?,
	look: Looks.Look,
	clock: number,
	partyIndex: number?
)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	local scale = math.min(w, h) / 34
	MenuDoll.drawOne(box, className, subclass, look, clock, partyIndex or 0, 0, w * 0.5, h * 1.84, scale, "b")
end

local ATTRACT = {
	{ class = "knight", subclass = "knight", gender = "Male" },
	{ class = "ranger", subclass = "musketeer", gender = "Female" },
	{ class = "cleric", subclass = "cleric", gender = "Male" },
	{ class = "engineer", subclass = "glyph_engineer", gender = "Female" },
}

local ATTRACT_SPOTS = {
	{ 0.42, 0.58 },
	{ 0.55, 0.52 },
	{ 0.36, 0.70 },
	{ 0.64, 0.66 },
}

local ZOMBIE_SPOTS = {
	{ 0.28, 0.48 },
	{ 0.70, 0.44 },
	{ 0.22, 0.66 },
	{ 0.78, 0.62 },
	{ 0.48, 0.40 },
	{ 0.58, 0.78 },
}

function MenuDoll.attract(box: GuiObject, clock: number)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	box.ClipsDescendants = true
	-- Web ATTRACT_ZOOM 16/22 on The Islands: small figures spread on the real map.
	local scale = math.min(w, h) / 1100 * (16 / 22)
	for i, who in ATTRACT do
		local look = Looks.blank(who.gender, i - 1)
		local phase = clock * 1.4 + i * 1.1
		local stride = 0.55 + 0.35 * math.abs(math.sin(phase))
		local spot = ATTRACT_SPOTS[i]
		local fx = w * (spot[1] + 0.02 * math.sin(clock * 0.9 + i))
		local fy = h * (spot[2] + 0.015 * math.sin(clock * 2.2 + i * 0.8))
		local holder = box:FindFirstChild("a" .. i)
		if not (holder and holder:IsA("Frame")) then
			local f = Instance.new("Frame")
			f.Name = "a" .. i
			f.BackgroundTransparency = 1
			f.BorderSizePixel = 0
			f.Size = UDim2.fromScale(1, 1)
			f.ZIndex = box.ZIndex + 4
			f.Parent = box
			holder = f
		end
		MenuDoll.drawOne(holder, who.class, who.subclass, look, clock, i - 1, stride, fx, fy, scale, "d")
	end
	local zombiePic = if Atlas.pics["foe0_00_0"] then "foe0_00_0" elseif Atlas.pics["foe1_00_0"] then "foe1_00_0" else nil
	for i, spot in ZOMBIE_SPOTS do
		if not zombiePic then
			break
		end
		local picName = zombiePic
		local im = box:FindFirstChild("z" .. i)
		if not (im and im:IsA("ImageLabel")) then
			local z = Instance.new("ImageLabel")
			z.Name = "z" .. i
			z.BackgroundTransparency = 1
			z.BorderSizePixel = 0
			z.ZIndex = box.ZIndex + 3
			z.Parent = box
			im = z
			pcall(Panels.picture, z, picName)
		end
		local zw = math.max(10, 48 * scale)
		;(im :: ImageLabel).Size = UDim2.fromOffset(zw, zw * 1.4)
		;(im :: ImageLabel).Position = UDim2.fromOffset(w * spot[1] - zw / 2, h * spot[2] - zw)
	end
end

return MenuDoll
