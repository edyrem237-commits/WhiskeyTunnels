--!strict
--!native
-- Pooled panels for a paper doll. Nothing is created after the first plan for that figure.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.data.Atlas)
local Clothes = require(Shared.Clothes)
local Doll = require(Shared.Doll)
local DollPose = require(Shared.DollPose)
local Gear = require(Shared.Gear)
local Looks = require(Shared.Looks)
local WeaponPose = require(Shared.WeaponPose)

local Panels = require(script.Parent.Panels)

local DollDraw = {}

export type Figure = {
	dolls: { Panels.Panel }?,
	dollByKey: { [string]: Panels.Panel }?,
	dollState: DollPose.ViewState?,
	dollCreated: number?,
	dollPaint: string?,
	class: string?,
	swingFrom: WeaponPose.Pose?,
	swingN: number?,
	comboFrom: WeaponPose.Pose?,
}

local created = 0

local function tint3(t: Looks.Tint?): Color3?
	if not t then
		return nil
	end
	return Color3.new(t.R, t.G, t.B)
end

function DollDraw.created(): number
	return created
end

function DollDraw.ready(className: string?, feminine: boolean, bodyId: string?, subclass: string?): boolean
	return Doll.ready(className, feminine, bodyId, subclass)
end

function DollDraw.resetCount()
	created = 0
end

local function hide(p: Panels.Panel)
	Panels.park(p)
end

function DollDraw.body(
	f: Figure,
	o: DollPose.PoseIn,
	feet: Vector3,
	flash: number,
	look: Looks.Look,
	bodyId: string,
	subclass: string?
)
	if f.dollState == nil then
		f.dollState = DollPose.newState()
	end
	if o.atk then
		local n = o.atk.n or 1
		if n > 1 then
			if f.swingN ~= n then
				f.comboFrom = f.swingFrom
			end
			if o.atk.from == nil then
				o.atk.from = f.comboFrom
			end
		end
		f.swingN = n
	else
		f.swingN = 0
		f.comboFrom = nil
	end
	local feminine = Looks.feminine(look)
	local tier = Clothes.visualTier(bodyId)
	local plan = Doll.plan(o, f.dollState :: DollPose.ViewState, {
		className = f.class,
		subclass = subclass,
		feminine = feminine,
		tier = tier,
		customHair = not Looks.hairOnFilm(look, f.class),
		eyes = look.eyes,
		eyeColor = Looks.eyeColorTag(look, f.class),
		mouth = look.mouth,
		beard = look.beard,
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, o.partyIndex),
	})
	if f.dollByKey == nil then
		f.dollByKey = {}
	end
	-- Index lists reused a hair panel for the sword when layer count shuffled
	-- (weapon-back ↔ front, smear strips). Bind by kind so a weapon slot cannot
	-- keep ImageContent / UV from hair.
	if f.dolls ~= nil and next(f.dollByKey :: { [string]: Panels.Panel }) == nil then
		for _, p in f.dolls do
			hide(p)
			Panels.give(p)
		end
		f.dolls = nil
	end
	local byKey = f.dollByKey :: { [string]: Panels.Panel }
	local used: { [string]: boolean } = {}
	local hairTint = Looks.hairMul(look, f.class, o.partyIndex)
	local clothTint = Looks.clothMul(f.class, look.clothColor)
	local smearN = 0
	local order = ""
	for _, layer in plan.layers do
		local key = layer.kind
		if layer.kind == "smear" then
			smearN += 1
			key = "smear:" .. smearN
		end
		used[key] = true
		order ..= key .. "\n"
		local p = byKey[key]
		if not p then
			p = Panels.take()
			byKey[key] = p
			created += 1
			f.dollCreated = (f.dollCreated or 0) + 1
		end
		local weaponish = string.find(layer.kind, "weapon", 1, true) ~= nil
		if weaponish and not WeaponPose.picOk(layer.pic) then
			hide(p)
			continue
		end
		if layer.kind == "smear" and (layer.pic == nil or layer.pic == "") then
			Panels.showSmear(p, feet, layer.px, layer.py, layer.angle, layer.sx, layer.sy, layer.alpha, layer.z, layer.tint)
		else
			local layerTint = layer.tint
			if layer.kind == "hair_fill" or layer.kind == "rear-tail_fill" or layer.kind == "tail_fill" then
				local fill = Looks.hairFillMul(look, o.partyIndex)
				layerTint = { fill.R, fill.G, fill.B }
			elseif
				layer.kind == "hair_shade"
				or layer.kind == "hair_hi"
				or layer.kind == "hair_outline"
				or layer.kind == "rear-tail_shade"
				or layer.kind == "rear-tail_hi"
				or layer.kind == "rear-tail_outline"
				or layer.kind == "tail_shade"
				or layer.kind == "tail_hi"
				or layer.kind == "tail_outline"
			then
				layerTint = { 1, 1, 1 }
			elseif layer.kind == "hair" or layer.kind == "rear-tail" or layer.kind == "tail" or layer.kind == "beard" then
				layerTint = { hairTint.R, hairTint.G, hairTint.B }
			elseif clothTint and (layer.kind == "coat" or layer.kind == "mantle") then
				layerTint = { clothTint.R, clothTint.G, clothTint.B }
			end
			Panels.showDoll(
				p,
				layer.pic,
				feet,
				layer.px,
				layer.py,
				layer.angle,
				layer.sx,
				layer.sy,
				flash,
				layer.z,
				layer.ox,
				layer.oy,
				layer.alpha,
				layerTint
			)
		end
	end
	for key, p in byKey do
		if not used[key] then
			hide(p)
		end
	end
	-- Restack only when the kind list shuffled (turn, ~, smear). Same-dir walk
	-- keeps last sibling order.
	if f.dollPaint ~= order then
		f.dollPaint = order
		smearN = 0
		for _, layer in plan.layers do
			local key = layer.kind
			if layer.kind == "smear" then
				smearN += 1
				key = "smear:" .. smearN
			end
			local p = byKey[key]
			if p then
				Panels.paintOrder(p)
			end
		end
	end
	if o.atk then
		local item = if type(o.weaponId) == "string" then Gear.item(o.weaponId) else nil
		f.swingFrom = WeaponPose.current(o, if item then item.shape else "sword", Gear.twoHanded(item))
	end
	return plan
end

function DollDraw.hide(f: Figure)
	if f.dollByKey then
		for _, p in f.dollByKey do
			hide(p)
		end
	end
	if f.dolls then
		for _, p in f.dolls do
			hide(p)
		end
	end
end

function DollDraw.release(f: Figure)
	if f.dollByKey then
		for _, p in f.dollByKey do
			Panels.give(p)
		end
		f.dollByKey = nil
	end
	if f.dolls then
		for _, p in f.dolls do
			Panels.give(p)
		end
		f.dolls = nil
	end
end

export type GuiArgs = {
	className: string,
	subclass: string?,
	look: Looks.Look,
	clock: number?,
	partyIndex: number?,
	stride: number?,
	face: number?,
	tier: number?,
	feetX: number,
	feetY: number,
	scale: number,
	prefix: string?,
	weaponId: string?,
	secondaryId: string?,
	forceHair: boolean?,
	menuPose: boolean?,
}

local function guiLayer(box: GuiObject, name: string): ImageLabel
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

-- One shared 2D stamp for the menu and the game. Resting eyes (clock 0) and slot hair unless `look.hair` is a choice.
-- Call: DollDraw.stampGui(box, { className, look, feetX, feetY, scale, partyIndex, clock = 0, stride = 0, prefix = "d", weaponId, secondaryId, tier, face })
function DollDraw.stampGui(box: GuiObject, args: GuiArgs): Doll.Plan
	local look = args.look
	local partyIndex = args.partyIndex or 0
	local clock = args.clock or 0
	local stride = args.stride or 0
	local prefix = args.prefix or "d"
	local className = args.className
	local plan = Doll.plan({
		face = args.face or math.pi * 0.5,
		stride = stride,
		clock = clock,
		partyIndex = partyIndex,
		still = stride <= 0.02,
		weaponId = args.weaponId,
		secondaryId = args.secondaryId,
		menuPose = args.menuPose == true,
	}, DollPose.newState(), {
		className = className,
		subclass = args.subclass,
		feminine = Looks.feminine(look),
		tier = args.tier or 1,
		customHair = args.forceHair == true or not Looks.hairOnFilm(look, className),
		eyes = look.eyes,
		eyeColor = Looks.eyeColorTag(look, className),
		mouth = look.mouth,
		beard = look.beard,
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, partyIndex),
	})
	local keep: { [string]: boolean } = {}
	for i, L in plan.layers do
		local name = prefix .. i
		keep[name] = true
		local im = guiLayer(box, name)
		local pic = Atlas.pics[L.pic]
		if not pic then
			im.Visible = false
			continue
		end
		im.Visible = true
		im.ZIndex = box.ZIndex + i
		pcall(function()
			im.ResampleMode = Enum.ResamplerMode.Pixelated
		end)
		if string.find(L.kind, "weapon", 1, true) and not WeaponPose.picOk(L.pic) then
			im.Visible = false
			continue
		end
		Panels.picture(im, L.pic)
		if L.kind == "hair_fill" or L.kind == "rear-tail_fill" or L.kind == "tail_fill" then
			im.ImageColor3 = tint3(Looks.hairFillMul(look, partyIndex)) :: Color3
		elseif
			L.kind == "hair_shade"
			or L.kind == "hair_hi"
			or L.kind == "hair_outline"
			or L.kind == "rear-tail_shade"
			or L.kind == "rear-tail_hi"
			or L.kind == "rear-tail_outline"
			or L.kind == "tail_shade"
			or L.kind == "tail_hi"
			or L.kind == "tail_outline"
		then
			im.ImageColor3 = Color3.new(1, 1, 1)
		elseif L.kind == "hair" or L.kind == "rear-tail" or L.kind == "tail" or L.kind == "beard" then
			im.ImageColor3 = tint3(Looks.hairMul(look, className, partyIndex)) :: Color3
		elseif L.kind == "coat" or L.kind == "mantle" then
			im.ImageColor3 = tint3(Looks.clothMul(className, look.clothColor)) or Color3.new(1, 1, 1)
		else
			im.ImageColor3 = Color3.new(1, 1, 1)
		end
		local k = math.max(1e-6, pic[8] or 1)
		local ox = L.ox or pic[6] or pic[4] / 2
		local oy = L.oy or pic[7] or pic[5]
		-- Untrimmed doll_look_hair_* aliases subtracted 108k from oy for idle-film
		-- feet. Trimmed cells keep a small negative oy (head-space); only the huge
		-- alias needs the +108*k lift, or the overlay parks on the chest.
		if oy < -1000 and string.sub(L.pic, 1, 15) == "doll_look_hair_" then
			oy = oy + 108 * k
		end
		-- AnchorPoint is 0–1; overlay feet origins sit below the crop (oy > h).
		-- Place from the origin pixel so spikes are not clamped onto the scalp.
		local dispW = (pic[4] / k) * args.scale * math.abs(L.sx)
		local dispH = (pic[5] / k) * args.scale * math.abs(L.sy)
		local originX = ox / math.max(1, pic[4]) * dispW
		local originY = oy / math.max(1, pic[5]) * dispH
		im.AnchorPoint = Vector2.new(0, 0)
		im.Position = UDim2.fromOffset(
			args.feetX + (L.px - 64) * args.scale - originX,
			args.feetY + (L.py - DollPose.artH) * args.scale - originY
		)
		im.Size = UDim2.fromOffset(dispW, dispH)
		im.Rotation = math.deg(L.angle)
	end
	for _, ch in box:GetChildren() do
		if ch:IsA("ImageLabel") and not keep[ch.Name] then
			ch.Visible = false
		end
	end
	return plan
end

return DollDraw
