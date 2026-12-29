--!strict
-- Gamble chest weapons, by the same pick as the web game (js/24-loot.js).
local Numbers = require("./data/Numbers")

local Data = Numbers.loot
local maxTier = Data.maxTier

local Loot = {}

local function clampTier(t: number): number
	return math.clamp(math.floor(t + 0.5), 1, maxTier)
end

local function ladderShape(class: string, list: { { tier: number, shape: string } }, held: string?): string
	if class ~= "knight" then
		return list[1].shape
	end
	if held then
		for _, w in list do
			if w.shape == held then
				return held
			end
		end
	end
	local best, top = "", 0
	local shares: { [string]: number } = {}
	for _, w in list do
		shares[w.shape] = (shares[w.shape] or 0) + 1
	end
	for shape, n in shares do
		if n > top then
			top, best = n, shape
		end
	end
	return best
end

-- Closest weapon on the ladder to a tier (ties jittered by `rand`).
function Loot.pick(class: string, tier: number, held: string?, rand: number): string?
	local list = Data.weapons[class]
	if not list or #list == 0 then
		return nil
	end
	local shape = ladderShape(class, list, held)
	local best: string? = nil
	local bestD = math.huge
	for _, w in list do
		if w.shape == shape then
			local d = math.abs(w.tier - tier) + rand * 0.5
			if d < bestD then
				bestD, best = d, w.id
			end
		end
	end
	return best
end

function Loot.clampTier(t: number): number
	return clampTier(t)
end

function Loot.armorsByClass(): { [string]: { string } }
	local idx: { [string]: { string } } = {}
	for id, it in Data.items :: any do
		if type(it) == "table" and it.type == "armor" and type(it.tier) == "number" and it.tier > 0 and type(it.armorClass) == "string" then
			local list = idx[it.armorClass]
			if not list then
				list = {}
				idx[it.armorClass] = list
			end
			table.insert(list, id)
		end
	end
	return idx
end

-- Closest clothing on one ladder to a tier (js/24-loot.js pickArmor).
function Loot.pickArmor(class: string, tier: number, rand: number): string?
	local list = Loot.armorsByClass()[class]
	if not list or #list == 0 then
		return nil
	end
	local best: string? = nil
	local bestD = math.huge
	for _, id in list do
		local it = (Data.items :: any)[id]
		local d = math.abs((it.tier or 0) - tier) + rand * 0.5
		if d < bestD then
			bestD, best = d, id
		end
	end
	return best
end

Loot.weapons = Data.weapons

return Loot