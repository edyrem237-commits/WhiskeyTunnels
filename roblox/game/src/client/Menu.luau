--!strict
-- Web main menu on Roblox (js/17-menu.js, css/game.css). Own ScreenGui so HUD scale cannot squash it.
local Players = game:GetService("Players")
local GuiService = game:GetService("GuiService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local MenuView = require(Shared.MenuView)
local MenuStats = require(Shared.MenuStats)
local Themes = require(Shared.Themes)
local Looks = require(Shared.Looks)
local Keys = require(Shared.Keys)
local SoundsVol = require(Shared.SoundsVol)
local MenuParty = require(Shared.MenuParty)
local Panels = require(script.Parent.Panels)
local Sounds = require(script.Parent.Sounds)
local UiArt = require(script.Parent.UiArt)
local MenuDoll = require(script.Parent.MenuDoll)
local MenuAttract = require(script.Parent.MenuAttract)
local MapPreview = require(Shared.MapPreview)

local Menu = {}

-- Web headings: Cormorant/Georgia → Garamond. Body/buttons: system-ui 400/600 → Gotham/GothamBold.
local FONTS: { [string]: Enum.Font } = {
	Garamond = Enum.Font.Garamond,
	Gotham = Enum.Font.Gotham,
	GothamBold = Enum.Font.GothamBold,
	Fondamento = Enum.Font.Garamond,
	Antique = Enum.Font.Garamond,
	SourceSans = Enum.Font.Gotham,
	display = Enum.Font.Garamond,
	body = Enum.Font.Gotham,
}

local function bodyFont(bold: boolean?): Enum.Font
	return if bold then Enum.Font.GothamBold else Enum.Font.Gotham
end

local look = Looks.blank("Male", 0)
local state = MenuView.blank()
local open = false
local waitingAction: string? = nil
local onPlay: ((string, string?) -> ())? = nil
local onClass: ((number, string) -> ())? = nil
local onLooks: ((string) -> ())? = nil
local onTheme: (() -> ())? = nil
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

do
	local saved = player:GetAttribute("Volumes")
	if type(saved) == "string" and SoundsVol.validEncode(saved) then
		SoundsVol.setAll(SoundsVol.decode(saved))
	end
	state.vol = SoundsVol.get()
	player:GetAttributeChangedSignal("Volumes"):Connect(function()
		local v = player:GetAttribute("Volumes")
		if type(v) == "string" and SoundsVol.validEncode(v) then
			SoundsVol.setAll(SoundsVol.decode(v))
			state.vol = SoundsVol.get()
		end
	end)
end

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
	return FONTS[MenuView.displayFont(state.theme)] or Enum.Font.Garamond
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

local function styleButton(b: TextButton, n: MenuView.Node, p: any)
	b.AutoButtonColor = false
	b.Selectable = true
	b.BorderSizePixel = 0
	b.TextWrapped = true
	-- Web `#menu button` uses var(--display) serif (Cormorant/Georgia → Garamond).
	b.Font = if n.font == "body" or n.role == "keycap" or n.role == "link"
		then bodyFont(n.role ~= "link")
		else displayFont()
	b.TextSize = n.size or 20
	b.Text = n.text or ""
	b.TextXAlignment = if n.align == "left" or n.role == "class" or n.role == "roster"
		then Enum.TextXAlignment.Left
		else Enum.TextXAlignment.Center
	b.TextYAlignment = Enum.TextYAlignment.Center
	if n.id == "mapPick" then
		local pad = Instance.new("UIPadding")
		pad.PaddingLeft = UDim.new(0, 16)
		pad.PaddingRight = UDim.new(0, 12)
		pad.PaddingTop = UDim.new(0, 6)
		pad.PaddingBottom = UDim.new(0, 6)
		pad.Parent = b
		b.TextYAlignment = Enum.TextYAlignment.Center
	end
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
			b.BackgroundTransparency = 0.28
			b.BackgroundColor3 = p.face
			b.TextColor3 = p.paper
			stroke.Color = p.edge
			stroke.Thickness = 1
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

local function saveVols()
	local actEv = ReplicatedStorage:FindFirstChild("Act")
	if actEv and actEv:IsA("RemoteEvent") then
		actEv:FireServer("vols", SoundsVol.encode())
	end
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
		look.hair = Looks.cycle(Looks.hairs(state.gender), look.hair, 1 + math.random(3))
		look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1 + math.random(2))
		look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1 + math.random(2))
		if Looks.feminine(look) then
			look.beard = "none"
		else
			look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
		end
	end
end

local function stampLookHead(b: TextButton)
	if b:GetAttribute("stamped") then
		return
	end
	local who = b:GetAttribute("who")
	if type(who) ~= "string" or who == "" then
		who = "knight"
	end
	local coded = b:GetAttribute("looks")
	local face = if type(coded) == "string" and coded ~= "" then Looks.decode(coded) else look
	face.gender = state.gender
	b:SetAttribute("stamped", true)
	pcall(MenuDoll.bust, b, MenuParty.parentOf(who), who, face, 0, 0)
end

local function stampVisibleHeads(pane: ScrollingFrame)
	local y0 = pane.CanvasPosition.Y
	local view = pane.AbsoluteWindowSize.Y
	if view < 8 then
		view = pane.AbsoluteSize.Y
	end
	local y1 = y0 + view
	for _, ch in pane:GetChildren() do
		if ch:IsA("TextButton") and ch:GetAttribute("lookHead") then
			local y = ch.Position.Y.Offset
			local h = ch.Size.Y.Offset
			if y + h >= y0 - 16 and y <= y1 + 16 then
				stampLookHead(ch)
			end
		end
	end
end

function Menu.paint()
	pcall(MenuAttract.stop)
	local vw, vh = viewport()
	local nodes = MenuView.layout(vw, vh, state)
	clearKids()
	local p = pal()
	root.BackgroundColor3 = p.backdrop
	root.BackgroundTransparency = if state.theme == "plain" then 0 else 1
	if not root.Visible then
		return
	end
	local lookPane: ScrollingFrame? = nil
	local lookPaneRect: MenuView.Rect? = nil
	local function chromeId(id: string): boolean
		return id == "mapPick"
			or id == "mapArt"
			or id == "start"
			or id == "waitingBar"
			or id == "exitMenu"
			or id == "reset"
			or id == "closeSet"
			or id == "settings"
			or id == "back"
	end
	local function inLookPane(n: MenuView.Node): boolean
		if not lookPane or not lookPaneRect then
			return false
		end
		if chromeId(n.id) or n.role == "primary" or n.role == "attract" or n.role == "fade" or n.role == "window" or n.role == "frame" then
			return false
		end
		local r = lookPaneRect
		if n.x + n.w <= r.x or n.x >= r.x + r.w then
			return false
		end
		return n.y >= r.y - 1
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
					local side = math.max(18, math.min(32, n.h - 6))
					local icon = Instance.new("ImageLabel")
					icon.BackgroundColor3 = Color3.fromRGB(236, 228, 210)
					icon.BackgroundTransparency = 0.15
					icon.BorderSizePixel = 0
					icon.Size = UDim2.fromOffset(side, side)
					-- the padding keeps the name clear of the emblem, and moves the emblem too
					local gap = side + 8
					local pad = Instance.new("UIPadding")
					pad.PaddingLeft = UDim.new(0, gap)
					pad.Parent = b
					icon.Position = UDim2.fromOffset(4 - gap, math.max(2, (n.h - side) / 2))
					icon.Parent = b
					pcall(Panels.picture, icon, "emblem_" .. cid)
					b.TextXAlignment = Enum.TextXAlignment.Left
					b.Text = n.text or ""
				end
			end
			if n.role == "roster" then
				local pad = Instance.new("UIPadding")
				pad.PaddingLeft = UDim.new(0, math.min(52, n.h + 4))
				pad.PaddingRight = UDim.new(0, 6)
				pad.Parent = b
				b.TextTruncate = Enum.TextTruncate.AtEnd
				b.TextWrapped = false
			end
			if n.role == "swatch" and n.who then
				local hex = ((MenuStats :: any).hairColors or {})[n.who]
				if type(hex) == "string" and string.sub(hex, 1, 1) == "#" then
					local n24 = tonumber(string.sub(hex, 2), 16) or 0
					b.BackgroundColor3 = Color3.fromRGB((n24 // 65536) % 256, (n24 // 256) % 256, n24 % 256)
					b.BackgroundTransparency = 0
					b.Text = ""
				end
			end
			if n.role == "lookHead" then
				b.Text = ""
				b.ClipsDescendants = true
				b:SetAttribute("lookHead", true)
				b:SetAttribute("who", n.who or "knight")
				b:SetAttribute("looks", n.looks or "")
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
			if inLookPane(n) then
				b.Parent = lookPane
				b.Position = UDim2.fromOffset(n.x - lookPaneRect.x, n.y - lookPaneRect.y)
			end
		elseif n.kind == "title" then
			local t = Instance.new("TextLabel")
			t.BackgroundTransparency = 1
			t.Position = pos
			t.Size = size
			t.Font = displayFont()
			t.TextSize = n.size or 36
			t.TextColor3 = p.paper
			t.Text = MenuView.TITLE_LINE1 .. "\n" .. MenuView.TITLE_LINE2
			t.TextXAlignment = Enum.TextXAlignment.Center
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
			t.Font = if n.font == "display" then displayFont() else bodyFont(n.role ~= "body")
			t.TextSize = n.size or 14
			t.TextColor3 = if n.role == "body" then p.text else p.paper
			t.Text = n.text or ""
			local swatchLab = string.sub(n.id, 1, 9) == "swatchLab"
			t.TextWrapped = n.id ~= "kit" or swatchLab
			t.TextTruncate = if swatchLab then Enum.TextTruncate.None else Enum.TextTruncate.AtEnd
			t.TextXAlignment = if n.role == "center" then Enum.TextXAlignment.Center else Enum.TextXAlignment.Left
			t.TextYAlignment = if swatchLab or n.role == "body" then Enum.TextYAlignment.Top else Enum.TextYAlignment.Center
			if swatchLab then
				t.TextWrapped = true
			end
			if n.role == "muted" then
				t.TextSize = n.size or 12
				t.TextXAlignment = Enum.TextXAlignment.Center
			end
			if n.align == "center" or n.role == "center" then
				t.TextXAlignment = Enum.TextXAlignment.Center
			end
			if n.role == "roster" then
				t.BackgroundTransparency = 0
				t.BackgroundColor3 = p.face
				t.BorderSizePixel = 0
				t.TextTruncate = Enum.TextTruncate.AtEnd
				t.TextWrapped = false
				local pad = Instance.new("UIPadding")
				pad.PaddingLeft = UDim.new(0, math.min(52, n.h + 4))
				pad.PaddingRight = UDim.new(0, 6)
				pad.Parent = t
			end
			t.Parent = root
			if inLookPane(n) then
				t.Parent = lookPane
				t.Position = UDim2.fromOffset(n.x - lookPaneRect.x, n.y - lookPaneRect.y)
			end
		elseif n.kind == "input" then
			local box = Instance.new("TextBox")
			box.Name = n.id
			box.Position = pos
			box.Size = size
			box.Font = bodyFont(false)
			box.TextSize = n.size or 15
			box.TextColor3 = p.paper
			box.PlaceholderText = if n.id == "lookSearch" then "Search" elseif n.id == "charName" then "Name" elseif n.id == "mapSeed" then "Seed" else ""
			box.Text = if n.id == "lookSearch"
				then (state.lookSearch or "")
				elseif n.id == "charName"
				then (state.charName or "")
				elseif n.id == "mapSeed"
				then tostring(state.seed or 7)
				else (n.text or "")
			box.ClearTextOnFocus = false
			box.BackgroundColor3 = p.face
			box.BorderSizePixel = 0
			box.TextXAlignment = Enum.TextXAlignment.Left
			box.Parent = root
			local pad = Instance.new("UIPadding")
			pad.PaddingLeft = UDim.new(0, 8)
			pad.Parent = box
			box.FocusLost:Connect(function()
				if n.id == "mapSeed" then
					Menu.go("mapseed:" .. (tonumber(box.Text) or state.seed or 7))
				elseif n.id == "lookSearch" then
					Menu.go("looksearch:" .. box.Text)
				elseif n.id == "charName" then
					Menu.go("charname:" .. box.Text)
				end
			end)
		elseif n.kind == "panel" then
			local f: Frame
			if n.role == "lookPane" then
				local sf = Instance.new("ScrollingFrame")
				sf.Name = n.id
				sf.Position = pos
				sf.Size = size
				sf.BorderSizePixel = 0
				sf.BackgroundColor3 = p.slate
				sf.BackgroundTransparency = 0.15
				sf.ScrollBarThickness = 6
				sf.AutomaticCanvasSize = Enum.AutomaticSize.Y
				sf.CanvasSize = UDim2.fromOffset(0, 0)
				sf.ScrollingDirection = Enum.ScrollingDirection.Y
				sf.ClipsDescendants = true
				sf.Parent = root
				lookPane = sf
				lookPaneRect = MenuView.rect(n.x, n.y, n.w, n.h)
				continue
			end
			f = Instance.new("Frame")
			f.Name = n.id
			f.Position = pos
			f.Size = size
			f.BorderSizePixel = 0
			f.Parent = root
			if lookPane and lookPaneRect and inLookPane(n) then
				f.Parent = lookPane
				f.Position = UDim2.fromOffset(n.x - lookPaneRect.x, n.y - lookPaneRect.y)
			end
			if n.role == "dim" then
				f.BackgroundColor3 = Color3.fromRGB(11, 8, 8)
				f.BackgroundTransparency = 0.19
				f.ZIndex = 2
				f.Active = true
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
					cap.Size = UDim2.fromOffset(n.w * 1.08, n.w * (197 / 490))
					-- Party/creator: cap sits in the top of the column (web's arch fills
					-- from the tabs down). Home/settings nav: cap hangs above the panel.
					if n.id == "portrait" or n.id == "creatorPortrait" then
						cap.AnchorPoint = Vector2.new(0, 0)
						cap.Position = UDim2.fromOffset(-n.w * 0.04, 0)
						f.ClipsDescendants = false
					else
						cap.AnchorPoint = Vector2.new(0, 1)
						cap.Position = UDim2.fromOffset(-n.w * 0.04, 2)
					end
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
				if n.fill == 0 then
					im.BackgroundTransparency = 1
				else
					im.BackgroundColor3 = p.backdrop
					im.BackgroundTransparency = 0
				end
			elseif n.role == "fade" then
				-- Web fight-behind: linear-gradient(90deg, backdrop 85% → transparent 62%).
				im.BackgroundColor3 = p.backdrop
				im.BackgroundTransparency = 0
				im.ZIndex = 2
				local g = Instance.new("UIGradient")
				g.Transparency = NumberSequence.new({
					NumberSequenceKeypoint.new(0, 0.15),
					NumberSequenceKeypoint.new(0.62, 1),
					NumberSequenceKeypoint.new(1, 1),
				})
				g.Parent = im
			end
			im.Parent = root
			if inLookPane(n) then
				im.Parent = lookPane
				im.Position = UDim2.fromOffset(n.x - lookPaneRect.x, n.y - lookPaneRect.y)
			end
			if n.role == "themeThumb" and n.who then
				applyArt(im, UiArt.themePic(n.who, "window"))
			elseif n.role == "attract" then
				-- Web #336: dark plate until the live fight draws; no stale window.webp.
				im.BackgroundColor3 = p.backdrop
				im.BackgroundTransparency = 0
				im.ClipsDescendants = true
			elseif n.role == "mapPreview" then
				local mapId = n.who or "field"
				local br, bg, bb = MapPreview.back(mapId)
				im.BackgroundColor3 = Color3.new(br, bg, bb)
				im.BackgroundTransparency = 0
				im.ClipsDescendants = true
				local cols, rows = MapPreview.gridSize(n.w, n.h, false)
				local cells = MapPreview.raster(mapId, cols, rows, n.seed or state.seed, false)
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
			if n.role == "window" or n.role == "attract" or n.role == "bust" then
				im.ClipsDescendants = true
			elseif n.role == "character" then
				im.ClipsDescendants = false
			end
			if n.role == "character" or n.role == "bust" then
				local rosterAt = string.match(n.id, "^rosterArt(%d+)$")
				local slotN = if rosterAt then (tonumber(rosterAt) or 1) else (if state.screen == "creator" then 1 else state.edit + 1)
				local slot = state.party[slotN]
				local who = n.who or (if slot then (slot.subclass or slot.class) else "knight")
				local coded = n.looks or (if slot then slot.looks else nil)
				local face = if coded then Looks.decode(coded) else look
				if not rosterAt then
					face.gender = state.gender
				end
				local idx = slotN - 1
				local bust = n.role == "bust"
				task.defer(function()
					if im.Parent then
						if bust then
							pcall(MenuDoll.bust, im, MenuParty.parentOf(who), who, face, idleClock, idx)
						else
							pcall(
								MenuDoll.portrait,
								im,
								MenuParty.parentOf(who),
								who,
								face,
								idleClock,
								idx,
								n.id == "portraitArt"
							)
						end
					end
				end)
			elseif n.role == "attract" then
				task.defer(function()
					if im.Parent then
						local ok = pcall(MenuAttract.mount, im)
						if not ok then
							pcall(MenuDoll.attract, im, idleClock)
						end
					end
				end)
			end
		end
	end
	if lookPane then
		local pane = lookPane
		task.defer(function()
			if pane.Parent then
				stampVisibleHeads(pane)
			end
		end)
		pane:GetPropertyChangedSignal("CanvasPosition"):Connect(function()
			stampVisibleHeads(pane)
		end)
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
		state.vol = SoundsVol.get()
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

local loaded = false
local looksCatalog = false

-- Full 150-hairstyle pack. Boot Load stays fast; Play warms only the active party.
local function ensureLooksCatalog()
	if looksCatalog then
		return
	end
	looksCatalog = true
	task.spawn(function()
		local ok = pcall(Panels.loadMode, "looks")
		if not ok then
			looksCatalog = false
			return
		end
		if open then
			Menu.paint()
		end
	end)
end

function Menu.go(dest: string)
	clickSound()
	if string.sub(dest, 1, 5) == "bind:" then
		local action = string.sub(dest, 6)
		waitingAction = if waitingAction == action then nil else action
		Menu.paint()
		return
	end
	if string.sub(dest, 1, 6) == "touch:" then
		touchMode = string.sub(dest, 7)
	elseif dest == "settings:reset" then
		Keys.reset()
		Themes.apply("classic")
		state.theme = "classic"
		SoundsVol.reset()
		state.vol = SoundsVol.get()
		state.fight = "window"
		saveVols()
		if onTheme then
			onTheme()
		end
	end
	local nxt, action = MenuView.apply(state, dest)
	state = nxt
	if dest == "load:open" then
		loaded = true
		pcall(Sounds.playMusic, "music_menu")
	end
	if state.screen == "creator" then
		ensureLooksCatalog()
	end
	local actEv = ReplicatedStorage:FindFirstChild("Act")
	local function fireAct(what: string, a: any, b: any?)
		if actEv and actEv:IsA("RemoteEvent") then
			actEv:FireServer(what, a, b)
		end
	end
	if not state.guest then
		if dest == "party:waves"
			or dest == "party:delve"
			or dest == "party:add"
			or dest == "maproll"
			or dest == "weapon:cycle"
			or dest == "cycle:gender"
			or string.sub(dest, 1, 6) == "class:"
			or string.sub(dest, 1, 4) == "sub:"
			or string.sub(dest, 1, 4) == "map:"
			or string.sub(dest, 1, 8) == "mapseed:"
			or string.sub(dest, 1, 11) == "party:drop:"
			or string.sub(dest, 1, 8) == "lookset:"
			or string.sub(dest, 1, 10) == "lookcolor:"
			or dest == "clothcolor:cycle"
		then
			fireAct("party", MenuView.partyEncode(state))
		end
	else
		if string.sub(dest, 1, 5) == "edit:" or string.sub(dest, 1, 8) == "lookset:" or dest == "cycle:gender" or string.sub(dest, 1, 10) == "lookcolor:" or dest == "clothcolor:cycle" then
			local gslot = state.party[state.edit + 1]
			fireAct("pick", state.edit + 1, if gslot then gslot.looks else nil)
			if gslot and gslot.looks then
				fireAct("looks", gslot.looks)
			end
		end
	end
	if string.sub(dest, 1, 6) == "theme:" then
		Themes.apply(state.theme)
		if onTheme then
			onTheme()
		end
	end
	if string.sub(dest, 1, 4) == "vol:" and state.vol then
		SoundsVol.setAll(state.vol)
		saveVols()
	end
	local slot = state.party[if state.screen == "creator" then 1 else state.edit + 1]
	if slot and slot.looks then
		look = Looks.decode(slot.looks)
		look.gender = state.gender
		if string.sub(dest, 1, 10) == "lookcolor:" or dest == "clothcolor:cycle" then
			fireAct("looks", slot.looks)
		end
	end
	if string.sub(dest, 1, 6) == "class:" or string.sub(dest, 1, 4) == "sub:" then
		local cid = string.sub(dest, if string.sub(dest, 1, 4) == "sub:" then 5 else 7)
		if onClass then
			onClass(state.edit, cid)
		end
	end
	if action == "friends" then
		pcall(function()
			game:GetService("SocialService"):PromptGameInvite(player)
		end)
		return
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

local function setChatVisible(on: boolean)
	pcall(function()
		game:GetService("StarterGui"):SetCoreGuiEnabled(Enum.CoreGuiType.Chat, on)
	end)
	pcall(function()
		game:GetService("TextChatService").ChatWindowConfiguration.Enabled = on
	end)
end

function Menu.show()
	open = true
	state.screen = if loaded then "home" else "load"
	state.overlay = nil
	gui.Enabled = true
	root.Visible = true
	setChatVisible(false)
	if loaded then
		pcall(Sounds.playMusic, "music_menu")
	end
	Menu.paint()
end

function Menu.hide()
	open = false
	state.overlay = nil
	root.Visible = false
	waitingAction = nil
	pcall(Sounds.stopMusic)
	pcall(MenuAttract.stop)
	setChatVisible(true)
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
	local hostParty = workspace:GetAttribute("HostParty")
	local wasGuest = state.guest
	state.guest = type(host) == "number" and host ~= player.UserId
	if begun == true and root.Visible then
		Menu.hide()
		return
	end
	if state.guest and type(hostParty) == "string" and hostParty ~= "" then
		state = MenuView.applyHostParty(state, hostParty)
		if state.screen == "home" or state.screen == "modes" then
			state.screen = "party"
		end
	end
	if root.Visible and (state.guest ~= wasGuest or (state.guest and type(hostParty) == "string")) then
		Menu.paint()
	end
end

workspace:GetAttributeChangedSignal("HostId"):Connect(syncCoop)
workspace:GetAttributeChangedSignal("Begun"):Connect(syncCoop)
workspace:GetAttributeChangedSignal("HostParty"):Connect(syncCoop)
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
		if ch.Name == "attract" and not MenuAttract.shown() then
			pcall(MenuDoll.attract, ch, idleClock)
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
