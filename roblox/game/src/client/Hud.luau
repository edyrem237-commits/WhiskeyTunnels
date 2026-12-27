--!strict
-- What is written over the game: bars, the wave, buttons for a touch screen, damage numbers and the end of a run.
local Players = game:GetService("Players")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Damage = require(script.Parent.Damage)
local Letters = require(script.Parent.Letters)
local Panels = require(script.Parent.Panels)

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
local GOLD = Color3.fromRGB(201, 162, 74)
local XP_FILL = Color3.fromRGB(255, 210, 88)

local Hud = {} :: any

local gui = Instance.new("ScreenGui")
gui.Name = "Hud"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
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
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = b
	b.Parent = parent
	return b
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

---------- the belt: Stamina, Health, thinner XP, then slots inside the panel ----------
local WIDE = if TOUCH then 360 else 480
local BELT_H = if TOUCH then 118 else 132
local belt = box(
	gui,
	if TOUCH then UDim2.new(0.5, 0, 1, -10) else UDim2.new(0.5, 0, 1, -16),
	UDim2.fromOffset(WIDE, BELT_H),
	Vector2.new(0.5, 1)
)
belt.BackgroundColor3 = RAISED
belt.ClipsDescendants = true
local manaWell = box(belt, UDim2.fromOffset(0, 0), UDim2.fromOffset(64, 50), Vector2.zero)
manaWell.BackgroundTransparency = 1
manaWell.Visible = false
local manaFill = plate(manaWell, UDim2.new(0, 4, 1, -4), UDim2.new(1, -8, 0, 0), BLUE)
manaFill.AnchorPoint = Vector2.new(0, 1)
local manaLabel = Letters.new(manaWell, UDim2.fromOffset(2, 14), UDim2.new(1, -4, 0, 22), 13, 0.5)
local bars = Instance.new("Frame")
bars.BackgroundTransparency = 1
bars.BorderSizePixel = 0
bars.Position = UDim2.fromOffset(0, 0)
bars.Size = UDim2.new(1, 0, 0, 71)
bars.Parent = belt
local function row(parent: Frame, label: string, y: number, barH: number, color: Color3, gold: boolean?): ((number, string) -> (), Frame)
	local back = Instance.new("Frame")
	back.BackgroundTransparency = 1
	back.BorderSizePixel = 0
	back.Position = UDim2.fromOffset(0, y)
	back.Size = UDim2.new(1, 0, 0, if gold then 8 else 21)
	back.Parent = parent
	local name = Letters.new(back, UDim2.fromOffset(8, if gold then -2 else 0), UDim2.fromOffset(54, if gold then 12 else 20), if gold then 12 else 15, 0)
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
local setInfection, infectedRow = row(bars, "Infected", 50, 11, SICK)
infectedRow.Visible = false

local slots = Instance.new("Frame")
slots.BackgroundTransparency = 1
slots.BorderSizePixel = 0
slots.Position = UDim2.fromOffset(0, 74)
slots.Size = UDim2.new(1, 0, 0, 54)
slots.Parent = belt
local slotLayout = Instance.new("UIListLayout")
slotLayout.FillDirection = Enum.FillDirection.Horizontal
slotLayout.SortOrder = Enum.SortOrder.LayoutOrder
slotLayout.Parent = slots
local function beltSlot(name: string, art: string, key: string?, order: number): (ImageButton, Letters.Words)
	local b = Instance.new("ImageButton")
	b.Name = name
	b.BackgroundTransparency = 1
	b.BorderSizePixel = 0
	b.Size = UDim2.new(0.25, 0, 1, 0)
	b.LayoutOrder = order
	b.Parent = slots
	Panels.picture(b, art)
	if key then
		Letters.new(b, UDim2.fromOffset(6, 4), UDim2.fromOffset(20, 16), 13, 0):set(key)
	end
	local count = Letters.new(b, UDim2.new(1, -36, 1, -20), UDim2.fromOffset(28, 16), 13, 1)
	return b, count
end
local slot, _ = beltSlot("Weapon", "slot_weapon", nil, 1)
slot.AutoButtonColor = false
local bandage, bandages = beltSlot("Bandage", "slot_bandage", if TOUCH then nil else "Z", 2)
local potion, potions = beltSlot("Potion", "slot_potion", if TOUCH then nil else "4", 3)
local packBtn, packCount = beltSlot("Pack", "slot_weapon", if TOUCH then nil else "I", 4)
packBtn.Visible = false
Hud.bandage, Hud.potion, Hud.pack = bandage, potion, packBtn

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
	maxMana: number?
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
	manaWell.Visible = cap > 0
	bars.Position = if cap > 0 then UDim2.fromOffset(64, 0) else UDim2.fromOffset(0, 0)
	bars.Size = if cap > 0 then UDim2.new(1, -64, 0, 71) else UDim2.new(1, 0, 0, 71)
	if cap > 0 then
		local have = mana or 0
		manaFill.Size = UDim2.new(1, -8, math.clamp(have / cap, 0, 1), 0)
		manaLabel:set(`{have // 1}/{cap // 1}`)
	end
	bandages:set(`×{left}`)
	potions:set(`×{potionLeft}`)
end

function Hud.packSize(left: number)
	packBtn.Visible = left > 0
	packCount:set(`×{left}`)
	local n = if left > 0 then 4 else 3
	slot.Size = UDim2.new(1 / n, 0, 1, 0)
	bandage.Size = UDim2.new(1 / n, 0, 1, 0)
	potion.Size = UDim2.new(1 / n, 0, 1, 0)
	packBtn.Size = UDim2.new(1 / n, 0, 1, 0)
end

---------- wave (top right, like the web slate; never a zombie count) ----------
local waveBox = box(gui, UDim2.new(1, -12, 0, 12), UDim2.fromOffset(280, 72), Vector2.new(1, 0))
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
skip.Visible = false

function Hud.points(coins: number, wood: number, iron: number, label: string)
	purse.Text = `{label} {math.floor(coins)}   Wood {wood}   Iron {iron}`
end

---------- supply post ----------
local shopFrame = box(gui, UDim2.new(0.5, 0, 1, -168), UDim2.fromOffset(640, 64), Vector2.new(0.5, 1))
shopFrame.Visible = false
local shopTiles: { TextButton } = {}
local shopHint = text(shopFrame, UDim2.new(0, 0, 1, -18), UDim2.new(1, 0, 0, 16), 14)
shopHint.TextColor3 = BRIGHT
for i = 0, 4 do
	local t = button(shopFrame, "", UDim2.fromOffset(8 + i * 126, 6), UDim2.fromOffset(118, 40), Vector2.zero)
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
	for i, row in rows do
		local tile = shopTiles[i]
		if tile then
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

function Hud.wave(wave: number, phase: string, seconds: number)
	waveBox.Visible = phase == "rest" or phase == "fight"
	waveText:set(if wave == 0 then "Zombie Waves" else `Wave {wave}`)
	waveNote.Text = if phase == "rest" then `Next wave in {seconds} s` elseif phase == "fight" then "Fight" else ""
	skip.Visible = phase == "rest"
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
local names: { [number]: TextLabel } = {}
function Hud.name(id: number, at: Vector3?, name: string?, note: string?)
	local label = names[id]
	if not label then
		if not at then
			return
		end
		label = text(over, UDim2.new(), UDim2.fromOffset(200, 34), 15)
		label.AnchorPoint = Vector2.new(0.5, 1)
		label.TextStrokeTransparency = 0.5
		names[id] = label
	end
	if not at then
		label.Visible = false
		return
	end
	local spot, seen = (workspace.CurrentCamera :: Camera):WorldToViewportPoint(at)
	label.Visible = seen
	label.Position = UDim2.fromOffset(spot.X, spot.Y)
	label.Text = (name or "") .. (if note then "\n" .. note else "")
end

---------- the party ----------
type Card = {
	box: Frame,
	icon: ImageLabel,
	name: Letters.Words,
	level: TextLabel,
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
}
local CARD = if TOUCH then 168 else 196
local orderPick: ((id: number) -> ())? = nil

function Hud.partyOrder(onPick: ((id: number) -> ())?)
	orderPick = onPick
end

-- Selected follows whoever you hold (`~`), not the first row. Bars hide on the selected card (they sit on the belt).
function Hud.party(friends: { Friend })
	local y = 12
	for i, friend in friends do
		local own = friend.selected == true
		local tall = if own then 33 else 45
		local card = cards[i]
		if not card then
			local back = box(gui, UDim2.fromOffset(12, y), UDim2.fromOffset(CARD, tall), Vector2.zero)
			local icon = Instance.new("ImageLabel")
			icon.BackgroundTransparency = 1
			icon.Position = UDim2.fromOffset(5, 3)
			icon.Size = UDim2.fromOffset(24, 24)
			icon.Parent = back
			local level = text(back, UDim2.new(1, -69, 0, 6), UDim2.fromOffset(60, 18), 14)
			level.Font = Enum.Font.SourceSansSemibold
			level.TextXAlignment = Enum.TextXAlignment.Right
			local function line(x: number, up: number, share: number, thick: number, color: Color3): (Frame, Frame)
				local empty = plate(back, UDim2.new(x, 8 - x * 13, 0, up), UDim2.new(share, if share < 1 then -9.5 else -16, 0, thick), EMPTY)
				return plate(empty, UDim2.new(), UDim2.fromScale(1, 1), color), empty
			end
			local health, healthTrack = line(0, 28, 1, 6, RED)
			local stamina, staminaTrack = line(0, 36, 0.5, 3, SAGE)
			local mana, manaTrack = line(0.5, 36, 0.5, 3, BLUE)
			local xpTrack = plate(back, UDim2.fromOffset(8, 39), UDim2.new(1, -16, 0, 3), EMPTY)
			local xp = plate(xpTrack, UDim2.new(), UDim2.fromScale(1, 1), XP_FILL)
			local sick = box(back, UDim2.new(1, 6, 0, 0), UDim2.fromOffset(104, 24), Vector2.zero)
			local sickFill = plate(sick, UDim2.new(), UDim2.fromScale(0, 1), SICK)
			local sickText = text(sick, UDim2.fromOffset(9, 0), UDim2.new(1, -9, 1, 0), 13)
			sickText.TextXAlignment = Enum.TextXAlignment.Left
			card = {
				box = back,
				icon = icon,
				name = Letters.new(back, UDim2.fromOffset(32, 5), UDim2.fromOffset(CARD - 80, 20), 14.5, 0),
				level = level,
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
				if input.UserInputType == Enum.UserInputType.MouseButton2 and orderPick then
					local memberId = back:GetAttribute("MemberId")
					if type(memberId) == "number" and memberId < 0 then
						orderPick(memberId)
					end
				end
			end)
		end
		card.box.Visible = true
		card.box:SetAttribute("MemberId", friend.id or 0)
		card.box.Position = UDim2.fromOffset(12, y)
		card.box.Size = UDim2.fromOffset(CARD, tall)
		local stroke = card.box:FindFirstChildOfClass("UIStroke")
		if stroke then
			stroke.Color = if friend.health < 0.25 then WARN elseif own then BRIGHT else LINE
			stroke.Thickness = if own then 2 else 1
		end
		Panels.picture(card.icon, `emblem_{friend.class}`)
		card.name:set(if own then "◆ " .. friend.name else friend.name)
		card.level.Text = if friend.dead then "Dead" elseif friend.down then `Down {friend.down}s` else `Lv {friend.level}`
		card.healthTrack.Visible = not own
		card.staminaTrack.Visible = not own
		card.manaTrack.Visible = not own and friend.mana ~= nil
		card.xpTrack.Position = UDim2.fromOffset(8, if own then 26 else 39)
		card.xpTrack.Size = UDim2.new(1, -16, 0, if own then 4 else 3)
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
board.Visible = false
local boardTitle = Letters.new(board, UDim2.fromOffset(0, 12), UDim2.new(1, 0, 0, 40), 36, 0.5)
local boardList = text(board, UDim2.fromOffset(20, 62), UDim2.new(1, -40, 1, -120), 17)
boardList.TextYAlignment = Enum.TextYAlignment.Top
local revive = button(board, "Revive party", UDim2.new(0.5, 0, 1, -58), UDim2.fromOffset(240, 36), Vector2.new(0.5, 1))
revive.Visible = false
local again = button(board, "Play again", UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(150, 36), Vector2.new(0.5, 1))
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
	fitScale()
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

---------- companion orders ----------
local orderBox = box(gui, UDim2.new(1, -220, 0.5, -150), UDim2.fromOffset(200, 280), Vector2.new(0, 0.5))
orderBox.Visible = false
local orderTitle = text(orderBox, UDim2.fromOffset(8, 4), UDim2.new(1, -16, 0, 22), 16)
orderTitle.Font = Enum.Font.SourceSansSemibold
local orderList = Instance.new("ScrollingFrame")
orderList.BackgroundTransparency = 1
orderList.BorderSizePixel = 0
orderList.Position = UDim2.fromOffset(0, 30)
orderList.Size = UDim2.new(1, 0, 1, -34)
orderList.CanvasSize = UDim2.new()
orderList.ScrollBarThickness = 4
orderList.Parent = orderBox
local orderLayout = Instance.new("UIListLayout")
orderLayout.Padding = UDim.new(0, 2)
orderLayout.Parent = orderList
local orderPick: ((id: string) -> ())? = nil

function Hud.ordersOpen(title: string, rows: { { id: string, label: string } }, onPick: (id: string) -> ())
	orderBox.Visible = true
	orderTitle.Text = title
	orderPick = onPick
	for _, child in orderList:GetChildren() do
		if child:IsA("TextButton") then
			child:Destroy()
		end
	end
	for _, row in rows do
		local b = button(orderList, row.label, UDim2.new(), UDim2.new(1, -8, 0, 26), Vector2.zero)
		b.Size = UDim2.new(1, -8, 0, 26)
		b.TextXAlignment = Enum.TextXAlignment.Left
		b.Activated:Connect(function()
			if orderPick then
				orderPick(row.id)
			end
			orderBox.Visible = false
		end)
	end
	orderList.CanvasSize = UDim2.fromOffset(0, orderLayout.AbsoluteContentSize.Y + 4)
end

function Hud.ordersToggle()
	orderBox.Visible = not orderBox.Visible
end

function Hud.ordersClose()
	orderBox.Visible = false
end

return Hud
