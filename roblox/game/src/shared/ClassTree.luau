--!strict
-- Authored class skill trees (web js/07-combat.js classSkillTree / buyTreeNode). data/Skills.luau from skills.json.
local Gear = require("./Gear")
local KnightSkills = require("./KnightSkills")
local MenuParty = require("./MenuParty")
local Data = require("./data/Skills")

local ClassTree = {}

function ClassTree.forClass(cid: string): any?
	local cls = (Data :: any)[cid]
	if cls and cls.tree and cls.tree.nodes and #cls.tree.nodes > 0 then
		return cls.tree
	end
	return nil
end

function ClassTree.rankKey(id: any): string
	return "node:" .. tostring(id)
end

function ClassTree.nodeById(tree: any, id: any): any?
	for _, n in tree.nodes do
		if n.id == id or tostring(n.id) == tostring(id) then
			return n
		end
	end
	return nil
end

local function placeholder(n: any): boolean
	return not n.entry or n.entry == ""
end

function ClassTree.unlocked(m: any, tree: any, n: any): boolean
	if placeholder(n) or n.soon then
		return false
	end
	if (m.level or 1) < (n.level or 1) then
		return false
	end
	m.ranks = m.ranks or {}
	for _, e in tree.links or {} do
		local from = ClassTree.nodeById(tree, e.from)
		if e.to == n.id and not (from and from.free) then
			if not ((m.ranks[ClassTree.rankKey(e.from)] or 0) > 0) then
				return false
			end
		end
	end
	return true
end

-- Stat lines only (web applyTreeNodeEffect). Ability descriptions are not passive bonuses.
function ClassTree.applyEffect(m: any, n: any)
	m.add = m.add or {}
	m.mul = m.mul or {}
	m.abilities = m.abilities or {}
	m.stats = m.stats or {}
	local entry = tostring(n.entry or "")
	local lines: { string } = {}
	for _, line in string.split(entry, "\n") do
		if not string.find(string.lower(line), "ability") then
			table.insert(lines, line)
		end
	end
	local text = table.concat(lines, "\n")
	local staRegen = string.match(text, "%+([%d%.]+)%s*[Ss]tamina/s")
	if staRegen then
		m.stats.staminaRegen = (m.stats.staminaRegen or 0) + tonumber(staRegen)
	end
	local swordDmg = string.match(text, "%+([%d%.]+)%%%s*[Ss]word%s*[Dd]amage")
	if swordDmg then
		m.stats.swordDamage = (m.stats.swordDamage or 0) + tonumber(swordDmg) / 100
		m.mul.swordDamage = (m.mul.swordDamage or 0) + tonumber(swordDmg) / 100
	end
	local staPct = string.match(text, "%+([%d%.]+)%%%s*[Mm]ax%s*[Ss]tamina")
	if staPct then
		m.mul.stamina = (m.mul.stamina or 0) + tonumber(staPct) / 100
	end
	local atkSpd = string.match(text, "%+([%d%.]+)%%%s*[Aa]ttack%s*[Ss]peed")
	if atkSpd then
		m.stats.haste = (m.stats.haste or 0) + tonumber(atkSpd) / 100
		m.mul.attackSpeed = (m.mul.attackSpeed or 0) + tonumber(atkSpd) / 100
	end
	local allDmg = string.match(text, "%+([%d%.]+)%%%s*[Dd]amage")
	if allDmg and not swordDmg then
		m.stats.damage = (m.stats.damage or 0) + tonumber(allDmg) / 100
		m.mul.damage = (m.mul.damage or 0) + tonumber(allDmg) / 100
	end
	local maxHp = string.match(text, "%+([%d%.]+)%s*[Mm]ax%s*[Hh][Pp]")
	if maxHp then
		m.maxHp = (m.maxHp or 0) + tonumber(maxHp)
		m.hp = (m.hp or 0) + tonumber(maxHp)
	end
	local armour = string.match(text, "%+([%d%.]+)%%%s*[Aa]rmou?r")
	if armour then
		m.stats.armor = (m.stats.armor or 0) + tonumber(armour) / 100
	end
	local parryWin = string.match(text, "[Pp]arry%s+window%s*%+([%d%.]+)%s*s")
	if parryWin then
		m.stats.parryWindow = (m.stats.parryWindow or 0) + tonumber(parryWin)
	end
	local parryStun = string.match(text, "[Pp]arry%s+stun%s*%+([%d%.]+)%s*s")
	if parryStun then
		m.stats.parryStun = (m.stats.parryStun or 0) + tonumber(parryStun)
	end
	local blockCost = string.match(text, "%-([%d%.]+)%%%s*[Bb]lock%s+stamina%s+cost")
	if blockCost then
		m.stats.blockCost = (m.stats.blockCost or 0) + tonumber(blockCost) / 100
	end
	if string.find(entry, "Sword%s+Flurry") and string.find(string.lower(entry), "ability") then
		m.abilities.swordFlurry = true
	end
	if string.find(entry, "Dual%s+Wield") and string.find(string.lower(entry), "ability") then
		m.abilities.dualWield = true
	end
	if string.find(entry, "Wheel%s+strike") and string.find(string.lower(entry), "ability") then
		m.abilities.wheelStrike = true
	end
	if n.key then
		KnightSkills.unlock(m, n.key)
	end
	if not m.activeAbility then
		local list = KnightSkills.unlockedAbilities(m)
		if #list > 0 then
			m.activeAbility = list[1]
		end
	end
end

-- The paths a member buys from: the knight's, or a menu-picked class's (the Nun has her own).
function ClassTree.classOf(m: any): string
	if not m.kit then
		return Gear.classOf(m)
	end
	local sub = m.subclass or ""
	if sub == "nun" or sub == "cleric" then
		return sub
	end
	local cls = MenuParty.parentOf(sub)
	return if cls == "glyph_engineer" or cls == "carpenter" then "engineer" else cls
end

-- The path skills bought, by their id (the second half of a node's key).
function ClassTree.learned(m: any): { [string]: boolean }
	local out: { [string]: boolean } = {}
	local tree = ClassTree.forClass(ClassTree.classOf(m))
	if tree and m.ranks then
		for _, n in tree.nodes do
			local id = n.key and string.match(n.key, "%.(%w+)$")
			if id and (m.ranks[ClassTree.rankKey(n.id)] or 0) > 0 then
				out[id] = true
			end
		end
	end
	return out
end

-- A menu-picked class's skills work from what it bought.
function ClassTree.apply(m: any)
	local learned: any = ClassTree.learned(m)
	if ClassTree.classOf(m) == "ranger" then
		for _, k in { "kickCd", "heartCd", "rainCd", "instantShots", "quickstepT" } do
			learned[k] = m.rangerSk and m.rangerSk[k]
		end
		m.rangerSk = learned
	else
		m.pathSk = learned
	end
end

function ClassTree.buy(m: any, nodeId: any): boolean
	local tree = ClassTree.forClass(ClassTree.classOf(m))
	if not tree or (m.kit and m.mind) then
		return false -- companions spend their own points
	end
	local id = nodeId
	if type(nodeId) == "string" and string.sub(nodeId, 1, 5) == "node:" then
		id = tonumber(string.sub(nodeId, 6)) or nodeId
	elseif type(nodeId) == "string" then
		id = tonumber(nodeId) or nodeId
	end
	local n = ClassTree.nodeById(tree, id)
	if not n then
		return false
	end
	m.ranks = m.ranks or {}
	local key = ClassTree.rankKey(n.id)
	if n.free or (m.pathPts or 0) <= 0 or (m.ranks[key] or 0) > 0 or not ClassTree.unlocked(m, tree, n) then
		return false
	end
	m.pathPts -= 1
	m.ranks[key] = 1
	if m.kit then
		ClassTree.apply(m)
	else
		ClassTree.applyEffect(m, n)
	end
	return true
end

function ClassTree.buyPath(m: any, ids: { number }): boolean
	for _, id in ids do
		local n = ClassTree.nodeById(ClassTree.forClass("knight"), id)
		if not (n and n.free) and not ClassTree.buy(m, id) then
			return false
		end
	end
	return true
end

return ClassTree
