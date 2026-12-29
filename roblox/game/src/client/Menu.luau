--!strict
-- Web main menu on Roblox (js/17-menu.js, css/game.css). Own ScreenGui so HUD scale cannot squash it.
local Players = game:GetService("Players")
local GuiService = game:GetService("GuiService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local MenuView = require(Shared.MenuView)
local Themes = require(Shared.Themes)
local Looks = require(Shared.Looks)
local Keys = require(Shared.Keys)
local MenuParty = require(Shared.MenuParty)
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)
local Sounds = require(script.Parent.Sounds)
local UiArt = require(script.Parent.UiArt)
local MenuDoll = require(script.Parent.MenuDoll)
local MapPreview = require(Shared.MapPreview)

local Menu = {}

local FONTS: { [string]: Enum.Font } = {
	Fondamento = Enum.Font.Fondamento,
	Antique = Enum.Font.Antique,
	Garamond = Enum.Font.Garamond,
	SourceSans = Enum.Font.SourceSans,
	display = Enum.Font.Fondamento,
	body = Enum.Font.SourceSans,
}

local look = Looks.blank("Male")
local state = MenuView.blank()
local open = false
local waitingAction: string? = nil
local onPlay: ((string, string?) -> ())? = nil
local onClass: ((number, string) -> ())? = nil
local onLooks: ((string) -> ())? = nil
local onTheme: (() -> ())? = nil
local volume = 1
local progressWords: string? = nil
local idleClock = 0
local focusId = "play"
local widgets: { [string]: GuiButton } = {}
local touchMode = "auto"

local player = Players.LocalPlayer
local gui = Instance.new("ScreenGui")
gui.Name = "MainMenu"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 25
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Enabled = true
gui.Parent = player:WaitForChild("PlayerGui")

local root = Instance.new("Frame")
root.Name = "Root"
root.Size = UDim2.fromScale(1, 1)
root.BackgroundTransparency = 1
root.BorderSizePixel = 0
root.Visible = false
root.Parent = gui

local function pal()
	return Themes.of(state.theme)
end

local function displayFont(): Enum.Font
	return FONTS[MenuView.displayFont(state.theme)] or Enum.Font.Fondamento
end

local function viewport(): (number, number)
	local cam = workspace.CurrentCamera
	local vs = if cam then cam.ViewportSize else Vector2.new(1280, 720)
	return math.max(1, vs.X), math.max(1, vs.Y)
end

local function clickSound()
	pcall(function()
		Sounds.play("ui_click")
	end)
end

local function clearKids()
	for _, ch in root:GetChildren() do
		ch:Destroy()
	end
	table.clear(widgets)
end

local function applyArt(label: ImageLabel, key: string)
	if key == "" then
		label.Image = ""
		return
	end
	local content = UiArt.content(key)
	if content then
		label.ImageContent = content
	end
	if key == "wood" or string.sub(key, -5) == "_back" then
		label.ScaleType = Enum.ScaleType.Crop
	else
		label.ScaleType = Enum.ScaleType.Fit
	end
end

local function idleName(): string
	local p = Looks.bodyPrefix("knight", Looks.feminine(look))
	local dir = (math.floor(idleClock * 2) % 4) * 2
	return Looks.idlePic(if p ~= "" then p else "", dir)
end

local function paintLook(box: GuiObject)
	local function layer(name: string): ImageLabel
		local existing = box:FindFirstChild(name)
		if existing and existing:IsA("ImageLabel") then
			return existing
		end
		local n = Instance.new("ImageLabel")
		n.Name = name
		n.BackgroundTransparency = 1
		n.BorderSizePixel = 0
		n.ScaleType = Enum.ScaleType.Stretch
		n.Parent = box
		return n
	end
	local body, eyes, mouth, hair, beard = layer("Body"), layer("Eyes"), layer("Mouth"), layer("Hair"), layer("Beard")
	local name = idleName()
	local pic = Atlas.pics[name]
	local k = 1.2
	local feetX, feetY = box.AbsoluteSize.X * 0.5, box.AbsoluteSize.Y * 0.88
	if pic then
		k = math.min((box.AbsoluteSize.X * 0.7) / pic[4], (box.AbsoluteSize.Y * 0.85) / pic[5])
	end
	local function show(label: ImageLabel, picName: string?)
		if not picName or not Atlas.pics[picName] then
			label.Visible = false
			return
		end
		local p = Atlas.pics[picName]
		label.Visible = true
		Panels.picture(label, picName)
		local ox = p[6] or p[4] / 2
		local oy = p[7] or p[5]
		label.AnchorPoint = Vector2.new(ox / math.max(1, p[4]), oy / math.max(1, p[5]))
		label.Position = UDim2.fromOffset(feetX, feetY)
		label.Size = UDim2.fromOffset(p[4] * k, p[5] * k)
	end
	show(body, name)
	show(eyes, Looks.pic("eyes", look.eyes or "", 0))
	show(mouth, Looks.pic("mouth", look.mouth or "", 0))
	if not Looks.hairOnFilm(look) then
		show(hair, Looks.pic("hair", look.hair, 0))
	else
		hair.Visible = false
	end
	show(beard, Looks.pic("beard", look.beard or "none", 0))
end

local function styleButton(b: TextButton, n: MenuView.Node, p: any)
	b.AutoButtonColor = false
	b.Selectable = true
	b.BorderSizePixel = 0
	b.TextWrapped = true
	b.Font = if n.font == "body" or n.role == "link" or n.role == "roster" or n.role == "keycap"
		then Enum.Font.SourceSansBold
		else displayFont()
	b.TextSize = n.size or 20
	b.Text = n.text or ""
	b.TextXAlignment = if n.align == "left" or n.role == "class" or n.role == "roster"
		then Enum.TextXAlignment.Left
		else Enum.TextXAlignment.Center
	b.TextYAlignment = Enum.TextYAlignment.Center
	local stroke = Instance.new("UIStroke")
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Thickness = 1
	stroke.Parent = b
	local function rest()
		if n.on or n.role == "primary" then
			b.BackgroundTransparency = 0
			b.BackgroundColor3 = p.on
			b.TextColor3 = p.ink
			stroke.Color = p.edge
			stroke.Thickness = 1
		elseif n.role == "link" then
			b.BackgroundTransparency = 1
			b.TextColor3 = p.paper
			stroke.Thickness = if n.id == "news" then 1 else 0
			stroke.Color = p.edge
		elseif n.role == "warn" then
			b.BackgroundTransparency = 0
			b.BackgroundColor3 = Color3.fromRGB(168, 38, 43)
			b.TextColor3 = Color3.new(1, 1, 1)
			stroke.Color = Color3.fromRGB(210, 88, 92)
		elseif n.role == "class" and not n.on then
			b.BackgroundTransparency = 1
			b.TextColor3 = p.paper
			stroke.Thickness = 0
		else
			b.BackgroundTransparency = 0
			b.BackgroundColor3 = p.face
			b.TextColor3 = p.paper
			stroke.Color = p.edge
		end
		if waitingAction and n.dest == "bind:" .. waitingAction then
			b.Text = "Press a key…   " .. (n.text or "")
		end
	end
	local function hover()
		b.BackgroundTransparency = 0
		b.BackgroundColor3 = p.on
		b.TextColor3 = p.ink
	end
	rest()
	b.MouseEnter:Connect(hover)
	b.MouseLeave:Connect(rest)
	b.SelectionGained:Connect(hover)
	b.SelectionLost:Connect(rest)
end

local function setVolume(v: number)
	volume = math.clamp(v, 0, 1)
	pcall(function()
		UserSettings():GetService("UserGameSettings").MasterVolume = volume
	end)
end

local function applyLooks(dest: string)
	if dest == "cycle:gender" then
		look = Looks.blank(state.gender)
		return
	end
	if dest == "look:Hair" then
		look.hair = Looks.cycle(Looks.hairs(), look.hair, 1)
	elseif dest == "look:Eyes" then
		look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1)
	elseif dest == "look:Mouth" then
		look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1)
	elseif dest == "look:Beard" then
		look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
	elseif dest == "look:randomize" then
		look.hair = Looks.cycle(Looks.hairs(), look.hair, 1 + math.random(3))
		look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1 + math.random(2))
		look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1 + math.random(2))
		if Looks.feminine(look) then
			look.beard = "none"
		else
			look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
		end
	end
end

function Menu.paint()
	local vw, vh = viewport()
	local nodes = MenuView.layout(vw, vh, state)
	clearKids()
	local p = pal()
	root.BackgroundColor3 = p.backdrop
	root.BackgroundTransparency = if state.theme == "plain" then 0 else 1
	if not root.Visible then
		return
	end
	for _, n in nodes do
		local pos = UDim2.fromOffset(n.x, n.y)
		local size = UDim2.fromOffset(n.w, n.h)
		if n.kind == "button" then
			local b = Instance.new("TextButton")
			b.Name = n.id
			b.Position = pos
			b.Size = size
			b.Parent = root
			styleButton(b, n, p)
			if n.role == "class" then
				local cid = string.match(n.id, "^class_(.+)$")
				if cid then
					local icon = Instance.new("ImageLabel")
					icon.BackgroundTransparency = 1
					icon.Size = UDim2.fromOffset(28, 28)
					icon.Position = UDim2.fromOffset(6, math.max(4, (n.h - 28) / 2))
					icon.Parent = b
					applyArt(icon, "icon_" .. cid)
					b.TextXAlignment = Enum.TextXAlignment.Left
					b.Text = "     " .. (n.text or "")
				end
			end
			if n.role == "roster" then
				local pad = Instance.new("UIPadding")
				pad.PaddingLeft = UDim.new(0, math.min(52, n.h + 4))
				pad.PaddingRight = UDim.new(0, 6)
				pad.Parent = b
			end
			if n.pic and n.pic ~= "" then
				local tile = Instance.new("ImageLabel")
				tile.BackgroundTransparency = 1
				tile.BorderSizePixel = 0
				tile.Size = UDim2.new(1, -4, 1, -4)
				tile.Position = UDim2.fromOffset(2, 2)
				tile.ZIndex = b.ZIndex + 1
				tile.Parent = b
				pcall(Panels.picture, tile, n.pic)
				if n.text == "" then
					b.Text = ""
				end
			end
			b.Activated:Connect(function()
				focusId = n.id
				if n.dest then
					Menu.go(n.dest)
				end
			end)
			widgets[n.id] = b
		elseif n.kind == "title" then
			local t = Instance.new("TextLabel")
			t.BackgroundTransparency = 1
			t.Position = pos
			t.Size = size
			t.Font = displayFont()
			t.TextSize = n.size or 36
			t.TextColor3 = p.paper
			t.Text = MenuView.TITLE_LINE1 .. "\n" .. MenuView.TITLE_LINE2
			t.TextXAlignment = Enum.TextXAlignment.Left
			t.TextYAlignment = Enum.TextYAlignment.Bottom
			t.Parent = root
			local line = Instance.new("Frame")
			line.BorderSizePixel = 0
			line.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
			line.BackgroundTransparency = 0.74
			line.Position = UDim2.new(0, 0, 1, -1)
			line.Size = UDim2.new(1, 0, 0, 1)
			line.Parent = t
		elseif n.kind == "label" then
			local t = Instance.new("TextLabel")
			t.BackgroundTransparency = 1
			t.Position = pos
			t.Size = size
			t.Font = if n.font == "display" then displayFont() else Enum.Font.SourceSansBold
			t.TextSize = n.size or 14
			t.TextColor3 = if n.role == "body" then p.text else p.paper
			t.Text = n.text or ""
			t.TextWrapped = true
			t.TextXAlignment = if n.role == "center" then Enum.TextXAlignment.Center else Enum.TextXAlignment.Left
			t.TextYAlignment = Enum.TextYAlignment.Top
			if n.role == "muted" then
				t.TextSize = n.size or 12
				t.TextXAlignment = Enum.TextXAlignment.Center
			end
			if n.align == "center" or n.role == "center" then
				t.TextXAlignment = Enum.TextXAlignment.Center
			end
			t.TextYAlignment = Enum.TextYAlignment.Center
			t.Parent = root
		elseif n.kind == "panel" then
			local f = Instance.new("Frame")
			f.Position = pos
			f.Size = size
			f.BorderSizePixel = 0
			f.Parent = root
			if n.role == "dim" then
				f.BackgroundColor3 = Color3.fromRGB(11, 8, 8)
				f.BackgroundTransparency = 0.19
				f.ZIndex = 2
			elseif n.role == "sill" then
				f.BackgroundColor3 = p.frame
				local stroke = Instance.new("UIStroke")
				stroke.Color = p.line
				stroke.Thickness = 1
				stroke.Parent = f
			elseif n.role == "line" then
				f.BackgroundColor3 = p.edge
				f.BackgroundTransparency = 0.35
			elseif n.role == "bar" or n.role == "slider" then
				f.BackgroundColor3 = p.lift or p.face
				local fill = Instance.new("Frame")
				fill.BorderSizePixel = 0
				fill.BackgroundColor3 = p.on
				fill.Size = UDim2.new(math.clamp(n.fill or 1, 0, 1), 0, 1, 0)
				fill.Parent = f
			else
				f.BackgroundColor3 = p.slate
				local stroke = Instance.new("UIStroke")
				stroke.Color = p.frame
				stroke.Thickness = if n.role == "dialog" then 4 elseif n.role == "card" then 7 else 8
				stroke.Parent = f
				if n.themeArt and n.themeArt ~= "" then
					local cap = Instance.new("ImageLabel")
					cap.BackgroundTransparency = 1
					cap.BorderSizePixel = 0
					cap.AnchorPoint = Vector2.new(0, 1)
					cap.Position = UDim2.fromOffset(-n.w * 0.04, 2)
					cap.Size = UDim2.fromOffset(n.w * 1.08, n.w * (197 / 490))
					cap.Parent = f
					applyArt(cap, UiArt.themePic(state.theme, n.themeArt))
				end
			end
		elseif n.kind == "image" then
			local im = Instance.new("ImageLabel")
			im.Position = pos
			im.Size = size
			im.BorderSizePixel = 0
			im.BackgroundTransparency = 1
			if n.role == "backdrop" then
				im.BackgroundColor3 = p.backdrop
				im.BackgroundTransparency = 0
			end
			im.Parent = root
			if n.role == "themeThumb" and n.who then
				applyArt(im, UiArt.themePic(n.who, "window"))
			elseif n.role == "mapPreview" then
				im.BackgroundColor3 = Color3.fromRGB(40, 48, 32)
				im.BackgroundTransparency = 0
				im.ClipsDescendants = true
				local cols = math.max(16, math.min(48, math.floor(n.w / 4)))
				local rows = math.max(12, math.min(36, math.floor(n.h / 4)))
				local cells = MapPreview.raster(n.who or "field", cols, rows)
				local cw, ch = n.w / cols, n.h / rows
				for _, cell in cells do
					local px = Instance.new("Frame")
					px.BorderSizePixel = 0
					px.BackgroundColor3 = Color3.new(cell.r, cell.g, cell.b)
					px.Position = UDim2.fromOffset((cell.x - 1) * cw, (cell.y - 1) * ch)
					px.Size = UDim2.fromOffset(cw + 1, ch + 1)
					px.Parent = im
				end
			elseif n.themeArt and n.themeArt ~= "" then
				applyArt(im, UiArt.themePic(state.theme, n.themeArt))
			end
			if n.role == "character" or n.role == "window" or n.role == "attract" then
				im.ClipsDescendants = true
			end
			if n.role == "character" then
				local slot = state.party[if state.screen == "creator" then 1 else state.edit + 1]
				local who = n.who or (if slot then (slot.subclass or slot.class) else "knight")
				local coded = n.looks or (if slot then slot.looks else nil)
				local face = if coded then Looks.decode(coded) else look
				face.gender = state.gender
				task.defer(function()
					if im.Parent then
						pcall(MenuDoll.portrait, im, MenuParty.parentOf(who), who, face, idleClock)
					end
				end)
			elseif n.role == "attract" then
				task.defer(function()
					if im.Parent then
						pcall(MenuDoll.attract, im, idleClock)
					end
				end)
			end
		end
	end
	if progressWords then
		local bar = Instance.new("TextLabel")
		bar.BackgroundTransparency = 1
		bar.Size = UDim2.new(1, -24, 0, 22)
		bar.Position = UDim2.new(0, 12, 1, -30)
		bar.Font = Enum.Font.SourceSans
		bar.TextSize = 16
		bar.TextColor3 = p.paper
		bar.TextXAlignment = Enum.TextXAlignment.Left
		bar.Text = progressWords
		bar.Parent = root
	end
	if state.settingsTab == "sound" and state.overlay == "settings" then
		for _, ch in root:GetChildren() do
			if ch.Name == "volUp" and ch:IsA("GuiObject") then
				local lab = Instance.new("TextLabel")
				lab.BackgroundTransparency = 1
				lab.Position = UDim2.fromOffset(ch.Position.X.Offset + 52, ch.Position.Y.Offset)
				lab.Size = UDim2.fromOffset(160, 32)
				lab.Font = Enum.Font.SourceSans
				lab.TextSize = 16
				lab.TextColor3 = p.paper
				lab.TextXAlignment = Enum.TextXAlignment.Left
				lab.Text = `Volume  {math.floor(volume * 100 + 0.5)}%`
				lab.Parent = root
			end
		end
	end
	local focus = widgets[focusId]
	if focus then
		pcall(function()
			GuiService.SelectedObject = focus
		end)
	else
		local order = MenuView.focusOrder(nodes)
		if order[1] and widgets[order[1]] then
			focusId = order[1]
			pcall(function()
				GuiService.SelectedObject = widgets[focusId]
			end)
		end
	end
end

function Menu.go(dest: string)
	clickSound()
	if string.sub(dest, 1, 5) == "bind:" then
		local action = string.sub(dest, 6)
		waitingAction = if waitingAction == action then nil else action
		Menu.paint()
		return
	end
	if dest == "vol:+" then
		setVolume(volume + 0.1)
	elseif dest == "vol:-" then
		setVolume(volume - 0.1)
	elseif string.sub(dest, 1, 6) == "touch:" then
		touchMode = string.sub(dest, 7)
	elseif dest == "settings:reset" then
		Keys.reset()
		Themes.apply("classic")
		state.theme = "classic"
		setVolume(1)
		if onTheme then
			onTheme()
		end
	end
	local nxt, action = MenuView.apply(state, dest)
	state = nxt
	if string.sub(dest, 1, 6) == "theme:" then
		Themes.apply(state.theme)
		if onTheme then
			onTheme()
		end
	end
	local slot = state.party[if state.screen == "creator" then 1 else state.edit + 1]
	if slot and slot.looks then
		look = Looks.decode(slot.looks)
		look.gender = state.gender
	end
	if string.sub(dest, 1, 6) == "class:" or string.sub(dest, 1, 4) == "sub:" then
		local cid = string.sub(dest, if string.sub(dest, 1, 4) == "sub:" then 5 else 7)
		if onClass then
			onClass(state.edit, cid)
		end
	end
	if action and onPlay then
		if onLooks then
			onLooks(Looks.encode(look))
		end
		onPlay(action, MenuView.partyEncode(state))
		return
	end
	if dest == "overlay:close" and not open then
		Menu.hideSettings()
		return
	end
	Menu.paint()
end

function Menu.onPlay(fn: ((string, string?) -> ())?)
	onPlay = fn
end

function Menu.onClass(fn: ((number, string) -> ())?)
	onClass = fn
end

function Menu.onLooks(fn: ((string) -> ())?)
	onLooks = fn
end

function Menu.onTheme(fn: (() -> ())?)
	onTheme = fn
end

function Menu.looksEncode(): string
	local slot = state.party[1]
	if slot and slot.looks then
		return slot.looks
	end
	return Looks.encode(look)
end

function Menu.partyEncode(): string
	return MenuView.partyEncode(state)
end

function Menu.look(): any
	return look
end

function Menu.shown(): boolean
	return open
end

function Menu.settingsShown(): boolean
	return state.overlay == "settings"
end

function Menu.show()
	open = true
	state.screen = "home"
	state.overlay = nil
	gui.Enabled = true
	root.Visible = true
	Menu.paint()
	pcall(function()
		task.spawn(function()
			pcall(Panels.loadMode, "looks")
			if open then
				Menu.paint()
			end
		end)
	end)
end

function Menu.hide()
	open = false
	state.overlay = nil
	root.Visible = false
	waitingAction = nil
	pcall(function()
		GuiService.SelectedObject = nil
	end)
end

function Menu.toggleSettings()
	if open then
		if state.overlay == "settings" then
			state.overlay = nil
		else
			state.overlay = "settings"
		end
		root.Visible = true
		Menu.paint()
		return
	end
	if state.overlay == "settings" then
		Menu.hideSettings()
		return
	end
	state.screen = "hidden"
	state.overlay = "settings"
	root.Visible = true
	gui.Enabled = true
	Menu.paint()
end

function Menu.hideSettings()
	state.overlay = nil
	waitingAction = nil
	if not open then
		root.Visible = false
	end
	Menu.paint()
end

function Menu.setProgress(words: string?)
	progressWords = words
	if words and not root.Visible then
		open = true
		state.screen = "home"
		root.Visible = true
	end
	if root.Visible then
		Menu.paint()
	end
end

function Menu.eatKey(input: InputObject): boolean
	if not waitingAction or input.KeyCode == Enum.KeyCode.Unknown then
		return false
	end
	if input.KeyCode == Enum.KeyCode.Escape then
		waitingAction = nil
		Menu.paint()
		return true
	end
	Keys.bind(waitingAction, input.KeyCode.Name)
	waitingAction = nil
	local act = ReplicatedStorage:FindFirstChild("Act")
	if act and act:IsA("RemoteEvent") then
		act:FireServer("binds", Keys.encode())
	end
	Menu.paint()
	return true
end

function Menu.back(): boolean
	if not root.Visible then
		return false
	end
	if state.overlay then
		Menu.go("overlay:close")
		return true
	end
	if state.screen == "party" then
		Menu.go("modes")
		return true
	end
	if state.screen == "modes" or state.screen == "creator" then
		Menu.go("home")
		return true
	end
	return false
end

UserInputService.InputBegan:Connect(function(input, taken)
	if not root.Visible then
		return
	end
	if Menu.eatKey(input) then
		return
	end
	if taken then
		return
	end
	local key = input.KeyCode
	if key == Enum.KeyCode.Escape then
		Menu.back()
		return
	end
	local dir = 0
	if key == Enum.KeyCode.DPadDown or key == Enum.KeyCode.Down then
		dir = 1
	elseif key == Enum.KeyCode.DPadUp or key == Enum.KeyCode.Up then
		dir = -1
	end
	if dir ~= 0 then
		local vw, vh = viewport()
		focusId = MenuView.nextFocus(MenuView.layout(vw, vh, state), focusId, dir)
		Menu.paint()
	end
end)

local function watchCamera(cam: Camera)
	cam:GetPropertyChangedSignal("ViewportSize"):Connect(function()
		if root.Visible then
			Menu.paint()
		end
	end)
end
if workspace.CurrentCamera then
	watchCamera(workspace.CurrentCamera)
end
workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(function()
	if workspace.CurrentCamera then
		watchCamera(workspace.CurrentCamera)
	end
end)

local function syncCoop()
	local host = workspace:GetAttribute("HostId")
	local begun = workspace:GetAttribute("Begun")
	local wasGuest = state.guest
	state.guest = type(host) == "number" and host ~= player.UserId
	if begun == true and root.Visible then
		Menu.hide()
		return
	end
	if state.guest ~= wasGuest and root.Visible then
		Menu.paint()
	end
end

workspace:GetAttributeChangedSignal("HostId"):Connect(syncCoop)
workspace:GetAttributeChangedSignal("Begun"):Connect(syncCoop)
task.defer(syncCoop)

RunService.Heartbeat:Connect(function(dt)
	if not root.Visible then
		return
	end
	idleClock += dt
	for _, ch in root:GetChildren() do
		if not ch:IsA("GuiObject") then
			continue
		end
		if ch.Name == "attract" then
			pcall(MenuDoll.attract, ch, idleClock)
		elseif ch.Name == "portraitArt" or ch.Name == "creatorArt" then
			local slot = state.party[if state.screen == "creator" then 1 else state.edit + 1]
			local who = if slot then (slot.subclass or slot.class) else "knight"
			local face = if slot and slot.looks then Looks.decode(slot.looks) else look
			pcall(MenuDoll.portrait, ch, MenuParty.parentOf(who), who, face, idleClock)
		elseif string.sub(ch.Name, 1, 9) == "rosterArt" then
			local i = tonumber(string.sub(ch.Name, 10))
			local member = i and state.party[i]
			if member then
				local who = member.subclass or member.class
				local face = if member.looks then Looks.decode(member.looks) else look
				pcall(MenuDoll.portrait, ch, MenuParty.parentOf(who), who, face, idleClock)
			end
		end
	end
end)

task.spawn(function()
	pcall(function()
		UiArt.content("wood")
		UiArt.content("arch")
		UiArt.content("window")
		UiArt.content("frame")
	end)
end)

return Menu
