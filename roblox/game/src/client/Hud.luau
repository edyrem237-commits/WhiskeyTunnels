--!strict
-- What is written over the game: bars, the wave, buttons for a touch screen, damage numbers and the end of a run.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local GuiService = game:GetService("GuiService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.data.Atlas)
local HudView = require(Shared.HudView)
local Crossbow = require(Shared.Crossbow)
local Gear = require(Shared.Gear)
local Damage = require(script.Parent.Damage)
local Letters = require(script.Parent.Letters)
local Panels = require(script.Parent.Panels)
local Looks = require(Shared.Looks)
local Dev = require(Shared.Dev)
local Keys = require(Shared.Keys)
local Themes = require(Shared.Themes)
local Pose = require(Shared.Pose)
local Inv = require(Shared.Inv)
local OrdersMenu = require(Shared.OrdersMenu)

-- the web game's colours (js/09-themes.js)
local IVORY = Color3.fromRGB(240, 237, 228)
local DARK = Color3.fromRGB(37, 37, 39)
local RAISED = Color3.fromRGB(48, 48, 51)
local FACE = Color3.fromRGB(30, 30, 32)
local EMPTY = Color3.fromRGB(73, 73, 75)
local LINE = Color3.fromRGB(86, 86, 88)
local BRIGHT = Color3.fromRGB(170, 169, 164)
local RED = Color3.fromRGB(172, 88, 84)
local SAGE = Color3.fromRGB(142, 159, 118)
local BLUE = Color3.fromRGB(55, 94, 130)
local SICK = Color3.fromRGB(71, 96, 42)
local WARN = Color3.fromRGB(225, 75, 75)
local WARN_FILL = Color3.fromRGB(92, 24, 28)
local GOLD = Color3.fromRGB(201, 162, 74)
local XP_FILL = Color3.fromRGB(255, 210, 88)

local look = Looks.blank("Male")

local function idlePic(class: string, feminine: boolean?): string
	local p = Looks.bodyPrefix(class, feminine == true)
	if p == "" then
		return Pose.pick({ if feminine then "fidle_0" else "idle_0", "idle_0" })
	end
	return Pose.pick({ `{p}idle_0`, `{p}idle_2`, "idle_0" })
end

local function cropPortrait(label: ImageLabel, class: string, feminine: boolean?)
	local name = idlePic(class, feminine)
	Panels.picture(label, name)
	local p = Atlas.pics[name]
	if p then
		label.ImageRectSize = Vector2.new(p[4], math.floor(p[5] * 0.48))
	end
	label.ScaleType = Enum.ScaleType.Crop
end

local Hud = {} :: any
local menuOpen = false

local gui = Instance.new("ScreenGui")
gui.Name = "Hud"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 10
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
local uiScale = Instance.new("UIScale")
uiScale.Parent = gui
local function fitScale()
	local cam = workspace.CurrentCamera
	if not cam then
		return
	end
	local vs = cam.ViewportSize
	uiScale.Scale = math.clamp(math.min(vs.X / 1400, vs.Y / 800), 0.65, 1.35)
end
fitScale()
-- damage numbers and names sit where things are on the screen, top bar included
local over = Instance.new("ScreenGui")
over.Name = "Over"
over.ResetOnSpawn = false
over.IgnoreGuiInset = true
over.DisplayOrder = -1
over.Parent = gui.Parent

for _, part in { Enum.CoreGuiType.Health, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu } do
	pcall(function()
		StarterGui:SetCoreGuiEnabled(part, false)
	end)
end

local function box(parent: Instance, x: UDim2, size: UDim2, anchor: Vector2): Frame
	local f = Instance.new("Frame")
	f.AnchorPoint = anchor
	f.Position = x
	f.Size = size
	f.BackgroundColor3 = DARK
	f.BackgroundTransparency = 0.03
	f.BorderSizePixel = 0
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	stroke.Thickness = 1
	stroke.Parent = f
	f.Parent = parent
	return f
end

local function text(parent: Instance, x: UDim2, size: UDim2, tall: number): TextLabel
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Position = x
	t.Size = size
	t.TextSize = tall
	t.TextColor3 = IVORY
	t.Font = Enum.Font.SourceSans
	t.Text = ""
	t.Parent = parent
	return t
end

local function button(parent: Instance, label: string, x: UDim2, size: UDim2, anchor: Vector2): TextButton
	local b = Instance.new("TextButton")
	b.AutoButtonColor = true
	b.Active = true
	b.Selectable = true
	b.AnchorPoint = anchor
	b.Position = x
	b.Size = size
	b.BackgroundColor3 = DARK
	b.BackgroundTransparency = 0.25
	b.BorderSizePixel = 0
	b.TextColor3 = IVORY
	b.TextSize = 17
	b.Font = Enum.Font.SourceSansSemibold
	b.Text = label
	if parent:IsA("GuiObject") then
		b.ZIndex = parent.ZIndex + 1
	end
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = b
	b.Parent = parent
	return b
end

local function onClick(b: TextButton, fn: () -> ())
	b.Activated:Connect(fn)
end

local TOUCH = UserInputService.TouchEnabled and not UserInputService.MouseEnabled

local function plate(parent: Instance, at: UDim2, size: UDim2, color: Color3): Frame
	local f = Instance.new("Frame")
	f.BorderSizePixel = 0
	f.BackgroundColor3 = color
	f.Position = at
	f.Size = size
	f.Parent = parent
	return f
end

---------- the belt: web hotbar (mana + Stamina/Health/XP, gap, then native 160×58 class slots) ----------
local WIDE = 640
local beltLay = HudView.beltLayout(false, false)
local belt = box(gui, UDim2.new(0.5, 0, 1, -16), UDim2.fromOffset(WIDE, beltLay.beltH), Vector2.new(0.5, 1))
belt.BackgroundColor3 = RAISED
belt.ClipsDescendants = true
local beltWho = Letters.new(belt, UDim2.fromOffset(8, 2), UDim2.fromOffset(400, 16), 14, 0)
local manaWell = box(belt, UDim2.fromOffset(0, beltLay.barsY), UDim2.fromOffset(68, 42), Vector2.zero)
manaWell.BackgroundColor3 = FACE
manaWell.Visible = false
local manaFill = plate(manaWell, UDim2.new(0, 3, 1, -3), UDim2.new(1, -6, 0, 0), BLUE)
manaFill.AnchorPoint = Vector2.new(0, 1)
local manaLabel = Letters.new(manaWell, UDim2.fromOffset(2, 10), UDim2.new(1, -4, 0, 22), 13, 0.5)
local bars = Instance.new("Frame")
bars.BackgroundTransparency = 1
bars.BorderSizePixel = 0
bars.Position = UDim2.fromOffset(0, beltLay.barsY)
bars.Size = UDim2.new(1, -8, 0, beltLay.barsH)
bars.Parent = belt
local function row(parent: Frame, label: string, y: number, barH: number, color: Color3, gold: boolean?): ((number, string) -> (), Frame)
	local back = Instance.new("Frame")
	back.BackgroundTransparency = 1
	back.BorderSizePixel = 0
	back.Position = UDim2.fromOffset(0, y)
	back.Size = UDim2.new(1, 0, 0, if gold then 12 else 21)
	back.Parent = parent
	local name = Letters.new(back, UDim2.fromOffset(8, 0), UDim2.fromOffset(54, if gold then 12 else 20), if gold then 12 else 15, 0)
	name:set(label)
	local empty = plate(back, UDim2.fromOffset(66, if gold then 1 else 5), UDim2.new(1, -146, 0, barH), FACE)
	local fill = plate(empty, UDim2.new(), UDim2.fromScale(1, 1), color)
	if gold then
		local stroke = Instance.new("UIStroke")
		stroke.Color = GOLD
		stroke.Thickness = 1
		stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
		stroke.Parent = empty
	end
	local count = Letters.new(back, UDim2.new(1, -78, 0, if gold then -2 else 0), UDim2.fromOffset(70, if gold then 12 else 20), if gold then 12 else 15, 1)
	return function(share, words)
		fill.Size = UDim2.fromScale(math.clamp(share, 0, 1), 1)
		count:set(words)
		back.Visible = true
	end, back
end
local setStamina = row(bars, "Stamina", 0, 11, SAGE)
local setHealth = row(bars, "Health", 21, 11, RED)
local setXp = row(bars, "XP", 42, 6, XP_FILL, true)
local setInfection, infectedRow = row(bars, "Infected", 54, 11, SICK)
infectedRow.Visible = false

local slots = Instance.new("Frame")
slots.BackgroundTransparency = 1
slots.BorderSizePixel = 0
slots.Position = UDim2.fromOffset(0, beltLay.slotsY)
slots.Size = UDim2.fromOffset(WIDE, beltLay.slotH)
slots.Parent = belt
local function beltSlot(name: string, x: number, key: string?): (ImageButton, Letters.Words)
	local b = Instance.new("ImageButton")
	b.Name = name
	b.BackgroundTransparency = 1
	b.BorderSizePixel = 0
	b.AutoButtonColor = false
	b.Position = UDim2.fromOffset(x, 0)
	b.Size = UDim2.fromOffset(160, 58)
	b.ScaleType = Enum.ScaleType.Fit
	b.Parent = slots
	if key then
		Letters.new(b, UDim2.fromOffset(8, 6), UDim2.fromOffset(20, 16), 13, 0):set(key)
	end
	local count = Letters.new(b, UDim2.new(1, -40, 1, -22), UDim2.fromOffset(32, 18), 14, 1)
	return b, count
end
-- Web order: main weapon, secondary, torch, bandage. Counts only belong on the heal slot.
local slotWeapon = beltSlot("Weapon", 0, nil)
local slotSecondary = beltSlot("Secondary", 160, nil)
local slotTorch = beltSlot("Torch", 320, if TOUCH then nil else "3")
local slotHeal, healCount = beltSlot("Bandage", 480, if TOUCH then nil else "Z")
Hud.bandage = slotHeal
Hud.torch = slotTorch
Hud.potion = button(gui, "Potion (4)", UDim2.new(1, -280, 1, -200), UDim2.fromOffset(100, 32), Vector2.new(0.5, 0.5))
Hud.potion.Visible = TOUCH
Hud.pack = button(gui, "Satchel (Tab)", UDim2.new(1, -390, 1, -200), UDim2.fromOffset(120, 32), Vector2.new(0.5, 0.5))
Hud.pack.Visible = TOUCH
local slotBtns = { slotWeapon, slotSecondary, slotTorch, slotHeal }
local slotStroke = Instance.new("UIStroke")
slotStroke.Color = IVORY
slotStroke.Thickness = 2
slotStroke.Parent = slotWeapon

local lastLoadClass: string? = nil
local lastLoadWho: string? = nil
function Hud.loadout(class: string, who: string)
	if class == lastLoadClass and who == lastLoadWho then
		return
	end
	lastLoadClass, lastLoadWho = class, who
	beltWho:set("◆ " .. who)
	for i, b in slotBtns do
		local art = `slot_{class}_{i - 1}`
		if Atlas.pics[art] then
			Panels.picture(b, art)
			b.ScaleType = Enum.ScaleType.Fit
		end
	end
end

function Hud.me(
	health: number,
	maxHealth: number,
	stamina: number,
	maxStamina: number,
	infection: number,
	left: number,
	potionLeft: number,
	xp: number,
	mana: number?,
	maxMana: number?,
	class: string?,
	who: string?
)
	setHealth(if maxHealth > 0 then health / maxHealth else 0, `{health} / {maxHealth}`)
	setStamina(if maxStamina > 0 then stamina / maxStamina else 0, `{stamina} / {maxStamina // 1}`)
	setXp(math.clamp(xp, 0, 1), "")
	local sick = infection > 0
	infectedRow.Visible = sick
	if sick then
		setInfection(infection, `{infection * 100 // 1}%`)
	end
	local cap = maxMana or 0
	local lay = HudView.beltLayout(cap > 0, sick)
	belt.Size = UDim2.fromOffset(WIDE, lay.beltH)
	manaWell.Visible = cap > 0
	manaWell.Position = UDim2.fromOffset(0, lay.barsY)
	bars.Position = if cap > 0 then UDim2.fromOffset(68, lay.barsY) else UDim2.fromOffset(0, lay.barsY)
	bars.Size = if cap > 0 then UDim2.new(1, -76, 0, lay.barsH) else UDim2.new(1, -8, 0, lay.barsH)
	slots.Position = UDim2.fromOffset(0, lay.slotsY)
	if cap > 0 then
		local have = mana or 0
		manaFill.Size = UDim2.new(1, -6, math.clamp(have / cap, 0, 1), 0)
		manaLabel:set(`{have // 1} / {cap // 1}`)
	end
	if type(class) == "string" and type(who) == "string" then
		Hud.loadout(class, who)
	end
	healCount:set(if left > 0 then `×{left}` else "")
	Hud.potion.Text = `Potion ×{potionLeft}`
end

function Hud.packSize(left: number)
	Hud.pack.Text = `Pack ×{left}`
end

---------- wave (top right, like the web slate; never a zombie count) ----------
local waveBox = box(gui, UDim2.new(1, -12, 0, 12), UDim2.fromOffset(280, 72), Vector2.new(1, 0))
waveBox.BackgroundColor3 = RAISED
local waveText = Letters.new(waveBox, UDim2.fromOffset(8, 4), UDim2.new(1, -16, 0, 26), 22, 1)
local waveNote = text(waveBox, UDim2.fromOffset(8, 30), UDim2.new(1, -16, 0, 18), 14)
waveNote.TextXAlignment = Enum.TextXAlignment.Right
waveNote.TextColor3 = BRIGHT
local purse = text(waveBox, UDim2.fromOffset(8, 48), UDim2.new(1, -16, 0, 20), 14)
purse.TextXAlignment = Enum.TextXAlignment.Right
purse.Font = Enum.Font.SourceSansSemibold
purse.TextColor3 = GOLD
local skip = button(
	gui,
	if TOUCH then "Start now" else "Start now (N)",
	UDim2.new(1, -12, 0, 90),
	UDim2.fromOffset(148, 30),
	Vector2.new(1, 0)
)
skip.BackgroundColor3 = RAISED
skip.Visible = false
skip.ZIndex = 6
waveBox.ZIndex = 5
local buildChip = box(gui, UDim2.new(0.5, 0, 0, 12), UDim2.fromOffset(420, 36), Vector2.new(0.5, 0))
buildChip.BackgroundColor3 = RAISED
buildChip.Visible = false
local buildWords = Letters.new(buildChip, UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), 14, 0.5)
buildWords:set("BUILD")
function Hud.build(on: boolean, kind: string?, mat: string?)
	buildChip.Visible = on
	if on then
		local BuildKinds = require(Shared.BuildKinds)
		local k = string.upper(kind or "wall")
		local m = mat or "wood"
		local bits = {}
		for i, id in BuildKinds.list do
			local mark = if id == kind then ">" else ""
			table.insert(bits, `{i}{mark}{string.sub(BuildKinds.names[id] or id, 1, 4)}`)
		end
		buildWords:set(`BUILD {k} · {m}   {table.concat(bits, "  ")}   T wood/iron`)
	end
end

-- Web js/12-aim.js drawCrossbowReload: 70×7 slate over the head.
local reloadTrack = box(over, UDim2.new(), UDim2.fromOffset(70, 9), Vector2.new(0.5, 1))
reloadTrack.BackgroundColor3 = IVORY
reloadTrack.Visible = false
local reloadFill = plate(reloadTrack, UDim2.fromOffset(1, 1), UDim2.new(1, -2, 1, -2), Color3.fromRGB(126, 224, 126))
function Hud.reload(at: Vector3?, share: number?)
	if not at or share == nil or share >= 0.999 then
		reloadTrack.Visible = false
		return
	end
	local spot, seen = (workspace.CurrentCamera :: Camera):WorldToViewportPoint(at + Vector3.new(0, 6.2, 0))
	reloadTrack.Visible = seen and spot.Z > 0
	reloadTrack.Position = UDim2.fromOffset(spot.X, spot.Y)
	reloadFill.Size = UDim2.new(math.clamp(share, 0, 1), -2, 1, -2)
end

-- Web js/12-aim.js drawMusketCone / bow reticle: two ivory lines from the body at ±spread.
local coneGui = Instance.new("ScreenGui")
coneGui.Name = "AimCone"
coneGui.ResetOnSpawn = false
coneGui.IgnoreGuiInset = true
coneGui.DisplayOrder = 12
coneGui.Parent = gui.Parent
local coneL = Instance.new("Frame")
coneL.Name = "Left"
coneL.BorderSizePixel = 0
coneL.AnchorPoint = Vector2.new(0, 0.5)
coneL.BackgroundColor3 = IVORY
coneL.Visible = false
coneL.Parent = coneGui
local coneR = Instance.new("Frame")
coneR.Name = "Right"
coneR.BorderSizePixel = 0
coneR.AnchorPoint = Vector2.new(0, 0.5)
coneR.BackgroundColor3 = IVORY
coneR.Visible = false
coneR.Parent = coneGui
local HW, HH = 44, 22
local function screenBearing(face: number): number
	local x, y = math.cos(face), math.sin(face)
	return math.atan2((x + y) * HH, (x - y) * HW)
end
function Hud.spread(at: Vector3?, face: number?, spread: number?, col: Color3?)
	if not at or face == nil or spread == nil then
		coneL.Visible = false
		coneR.Visible = false
		return
	end
	local cam = workspace.CurrentCamera
	if not cam then
		return
	end
	local spot, seen = cam:WorldToViewportPoint(at + Vector3.new(0, 3.2, 0))
	if not seen or spot.Z <= 0 then
		coneL.Visible = false
		coneR.Visible = false
		return
	end
	local tint = col or IVORY
	local far = math.min(cam.ViewportSize.Magnitude, 420)
	local center = screenBearing(face)
	coneL.Visible = true
	coneR.Visible = true
	coneL.BackgroundColor3 = tint
	coneR.BackgroundColor3 = tint
	coneL.Size = UDim2.fromOffset(far, 2)
	coneR.Size = UDim2.fromOffset(far, 2)
	coneL.Position = UDim2.fromOffset(spot.X, spot.Y)
	coneR.Position = UDim2.fromOffset(spot.X, spot.Y)
	coneL.Rotation = math.deg(center - spread)
	coneR.Rotation = math.deg(center + spread)
end

-- Web js/27-crossbow.js drawCrossbowReload: 220×200 centered slate, pull-only (main cd67459).
local xbLayer = Instance.new("ScreenGui")
xbLayer.Name = "CrossbowReload"
xbLayer.ResetOnSpawn = false
xbLayer.IgnoreGuiInset = true
xbLayer.DisplayOrder = 20
xbLayer.Parent = gui.Parent
local xbTag = text(xbLayer, UDim2.fromOffset(0, 0), UDim2.fromOffset(90, 18), 12)
xbTag.AnchorPoint = Vector2.new(0.5, 1)
xbTag.BackgroundTransparency = 0.15
xbTag.BackgroundColor3 = DARK
xbTag.Text = "R reload"
xbTag.Visible = false
local xbSlate = box(xbLayer, UDim2.new(0.5, 0, 0.5, 0), UDim2.fromOffset(220, 200), Vector2.new(0.5, 0.5))
xbSlate.Visible = false
xbSlate.BackgroundColor3 = Color3.fromRGB(30, 30, 32)
local xbHint = text(xbSlate, UDim2.new(0.5, 0, 0, 8), UDim2.new(1, -16, 0, 18), 13)
xbHint.AnchorPoint = Vector2.new(0.5, 0)
xbHint.TextXAlignment = Enum.TextXAlignment.Center
local xbStock = plate(xbSlate, UDim2.fromOffset(99, 86), UDim2.fromOffset(22, 62), Color3.fromRGB(58, 52, 48))
local xbRail = plate(xbSlate, UDim2.fromOffset(100, 98), UDim2.fromOffset(20, 58), Color3.fromRGB(30, 28, 26))
local xbGroove = plate(xbRail, UDim2.fromOffset(4, 4), UDim2.new(1, -8, 1, -8), Color3.fromRGB(36, 34, 32))
local xbNut = plate(xbSlate, UDim2.fromOffset(96, 150), UDim2.fromOffset(28, 7), IVORY)
local xbLimbL = plate(xbSlate, UDim2.fromOffset(22, 66), UDim2.fromOffset(8, 68), Color3.fromRGB(109, 90, 66))
local xbLimbR = plate(xbSlate, UDim2.fromOffset(190, 66), UDim2.fromOffset(8, 68), Color3.fromRGB(109, 90, 66))
do
	local sl = plate(xbSlate, UDim2.fromOffset(0, 0), UDim2.fromOffset(40, 2), Color3.fromRGB(216, 210, 198))
	sl.Name = "StringL"
	sl.AnchorPoint = Vector2.new(0, 0.5)
	local sr = plate(xbSlate, UDim2.fromOffset(0, 0), UDim2.fromOffset(40, 2), Color3.fromRGB(216, 210, 198))
	sr.Name = "StringR"
	sr.AnchorPoint = Vector2.new(0, 0.5)
	local bolt = plate(xbSlate, UDim2.fromOffset(107, 94), UDim2.fromOffset(6, 18), Color3.fromRGB(207, 201, 188))
	bolt.Name = "Bolt"
	bolt.Visible = false
end
local xbBar = plate(xbSlate, UDim2.fromOffset(16, 178), UDim2.fromOffset(188, 7), Color3.fromRGB(20, 19, 17))
local xbBarFill = plate(xbBar, UDim2.fromOffset(0, 0), UDim2.fromScale(0, 1), IVORY)

function Hud.crossbow(ld: any, at: Vector3?, crouch: boolean?)
	if not ld then
		xbSlate.Visible = false
		xbTag.Visible = false
		return
	end
	local cam = workspace.CurrentCamera
	local vs = if cam then cam.ViewportSize else Vector2.new(1280, 800)
	local L = Crossbow.widget(vs.X, vs.Y)
	local boost = crouch == true
	local col = if boost then Color3.fromRGB(126, 224, 126) else IVORY
	if not ld.active then
		xbSlate.Visible = false
		if at then
			local spot, seen = (cam :: Camera):WorldToViewportPoint(at + Vector3.new(0, 7.2, 0))
			xbTag.Visible = seen and spot.Z > 0
			xbTag.Position = UDim2.fromOffset(spot.X, spot.Y)
			xbTag.TextColor3 = col
		else
			xbTag.Visible = false
		end
		return
	end
	xbTag.Visible = false
	xbSlate.Visible = true
	xbSlate.Size = UDim2.fromOffset(L.pw, L.ph)
	xbSlate.Position = UDim2.fromOffset(L.x0 + L.pw / 2, L.y0 + L.ph / 2)
	xbHint.TextColor3 = col
	xbHint.Text = if boost then "PULL DOWN — STIRRUP" else "PULL STRING DOWN"
	local draw = Crossbow.drawAmount(ld)
	local cx, cy = L.cx - L.x0, L.cy - L.y0
	local bend = draw * 0.42
	local nutY = L.latchY - L.y0 - draw * 34
	xbNut.Position = UDim2.fromOffset(cx - 14, nutY)
	xbNut.BackgroundColor3 = col
	local tipLx = cx - L.prodW * 0.48
	local tipRx = cx + L.prodW * 0.48
	local tipY = cy + 28 - bend * 6
	local stringCol = if boost then Color3.fromRGB(184, 220, 184) else Color3.fromRGB(216, 210, 198)
	for _, pair in { { xbSlate:FindFirstChild("StringL"), tipLx, cx - 10 }, { xbSlate:FindFirstChild("StringR"), tipRx, cx + 10 } } do
		local frame = pair[1]
		if frame and frame:IsA("Frame") then
			local dx, dy = (pair[3] :: number) - (pair[2] :: number), nutY + 2 - tipY
			frame.Size = UDim2.fromOffset(math.max(1, math.sqrt(dx * dx + dy * dy)), 2)
			frame.Position = UDim2.fromOffset(pair[2] :: number, tipY)
			frame.Rotation = math.deg(math.atan2(dy, dx))
			frame.BackgroundColor3 = stringCol
		end
	end
	local bolt = xbSlate:FindFirstChild("Bolt")
	if bolt and bolt:IsA("GuiObject") then
		bolt.Visible = draw > 0.94
	end
	xbBar.Visible = ld.progress < 1
	xbBarFill.Size = UDim2.new(math.clamp(ld.progress, 0, 1), 0, 1, 0)
	xbBarFill.BackgroundColor3 = col
end

function Hud.crossbowLayout(): any
	local cam = workspace.CurrentCamera
	local vs = if cam then cam.ViewportSize else Vector2.new(1280, 800)
	return Crossbow.widget(vs.X, vs.Y)
end

function Hud.points(coins: number, wood: number, iron: number, label: string)
	purse.Text = `{label} {math.floor(coins)}   Wood {wood}   Iron {iron}`
end

---------- supply post ----------
local shopFrame = box(gui, UDim2.new(0.5, 0, 1, -(16 + beltLay.beltH + 8)), UDim2.fromOffset(760, 64), Vector2.new(0.5, 1))
shopFrame.BackgroundColor3 = RAISED
shopFrame.Visible = false
local shopTiles: { TextButton } = {}
local shopHint = text(shopFrame, UDim2.new(0, 0, 1, -18), UDim2.new(1, 0, 0, 16), 14)
shopHint.TextColor3 = BRIGHT
for i = 0, 5 do
	local t = button(shopFrame, "", UDim2.fromOffset(8 + i * 124, 6), UDim2.fromOffset(116, 40), Vector2.zero)
	t.TextXAlignment = Enum.TextXAlignment.Left
	t.BackgroundColor3 = RAISED
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	t.Parent = shopFrame
	shopTiles[i + 1] = t
end

function Hud.shop(open: boolean, rows: { { name: string, note: string, price: number } }, coins: number, hint: string)
	shopFrame.Visible = open
	shopHint.Text = hint
	for i, tile in shopTiles do
		local row = rows[i]
		tile.Visible = row ~= nil
		if row then
			local price = row.price
			local locked = coins < price or (i == 1 and price == 0)
			tile.Text = `{i}  {row.name}\n{row.note}`
			tile.TextColor3 = if locked then BRIGHT else IVORY
			tile.AutoButtonColor = not locked
		end
	end
end

Hud.shopTile = function(i: number)
	return shopTiles[i]
end

---------- map picker (rest only; HudView.mapBarRect — do not cover with wave/skip/party) ----------
local mapBarPos = HudView.mapBarRect(1280, 720)
local mapBar = box(gui, UDim2.new(1, -12, 0, mapBarPos.y), UDim2.fromOffset(mapBarPos.w, mapBarPos.h), Vector2.new(1, 0))
mapBar.Name = "MapBar"
mapBar.BackgroundColor3 = RAISED
mapBar.Visible = false
mapBar.ZIndex = 8
mapBar.Active = false
local mapPick: ((string) -> ())? = nil
local mapField = button(mapBar, "Zombie Field", UDim2.fromOffset(8, 4), UDim2.fromOffset(150, 28), Vector2.zero)
local mapIslands = button(mapBar, "The Islands", UDim2.fromOffset(166, 4), UDim2.fromOffset(150, 28), Vector2.zero)
local mapDelve = button(mapBar, "Dungeons", UDim2.fromOffset(324, 4), UDim2.fromOffset(178, 28), Vector2.zero)
onClick(mapField, function()
	if mapPick then
		mapPick("field")
	end
end)
onClick(mapIslands, function()
	if mapPick then
		mapPick("islands")
	end
end)
onClick(mapDelve, function()
	if mapPick then
		mapPick("delve")
	end
end)
function Hud.onMap(fn: ((string) -> ())?)
	mapPick = fn
end

function Hud.wave(wave: number, phase: string, seconds: number, mode: string?, floor: number?, area: string?)
	if mode == "delve" then
		waveBox.Visible = true
		waveText:set(if area then area else "Dungeons")
		waveNote.Text = `Floor {floor or 1}`
		skip.Visible = false
		mapBar.Visible = false
		return
	end
	waveBox.Visible = phase == "rest" or phase == "fight"
	waveText:set(if wave == 0 then "Zombie Waves" else `Wave {wave}`)
	waveNote.Text = if phase == "rest" then `Next wave in {seconds} s` elseif phase == "fight" then "Fight" else ""
	skip.Visible = phase == "rest" and not menuOpen
	mapBar.Visible = phase == "rest" and not menuOpen
end

---------- words in the middle ----------
local banner = Letters.new(gui, UDim2.fromScale(0, 0.24), UDim2.new(1, 0, 0, 50), 46, 0.5)
local small = text(gui, UDim2.new(0, 0, 0.24, 48), UDim2.new(1, 0, 0, 24), 20)
small.TextStrokeTransparency = 0.6
local bannerLeft = 0
function Hud.say(big: string, note: string?, seconds: number?)
	banner:set(big)
	small.Text = note or ""
	bannerLeft = seconds or 2.5
end

-- red around the edge when hurt, and a steady shade while down
local pain = Instance.new("Frame")
pain.Size = UDim2.fromScale(1, 1)
pain.BorderSizePixel = 0
pain.BackgroundColor3 = Color3.fromRGB(120, 24, 20)
pain.BackgroundTransparency = 1
pain.ZIndex = -5
pain.Parent = over
local painLeft, painHeld = 0, false
function Hud.hurt()
	painLeft = 0.3
end
function Hud.down(on: boolean)
	painHeld = on
end

---------- numbers and words over heads ----------
Damage.start(over)
Hud.number = Damage.show
type Float = { label: TextLabel, at: Vector3, age: number }
local floats: { Float } = {}
local nextFloat = 1
for i = 1, 24 do
	local label = text(over, UDim2.new(), UDim2.fromOffset(60, 20), 17)
	label.Font = Enum.Font.SourceSansBold
	label.AnchorPoint = Vector2.new(0.5, 0.5)
	label.TextStrokeTransparency = 0.2
	label.Visible = false
	floats[i] = { label = label, at = Vector3.zero, age = 9 }
end
function Hud.word(words: string, at: Vector3, color: Color3)
	local f = floats[nextFloat]
	nextFloat = nextFloat % #floats + 1
	f.at, f.age = at, 0
	f.label.Text = words
	f.label.TextColor3 = color
	f.label.Visible = true
end

---------- where blows come from ----------
-- 0 left, 1 right, 2 over, 3 low, as they look on the screen
local SIDES = { "<", ">", "^", "v" }
type Sign = { box: Frame, label: TextLabel }
local signs: { Sign } = {}
local signsUsed = 0
-- A red sign over a zombie about to strike: hold your guard that way.
function Hud.sign(at: Vector3, side: number)
	signsUsed += 1
	local s = signs[signsUsed]
	if not s then
		if signsUsed > 40 then
			return
		end
		local back = box(over, UDim2.new(), UDim2.fromOffset(22, 20), Vector2.new(0.5, 1))
		back.BackgroundColor3 = Color3.fromRGB(206, 70, 66)
		back.BackgroundTransparency = 0
		s = { box = back, label = text(back, UDim2.new(), UDim2.fromScale(1, 1), 19) }
		s.label.Font = Enum.Font.SourceSansBold
		s.label.TextColor3 = Color3.new(0, 0, 0)
		signs[signsUsed] = s
	end
	local spot, seen = (workspace.CurrentCamera :: Camera):WorldToViewportPoint(at)
	s.box.Visible = seen
	s.box.Position = UDim2.fromOffset(spot.X, spot.Y)
	s.label.Text = SIDES[side + 1]
end
function Hud.signsDone()
	for i = signsUsed + 1, #signs do
		signs[i].box.Visible = false
	end
	signsUsed = 0
end

-- The way your guard points: beside the mouse, or on the button of a touch screen.
local guide = box(over, UDim2.new(), UDim2.fromOffset(22, 20), Vector2.zero)
guide.BackgroundTransparency = 0
local guideText = text(guide, UDim2.new(), UDim2.fromScale(1, 1), 19)
guideText.Font = Enum.Font.SourceSansBold
guideText.TextColor3 = Color3.new(0, 0, 0)
function Hud.guard(side: number, blocking: boolean, mouse: Vector2?)
	guide.Visible = mouse ~= nil
	if mouse then
		guide.Position = UDim2.fromOffset(mouse.X + 14, mouse.Y + 10)
		guide.BackgroundColor3 = if blocking then Color3.fromRGB(159, 176, 200) else IVORY
		guideText.Text = SIDES[side + 1]
	end
	if TOUCH then
		Hud.block.Text = `Block {SIDES[side + 1]}`
	end
end

---------- names of friends ----------
local names: { [number]: { label: TextLabel, bar: Frame, fill: Frame } } = {}
function Hud.name(id: number, at: Vector3?, name: string?, note: string?, share: number?, held: boolean?)
	local row = names[id]
	if not row then
		if not at then
			return
		end
		local label = text(over, UDim2.new(), UDim2.fromOffset(220, 36), 15)
		label.AnchorPoint = Vector2.new(0.5, 1)
		label.TextStrokeTransparency = 0.5
		local bar = plate(over, UDim2.new(), UDim2.fromOffset(92, 9), Color3.new())
		bar.AnchorPoint = Vector2.new(0.5, 0)
		bar.Visible = false
		local fill = plate(bar, UDim2.new(), UDim2.fromScale(0, 1), Color3.fromRGB(127, 227, 255))
		row = { label = label, bar = bar, fill = fill }
		names[id] = row
	end
	if not at then
		row.label.Visible = false
		row.bar.Visible = false
		return
	end
	local spot, seen = (workspace.CurrentCamera :: Camera):WorldToViewportPoint(at)
	row.label.Visible = seen
	row.label.Position = UDim2.fromOffset(spot.X, spot.Y)
	row.label.Text = (name or "") .. (if note then "\n" .. note else "")
	row.label.TextColor3 = if held then Color3.fromRGB(127, 227, 255) elseif note then Color3.fromRGB(225, 75, 75) else IVORY
	local showBar = seen and share ~= nil and share > 0
	row.bar.Visible = showBar
	if showBar then
		local bw, bh = HudView.reviveBar(held == true)
		row.bar.Size = UDim2.fromOffset(bw, bh)
		row.bar.Position = UDim2.fromOffset(spot.X, spot.Y + 2)
		row.fill.Size = UDim2.new(math.clamp(share or 0, 0, 1), 0, 1, 0)
	end
end

---------- the party ----------
type Card = {
	box: Frame,
	portrait: ImageLabel,
	icon: ImageLabel,
	class: string?,
	name: Letters.Words,
	level: TextLabel,
	hurtNote: TextLabel,
	health: Frame,
	healthTrack: Frame,
	stamina: Frame,
	staminaTrack: Frame,
	mana: Frame,
	manaTrack: Frame,
	xp: Frame,
	xpTrack: Frame,
	sick: Frame,
	sickFill: Frame,
	sickText: TextLabel,
}
local cards: { Card } = {}
type Friend = {
	id: number?,
	name: string,
	class: string,
	level: number,
	health: number,
	stamina: number,
	mana: number?,
	xp: number,
	infection: number,
	down: number?,
	dead: boolean,
	selected: boolean?,
	hit: boolean?,
}
local CARD = 220
local partyClick: ((id: number) -> ())? = nil
local partyCycle: ((id: number) -> ())? = nil

function Hud.partyOrder(onPick: ((id: number) -> ())?)
	partyClick = onPick
end

function Hud.partyCycle(onCycle: ((id: number) -> ())?)
	partyCycle = onCycle
end

local function insetY(): number
	local ok, inset = pcall(function()
		return GuiService:GetGuiInset()
	end)
	if ok and typeof(inset) == "Vector2" then
		return inset.Y
	end
	return 58
end

-- Compact web-like rows. Faces stay readable. A hit flashes that card; low HP keeps a red edge.
function Hud.party(friends: { Friend })
	local y = HudView.partyTop(insetY())
	for i, friend in friends do
		local own = friend.selected == true
		local low = friend.health < 0.25 and not friend.dead
		local hit = friend.hit == true and not friend.dead
		local warn = low or hit
		-- Hit flash on top of the low-HP edge, including the blow that put them down.
		local tall = if own then 40 else 52
		local card = cards[i]
		if not card then
			local back = box(gui, UDim2.fromOffset(12, y), UDim2.fromOffset(CARD, tall), Vector2.zero)
			local portrait = Instance.new("ImageLabel")
			portrait.BackgroundTransparency = 1
			portrait.Position = UDim2.fromOffset(4, 3)
			portrait.Size = UDim2.fromOffset(34, 34)
			portrait.ScaleType = Enum.ScaleType.Crop
			portrait.Parent = back
			local icon = Instance.new("ImageLabel")
			icon.BackgroundTransparency = 1
			icon.Position = UDim2.fromOffset(42, 5)
			icon.Size = UDim2.fromOffset(18, 18)
			icon.ScaleType = Enum.ScaleType.Fit
			icon.Parent = back
			local level = text(back, UDim2.new(1, -70, 0, 4), UDim2.fromOffset(62, 16), 12)
			level.Font = Enum.Font.SourceSansSemibold
			level.TextXAlignment = Enum.TextXAlignment.Right
			local hurtNote = text(back, UDim2.new(1, -70, 0, 20), UDim2.fromOffset(62, 14), 11)
			hurtNote.Font = Enum.Font.SourceSansBold
			hurtNote.TextColor3 = WARN
			hurtNote.TextXAlignment = Enum.TextXAlignment.Right
			local healthTrack = plate(back, UDim2.fromOffset(42, 26), UDim2.new(1, -50, 0, 6), EMPTY)
			local health = plate(healthTrack, UDim2.new(), UDim2.fromScale(1, 1), RED)
			local staminaTrack = plate(back, UDim2.fromOffset(42, 34), UDim2.new(0.5, -28, 0, 3), EMPTY)
			local stamina = plate(staminaTrack, UDim2.new(), UDim2.fromScale(1, 1), SAGE)
			local manaTrack = plate(back, UDim2.new(0.5, 2, 0, 34), UDim2.new(0.5, -28, 0, 3), EMPTY)
			local mana = plate(manaTrack, UDim2.new(), UDim2.fromScale(1, 1), BLUE)
			local xpTrack = plate(back, UDim2.fromOffset(1, 37), UDim2.new(1, -2, 0, 2), EMPTY)
			local xp = plate(xpTrack, UDim2.new(), UDim2.fromScale(1, 1), XP_FILL)
			local sick = box(back, UDim2.new(1, 6, 0, 0), UDim2.fromOffset(104, 22), Vector2.zero)
			local sickFill = plate(sick, UDim2.new(), UDim2.fromScale(0, 1), SICK)
			local sickText = text(sick, UDim2.fromOffset(9, 0), UDim2.new(1, -9, 1, 0), 12)
			sickText.TextXAlignment = Enum.TextXAlignment.Left
			card = {
				box = back,
				portrait = portrait,
				icon = icon,
				name = Letters.new(back, UDim2.fromOffset(64, 4), UDim2.fromOffset(CARD - 140, 18), 15, 0),
				level = level,
				hurtNote = hurtNote,
				health = health,
				healthTrack = healthTrack,
				stamina = stamina,
				staminaTrack = staminaTrack,
				mana = mana,
				manaTrack = manaTrack,
				xp = xp,
				xpTrack = xpTrack,
				sick = sick,
				sickFill = sickFill,
				sickText = sickText,
			}
			cards[i] = card
			back.InputBegan:Connect(function(input)
				local right = input.UserInputType == Enum.UserInputType.MouseButton2
				local tap = input.UserInputType == Enum.UserInputType.Touch
				if (right or tap) and partyClick then
					local memberId = back:GetAttribute("MemberId")
					if type(memberId) == "number" and memberId < 0 then
						partyClick(memberId)
					end
				end
			end)
			portrait.InputBegan:Connect(function(input)
				if input.UserInputType == Enum.UserInputType.MouseButton1 and partyCycle then
					local memberId = back:GetAttribute("MemberId")
					if type(memberId) == "number" and memberId < 0 then
						partyCycle(memberId)
					end
				end
			end)
		end
		card.box.Visible = true
		card.box:SetAttribute("MemberId", friend.id or 0)
		card.box.Position = UDim2.fromOffset(12, y)
		card.box.Size = UDim2.fromOffset(CARD, tall)
		card.box.BackgroundColor3 = if hit then Color3.fromRGB(72, 28, 30) elseif low then WARN_FILL elseif own then RAISED else DARK
		local stroke = card.box:FindFirstChildOfClass("UIStroke")
		if stroke then
			stroke.Color = if hit then WARN elseif low then WARN elseif own then BRIGHT else LINE
			stroke.Thickness = if hit then 2 elseif low then 2 elseif own then 2 else 1
		end
		local fem = Looks.feminine(look)
		if card.class ~= friend.class or card.fem ~= fem then
			cropPortrait(card.portrait, friend.class, fem)
			card.class = friend.class
			card.fem = fem
		end
		card.portrait.ImageColor3 = if warn then Color3.fromRGB(255, 180, 180) else Color3.new(1, 1, 1)
		local emblem = `emblem_{friend.class}`
		if not Atlas.pics[emblem] then
			emblem = "emblem_knight"
		end
		Panels.picture(card.icon, emblem)
		card.name:set(if own then "◆ " .. friend.name else friend.name)
		card.level.Text = if friend.dead then "Dead" elseif friend.down then `Down {friend.down}s` else `Lv {friend.level}`
		card.hurtNote.Text = ""
		card.healthTrack.Visible = not own
		card.staminaTrack.Visible = not own
		card.manaTrack.Visible = not own and friend.mana ~= nil
		local xpLay = HudView.cardXpLayout(tall)
		card.xpTrack.Position = UDim2.fromOffset(xpLay.x, xpLay.y)
		card.xpTrack.Size = UDim2.new(1, -xpLay.right, 0, xpLay.h)
		card.health.Size = UDim2.fromScale(math.clamp(friend.health, 0, 1), 1)
		card.stamina.Size = UDim2.fromScale(math.clamp(friend.stamina, 0, 1), 1)
		card.mana.Size = UDim2.fromScale(math.clamp(friend.mana or 0, 0, 1), 1)
		card.xp.Size = UDim2.fromScale(math.clamp(friend.xp, 0, 1), 1)
		card.sick.Visible = friend.infection > 0 and not own and not friend.dead
		card.sickFill.Size = UDim2.fromScale(math.clamp(friend.infection / 100, 0, 1), 1)
		card.sickText.Text = `Infected {friend.infection}%`
		y += tall + 5
	end
	for i = #friends + 1, #cards do
		cards[i].box.Visible = false
	end
end

---------- the end of a run ----------
local board = box(gui, UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(400, 250), Vector2.new(0.5, 0.5))
board.Name = "OverBoard"
board.BackgroundColor3 = RAISED
board.Visible = false
board.ZIndex = 40
board.Active = true
local boardTitle = Letters.new(board, UDim2.fromOffset(0, 12), UDim2.new(1, 0, 0, 40), 36, 0.5)
local boardList = text(board, UDim2.fromOffset(20, 62), UDim2.new(1, -40, 1, -120), 17)
boardList.TextYAlignment = Enum.TextYAlignment.Top
local revive = button(board, "Revive party", UDim2.new(0.5, 0, 1, -58), UDim2.fromOffset(240, 36), Vector2.new(0.5, 1))
revive.Name = "ReviveParty"
revive.Visible = false
revive.ZIndex = 41
local again = button(board, "Play again", UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(150, 36), Vector2.new(0.5, 1))
again.ZIndex = 41
function Hud.over(heading: string?, lines: { string }, reviveCost: number?)
	board.Visible = heading ~= nil
	boardTitle:set(heading or "")
	boardList.Text = table.concat(lines, "\n")
	local offer = reviveCost ~= nil and reviveCost > 0
	revive.Visible = offer
	if offer then
		revive.Text = `Revive party — {reviveCost}`
		board.Size = UDim2.fromOffset(400, 300)
		boardList.Size = UDim2.new(1, -40, 1, -160)
	else
		board.Size = UDim2.fromOffset(400, 250)
		boardList.Size = UDim2.new(1, -40, 1, -120)
	end
end

---------- buttons ----------
Hud.touch = TOUCH
Hud.skip, Hud.again, Hud.revive = skip, again, revive
local function pad(label: string, right: number, up: number, size: number): TextButton
	local b = button(gui, label, UDim2.new(1, -right, 1, -up), UDim2.fromOffset(size, size), Vector2.new(0.5, 0.5))
	local round = Instance.new("UICorner")
	round.CornerRadius = UDim.new(0.5, 0)
	round.Parent = b
	b.Visible = TOUCH
	return b
end
-- placed around Roblox's own jump button in the corner
Hud.attack = pad("Attack", 190, 72, 88)
Hud.block = pad("Block", 172, 166, 68)
Hud.sprint = pad("Sprint", 280, 60, 64)
Hud.crouch = pad("Crouch", 360, 110, 64)
Hud.help = button(gui, if TOUCH then "Hold to help up" else "Hold F to help up", UDim2.new(0.5, 0, 0.68, 0), UDim2.fromOffset(190, 44), Vector2.new(0.5, 0.5))
Hud.help.Visible = false
local interact = Instance.new("ImageButton")
interact.Name = "Use"
interact.BackgroundTransparency = 1
interact.Position = UDim2.new(0.5, 0, 0.55, 0)
interact.Size = UDim2.fromOffset(72, 72)
interact.AnchorPoint = Vector2.new(0.5, 0.5)
interact.Visible = false
interact.Parent = gui
Panels.picture(interact, "prop_supply_post")
Letters.new(interact, UDim2.new(0.5, 0, 1, 4), UDim2.fromOffset(80, 18), 13, 0.5):set("Use")
Hud.interact = interact

function Hud.interactNear(show: boolean)
	interact.Visible = show and TOUCH
end

local loading = text(gui, UDim2.fromScale(0, 0.6), UDim2.new(1, 0, 0, 30), 22)
function Hud.loading(words: string?)
	loading.Visible = words ~= nil
	loading.TextWrapped = true
	loading.Text = words or ""
end

-- off-screen marker for the gamble chest
local edge = text(gui, UDim2.new(0.5, 0, 0, 96), UDim2.fromOffset(260, 22), 15)
edge.AnchorPoint = Vector2.new(0.5, 0)
edge.TextColor3 = GOLD
edge.Visible = false

function Hud.gamblePointer(at: Vector3?)
	if not at then
		edge.Visible = false
		return
	end
	local camera = workspace.CurrentCamera :: Camera
	local spot, onScreen = camera:WorldToViewportPoint(at)
	edge.Visible = true
	if onScreen and spot.Z > 0 and spot.X > 40 and spot.X < camera.ViewportSize.X - 40 and spot.Y > 60 and spot.Y < camera.ViewportSize.Y - 120 then
		edge.Position = UDim2.fromOffset(spot.X, spot.Y - 40)
		edge.Text = "MYSTERY CHEST"
	else
		edge.Position = UDim2.new(0.5, 0, 0, 96)
		edge.Text = "MYSTERY CHEST →"
	end
end

function Hud.frame(dt: number)
	Hud.heldFollow()
	fitScale()
	shopFrame.Position = UDim2.new(0.5, 0, 1, -(16 + belt.Size.Y.Offset + 8))
	bannerLeft -= dt
	local clear = math.clamp(1 - bannerLeft / 0.5, 0, 1)
	banner:fade(clear)
	small.TextTransparency, small.TextStrokeTransparency = clear, 0.6 + clear * 0.4
	painLeft = math.max(0, painLeft - dt)
	-- Brief edge of red when the body you hold is hit; a light hold while that body is down. Never a solid wash.
	pain.BackgroundTransparency = if painHeld then 0.86 else 1 - painLeft * 0.55
	Damage.frame(dt)
	local camera = workspace.CurrentCamera :: Camera
	for _, f in floats do
		if f.age < 0.7 then
			f.age += dt
			local spot, seen = camera:WorldToViewportPoint(f.at)
			f.label.Visible = seen and f.age < 0.7
			f.label.Position = UDim2.fromOffset(spot.X, spot.Y - f.age * 50)
			f.label.TextTransparency = math.clamp((f.age - 0.4) / 0.3, 0, 1)
		end
	end
end

---------- companion orders (web js/54-orders.js two-column RimWorld list) ----------
local orderBox = box(gui, UDim2.new(0.5, 0, 0, 80), UDim2.fromOffset(OrdersMenu.COL * 2 + 24, 280), Vector2.new(0.5, 0))
orderBox.BackgroundColor3 = RAISED
orderBox.Visible = false
orderBox.ZIndex = 8
local orderTitle = text(orderBox, UDim2.fromOffset(16, 6), UDim2.fromOffset(230, 28), 22)
orderTitle.Font = Enum.Font.SourceSansBold
orderTitle.TextColor3 = IVORY
orderTitle.TextXAlignment = Enum.TextXAlignment.Left
orderTitle.Active = true
local orderHint = text(orderBox, UDim2.new(1, -12, 0, 10), UDim2.fromOffset(260, 18), 11)
orderHint.TextColor3 = BRIGHT
orderHint.TextXAlignment = Enum.TextXAlignment.Right
orderHint.Text = "Click here: next   Shift + click: everyone"
local orderSim = text(orderBox, UDim2.fromOffset(16, -2), UDim2.fromOffset(200, 12), 10)
orderSim.Text = ""
orderSim.TextColor3 = Color3.fromRGB(127, 227, 255)
orderSim.TextXAlignment = Enum.TextXAlignment.Left
local orderPick: ((id: string, extra: any, everyone: boolean) -> ())? = nil
local orderOnTitle: (() -> ())? = nil
local orderCells: { Instance } = {}

local function paintOrderRow(parent: Instance, r: any, x: number, y: number)
	local chosen = r.on == true
	local off = type(r.off) == "string" and r.off ~= ""
	local b = Instance.new("TextButton")
	b.BackgroundColor3 = if chosen then Color3.fromRGB(58, 58, 62) else RAISED
	b.BackgroundTransparency = if chosen or r.value == true then 0 else 1
	b.BorderSizePixel = 0
	b.Position = UDim2.fromOffset(x, y)
	b.Size = UDim2.fromOffset(OrdersMenu.COL, OrdersMenu.ROW - 2)
	b.Font = Enum.Font.SourceSans
	b.TextSize = 13
	b.TextColor3 = if off then Color3.fromRGB(110, 110, 112) else IVORY
	b.TextXAlignment = Enum.TextXAlignment.Left
	b.Text = "  " .. r.label
	b.AutoButtonColor = not off
	b.Parent = parent
	if chosen then
		local tick = Instance.new("Frame")
		tick.BackgroundColor3 = Color3.fromRGB(127, 227, 255)
		tick.BorderSizePixel = 0
		tick.Size = UDim2.fromOffset(4, OrdersMenu.ROW - 2)
		tick.Parent = b
	end
	local side = r.off or r.text or ""
	if r.group == "own" then
		local bx = Instance.new("Frame")
		bx.BackgroundTransparency = 1
		bx.BorderColor3 = if off then Color3.fromRGB(110, 110, 112) else IVORY
		bx.BorderSizePixel = 1
		bx.Position = UDim2.new(1, -22, 0, 6)
		bx.Size = UDim2.fromOffset(12, 12)
		bx.Parent = b
		if r.value then
			local fill = Instance.new("Frame")
			fill.BackgroundColor3 = Color3.fromRGB(126, 224, 126)
			fill.BorderSizePixel = 0
			fill.Position = UDim2.fromOffset(3, 3)
			fill.Size = UDim2.fromOffset(7, 7)
			fill.Parent = bx
		end
	elseif side ~= "" then
		local s = Instance.new("TextLabel")
		s.BackgroundTransparency = 1
		s.Position = UDim2.new(1, -10, 0, 0)
		s.Size = UDim2.new(0, 120, 1, 0)
		s.AnchorPoint = Vector2.new(1, 0)
		s.Font = Enum.Font.SourceSans
		s.TextSize = 12
		s.TextColor3 = if off then Color3.fromRGB(110, 110, 112) else Color3.fromRGB(191, 227, 238)
		s.TextXAlignment = Enum.TextXAlignment.Right
		s.Text = side
		s.Parent = b
	end
	b.Activated:Connect(function()
		if off then
			return
		end
		local everyone = UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) or UserInputService:IsKeyDown(Enum.KeyCode.RightShift)
		if orderPick then
			orderPick(r.id, r.next, everyone)
		end
		if r.next == nil and not r.pick then
			orderBox.Visible = false
		end
	end)
	table.insert(orderCells, b)
end

function Hud.ordersOpen(title: string, rows: { any }, onPick: (id: string, extra: any, everyone: boolean) -> (), onTitle: (() -> ())?)
	orderBox.Visible = true
	orderTitle.Text = title
	orderPick = onPick
	orderOnTitle = onTitle
	for _, child in orderCells do
		child:Destroy()
	end
	table.clear(orderCells)
	local cam = workspace.CurrentCamera
	local vw = if cam then cam.ViewportSize.X else 1280
	local vh = if cam then cam.ViewportSize.Y else 720
	local L = OrdersMenu.layout(rows, vw * 0.5 - 20, 120, vw, vh)
	orderBox.Size = UDim2.fromOffset(L.w, L.h)
	orderBox.Position = UDim2.fromOffset(L.x, L.y)
	orderBox.AnchorPoint = Vector2.zero
	for _, o in L.out do
		if o.head then
			local h = Instance.new("TextLabel")
			h.BackgroundTransparency = 1
			h.Position = UDim2.fromOffset(o.x - L.x, o.y - L.y)
			h.Size = UDim2.fromOffset(o.w, o.h)
			h.Font = Enum.Font.SourceSansBold
			h.TextSize = 10
			h.TextColor3 = BRIGHT
			h.TextXAlignment = Enum.TextXAlignment.Left
			h.Text = o.head
			h.Parent = orderBox
			table.insert(orderCells, h)
		elseif o.row then
			paintOrderRow(orderBox, o.row, o.x - L.x, o.y - L.y)
		end
	end
end

orderTitle.InputBegan:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.MouseButton1 and orderOnTitle then
		orderOnTitle()
	end
end)

function Hud.ordersToggle()
	orderBox.Visible = not orderBox.Visible
end

function Hud.ordersClose()
	orderBox.Visible = false
end

function Hud.ordersShown(): boolean
	return orderBox.Visible
end

function Hud.ordersPickHint(msg: string)
	orderHint.Text = msg
end

---------- F3: frame drops vs server motion tugs ----------
local perfOn = false
local perfLabel: TextLabel? = nil
local perfAccum, perfFrames, perfHitch = 0.0, 0, 0
local perfKeep, perfLerp, perfHard = 0, 0, 0

local function perfBox(): TextLabel
	if perfLabel then
		return perfLabel
	end
	local layer = Instance.new("ScreenGui")
	layer.Name = "Perf"
	layer.ResetOnSpawn = false
	layer.IgnoreGuiInset = true
	layer.DisplayOrder = 20
	layer.Parent = gui.Parent
	local label = Instance.new("TextLabel")
	label.BackgroundColor3 = Color3.fromRGB(12, 12, 14)
	label.BackgroundTransparency = 0.2
	label.BorderSizePixel = 0
	label.Position = UDim2.new(1, -16, 0, 72)
	label.Size = UDim2.fromOffset(280, 132)
	label.AnchorPoint = Vector2.new(1, 0)
	label.Font = Enum.Font.Code
	label.TextSize = 14
	label.TextColor3 = IVORY
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.TextYAlignment = Enum.TextYAlignment.Top
	label.Text = ""
	label.Visible = false
	label.Parent = layer
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 10)
	pad.PaddingTop = UDim.new(0, 8)
	pad.Parent = label
	perfLabel = label
	return label
end

function Hud.perfToggle(): boolean
	perfOn = not perfOn
	perfBox().Visible = perfOn
	if perfOn then
		perfAccum, perfFrames, perfHitch = 0, 0, 0
		perfKeep, perfLerp, perfHard = 0, 0, 0
		perfBox().Text = "PERF  measuring…\nF3 hide"
	end
	return perfOn
end

function Hud.perfSample(dt: number, mode: string, err: number)
	if not perfOn then
		return
	end
	perfAccum += dt
	perfFrames += 1
	if dt > 1 / 40 then
		perfHitch += 1
	end
	if mode == "hard" then
		perfHard += 1
	elseif mode == "lerp" then
		perfLerp += 1
	else
		perfKeep += 1
	end
	if perfAccum < 0.5 then
		return
	end
	local fps = perfFrames / perfAccum
	local ms = perfAccum / perfFrames * 1000
	perfBox().Text =
		string.format(
			"PERF  %.0f fps  %.1f ms\nhitch %d in %.1fs  = dropped frames\nSNAP  keep %d  lerp %d  hard %d\nerr %.2f tiles  = server tug\nlerp/hard while walking = motion hitch\nhitch with keep = GPU/CPU spike\nF3 hide",
			fps,
			ms,
			perfHitch,
			perfAccum,
			perfKeep,
			perfLerp,
			perfHard,
			err
		)
	perfAccum, perfFrames, perfHitch = 0, 0, 0
	perfKeep, perfLerp, perfHard = 0, 0, 0
end

---------- F4 DEV kit (web js/52-devlab.js). Visible god toggle + All spells. Does not write saves. ----------
local devOn = false
local godOn = false
local allSpellsOn = false
local devLayer: Frame? = nil
local godBtn: TextButton? = nil
local allBtn: TextButton? = nil
local devAct: ((string, any) -> ())? = nil

local function paintDev()
	if godBtn then
		godBtn.Text = if godOn then "God mode  ON" else "God mode  OFF"
		godBtn.BackgroundColor3 = if godOn then SAGE else DARK
	end
	if allBtn then
		allBtn.Text = if allSpellsOn then "All spells  ON" else "All spells"
		allBtn.BackgroundColor3 = if allSpellsOn then SAGE else DARK
	end
end

local function fillSpellList(list: ScrollingFrame)
	for _, child in list:GetChildren() do
		if child:IsA("TextButton") then
			child:Destroy()
		end
	end
	for _, id in Dev.spellIds() do
		local b = button(list, id:gsub("_", " "), UDim2.new(), UDim2.new(1, -8, 0, 24), Vector2.zero)
		b.Size = UDim2.new(1, -8, 0, 24)
		b.TextXAlignment = Enum.TextXAlignment.Left
		b.TextSize = 15
		b.Activated:Connect(function()
			if devAct then
				devAct("spell", id)
			end
		end)
	end
end

local function ensureDev(): Frame
	if devLayer then
		return devLayer
	end
	local panel = box(gui, UDim2.new(0, 16, 0.5, 0), UDim2.fromOffset(280, 420), Vector2.new(0, 0.5))
	panel.Name = "DevKit"
	panel.Visible = false
	panel.ZIndex = 40
	local title = text(panel, UDim2.fromOffset(12, 8), UDim2.new(1, -24, 0, 22), 18)
	title.Font = Enum.Font.SourceSansSemibold
	title.Text = "DEV  F4"
	title.TextXAlignment = Enum.TextXAlignment.Left
	local note = text(panel, UDim2.fromOffset(12, 30), UDim2.new(1, -24, 0, 40), 13)
	note.Text = Dev.note()
	note.TextWrapped = true
	note.TextXAlignment = Enum.TextXAlignment.Left
	note.TextYAlignment = Enum.TextYAlignment.Top
	godBtn = button(panel, "God mode  OFF", UDim2.fromOffset(12, 78), UDim2.new(1, -24, 0, 32), Vector2.zero)
	godBtn.Activated:Connect(function()
		if devAct then
			devAct("god", not godOn)
		end
	end)
	allBtn = button(panel, "All spells", UDim2.fromOffset(12, 116), UDim2.new(1, -24, 0, 32), Vector2.zero)
	allBtn.Activated:Connect(function()
		if devAct then
			devAct("allSpells", true)
		end
	end)
	local list = Instance.new("ScrollingFrame")
	list.Name = "Spells"
	list.BackgroundTransparency = 1
	list.BorderSizePixel = 0
	list.Position = UDim2.fromOffset(8, 156)
	list.Size = UDim2.new(1, -16, 1, -164)
	list.ScrollBarThickness = 6
	list.AutomaticCanvasSize = Enum.AutomaticSize.Y
	list.CanvasSize = UDim2.new()
	list.Parent = panel
	local lay = Instance.new("UIListLayout")
	lay.Padding = UDim.new(0, 2)
	lay.Parent = list
	fillSpellList(list)
	devLayer = panel
	paintDev()
	return panel
end

function Hud.devCasting(on: boolean?): boolean
	if on ~= nil then
		allSpellsOn = on == true
		paintDev()
	end
	return allSpellsOn
end

function Hud.devGod(on: boolean?): boolean
	if on ~= nil then
		godOn = on == true
		paintDev()
	end
	return godOn
end

function Hud.devToggle(onAct: ((string, any) -> ())?)
	devAct = onAct or devAct
	devOn = not devOn
	ensureDev().Visible = devOn
	paintDev()
end

---------- musket / glyph strip (keys match js/01-config.js) ----------
local gunBar = box(gui, UDim2.new(0.5, 0, 1, -16 - beltLay.beltH - 8), UDim2.fromOffset(520, 28), Vector2.new(0.5, 1))
gunBar.BackgroundColor3 = RAISED
gunBar.Visible = false
local gunText = text(gunBar, UDim2.fromOffset(8, 2), UDim2.new(1, -16, 1, -4), 16)
gunText.Font = Enum.Font.SourceSansSemibold
function Hud.gun(line: string?)
	if not line or line == "" then
		gunBar.Visible = false
		return
	end
	gunBar.Visible = true
	gunText.Text = line
end

-- Web js/27-musket.js drawMusketLoadHud: five step tiles + pan gauge.
local MUSKET_STEPS = {
	{ key = "R", label = "Cock" },
	{ key = "G", label = "Prime pan" },
	{ key = "R", label = "Powder" },
	{ key = "G", label = "Ram ball" },
	{ key = "R", label = "Full cock" },
}
local mkFolder = Instance.new("Frame")
mkFolder.Name = "MusketLoad"
mkFolder.BackgroundTransparency = 1
mkFolder.AnchorPoint = Vector2.new(0.5, 0)
mkFolder.Position = UDim2.new(0.5, 0, 1, -16 - beltLay.beltH - 86)
mkFolder.Size = UDim2.fromOffset(390, 64)
mkFolder.Visible = false
mkFolder.Parent = gui
local mkTiles: { Frame } = {}
local mkKeys: { TextLabel } = {}
local mkLabs: { TextLabel } = {}
local mkFills: { Frame } = {}
for i = 1, 5 do
	local tile = box(mkFolder, UDim2.fromOffset((i - 1) * 78, 0), UDim2.fromOffset(74, 38), Vector2.new(0, 0))
	tile.BackgroundColor3 = RAISED
	mkTiles[i] = tile
	local k = text(tile, UDim2.fromOffset(0, 2), UDim2.new(1, 0, 0, 16), 14)
	k.Font = Enum.Font.SourceSansSemibold
	k.TextXAlignment = Enum.TextXAlignment.Center
	k.Text = MUSKET_STEPS[i].key
	mkKeys[i] = k
	local lab = text(tile, UDim2.fromOffset(0, 18), UDim2.new(1, 0, 0, 16), 11)
	lab.TextXAlignment = Enum.TextXAlignment.Center
	lab.Text = MUSKET_STEPS[i].label
	mkLabs[i] = lab
	local fill = plate(tile, UDim2.fromOffset(2, 2), UDim2.new(0, 0, 1, -4), Color3.fromRGB(90, 90, 94))
	fill.ZIndex = 0
	mkFills[i] = fill
end
local mkPan = box(mkFolder, UDim2.fromOffset(0, 42), UDim2.fromOffset(390, 18), Vector2.new(0, 0))
mkPan.BackgroundColor3 = FACE
mkPan.Visible = false
local mkSweet = plate(mkPan, UDim2.fromOffset(0, 1), UDim2.fromOffset(40, 16), SAGE)
local mkPour = plate(mkPan, UDim2.fromOffset(2, 6), UDim2.fromOffset(0, 6), IVORY)
local mkNote = text(gui, UDim2.new(0.5, 0, 1, -16 - beltLay.beltH - 100), UDim2.fromOffset(420, 16), 13)
mkNote.AnchorPoint = Vector2.new(0.5, 1)
mkNote.Visible = false

function Hud.musket(ld: any?)
	if not ld or ld.loaded == true then
		mkFolder.Visible = false
		mkPan.Visible = false
		mkNote.Visible = false
		return
	end
	mkFolder.Visible = true
	local step = ld.step or 0
	local act = ld.act or ""
	local bad = ld.charge ~= "ok" and act == ""
	for i = 1, 5 do
		local now = i - 1 == step and not bad
		local done = i - 1 < step
		mkTiles[i].BackgroundColor3 = if now then Color3.fromRGB(70, 70, 74) elseif done then Color3.fromRGB(55, 58, 50) else RAISED
		mkKeys[i].TextColor3 = if now or done then IVORY else BRIGHT
		mkLabs[i].TextColor3 = if now or done then IVORY else BRIGHT
		if now and act ~= "" and act ~= "pan" and (ld.dur or 0) > 0 then
			mkFills[i].Size = UDim2.new(math.clamp(1 - (ld.t or 0) / ld.dur, 0, 1), -4, 1, -4)
			mkFills[i].Visible = true
		else
			mkFills[i].Visible = false
		end
	end
	if act == "pan" then
		mkPan.Visible = true
		local max = 0.55 * 1.6
		local pan = math.clamp(ld.pan or 0, 0, max)
		local tol = 0.12
		local sweet0 = math.max(0, (0.55 - tol) / max)
		mkSweet.Position = UDim2.fromScale(sweet0, 0)
		mkSweet.Size = UDim2.new((2 * tol) / max, 0, 1, -2)
		mkPour.Size = UDim2.new(pan / max, -2, 0, 6)
		mkNote.Visible = true
		mkNote.Text = "Let go in the green"
	else
		mkPan.Visible = false
		if bad then
			mkNote.Visible = true
			mkNote.Text = if ld.charge == "low" then "Too little powder: press X to dump" else "Too much powder: press X to dump"
		elseif act == "dump" then
			mkNote.Visible = true
			mkNote.Text = "Dumping powder and ball"
		else
			mkNote.Visible = false
		end
	end
end

-- Web js/27-runes.js drawRuneHud: Explosive / Piercing / Volley tiles.
local RUNE_STEPS = {
	{ key = "R", label = "Explosive", col = Color3.fromRGB(255, 138, 61) },
	{ key = "G", label = "Piercing", col = Color3.fromRGB(127, 227, 255) },
	{ key = "X", label = "Volley", col = Color3.fromRGB(199, 155, 255) },
}
local rnFolder = Instance.new("Frame")
rnFolder.Name = "Runes"
rnFolder.BackgroundTransparency = 1
rnFolder.AnchorPoint = Vector2.new(0.5, 0)
rnFolder.Position = UDim2.new(0.5, 0, 1, -16 - beltLay.beltH - 50)
rnFolder.Size = UDim2.fromOffset(288, 38)
rnFolder.Visible = false
rnFolder.Parent = gui
local rnTiles: { Frame } = {}
local rnKeys: { TextLabel } = {}
local rnLabs: { TextLabel } = {}
local rnFills: { Frame } = {}
for i = 1, 3 do
	local tile = box(rnFolder, UDim2.fromOffset((i - 1) * 96, 0), UDim2.fromOffset(92, 38), Vector2.new(0, 0))
	tile.BackgroundColor3 = RAISED
	rnTiles[i] = tile
	local k = text(tile, UDim2.fromOffset(0, 2), UDim2.new(1, 0, 0, 16), 14)
	k.Font = Enum.Font.SourceSansSemibold
	k.TextXAlignment = Enum.TextXAlignment.Center
	k.Text = RUNE_STEPS[i].key
	k.TextColor3 = RUNE_STEPS[i].col
	rnKeys[i] = k
	local lab = text(tile, UDim2.fromOffset(0, 18), UDim2.new(1, 0, 0, 16), 11)
	lab.TextXAlignment = Enum.TextXAlignment.Center
	lab.Text = RUNE_STEPS[i].label
	rnLabs[i] = lab
	local fill = plate(tile, UDim2.fromOffset(2, 2), UDim2.new(0, 0, 1, -4), Color3.fromRGB(90, 90, 94))
	fill.ZIndex = 0
	rnFills[i] = fill
end

function Hud.runes(st: any?)
	if not st then
		rnFolder.Visible = false
		return
	end
	rnFolder.Visible = true
	local list = st.list or ""
	local act = st.act or ""
	local ids = { "explode", "pierce", "volley" }
	for i, id in ids do
		local n = 0
		for token in string.gmatch(list, "[^,]+") do
			if token == id then
				n += 1
			end
		end
		local now = act == id
		rnKeys[i].Text = RUNE_STEPS[i].key .. (if n > 0 then `  ×{n}` else "")
		if now and (st.dur or 0) > 0 then
			rnFills[i].Size = UDim2.new(math.clamp(1 - (st.t or 0) / st.dur, 0, 1), -4, 1, -4)
			rnFills[i].Visible = true
		else
			rnFills[i].Visible = false
		end
	end
end

function Hud.bayonet(line: string?)
	if not line or line == "" then
		if gunText.Text:find("BAYONET") then
			gunBar.Visible = false
		end
		return
	end
	gunBar.Visible = true
	gunText.Text = line
end

---------- satchel (Tab) — web js/09-panels.js 7×7 grid + eq slots ----------
local satchelOpen = false
local settingsOpen = false
local packPick: ((number) -> ())? = nil
local invAct: ((string, any, any) -> ())? = nil
local settings: Frame
local CELL = 26
local GRID = 7
local satchel = box(gui, UDim2.new(0, 16, 0, 64), UDim2.fromOffset(320, 520), Vector2.new(0, 0))
satchel.Name = "Satchel"
satchel.Visible = false
satchel.ZIndex = 8
local satchelTitle = text(satchel, UDim2.fromOffset(16, 10), UDim2.new(1, -32, 0, 28), 22)
satchelTitle.Font = Enum.Font.SourceSansSemibold
satchelTitle.Text = "SATCHEL"
satchelTitle.TextXAlignment = Enum.TextXAlignment.Left
local SLOT_KEYS = { "weapon", "secondary", "offhand", "body" }
local SLOT_LABELS = { "PRIMARY", "SECONDARY", "TORCH", "BODY" }
local slotBtns: { TextButton } = {}
local slotVals: { TextLabel } = {}
for i, key in SLOT_KEYS do
	local col = (i - 1) % 2
	local row = (i - 1) // 2
	local r = button(satchel, "", UDim2.fromOffset(16 + col * 148, 44 + row * 52), UDim2.fromOffset(140, 46), Vector2.zero)
	r.BackgroundColor3 = FACE
	r.AutoButtonColor = true
	local lab = text(r, UDim2.fromOffset(6, 2), UDim2.new(1, -12, 0, 14), 11)
	lab.Text = SLOT_LABELS[i]
	lab.TextColor3 = BRIGHT
	lab.TextXAlignment = Enum.TextXAlignment.Left
	local val = text(r, UDim2.fromOffset(6, 18), UDim2.new(1, -12, 0, 22), 14)
	val.TextXAlignment = Enum.TextXAlignment.Left
	val.TextTruncate = Enum.TextTruncate.AtEnd
	slotVals[i] = val
	slotBtns[i] = r
	r.MouseButton1Click:Connect(function()
		if invAct then
			invAct("slot", key, nil)
		end
	end)
end
local gridHead = text(satchel, UDim2.fromOffset(16, 152), UDim2.new(1, -32, 0, 16), 12)
gridHead.Text = "GRID 7 × 7"
gridHead.TextColor3 = BRIGHT
gridHead.TextXAlignment = Enum.TextXAlignment.Left
local gridOrigin = Vector2.new(16, 172)
local gridCells: { { TextButton } } = {}
for y = 0, GRID - 1 do
	gridCells[y + 1] = {}
	for x = 0, GRID - 1 do
		local b = button(
			satchel,
			"",
			UDim2.fromOffset(gridOrigin.X + x * CELL, gridOrigin.Y + y * CELL),
			UDim2.fromOffset(CELL - 1, CELL - 1),
			Vector2.zero
		)
		b.BackgroundColor3 = FACE
		b.BackgroundTransparency = 0.35
		b.ZIndex = 6
		b.TextSize = 10
		b.AutoButtonColor = true
		b.MouseButton1Click:Connect(function()
			if invAct then
				invAct("pick", x, y)
			end
		end)
		b.MouseButton2Click:Connect(function()
			if invAct then
				invAct("use", x, y)
			end
		end)
		gridCells[y + 1][x + 1] = b
	end
end
local satchelHint = text(satchel, UDim2.fromOffset(16, 360), UDim2.new(1, -32, 0, 48), 12)
satchelHint.Text = "Click: pick / place\nRight click: use or equip\nR: rotate   Tab: close"
satchelHint.TextColor3 = BRIGHT
satchelHint.TextXAlignment = Enum.TextXAlignment.Left
satchelHint.TextYAlignment = Enum.TextYAlignment.Top
local heldNote = text(satchel, UDim2.fromOffset(16, 412), UDim2.new(1, -32, 0, 22), 14)
heldNote.TextXAlignment = Enum.TextXAlignment.Left
heldNote.TextColor3 = GOLD
local packLayer = Instance.new("Frame")
packLayer.Name = "Items"
packLayer.BackgroundTransparency = 1
packLayer.BorderSizePixel = 0
packLayer.Position = UDim2.fromOffset(gridOrigin.X, gridOrigin.Y)
packLayer.Size = UDim2.fromOffset(GRID * CELL, GRID * CELL)
packLayer.ZIndex = 5
packLayer.Active = false
pcall(function()
	(packLayer :: any).Interactable = false
end)
packLayer.Parent = satchel
local itemBoxes: { Frame } = {}
local ghost = Instance.new("TextLabel")
ghost.Name = "HeldGhost"
ghost.BackgroundColor3 = GOLD
ghost.BackgroundTransparency = 0.12
ghost.BorderSizePixel = 0
ghost.AnchorPoint = Vector2.new(0.5, 0.5)
ghost.Size = UDim2.fromOffset(CELL * 2, CELL)
ghost.Font = Enum.Font.SourceSansBold
ghost.TextSize = 12
ghost.TextColor3 = DARK
ghost.TextWrapped = true
ghost.Visible = false
ghost.ZIndex = 40
ghost.Parent = gui
local ghostStroke = Instance.new("UIStroke")
ghostStroke.Color = IVORY
ghostStroke.Thickness = 2
ghostStroke.Parent = ghost
local lastBag: any = nil

function Hud.satchelShown(): boolean
	return satchelOpen
end

function Hud.settingsShown(): boolean
	return settingsOpen
end

function Hud.menuShown(): boolean
	return menuOpen
end

function Hud.onInv(fn: ((string, any, any) -> ())?)
	invAct = fn
end

function Hud.toggleSatchel(onPick: ((number) -> ())?)
	if settingsOpen then
		settingsOpen = false
		settings.Visible = false
	end
	if menuOpen then
		return
	end
	satchelOpen = not satchelOpen
	satchel.Visible = satchelOpen
	if onPick then
		packPick = onPick
	end
	if not satchelOpen then
		ghost.Visible = false
		lastBag = nil
		if invAct then
			invAct("close", nil, nil)
		end
	end
end

function Hud.closeOverlays()
	if satchelOpen and invAct then
		invAct("close", nil, nil)
	end
	satchelOpen = false
	satchel.Visible = false
	ghost.Visible = false
	lastBag = nil
	settingsOpen = false
	settings.Visible = false
end

local function hideItemBoxes()
	for _, f in itemBoxes do
		f.Visible = false
	end
end

local function itemBoxAt(i: number): Frame
	local f = itemBoxes[i]
	if f then
		return f
	end
	f = Instance.new("Frame")
	f.BackgroundColor3 = RAISED
	f.BackgroundTransparency = 0.08
	f.BorderSizePixel = 0
	f.ZIndex = 5
	f.Active = false
	pcall(function()
		(f :: any).Interactable = false
	end)
	local stroke = Instance.new("UIStroke")
	stroke.Color = BRIGHT
	stroke.Thickness = 2
	stroke.Parent = f
	local lab = Instance.new("TextLabel")
	lab.Name = "Name"
	lab.BackgroundTransparency = 1
	lab.Size = UDim2.fromScale(1, 1)
	lab.Font = Enum.Font.SourceSansBold
	lab.TextSize = 11
	lab.TextColor3 = IVORY
	lab.TextWrapped = true
	lab.ZIndex = 6
	lab.Parent = f
	f.Parent = packLayer
	itemBoxes[i] = f
	return f
end

function Hud.satchel(data: any?)
	if not satchelOpen or not data then
		return
	end
	local names = {
		data.primary or "—",
		data.secondary or "—",
		if data.torch then "Torch" else "—",
		data.body or "—",
	}
	for i, val in slotVals do
		val.Text = names[i]
	end
	for y = 0, GRID - 1 do
		for x = 0, GRID - 1 do
			local b = gridCells[y + 1][x + 1]
			b.Text = ""
			b.BackgroundColor3 = FACE
		end
	end
	hideItemBoxes()
	local n = 0
	local bag = { inv = data.cells or {}, gw = GRID, gh = GRID }
	for _, e in bag.inv do
		n += 1
		local w, h = Inv.dims(e.id, e.rot or 0)
		e.w, e.h = w, h
		local box = itemBoxAt(n)
		box.Visible = true
		box.Position = UDim2.fromOffset(e.x * CELL, e.y * CELL)
		box.Size = UDim2.fromOffset(w * CELL - 1, h * CELL - 1)
		local lab = box:FindFirstChild("Name")
		if lab and lab:IsA("TextLabel") then
			lab.Text = Gear.displayName(e.id)
		end
		for dy = 0, h - 1 do
			for dx = 0, w - 1 do
				local cx, cy = e.x + dx, e.y + dy
				if cx >= 0 and cy >= 0 and cx < GRID and cy < GRID then
					gridCells[cy + 1][cx + 1].BackgroundColor3 = RAISED
				end
			end
		end
	end
	gridHead.Text = `GRID 7 × 7   ·   {n} ITEMS`
	lastBag = data
	if data.held then
		local w, h = Inv.dims(data.held.id, data.held.rot or 0)
		local label = `{Gear.displayName(data.held.id)}{if data.held.rot == 1 then " ↻" else ""}`
		heldNote.Text = `Holding {label}`
		ghost.Text = label
		ghost.Size = UDim2.fromOffset(math.max(CELL, w * CELL), math.max(CELL, h * CELL))
		ghost.Visible = true
		Hud.heldFollow()
	else
		heldNote.Text = ""
		ghost.Visible = false
	end
end

local function paintHeldTarget()
	if not lastBag or not lastBag.held or not satchelOpen then
		return
	end
	local held = lastBag.held
	local w, h = Inv.dims(held.id, held.rot or 0)
	local bag = { inv = lastBag.cells or {}, gw = GRID, gh = GRID }
	for y = 0, GRID - 1 do
		for x = 0, GRID - 1 do
			gridCells[y + 1][x + 1].BackgroundColor3 = FACE
		end
	end
	for _, e in bag.inv do
		local ew, eh = Inv.dims(e.id, e.rot or 0)
		for dy = 0, eh - 1 do
			for dx = 0, ew - 1 do
				local cx, cy = e.x + dx, e.y + dy
				if cx >= 0 and cy >= 0 and cx < GRID and cy < GRID then
					gridCells[cy + 1][cx + 1].BackgroundColor3 = RAISED
				end
			end
		end
	end
	local origin = gridCells[1][1].AbsolutePosition
	local mouse = UserInputService:GetMouseLocation()
	local gx = math.floor((mouse.X - origin.X) / CELL - (w - 1) / 2)
	local gy = math.floor((mouse.Y - origin.Y) / CELL - (h - 1) / 2)
	if gx > -w and gy > -h and gx < GRID and gy < GRID then
		local ok = Inv.fits(bag :: any, held.id, held.rot or 0, gx, gy)
		local tint = if ok then Color3.fromRGB(126, 224, 126) else Color3.fromRGB(225, 75, 75)
		for dy = 0, h - 1 do
			for dx = 0, w - 1 do
				local cx, cy = gx + dx, gy + dy
				if cx >= 0 and cy >= 0 and cx < GRID and cy < GRID then
					gridCells[cy + 1][cx + 1].BackgroundColor3 = tint
				end
			end
		end
	end
end

function Hud.heldFollow()
	if ghost.Visible then
		local mouse = UserInputService:GetMouseLocation()
		ghost.Position = UDim2.fromOffset(mouse.X, mouse.Y)
		paintHeldTarget()
	end
end

---------- settings (Esc) — rebindable keys + theme (js/23-keymap.js, js/09-themes.js) ----------
settings = box(gui, UDim2.new(0.5, 0, 0.5, 0), UDim2.fromOffset(460, 620), Vector2.new(0.5, 0.5))
settings.Name = "Settings"
settings.Visible = false
settings.ZIndex = 9
local setTitle = text(settings, UDim2.fromOffset(20, 12), UDim2.new(1, -40, 0, 28), 22)
setTitle.Font = Enum.Font.SourceSansSemibold
setTitle.Text = "SETTINGS"
setTitle.TextXAlignment = Enum.TextXAlignment.Left
local waitingAction: string? = nil
local bindRows: { { action: string, key: TextLabel, btn: TextButton } } = {}
local function paintBinds()
	for _, row in bindRows do
		row.key.Text = Keys.keyOf(row.action)
		row.btn.Text = if waitingAction == row.action then "Press a key…" else row.action
	end
end
local moveNote = text(settings, UDim2.fromOffset(20, 42), UDim2.new(1, -40, 0, 16), 13)
moveNote.Text = "WASD move · LMB attack · RMB block · L light · U skills"
moveNote.TextXAlignment = Enum.TextXAlignment.Left
moveNote.TextColor3 = BRIGHT
for i, b in Keys.list() do
	local y = 62 + (i - 1) * 20
	local k = text(settings, UDim2.fromOffset(20, y), UDim2.fromOffset(110, 20), 13)
	k.Font = Enum.Font.SourceSansSemibold
	k.Text = b.key
	k.TextXAlignment = Enum.TextXAlignment.Left
	k.TextColor3 = GOLD
	local btn = button(settings, b.label, UDim2.fromOffset(140, y), UDim2.new(1, -160, 0, 20), Vector2.zero)
	btn.TextSize = 13
	btn.TextXAlignment = Enum.TextXAlignment.Left
	local action = b.action
	btn.MouseButton1Click:Connect(function()
		if b.locked then
			return
		end
		waitingAction = if waitingAction == action then nil else action
		paintBinds()
	end)
	table.insert(bindRows, { action = action, key = k, btn = btn })
end
paintBinds()
local themeBtn = button(settings, "Theme: Mahogany", UDim2.fromOffset(20, 448), UDim2.fromOffset(220, 28), Vector2.zero)
local paintTheme: () -> () = function() end
themeBtn.MouseButton1Click:Connect(function()
	Themes.apply(Themes.next().id)
	paintTheme()
end)

local volLabel = text(settings, UDim2.fromOffset(20, 486), UDim2.new(1, -40, 0, 22), 14)
volLabel.TextXAlignment = Enum.TextXAlignment.Left
volLabel.Text = "Volume  100%"
local volDown = button(settings, "–", UDim2.fromOffset(20, 512), UDim2.fromOffset(40, 28), Vector2.zero)
local volUp = button(settings, "+", UDim2.fromOffset(68, 512), UDim2.fromOffset(40, 28), Vector2.zero)
local volume = 1
local function setVolume(v: number)
	volume = math.clamp(v, 0, 1)
	volLabel.Text = `Volume  {math.floor(volume * 100 + 0.5)}%`
	local ss = game:GetService("SoundService")
	ss.AmbientReverb = Enum.ReverbType.NoReverb
	UserSettings():GetService("UserGameSettings").MasterVolume = volume
end
pcall(setVolume, 1)
volDown.MouseButton1Click:Connect(function()
	pcall(setVolume, volume - 0.1)
end)
volUp.MouseButton1Click:Connect(function()
	pcall(setVolume, volume + 0.1)
end)

function Hud.toggleSettings()
	if menuOpen then
		settingsOpen = not settingsOpen
		settings.Visible = settingsOpen
		return
	end
	if satchelOpen then
		satchelOpen = false
		satchel.Visible = false
		if invAct then
			invAct("close", nil, nil)
		end
	end
	settingsOpen = not settingsOpen
	settings.Visible = settingsOpen
end

---------- main menu / party setup (web js/17-menu.js, Waves + Islands + Dungeons) ----------
local menu = box(gui, UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), Vector2.zero)
menu.Name = "Menu"
menu.BackgroundColor3 = Color3.fromRGB(18, 16, 15)
menu.BackgroundTransparency = 0.08
menu.ZIndex = 20
menu.Active = true
menu.Visible = false
local menuTitle = text(menu, UDim2.new(0.5, -280, 0, 36), UDim2.fromOffset(560, 48), 36)
menuTitle.Font = Enum.Font.SourceSansBold
menuTitle.Text = "SPIRIT TUNNELS"
menuTitle.TextXAlignment = Enum.TextXAlignment.Center
local menuNote = text(menu, UDim2.new(0.5, -280, 0, 84), UDim2.fromOffset(560, 40), 16)
menuNote.Text = "Zombie Waves, The Islands, and Dungeons. Click a companion portrait to cycle class."
menuNote.TextXAlignment = Enum.TextXAlignment.Center
menuNote.TextColor3 = BRIGHT
local wavesPlay = HudView.menuPlayRect(1, 1280, 720)
local islandsPlay = HudView.menuPlayRect(2, 1280, 720)
local delvePlay = HudView.menuPlayRect(3, 1280, 720)
local playWaves = button(menu, "Play Zombie Waves", UDim2.new(0.5, 0, 0, wavesPlay.y), UDim2.fromOffset(wavesPlay.w, wavesPlay.h), Vector2.new(0.5, 0))
local playIslands = button(menu, "Play The Islands", UDim2.new(0.5, 0, 0, islandsPlay.y), UDim2.fromOffset(islandsPlay.w, islandsPlay.h), Vector2.new(0.5, 0))
local playDelve = button(menu, "Play Dungeons", UDim2.new(0.5, 0, 0, delvePlay.y), UDim2.fromOffset(delvePlay.w, delvePlay.h), Vector2.new(0.5, 0))
local partyBtn = button(menu, "Party setup: portraits cycle class", UDim2.new(0.5, 0, 0, 288), UDim2.fromOffset(320, 36), Vector2.new(0.5, 0))
local appearBtn = button(menu, "Appearance: Male", UDim2.new(0.5, 0, 0, 334), UDim2.fromOffset(320, 36), Vector2.new(0.5, 0))
local setBtn = button(menu, "Settings", UDim2.new(0.5, 0, 0, 380), UDim2.fromOffset(320, 36), Vector2.new(0.5, 0))
local previewBox = box(menu, UDim2.new(0.5, 260, 0, 132), UDim2.fromOffset(140, 180), Vector2.new(0.5, 0))
previewBox.Name = "LookPreview"
previewBox.BackgroundColor3 = FACE
previewBox.ClipsDescendants = true
local function lookLayer(name: string): ImageLabel
	local l = Instance.new("ImageLabel")
	l.Name = name
	l.BackgroundTransparency = 1
	l.BorderSizePixel = 0
	l.ScaleType = Enum.ScaleType.Stretch
	l.Visible = false
	l.Parent = previewBox
	return l
end
local preview = lookLayer("Body")
local previewEyes = lookLayer("Eyes")
local previewMouth = lookLayer("Mouth")
local previewHair = lookLayer("Hair")
local previewBeard = lookLayer("Beard")
local function showLookPic(label: ImageLabel, name: string?, k: number, feetX: number, feetY: number)
	if not name or not Atlas.pics[name] then
		label.Visible = false
		return
	end
	local p = Atlas.pics[name]
	label.Visible = true
	Panels.picture(label, name)
	local ox = p[6] or p[4] / 2
	local oy = p[7] or p[5]
	label.AnchorPoint = Vector2.new(ox / math.max(1, p[4]), oy / math.max(1, p[5]))
	label.Position = UDim2.fromOffset(feetX, feetY)
	label.Size = UDim2.fromOffset(p[4] * k, p[5] * k)
end
local hairBtn = button(menu, "Hair", UDim2.new(0.5, 150, 0, 368), UDim2.fromOffset(140, 28), Vector2.zero)
local faceBtn = button(menu, "Face", UDim2.new(0.5, 150, 0, 400), UDim2.fromOffset(140, 28), Vector2.zero)
local beardBtn = button(menu, "Beard", UDim2.new(0.5, 150, 0, 432), UDim2.fromOffset(140, 28), Vector2.zero)
local menuHint = text(menu, UDim2.new(0.5, -280, 0, 478), UDim2.fromOffset(560, 48), 14)
menuHint.Text = "Gender changes the body. Hair, face and beard are layered on top.\nCampaign is not in this build."
menuHint.TextXAlignment = Enum.TextXAlignment.Center
menuHint.TextColor3 = BRIGHT
local function refreshLook()
	appearBtn.Text = `Appearance: {look.gender}`
	menu:SetAttribute("Gender", look.gender)
	menu:SetAttribute("Looks", Looks.encode(look))
	hairBtn.Text = `Hair: {look.hair}`
	faceBtn.Text = `Face: {look.eyes}`
	beardBtn.Text = `Beard: {look.beard}`
	local name = idlePic("knight", Looks.feminine(look))
	local body = Atlas.pics[name]
	local k = 1.4
	local feetX, feetY = 70, 158
	if body then
		k = math.min(132 / body[4], 168 / body[5])
	end
	showLookPic(preview, name, k, feetX, feetY)
	showLookPic(previewEyes, Looks.pic("eyes", look.eyes or "", 0), k, feetX, feetY)
	showLookPic(previewMouth, Looks.pic("mouth", look.mouth or "", 0), k, feetX, feetY)
	showLookPic(previewHair, Looks.pic("hair", look.hair, 0), k, feetX, feetY)
	showLookPic(previewBeard, Looks.pic("beard", look.beard or "none", 0), k, feetX, feetY)
end
local function loadLooksPack()
	task.spawn(function()
		pcall(Panels.loadMode, "looks")
		refreshLook()
	end)
end
refreshLook()
paintTheme = function()
	pcall(function()
		local chat = game:GetService("TextChatService")
		local win = chat.ChatWindowConfiguration
		win.HorizontalAlignment = Enum.HorizontalAlignment.Left
		win.VerticalAlignment = Enum.VerticalAlignment.Bottom
	end)
	local p = Themes.of(Themes.id)
	themeBtn.Text = `Theme: {p.name}`
	menu.BackgroundColor3 = p.backdrop
	settings.BackgroundColor3 = p.face
	satchel.BackgroundColor3 = p.face
	belt.BackgroundColor3 = p.raised
	shopFrame.BackgroundColor3 = p.raised
	buildChip.BackgroundColor3 = p.raised
	mapBar.BackgroundColor3 = p.raised
end
paintTheme()
local onPlay: ((string) -> ())? = nil
function Hud.onPlay(fn: ((string) -> ())?)
	onPlay = fn
end
onClick(playWaves, function()
	if onPlay then
		onPlay("waves")
	end
end)
onClick(playIslands, function()
	if onPlay then
		onPlay("islands")
	end
end)
onClick(playDelve, function()
	if onPlay then
		onPlay("delve")
	end
end)
onClick(partyBtn, function()
	menuNote.Text = "Click a companion portrait on the left to cycle Mage, Cleric, Ranger, Engineer, Carpenter, Bard…"
end)
appearBtn.MouseButton1Click:Connect(function()
	look.gender = if look.gender == "Male" then "Female" else "Male"
	look = Looks.blank(look.gender)
	loadLooksPack()
	refreshLook()
end)
hairBtn.MouseButton1Click:Connect(function()
	loadLooksPack()
	look.hair = Looks.cycle(Looks.hairs(), look.hair, 1)
	if look.hair == "" then
		look.hair = if Looks.feminine(look) then "f_twintails" else "m_spiky"
	end
	refreshLook()
end)
faceBtn.MouseButton1Click:Connect(function()
	loadLooksPack()
	look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1)
	look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1)
	refreshLook()
end)
beardBtn.MouseButton1Click:Connect(function()
	loadLooksPack()
	look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
	refreshLook()
end)
setBtn.MouseButton1Click:Connect(function()
	Hud.toggleSettings()
end)

function Hud.looksEncode(): string
	return Looks.encode(look)
end

function Hud.eatKey(input: InputObject): boolean
	if not waitingAction or input.KeyCode == Enum.KeyCode.Unknown then
		return false
	end
	if input.KeyCode == Enum.KeyCode.Escape then
		waitingAction = nil
		paintBinds()
		return true
	end
	Keys.bind(waitingAction, input.KeyCode.Name)
	waitingAction = nil
	paintBinds()
	local act = ReplicatedStorage:FindFirstChild("Act")
	if act and act:IsA("RemoteEvent") then
		act:FireServer("binds", Keys.encode())
	end
	return true
end

function Hud.showMenu()
	menuOpen = true
	menu.Visible = true
	mapBar.Visible = false
	skip.Visible = false
	satchelOpen = false
	satchel.Visible = false
end

function Hud.hideMenu()
	menuOpen = false
	menu.Visible = false
	settingsOpen = false
	settings.Visible = false
end

return Hud

