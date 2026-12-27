--!strict
-- Weapons from the gamble chest (js/03-party.js, js/54-wavekit.js). Scaling is vs the class start weapon the web export baked in.
local Numbers = require("./data/Numbers")

local Items = Numbers.loot.items
local Starts = Numbers.loot.start

local Gear = {}

function Gear.classOf(m: { mind: any? }): string
	return if m.mind then m.mind.class else "knight"
end

function Gear.defaultWeapon(m: { mind: any? }): string
	local class = Gear.classOf(m)
	return Starts[class] or Numbers.loot.weapons[class][1].id
end

function Gear.item(id: string): {
	name: string,
	type: string,
	tier: number,
	damage: number,
	speed: number,
	staminaCost: number?,
	weaponClass: string?,
}?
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

function Gear.damageScale(m: { weapon: string?, mind: any? }): number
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
	return if cur and cur.staminaCost then cur.staminaCost elseif m.kit then m.kit.swingCost else Numbers.knight.swingCost
end

function Gear.tier(m: { weapon: string?, mind: any? }): number
	local it = Gear.item(Gear.weaponOf(m))
	return if it then it.tier else 0
end

function Gear.busy(m: { swing: { n: number }, stun: number, down: number }): boolean
	return m.swing.n > 0 or m.stun > 0 or m.down > 0
end

function Gear.canWield(m: { mind: any? }, id: string): boolean
	local it = Gear.item(id)
	if not it or it.type ~= "weapon" then
		return false
	end
	local need = it.weaponClass or Gear.classOf(m)
	return need == Gear.classOf(m)
end

export type Member = {
	weapon: string?,
	stash: { string },
	mind: any?,
	swing: { n: number },
	stun: number,
	down: number,
	dead: boolean,
}

local function stash(m: Member, id: string, news: { { any } })
	table.insert(m.stash, id)
	table.insert(news, { "stash", m.id, id, Gear.displayName(id) })
end

-- Companion: take a better weapon when idle (js/54-wavekit.js gamblePays).
function Gear.awardCompanion(m: Member, id: string, news: { { any } }): boolean
	local it = Gear.item(id)
	if not it or it.type ~= "weapon" or not m.mind then
		return false
	end
	if not Gear.canWield(m, id) then
		return false
	end
	local now = Gear.item(Gear.weaponOf(m))
	if Gear.busy(m) or (now and it.tier <= now.tier) then
		return false
	end
	m.weapon = id
	table.insert(news, { "equip", m.id, id, it.name })
	table.insert(news, { "equipSay", m.id, it.name })
	return true
end

-- Human player: equip only if wieldable and strictly better; otherwise pack or drop (stash).
function Gear.givePlayerWeapon(m: Member, id: string, news: { { any } }): boolean
	if m.mind then
		return false
	end
	local it = Gear.item(id)
	if not it or it.type ~= "weapon" then
		return false
	end
	if not Gear.canWield(m, id) then
		stash(m, id, news)
		return true
	end
	local now = Gear.item(Gear.weaponOf(m))
	if now and it.tier <= now.tier then
		stash(m, id, news)
		return true
	end
	m.weapon = id
	table.insert(news, { "equip", m.id, id, it.name })
	return true
end

function Gear.chestPayout(buyer: Member, mate: Member?, id: string, news: { { any } })
	if mate and Gear.awardCompanion(mate, id, news) then
		return
	end
	if Gear.givePlayerWeapon(buyer, id, news) then
		return
	end
end

return Gear