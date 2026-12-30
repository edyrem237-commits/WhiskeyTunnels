--!strict
-- Weapons from the gamble chest (js/03-party.js, js/54-wavekit.js). Scaling is vs the class start weapon the web export baked in.
local Numbers = require("./data/Numbers")
local Classes = require("./data/Classes")

local Items = Numbers.loot.items
local Starts = Numbers.loot.start
local ExtraItems = (Classes :: any).items or {}
local ExtraStart = (Classes :: any).start or {}
local ExtraWeapons = (Classes :: any).weapons or {}

-- Classes.luau ExtraItems omit twoHanded; web defaults.json always flags these shapes.
local SHAPE_TWO: { [string]: boolean } = { bow = true, crossbow = true, musket = true, staff = true }
for _, it in ExtraItems :: any do
	if type(it) == "table" and it.twoHanded == nil and type(it.shape) == "string" and SHAPE_TWO[it.shape] then
		it.twoHanded = true
	end
end

local MenuParty = require("./MenuParty")

local Gear = {}

function Gear.classOf(m: { mind: any?, subclass: string? }): string
	if m.mind then
		return m.mind.class
	end
	local sub = m.subclass
	if type(sub) == "string" and sub ~= "" then
		return MenuParty.parentOf(sub)
	end
	return "knight"
end

-- Web startingItems / subclassProfile: carpenter axe, bowman crossbow, not the parent class start.
local SUB_START: { [string]: string } = {
	carpenter = "one_handed_axe",
	bowman = "crossbow",
	musketeer = "musket",
	mage_musketeer = "musket",
	nun = "tome",
	glyph_engineer = "eng_hammer",
}

function Gear.defaultWeapon(m: { mind: any?, subclass: string? }): string
	local sub = m.subclass
	if type(sub) == "string" and SUB_START[sub] then
		return SUB_START[sub]
	end
	local class = Gear.classOf(m)
	if Starts[class] then
		return Starts[class]
	end
	if ExtraStart[class] then
		return ExtraStart[class]
	end
	local list = Numbers.loot.weapons[class] or ExtraWeapons[class]
	return if list and list[1] then list[1].id else "iron_sword"
end

function Gear.item(id: string): {
	name: string,
	type: string,
	tier: number,
	damage: number,
	speed: number,
	reach: number?,
	staminaCost: number?,
	shape: string?,
	weaponClass: string?,
	w: number?,
	h: number?,
	armor: number?,
	heal: number?,
	color: string?,
	twoHanded: boolean?,
}?
	return (Items :: any)[id] or ExtraItems[id]
end

-- Web defaults.json: every bow/crossbow/musket/staff is two-handed; blades/axes/maces only when flagged.
function Gear.twoHanded(it: { twoHanded: boolean?, shape: string? }?): boolean
	if not it then
		return false
	end
	if it.twoHanded == true then
		return true
	end
	if it.twoHanded == false then
		return false
	end
	return it.shape ~= nil and SHAPE_TWO[it.shape] == true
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

-- Web startSwing: a.reach starts from the equipped weapon's reach. Combo bake is the class start weapon.
function Gear.reachScale(m: { weapon: string?, mind: any? }): number
	local base = Gear.item(Gear.defaultWeapon(m))
	local cur = Gear.item(Gear.weaponOf(m))
	if not base or not cur or not base.reach or base.reach <= 0 or not cur.reach then
		return 1
	end
	return cur.reach / base.reach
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
	id: number,
	x: number,
	y: number,
	weapon: string?,
	pack: { string },
	packTurn: number,
	mind: any?,
	swing: { n: number },
	stun: number,
	down: number,
	dead: boolean,
}

export type Place = {
	pack: (Member, string) -> boolean,
	drop: (number, number, string) -> (),
}

-- Companion: take a better weapon or outfit when idle (js/54-wavekit.js gamblePays).
function Gear.awardCompanion(m: Member, id: string, news: { { any } }): boolean
	local it = Gear.item(id)
	if not it or not m.mind then
		return false
	end
	if it.type == "armor" then
		local now = if (m :: any).eq then Gear.item((m :: any).eq.body) else nil
		if Gear.busy(m) or (now and it.tier <= now.tier) then
			return false
		end
		if (m :: any).eq then
			(m :: any).eq.body = id
		end
		table.insert(news, { "equip", m.id, id, it.name })
		table.insert(news, { "equipSay", m.id, it.name })
		return true
	end
	if it.type ~= "weapon" then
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

-- Human: equip when wieldable and strictly better; else satchel; else drop (js giveOrDrop).
function Gear.receiveWeapon(m: Member, id: string, news: { { any } }, place: Place?, allowDrop: boolean): boolean
	if m.mind then
		return false
	end
	local it = Gear.item(id)
	if not it then
		return false
	end
	if it.type == "armor" then
		local name = it.name
		if place and place.pack(m, id) then
			table.insert(news, { "pack", m.id, id, name })
			return true
		end
		if allowDrop and place then
			place.drop(m.x, m.y, id)
			table.insert(news, { "drop", m.x, m.y, id, name })
			return true
		end
		return false
	end
	if it.type ~= "weapon" then
		return false
	end
	local name = it.name
	if Gear.canWield(m, id) then
		local now = Gear.item(Gear.weaponOf(m))
		if not now or it.tier > now.tier then
			m.weapon = id
			table.insert(news, { "equip", m.id, id, name })
			return true
		end
	end
	if place and place.pack(m, id) then
		table.insert(news, { "pack", m.id, id, name })
		return true
	end
	if allowDrop and place then
		place.drop(m.x, m.y, id)
		table.insert(news, { "drop", m.x, m.y, id, name })
		return true
	end
	return false
end

function Gear.givePlayerWeapon(m: Member, id: string, news: { { any } }, place: Place?): boolean
	return Gear.receiveWeapon(m, id, news, place, place ~= nil)
end

function Gear.chestPayout(buyer: Member, mate: Member?, id: string, news: { { any } }, place: Place?)
	if mate and Gear.awardCompanion(mate, id, news) then
		return
	end
	Gear.givePlayerWeapon(buyer, id, news, place)
end

-- Cycle wieldable satchel weapons; swap with equipped (previous weapon returns to pack).
-- want is a 1-based index into the wieldable list (web satchel click); nil cycles like I.
function Gear.swapFromPack(m: Member, news: { { any } }, want: number?): boolean
	if m.mind then
		return false
	end
	local wieldable: { { at: number, id: string } } = {}
	for i, id in m.pack do
		if Gear.canWield(m, id) then
			table.insert(wieldable, { at = i, id = id })
		end
	end
	if #wieldable == 0 then
		return false
	end
	if type(want) == "number" and want >= 1 and want <= #wieldable then
		m.packTurn = want // 1
	else
		m.packTurn = (m.packTurn % #wieldable) + 1
	end
	local pick = wieldable[m.packTurn]
	for i, id in m.pack do
		if id == pick.id then
			table.remove(m.pack, i)
			break
		end
	end
	local out = Gear.weaponOf(m)
	local outIt = Gear.item(out)
	if outIt and outIt.type == "weapon" and out ~= pick.id then
		table.insert(m.pack, out)
	end
	m.weapon = pick.id
	table.insert(news, { "equip", m.id, pick.id, Gear.displayName(pick.id) })
	return true
end

return Gear