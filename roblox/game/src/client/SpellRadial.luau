--!strict
-- Magic spell wheel on E (js/09-spellwheel.js): eight slots, mouse picks on release; centre / right click opens the list.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local SpellWheel = require(Shared.SpellWheel)
local Themes = require(Shared.Themes)
local Letters = require(script.Parent.Letters)
local Keys = require(Shared.Keys)

local SpellRadial = {} :: any

local gui = Instance.new("ScreenGui")
gui.Name = "SpellRadial"
gui.ResetOnSpawn = false
gui.Enabled = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 20
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

local shade = Instance.new("Frame")
shade.BackgroundColor3 = Color3.new(0, 0, 0)
shade.BackgroundTransparency = 0.52
shade.BorderSizePixel = 0
shade.Size = UDim2.fromScale(1, 1)
shade.Active = false
shade.Parent = gui

-- Wheel pieces sit in a 0×0 root at the cursor so UIScale grows them around the hub.
local wheelRoot = Instance.new("Frame")
wheelRoot.Name = "Wheel"
wheelRoot.BackgroundTransparency = 1
wheelRoot.AnchorPoint = Vector2.new(0.5, 0.5)
wheelRoot.Size = UDim2.fromOffset(0, 0)
wheelRoot.Active = false
wheelRoot.Parent = gui
local wheelScale = Instance.new("UIScale")
wheelScale.Parent = wheelRoot

type Tile = { btn: Frame, accent: Frame, stroke: UIStroke, title: any, sub: TextLabel }
local tiles: { Tile } = {}
local tileCount = 0

local MUTED = Color3.fromRGB(184, 182, 176)
local DIM = Color3.fromRGB(107, 105, 100)

local function pal()
	return Themes.of(Themes.id)
end

local function hexColor(h: string): Color3
	local n = tonumber(string.sub(h, 2), 16) or 0
	return Color3.fromRGB(n // 65536, n // 256 % 256, n % 256)
end

local function makeTile(parent: Instance, i: number): Tile
	local p = pal()
	local btn = Instance.new("Frame")
	btn.Name = "Slot" .. i
	btn.BackgroundColor3 = p.face
	btn.BorderSizePixel = 0
	btn.Size = UDim2.fromOffset(108, 46)
	btn.AnchorPoint = Vector2.new(0.5, 0.5)
	btn.Active = false
	btn.ClipsDescendants = true
	btn.Parent = parent
	local stroke = Instance.new("UIStroke")
	stroke.Color = p.edge
	stroke.Thickness = 1
	stroke.Parent = btn
	local accent = Instance.new("Frame")
	accent.BackgroundColor3 = p.paper
	accent.BorderSizePixel = 0
	accent.Size = UDim2.new(0, 4, 1, 0)
	accent.Position = UDim2.fromOffset(0, 0)
	accent.Parent = btn
	-- Web drawSpellTile: name centred, sub under it. No icon — a 28px picture was crowding the label.
	local title = Letters.new(btn, UDim2.new(0.5, 2, 0, 3), UDim2.new(1, -14, 0, 22), 16, 0.5)
	title.frame.ClipsDescendants = true
	local sub = Instance.new("TextLabel")
	sub.BackgroundTransparency = 1
	sub.Position = UDim2.new(0, 8, 0, 24)
	sub.Size = UDim2.new(1, -12, 0, 18)
	sub.TextColor3 = MUTED
	sub.TextSize = 10
	sub.Font = Enum.Font.SourceSans
	sub.TextXAlignment = Enum.TextXAlignment.Center
	sub.TextTruncate = Enum.TextTruncate.AtEnd
	sub.Parent = btn
	return { btn = btn, accent = accent, stroke = stroke, title = title, sub = sub }
end

local function ensureTiles(n: number)
	while #tiles < n do
		table.insert(tiles, makeTile(wheelRoot, #tiles + 1))
	end
	tileCount = n
	for i, t in tiles do
		t.btn.Visible = i <= n
	end
end

local hub = Instance.new("Frame")
hub.Name = "Hub"
hub.BackgroundTransparency = 1
hub.AnchorPoint = Vector2.new(0.5, 0.5)
hub.Size = UDim2.fromOffset(116, 52)
hub.Position = UDim2.fromOffset(0, -6)
hub.Active = false
hub.Parent = wheelRoot
local peak = Instance.new("Frame")
peak.Name = "Peak"
peak.BorderSizePixel = 0
peak.AnchorPoint = Vector2.new(0.5, 0.5)
peak.Size = UDim2.fromOffset(18, 18)
peak.Position = UDim2.new(0.5, 0, 0, 10)
peak.Rotation = 45
peak.Parent = hub
local hubBody = Instance.new("Frame")
hubBody.Name = "Body"
hubBody.BorderSizePixel = 0
hubBody.Size = UDim2.fromOffset(116, 40)
hubBody.Position = UDim2.fromOffset(0, 12)
hubBody.Parent = hub
local hubStroke = Instance.new("UIStroke")
hubStroke.Thickness = 1
hubStroke.Parent = hubBody
local hubLeft = Instance.new("Frame")
hubLeft.BorderSizePixel = 0
hubLeft.Size = UDim2.new(0, 4, 1, -2)
hubLeft.Position = UDim2.fromOffset(1, 1)
hubLeft.Parent = hubBody
local hubRight = Instance.new("Frame")
hubRight.BorderSizePixel = 0
hubRight.Size = UDim2.new(0, 4, 1, -2)
hubRight.Position = UDim2.new(1, -5, 0, 1)
hubRight.Parent = hubBody
local hubTitle = Letters.new(hubBody, UDim2.new(0.5, 0, 0, 2), UDim2.new(1, -14, 0, 22), 17, 0.5)
local hubSub = Instance.new("TextLabel")
hubSub.BackgroundTransparency = 1
hubSub.Position = UDim2.new(0, 8, 0, 22)
hubSub.Size = UDim2.new(1, -16, 0, 16)
hubSub.TextSize = 10
hubSub.Font = Enum.Font.SourceSans
hubSub.TextXAlignment = Enum.TextXAlignment.Center
hubSub.Parent = hubBody

local hint = Instance.new("TextLabel")
hint.BackgroundTransparency = 1
hint.AnchorPoint = Vector2.new(0.5, 0)
hint.Size = UDim2.fromOffset(520, 18)
hint.Position = UDim2.fromOffset(0, 158 + 48)
hint.TextSize = 12
hint.Font = Enum.Font.SourceSans
hint.TextXAlignment = Enum.TextXAlignment.Center
hint.Parent = wheelRoot

local listRoot = Instance.new("Frame")
listRoot.Name = "List"
listRoot.Visible = false
listRoot.BorderSizePixel = 0
listRoot.AnchorPoint = Vector2.new(0.5, 0.5)
listRoot.Position = UDim2.fromScale(0.5, 0.5)
listRoot.Active = false
listRoot.Parent = gui
local listScale = Instance.new("UIScale")
listScale.Parent = listRoot
local listStroke = Instance.new("UIStroke")
listStroke.Thickness = 1
listStroke.Parent = listRoot
local listLeft = Instance.new("Frame")
listLeft.BorderSizePixel = 0
listLeft.Size = UDim2.new(0, 7, 1, 0)
listLeft.Parent = listRoot
local listRight = Instance.new("Frame")
listRight.BorderSizePixel = 0
listRight.Size = UDim2.new(0, 7, 1, 0)
listRight.Position = UDim2.new(1, -7, 0, 0)
listRight.Parent = listRoot
local listTitle = Letters.new(listRoot, UDim2.fromOffset(20, 8), UDim2.fromOffset(240, 28), 24, 0)
local listClass = Instance.new("TextLabel")
listClass.BackgroundTransparency = 1
listClass.AnchorPoint = Vector2.new(1, 0)
listClass.Position = UDim2.new(1, -20, 0, 10)
listClass.Size = UDim2.fromOffset(200, 22)
listClass.TextSize = 13
listClass.Font = Enum.Font.SourceSans
listClass.TextXAlignment = Enum.TextXAlignment.Right
listClass.Parent = listRoot
local listRule = Instance.new("Frame")
listRule.BorderSizePixel = 0
listRule.Position = UDim2.fromOffset(20, 44)
listRule.Size = UDim2.new(1, -40, 0, 1)
listRule.Parent = listRoot
local listSplit = Instance.new("Frame")
listSplit.BorderSizePixel = 0
listSplit.Position = UDim2.fromOffset(394, 56)
listSplit.Size = UDim2.new(0, 1, 1, -96)
listSplit.Parent = listRoot
local listHint = Instance.new("TextLabel")
listHint.BackgroundTransparency = 1
listHint.Position = UDim2.new(0, 20, 1, -22)
listHint.Size = UDim2.new(1, -40, 0, 16)
listHint.TextSize = 12
listHint.Font = Enum.Font.SourceSans
listHint.TextXAlignment = Enum.TextXAlignment.Left
listHint.Parent = listRoot
-- Same gothic peak as the wheel hub (js/09-panels.js drawHub), 112×40 body.
local listHub = Instance.new("Frame")
listHub.BackgroundTransparency = 1
listHub.AnchorPoint = Vector2.new(0.5, 0.5)
listHub.Size = UDim2.fromOffset(112, 52)
listHub.Parent = listRoot
local listPeak = Instance.new("Frame")
listPeak.Name = "Peak"
listPeak.BorderSizePixel = 0
listPeak.AnchorPoint = Vector2.new(0.5, 0.5)
listPeak.Size = UDim2.fromOffset(18, 18)
listPeak.Position = UDim2.new(0.5, 0, 0, 10)
listPeak.Rotation = 45
listPeak.Parent = listHub
local listHubBody = Instance.new("Frame")
listHubBody.Name = "Body"
listHubBody.BorderSizePixel = 0
listHubBody.Size = UDim2.fromOffset(112, 40)
listHubBody.Position = UDim2.fromOffset(0, 12)
listHubBody.Parent = listHub
local listHubStroke = Instance.new("UIStroke")
listHubStroke.Thickness = 1
listHubStroke.Parent = listHubBody
local listHubLeft = Instance.new("Frame")
listHubLeft.BorderSizePixel = 0
listHubLeft.Size = UDim2.new(0, 4, 1, -2)
listHubLeft.Position = UDim2.fromOffset(1, 1)
listHubLeft.Parent = listHubBody
local listHubRight = Instance.new("Frame")
listHubRight.BorderSizePixel = 0
listHubRight.Size = UDim2.new(0, 4, 1, -2)
listHubRight.Position = UDim2.new(1, -5, 0, 1)
listHubRight.Parent = listHubBody
local listHubTitle = Letters.new(listHubBody, UDim2.new(0.5, 0, 0, 2), UDim2.new(1, -8, 0, 20), 16, 0.5)
local listHubSub = Instance.new("TextLabel")
listHubSub.BackgroundTransparency = 1
listHubSub.Position = UDim2.new(0, 4, 0, 22)
listHubSub.Size = UDim2.new(1, -8, 0, 14)
listHubSub.TextSize = 10
listHubSub.Font = Enum.Font.SourceSans
listHubSub.TextXAlignment = Enum.TextXAlignment.Center
listHubSub.Parent = listHubBody

type ListBit = { btn: Frame, accent: Frame, stroke: UIStroke, title: any, sub: TextLabel, cell: SpellWheel.ListCell? }
local listBits: { ListBit } = {}
local headBits: { { label: TextLabel, bar: Frame, rule: Frame } } = {}
local listWheelTiles: { Tile } = {}

local ghost = makeTile(gui, 0)
ghost.btn.Name = "Ghost"
ghost.btn.Visible = false
ghost.btn.ZIndex = 8
local ghostScale = Instance.new("UIScale")
ghostScale.Parent = ghost.btn

local open = false
local listOpen = false
local hover = -1
local moved = false
local cx, cy = 0, 0
local startX, startY = 0, 0
local scale = 1
local touch = false
local known: { [string]: boolean } = {}
local className = "mage"
local current = ""
local allowAny = false
local abilityKey = "E"
local onPick: ((id: string, index: number) -> ())? = nil
local onPlace: ((id: string, index: number) -> ())? = nil
local onTakeOff: ((index: number) -> ())? = nil
local onLocked: ((name: string) -> ())? = nil
local memSel: { slot: number, id: string, down: boolean }? = nil
local memSlot = -1
local listLay: SpellWheel.ListLayout? = nil

local function paintTile(t: Tile, id: string, name: string, sub: string, color: string, unlocked: boolean, on: boolean, cur: boolean)
	local p = pal()
	t.btn.BackgroundColor3 = if on and unlocked then p.on else p.face
	t.stroke.Color = if on or cur then p.on else (if unlocked then p.edge else p.line)
	t.stroke.Thickness = if cur and not on then 2 else 1
	t.accent.BackgroundColor3 = if unlocked then hexColor(color) else p.lift
	t.title:set(name)
	t.title:tint(if not unlocked then DIM elseif on then p.ink else p.paper)
	t.sub.Text = sub
	t.sub.TextColor3 = if not unlocked then DIM elseif on then p.ink else MUTED
end

local function refreshWheel()
	local slots = SpellRadial._slots :: { string? }
	local p = pal()
	for i = 1, tileCount do
		local id = slots[i]
		local t = tiles[i]
		if id and id ~= "" then
			local unlocked = known[id] == true and SpellWheel.catOpen(id, className, allowAny)
			paintTile(t, id, SpellWheel.title(id), SpellWheel.sub(id), SpellWheel.colorOf(id), unlocked, false, id == current)
		else
			paintTile(t, "", "Empty", "CHOOSE A SPELL", p.line, false, false, false)
		end
		t.btn.Visible = i <= math.max(SpellWheel.slotCount(), #slots)
	end
end

local function layoutWheel()
	local spots = SpellWheel.layout(0, 0, tileCount, 1, touch)
	for i = 1, tileCount do
		local s = spots[i]
		tiles[i].btn.Position = UDim2.fromOffset(math.round(s.x), math.round(s.y))
	end
	hub.Position = UDim2.fromOffset(0, -6)
	local _, ry = SpellWheel.radius(1, touch)
	if tileCount > 8 then
		ry = ry * (tileCount / 8)
	end
	hint.Position = UDim2.fromOffset(0, ry + 48)
	wheelRoot.Position = UDim2.fromOffset(cx, cy)
	wheelScale.Scale = scale
end

local function applyThemeChrome()
	local p = pal()
	peak.BackgroundColor3 = p.slate
	hubBody.BackgroundColor3 = p.slate
	hubStroke.Color = p.paper
	hubLeft.BackgroundColor3 = p.frame
	hubRight.BackgroundColor3 = p.frame
	hubTitle:tint(p.paper)
	hubSub.TextColor3 = MUTED
	hint.TextColor3 = MUTED
	listRoot.BackgroundColor3 = p.slate
	listStroke.Color = p.edge
	listLeft.BackgroundColor3 = p.frame
	listRight.BackgroundColor3 = p.frame
	listTitle:tint(p.paper)
	listClass.TextColor3 = MUTED
	listRule.BackgroundColor3 = p.line
	listSplit.BackgroundColor3 = p.line
	listHint.TextColor3 = p.text
	listPeak.BackgroundColor3 = p.slate
	listHubBody.BackgroundColor3 = p.slate
	listHubStroke.Color = p.paper
	listHubLeft.BackgroundColor3 = p.frame
	listHubRight.BackgroundColor3 = p.frame
	listHubTitle:tint(p.paper)
	listHubSub.TextColor3 = MUTED
end

local function setHub(title: string, sub: string)
	hubTitle:set(title)
	hubSub.Text = sub
	hubSub.Visible = sub ~= ""
end

local function updateWheelHover()
	local mouse = UserInputService:GetMouseLocation()
	if math.sqrt((mouse.X - startX) ^ 2 + (mouse.Y - startY) ^ 2) > 14 then
		moved = true
	end
	hover = SpellWheel.hover(mouse.X, mouse.Y, cx, cy, tileCount, scale, touch)
	local slots = SpellRadial._slots :: { string? }
	local p = pal()
	for i = 1, tileCount do
		local id = slots[i]
		local on = i - 1 == hover
		if id and id ~= "" then
			local unlocked = known[id] == true and SpellWheel.catOpen(id, className, allowAny)
			paintTile(tiles[i], id, SpellWheel.title(id), SpellWheel.sub(id), SpellWheel.colorOf(id), unlocked, on, id == current)
		else
			paintTile(tiles[i], "", "Empty", "CHOOSE A SPELL", p.line, false, on, false)
		end
	end
	local n = math.max(SpellWheel.slotCount(), tileCount)
	if hover >= 0 then
		local id = slots[hover + 1]
		if id and id ~= "" then
			setHub(SpellWheel.title(id), "")
		else
			setHub("Spell list", "")
		end
	else
		setHub("Spell list", "CHOOSE THE " .. tostring(n))
	end
end

local CLASS_LABEL: { [string]: string } = {
	mage = "Wandering Mage",
	cleric = "Cleric",
	knight = "Galvanian Knight",
}

local function ensureListBit(): ListBit
	local t = makeTile(listRoot, #listBits + 1)
	t.btn.AnchorPoint = Vector2.new(0, 0)
	table.insert(listBits, t)
	return t
end

local function ensureHead(): { label: TextLabel, bar: Frame, rule: Frame }
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.TextSize = 17
	label.Font = Enum.Font.SourceSansSemibold
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.Parent = listRoot
	local bar = Instance.new("Frame")
	bar.BorderSizePixel = 0
	bar.Size = UDim2.fromOffset(4, 13)
	bar.Parent = listRoot
	local rule = Instance.new("Frame")
	rule.BorderSizePixel = 0
	rule.Size = UDim2.fromOffset(40, 1)
	rule.Parent = listRoot
	local h = { label = label, bar = bar, rule = rule }
	table.insert(headBits, h)
	return h
end

local function viewSize(): Vector2
	local cam = workspace.CurrentCamera
	return if cam then cam.ViewportSize else Vector2.new(1280, 800)
end

-- Mouse in the list's layout space (virtual pixels before UIScale).
local function listMouse(): (number, number)
	local mouse = UserInputService:GetMouseLocation()
	local L = listLay
	if not L then
		return mouse.X, mouse.Y
	end
	local vs = viewSize()
	local s = listScale.Scale
	if s <= 0 then
		s = 1
	end
	local originX = vs.X / 2 - (L.w * s) / 2
	local originY = vs.Y / 2 - (L.h * s) / 2
	return (mouse.X - originX) / s + L.x, (mouse.Y - originY) / s + L.y
end

local function paintList()
	local slots = SpellRadial._slots :: { string? }
	local rows = SpellWheel.listRows(className, known, allowAny)
	local vs = viewSize()
	local s = SpellWheel.uiScale(vs.X, vs.Y)
	listScale.Scale = s
	ghostScale.Scale = s
	local L = SpellWheel.listLayout(vs.X / s, vs.Y / s, slots, rows)
	listLay = L
	local p = pal()
	listRoot.Size = UDim2.fromOffset(L.w, L.h)
	listTitle:set("Spell list")
	listClass.Text = CLASS_LABEL[className] or className
	listHub.Position = UDim2.fromOffset(L.hubX - L.x, L.hubY - L.y - 6)
	listHubTitle:set("Your wheel")
	listHubSub.Text = `{SpellWheel.filledCount(slots)} OF {math.max(SpellWheel.slotCount(), #slots)}`
	local waiting = memSlot >= 0 or (memSel ~= nil and memSel.slot >= 0)
	listHint.Text = if waiting
		then "Now click the spell to put there"
		elseif memSel then "Now click its place on the wheel"
		else "Click or drag a spell onto the wheel   right click a place: clear it   dot: on the wheel"
	local mx, my = listMouse()
	local mouse = UserInputService:GetMouseLocation()
	local hov: SpellWheel.ListCell? = nil
	for _, c in L.cells do
		if SpellWheel.overCell(mx, my, c) then
			hov = c
			break
		end
	end
	while #listWheelTiles < SpellWheel.slotCount() do
		local t = makeTile(listRoot, 100 + #listWheelTiles)
		t.btn.AnchorPoint = Vector2.new(0, 0)
		table.insert(listWheelTiles, t)
	end
	local wheelCells, catCells = {}, {}
	for _, c in L.cells do
		if c.slot >= 0 then
			table.insert(wheelCells, c)
		else
			table.insert(catCells, c)
		end
	end
	for i, t in listWheelTiles do
		local c = wheelCells[i]
		t.btn.Visible = c ~= nil
		if c then
			t.btn.Position = UDim2.fromOffset(c.x - L.x, c.y - L.y)
			t.btn.Size = UDim2.fromOffset(c.w, c.h)
			local id = c.id
			local on = (memSel ~= nil and memSel.slot == c.slot) or c.slot == memSlot
			local cur = hov == c
			if id ~= "" then
				paintTile(t, id, SpellWheel.title(id), SpellWheel.sub(id), SpellWheel.colorOf(id), true, on or cur, false)
			else
				paintTile(t, "", "Empty", "CHOOSE A SPELL", p.line, false, on or cur, false)
			end
		end
	end
	while #listBits < #catCells do
		ensureListBit()
	end
	for i, t in listBits do
		local c = catCells[i]
		t.btn.Visible = c ~= nil
		t.cell = c
		if c and c.item then
			t.btn.Position = UDim2.fromOffset(c.x - L.x, c.y - L.y)
			t.btn.Size = UDim2.fromOffset(c.w, c.h)
			local on = memSel ~= nil and memSel.slot < 0 and memSel.id == c.id
			local cur = hov == c and c.item.unlocked
			paintTile(t, c.id, c.item.name, c.item.sub, c.item.color, c.item.unlocked, on or cur, false)
			-- stud: this one is on the wheel
			local at = table.find(slots, c.id)
			if at and not t.btn:FindFirstChild("OnWheel") then
				local d = Instance.new("Frame")
				d.Name = "OnWheel"
				d.BorderSizePixel = 0
				d.AnchorPoint = Vector2.new(0.5, 0.5)
				d.Size = UDim2.fromOffset(5, 5)
				d.Position = UDim2.new(1, -6, 0, 6)
				d.Parent = t.btn
				local cnr = Instance.new("UICorner")
				cnr.CornerRadius = UDim.new(1, 0)
				cnr.Parent = d
			end
			local dot = t.btn:FindFirstChild("OnWheel") :: Frame?
			if dot then
				dot.Visible = at ~= nil
				dot.BackgroundColor3 = if on then pal().ink else pal().paper
			end
		end
	end
	while #headBits < #L.heads do
		ensureHead()
	end
	for i, h in headBits do
		local hd = L.heads[i]
		h.label.Visible = hd ~= nil
		h.bar.Visible = hd ~= nil
		h.rule.Visible = hd ~= nil
		if hd then
			h.label.Position = UDim2.fromOffset(hd.x - L.x + 12, hd.y - L.y)
			h.label.Size = UDim2.fromOffset(160, 18)
			h.label.Text = hd.name
			h.label.TextColor3 = if hd.open then p.paper else DIM
			h.bar.Position = UDim2.fromOffset(hd.x - L.x, hd.y - L.y + 3)
			h.bar.BackgroundColor3 = if hd.open then hexColor(hd.color) else p.lift
			h.rule.Position = UDim2.fromOffset(hd.x - L.x + 80, hd.y - L.y + 10)
			h.rule.Size = UDim2.new(1, -(hd.x - L.x + 100), 0, 1)
			h.rule.BackgroundColor3 = p.line
		end
	end
	if memSel and memSel.down and memSel.id ~= "" then
		ghost.btn.Visible = true
		ghost.btn.Position = UDim2.fromOffset(mouse.X, mouse.Y)
		paintTile(ghost, memSel.id, SpellWheel.title(memSel.id), SpellWheel.sub(memSel.id), SpellWheel.colorOf(memSel.id), true, false, true)
	else
		ghost.btn.Visible = false
	end
end

local function closeList()
	listOpen = false
	listRoot.Visible = false
	memSel = nil
	memSlot = -1
	ghost.btn.Visible = false
end

local function hideWheel()
	wheelRoot.Visible = false
end

local function showWheel()
	wheelRoot.Visible = true
	listRoot.Visible = false
	listOpen = false
end

function SpellRadial.openList(place: number?)
	if not open then
		return
	end
	hideWheel()
	listOpen = true
	memSel = nil
	memSlot = place or -1
	applyThemeChrome()
	listRoot.Visible = true
	paintList()
end

local function pickHover()
	local slots = SpellRadial._slots :: { string? }
	if hover < 0 then
		return
	end
	local id = slots[hover + 1]
	if not id or id == "" then
		SpellRadial.openList(hover + 1)
		return
	end
	if not known[id] or not SpellWheel.catOpen(id, className, allowAny) then
		if onLocked then
			onLocked(SpellWheel.title(id))
		end
		return
	end
	if onPick then
		onPick(id, hover + 1)
		current = id
	end
	SpellRadial.close(false)
end

function SpellRadial.isOpen(): boolean
	return open
end

function SpellRadial.isListOpen(): boolean
	return listOpen
end

function SpellRadial.open(
	slots: { string? },
	spellKnown: { [string]: boolean },
	pick: (id: string, index: number) -> (),
	anyClass: boolean?,
	opts: {
		onPlace: ((string, number) -> ())?,
		onTakeOff: ((number) -> ())?,
		onLocked: ((string) -> ())?,
		className: string?,
		current: string?,
		abilityKey: string?,
	}?
)
	local cls = opts and opts.className or Players.LocalPlayer:GetAttribute("PilotClass")
	if type(cls) ~= "string" then
		cls = "mage"
	end
	if cls ~= "mage" and cls ~= "cleric" and not anyClass then
		return false
	end
	onPick = pick
	onPlace = opts and opts.onPlace
	onTakeOff = opts and opts.onTakeOff
	onLocked = opts and opts.onLocked
	known = spellKnown
	className = cls
	allowAny = anyClass == true
	current = (opts and opts.current) or ""
	abilityKey = (opts and opts.abilityKey) or Keys.keyOf("ability")
	if abilityKey == "LeftShift" then
		abilityKey = "Shift"
	end
	local copy: { string? } = {}
	local n = math.max(SpellWheel.slotCount(), #slots)
	for i = 1, n do
		copy[i] = slots[i]
	end
	SpellRadial._slots = copy
	ensureTiles(n)
	local mouse = UserInputService:GetMouseLocation()
	local view = workspace.CurrentCamera :: Camera
	local vs = view.ViewportSize
	touch = UserInputService.TouchEnabled and vs.X < vs.Y
	scale = SpellWheel.uiScale(vs.X, vs.Y)
	cx, cy = SpellWheel.clampCentre(mouse.X, mouse.Y, vs.X, vs.Y, scale)
	startX, startY = mouse.X, mouse.Y
	moved, hover = false, -1
	open = true
	listOpen = false
	memSel = nil
	memSlot = -1
	applyThemeChrome()
	refreshWheel()
	layoutWheel()
	showWheel()
	hint.Text = "Click: ready   right click: change   centre: all spells   " .. abilityKey .. ": close"
	gui.Enabled = true
	updateWheelHover()
	return true
end

function SpellRadial.close(_pick: boolean?)
	if not open then
		return
	end
	open = false
	listOpen = false
	gui.Enabled = false
	wheelRoot.Visible = true
	listRoot.Visible = false
	ghost.btn.Visible = false
	onPick = nil
	onPlace = nil
	onTakeOff = nil
	memSel = nil
end

-- Second press of E: close the list, or close the wheel without picking (js/10-input.js).
function SpellRadial.pressAbility()
	if listOpen then
		closeList()
		open = false
		gui.Enabled = false
		return
	end
	if open then
		SpellRadial.close(false)
	end
end

function SpellRadial.release()
	if not open or listOpen then
		return
	end
	updateWheelHover()
	local slots = SpellRadial._slots :: { string? }
	local id = if hover >= 0 then slots[hover + 1] else nil
	if moved and id and known[id] and SpellWheel.catOpen(id, className, allowAny) then
		pickHover()
	end
end

local function cellAt(mx: number, my: number): SpellWheel.ListCell?
	local L = listLay
	if not L then
		return nil
	end
	for _, c in L.cells do
		if SpellWheel.overCell(mx, my, c) then
			return c
		end
	end
	return nil
end

local function dropOn(place: number, id: string)
	local slots = SpellRadial._slots :: { string? }
	if not SpellWheel.catOpen(id, className, allowAny) or known[id] ~= true then
		if onLocked then
			onLocked(SpellWheel.title(id))
		end
		return
	end
	if SpellWheel.place(slots, id, place) then
		if onPlace then
			onPlace(id, place)
		end
	end
	memSel = nil
	memSlot = -1
	paintList()
end

-- Web dropSpell: an empty place picked first takes whatever is on the other slot.
local function dropSpell(sel: { slot: number, id: string }, place: number)
	local slots = SpellRadial._slots :: { string? }
	local selId = sel.id
	local dest = place
	if sel.slot >= 0 and (not slots[sel.slot] or slots[sel.slot] == "") then
		selId = slots[place] or ""
		dest = sel.slot
	end
	if selId ~= "" then
		dropOn(dest, selId)
	else
		memSel = nil
		memSlot = -1
		paintList()
	end
end

local function listPress(button: number)
	local mx, my = listMouse()
	local L = listLay
	local c = cellAt(mx, my)
	if button == 2 and c and c.slot >= 0 and c.id ~= "" then
		local slots = SpellRadial._slots :: { string? }
		if SpellWheel.takeOff(slots, c.slot) then
			if onTakeOff then
				onTakeOff(c.slot)
			end
		elseif onLocked then
			onLocked("The wheel needs one spell")
		end
		memSel = nil
		paintList()
		return
	end
	if button == 2 or (L and (mx < L.x or mx > L.x + L.w or my < L.y or my > L.y + L.h)) then
		closeList()
		SpellRadial.close(false)
		return
	end
	if button ~= 0 or not c then
		return
	end
	if c.slot >= 0 then
		if memSel and memSel.slot == c.slot and memSel.id == c.id then
			memSel = nil
		elseif memSel then
			dropSpell(memSel, c.slot)
			return
		else
			memSel = { slot = c.slot, id = c.id, down = true }
			memSlot = -1
		end
		paintList()
		return
	end
	if not c.item or not c.item.unlocked then
		if onLocked then
			onLocked(if c.id ~= "" then c.item and (c.item.name .. ": " .. string.lower(c.item.sub)) or "Not known yet" else "Not known yet")
		end
		return
	end
	local place = if memSel and memSel.slot >= 0 then memSel.slot elseif memSlot >= 0 then memSlot else -1
	if place >= 0 then
		dropSpell({ slot = -1, id = c.id }, place)
	else
		memSel = if memSel and memSel.id == c.id then nil else { slot = -1, id = c.id, down = true }
		paintList()
	end
end

local function listRelease()
	if not memSel or not memSel.down then
		return
	end
	memSel.down = false
	local mx, my = listMouse()
	local c = cellAt(mx, my)
	if c and memSel.slot == c.slot and memSel.id == c.id then
		paintList()
		return
	end
	if c and c.slot >= 0 then
		dropSpell(memSel, c.slot)
		return
	end
	local L = listLay
	if memSel.slot >= 0 and memSel.id ~= "" and L and mx > L.x + 408 then
		if mx >= L.x and mx <= L.x + L.w and my >= L.y and my <= L.y + L.h then
			local slots = SpellRadial._slots :: { string? }
			if SpellWheel.takeOff(slots, memSel.slot) and onTakeOff then
				onTakeOff(memSel.slot)
			end
			memSel = nil
		end
	end
	paintList()
end

function SpellRadial.click(button: number)
	if not open then
		return
	end
	if listOpen then
		listPress(button)
		return
	end
	updateWheelHover()
	if button == 0 then
		if hover < 0 then
			SpellRadial.openList()
		else
			pickHover()
		end
	elseif button == 2 then
		if hover < 0 then
			SpellRadial.close(false)
		else
			SpellRadial.openList(hover + 1)
		end
	end
end

function SpellRadial.frame()
	if not open then
		return
	end
	local vs = viewSize()
	scale = SpellWheel.uiScale(vs.X, vs.Y)
	touch = UserInputService.TouchEnabled and vs.X < vs.Y
	if listOpen then
		paintList()
		return
	end
	layoutWheel()
	updateWheelHover()
end

UserInputService.InputEnded:Connect(function(input)
	if not open or not listOpen then
		return
	end
	if input.UserInputType == Enum.UserInputType.MouseButton1 then
		listRelease()
	end
end)

ensureTiles(SpellWheel.slotCount())
applyThemeChrome()

return SpellRadial
