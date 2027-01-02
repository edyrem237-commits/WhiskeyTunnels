--!strict
-- The spells a caster buys with spell points (web js/50-skilltree.js skillTreeFor, buyDot, autoSpendTree). Class paths
-- are ClassTree, perks are Perks. Only a Mage has spells to buy: the Cleric's and Nun's open by level (Divine).
local Common = require("./Common")
local Magic = require("./Magic")
local Numbers = require("./data/Numbers")

type Member = Common.Member

local Lv = Numbers.levels :: any
local TIER_LEVELS = Lv.spellTierLevels

local Skills = {}

-- Web js/01-config.js MAGIC_CATEGORIES: a category per element.
local CATEGORIES = {
	{ id = "fire", name = "Fire", color = "#ff8a3d", spells = { "fire_bolt", "firebolt", "fireball", "firewall" } },
	{ id = "water", name = "Water", color = "#4ba8e1", spells = { "water", "stream", "freeze" } },
	{ id = "air", name = "Air", color = "#cfd6de", spells = { "air", "lightning" } },
	{ id = "earth", name = "Earth", color = "#a0723c", spells = { "earth" } },
}
local STARTERS: { [string]: boolean } = { fire_bolt = true }

local cache: { [string]: any } = {}

local function spellTier(id: string): number
	local s = Magic.spec(id)
	return if s and s.tier then s.tier else 1
end

local function spellLevel(id: string): number
	local s = Magic.spec(id)
	if s and s.level then
		return s.level
	end
	return TIER_LEVELS[spellTier(id)] or 1
end

Skills.spellLevel = spellLevel

local function addChild(parent: any, node: any): any
	node.parent = parent
	node.kids = {}
	table.insert(parent.kids, node)
	return node
end

-- Web js/50-skilltree.js layoutTree: STEP 50, root at 0, leaves share the circle.
local STEP = 50
local function countLeaves(n: any): number
	if not n.kids or #n.kids == 0 then
		return 1
	end
	local s = 0
	for _, k in n.kids do
		s += countLeaves(k)
	end
	return s
end

local function layoutTree(tree: any)
	tree.radius = 0
	local function place(n: any, a0: number, a1: number, depth: number)
		local a = (a0 + a1) / 2
		local r = if depth > 0 then 34 + depth * STEP else 0
		n.x = math.cos(a) * r
		n.y = math.sin(a) * r
		tree.radius = math.max(tree.radius, r)
		local total = countLeaves(n)
		local at = a0
		for _, k in n.kids do
			local w = ((a1 - a0) * countLeaves(k)) / total
			place(k, at, at + w, depth + 1)
			at += w
		end
	end
	if tree.nodes[1] then
		place(tree.nodes[1], -math.pi / 2, math.pi * 1.5, 0)
	end
end

function Skills.encodeOwned(tree: { [string]: any }?): string
	if not tree then
		return ""
	end
	local bits = {}
	for k, v in tree do
		if v and v ~= 0 then
			table.insert(bits, k)
		end
	end
	table.sort(bits)
	return table.concat(bits, ";")
end

function Skills.decodeOwned(s: string?): { [string]: number }
	local r: { [string]: number } = {}
	if type(s) ~= "string" or s == "" then
		return r
	end
	for _, id in string.split(s, ";") do
		if id ~= "" then
			r[id] = 1
		end
	end
	return r
end

function Skills.treeFor(className: string): any
	if cache[className] then
		return cache[className]
	end
	local root = { id = "root", kind = "root", kids = {}, color = "#f0ede4", tier = 1, name = "Spells" }
	local nodes: { any } = { root }
	if className == "mage" then
		for _, cat in CATEGORIES do
			local ids: { string } = {}
			for _, id in cat.spells do
				if Magic.spec(id) then
					table.insert(ids, id)
				end
			end
			table.sort(ids, function(a, b)
				local ta, tb = spellTier(a), spellTier(b)
				if ta ~= tb then
					return ta < tb
				end
				return a < b
			end)
			local function add(parent: any, id: string, free: boolean?): any
				local n = addChild(parent, { id = id, spell = id, kind = "tech", free = free, color = cat.color, branch = cat.id, tier = spellTier(id) })
				table.insert(nodes, n)
				return n
			end
			local starters: { any } = {}
			for _, id in ids do
				if STARTERS[id] then
					table.insert(starters, add(root, id, true))
				end
			end
			-- tier 1 is open to everyone; every later tier sits behind the spells of the tier before it, spread evenly
			local parents: { any } = if #starters > 0 then starters else { root }
			for t = 1, 4 do
				local dots: { any } = {}
				for _, id in ids do
					if not STARTERS[id] and spellTier(id) == t then
						local parent = if t > 1 then parents[(#dots % #parents) + 1] else root
						table.insert(dots, add(parent, id))
					end
				end
				if #dots > 0 then
					if t > 1 then
						parents = dots
					else
						parents = table.clone(starters)
						for _, d in dots do
							table.insert(parents, d)
						end
					end
				end
			end
		end
	end
	local byId: { [string]: any } = {}
	for _, n in nodes do
		byId[n.id] = n
	end
	local tree = { nodes = nodes, byId = byId, radius = 0 }
	layoutTree(tree)
	cache[className] = tree
	return tree
end

function Skills.classOf(m: Member): string
	return Magic.classOf(m)
end

function Skills.owned(m: Member, n: any): boolean
	if n.kind == "root" or n.free then
		return true
	end
	return (m.tree and m.tree[n.id] == 1) == true
end

function Skills.blocked(m: Member, n: any): string
	if Skills.owned(m, n) then
		return "Learned"
	end
	if m.level < spellLevel(n.spell) then
		return "Opens at level " .. tostring(spellLevel(n.spell))
	end
	if not Skills.owned(m, n.parent) then
		local s = Magic.spec(n.parent.spell)
		return "Learn " .. tostring(s and s.name or n.parent.spell) .. " first"
	end
	if (m.treePts or 0) <= 0 then
		return "No spell points left"
	end
	return ""
end

function Skills.buy(m: Member, nodeId: any): boolean
	m.tree = m.tree or {}
	local n = Skills.treeFor(Skills.classOf(m)).byId[tostring(nodeId)]
	if not n or n.kind == "root" or Skills.blocked(m, n) ~= "" then
		return false
	end
	m.treePts -= 1
	m.tree[n.id] = 1
	m.stats.spells[n.spell] = true
	return true
end

local function worth(n: any): number
	local s = Magic.spec(n.spell)
	return n.tier * 1000 + (s.damage or s.heal or 0)
end

-- The strongest spell open, highest tier first, until the points run out (web autoSpendTree).
function Skills.autoSpend(m: Member)
	local tree = Skills.treeFor(Skills.classOf(m))
	while (m.treePts or 0) > 0 do
		local best: any = nil
		for _, n in tree.nodes do
			if n.kind ~= "root" and Skills.blocked(m, n) == "" and (not best or worth(n) > worth(best)) then
				best = n
			end
		end
		if not best or not Skills.buy(m, best.id) then
			return
		end
	end
end

local function pointsFor(cid: string, from: number, to: number): number
	local count = 0
	for _, l in (Lv.spellPointLevels[cid] or {}) :: { number } do
		if l > from and l <= to then
			count += 1
		end
	end
	return count
end

-- What a companion of this class knows at this level: its starter and what it bought on the way up.
function Skills.companionSpells(cid: string, level: number): { [string]: boolean }
	local spells: { [string]: boolean } = { fire_bolt = true }
	local m = { level = 1, treePts = 0, tree = {}, stats = { spells = spells }, mind = { class = cid } } :: any
	for l = 2, level do
		m.level = l
		m.treePts += pointsFor(cid, l - 1, l)
		Skills.autoSpend(m)
	end
	return spells
end

-- A Mage picked on the menu buys their own: the starter, what they bought, and the points left over.
function Skills.menuMage(m: Member)
	m.tree = m.tree or {}
	m.stats = table.clone(m.stats)
	local spells: { [string]: boolean } = { fire_bolt = true }
	local spent = 0
	local tree = Skills.treeFor("mage")
	for id, on in m.tree do
		local n = tree.byId[tostring(id)]
		if n and on == 1 then
			spells[n.spell] = true
			spent += 1
		end
	end
	m.stats.spells = spells
	m.treePts = math.max(0, pointsFor("mage", 0, m.level) - spent)
end

function Skills.onLevel(m: Member, old: number, new: number)
	m.treePts = (m.treePts or 0) + pointsFor(Skills.classOf(m), old, new)
	m.tree = m.tree or {}
	if m.mind then
		Skills.autoSpend(m)
	end
end

function Skills.unspent(m: Member): number
	return m.treePts or 0
end

function Skills.readyRows(m: Member): { { id: string, label: string } }
	local rows = {}
	for _, n in Skills.treeFor(Skills.classOf(m)).nodes do
		if n.kind ~= "root" and Skills.blocked(m, n) == "" then
			table.insert(rows, { id = n.id, label = tostring(Magic.spec(n.spell).name or n.spell) })
		end
	end
	return rows
end

return Skills
