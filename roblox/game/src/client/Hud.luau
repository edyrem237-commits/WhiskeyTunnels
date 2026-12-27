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
gui.IgnoreGuiInset = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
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

---------- the belt: bars, weapon and bandages ----------
local WIDE = if TOUCH then 250 else 420
local belt = if TOUCH
	then box(gui, UDim2.new(0, 10, 0, 6), UDim2.fromOffset(WIDE, 70), Vector2.zero)
	else box(gui, UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(WIDE, 125), Vector2.new(0.5, 1))
belt.BackgroundColor3 = RAISED
local function row(label: string, y: number, color: Color3): (number, string) -> ()
	local back = box(belt, UDim2.fromOffset(0, y), UDim2.new(1, 0, 0, 21), Vector2.zero)
	back.BackgroundTransparency = 1
	local name = Letters.new(back, UDim2.fromOffset(8, 0), UDim2.fromOffset(54, 20), 15, 0)
	name:set(label)
	local empty = plate(back, UDim2.fromOffset(66, 5), UDim2.new(1, -146, 0, 11), FACE)
	local fill = plate(empty, UDim2.new(), UDim2.fromScale(1, 1), color)
	local count = Letters.new(back, UDim2.new(1, -78, 0, 0), UDim2.fromOffset(70, 20), 15, 1)
	return function(share, words)
		fill.Size = UDim2.fromScale(math.clamp(share, 0, 1), 1)
		count:set(words)
	end
end
local setStamina = row("Stamina", 0, SAGE)
local setHealth = row("Health", 21, RED)
local healthXpLabel = Letters.new(belt, UDim2.fromOffset(8, 34), UDim2.fromOffset(54, 12), 14, 0)
healthXpLabel:set("XP")
local healthXpEmpty = plate(belt, UDim2.fromOffset(66, 38), UDim2.new(1, -146, 0, 6), FACE)
local healthXpFill = plate(healthXpEmpty, UDim2.new(), UDim2.fromScale(1, 1), XP_FILL)
local healthXpStroke = Instance.new("UIStroke")
healthXpStroke.Color = GOLD
healthXpStroke.Thickness = 1
healthXpStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
healthXpStroke.Parent = healthXpEmpty
local setInfection = row("Infected", 46, SICK)

local slot = Instance.new("ImageLabel")
slot.BackgroundTransparency = 1
slot.Position = UDim2.new(0, 48, 0, 66)
slot.Size = UDim2.fromOffset(160, 58)
slot.Visible = not TOUCH
slot.Parent = belt
local bandage = Instance.new("ImageButton")
bandage.BackgroundTransparency = 1
bandage.Position = if TOUCH then UDim2.new(1, -170, 0, 6) else UDim2.new(0, 212, 0, 66)
bandage.Size = UDim2.fromOffset(160, 58)
bandage.Parent = if TOUCH then gui else belt
local bandages = Letters.new(bandage, UDim2.new(1, -40, 1, -24), UDim2.fromOffset(32, 20), 15, 1)
if not TOUCH then
	Letters.new(bandage, UDim2.fromOffset(9, 14), UDim2.fromOffset(20, 20), 15, 0):set("Z")
end
Hud.bandage = bandage
Panels.picture(slot, "slot_weapon")
Panels.picture(bandage, "slot_bandage")
local potion = Instance.new("ImageButton")
potion.BackgroundTransparency = 1
potion.Position = if TOUCH then UDim2.new(1, -326, 0, 6) else UDim2.new(0, 376, 0, 66)
potion.Size = UDim2.fromOffset(160, 58)
potion.Parent = if TOUCH then gui else belt
local potions = Letters.new(potion, UDim2.new(1, -40, 1, -24), UDim2.fromOffset(32, 20), 15, 1)
if not TOUCH then
	Letters.new(potion, UDim2.fromOffset(9, 14), UDim2.fromOffset(20, 20), 15, 0):set("4")
end
Panels.picture(potion, "slot_potion")
Hud.potion = potion
local packBtn = Instance.new("ImageButton")
packBtn.BackgroundTransparency = 1
packBtn.Position = if TOUCH then UDim2.new(1, -482, 0, 6) else UDim2.new(0, 540, 0, 66)
packBtn.Size = UDim2.fromOffset(160, 58)
packBtn.Visible = false
packBtn.Parent = if TOUCH then gui else belt
local packCount = Letters.new(packBtn, UDim2.new(1, -40, 1, -24), UDim2.fromOffset(32, 20), 15, 1)
if not TOUCH then
	Letters.new(packBtn, UDim2.fromOffset(9, 14), UDim2.fromOffset(20, 20), 15, 0):set("I")
end
Panels.picture(packBtn, "slot_weapon")
Hud.pack = packBtn

function Hud.me(
	health: number,
	maxHealth: number,
	stamina: number,
	maxStamina: number,
	infection: number,
	left: number,
	potionLeft: number,
	xp: number
)
	setHealth(health / maxHealth, `{health} / {maxHealth}`)
	healthXpFill.Size = UDim2.fromScale(math.clamp(xp, 0, 1), 1)
	setStamina(stamina / maxStamina, `{stamina} / {maxStamina // 1}`)
	setInfection(infection, `{infection * 100 // 1}%`)
	bandages:set(`×{left}`)
	potions:set(`×{potionLeft}`)
end

function Hud.packSize(left: number)
	packBtn.Visible = left > 0
	packCount:set(`×{left}`)
end

---------- wave ----------
local waveBox = box(gui, UDim2.new(0.5, 0, 0, 6), UDim2.fromOffset(190, 54), Vector2.new(0.5, 0))
local waveText = Letters.new(waveBox, UDim2.fromOffset(0, 2), UDim2.new(1, 0, 0, 28), 26, 0.5)
local waveNote = text(waveBox, UDim2.fromOffset(0, 30), UDim2.new(1, 0, 0, 18), 15)
local skip = button(gui, if TOUCH then "Start now" else "Start now (N)", UDim2.new(0.5, 0, 0, 66), UDim2.fromOffset(120, 32), Vector2.new(0.5, 0))
skip.Visible = false

local purse = text(gui, UDim2.new(0.5, 0, 0, 44), UDim2.fromOffset(220, 22), 16)
purse.AnchorPoint = Vector2.new(0.5, 0)
purse.Font = Enum.Font.SourceSansSemibold
purse.TextColor3 = GOLD

function Hud.points(coins: number, wood: number, iron: number, label: string)
	purse.Text = `{label}: {math.floor(coins)}   Wood {wood}   Iron {iron}`
end

---------- supply post ----------
local shopFrame = box(gui, UDim2.new(0.5, 0, 1, -220), UDim2.fromOffset(820, 64), Vector2.new(0.5, 0))
shopFrame.Visible = false
local shopTiles: { TextButton } = {}
local shopHint = text(shopFrame, UDim2.new(0, 0, 1, -18), UDim2.new(1, 0, 0, 16), 14)
shopHint.TextColor3 = BRIGHT
for i = 0, 4 do
	local t = button(shopFrame, "", UDim2.fromOffset(8 + i * 162, 6), UDim2.fromOffset(154, 48), Vector2.zero)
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
	waveNote.Text = if phase == "rest" then `Next wave in {seconds} s` else ""
	waveBox.Size = UDim2.fromOffset(190, if phase == "rest" then 54 else 34)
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
	box: Frame, icon: ImageLabel, name: Letters.Words, level: TextLabel, health: Frame, stamina: Frame, mana: Frame, xp: Frame,
	sick: Frame, sickFill: Frame, sickText: TextLabel,
}
local cards: { Card } = {}
type Friend = {
	id: number?,
	name: string, class: string, level: number, health: number, stamina: number, mana: number?, xp: number, infection: number,
	down: number?, dead: boolean,
}
local CARD = if TOUCH then 160 else 196
local orderPick: ((id: number) -> ())? = nil

function Hud.partyOrder(onPick: ((id: number) -> ())?)
	orderPick = onPick
end

-- The first is you, whose bars are in the belt.
function Hud.party(friends: { Friend })
	local y = if TOUCH then 82 else 6
	for i, friend in friends do
		local own = i == 1
		local tall = if own then 33 else 45
		local card = cards[i]
		if not card then
			local back = box(gui, UDim2.fromOffset(12, y), UDim2.fromOffset(CARD, tall), Vector2.zero)
			local icon = Instance.new("ImageLabel")
			icon.BackgroundTransparency = 1
			icon.Position = UDim2.fromOffset(5, 3)
			icon.Size = UDim2.fromOffset(24, 24)
			icon.Parent = back
			local level = text(back, UDim2.new(1, -69, 0, 6), UDim2.fromOffset(60, 18), 15)
			level.Font = Enum.Font.SourceSansSemibold
			level.TextXAlignment = Enum.TextXAlignment.Right
			local function line(x: number, up: number, share: number, tall: number, color: Color3): Frame
				local empty = plate(back, UDim2.new(x, 8 - x * 13, 0, up), UDim2.new(share, if share < 1 then -9.5 else -16, 0, tall), EMPTY)
				empty.Visible = not own
				return plate(empty, UDim2.new(), UDim2.fromScale(1, 1), color)
			end
			local function xpTrack(up: number, tall: number): Frame
				local empty = plate(back, UDim2.new(0, 8, 0, up), UDim2.new(1, -16, 0, tall), EMPTY)
				return plate(empty, UDim2.new(), UDim2.fromScale(1, 1), XP_FILL)
			end
			local sick = box(back, UDim2.new(1, 6, 0, 0), UDim2.fromOffset(104, 24), Vector2.zero)
			local sickFill = plate(sick, UDim2.new(), UDim2.fromScale(0, 1), SICK)
			local sickText = text(sick, UDim2.fromOffset(9, 0), UDim2.new(1, -9, 1, 0), 14)
			sickText.TextXAlignment = Enum.TextXAlignment.Left
			card = {
				box = back, icon = icon, name = Letters.new(back, UDim2.fromOffset(32, 5), UDim2.fromOffset(CARD - 80, 20), 14.5, 0),
				level = level, health = line(0, 28, 1, 6, RED), stamina = line(0, 36, 0.5, 3, SAGE), mana = line(0.5, 36, 0.5, 3, BLUE),
				xp = xpTrack(if own then 26 else 39, if own then 4 else 3),
				sick = sick, sickFill = sickFill, sickText = sickText,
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
		local stroke = card.box:FindFirstChildOfClass("UIStroke")
		if stroke then
			stroke.Color = if friend.health < 0.25 then WARN elseif own then BRIGHT else LINE
		end
		Panels.picture(card.icon, `emblem_{friend.class}`)
		card.name:set(if own then "◆ " .. friend.name else friend.name)
		card.level.Text = if friend.dead then "Dead" elseif friend.down then `Down {friend.down}s` else `Lv {friend.level}`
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
	bannerLeft -= dt
	local clear = math.clamp(1 - bannerLeft / 0.5, 0, 1)
	banner:fade(clear)
	small.TextTransparency, small.TextStrokeTransparency = clear, 0.6 + clear * 0.4
	painLeft = math.max(0, painLeft - dt)
	pain.BackgroundTransparency = if painHeld then 0.72 else 1 - painLeft * 0.9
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
