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

local function rgbHex(h: string): Color3
	local n = tonumber(string.sub(h, 2), 16) or 0
	return Color3.fromRGB(n // 65536, n // 256 % 256, n % 256)
end

local SkillTree = {}
local open = false
local tab = "class"
local pane = "paths"
local confirm: { id: string, label: string }? = nil
local gui: ScreenGui? = nil
local onBuy: ((id: string) -> ())? = nil
local snap: any = nil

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

local function label(parent: Instance, x: number, y: number, w: number, h: number, words: string, size: number, color: Color3?, center: boolean?)
	local p = pal()
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Position = UDim2.fromOffset(x, y)
	t.Size = UDim2.fromOffset(w, h)
	t.Font = Enum.Font.SourceSansSemibold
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

local function paint()
	if not gui or not snap then
		return
	end
	clear(gui)
	local p = pal()
	local cam = workspace.CurrentCamera
	local vw = if cam then cam.ViewportSize.X else 1280
	local vh = if cam then cam.ViewportSize.Y else 720
	local cid = cidOf()
	local classList = Perks.classOf(cid)
	local genList = Perks.general(snap)
	local nPerks = if tab == "general" then #genList else #classList
	local L = SkillsView.layout(vw, vh, tab, pane, cid, nPerks)
	local dim = Instance.new("TextButton")
	dim.AutoButtonColor = false
	dim.Size = UDim2.fromScale(1, 1)
	dim.BackgroundColor3 = p.backdrop
	dim.BackgroundTransparency = 0.18
	dim.Text = ""
	dim.ZIndex = 50
	dim.Parent = gui
	dim.Activated:Connect(function()
		SkillTree.close()
	end)
	if L.pane == "dots" then
		Hud.ordersClose()
		local chrome = SkillsView.chromeH()
		local bar = Instance.new("Frame")
		bar.Position = UDim2.fromOffset(8, 8)
		bar.Size = UDim2.fromOffset(vw - 16, chrome - 8)
		bar.BackgroundColor3 = p.ink
		bar.BorderSizePixel = 0
		bar.ZIndex = 51
		bar.Parent = gui
		label(bar, 14, 8, 400, 26, "LEVELS · " .. string.upper(SkillsView.classTitle(cid)), 22)
		label(bar, 14, 36, 300, 18, "Tree points: " .. tostring(snap.treePts or 0), 11, p.bright)
		local close = tile(bar, vw - 16 - 92, 10, 80, 26, false)
		label(close, 0, 0, 80, 26, "CLOSE", 11, p.paper, true)
		close.Activated:Connect(function()
			SkillTree.close()
		end)
		for _, t in SkillsView.tabs({ x = 8, y = 8, w = vw - 16, h = chrome, mobile = vw < 720, tab = tab, header = 0, detailH = 0 }, cid) do
			local on = tab == t.id
			local b = tile(bar, t.x - 8, t.y - 8 + 52, t.w, t.h, on, if on then p.on else p.edge)
			local sect = SkillsView.section(t.id, pane)
			label(b, 0, 0, t.w, t.h, string.upper(sect.title), 10, p.paper, true)
			b.Activated:Connect(function()
				tab = t.id
				paint()
			end)
		end
		for _, tog in SkillsView.paneToggle({ x = 8, y = 8 + 52, w = vw - 16, h = chrome, mobile = vw < 720, tab = "tree", header = 0, detailH = 0 }, cid) do
			local on = pane == tog.id
			local b = tile(bar, tog.x - 8, tog.y - 8 + 52, tog.w, tog.h, on, if on then p.on else p.edge)
			label(b, 0, 0, tog.w, tog.h, string.upper(tog.label), 10, p.paper, true)
			b.Activated:Connect(function()
				pane = tog.id
				paint()
			end)
		end
		local TL = SkillsView.treeLayout(vw, vh, chrome)
		local slate = Instance.new("Frame")
		slate.Position = UDim2.fromOffset(TL.x, TL.y)
		slate.Size = UDim2.fromOffset(TL.w, TL.h)
		slate.BackgroundColor3 = p.slate
		slate.BorderSizePixel = 0
		slate.ZIndex = 51
		slate.Parent = gui
		local tree = Skills.treeFor(cid)
		local k = SkillsView.treeFit(TL, tree.radius or 1)
		local function at(n: any): (number, number)
			return SkillsView.dotAt(TL, n, k)
		end
		for _, n in tree.nodes do
			if n.parent then
				local ax, ay = at(n.parent)
				local bx, by = at(n)
				local dx, dy = bx - ax, by - ay
				local len = math.sqrt(dx * dx + dy * dy)
				local line = Instance.new("Frame")
				line.AnchorPoint = Vector2.new(0.5, 0.5)
				line.Position = UDim2.fromOffset((ax + bx) / 2, (ay + by) / 2)
				line.Size = UDim2.fromOffset(len, if Skills.owned(snap, n) then 3 else 2)
				line.Rotation = math.deg(math.atan2(dy, dx))
				line.BackgroundColor3 = if Skills.owned(snap, n) then rgbHex(n.color or "#f0ede4") else Color3.fromRGB(75, 72, 67)
				line.BorderSizePixel = 0
				line.ZIndex = 51
				line.Parent = gui
			end
		end
		for _, n in tree.nodes do
			local x, y = at(n)
			local own = Skills.owned(snap, n)
			local why = Skills.blocked(snap, n)
			local can = not own and why == ""
			local col = rgbHex(n.color or "#f0ede4")
			local fill = if own then col elseif can then p.paper else Color3.fromRGB(27, 25, 22)
			local strokeCol = if own or can then p.paper else col
			local b = Instance.new("TextButton")
			b.AutoButtonColor = false
			b.Text = ""
			b.BorderSizePixel = 0
			b.BackgroundColor3 = fill
			b.AnchorPoint = Vector2.new(0.5, 0.5)
			b.ZIndex = 52
			local st = Instance.new("UIStroke")
			st.Color = strokeCol
			st.Thickness = 1.5
			st.Parent = b
			if n.kind == "prop" then
				local r = 6 * k
				b.Position = UDim2.fromOffset(x, y)
				b.Size = UDim2.fromOffset(r * 2, r * 2)
				local corner = Instance.new("UICorner")
				corner.CornerRadius = UDim.new(1, 0)
				corner.Parent = b
			else
				local r = (if n.kind == "root" then 17 else 11) * k
				local side = r * math.sqrt(2)
				b.Position = UDim2.fromOffset(x, y)
				b.Size = UDim2.fromOffset(side, side)
				b.Rotation = 45
			end
			b.Parent = gui
			if n.kind ~= "prop" then
				local words = n.name or n.spell or n.perk or n.id
				label(gui, x - 60, y + (if n.kind == "root" then 22 else 16) * k, 120, 16, tostring(words), 11, if own or can then p.paper else Color3.fromRGB(140, 133, 120), true)
			end
			local id = n.id
			b.Activated:Connect(function()
				if can and onBuy then
					onBuy(id)
					paint()
				end
			end)
		end
		label(gui, TL.x, TL.y + TL.h - 18, TL.w, 14, "Click a lit dot to take it (1 point)   U / Esc: close", 10, p.bright, true)
		return
	end
	Hud.ordersClose()
	local panel = Instance.new("Frame")
	panel.Position = UDim2.fromOffset(L.x, L.y)
	panel.Size = UDim2.fromOffset(L.w, L.h)
	panel.BackgroundColor3 = p.ink
	panel.BorderSizePixel = 0
	panel.ZIndex = 51
	panel.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Color = p.line
	stroke.Thickness = 2
	stroke.Parent = panel
	label(panel, 16, 6, L.w - 140, 28, "LEVELS · " .. string.upper(SkillsView.classTitle(cid)), if L.mobile then 20 else 24)
	label(panel, 16, 32, 200, 16, "Level " .. tostring(snap.level or 1), 11, p.bright)
	local closeL = SkillsView.closeBtn(L)
	local close = tile(panel, closeL.x - L.x, closeL.y - L.y, closeL.w, closeL.h, false)
	label(close, 0, 0, closeL.w, closeL.h, "CLOSE", 11, p.paper, true)
	close.Activated:Connect(function()
		SkillTree.close()
	end)
	for _, t in SkillsView.tabs(L, cid) do
		local on = tab == t.id
		local b = tile(panel, t.x - L.x, t.y - L.y, t.w, t.h, on, if on then p.on else p.edge)
		local sect = SkillsView.section(t.id, pane)
		label(b, 0, 2, t.w, 14, string.upper(sect.title), 10, p.paper, true)
		local pts = if t.id == "tree" and pane == "dots" then tostring(snap.treePts or 0) .. " tree pts" else tostring(snap.points or 0) .. " skill pts"
		label(b, 0, 14, t.w, 14, pts, 9, p.bright, true)
		b.Activated:Connect(function()
			tab = t.id
			confirm = nil
			paint()
		end)
	end
	local sect = SkillsView.section(tab, pane)
	label(panel, 16, 76, L.w - 32, 18, sect.desc, 12, p.text)
	for _, tog in SkillsView.paneToggle(L, cid) do
		local on = pane == tog.id
		local b = tile(panel, tog.x - L.x, tog.y - L.y, tog.w, tog.h, on, if on then p.on else p.edge)
		label(b, 0, 0, tog.w, tog.h, string.upper(tog.label), 10, p.paper, true)
		b.Activated:Connect(function()
			pane = tog.id
			confirm = nil
			paint()
		end)
	end
	local D = SkillsView.detail(L)
	local detail: { title: string, why: string, body: string, buyId: string?, buyLabel: string? }? = nil
	if L.board and cid == "knight" then
		local B = L.board
		local board = Instance.new("Frame")
		board.Position = UDim2.fromOffset(B.x - L.x, B.y - L.y)
		board.Size = UDim2.fromOffset(B.w, B.h)
		board.BackgroundColor3 = p.face
		board.BorderSizePixel = 0
		board.ZIndex = 51
		board.Parent = panel
		local bStroke = Instance.new("UIStroke")
		bStroke.Color = p.edge
		bStroke.Thickness = 2
		bStroke.Parent = board
		for _, col in SkillsView.knightPaths() do
			label(panel, B.x - L.x + col.cx * B.w - 40, B.y - L.y - 16, 80, 14, string.upper(col.label), 10, Color3.fromRGB(140, 133, 120), true)
		end
		local placed = SkillsView.nodes(L, cid)
		local byId: { [string]: any } = {}
		for _, n in placed do
			byId[tostring(n.node.id)] = n
		end
		for _, edge in SkillsView.links(cid) do
			local a, b = byId[tostring(edge.from)], byId[tostring(edge.to)]
			if a and b then
				local line = Instance.new("Frame")
				local x1, y1 = a.x + a.w / 2 - L.x, a.y + a.h / 2 - L.y
				local x2, y2 = b.x + b.w / 2 - L.x, b.y + b.h / 2 - L.y
				local dx, dy = x2 - x1, y2 - y1
				local len = math.sqrt(dx * dx + dy * dy)
				line.AnchorPoint = Vector2.new(0.5, 0.5)
				line.Position = UDim2.fromOffset((x1 + x2) / 2, (y1 + y2) / 2)
				line.Size = UDim2.fromOffset(len, 3)
				line.Rotation = math.deg(math.atan2(dy, dx))
				line.BackgroundColor3 = if snap.ranks and snap.ranks["node:" .. tostring(edge.from)] then p.paper else p.edge
				line.BorderSizePixel = 0
				line.ZIndex = 51
				line.Parent = panel
			end
		end
		for _, n in placed do
			local owned = snap.ranks and (snap.ranks[ClassTree.rankKey(n.node.id)] or 0) > 0
			local unlocked = ClassTree.unlocked(snap, ClassTree.forClass(cid), n.node)
			local st = Perks.nodeState(snap, unlocked, owned, n.node.level or 1, n.node.soon, not n.node.entry or n.node.entry == "")
			local accent = if st.state == "owned" then p.on elseif st.state == "available" then Color3.fromRGB(233, 228, 212) else p.edge
			local b = tile(panel, n.x - L.x, n.y - L.y, n.w, n.h, false, accent)
			local title = SkillsView.nodeTitle(n.node)
			if #title > 12 then
				title = string.sub(title, 1, 11) .. "…"
			end
			label(b, 6, 0, n.w - 10, n.h, title, 10)
			b.Activated:Connect(function()
				detail = {
					title = SkillsView.nodeTitle(n.node),
					why = st.why,
					body = tostring(n.node.entry or ""),
					buyId = if st.state == "available" then tostring(n.node.id) else nil,
					buyLabel = "LEARN",
				}
				if st.state == "available" then
					confirm = { id = tostring(n.node.id), label = "Learn " .. SkillsView.nodeTitle(n.node) .. " for 1 skill point?" }
					paint()
				end
			end)
			if not detail and st.state == "available" then
				detail = {
					title = SkillsView.nodeTitle(n.node),
					why = st.why,
					body = tostring(n.node.entry or ""),
					buyId = tostring(n.node.id),
					buyLabel = "LEARN",
				}
			end
		end
	elseif tab == "class" or tab == "general" then
		local entries: { any } = if tab == "general" then genList else classList
		for _, row in SkillsView.perkRows(L, entries) do
			local perk = if tab == "class" then row.entry else nil
			local sk = if tab == "general"
				then row.entry
				else { id = Perks.traitKey(row.entry.id), max = row.entry.max, level = row.entry.level or 1, stat = "", amt = 0, pct = false }
			local st = Perks.entryState(snap, sk, perk)
			local r = (snap.ranks and snap.ranks[sk.id]) or 0
			local accent = if st.state == "maxed" then p.on elseif st.state == "available" then Color3.fromRGB(233, 228, 212) else p.edge
			local b = tile(panel, row.x - L.x, row.y - L.y, row.w, row.h, false, accent)
			local title = if perk then perk.name else Perks.skillLabel(row.entry)
			label(b, 10, 4, row.w - 100, 20, title, 12)
			label(b, 10, 24, row.w - 20, 16, if perk then perk.desc else ("+" .. tostring(row.entry.amt) .. (if row.entry.pct then "%" else "") .. " " .. tostring(row.entry.stat)), 10, p.bright)
			label(b, row.w - 80, 4, 70, 20, if st.state == "maxed" then "MAXED" elseif st.state == "locked" then "LOCKED" else `{r}/{sk.max}`, 11, p.bright)
			b.Activated:Connect(function()
				if st.state == "available" then
					confirm = { id = sk.id, label = "Raise " .. title .. " for 1 skill point?" }
					paint()
				end
			end)
			if not detail and st.state == "available" then
				detail = { title = title .. "  (" .. r .. "/" .. sk.max .. ")", why = st.why, body = if perk then perk.desc else "", buyId = sk.id, buyLabel = "RANK UP" }
			end
		end
	end
	if L.detailH > 0 then
		local slate = Instance.new("Frame")
		slate.Position = UDim2.fromOffset(D.x - L.x, D.y - L.y)
		slate.Size = UDim2.fromOffset(D.w, D.h)
		slate.BackgroundColor3 = p.slate
		slate.BorderSizePixel = 0
		slate.ZIndex = 52
		slate.Parent = panel
		local cur = if tab == "tree" and pane == "dots" then "TREE POINTS: " .. tostring(snap.treePts or 0) else "SKILL POINTS: " .. tostring(snap.points or 0)
		label(slate, 12, 4, D.w - 24, 16, cur, 10, Color3.fromRGB(140, 133, 120))
		if detail then
			label(slate, 12, 22, D.w - 24, 18, detail.title, 13)
			label(slate, 12, 40, D.w - 24, 16, detail.why, 11, p.bright)
			label(slate, 12, 58, D.w - 140, 20, detail.body, 11, p.text)
			if detail.buyId and not confirm then
				local buy = tile(slate, D.w - 116, D.h - 34, 100, 28, false)
				label(buy, 0, 0, 100, 28, detail.buyLabel or "BUY", 11, p.paper, true)
				local buyId = detail.buyId
				buy.Activated:Connect(function()
					confirm = { id = buyId, label = (detail and detail.buyLabel or "Buy") .. "?" }
					paint()
				end)
			end
		else
			label(slate, 12, 28, D.w - 24, 18, "Select a perk or node to see details.", 12, p.bright)
		end
	end
	if confirm then
		local cw = math.min(380, L.w - 24)
		local ch = 110
		local box = Instance.new("Frame")
		box.Position = UDim2.fromOffset((L.w - cw) / 2, L.h - ch - 10)
		box.Size = UDim2.fromOffset(cw, ch)
		box.BackgroundColor3 = p.ink
		box.BorderSizePixel = 0
		box.ZIndex = 54
		box.Parent = panel
		local cStroke = Instance.new("UIStroke")
		cStroke.Color = p.line
		cStroke.Parent = box
		label(box, 16, 8, 300, 20, "Confirm purchase", 13)
		label(box, 16, 32, cw - 32, 20, confirm.label, 12, p.text)
		local yes = tile(box, cw - 168, ch - 36, 72, 26, false)
		label(yes, 0, 0, 72, 26, "BUY", 11, p.paper, true)
		local no = tile(box, cw - 88, ch - 36, 72, 26, false)
		label(no, 0, 0, 72, 26, "CANCEL", 11, p.paper, true)
		local buyId = confirm.id
		yes.Activated:Connect(function()
			confirm = nil
			if onBuy then
				onBuy(buyId)
			end
			paint()
		end)
		no.Activated:Connect(function()
			confirm = nil
			paint()
		end)
	end
	label(panel, 12, L.h - 18, L.w - 24, 14, "U / Esc: close", 10, Color3.fromRGB(110, 106, 98))
end

function SkillTree.toggle(class: string, level: number, points: number, buy: (id: string) -> (), member: any?)
	open = not open
	if not open then
		SkillTree.close()
		return
	end
	onBuy = buy
	snap = member
		or {
			level = level,
			points = points,
			treePts = points,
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
	snap.points = points
	if SkillsView.hasAuthoredTree(class) then
		pane = "paths"
		tab = "class"
	else
		pane = "dots"
		tab = "class"
	end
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
	confirm = nil
	Hud.ordersClose()
	if gui then
		gui:Destroy()
		gui = nil
	end
end

function SkillTree.isOpen(): boolean
	return open
end

function SkillTree.shownTab(): string
	return tab
end

function SkillTree.shownPane(): string
	return pane
end

return SkillTree
