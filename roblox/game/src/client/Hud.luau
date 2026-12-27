--!strict
-- What is written over the game: bars, the wave, buttons for a touch screen, damage numbers and the end of a run.
local Players = game:GetService("Players")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local IVORY = Color3.fromRGB(238, 234, 222)
local DIM = Color3.fromRGB(176, 170, 158)
local DARK = Color3.fromRGB(34, 34, 37)
local LINE = Color3.fromRGB(112, 110, 106)
local RED = Color3.fromRGB(178, 82, 78)
local SAGE = Color3.fromRGB(142, 158, 118)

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
	f.BackgroundTransparency = 0.12
	f.BorderSizePixel = 0
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	stroke.Thickness = 1
	stroke.Parent = f
	f.Parent = parent
	return f
end

local function text(parent: Instance, x: UDim2, size: UDim2, tall: number, serif: boolean?): TextLabel
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Position = x
	t.Size = size
	t.TextSize = tall
	t.TextColor3 = IVORY
	t.Font = if serif then Enum.Font.Garamond else Enum.Font.SourceSans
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

---------- bars ----------
local bars = if TOUCH
	then box(gui, UDim2.new(0, 10, 0, 6), UDim2.fromOffset(230, 90), Vector2.zero)
	else box(gui, UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(420, 92), Vector2.new(0.5, 1))
local title = text(bars, UDim2.fromOffset(10, 2), UDim2.new(1, -20, 0, 22), 18, true)
title.TextXAlignment = Enum.TextXAlignment.Left
local xp = Instance.new("Frame")
xp.BorderSizePixel = 0
xp.BackgroundColor3 = DIM
xp.Position = UDim2.new(0, 0, 1, -2)
xp.Size = UDim2.new(0, 0, 0, 2)
xp.Parent = bars

local function bar(label: string, y: number, color: Color3): (number) -> ()
	local name = text(bars, UDim2.fromOffset(10, y), UDim2.fromOffset(56, 16), 15, true)
	name.TextXAlignment = Enum.TextXAlignment.Left
	name.Text = label
	local back = Instance.new("Frame")
	back.BorderSizePixel = 0
	back.BackgroundColor3 = Color3.fromRGB(62, 62, 64)
	back.Position = UDim2.fromOffset(70, y + 4)
	back.Size = UDim2.new(1, -80, 0, 9)
	back.Parent = bars
	local fill = Instance.new("Frame")
	fill.BorderSizePixel = 0
	fill.BackgroundColor3 = color
	fill.Size = UDim2.fromScale(1, 1)
	fill.Parent = back
	return function(share)
		fill.Size = UDim2.fromScale(math.clamp(share, 0, 1), 1)
	end
end
local setStamina = bar("Stamina", 25, SAGE)
local setHealth = bar("Health", 45, RED)
local setInfection = bar("Infected", 65, Color3.fromRGB(116, 142, 70))

function Hud.me(level: number, health: number, stamina: number, infection: number, bandages: number)
	title.Text = `Galvanian Knight, level {level}`
	setHealth(health)
	setStamina(stamina)
	setInfection(infection)
	Hud.bandage.Text = if TOUCH then `Bandage {bandages}` else `Bandage {bandages} (Z)`
end

---------- wave ----------
local waveBox = box(gui, UDim2.new(0.5, 0, 0, 6), UDim2.fromOffset(190, 54), Vector2.new(0.5, 0))
local waveText = text(waveBox, UDim2.fromOffset(0, 2), UDim2.new(1, 0, 0, 28), 26, true)
local waveNote = text(waveBox, UDim2.fromOffset(0, 30), UDim2.new(1, 0, 0, 18), 15)
local skip = button(gui, if TOUCH then "Start now" else "Start now (N)", UDim2.new(0.5, 0, 0, 66), UDim2.fromOffset(120, 32), Vector2.new(0.5, 0))
skip.Visible = false

function Hud.wave(wave: number, phase: string, seconds: number)
	waveBox.Visible = phase == "rest" or phase == "fight"
	waveText.Text = if wave == 0 then "Zombie Waves" else `Wave {wave}`
	waveNote.Text = if phase == "rest" then `Next wave in {seconds} s` else ""
	waveBox.Size = UDim2.fromOffset(190, if phase == "rest" then 54 else 34)
	skip.Visible = phase == "rest"
end

---------- words in the middle ----------
local banner = text(gui, UDim2.fromScale(0, 0.24), UDim2.new(1, 0, 0, 50), 46, true)
banner.TextStrokeTransparency = 0.5
local small = text(gui, UDim2.new(0, 0, 0.24, 48), UDim2.new(1, 0, 0, 24), 20)
small.TextStrokeTransparency = 0.6
local bannerLeft = 0
function Hud.say(big: string, note: string?, seconds: number?)
	banner.Text, small.Text = big, note or ""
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

---------- damage numbers ----------
type Float = { label: TextLabel, at: Vector3, age: number }
local floats: { Float } = {}
local nextFloat = 1
for i = 1, 48 do
	local label = text(over, UDim2.new(), UDim2.fromOffset(60, 20), 20)
	label.Font = Enum.Font.SourceSansBold
	label.AnchorPoint = Vector2.new(0.5, 0.5)
	label.TextStrokeTransparency = 0.4
	label.Visible = false
	floats[i] = { label = label, at = Vector3.zero, age = 9 }
end
local COLORS = {
	hit = IVORY,
	hurt = Color3.fromRGB(226, 120, 108),
	heal = Color3.fromRGB(140, 206, 132),
	fire = Color3.fromRGB(240, 160, 84),
}
function Hud.number(amount: number | string, at: Vector3, kind: string)
	local f = floats[nextFloat]
	nextFloat = nextFloat % #floats + 1
	f.at, f.age = at, 0
	f.label.Text = tostring(amount)
	f.label.TextColor3 = COLORS[kind]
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
---------- the others' health ----------
type Card = { box: Frame, name: TextLabel, health: Frame, mana: Frame, infection: Frame }
local cards: { Card } = {}
type Friend = { name: string, level: number, health: number, mana: number, infection: number, dead: boolean }
function Hud.party(friends: { Friend })
	for i, friend in friends do
		local card = cards[i]
		if not card then
			local y = (if TOUCH then 102 else 6) + (i - 1) * 40
			local back = box(gui, UDim2.fromOffset(10, y), UDim2.fromOffset(if TOUCH then 150 else 180, 36), Vector2.zero)
			local name = text(back, UDim2.fromOffset(8, 1), UDim2.new(1, -16, 0, 18), 15, true)
			name.TextXAlignment = Enum.TextXAlignment.Left
			local function line(up: number, tall: number, color: Color3): Frame
				local empty = Instance.new("Frame")
				empty.BorderSizePixel = 0
				empty.BackgroundColor3 = Color3.fromRGB(62, 62, 64)
				empty.Position = UDim2.fromOffset(8, up)
				empty.Size = UDim2.new(1, -16, 0, tall)
				empty.Parent = back
				local fill = Instance.new("Frame")
				fill.BorderSizePixel = 0
				fill.BackgroundColor3 = color
				fill.Parent = empty
				return fill
			end
			card = {
				box = back, name = name, health = line(20, 6, RED), mana = line(28, 3, Color3.fromRGB(96, 122, 168)),
				infection = line(32, 2, Color3.fromRGB(116, 142, 70)),
			}
			cards[i] = card
		end
		card.box.Visible = true
		card.name.Text = `{friend.name}, {if friend.dead then "dead" else "level " .. friend.level}`
		card.health.Size = UDim2.fromScale(math.clamp(friend.health, 0, 1), 1)
		card.mana.Size = UDim2.fromScale(math.clamp(friend.mana, 0, 1), 1)
		card.infection.Size = UDim2.fromScale(math.clamp(friend.infection / 100, 0, 1), 1)
	end
	for i = #friends + 1, #cards do
		cards[i].box.Visible = false
	end
end

---------- the end of a run ----------
local board = box(gui, UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(400, 250), Vector2.new(0.5, 0.5))
board.Visible = false
local boardTitle = text(board, UDim2.fromOffset(0, 12), UDim2.new(1, 0, 0, 40), 36, true)
local boardList = text(board, UDim2.fromOffset(20, 62), UDim2.new(1, -40, 1, -120), 17)
boardList.TextYAlignment = Enum.TextYAlignment.Top
local again = button(board, "Play again", UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(150, 36), Vector2.new(0.5, 1))
function Hud.over(heading: string?, lines: { string })
	board.Visible = heading ~= nil
	boardTitle.Text = heading or ""
	boardList.Text = table.concat(lines, "\n")
end

---------- buttons ----------
Hud.touch = TOUCH
Hud.skip, Hud.again = skip, again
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
if TOUCH then
	Hud.bandage = button(gui, "", UDim2.new(1, -10, 0, 6), UDim2.fromOffset(110, 36), Vector2.new(1, 0))
else
	Hud.bandage = button(gui, "", UDim2.new(0.5, 218, 1, -14), UDim2.fromOffset(110, 32), Vector2.new(0, 1))
end
Hud.help = button(gui, if TOUCH then "Hold to help up" else "Hold E to help up", UDim2.new(0.5, 0, 0.68, 0), UDim2.fromOffset(190, 44), Vector2.new(0.5, 0.5))
Hud.help.Visible = false

local loading = text(gui, UDim2.fromScale(0, 0.6), UDim2.new(1, 0, 0, 30), 22, true)
function Hud.loading(words: string?)
	loading.Visible = words ~= nil
	loading.TextWrapped = true
	loading.Text = words or ""
end

function Hud.frame(dt: number)
	bannerLeft -= dt
	local clear = math.clamp(1 - bannerLeft / 0.5, 0, 1)
	banner.TextTransparency, small.TextTransparency = clear, clear
	banner.TextStrokeTransparency, small.TextStrokeTransparency = 0.5 + clear / 2, 0.6 + clear * 0.4
	painLeft = math.max(0, painLeft - dt)
	pain.BackgroundTransparency = if painHeld then 0.72 else 1 - painLeft * 0.9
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

return Hud
