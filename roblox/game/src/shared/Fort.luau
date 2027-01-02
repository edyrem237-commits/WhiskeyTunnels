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
	cd: number,
	open: boolean,
	-- Web js/06-build.js `f.by = m`: spike and ballista kills count for the builder.
	by: any?,
}

local B = (Numbers :: any).build
local Fort = { pieces = {} :: { Piece } }

function Fort.blocks(tx: number, ty: number, party: boolean?): boolean
	if tx < 0 or ty < 0 or tx >= Field.size or ty >= Field.size then
		return false
	end
	for _, f in Fort.pieces do
		if f.built and B[f.kind] and (B[f.kind] :: any).stands ~= false then
			if math.floor(f.x) == tx and math.floor(f.y) == ty then
				-- Gates: only the party passes (js/06-build.js blocksParty).
				if party and (f.kind == "gate" or f.kind == "barrier") then
					continue
				end
				return true
			end
		end
	end
	return false
end

-- Extra flow cost of chewing this tile (js/05-physics.js fortPathCost).
function Fort.pathCost(tx: number, ty: number): number
	local f = Fort.at(tx + 0.5, ty + 0.5)
	if not f or not f.built or f.hp <= 0 then
		return 0
	end
	local d = B[f.kind]
	if d and (d :: any).stands == false then
		return 0
	end
	local min = (B :: any).pathCostMin or 6
	local per = (B :: any).pathCostPerHp or 0.115
	return math.max(min, f.hp * per)
end

function Fort.at(x: number, y: number): Piece?
	local tx, ty = math.floor(x), math.floor(y)
	for _, f in Fort.pieces do
		if f.built and math.floor(f.x) == tx and math.floor(f.y) == ty then
			return f
		end
	end
	return nil
end

-- js/06-build.js fortRise: finished platform (1) or steps (0.5).
function Fort.rise(x: number, y: number): number
	local f = Fort.at(x, y)
	if not f then
		return 0
	end
	local d = B[f.kind]
	return if d and type((d :: any).rise) == "number" then (d :: any).rise else 0
end

-- js/06-build.js perched: a finished platform (rise >= riseMin) with z > zMin.
function Fort.perched(m: { x: number, y: number, z: number? }): boolean
	local P = (Numbers :: any).perch
	local zMin = if P then P.zMin else 0.9
	local riseMin = if P then P.riseMin else 1
	return #Fort.pieces > 0 and (m.z or 0) > zMin and Fort.rise(m.x, m.y) >= riseMin
end

-- js/06-build.js fortBase: terrain under the piece (Roblox has no bridge decks here).
function Fort.base(f: Piece): number
	return Field.elev(f.x, f.y)
end

-- js/06-build.js shotOver: over the wall, or fired from a platform right behind it.
function Fort.shotOver(p: { x: number, y: number, z: number?, z0: number?, by: any? }, f: Piece): boolean
	local P = (Numbers :: any).perch
	local over = if P then P.over else 1.3
	local from = if P then P.from else 1.4
	local fromDist = if P then P.fromDist else 2.5
	local base = Fort.base(f)
	if (p.z or 0) > base + over then
		return true
	end
	local z0 = p.z0
	if type(z0) ~= "number" or z0 < base + from then
		return false
	end
	local src = p.by
	if type(src) ~= "table" or type(src.x) ~= "number" then
		return false
	end
	local dx, dy = src.x - f.x, src.y - f.y
	return math.sqrt(dx * dx + dy * dy) < fromDist
end

function Fort.missingHp(): number
	local lost = 0
	for _, f in Fort.pieces do
		if f.built and f.kind ~= "barrier" then
			lost += f.maxHp - f.hp
		end
	end
	return lost
end

function Fort.repair(amount: number): number
	local left = amount
	for _, f in Fort.pieces do
		if left <= 0 or not f.built or f.kind == "barrier" then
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

-- js/54-wavetiers.js fortSkill: 1 + fortPerLevel * (leadLevel - 1).
function Fort.skill(level: number): number
	return 1 + (level - 1) * ((Numbers.waves :: any).fortPerLevel or 0.09)
end

-- data/defaults.json build.*.thickness (the export drops it from Numbers.build).
local THICK: { [string]: number } = {
	wall = 0.36,
	gate = 0.3,
	barricade = 0.4,
	spikes = 1,
	platform = 1,
	steps = 1,
	ballista = 0.9,
	brazier = 0.4,
	piano = 0.7,
}

-- js/06-build.js fortPen: how far a circle sinks into the piece (<= 0: not touching).
function Fort.pen(f: Piece, px: number, py: number, r: number): number
	local d = B[f.kind]
	if d and d.floor then
		local dx = math.max(0, math.abs(px - f.x) - 0.5)
		local dy = math.max(0, math.abs(py - f.y) - 0.5)
		return r - math.sqrt(dx * dx + dy * dy)
	end
	local thick = (if d then (d :: any).thickness else nil) or THICK[f.kind] or 0.36
	local dist = math.sqrt((px - f.x) ^ 2 + (py - f.y) ^ 2)
	return r + thick / 2 - dist
end

-- js/05-physics.js blocked() fort loop: already inside a piece, only a step that gets out is free.
function Fort.blocksBody(x: number, y: number, r: number, ox: number, oy: number, party: boolean, z: number): boolean
	if #Fort.pieces == 0 then
		return false
	end
	-- A Divine Barrier's pieces stand half a tile apart, two to a tile and off its middle, so each is tried for itself.
	if not party then
		for _, f in Fort.pieces do
			if f.kind ~= "barrier" or not f.built then
				continue
			end
			local pn = Fort.pen(f, x, y, r)
			if pn > 0 and pn >= Fort.pen(f, ox, oy, r) - 1e-6 then
				return true
			end
		end
	end
	for ty = math.floor(y - r), math.floor(y + r) do
		for tx = math.floor(x - r), math.floor(x + r) do
			local f = Fort.at(tx + 0.5, ty + 0.5)
			if not f or not f.built or f.kind == "barrier" then
				continue
			end
			local d = B[f.kind]
			if d and d.stands == false then
				continue
			end
			if party and (f.kind == "gate" or (d and d.blocksParty == false)) then
				continue
			end
			if party and d then
				local top = (d :: any).top or 0
				if z >= Field.elev(f.x, f.y) + top - 0.55 then
					continue
				end
			end
			local pn = Fort.pen(f, x, y, r)
			if pn <= 0 then
				continue
			end
			if pn >= Fort.pen(f, ox, oy, r) - 1e-6 then
				return true
			end
		end
	end
	return false
end

function Fort.place(kind: string, x: number, y: number, mat: string, level: number, by: any?): Piece?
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
	local hp = (d.hp or d.woodHp or 100) * Fort.skill(level)
	if mat == "iron" and d.ironHp then
		hp = d.ironHp * Fort.skill(level)
	end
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
		cd = 0,
		open = false,
		by = by,
	}
	table.insert(Fort.pieces, f)
	return f
end

function Fort.work(who: { x: number, y: number, level: number, subclass: string?, mind: any? }, dt: number): boolean
	-- js/06-build.js workOn: carpenter 1.5× build / 2× repair, engineer 1.25×, reach 2.1.
	local carpenter = who.subclass == "carpenter"
	local engineer = who.mind and who.mind.class == "engineer" and not carpenter
	local best: Piece? = nil
	local bd = 2.1
	for _, f in Fort.pieces do
		local need = not f.built or f.hp < f.maxHp - 0.5
		if not need then
			continue
		end
		local d = math.sqrt((f.x - who.x) ^ 2 + (f.y - who.y) ^ 2)
		if d <= bd then
			best, bd = f, d
		end
	end
	if not best then
		return false
	end
	local job = if not best.built then "build" else "repair"
	local mul = 1
	if job == "repair" and carpenter then
		mul = 2
	elseif carpenter then
		mul = 1.5
	elseif engineer then
		mul = 1.25
	end
	local sk = (who :: any).pathSk
	if job == "repair" and sk and sk.quickHands then
		mul *= 1 + (Numbers :: any).pathSkills.quickHands.repair
	end
	dt *= mul
	if job == "repair" then
		local per = (best.maxHp / ((B :: any).repairSeconds or 8)) * dt
		local got = math.min(best.maxHp - best.hp, per)
		best.hp += got
		-- Salvage: stamina back for the share of the piece repaired
		local w = who :: any
		if got > 0 and w.add and w.add.repairSta then
			w.stamina = math.min(w.maxStamina, w.stamina + w.add.repairSta * got / math.max(1, best.maxHp))
		end
		return true
	end
	best.effort = math.min(best.effortMax, best.effort + dt)
	if best.effort >= best.effortMax then
		best.built = true
		best.hp = best.maxHp
		return true
	end
	return true
end

function Fort.cost(kind: string, mat: string): (number, number)
	local d = B[kind]
	if not d then
		return 0, 0
	end
	if mat == "iron" then
		return 0, d.iron or 0
	end
	return d.wood or 0, 0
end

function Fort.remove(f: Piece)
	local i = table.find(Fort.pieces, f)
	if i then
		table.remove(Fort.pieces, i)
	end
end

-- js/06-build.js fortHit
function Fort.hit(f: Piece, amount: number): boolean
	if f.hp <= 0 or not f.built or (f :: any).safeT then
		return false -- safeT: Hold Fast
	end
	-- Reinforced: what its builder made takes less
	local by = (f :: any).by
	if type(by) == "table" and by.pathSk and by.pathSk.reinforced then
		amount *= 1 - (Numbers :: any).pathSkills.reinforced.cut
	end
	f.hp -= amount
	if f.hp <= 0 then
		Fort.remove(f)
		return true
	end
	return false
end

function Fort.damageAt(tx: number, ty: number, amount: number)
	local f = Fort.at(tx + 0.5, ty + 0.5)
	if f then
		Fort.hit(f, amount)
	end
end

-- Closest standing piece in a Chebyshev window (choke overflow uses 2, else 1).
function Fort.nearest(x: number, y: number, reach: number): Piece?
	local best: Piece? = nil
	local bp = -0.25
	for _, f in Fort.pieces do
		if not f.built or f.hp <= 0 then
			continue
		end
		local d = B[f.kind]
		if d and d.stands == false then
			continue
		end
		local dx, dy = f.x - x, f.y - y
		local dist = math.sqrt(dx * dx + dy * dy)
		if math.abs(dx) > reach + 0.6 or math.abs(dy) > reach + 0.6 then
			continue
		end
		local pen = reach - dist
		if pen > bp then
			bp = pen
			best = f
		end
	end
	return best
end

function Fort.blocksSegment(x0: number, y0: number, x1: number, y1: number): Piece?
	local best: Piece? = nil
	local bd = math.huge
	for _, f in Fort.pieces do
		if not f.built or f.hp <= 0 then
			continue
		end
		local d = B[f.kind]
		if d and d.stands == false then
			continue
		end
		local dx, dy = x1 - x0, y1 - y0
		local fx, fy = f.x - x0, f.y - y0
		local len2 = dx * dx + dy * dy
		if len2 < 1e-8 then
			continue
		end
		local t = math.clamp((fx * dx + fy * dy) / len2, 0, 1)
		local px, py = x0 + dx * t, y0 + dy * t
		local dist = math.sqrt((f.x - px) ^ 2 + (f.y - py) ^ 2)
		if dist < 0.7 then
			local along = math.sqrt((f.x - x0) ^ 2 + (f.y - y0) ^ 2)
			if along < bd then
				bd = along
				best = f
			end
		end
	end
	return best
end

function Fort.openGates(people: { { x: number, y: number } })
	for _, f in Fort.pieces do
		if f.kind ~= "gate" or not f.built then
			continue
		end
		f.open = false
		for _, p in people do
			local dx, dy = f.x - p.x, f.y - p.y
			if dx * dx + dy * dy < 4 then
				f.open = true
				break
			end
		end
	end
end

-- Spikes hurt and slow every enemy on them, and wear out doing it (js/06-build.js updateSpikes).
function Fort.tickSpikes(clock: number, dt: number, zombies: { { x: number, y: number, hp: number, slow: number, air: number? } }, hurt: (z: any, amount: number, f: Piece) -> ()): boolean
	local S = B.spikes
	if not S then
		return false
	end
	local every = (S :: any).every or 0.6
	if math.floor(clock / every) == math.floor((clock - dt) / every) then
		return false
	end
	local changed = false
	for _, z in zombies do
		if z.hp <= 0 or (z.air or 0) > 0.2 then
			continue
		end
		local f = Fort.at(z.x, z.y)
		if not f or not f.built or f.kind ~= "spikes" then
			continue
		end
		z.slow = math.max(z.slow or 0, every + 0.2)
		local dmg = if f.mat == "iron" then ((S :: any).ironDamage or 16) else ((S :: any).woodDamage or 8)
		hurt(z, dmg, f)
		if Fort.hit(f, (S :: any).wear or 2) then
			changed = true
		end
	end
	return changed
end

Field.setFortRise(Fort.rise)

return Fort
