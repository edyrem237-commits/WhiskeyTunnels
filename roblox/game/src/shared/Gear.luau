--!strict
-- Weapons from the gamble chest and supply rewards (js/03-party.js, js/54-wavekit.js).
local Numbers = require("./data/Numbers")

local Items = Numbers.loot.items
local Starts = Numbers.loot.start

local Gear = {}

local function standing(m: { down: number, dead: boolean }): boolean
	return m.down <= 0 and not m.dead
end

function Gear.classOf(m: { mind: any? }): string
	return if m.mind then m.mind.class else "knight"
end

function Gear.defaultWeapon(m: { mind: any? }): string
	local class = Gear.classOf(m)
	return Starts[class] or Numbers.loot.weapons[class][1].id
end

function Gear.item(id: string): { name: string, type: string, tier: number, damage: number, speed: number, staminaCost: number? }?
	return (Items :: any)[id]
end

function Gear.displayName(id: string): string
	local it = Gear.item(id)
	return if it then it.name else id
end

function Gear.weaponOf(m: { weapon: string?, mind: any? }): string
	return m.weapon or Gear.defaultWeapon(m)
end

function Gear.shape(m: { weapon: string?, mind: any? }): string?
	local it = Gear.item(Gear.weaponOf(m))
	return if it then it.shape else nil
end

function Gear.damageScale(m: { weapon: string?, mind: any?, stats: { damage: number } }): number
	local base = Gear.item(Gear.defaultWeapon(m))
	local cur = Gear.item(Gear.weaponOf(m))
	if not base or not cur or base.damage <= 0 then
		return 1
	end
	return cur.damage / base.damage
end

function Gear.hasteScale(m: { weapon: string?, mind: any? }): number
	local base = Gear.item(Gear.defaultWeapon(m))
	local cur = Gear.item(Gear.weaponOf(m))
	if not base or not cur then
		return 1
	end
	return cur.speed / math.max(0.01, base.speed)
end

function Gear.swingCostPoints(m: { weapon: string?, mind: any?, kit: any? }): number
	local cur = Gear.item(Gear.weaponOf(m))
	local points = if cur and cur.staminaCost then cur.staminaCost elseif m.kit then m.kit.swingCost else Numbers.knight.swingCost
	return points
end

function Gear.tier(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it then it.tier else 0
end

function Gear.busy(m: { swing: { n: number }, stun: number, down: number }): boolean
	return m.swing.n > 0 or m.stun > 0 or m.down > 0
end

-- Give a weapon from the chest. Companions take a better one when idle; human players always equip.
function Gear.awardWeapon(m: Member, id: string, news: { { any } }): boolean
	local it = Gear.item(id)
	if not it or it.type ~= "weapon" then
		return false
	end
	if m.mind then
		local nowTier = Gear.tier(m)
		if Gear.busy(m) or nowTier >= it.tier then
			return false
		end
	end
	m.weapon = id
	table.insert(news, { "equip", m.id, id, it.name })
	if m.mind then
		table.insert(news, { "equipSay", m.id, it.name })
	end
	return true
end

export type Member = {
	weapon: string?,
	mind: any?,
	swing: { n: number },
	stun: number,
	down: number,
	dead: boolean,
}

return Gear