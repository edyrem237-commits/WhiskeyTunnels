--!strict
-- Web js/07-skills-screen.js #333 layout. No Roblox instances — numbers only.
local ClassTree = require("./ClassTree")
local Numbers = require("./data/Numbers")
local Perks = require("./Perks")
local Skills = require("./Skills")
local Magic = require("./Magic")

local SkillsView = {}

local KNIGHT_PATHS = {
	{ id = "warden", label = "Warden", cx = 0.5 },
	{ id = "vanguard", label = "Vanguard", cx = 0.12 },
	{ id = "duelist", label = "Duelist", cx = 0.88 },
}

local CLASS_NAME: { [string]: string } = {
	knight = "Galvanian Knight",
	mage = "Wandering Mage",
	cleric = "Cleric",
	barbarian = "Barbarian",
	ranger = "Ranger",
	engineer = "Engineer",
	bard = "Bard",
}

function SkillsView.knightPaths()
	return KNIGHT_PATHS
end

function SkillsView.knightPathOf(id: number): string
	if id >= 30 then
		return "duelist"
	elseif id >= 20 then
		return "vanguard"
	elseif id >= 10 then
		return "warden"
	end
	return "core"
end

function SkillsView.classTitle(cid: string): string
	return CLASS_NAME[cid] or cid
end

function SkillsView.hasAuthoredTree(cid: string): boolean
	return ClassTree.forClass(cid) ~= nil
end

function SkillsView.hasDotTree(cid: string): boolean
	return cid == "mage"
end

-- The web's two pages.
function SkillsView.tabIds(cid: string): { string }
	local ids = { "perks" }
	if SkillsView.hasAuthoredTree(cid) or SkillsView.hasDotTree(cid) then
		table.insert(ids, "paths")
	end
	return ids
end

function SkillsView.paneOptions(cid: string): { string }
	local o = {}
	if SkillsView.hasAuthoredTree(cid) then
		table.insert(o, "paths")
	end
	if SkillsView.hasDotTree(cid) then
		table.insert(o, "dots")
	end
	return o
end

function SkillsView.section(tab: string, pane: string?): { title: string, desc: string }
	local id = tab
	if tab == "tree" and pane == "paths" then
		id = "paths"
	end
	return Perks.section(id)
end

export type Layout = {
	x: number,
	y: number,
	w: number,
	h: number,
	mobile: boolean,
	tab: string,
	pane: string?,
	board: { x: number, y: number, w: number, h: number }?,
	rowH: number?,
	cols: number?,
	detailH: number,
	header: number,
}

function SkillsView.layout(vw: number, vh: number, tab: string, pane: string?, cid: string, nPerks: number): Layout
	local mobile = vw < 720
	local compact = vh < 560
	if tab == "tree" and pane == "paths" and SkillsView.hasAuthoredTree(cid) then
		local w = math.min(if mobile then vw - 12 else 940, vw - 12)
		local h = math.min(if mobile then vh - 16 elseif compact then vh - 40 else 640, vh - 16)
		local x = math.round((vw - w) / 2)
		local y = math.max(8, math.round((vh - h) / 2))
		local header = if mobile then 148 else 156
		return {
			x = x,
			y = y,
			w = w,
			h = h,
			mobile = mobile,
			tab = tab,
			pane = pane,
			header = header,
			detailH = if mobile then 120 else 136,
			board = {
				x = x + 12,
				y = y + header,
				w = w - 24,
				h = h - header - (if mobile then 132 else 148),
			},
		}
	end
	if tab == "tree" and pane == "dots" then
		return {
			x = 0,
			y = 0,
			w = vw,
			h = vh,
			mobile = mobile,
			tab = tab,
			pane = "dots",
			header = 132,
			detailH = 0,
		}
	end
	local cols = if not mobile and nPerks > 4 and vw >= 900 then 2 else 1
	local w = if cols == 2 then math.min(920, vw - 16) else math.min(if mobile then vw - 12 else 600, vw - 12)
	local rowH = if mobile then 78 else 68
	local header = if mobile then 152 else 160
	local h = header + math.ceil(nPerks / cols) * rowH + (if mobile then 128 else 140)
	return {
		x = math.round((vw - w) / 2),
		y = math.max(8, math.min(vh - h - 8, math.round((vh - h) / 2))),
		w = w,
		h = h,
		mobile = mobile,
		tab = tab,
		header = header,
		detailH = if mobile then 118 else 128,
		rowH = rowH,
		cols = cols,
	}
end

function SkillsView.closeBtn(L: Layout): { x: number, y: number, w: number, h: number }
	return { x = L.x + L.w - (if L.mobile then 88 else 100), y = L.y + 10, w = if L.mobile then 80 else 92, h = 28 }
end

function SkillsView.tabs(L: Layout, cid: string): { { id: string, x: number, y: number, w: number, h: number } }
	local ids = SkillsView.tabIds(cid)
	local gap = 6
	local w = math.min(148, (L.w - 24 - gap * (#ids - 1)) / #ids)
	local y = L.y + 44
	local total = #ids * w + gap * (#ids - 1)
	local x0 = L.x + (L.w - total) / 2
	local out = {}
	for i, id in ids do
		table.insert(out, { id = id, x = x0 + (i - 1) * (w + gap), y = y, w = w, h = 30 })
	end
	return out
end

function SkillsView.paneToggle(L: Layout, cid: string): { { id: string, label: string, x: number, y: number, w: number, h: number } }
	local opts = SkillsView.paneOptions(cid)
	if L.tab ~= "tree" or #opts < 2 then
		return {}
	end
	local labels = { paths = "Class paths", dots = "Spell tree" }
	local y = L.y + 118
	local w = 120
	local gap = 8
	local total = #opts * w + gap * (#opts - 1)
	local x0 = L.x + (L.w - total) / 2
	local out = {}
	for i, id in opts do
		table.insert(out, { id = id, label = labels[id] or id, x = x0 + (i - 1) * (w + gap), y = y, w = w, h = 26 })
	end
	return out
end

function SkillsView.nodeTitle(n: any): string
	if n.name and n.name ~= "" then
		return n.name
	end
	local entry = tostring(n.entry or "")
	entry = string.gsub(entry, "%s*%(%s*[Aa]dd[^)]*%)%s*", " ")
	entry = string.gsub(entry, "%s*%(%s*[Pp]ress [Vv][^)]*%)%s*", " ")
	local line = string.match(entry, "^([^\n]+)") or entry
	if line == "" then
		return "Node " .. tostring(n.id)
	end
	return line
end

function SkillsView.nodes(L: Layout, cid: string): { any }
	if L.board then
		local tree = ClassTree.forClass(cid)
		if not tree then
			return {}
		end
		local bw = if L.mobile then 76 else 88
		local bh = if L.mobile then 40 else 44
		local B = L.board
		local out = {}
		for _, node in tree.nodes do
			local cx = B.x + (node.x / 100) * B.w
			local cy = B.y + (node.y / 100) * B.h
			local x = math.round(math.clamp(cx - bw / 2, B.x + 2, B.x + B.w - bw - 2))
			local y = math.round(math.clamp(cy - bh / 2, B.y + 2, B.y + B.h - bh - 2))
			table.insert(out, { node = node, cx = cx, cy = cy, x = x, y = y, w = bw, h = bh })
		end
		return out
	end
	return {}
end

function SkillsView.perkRows(L: Layout, entries: { any }): { any }
	local cols = L.cols or 1
	local rows = math.ceil(#entries / cols)
	local cw = (L.w - 24) / cols
	local rowH = L.rowH or 68
	local startY = if L.mobile then 150 else 158
	local out = {}
	for i, entry in entries do
		local col = math.floor((i - 1) / rows)
		local row = (i - 1) % rows
		table.insert(out, {
			entry = entry,
			idx = i,
			x = L.x + 12 + col * cw,
			y = L.y + startY + row * rowH,
			w = cw - 8,
			h = rowH - 8,
		})
	end
	return out
end

function SkillsView.detail(L: Layout): { x: number, y: number, w: number, h: number }
	return { x = L.x + 12, y = L.y + L.h - L.detailH, w = L.w - 24, h = L.detailH - 8 }
end

function SkillsView.links(cid: string): { { from: number, to: number } }
	local tree = ClassTree.forClass(cid)
	if not tree then
		return {}
	end
	return tree.links or {}
end

function SkillsView.dotRows(m: any): { { id: string, label: string } }
	return Skills.readyRows(m)
end

-- Web js/50-skilltree.js treeLayout with skillsChromeH 132 when the dots pane is on.
function SkillsView.treeLayout(vw: number, vh: number, chrome: number): { x: number, y: number, w: number, h: number, cx: number, cy: number }
	local x, y = 16, 16 + chrome
	local w, h = vw - 32, vh - 32 - chrome
	return { x = x, y = y, w = w, h = h, cx = x + w / 2, cy = y + h / 2 + 20 }
end

function SkillsView.treeFit(L: { h: number }, radius: number): number
	if radius <= 0 then
		return 1
	end
	return math.clamp((L.h / 2 - 110) / radius, 0.75, 1)
end

function SkillsView.dotAt(L: { cx: number, cy: number }, n: any, k: number): (number, number)
	return L.cx + (n.x or 0) * k, L.cy + (n.y or 0) * k
end

function SkillsView.chromeH(): number
	return 132
end

-- Web js/09-panels.js drawArchPanel: arch art 490×197, cap = min(y-4, w*1.042*shape).
function SkillsView.archCap(L: Layout): { x: number, y: number, w: number, h: number }?
	local shape = 197 / 490
	local cap = math.min(L.y - 4, L.w * 1.042 * shape)
	if cap <= 20 then
		return nil
	end
	local aw = cap / shape
	return { x = L.x + (L.w - aw) / 2, y = L.y - cap + 3, w = aw, h = cap }
end

function SkillsView.sideBars(L: Layout): { { x: number, y: number, w: number, h: number } }
	return {
		{ x = L.x, y = L.y, w = 7, h = L.h },
		{ x = L.x + L.w - 7, y = L.y, w = 7, h = L.h },
	}
end

function SkillsView.closeVisible(touch: boolean): boolean
	return not touch
end

-- Web drawSkillsDetail buy tile: dx+dw-116, dy+dh-34, 100×28.
function SkillsView.buyBtn(D: { x: number, y: number, w: number, h: number }): { x: number, y: number, w: number, h: number }
	return { x = D.x + D.w - 116, y = D.y + D.h - 34, w = 100, h = 28 }
end

-- Web skillsDetailTarget: hover, else nav, else first available, else first.
function SkillsView.detailPick(n: number, navIdx: number, firstAvail: number?): number
	if navIdx >= 1 and navIdx <= n then
		return navIdx
	end
	if firstAvail and firstAvail >= 1 and firstAvail <= n then
		return firstAvail
	end
	if n > 0 then
		return 1
	end
	return 0
end

export type Detail = {
	title: string,
	why: string,
	body: string,
	state: string,
	canBuy: boolean,
	buyId: string?,
	buyLabel: string?,
}

function SkillsView.perkDetail(m: any, sk: Perks.Skill, perk: Perks.ClassPerk?): Detail
	local st = Perks.entryState(m, sk, perk)
	local r = (m.ranks and m.ranks[sk.id]) or 0
	local title = if perk then perk.name else Perks.skillLabel(sk)
	local body = if perk then (perk.desc or "") else Perks.skillDesc(sk)
	return {
		title = title .. "  (" .. r .. "/" .. sk.max .. ")",
		why = st.why,
		body = body,
		state = st.state,
		canBuy = st.state == "available",
		buyId = if st.state == "available" then sk.id else nil,
		buyLabel = "RANK UP",
	}
end

function SkillsView.nodeDetail(m: any, node: any, unlocked: boolean, owned: boolean): Detail
	local st = Perks.nodeState(m, unlocked, owned, node.level or 1, node.soon, not node.entry or node.entry == "")
	return {
		title = SkillsView.nodeTitle(node),
		why = st.why,
		body = SkillsView.nodeBlurb(node),
		state = st.state,
		canBuy = st.state == "available",
		buyId = if st.state == "available" then tostring(node.id) else nil,
		buyLabel = "LEARN",
	}
end

---------- the rows (web js/07-skills-screen.js) ----------
export type Row = {
	id: string,
	from: string?,
	kind: string, -- skill | spell | perk | general
	name: string,
	text: string,
	level: number,
	lane: number,
	state: string, -- owned | available | locked
	why: string,
	rank: number,
	max: number,
	active: boolean,
	of: string?,
}
export type Column = { id: string, name: string, color: string, purpose: string, rows: { Row } }

-- A column's rows in order and in lanes: the longest line runs straight down lane 0, a side branch gets lane 1.
function SkillsView.laneRows(entries: { Row }): { Row }
	local function kids(e: Row): { Row }
		local list = {}
		for _, o in entries do
			if o.from == e.id then
				table.insert(list, o)
			end
		end
		return list
	end
	local function depth(e: Row): number
		local d = 0
		for _, k in kids(e) do
			d = math.max(d, depth(k))
		end
		return 1 + d
	end
	local out: { Row } = {}
	local function visit(e: Row, lane: number, into: { Row })
		e.lane = lane
		table.insert(into, e)
		local list = kids(e)
		table.sort(list, function(a, b)
			local x, y = depth(a), depth(b)
			if x ~= y then
				return x > y
			end
			return a.level < b.level
		end)
		for i, k in list do
			visit(k, if i > 1 then 1 else lane, into)
		end
	end
	for _, e in entries do
		local root = true
		for _, p in entries do
			root = root and p.id ~= e.from
		end
		if root then
			local line: { Row } = {}
			visit(e, 0, line)
			table.sort(line, function(a, b)
				return a.level < b.level
			end)
			table.move(line, 1, #line, #out + 1, out)
		end
	end
	return out
end

local function row(id: string, kind: string, name: string): Row
	return { id = id, kind = kind, name = name, text = "", level = 1, lane = 0, state = "locked", why = "", rank = 0, max = 1, active = false }
end

-- The class's paths: a column each, with its skills.
function SkillsView.pathColumns(m: any, cid: string): { Column }
	local tree = ClassTree.forClass(cid)
	local all = (Numbers :: any).pathLooks
	local looks = all[cid] or (cid == "nun" and all.cleric)
	local out: { Column } = {}
	if not tree or not looks then
		return out
	end
	local byId: { [any]: any } = {}
	for _, n in tree.nodes do
		byId[n.id] = n
	end
	for _, path in looks do
		local list: { Row } = {}
		for _, n in tree.nodes do
			if not (n.key and string.sub(n.key, 1, #path.id + 1) == path.id .. ".") then
				continue
			end
			local e = row(ClassTree.rankKey(n.id), "skill", SkillsView.nodeTitle(n))
			local entry = tostring(n.entry or "")
			e.level, e.of = n.level or 1, path.name .. " path"
			e.active = string.match(entry, "^Ability") ~= nil
			e.text = string.match(entry, "^[^—]*—%s*(.*)$") or entry
			local before: any = nil
			for _, l in tree.links do
				if l.to == n.id and not byId[l.from].free then
					before = byId[l.from]
					e.from = ClassTree.rankKey(l.from)
				end
			end
			local owned = m.ranks and (m.ranks[e.id] or 0) > 0
			if owned then
				e.state, e.why, e.rank = "owned", "Learned", 1
			elseif (m.level or 1) < e.level then
				e.why = "Opens at level " .. e.level
			elseif before and not (m.ranks and (m.ranks[ClassTree.rankKey(before.id)] or 0) > 0) then
				e.why = "Learn " .. SkillsView.nodeTitle(before) .. " first"
			elseif (m.pathPts or 0) <= 0 then
				e.why = "No path points left"
			else
				e.state, e.why = "available", "Ready to learn"
			end
			table.insert(list, e)
		end
		table.insert(out, { id = path.id, name = path.name, color = path.color, purpose = path.purpose or "", rows = SkillsView.laneRows(list) })
	end
	return out
end

-- A caster's spells: a column for each school.
function SkillsView.spellColumns(m: any, cid: string): { Column }
	local out: { Column } = {}
	if not SkillsView.hasDotTree(cid) then
		return out
	end
	local tree = Skills.treeFor(cid)
	local by: { [string]: Column } = {}
	for _, n in tree.nodes do
		if not n.spell or not n.branch then
			continue
		end
		local col = by[n.branch]
		if not col then
			local name = string.upper(string.sub(n.branch, 1, 1)) .. string.sub(n.branch, 2)
			col = { id = n.branch, name = name, color = n.color or "#f0ede4", purpose = "", rows = {} }
			by[n.branch] = col
			table.insert(out, col)
		end
		local spec = Magic.spec(n.spell) or {}
		local e = row("spell:" .. tostring(n.id), "spell", spec.name or n.spell)
		e.from = if n.parent and n.parent.spell then "spell:" .. tostring(n.parent.id) else nil
		e.level = Skills.spellLevel(n.spell)
		e.text, e.of = spec.desc or "", col.name .. " spell"
		if Skills.owned(m, n) then
			e.state, e.why, e.rank = "owned", "Learned", 1
		else
			local why = Skills.blocked(m, n)
			e.state, e.why = if why == "" then "available" else "locked", if why == "" then "Ready to learn" else why
		end
		table.insert(col.rows, e)
	end
	for _, col in out do
		col.rows = SkillsView.laneRows(col.rows)
	end
	return out
end

-- The Perks page: the class's own first, then the ones every class shares.
function SkillsView.perkRows2(m: any, cid: string): ({ Row }, { Row })
	local function one(e: Row, sk: any, perk: any)
		local st = Perks.entryState(m, sk, perk)
		e.max, e.level = sk.max, sk.level or 1
		e.rank = (m.ranks and m.ranks[e.id]) or 0
		e.state = if st.state == "maxed" then "owned" else st.state
		e.why = st.why
	end
	local own, shared = {}, {}
	for _, pk in Perks.classOf(cid) do
		local e = row(Perks.traitKey(pk.id), "perk", pk.name)
		e.text = pk.desc or ""
		one(e, { id = e.id, max = pk.max, level = pk.level or 1, stat = "", amt = 0, pct = false }, pk)
		table.insert(own, e)
	end
	for _, sk in Perks.general(m) do
		local e = row(sk.id, "general", Perks.skillLabel(sk))
		e.text = Perks.skillDesc(sk)
		one(e, sk, nil)
		table.insert(shared, e)
	end
	return own, shared
end

-- The button under the explanation: what it says and what it sends, or nil.
function SkillsView.action(m: any, e: Row): (string?, string?)
	if e.state == "available" then
		if e.kind == "skill" then
			return "LEARN · 1 PATH POINT", e.id
		elseif e.kind == "spell" then
			return "LEARN · 1 SPELL POINT", string.sub(e.id, 7)
		end
		return "TAKE · 1 PERK POINT", e.id
	end
	if e.kind == "skill" and e.state == "owned" and e.active then
		local tree = ClassTree.forClass(m.cid)
		local n = tree and ClassTree.nodeById(tree, tonumber(string.sub(e.id, 6)))
		local id = n and n.key and string.match(n.key, "%.(%w+)$")
		if id and (Numbers :: any).pathSkills[id] and m.pathPick ~= id then
			return "PUT ON Y", "equip:" .. id
		end
	end
	return nil, nil
end

function SkillsView.nodeBlurb(n: any): string
	local entry = tostring(n.entry or "")
	entry = string.gsub(entry, "%s*%(%s*[Aa]dd[^)]*%)%s*", " ")
	entry = string.gsub(entry, "%s*%(%s*[Pp]ress [Vv][^)]*%)%s*", " ")
	entry = string.gsub(entry, "^[^:]+:%s*", "")
	local line = string.match(entry, "^([^\n]+)") or entry
	if #line > 90 then
		return string.sub(line, 1, 88) .. "…"
	end
	return line
end

function SkillsView.confirmBox(L: Layout): { x: number, y: number, w: number, h: number, yes: { x: number, y: number, w: number, h: number }, no: { x: number, y: number, w: number, h: number } }
	local w = math.min(380, L.w - 24)
	local h = 110
	local x = L.x + (L.w - w) / 2
	local y = L.y + L.h - h - 10
	return {
		x = x,
		y = y,
		w = w,
		h = h,
		yes = { x = x + w - 168, y = y + h - 36, w = 72, h = 26 },
		no = { x = x + w - 88, y = y + h - 36, w = 72, h = 26 },
	}
end

return SkillsView
