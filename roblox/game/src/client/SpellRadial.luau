--!strict
-- Magic spell wheel on E (js/09-spellwheel.js): eight equipped slots, mouse picks on release.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Numbers = require(Shared.data.Numbers)
local SpellWheel = require(Shared.SpellWheel)
local Panels = require(script.Parent.Panels)
local Letters = require(script.Parent.Letters)

local IVORY = Color3.fromRGB(240, 237, 228)
local DARK = Color3.fromRGB(37, 37, 39)
local LINE = Color3.fromRGB(86, 86, 88)
local MUTED = Color3.fromRGB(140, 138, 132)
local DIM = Color3.fromRGB(100, 98, 94)

local ACCENT: { [string]: Color3 } = {
	fire_bolt = Color3.fromRGB(255, 138, 61),
	fireball = Color3.fromRGB(255, 138, 61),
	firebolt = Color3.fromRGB(255, 138, 61),
	simple_heal = Color3.fromRGB(126, 224, 126),
	big_heal = Color3.fromRGB(126, 224, 126),
	healing_prayer = Color3.fromRGB(126, 224, 126),
	fatigue_sapping = Color3.fromRGB(126, 224, 126),
	smite = Color3.fromRGB(207, 214, 192),
}

local DISPLAY: { [string]: string } = {
	fire_bolt = "Fire bolt",
	fireball = "Fireball",
	firebolt = "Fire stream",
	simple_heal = "Simple heal",
	big_heal = "Big heal",
	healing_prayer = "Healing prayer",
	fatigue_sapping = "Fatigue sapping",
	smite = "Smite",
}

local Spells = Numbers.companions.spells
local N = SpellWheel.slotCount()

local gui = Instance.new("ScreenGui")
gui.Name = "SpellRadial"
gui.ResetOnSpawn = false
gui.Enabled = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 20
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

local shade = Instance.new("Frame")
shade.BackgroundColor3 = Color3.new(0, 0, 0)
shade.BackgroundTransparency = 0.52
shade.BorderSizePixel = 0
shade.Size = UDim2.fromScale(1, 1)
shade.Parent = gui

local hub = Instance.new("TextButton")
hub.Name = "Hub"
hub.BackgroundColor3 = Color3.fromRGB(48, 48, 51)
hub.BorderSizePixel = 0
hub.Size = UDim2.fromOffset(116, 40)
hub.AnchorPoint = Vector2.new(0.5, 0.5)
hub.Text = ""
hub.AutoButtonColor = false
hub.Parent = gui
local hubStroke = Instance.new("UIStroke")
hubStroke.Color = LINE
hubStroke.Parent = hub
local hubTitle = Letters.new(hub, UDim2.new(0.5, 0, 0.5, 0), UDim2.new(1, -8, 1, 0), 15, 0.5)

local hint = Instance.new("TextLabel")
hint.BackgroundTransparency = 1
hint.AnchorPoint = Vector2.new(0.5, 0)
hint.TextColor3 = MUTED
hint.TextSize = 13
hint.Font = Enum.Font.SourceSans
hint.Parent = gui

type Tile = { btn: TextButton, accent: Frame, title: any, sub: TextLabel, icon: ImageLabel }
local tiles: { Tile } = {}
local tileCount = 0
local SpellRadial = {} :: any
local open = false
local hover = -1
local moved = false

local function makeTile(i: number): Tile
	local btn = Instance.new("TextButton")
	btn.Name = "Slot" .. i
	btn.BackgroundColor3 = Color3.fromRGB(48, 48, 51)
	btn.BorderSizePixel = 0
	btn.Size = UDim2.fromOffset(108, 46)
	btn.AnchorPoint = Vector2.new(0.5, 0.5)
	btn.AutoButtonColor = false
	btn.Text = ""
	btn.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Color = LINE
	stroke.Parent = btn
	local accent = Instance.new("Frame")
	accent.BackgroundColor3 = IVORY
	accent.BorderSizePixel = 0
	accent.Size = UDim2.new(0, 3, 1, -4)
	accent.Position = UDim2.fromOffset(2, 2)
	accent.Parent = btn
	local icon = Instance.new("ImageLabel")
	icon.BackgroundTransparency = 1
	icon.Size = UDim2.fromOffset(28, 28)
	icon.Position = UDim2.fromOffset(8, 9)
	icon.Parent = btn
	local title = Letters.new(btn, UDim2.new(0.5, 12, 0, 4), UDim2.new(1, -20, 0, 22), 14, 0.5)
	local sub = Instance.new("TextLabel")
	sub.BackgroundTransparency = 1
	sub.Position = UDim2.new(0.5, 12, 0, 24)
	sub.Size = UDim2.new(1, -20, 0, 18)
	sub.TextColor3 = MUTED
	sub.TextSize = 10
	sub.Font = Enum.Font.SourceSans
	sub.TextXAlignment = Enum.TextXAlignment.Center
	sub.Parent = btn
	local t = { btn = btn, accent = accent, title = title, sub = sub, icon = icon }
	btn.MouseButton1Click:Connect(function()
		if not open then
			return
		end
		hover = i - 1
		moved = true
		SpellRadial.close(true)
	end)
	return t
end

local function ensureTiles(n: number)
	while #tiles < n do
		table.insert(tiles, makeTile(#tiles + 1))
	end
	tileCount = n
	for i, t in tiles do
		t.btn.Visible = i <= n
	end
end

ensureTiles(N)

local cx, cy = 0, 0
local startX, startY = 0, 0
local known: { [string]: boolean } = {}
local onPick: ((id: string, index: number) -> ())? = nil

local function spellName(id: string): string
	return DISPLAY[id] or (id:gsub("_", " "):gsub("(%a)([%w_']*)", function(a, b)
		return string.upper(a) .. b
	end))
end

local function spellSub(id: string): string
	local sp = (Spells :: any)[id]
	if not sp then
		return ""
	end
	if id == "simple_heal" or id == "fatigue_sapping" then
		return `{sp.manaPerSecond or 3} MP/s`
	end
	if id == "healing_prayer" then
		return `{sp.mana or 55} MP · {sp.holdTime or 3.5}s`
	end
	if sp.manaPerTile then
		return `{sp.manaPerTile} MP/tile`
	end
	if sp.mana and sp.mana > 0 then
		local cd = if sp.cooldown then ` / {sp.cooldown}s` else ""
		return `{sp.mana} MP{cd}`
	end
	return ""
end

local function refreshTiles(slots: { string? })
	for i = 1, tileCount do
		local id = slots[i]
		local t = tiles[i]
		if id and id ~= "" then
			t.btn.Visible = true
			local col = ACCENT[id] or IVORY
			t.accent.BackgroundColor3 = col
			t.title:set(spellName(id))
			t.sub.Text = spellSub(id)
			t.sub.TextColor3 = if known[id] then MUTED else DIM
			local art = `{id}1_0`
			pcall(Panels.picture, t.icon, art)
		else
			t.title:set("Empty")
			t.sub.Text = "CHOOSE A SPELL"
			t.sub.TextColor3 = DIM
			t.accent.BackgroundColor3 = LINE
			t.icon.Image = ""
			t.btn.Visible = i <= SpellWheel.slotCount()
		end
	end
end

local function layoutTiles()
	local spots = SpellWheel.layout(cx, cy, tileCount)
	for i = 1, tileCount do
		local p = spots[i]
		tiles[i].btn.Position = UDim2.fromOffset(p.x, p.y)
	end
	hub.Position = UDim2.fromOffset(cx, cy)
	local _, ry = SpellWheel.radius()
	if tileCount > 8 then
		ry = ry * (tileCount / 8)
	end
	hint.Position = UDim2.fromOffset(cx, cy + ry + 32)
end

local function updateHover()
	local mouse = UserInputService:GetMouseLocation()
	if math.sqrt((mouse.X - startX) ^ 2 + (mouse.Y - startY) ^ 2) > 14 then
		moved = true
	end
	hover = SpellWheel.hover(mouse.X, mouse.Y, cx, cy, tileCount)
	for i = 1, tileCount do
		local on = i - 1 == hover
		local t = tiles[i]
		t.btn.BackgroundColor3 = if on then IVORY else Color3.fromRGB(48, 48, 51)
		t.title:tint(if on then DARK else IVORY)
	end
	local hv = if hover >= 0 then tiles[hover + 1] else nil
	if hv and hover >= 0 then
		local slots = SpellRadial._slots :: { string? }
		local id = slots[hover + 1]
		hubTitle:set(if id then spellName(id) else "Spell")
	else
		hubTitle:set("Spell wheel")
	end
end

function SpellRadial.isOpen(): boolean
	return open
end

function SpellRadial.open(
	slots: { string? },
	spellKnown: { [string]: boolean },
	pick: (id: string, index: number) -> (),
	allowAny: boolean?
)
	local cls = Players.LocalPlayer:GetAttribute("PilotClass")
	-- Mage/Cleric always. F4 All spells lets any class open the wheel (Knight included).
	if cls ~= "mage" and cls ~= "cleric" and not allowAny then
		return false
	end
	onPick = pick
	known = spellKnown
	SpellRadial._slots = slots
	ensureTiles(math.max(SpellWheel.slotCount(), #slots))
	refreshTiles(slots)
	local mouse = UserInputService:GetMouseLocation()
	local view = workspace.CurrentCamera :: Camera
	local vs = view.ViewportSize
	cx = math.clamp(mouse.X, 224, math.max(224, vs.X - 224))
	cy = math.clamp(mouse.Y, 195, math.max(195, vs.Y - 235))
	startX, startY = mouse.X, mouse.Y
	moved, hover = false, -1
	layoutTiles()
	hint.Text = "Click: ready spell   Release E: pick under cursor   Centre: close"
	gui.Enabled = true
	open = true
	updateHover()
	return true
end

function SpellRadial.close(pick: boolean?)
	if not open then
		return
	end
	if pick and moved and hover >= 0 then
		local slots = SpellRadial._slots :: { string? }
		local id = slots[hover + 1]
		if id and known[id] and onPick then
			onPick(id, hover + 1)
		end
	end
	open = false
	gui.Enabled = false
	onPick = nil
end

-- Web: a tap of E leaves the wheel open for a click; only a pointed release picks.
function SpellRadial.release()
	if not open then
		return
	end
	if moved and hover >= 0 then
		SpellRadial.close(true)
	end
end

function SpellRadial.click(button: number)
	if not open then
		return
	end
	updateHover()
	if button == 0 then
		if hover < 0 then
			SpellRadial.close(false)
		else
			moved = true
			SpellRadial.close(true)
		end
	end
end

function SpellRadial.frame()
	if open then
		updateHover()
	end
end

hub.MouseButton1Click:Connect(function()
	SpellRadial.close(false)
end)

return SpellRadial