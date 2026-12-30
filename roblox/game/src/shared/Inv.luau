--!strict
-- Web js/03-party.js inventory: 7×7 grid, rotatable items, eq slots, armor from eq.body.
local Numbers = require("./data/Numbers")
local Gear = require("./Gear")

local Inv = {}

Inv.WIDTH = 7
Inv.HEIGHT = 7

export type Entry = { id: string, x: number, y: number, rot: number }
export type Held = { id: string, rot: number }
export type Eq = { weapon: string?, secondary: string?, offhand: string?, body: string? }
export type Bag = {
	inv: { Entry },
	eq: Eq,
	gw: number,
	gh: number,
	held: Held?,
	weapon: string?,
	pack: { string },
	packTurn: number,
	hp: number,
	maxHp: number,
	infection: number,
	bandages: number,
	potions: number,
	stats: { armor: number, crouchArmor: number? },
	crouch: boolean,
	tunes: any,
	mind: any?,
}

local ExtraItems = ((require("./data/Classes") :: any).items or {}) :: { [string]: any }

function Inv.item(id: string): any?
	return (Numbers.loot.items :: any)[id] or ExtraItems[id] or Gear.item(id)
end

function Inv.dims(id: string, rot: number): (number, number)
	local it = Inv.item(id)
	local w = if it and type(it.w) == "number" then it.w else 1
	local h = if it and type(it.h) == "number" then it.h else 1
	if rot ~= 0 then
		return h, w
	end
	return w, h
end

function Inv.ensure(m: Bag)
	m.gw = m.gw or Inv.WIDTH
	m.gh = m.gh or Inv.HEIGHT
	if m.inv == nil then
		m.inv = {}
	end
	if m.eq == nil then
		m.eq = { weapon = m.weapon, secondary = nil, offhand = nil, body = nil }
	end
	if m.eq.weapon == nil and m.weapon then
		m.eq.weapon = m.weapon
	end
	if #m.inv == 0 and m.pack and #m.pack > 0 then
		local leftover: { string } = {}
		for _, id in m.pack do
			if not Inv.autoPlace(m, id) then
				table.insert(leftover, id)
			end
		end
		m.pack = leftover
		Inv.syncPack(m)
	end
end

function Inv.fits(m: Bag, id: string, rot: number, x: number, y: number, skip: Entry?): boolean
	local w, h = Inv.dims(id, rot)
	if x < 0 or y < 0 or x + w > m.gw or y + h > m.gh then
		return false
	end
	for _, e in m.inv do
		if e ~= skip then
			local ew, eh = Inv.dims(e.id, e.rot)
			if x < e.x + ew and x + w > e.x and y < e.y + eh and y + h > e.y then
				return false
			end
		end
	end
	return true
end

function Inv.autoPlace(m: Bag, id: string): boolean
	Inv.ensure(m)
	for _, rot in { 0, 1 } do
		for y = 0, m.gh - 1 do
			for x = 0, m.gw - 1 do
				if Inv.fits(m, id, rot, x, y) then
					table.insert(m.inv, { id = id, x = x, y = y, rot = rot })
					Inv.syncPack(m)
					return true
				end
			end
		end
	end
	return false
end

function Inv.syncPack(m: Bag)
	table.clear(m.pack)
	for _, e in m.inv do
		table.insert(m.pack, e.id)
	end
	if m.eq and m.eq.weapon then
		m.weapon = m.eq.weapon
	end
end

function Inv.at(m: Bag, x: number, y: number): Entry?
	for _, e in m.inv do
		local w, h = Inv.dims(e.id, e.rot)
		if x >= e.x and x < e.x + w and y >= e.y and y < e.y + h then
			return e
		end
	end
	return nil
end

function Inv.take(m: Bag, entry: Entry)
	local i = table.find(m.inv, entry)
	if i then
		table.remove(m.inv, i)
	end
	Inv.syncPack(m)
end

function Inv.slotFor(it: any): string?
	if not it then
		return nil
	end
	if it.type == "weapon" then
		return "weapon"
	elseif it.type == "light" then
		return "offhand"
	elseif it.type == "armor" then
		return "body"
	end
	return nil
end

function Inv.equipFromGrid(m: Bag, entry: Entry, slotWant: string?): boolean
	local it = Inv.item(entry.id)
	local slot = slotWant or Inv.slotFor(it)
	if not slot then
		return false
	end
	if slot == "secondary" and (not it or it.type ~= "weapon") then
		return false
	end
	local old = m.eq[slot]
	Inv.take(m, entry)
	if old and not Inv.autoPlace(m, old) then
		table.insert(m.inv, entry)
		Inv.syncPack(m)
		return false
	end
	m.eq[slot] = entry.id
	if slot == "weapon" then
		m.weapon = entry.id
	end
	Inv.syncPack(m)
	return true
end

function Inv.useItem(m: Bag, entry: Entry): boolean
	local it = Inv.item(entry.id)
	if not it then
		return false
	end
	if it.type == "consumable" then
		local heal = it.heal or 0
		if m.hp >= m.maxHp and not (m.infection > 0) then
			return false
		end
		m.hp = math.min(m.maxHp, m.hp + heal)
		if m.infection > 0 then
			-- data/defaults.json waves.infection.itemPush (js/03-party.js useItem).
			local push = (((Numbers :: any).waves and Numbers.waves.infection and Numbers.waves.infection.itemPush) or 0.1) :: number
			m.infection = math.max(0, m.infection - push)
		end
		if entry.id == "bandage" then
			m.bandages = math.max(0, (m.bandages or 0) - 1)
		elseif entry.id == "health_potion" then
			m.potions = math.max(0, (m.potions or 0) - 1)
			if m.mind then
				m.mind.potions = math.max(0, (m.mind.potions or 0) - 1)
			end
		end
		Inv.take(m, entry)
		return true
	end
	return Inv.equipFromGrid(m, entry)
end

-- js/03-party.js quickUse: first inv entry with this id.
function Inv.quickUse(m: Bag, id: string): boolean
	Inv.ensure(m)
	for _, e in m.inv do
		if e.id == id then
			return Inv.useItem(m, e)
		end
	end
	return false
end

function Inv.countId(m: Bag, id: string): number
	local n = 0
	for _, e in m.inv do
		if e.id == id then
			n += 1
		end
	end
	return n
end

-- js/03-party.js startingItems → autoPlace for bandage / health_potion.
function Inv.stockConsumables(m: Bag)
	Inv.ensure(m)
	for _ = 1, (m.bandages or 0) - Inv.countId(m, "bandage") do
		if not Inv.autoPlace(m, "bandage") then
			break
		end
	end
	for _ = 1, (m.potions or 0) - Inv.countId(m, "health_potion") do
		if not Inv.autoPlace(m, "health_potion") then
			break
		end
	end
end

function Inv.armor(m: Bag): number
	local body = 0
	local it: any = nil
	if m.eq and m.eq.body then
		it = Inv.item(m.eq.body)
		if it and type(it.armor) == "number" then
			body = it.armor
		end
	end
	local fromStats = m.stats.armor or 0
	-- Web: bodyBonus.armor + skill mul.armor. Knight.armor was the old baked T1 kit.
	if it and it.type == "armor" and type(it.armorClass) == "string" then
		local baked = ((Numbers :: any).knight and Numbers.knight.armor) or 0.25
		fromStats = math.max(0, fromStats - baked)
	end
	local crouch = if m.crouch then (m.stats.crouchArmor or 0) else 0
	return math.min(0.9, body + fromStats + crouch)
end

function Inv.pickCell(m: Bag, x: number, y: number): boolean
	Inv.ensure(m)
	if m.held then
		local w, h = Inv.dims(m.held.id, m.held.rot)
		local cx = math.floor(x - (w - 1) / 2)
		local cy = math.floor(y - (h - 1) / 2)
		if Inv.fits(m, m.held.id, m.held.rot, cx, cy) then
			table.insert(m.inv, { id = m.held.id, x = cx, y = cy, rot = m.held.rot })
			m.held = nil
			Inv.syncPack(m)
			return true
		end
		return false
	end
	local e = Inv.at(m, x, y)
	if not e then
		return false
	end
	m.held = { id = e.id, rot = e.rot }
	Inv.take(m, e)
	return true
end

function Inv.pickSlot(m: Bag, slot: string): boolean
	Inv.ensure(m)
	if m.held then
		local it = Inv.item(m.held.id)
		local want = Inv.slotFor(it)
		if slot ~= want and not (slot == "secondary" and it and it.type == "weapon") then
			return false
		end
		local old = m.eq[slot]
		m.eq[slot] = m.held.id
		if slot == "weapon" then
			m.weapon = m.held.id
		end
		m.held = if old then { id = old, rot = 0 } else nil
		Inv.syncPack(m)
		return true
	end
	local id = m.eq[slot]
	if not id then
		return false
	end
	m.held = { id = id, rot = 0 }
	m.eq[slot] = nil
	if slot == "weapon" then
		m.weapon = m.eq.secondary or m.weapon
	end
	Inv.syncPack(m)
	return true
end

function Inv.rotateHeld(m: Bag)
	if m.held then
		m.held.rot = if m.held.rot == 0 then 1 else 0
	end
end

function Inv.swapWeapon(m: Bag, want: number?): boolean
	Inv.ensure(m)
	local wieldable: { Entry } = {}
	for _, e in m.inv do
		if Gear.canWield(m, e.id) then
			table.insert(wieldable, e)
		end
	end
	if #wieldable == 0 then
		return false
	end
	local at = m.packTurn or 0
	if type(want) == "number" and want >= 1 and want <= #wieldable then
		at = want // 1
	else
		at = (at % #wieldable) + 1
	end
	m.packTurn = at
	local pick = wieldable[at]
	local out = m.eq.weapon or m.weapon
	Inv.take(m, pick)
	if out and out ~= pick.id and not Inv.autoPlace(m, out) then
		table.insert(m.inv, pick)
		Inv.syncPack(m)
		return false
	end
	m.eq.weapon = pick.id
	m.weapon = pick.id
	Inv.syncPack(m)
	return true
end

function Inv.close(m: Bag)
	if m.held then
		if not Inv.autoPlace(m, m.held.id) then
			local s = Inv.slotFor(Inv.item(m.held.id))
			if s and not m.eq[s] then
				m.eq[s] = m.held.id
				if s == "weapon" then
					m.weapon = m.held.id
				end
			elseif s == "weapon" and not m.eq.secondary then
				m.eq.secondary = m.held.id
			end
		end
		m.held = nil
		Inv.syncPack(m)
	end
end

function Inv.snapshot(m: Bag): {
	primary: string?,
	secondary: string?,
	torch: boolean,
	body: string?,
	held: Held?,
	cells: { { id: string, x: number, y: number, rot: number, w: number, h: number } },
}
	Inv.ensure(m)
	local cells = {}
	for _, e in m.inv do
		local w, h = Inv.dims(e.id, e.rot)
		table.insert(cells, { id = e.id, x = e.x, y = e.y, rot = e.rot, w = w, h = h })
	end
	return {
		primary = m.eq.weapon,
		secondary = m.eq.secondary,
		torch = m.eq.offhand ~= nil,
		body = m.eq.body,
		held = m.held,
		cells = cells,
	}
end

return Inv
