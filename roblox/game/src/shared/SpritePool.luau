--!strict
-- CLI-testable picture pool. Same owner + cell rules Panels uses on live Parts.
-- Visible slots always carry owner kind + sheet/cell. give() parks first so a
-- recycled zombie cannot keep its UV on a tree.
local SpriteKind = require("./SpriteKind")

export type Slot = {
	id: number,
	pic: string,
	owner: string,
	ownerId: string,
	visible: boolean,
	x: number,
	y: number,
}

export type Pool = {
	spare: { Slot },
	live: { Slot },
	nextId: number,
	legacy: boolean,
}

local SpritePool = {}

function SpritePool.new(legacy: boolean?): Pool
	return { spare = {}, live = {}, nextId = 1, legacy = legacy == true }
end

function SpritePool.take(pool: Pool, owner: string?, ownerId: string?): Slot
	local used = table.remove(pool.spare)
	if used then
		used.owner = owner or ""
		used.ownerId = ownerId or ""
		-- Recycled slot keeps leftover pic until show/park. The live path parks
		-- on give(); legacy mode leaves the previous cell so tests can count swaps.
		if not pool.legacy then
			used.pic = ""
			used.visible = false
		end
		table.insert(pool.live, used)
		return used
	end
	local slot: Slot = {
		id = pool.nextId,
		pic = "",
		owner = owner or "",
		ownerId = ownerId or "",
		visible = false,
		x = 0,
		y = 0,
	}
	pool.nextId += 1
	table.insert(pool.live, slot)
	return slot
end

function SpritePool.park(slot: Slot)
	slot.visible = false
	slot.pic = ""
	slot.x = 0
	slot.y = 0
end

local function dropLive(pool: Pool, slot: Slot)
	for i, s in pool.live do
		if s == slot then
			table.remove(pool.live, i)
			return
		end
	end
end

function SpritePool.give(pool: Pool, slot: Slot)
	if not pool.legacy then
		SpritePool.park(slot)
		slot.owner = ""
		slot.ownerId = ""
	else
		-- Old Panels.give moved the part away but left name/UV.
		slot.visible = true
	end
	dropLive(pool, slot)
	table.insert(pool.spare, slot)
end

function SpritePool.show(slot: Slot, owner: string?, ownerId: string?, pic: string, x: number?, y: number?): (boolean, string?)
	local who = owner or slot.owner
	if who ~= nil and who ~= "" then
		slot.owner = who
	end
	if ownerId ~= nil and ownerId ~= "" then
		slot.ownerId = ownerId
	end
	local name = pic
	if name == nil or name == "" then
		if slot.owner == "smear" then
			slot.pic = ""
			slot.visible = true
			slot.x = x or slot.x
			slot.y = y or slot.y
			return true, nil
		end
		-- Missing picture: live path parks. Legacy stamped idle_0 (knight film
		-- on trees / forts / props — outfits on the ground).
		SpritePool.park(slot)
		return false, "missing pic"
	end
	local err = SpriteKind.swap(slot.owner, name)
	if err then
		SpritePool.park(slot)
		return false, err
	end
	slot.pic = name
	slot.visible = true
	slot.x = x or slot.x
	slot.y = y or slot.y
	return true, nil
end

-- Old Panels.show: missing name became idle_0 (except trees, which returned
-- without parking, so a recycled zombie cell stayed bound).
function SpritePool.legacyShow(slot: Slot, owner: string?, pic: string, x: number?, y: number?, pics: { [string]: boolean }?): (boolean, string?)
	local who = owner or slot.owner
	if who ~= nil and who ~= "" then
		slot.owner = who
	end
	local name = pic
	local have = pics
	if name == nil or name == "" or (have and not have[name]) then
		if who == "tree" then
			-- Early return: leftover pic stays, part not moved. If leftover was
			-- a zombie and something else later uses the same CFrame... Studio
			-- still showed the old decal when flush lagged. Treat leftover as visible.
			if slot.pic ~= "" then
				slot.visible = true
				slot.x = x or slot.x
				slot.y = y or slot.y
				return true, SpriteKind.swap(who, slot.pic)
			end
			return false, "missing tree"
		end
		name = "idle_0"
	end
	slot.pic = name
	slot.visible = true
	slot.x = x or slot.x
	slot.y = y or slot.y
	return true, SpriteKind.swap(slot.owner, name)
end

function SpritePool.visible(pool: Pool): { Slot }
	local out: { Slot } = {}
	for _, s in pool.live do
		if s.visible then
			table.insert(out, s)
		end
	end
	-- Legacy give() left spare slots visible with a stale owner.
	if pool.legacy then
		for _, s in pool.spare do
			if s.visible and s.pic ~= "" then
				table.insert(out, s)
			end
		end
	end
	return out
end

export type Swap = { id: number, owner: string, pic: string, why: string }

function SpritePool.swaps(pool: Pool): { Swap }
	local out: { Swap } = {}
	for _, s in SpritePool.visible(pool) do
		if s.owner == "" then
			table.insert(out, { id = s.id, owner = s.owner, pic = s.pic, why = `visible with stale empty owner pic={s.pic}` })
		else
			local err = SpriteKind.swap(s.owner, s.pic)
			if err then
				table.insert(out, { id = s.id, owner = s.owner, pic = s.pic, why = err })
			end
		end
	end
	return out
end

function SpritePool.assertClean(pool: Pool, label: string)
	local bad = SpritePool.swaps(pool)
	if #bad == 0 then
		return
	end
	local lines = { `{label}: {#bad} sprite-identity swap(s)` }
	for _, s in bad do
		table.insert(lines, `  #{s.id} {s.why}`)
	end
	error(table.concat(lines, "\n"))
end

return SpritePool
