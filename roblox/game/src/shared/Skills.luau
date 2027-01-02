--!strict
-- Radial skill tree for Zombie Waves and Dungeons (js/50-skilltree.js). Campaign still uses the L-panel in data/Skills.luau.
-- Every level gives `levels.tree.pointsPerLevel` (3). Each dot costs one. Companions auto-spend; the player buys with L.
local Common = require("./Common")
local Numbers = require("./data/Numbers")

type Member = Common.Member

local Lv = Numbers.levels
local TREE = ((Lv :: any).tree or {}) :: any
local SP = ((Numbers.companions :: any).spells or {}) :: any
local TIER_LEVELS = (Lv :: any).spellTierLevels or { 1, 5, 10, 15 }

local Skills = {}

-- Same headings and colours as js/01-config.js MAGIC_CATEGORIES. Only spells present in Numbers.companions.spells appear.
local MAGIC_CATEGORIES = {
	{ id = "fire", name = "Fire", color = "#ff8a3d", integrated = true, clericOnly = false, spells = { "fire_bolt", "firebolt", "fireball", "firewall" } },
	{ id = "clerical", name = "Clerical", color = "#7ee07e", integrated = true, clericOnly = true, spells = { "heal", "melee_divinity", "divine_barrier", "divine_smite", "angel_summon", "void_circle" } },
	{ id = "water", name = "Water", color = "#4ba8e1", integrated = true, clericOnly = false, spells = { "water" } },
	{ id = "air", name = "Air", color = "#cfd6de", integrated = true, clericOnly = false, spells = { "air" } },
	{ id = "earth", name = "Earth", color = "#a0723c", integrated = true, clericOnly = false, spells = { "earth" } },
}

local TREE_THEMES: { [string]: { string } } = {
	fire = { "mana", "manaCost", "hp", "manaRegen" },
	water = { "manaRegen", "mana", "hp", "stamina" },
	air = { "stamina", "speed", "mana", "manaCost" },
	earth = { "hp", "armor", "mana", "stamina" },
	clerical = { "mana", "hp", "manaRegen", "manaCost" },
	tank = { "hp", "armor", "blockCost" },
	edge = { "damage", "stamina", "hp" },
	endure = { "stamina", "hp", "armor" },
	stride = { "speed", "stamina", "hp" },
}

local TREE_PERKS: { [string]: { name: string, add: string?, mul: string?, stat: string? } } = {
	braced = { name = "Braced", add = "crouchArmor" },
	anvil = { name = "Anvil", add = "parryStun" },
	watchful = { name = "Watchful", add = "parryWindow" },
	quick = { name = "Quick Hands", mul = "windup" },
	flowing = { name = "Flowing", mul = "haste" },
	execute = { name = "Executioner", add = "execute" },
	breath = { name = "Deep Breath", add = "staminaRegen" },
	blood = { name = "Bloodrush", add = "hpOnKill" },
	rally = { name = "Rally", add = "staOnKill" },
	sneak = { name = "Sneak", add = "crouchSpeed" },
	wind = { name = "Long Wind", add = "sprintSave" },
	light = { name = "Light Step", stat = "speed" },
}

local TREE_PERK_BRANCHES = {
	{ id = "tank", name = "Tank", color = "#9fb0c8", perks = { "braced", "watchful", "anvil" } },
	{ id = "edge", name = "Edge", color = "#e1685b", perks = { "quick", "flowing", "execute" } },
	{ id = "endure", name = "Endurance", color = "#7ee07e", perks = { "breath", "blood", "rally" } },
	{ id = "stride", name = "Stride", color = "#cfd6de", perks = { "light", "sneak", "wind" } },
}

local PERK_LEVELS = { 1, 5, 13 }
local CLASS_NAME: { [string]: string } = {
	knight = "Galvanian Knight",
	mage = "Wandering Mage",
	cleric = "Cleric",
	barbarian = "Barbarian",
	ranger = "Ranger",
	engineer = "Engineer",
	bard = "Bard",
}

local cache: { [string]: any } = {}

local function spellTier(id: string): number
	local s = SP[id]
	return if s and s.tier then s.tier else 1
end

local function spellLevel(id: string): number
	local s = SP[id]
	if s and s.level then
		return s.level
	end
	local t = spellTier(id)
	return TIER_LEVELS[t] or 1
end

local function isStarter(id: string): boolean
	local s = SP[id]
	if s and s.starter == true then
		return true
	end
	-- Numbers.companions.spells omits `starter`; web defaults mark these two.
	return id == "fire_bolt" or id == "heal"
end

local function classKind(className: string): string
	if className == "cleric" then
		return "clerical"
	elseif className == "mage" then
		return "spells"
	end
	return "perks"
end

local function addChild(parent: any, node: any): any
	node.parent = parent
	node.kids = {}
	table.insert(parent.kids, node)
	return node
end

local function chain(parent: any, branch: any, n: number, tech: any, nodes: { any }): any
	local theme = TREE_THEMES[branch.id] or { "hp" }
	local stat = theme[(n % #theme) + 1]
	local vals = (TREE.props and TREE.props[stat]) or { 0, 0 }
	local at = parent
	for i = 0, 1 do
		local prop = {
			id = tech.id .. ":" .. i,
			kind = "prop",
			stat = stat,
			amt = vals[i + 1] or vals[1],
			color = branch.color,
			branch = branch.id,
			tier = tech.tier,
			parent = nil,
			kids = {},
		}
		at = addChild(at, prop)
		table.insert(nodes, prop)
	end
	tech.kind = "tech"
	tech.color = branch.color
	tech.branch = branch.id
	tech.parent = nil
	tech.kids = {}
	local leaf = addChild(at, tech)
	table.insert(nodes, leaf)
	return leaf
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
	local root = {
		id = "root",
		kind = "root",
		parent = nil,
		kids = {},
		name = CLASS_NAME[className] or className,
		color = "#f0ede4",
		tier = 1,
	}
	local nodes = { root }
	local kind = classKind(className)
	if kind == "spells" or kind == "clerical" then
		for _, cat in MAGIC_CATEGORIES do
			if not cat.integrated then
				continue
			end
			if cat.clericOnly and kind ~= "clerical" then
				continue
			end
			if not cat.clericOnly and kind ~= "spells" then
				continue
			end
			local branch = { id = cat.id, color = cat.color }
			local ids: { string } = {}
			for _, id in cat.spells do
				if SP[id] then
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
			local starters: { any } = {}
			for _, id in ids do
				if isStarter(id) then
					local n = addChild(root, {
						id = id,
						kind = "tech",
						spell = id,
						free = true,
						color = cat.color,
						branch = cat.id,
						tier = 1,
						parent = nil,
						kids = {},
					})
					table.insert(nodes, n)
					table.insert(starters, n)
				end
			end
			local parents: { any } = if #starters > 0 then starters else { root }
			local nTech = 0
			for t = 1, 4 do
				local tier: { string } = {}
				for _, id in ids do
					if not isStarter(id) and spellTier(id) == t then
						table.insert(tier, id)
					end
				end
				if #tier == 0 then
					continue
				end
				local dots: { any } = {}
				for i, id in tier do
					local parent = if t > 1 then parents[((i - 1) % #parents) + 1] else root
					nTech += 1
					table.insert(dots, chain(parent, branch, nTech - 1, { id = id, spell = id, tier = t }, nodes))
				end
				parents = if t > 1 then dots else (function()
					local mix = table.clone(starters)
					for _, d in dots do
						table.insert(mix, d)
					end
					return mix
				end)()
			end
		end
	else
		for _, branch in TREE_PERK_BRANCHES do
			local at = root
			for i, p in branch.perks do
				at = chain(at, branch, i - 1, {
					id = "perk_" .. p,
					perk = p,
					tier = (i - 1) * 2 + 1,
					level = PERK_LEVELS[i],
					name = TREE_PERKS[p] and TREE_PERKS[p].name or p,
				}, nodes)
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

local function ensureTree(m: Member)
	if not m.treePts then
		m.treePts = 0
	end
	if not m.tree then
		m.tree = {}
	end
	if not m.treeStats then
		m.treeStats = {}
	end
end

function Skills.classOf(m: Member): string
	return if m.mind then m.mind.class else "knight"
end

function Skills.owned(m: Member, n: any): boolean
	if n.kind == "root" or n.free then
		return true
	end
	return (m.tree and m.tree[n.id] == 1) == true
end

local function dotLevel(n: any): number
	if n.spell then
		return spellLevel(n.spell)
	end
	return n.level or 1
end

function Skills.blocked(m: Member, n: any): string
	if Skills.owned(m, n) then
		return "Owned"
	end
	if n.parent and not Skills.owned(m, n.parent) then
		return "Take the dot before it first"
	end
	if n.kind == "tech" and m.level < dotLevel(n) then
		return "Requires level " .. tostring(dotLevel(n))
	end
	if (m.treePts or 0) <= 0 then
		return "No tree points"
	end
	return ""
end

local function treeGain(m: Member, n: any): number
	local cap = TREE.caps and TREE.caps[n.stat]
	local have = (m.treeStats and m.treeStats[n.stat]) or 0
	if cap == nil then
		return n.amt
	end
	return math.max(0, math.min(n.amt, cap - have))
end

local function applyTreeStat(m: Member, stat: string, v: number)
	if v == 0 then
		return
	end
	if stat == "hp" then
		m.maxHp += v
		m.hp += v
	elseif stat == "stamina" then
		m.maxStamina += v
		m.stamina = math.min(m.maxStamina, m.stamina + v)
	elseif stat == "mana" then
		m.maxMana += v
		m.mana = math.min(m.maxMana, m.mana + v)
	elseif stat == "speed" then
		m.stats.speed += v
	elseif stat == "manaRegen" then
		m.stats.manaRegen += v
	elseif stat == "manaCost" then
		m.stats.manaCost = math.max(0, m.stats.manaCost - v)
	elseif stat == "damage" then
		m.stats.damage += v
	elseif stat == "armor" then
		m.stats.armor += v
	elseif stat == "blockCost" then
		m.stats.blockCost += v
	end
end

local function applyPerk(m: Member, id: string)
	local p = TREE_PERKS[id]
	local v = (TREE.perks and TREE.perks[id]) or 0
	if not p then
		return
	end
	if p.add then
		local key = p.add
		if key == "crouchArmor" then
			m.stats.crouchArmor = (m.stats.crouchArmor or 0) + v
		elseif key == "parryStun" then
			m.stats.parryStun += v
		elseif key == "parryWindow" then
			m.stats.parryWindow = (m.stats.parryWindow or 0) + v
		elseif key == "execute" then
			m.stats.execute += v
		elseif key == "staminaRegen" then
			m.stats.staminaRegen += v
		elseif key == "hpOnKill" then
			m.stats.hpOnKill += v
		elseif key == "staOnKill" then
			m.stats.staOnKill += v
		elseif key == "crouchSpeed" then
			m.stats.crouchSpeed = (m.stats.crouchSpeed or 0) + v
		elseif key == "sprintSave" then
			m.stats.sprintSave = (m.stats.sprintSave or 0) + v
		end
	elseif p.mul then
		if p.mul == "windup" then
			m.stats.windup += v
		elseif p.mul == "haste" then
			m.stats.haste += v
		end
	elseif p.stat then
		applyTreeStat(m, p.stat, v)
	end
end

function Skills.buy(m: Member, nodeId: any): boolean
	ensureTree(m)
	local className = Skills.classOf(m)
	local tree = Skills.treeFor(className)
	local n = tree.byId[tostring(nodeId)]
	if not n or Skills.blocked(m, n) ~= "" then
		return false
	end
	m.treePts = (m.treePts or 0) - 1
	m.tree[n.id] = 1
	if n.kind == "prop" then
		local v = treeGain(m, n)
		applyTreeStat(m, n.stat, v)
		m.treeStats[n.stat] = (m.treeStats[n.stat] or 0) + v
	elseif n.spell then
		m.stats.spells[n.spell] = true
	elseif n.perk then
		applyPerk(m, n.perk)
	end
	return true
end

function Skills.autoSpend(m: Member)
	ensureTree(m)
	local tree = Skills.treeFor(Skills.classOf(m))
	for _ = 1, 80 do
		if (m.treePts or 0) <= 0 then
			break
		end
		local best: any = nil
		local score = -math.huge
		for _, n in tree.nodes do
			if Skills.blocked(m, n) ~= "" then
				continue
			end
			local t = n
			while t.kind ~= "tech" and t.kids[1] do
				t = t.kids[1]
			end
			if m.level < dotLevel(t) then
				continue
			end
			local s = if t.spell then SP[t.spell] else nil
			local bonus = 0
			if s then
				bonus = s.damage or s.heal or 0
			end
			local v = (t.tier or 1) * 100 + bonus + (if n.kind == "tech" then 1000 else 0) + (if string.sub(n.id, -2) == ":1" then 1 else 0)
			if v > score then
				score = v
				best = n
			end
		end
		if not best or not Skills.buy(m, best.id) then
			break
		end
	end
end

function Skills.onLevel(m: Member, old: number, new: number)
	ensureTree(m)
	local per = (TREE.pointsPerLevel or 3) :: number
	if new > old then
		m.treePts = (m.treePts or 0) + (new - old) * per
	end
	if m.mind then
		Skills.autoSpend(m)
	end
end

function Skills.unspent(m: Member): number
	return m.treePts or 0
end

function Skills.readyRows(m: Member): { { id: string, label: string } }
	ensureTree(m)
	local tree = Skills.treeFor(Skills.classOf(m))
	local rows = {}
	for _, n in tree.nodes do
		if n.kind == "root" or Skills.blocked(m, n) ~= "" then
			continue
		end
		local label = n.name or n.spell or n.perk or n.stat or n.id
		if n.kind == "prop" and n.stat then
			label = `{n.stat} +{n.amt}`
		end
		table.insert(rows, { id = n.id, label = tostring(label) })
	end
	return rows
end

-- Kept so older tests that still call spent() compile; the radial tree stores unspent in treePts.
function Skills.spent(_m: Member): number
	return 0
end

return Skills
