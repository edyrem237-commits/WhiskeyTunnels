--!strict
-- Skill tree for zombie waves (js/07-combat.js, data/skills.json).
local Common = require("./Common")
local Numbers = require("./data/Numbers")
local Trees = require("./data/Skills")

type Member = Common.Member

local Lv = Numbers.levels
local Skills = {}

local function rankKey(id: number): string
	return "node:" .. id
end

local function placeholder(entry: string): boolean
	return entry == "" or entry:match("^%s*$") ~= nil
end

function Skills.treeFor(class: string): any?
	local c = (Trees :: any)[class]
	return if c and c.tree then c.tree else nil
end

function Skills.unspent(m: Member): number
	return (m.points or 0) - Skills.spent(m)
end

function Skills.spent(m: Member): number
	local n = 0
	for _, v in m.ranks do
		n += v
	end
	return n
end

function Skills.nodeUnlocked(m: Member, tree: any, node: any): boolean
	if placeholder(node.entry or "") then
		return false
	end
	if m.level < (node.level or 1) then
		return false
	end
	for _, link in tree.links do
		if link.to == node.id then
			if (m.ranks[rankKey(link.from)] or 0) <= 0 then
				return false
			end
		end
	end
	return true
end

local function spellInEntry(entry: string): string?
	local id = entry:match("Spell[%w%s%p]-: ([%w_]+)")
	if id then
		return id:lower()
	end
	return nil
end

local function applyLine(m: Member, text: string)
	local staRegen = text:match("%+([%d%.]+)%s*[Ss]tamina/s")
	if staRegen then
		m.stats.staminaRegen += tonumber(staRegen) :: number
	end
	local swordDmg = text:match("%+([%d%.]+)%%%s*[Ss]word [Dd]amage")
	if swordDmg then
		m.stats.damage += tonumber(swordDmg) :: number / 100
	end
	local dmg = text:match("%+([%d%.]+)%%%s*[Dd]amage")
	if dmg and not swordDmg then
		m.stats.damage += tonumber(dmg) :: number / 100
	end
	local staPct = text:match("%+([%d%.]+)%%%s*[Mm]ax [Ss]tamina")
	if staPct then
		local gain = m.maxStamina * (tonumber(staPct) :: number / 100)
		m.maxStamina += gain
		m.stamina = math.min(m.maxStamina, m.stamina + gain)
	end
	local atkSpd = text:match("%+([%d%.]+)%%%s*[Aa]ttack [Ss]peed")
	if atkSpd then
		m.stats.haste += tonumber(atkSpd) :: number / 100
	end
	local spell = spellInEntry(text)
	if spell then
		m.stats.spells[spell] = true
	end
	local crouchArm = text:match("[Cc]rouching gives you %+([%d%.]+)%%%s*armour")
	if crouchArm then
		m.stats.crouchArmor = (m.stats.crouchArmor or 0) + (tonumber(crouchArm) :: number) / 100
	end
	local crouchSp = text:match("[Mm]ove %+([%d%.]+)%%%s*faster while crouched")
	if crouchSp then
		m.stats.crouchSpeed = (m.stats.crouchSpeed or 0) + (tonumber(crouchSp) :: number) / 100
	end
end

function Skills.applyNode(m: Member, node: any)
	local entry = node.entry or ""
	for line in string.gmatch(entry, "[^\n]+") do
		if not line:lower():find("ability") then
			applyLine(m, line)
		end
	end
end

function Skills.rebuild(m: Member)
	local base = if m.kit then m.kit.levels[math.min(m.level, #m.kit.levels)] else nil
	if base then
		m.stats = table.clone(base)
		m.stats.spells = table.clone(base.spells)
	else
		m.stats.spells = {}
	end
	local tree = Skills.treeFor(if m.mind then m.mind.class else "knight")
	if not tree then
		return
	end
	for _, node in tree.nodes do
		local ranks = m.ranks[rankKey(node.id)] or 0
		for _ = 1, ranks do
			Skills.applyNode(m, node)
		end
	end
end

function Skills.onLevel(m: Member, old: number, new: number)
	if not m.points then
		m.points = 0
	end
	if not m.ranks then
		m.ranks = {}
	end
	local per = Lv.pointsPerLevel or 1
	for _ = old + 1, new do
		m.points += per
	end
	Skills.rebuild(m)
end

function Skills.buy(m: Member, nodeId: number): boolean
	local class = if m.mind then m.mind.class else "knight"
	local tree = Skills.treeFor(class)
	if not tree then
		return false
	end
	local node: any = nil
	for _, n in tree.nodes do
		if n.id == nodeId then
			node = n
			break
		end
	end
	if not node or not Skills.nodeUnlocked(m, tree, node) then
		return false
	end
	if Skills.unspent(m) <= 0 then
		return false
	end
	local key = rankKey(nodeId)
	m.ranks[key] = (m.ranks[key] or 0) + 1
	Skills.rebuild(m)
	return true
end

return Skills