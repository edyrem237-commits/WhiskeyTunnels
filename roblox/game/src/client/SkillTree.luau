--!strict
-- Web js/07-skills-screen.js #333: Class perks / General perks / Skill tree (paths + dots).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local ClassTree = require(Shared.ClassTree)
local Perks = require(Shared.Perks)
local Skills = require(Shared.Skills)
local SkillsView = require(Shared.SkillsView)
local Themes = require(Shared.Themes)
local Hud = require(script.Parent.Hud)
local UiArt = require(script.Parent.UiArt)

local function rgbHex(h: string): Color3
	local n = tonumber(string.sub(h, 2), 16) or 0
	return Color3.fromRGB(n // 65536, n // 256 % 256, n % 256)
end

local SkillTree = {}
local open = false
local tab = "perks"
local picked: string? = nil
local gui: ScreenGui? = nil
local onBuy: ((id: string) -> ())? = nil
local snap: any = nil
local getSnap: (() -> any)? = nil
local lastKey = ""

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

local function liveSnap()
	if getSnap then
		snap = getSnap()
	end
	return snap
end

local function pal()
	return Themes.of(Themes.id)
end

local function clear(root: Instance)
	for _, c in root:GetChildren() do
		c:Destroy()
	end
end

local function tile(parent: Instance, x: number, y: number, w: number, h: number, on: boolean, accent: Color3?): TextButton
	local p = pal()
	local b = Instance.new("TextButton")
	b.AutoButtonColor = false
	b.Position = UDim2.fromOffset(x, y)
	b.Size = UDim2.fromOffset(w, h)
	b.BackgroundColor3 = if on then p.lift else p.raised
	b.BackgroundTransparency = 0.1
	b.BorderSizePixel = 0
	b.Text = ""
	b.ZIndex = 52
	local stroke = Instance.new("UIStroke")
	stroke.Color = accent or p.edge
	stroke.Thickness = 2
	stroke.Parent = b
	b.Parent = parent
	return b
end

-- Web: titles uiDisplay (Cormorant/Georgia → Garamond); labels bold/regular system-ui → Gotham.
local function label(parent: Instance, x: number, y: number, w: number, h: number, words: string, size: number, color: Color3?, center: boolean?, font: Enum.Font?)
	local p = pal()
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Position = UDim2.fromOffset(x, y)
	t.Size = UDim2.fromOffset(w, h)
	t.Font = font or Enum.Font.Gotham
	t.TextSize = size
	t.TextColor3 = color or p.paper
	t.TextXAlignment = if center then Enum.TextXAlignment.Center else Enum.TextXAlignment.Left
	t.TextYAlignment = Enum.TextYAlignment.Center
	t.TextTruncate = Enum.TextTruncate.AtEnd
	t.Text = words
	t.ZIndex = 53
	t.Parent = parent
	return t
end

local function cidOf(): string
	return (snap and snap.cid) or "knight"
end

-- The web's layout (js/07-skills-screen.js): Perks and Paths, rows on the left, the picked one explained on the right,
-- where it is also bought. A caster's spells sit below the paths.
local scroll: ScrollingFrame? = nil
local scrollY = 0

local function keyOf(): string
	return table.concat({ tostring(snap.points or 0), tostring(snap.pathPts or 0), tostring(snap.treePts or 0), tostring(snap.level or 1), tostring(snap.cid), tostring(snap.pathPick or ""), Perks.encodeRanks(snap.ranks), Skills.encodeOwned(snap.tree) }, "|")
end

local function paint()
	snap = liveSnap()
	if not gui or not snap then
		return
	end
	lastKey = keyOf()
	if scroll and scroll.Parent then
		scrollY = scroll.CanvasPosition.Y
	end
	clear(gui)
	local p = pal()
	local cam = workspace.CurrentCamera
	local vw = if cam then cam.ViewportSize.X else 1280
	local vh = if cam then cam.ViewportSize.Y else 720
	local cid = cidOf()
	local touch = Hud.touch == true
	Hud.ordersClose()
	local dim = Instance.new("TextButton")
	dim.AutoButtonColor = false
	dim.Size = UDim2.fromScale(1, 1)
	dim.BackgroundColor3 = p.backdrop
	dim.BackgroundTransparency = 0.18
	dim.Text = ""
	dim.ZIndex = 50
	dim.Parent = gui
	local phone = vw < 720
	local w = math.min(1120, vw - 12)
	local h = math.min(if SkillsView.hasDotTree(cid) then 700 else 600, vh - 12)
	local side = w >= 700
	local pad = if phone then 12 else 18
	local head = 92
	local detailW = if side then math.min(290, math.round(w * 0.33)) else w - pad * 2
	local detailH = if side then h - head - 30 else 176
	local bodyW = if side then w - detailW - pad * 3 else w - pad * 2
	local bodyH = if side then h - head - 30 else h - head - 30 - detailH - 8
	local panel = Instance.new("TextButton") -- swallows clicks so they do not close the screen
	panel.AutoButtonColor = false
	panel.Text = ""
	panel.Position = UDim2.fromOffset(math.round((vw - w) / 2), math.round((vh - h) / 2))
	panel.Size = UDim2.fromOffset(w, h)
	panel.BackgroundColor3 = p.ink
	panel.BorderSizePixel = 0
	panel.ZIndex = 51
	panel.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Color = p.line
	stroke.Thickness = 2
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = panel
	dim.Activated:Connect(function()
		SkillTree.close()
	end)
	label(panel, pad, 8, w - 320, 30, SkillsView.classTitle(if cid == "nun" then "cleric" else cid) .. ", level " .. tostring(snap.level or 1), if phone then 20 else 26, nil, false, Enum.Font.Garamond)
	local points = {}
	local function count(n: number, what: string)
		table.insert(points, n .. " " .. what .. (if n == 1 then "" else "s"))
	end
	if SkillsView.hasAuthoredTree(cid) then
		count(snap.pathPts or 0, "path point")
	end
	count(snap.points or 0, "perk point")
	if SkillsView.hasDotTree(cid) then
		count(snap.treePts or 0, "spell point")
	end
	label(panel, pad, 70, w - pad * 2, 18, table.concat(points, "    "), 13, p.paper)
	if SkillsView.closeVisible(touch) then
		local close = tile(panel, w - pad - 80, 12, 80, 28, false)
		label(close, 0, 0, 80, 28, "CLOSE", 12, p.paper, true)
		close.Activated:Connect(function()
			SkillTree.close()
		end)
	end
	local ids = SkillsView.tabIds(cid)
	if not table.find(ids, tab) then
		tab = ids[1]
	end
	for i, id in ids do
		local tw = if phone then (w - pad * 2 - 8) / 2 else 170
		local on = tab == id
		local b = tile(panel, pad + (i - 1) * (tw + 8), 40, tw, 28, on, if on then p.on else p.edge)
		label(b, 0, 0, tw, 28, if id == "perks" then "Perks" else "Paths", 14, p.paper, true, Enum.Font.GothamBold)
		b.Activated:Connect(function()
			tab, picked, scrollY = id, nil, 0
			paint()
		end)
	end
	local body = Instance.new("ScrollingFrame")
	body.Position = UDim2.fromOffset(pad, head)
	body.Size = UDim2.fromOffset(bodyW, bodyH)
	body.BackgroundTransparency = 1
	body.BorderSizePixel = 0
	body.ScrollBarThickness = 4
	body.ZIndex = 52
	body.Parent = panel
	scroll = body
	local rows: { SkillsView.Row } = {}
	local colorOf: { [string]: string } = {}
	local function drawRow(e: SkillsView.Row, x: number, y: number, rw: number, rh: number)
		table.insert(rows, e)
		local own = e.state == "owned"
		local can = e.state == "available"
		local on = picked == e.id
		local b = tile(body, x + e.lane * 20, y, rw - e.lane * 20, rh - 4, on, if own then rgbHex(colorOf[e.id] or "#f0ede4") elseif can then p.paper else p.edge)
		local name = if e.kind == "perk" or e.kind == "general" then `{e.name}   {e.rank}/{e.max}` else e.name
		local two = rh >= 44
		label(b, 8, 2, rw - e.lane * 20 - 12, if two then 20 else rh - 8, name, 13, if own or can then p.paper else p.bright, false, if own or can then Enum.Font.GothamBold else Enum.Font.Gotham)
		if two then
			label(b, 8, 22, rw - e.lane * 20 - 12, 14, "Level " .. e.level .. (if e.active then " · ability" else ""), 11, p.bright)
		end
		b.Activated:Connect(function()
			picked = e.id
			paint()
		end)
	end
	local at = 0
	if tab == "perks" then
		local n = if bodyW >= 520 then 2 else 1
		local cw = (bodyW - 8 - 12 * (n - 1)) / n
		local own, shared = SkillsView.perkRows2(snap, if cid == "nun" then "cleric" else cid)
		for _, list in { own, shared } do
			for i, e in list do
				drawRow(e, 2 + ((i - 1) % n) * (cw + 12), at + ((i - 1) // n) * 40 + 2, cw, 40)
			end
			at += math.ceil(#list / n) * 40 + 15
		end
	else
		local function block(cols: { SkillsView.Column }, most: number)
			local n = math.max(1, math.min(#cols, most, math.floor(bodyW / 168)))
			local cw = (bodyW - 8 - 14 * (n - 1)) / n
			for i = 1, #cols, n do
				local deep = 0
				for k = 0, n - 1 do
					local col = cols[i + k]
					if not col then
						break
					end
					local x = 2 + k * (cw + 14)
					local headH = if col.purpose ~= "" then 48 else 30
					label(body, x, at, cw, 20, col.name, 15, rgbHex(col.color), false, Enum.Font.GothamBold)
					if col.purpose ~= "" then
						label(body, x, at + 22, cw, 18, col.purpose, 12, p.bright)
					end
					for j, e in col.rows do
						colorOf[e.id] = col.color
						drawRow(e, x, at + headH + 6 + (j - 1) * 48, cw, 48)
					end
					deep = math.max(deep, headH + 6 + #col.rows * 48)
				end
				at += deep + 14
			end
		end
		local tree = ClassTree.forClass(cid)
		if tree then
			for _, node in tree.nodes do
				if node.free then
					label(body, 2, at, bodyW - 8, 30, SkillsView.nodeTitle(node) .. "   Yours from the start.", 13, p.paper, false, Enum.Font.GothamBold)
					at += 40
					break
				end
			end
			block(SkillsView.pathColumns(snap, cid), 3)
		end
		local spells = SkillsView.spellColumns(snap, cid)
		if #spells > 0 then
			label(body, 2, at, bodyW - 8, 26, "Spells", 20, p.paper, false, Enum.Font.Garamond)
			at += 34
			block(spells, 5)
		end
	end
	body.CanvasSize = UDim2.fromOffset(0, at)
	body.CanvasPosition = Vector2.new(0, scrollY)
	local D = Instance.new("Frame")
	D.Position = UDim2.fromOffset(if side then w - detailW - pad else pad, if side then head else head + bodyH + 8)
	D.Size = UDim2.fromOffset(detailW, detailH)
	D.BackgroundColor3 = p.face
	D.BorderSizePixel = 0
	D.ZIndex = 52
	D.Parent = panel
	local pick: SkillsView.Row? = nil
	for _, e in rows do
		if e.id == picked then
			pick = e
			break
		end
	end
	if not pick then
		for _, e in rows do
			if e.state == "available" then
				pick = e
				break
			end
		end
		pick = pick or rows[1]
	end
	if pick then
		local e = pick :: SkillsView.Row
		local iw = detailW - 28
		label(D, 14, 10, iw, 26, e.name, 20, nil, false, Enum.Font.Garamond)
		local sub = if e.of
			then `{e.of}, level {e.level}{if e.active then ". Ability on Y" elseif e.kind == "skill" then ". Always on" else ""}`
			else `Rank {e.rank} of {e.max}{if e.level > 1 then ", from level " .. e.level else ""}`
		label(D, 14, 38, iw, 16, sub, 12, p.bright)
		local words = label(D, 14, 60, iw, detailH - 60 - 50, e.text, 14, p.text)
		words.TextWrapped = true
		words.TextYAlignment = Enum.TextYAlignment.Top
		local text, send = SkillsView.action(snap, e)
		if text and send then
			local buy = tile(D, 14, detailH - 44, iw, 32, true)
			label(buy, 0, 0, iw, 32, text, 12, p.paper, true, Enum.Font.GothamBold)
			buy.Activated:Connect(function()
				if onBuy then
					onBuy(send :: string)
				end
			end)
		else
			label(D, 14, detailH - 44, iw, 32, e.why, 12, if e.state == "owned" then p.paper else p.bright)
		end
	end
	label(panel, pad, h - 20, w - pad * 2, 14, "U / Esc: close", 11, p.bright)
end

function SkillTree.toggle(class: string, level: number, points: number, buy: (id: string) -> (), member: any?)
	open = not open
	if not open then
		SkillTree.close()
		return
	end
	onBuy = buy
	if type(member) == "function" then
		getSnap = member :: any
		snap = getSnap and getSnap()
	else
		getSnap = nil
		snap = member
	end
	snap = snap
		or {
			level = level,
			points = points,
			pathPts = 0,
			treePts = 0,
			tree = {},
			treeStats = {},
			maxMana = 0,
			ranks = {},
			stats = {},
			cid = class,
			hp = 1,
			maxHp = 1,
			stamina = 1,
			maxStamina = 1,
			mana = 0,
			maxMana = 0,
		}
	snap.cid = class
	snap.level = level
	if not getSnap then
		snap.points = points
	end
	tab, picked, scrollY = "perks", nil, 0
	local pg = Players.LocalPlayer:WaitForChild("PlayerGui")
	local g = Instance.new("ScreenGui")
	g.Name = "Levels"
	g.IgnoreGuiInset = true
	g.DisplayOrder = 20
	g.ResetOnSpawn = false
	g.Parent = pg
	gui = g
	paint()
end

function SkillTree.close()
	open = false
	getSnap = nil
	Hud.ordersClose()
	if gui then
		gui:Destroy()
		gui = nil
	end
end

function SkillTree.sync()
	if not open then
		return
	end
	local s = liveSnap()
	if not s then
		return
	end
	snap = s
	if keyOf() == lastKey then
		return
	end
	paint()
end

function SkillTree.isOpen(): boolean
	return open
end

function SkillTree.shownTab(): string
	return tab
end

return SkillTree
