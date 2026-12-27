--!strict
-- Fortifications in zombie waves (js/06-build.js).
local Field = require("./Field")
local Numbers = require("./data/Numbers")

export type Piece = {
	kind: string,
	mat: string,
	x: number,
	y: number,
	hp: number,
	maxHp: number,
	built: boolean,
	effort: number,
	effortMax: number,
}

local B = (Numbers :: any).build
local Fort = { pieces = {} :: { Piece } }

local function tile(x: number, y: number): number
	return math.floor(y) * Field.size + math.floor(x)
end

function Fort.blocks(tx: number, ty: number): boolean
	if tx < 0 or ty < 0 or tx >= Field.size or ty >= Field.size then
		return false
	end
	for _, f in Fort.pieces do
		if f.built and B[f.kind] and (B[f.kind] :: any).stands ~= false then
			if math.floor(f.x) == tx and math.floor(f.y) == ty then
				return true
			end
		end
	end
	return false
end

function Fort.missingHp(): number
	local lost = 0
	for _, f in Fort.pieces do
		if f.built then
			lost += f.maxHp - f.hp
		end
	end
	return lost
end

function Fort.repair(amount: number): number
	local left = amount
	for _, f in Fort.pieces do
		if left <= 0 or not f.built then
			continue
		end
		local need = f.maxHp - f.hp
		if need <= 0 then
			continue
		end
		local patch = math.min(need, left)
		f.hp += patch
		left -= patch
	end
	return amount - left
end

local function grade(level: number): number
	return 1 + (level - 1) * ((Numbers.waves :: any).fortPerLevel or 0.09)
end

function Fort.place(kind: string, x: number, y: number, mat: string, level: number): Piece?
	local d = B[kind]
	if not d then
		return nil
	end
	local tx, ty = math.floor(x), math.floor(y)
	if tx < 0 or ty < 0 or tx >= Field.size or ty >= Field.size then
		return nil
	end
	if Field.solid(tx + 0.5, ty + 0.5) or Fort.blocks(tx, ty) then
		return nil
	end
	local hp = (d.hp or d.woodHp or 100) * grade(level)
	local effortMax = d.buildSeconds or B.effortSeconds or 2
	local f: Piece = {
		kind = kind,
		mat = mat,
		x = tx + 0.5,
		y = ty + 0.5,
		hp = hp,
		maxHp = hp,
		built = false,
		effort = 0,
		effortMax = effortMax,
	}
	table.insert(Fort.pieces, f)
	return f
end

function Fort.work(who: { x: number, y: number, level: number }, dt: number): boolean
	local changed = false
	for _, f in Fort.pieces do
		if f.built then
			continue
		end
		local dx, dy = f.x - who.x, f.y - who.y
		if dx * dx + dy * dy > 2.5 then
			continue
		end
		f.effort = math.min(f.effortMax, f.effort + dt)
		if f.effort >= f.effortMax then
			f.built = true
			changed = true
		end
	end
	return changed
end

function Fort.cost(kind: string, mat: string): (number, number)
	local d = B[kind]
	if not d then
		return 0, 0
	end
	if mat == "iron" and d.iron then
		return 0, d.iron
	end
	return d.wood or 0, d.iron or 0
end

function Fort.damageAt(tx: number, ty: number, amount: number)
	for _, f in Fort.pieces do
		if math.floor(f.x) == tx and math.floor(f.y) == ty and f.built then
			f.hp = math.max(0, f.hp - amount)
		end
	end
end

return Fort