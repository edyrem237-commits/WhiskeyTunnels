--!strict
-- Web js/07-skills-screen.js #333 layout. No Roblox instances — numbers only.
local ClassTree = require("./ClassTree")
local Perks = require("./Perks")
local Skills = require("./Skills")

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

function SkillsView.hasDotTree(): boolean
	return true
end

function SkillsView.tabIds(cid: string): { string }
	local ids = { "class", "general" }
	if SkillsView.hasAuthoredTree(cid) or SkillsView.hasDotTree() then
		table.insert(ids, "tree")
	end
	return ids
end

function SkillsView.paneOptions(cid: string): { string }
	local o = {}
	if SkillsView.hasAuthoredTree(cid) then
		table.insert(o, "paths")
	end
	if SkillsView.hasDotTree() then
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

return SkillsView
