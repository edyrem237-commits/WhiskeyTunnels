--!strict
-- Menu layout wrappers around DollDraw.stampGui (shared 2D drawer).
-- Do not draw body parts here: the game and the menu share stampGui.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local DollPose = require(Shared.DollPose)
local Looks = require(Shared.Looks)
local FoePose = require(Shared.FoePose)
local Panels = require(script.Parent.Panels)
local DollDraw = require(script.Parent.DollDraw)

local MenuDoll = {}

local ART_W = DollPose.artW
local ART_H = DollPose.artH
-- blinkClosed(1.6, 0) is open (t%3.9 = 1.6). Heartbeat clocks land in the 0.12s lid.
MenuDoll.OPEN_CLOCK = 1.6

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
	prefix: string,
	forceHair: boolean?,
	menuPose: boolean?,
	face: number?
)
	local wear = className
	if wear == "villager" then
		-- Web creator default is villager (plain clothes). Packed doll sheets
		-- share knight T1 when a villager coat is not in the atlas.
		wear = "knight"
		subclass = "knight"
	end
	local overlay = forceHair == true or not Looks.hairOnFilm(look, wear)
	DollDraw.stampGui(box, {
		className = wear,
		subclass = subclass,
		look = look,
		clock = clock,
		partyIndex = partyIndex,
		stride = stride,
		feetX = feetX,
		feetY = feetY,
		scale = scale,
		prefix = prefix,
		forceHair = overlay,
		menuPose = menuPose == true,
		weaponId = if menuPose == true or className == "villager" then "none" else nil,
		face = face,
	})
end

function MenuDoll.portrait(
	box: GuiObject,
	className: string,
	subclass: string?,
	look: Looks.Look,
	_clock: number,
	partyIndex: number?
)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	-- Web drawPortrait: zoom height/73, feet 0.91, face π/4. Overlay `hair_{id}`
	-- is the same packed cell the match uses for chosen (and default-spike) hair.
	local scale = math.min(w / ART_W, h / ART_H) * 0.85
	MenuDoll.drawOne(
		box,
		className,
		subclass,
		look,
		MenuDoll.OPEN_CLOCK,
		partyIndex or 0,
		0,
		w * 0.5,
		h * 0.91,
		scale,
		"d",
		true,
		true,
		math.pi / 4
	)
end

-- Head-and-shoulders: pin art y=8 (hair) near the top so overlays and class hair
-- sit inside the tile. Span 100 art px reaches the chin. Same numbers as the proof.
MenuDoll.BUST_SPAN = 100
MenuDoll.BUST_HAIR = 0.06
MenuDoll.BUST_PIN = 8

function MenuDoll.bust(
	box: GuiObject,
	className: string,
	subclass: string?,
	look: Looks.Look,
	_clock: number,
	partyIndex: number?,
	forceOverlay: boolean?
)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	box.ClipsDescendants = true
	local scale = math.min(w, h) / MenuDoll.BUST_SPAN
	local feetX = w * 0.5
	local feetY = h * MenuDoll.BUST_HAIR + (ART_H - MenuDoll.BUST_PIN) * scale
	MenuDoll.drawOne(
		box,
		className,
		subclass,
		look,
		MenuDoll.OPEN_CLOCK,
		partyIndex or 0,
		0,
		feetX,
		feetY,
		scale,
		"b",
		forceOverlay == true,
		true
	)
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

-- Web ATTRACT_ZOMBIES=24; the window is small so a dozen packed FoeArt frames read as a fight.
local ATTRACT_FOES = {
	{ look = 0, x = 0.28, y = 0.48, state = 0, face = 0.4 },
	{ look = 1, x = 0.70, y = 0.44, state = 0, face = 2.2 },
	{ look = 2, x = 0.22, y = 0.66, state = 1, face = 0.6 },
	{ look = 3, x = 0.78, y = 0.62, state = 0, face = 3.4 },
	{ look = 4, x = 0.48, y = 0.40, state = 2, face = 1.8 },
	{ look = 0, x = 0.58, y = 0.78, state = 0, face = 4.0 },
	{ look = 1, x = 0.34, y = 0.36, state = 0, face = 5.2 },
	{ look = 2, x = 0.62, y = 0.34, state = 0, face = 1.1 },
	{ look = 0, x = 0.18, y = 0.54, state = 2, face = 0.2 },
	{ look = 3, x = 0.82, y = 0.52, state = 1, face = 3.0 },
	{ look = 4, x = 0.40, y = 0.74, state = 0, face = 4.8 },
	{ look = 1, x = 0.72, y = 0.70, state = 0, face = 2.8 },
}

function MenuDoll.attract(box: GuiObject, clock: number)
	local w = box.AbsoluteSize.X
	local h = box.AbsoluteSize.Y
	if w < 8 or h < 8 then
		return
	end
	box.ClipsDescendants = true
	-- Web ATTRACT_ZOOM 16/22: ~12.5 iso-widths in the window, a person ~2.2 tiles.
	local scale = math.min(w, h) / 12.5 / ART_H * 2.2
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
		MenuDoll.drawOne(holder, who.class, who.subclass, look, clock, i - 1, stride, fx, fy, scale, "d", false, false)
	end
	for i, foe in ATTRACT_FOES do
		local picName = FoePose.pic({
			look = foe.look,
			face = foe.face,
			state = foe.state,
			n = math.floor(clock * 3 + i) % 4,
			walked = clock * 1.2 + i * 0.3,
			falling = false,
			clock = clock,
			still = 0,
		})
		local im = box:FindFirstChild("z" .. i)
		if not (im and im:IsA("ImageLabel")) then
			local z = Instance.new("ImageLabel")
			z.Name = "z" .. i
			z.BackgroundTransparency = 1
			z.BorderSizePixel = 0
			z.ZIndex = box.ZIndex + 3
			z.Parent = box
			im = z
		end
		pcall(Panels.picture, im :: ImageLabel, picName)
		local zw = math.max(10, 48 * scale)
		;(im :: ImageLabel).Size = UDim2.fromOffset(zw, zw * 1.4)
		local bob = 0.01 * math.sin(clock * 2.4 + i)
		;(im :: ImageLabel).Position = UDim2.fromOffset(w * foe.x - zw / 2, h * (foe.y + bob) - zw)
	end
end

return MenuDoll
