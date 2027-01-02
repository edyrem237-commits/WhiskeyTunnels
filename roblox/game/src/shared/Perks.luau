--!strict
-- Web js/07-combat.js parseSkills / classPerks / buyClassPerk / buySkill (general board).
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

local Perks = {}

export type Skill = { id: string, stat: string, amt: number, pct: boolean, max: number, level: number }
export type ClassPerk = { id: string, name: string, desc: string, mul: string?, add: string?, amt: number, max: number, level: number }

local SKILL_NAME: { [string]: string } = {
	hp = "Health",
	stamina = "Stamina",
	mana = "Mana",
	ink = "Ink",
	speed = "Move speed",
	damage = "Weapon damage",
	armor = "Armour",
	manaRegen = "Mana regen",
	staminaRegen = "Stamina regen",
	manaCost = "Spell cost reduction",
	manaIdle = "Focused regen (3s idle)",
	manaOnKill = "Mana per kill",
	overchannel = "Overchannel",
}

-- Web js/50-skilltree.js grantLevelPoints: a path point at the path levels, perk points at every other level.
function Perks.grant(m: any, from: number, to: number)
	local lv = Numbers.levels :: any
	for l = from + 1, to do
		if table.find(lv.pathPointLevels, l) then
			m.pathPts = (m.pathPts or 0) + 1
		else
			m.points = (m.points or 0) + (lv.pointsPerLevel or 1)
		end
	end
end

function Perks.parseSkills(str: string): { Skill }
	local out: { Skill } = {}
	for _, part in string.split(str, ",") do
		local t = string.match(part, "^%s*(.-)%s*$") or part
		local stat, amt, pct, rest = string.match(t, "^(%a+)%s*%+?%s*([%d%.]+)%s*(%%?)%s*(.*)$")
		if stat then
			local maxN = string.match(rest, "x%s*(%d+)")
			local need = string.match(rest, "@%s*(%d+)")
			table.insert(out, {
				id = stat .. (if pct == "%" then "%" else ""),
				stat = stat,
				amt = tonumber(amt) or 0,
				pct = pct == "%",
				max = tonumber(maxN) or 1,
				level = tonumber(need) or 1,
			})
		end
	end
	return out
end

function Perks.encodeRanks(ranks: { [string]: number }?): string
	if not ranks then
		return ""
	end
	local bits = {}
	for k, v in ranks do
		table.insert(bits, `{k}={v}`)
	end
	table.sort(bits)
	return table.concat(bits, ";")
end

function Perks.decodeRanks(s: string?): { [string]: number }
	local r: { [string]: number } = {}
	if type(s) ~= "string" or s == "" then
		return r
	end
	for _, part in string.split(s, ";") do
		local k, v = string.match(part, "^(.+)=(%d+)$")
		if k then
			r[k] = tonumber(v) or 0
		end
	end
	return r
end

-- Web filters on m.c.mana / m.c.ink (class pools). Knight/mage/cleric/ranger have mana; mage has ink.
local HAS_MANA: { [string]: boolean } = { knight = true, mage = true, cleric = true, ranger = true }
local HAS_INK: { [string]: boolean } = { mage = true }

function Perks.general(m: any?): { Skill }
	local out = {}
	local cid = if m then (m.cid or Gear.classOf(m)) else nil
	local mana = if not m then 1 elseif (m.maxMana or 0) > 0 then m.maxMana elseif cid and HAS_MANA[cid] then 1 else 0
	local ink = if not m then 1 elseif (m.ink or m.maxInk or 0) > 0 then (m.ink or m.maxInk) elseif cid and HAS_INK[cid] then 1 else 0
	for _, sk in Perks.parseSkills(tostring((Numbers.levels :: any).generalSkills or "")) do
		if sk.stat == "mana" and mana <= 0 then
			continue
		end
		if sk.stat == "ink" and ink <= 0 then
			continue
		end
		local row = table.clone(sk)
		row.id = "gen_" .. sk.id
		table.insert(out, row)
	end
	return out
end

function Perks.classOf(cid: string): { ClassPerk }
	local list = (Numbers.levels :: any).classPerks
	local row = if list then list[cid] else nil
	return if type(row) == "table" then row else {}
end

function Perks.section(id: string): { title: string, desc: string }
	local s = ((Numbers.levels :: any).perkSections or {})[id] or {}
	return { title = s.title or id, desc = s.desc or "" }
end

function Perks.traitKey(id: string): string
	return "trait:" .. id
end

function Perks.overchannelHp(): number
	local n = (Numbers.levels :: any).overchannelHpPerMana
	return if type(n) == "number" then n else 2
end

function Perks.skillLabel(sk: Skill): string
	if sk.stat == "overchannel" then
		-- Web js/07-combat.js skillLabel: OVERCHANNEL: N HP PER MISSING MANA
		return "OVERCHANNEL: " .. tostring(Perks.overchannelHp()) .. " HP PER MISSING MANA"
	end
	local name = (SKILL_NAME[sk.stat] or sk.stat):upper()
	-- Web skillLabel uses shown(sk.amt) for hp (Waves HEALTH +35,000). Rank amounts stay stored.
	return name .. "  +" .. tostring(sk.amt) .. (if sk.pct then "%" else "") .. " per rank"
end

-- Stored rank blurb. Web skillDesc multiplies pct amt by 100 (`+1000% manaRegen`).
function Perks.skillDesc(sk: Skill): string
	if sk.pct then
		return "+" .. tostring(sk.amt) .. "% " .. sk.stat
	end
	return "+" .. tostring(sk.amt) .. " " .. sk.stat
end

function Perks.entryState(m: any, sk: Skill, perk: ClassPerk?): { state: string, why: string }
	local key = if perk then Perks.traitKey(perk.id) else sk.id
	local r = (m.ranks and m.ranks[key]) or 0
	local need = if perk then (perk.level or 1) else (sk.level or 1)
	if r >= sk.max then
		return { state = "maxed", why = "Fully ranked" }
	end
	if (m.level or 1) < need then
		return { state = "locked", why = "Requires level " .. tostring(need) }
	end
	if (m.points or 0) <= 0 then
		return { state = "locked", why = "No perk points left" }
	end
	return { state = "available", why = "Costs 1 perk point" }
end

function Perks.nodeState(m: any, unlocked: boolean, owned: boolean, nodeLevel: number, soon: boolean?, empty: boolean?): { state: string, why: string }
	if soon then
		return { state = "locked", why = "Coming in a future update" }
	end
	if empty then
		return { state = "locked", why = "Not ready yet" }
	end
	if owned then
		return { state = "owned", why = "Learned" }
	end
	if (m.level or 1) < (nodeLevel or 1) then
		return { state = "locked", why = "Requires level " .. tostring(nodeLevel or 1) }
	end
	if not unlocked then
		return { state = "locked", why = "Unlock the previous node on this path" }
	end
	if (m.pathPts or 0) <= 0 then
		return { state = "locked", why = "No path points left" }
	end
	return { state = "available", why = "Costs 1 path point to learn" }
end

local function applyClass(m: any, pk: ClassPerk)
	m.stats = m.stats or {}
	local amt = pk.amt or 0
	if pk.mul then
		m.stats[pk.mul] = (m.stats[pk.mul] or 0) + amt
		m.mul = m.mul or {}
		m.mul[pk.mul] = (m.mul[pk.mul] or 0) + amt
	elseif pk.add then
		local v = if pk.add == "wrongGuard" then amt / 100 else amt
		m.stats[pk.add] = (m.stats[pk.add] or 0) + v
		m.add = m.add or {}
		m.add[pk.add] = (m.add[pk.add] or 0) + v
	end
end

local function applyGeneral(m: any, sk: Skill)
	m.stats = m.stats or {}
	if sk.stat == "manaCost" then
		-- stats.manaCost is what a spell's price is multiplied by, so a reduction comes off it
		m.mul = m.mul or {}
		m.mul.manaCost = (m.mul.manaCost or 0) + sk.amt / 100
		m.stats.manaCost = (m.stats.manaCost or 1) - sk.amt / 100
	elseif sk.pct then
		m.mul = m.mul or {}
		m.mul[sk.stat] = (m.mul[sk.stat] or 0) + sk.amt / 100
		m.stats[sk.stat] = (m.stats[sk.stat] or 0) + sk.amt / 100
	elseif sk.stat == "hp" then
		m.maxHp = (m.maxHp or 0) + sk.amt
		m.hp = (m.hp or 0) + sk.amt
	elseif sk.stat == "stamina" then
		m.maxStamina = (m.maxStamina or 0) + sk.amt
		m.stamina = (m.stamina or 0) + sk.amt
	elseif sk.stat == "mana" then
		m.maxMana = (m.maxMana or 0) + sk.amt
		m.mana = (m.mana or 0) + sk.amt
	else
		m.stats[sk.stat] = (m.stats[sk.stat] or 0) + sk.amt
	end
end

function Perks.buyClass(m: any, pk: ClassPerk): boolean
	m.ranks = m.ranks or {}
	local key = Perks.traitKey(pk.id)
	local r = m.ranks[key] or 0
	if (m.points or 0) <= 0 or r >= pk.max or (m.level or 1) < (pk.level or 1) then
		return false
	end
	m.points -= 1
	m.ranks[key] = r + 1
	applyClass(m, pk)
	return true
end

function Perks.buyGeneral(m: any, sk: Skill): boolean
	m.ranks = m.ranks or {}
	local r = m.ranks[sk.id] or 0
	if (m.points or 0) <= 0 or r >= sk.max or (m.level or 1) < (sk.level or 1) then
		return false
	end
	m.points -= 1
	m.ranks[sk.id] = r + 1
	applyGeneral(m, sk)
	return true
end

-- Perk points a player has left at this level: one for every level that is not a path level, less the ranks bought.
function Perks.unspent(m: any, level: number): number
	local tally = { points = 0, pathPts = 0 }
	Perks.grant(tally, 1, level)
	for key, r in m.ranks or {} do
		if string.sub(key, 1, 6) == "trait:" or string.sub(key, 1, 4) == "gen_" then
			tally.points -= r
		end
	end
	return math.max(0, tally.points)
end

-- What the general board's health, stamina and mana ranks add to the level's own maximum.
function Perks.flat(m: any, stat: string): number
	local r = (m.ranks and m.ranks["gen_" .. stat]) or 0
	if r > 0 then
		for _, sk in Perks.parseSkills(tostring((Numbers.levels :: any).generalSkills or "")) do
			if sk.id == stat then
				return sk.amt * r
			end
		end
	end
	return 0
end

-- Put the bought ranks back on a level row of stats. `m.stats` must be the member's own copy;
-- health, stamina and mana maximums are added by the caller (Perks.flat).
function Perks.reapply(m: any, cid: string)
	local ranks = m.ranks or {}
	m.mul, m.add = {}, {}
	for _, pk in Perks.classOf(cid) do
		for _ = 1, ranks[Perks.traitKey(pk.id)] or 0 do
			applyClass(m, pk)
		end
	end
	for _, sk in Perks.parseSkills(tostring((Numbers.levels :: any).generalSkills or "")) do
		if sk.stat ~= "hp" and sk.stat ~= "stamina" and sk.stat ~= "mana" then
			for _ = 1, ranks["gen_" .. sk.id] or 0 do
				applyGeneral(m, sk)
			end
		end
	end
end

-- A bought class perk's number (web traitAdd), 0 without it.
function Perks.trait(m: any, key: string): number
	return (m.add and m.add[key]) or 0
end

-- A general board skill's total, as it sits on the member's stats.
function Perks.stat(m: any, key: string): number
	return (m.stats and m.stats[key]) or 0
end

local function idle(m: any): boolean
	return (m.idleT or 99) > ((Numbers.levels :: any).focusedRegenDelay or 3)
end

-- Mana regen multiplier: clothing and skills, plus Focused regen after a while without casting.
function Perks.regen(m: any): number
	return m.stats.manaRegen + (if idle(m) then Perks.stat(m, "manaIdle") else 0)
end

-- Web canPayMana: Overchannel pays what mana is missing in health, if that leaves the caster standing.
function Perks.canPay(m: any, cost: number): boolean
	if m.mana >= cost then
		return true
	end
	return Perks.stat(m, "overchannel") > 0 and m.hp > math.ceil((cost - m.mana) * Perks.overchannelHp()) + 1
end

-- A cast was made: Still Mind primes the next hit if the caster had waited.
function Perks.cast(m: any)
	if Perks.trait(m, "idleCastDmg") > 0 and idle(m) then
		m.idleCast = true
	end
	m.idleT = 0
end

function Perks.pay(m: any, cost: number): boolean
	if not Perks.canPay(m, cost) then
		return false
	end
	Perks.cast(m)
	if m.mana >= cost then
		m.mana -= cost
	else
		m.hp -= math.ceil((cost - m.mana) * Perks.overchannelHp())
		m.mana = 0
	end
	return true
end

-- Triage: healing someone badly hurt costs less. Returns what the price is multiplied by.
function Perks.triage(m: any, patient: any): number
	local cut = Perks.trait(m, "lowHealMana")
	if cut <= 0 or patient.maxHp <= 0 or patient.hp / patient.maxHp > ((Numbers.levels :: any).traitTriageHp or 0.4) then
		return 1
	end
	return 1 - math.min(0.5, cut)
end

function Perks.buy(m: any, id: any): boolean
	if type(id) ~= "string" then
		return false
	end
	if string.sub(id, 1, 6) == "trait:" then
		local cid = Gear.classOf(m)
		for _, pk in Perks.classOf(cid) do
			if Perks.traitKey(pk.id) == id then
				return Perks.buyClass(m, pk)
			end
		end
		return false
	end
	for _, sk in Perks.general(m) do
		if sk.id == id then
			return Perks.buyGeneral(m, sk)
		end
	end
	return false
end

return Perks
