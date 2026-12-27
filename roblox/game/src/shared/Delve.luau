--!strict
-- Dungeons floor layout, mix, furniture and stairs (js/48-dungeon.js / js/62-delve.js).
-- Numbers come from data/defaults.json `dungeon` via tools/roblox-game.js. Foe sprites
-- are filmed as foe{look}_ cells (look 10+) so Pose.zombie picks original art.
local Numbers = require("./data/Numbers")
local Furniture = require("./data/Furniture")

local Delve = {}

Delve.floors = 12
Delve.areas = { "mines", "flooded", "crypt", "depths" }
Delve.reviveHealth = 0.5
Delve.foesPerRoom = 2
Delve.foesPerMember = 0.35
Delve.bossHealthPerMember = 0.45
Delve.denFoes = 2
Delve.keyBearerHealth = 2

type Area = { id: string, name: string, floors: number, wet: boolean, bossName: string, bossHealth: number, bossDamage: number }

local AREAS: { Area } = {
	{ id = "mines", name = "Mines", floors = 3, wet = false, bossName = "Troll", bossHealth = 560, bossDamage = 13 },
	{ id = "flooded", name = "Flooded Halls", floors = 3, wet = true, bossName = "Orc Chief", bossHealth = 1150, bossDamage = 15 },
	{ id = "crypt", name = "Crypt", floors = 3, wet = false, bossName = "Bone Mage", bossHealth = 1800, bossDamage = 18 },
	{ id = "depths", name = "Depths", floors = 3, wet = false, bossName = "Iron Brute", bossHealth = 2300, bossDamage = 21 },
}

export type AreaAt = { id: string, name: string, wet: boolean, last: boolean, at: number, bossName: string, bossHealth: number, bossDamage: number }

function Delve.areaAt(floor: number): AreaAt
	local left = math.max(1, floor)
	for _, A in AREAS do
		if left <= A.floors then
			return {
				id = A.id,
				name = A.name,
				wet = A.wet,
				last = left == A.floors,
				at = left,
				bossName = A.bossName,
				bossHealth = A.bossHealth,
				bossDamage = A.bossDamage,
			}
		end
		left -= A.floors
	end
	local A = AREAS[#AREAS]
	local at = ((left - 1) % A.floors) + 1
	return {
		id = A.id,
		name = A.name,
		wet = A.wet,
		last = at == A.floors,
		at = at,
		bossName = A.bossName,
		bossHealth = A.bossHealth,
		bossDamage = A.bossDamage,
	}
end

export type Room = { x: number, y: number, w: number, h: number, kind: string }
export type Floor = {
	seed: number,
	floor: number,
	wide: number,
	long: number,
	rooms: { Room },
	open: { boolean },
}

local function index(f: Floor, x: number, y: number): number
	return y * f.wide + x + 1
end

local function carve(f: Floor, x0: number, y0: number, x1: number, y1: number)
	local xa, xb = math.min(x0, x1), math.max(x0, x1)
	local ya, yb = math.min(y0, y1), math.max(y0, y1)
	for y = ya, yb do
		for x = xa, xb do
			if x >= 0 and y >= 0 and x < f.wide and y < f.long then
				f.open[index(f, x, y)] = true
			end
		end
	end
end

-- 4×3 cells. Floors 1/4/… have 9 rooms, 2/5/… have 8, 3/6/… have 6 (world.md).
function Delve.roomCount(floor: number): number
	local r = (floor - 1) % 3
	return if r == 0 then 9 elseif r == 1 then 8 else 6
end

function Delve.generate(seed: number, floor: number): Floor
	local wide, long = 88, 68
	local f: Floor = {
		seed = seed,
		floor = floor,
		wide = wide,
		long = long,
		rooms = {},
		open = table.create(wide * long, false),
	}
	local rng = seed + floor * 9973
	local function rnd(): number
		rng = (rng * 1103515245 + 12345) % 2147483648
		return rng / 2147483648
	end
	local cols, rows = 4, 3
	local want = Delve.roomCount(floor)
	local cells: { { number } } = {}
	for cy = 0, rows - 1 do
		for cx = 0, cols - 1 do
			table.insert(cells, { cx, cy })
		end
	end
	-- shuffle and keep `want`
	for i = #cells, 2, -1 do
		local j = 1 + math.floor(rnd() * i)
		cells[i], cells[j] = cells[j], cells[i]
	end
	while #cells > want do
		table.remove(cells)
	end
	local taken: { [string]: boolean } = {}
	for _, c in cells do
		taken[`{c[1]},{c[2]}`] = true
	end
	local gap = 4
	local cellW, cellH = (wide - 8) // cols, (long - 8) // rows
	local rooms: { Room } = {}
	for i, c in cells do
		local cx, cy = c[1], c[2]
		local w = 10 + math.floor(rnd() * 6)
		local h = 10 + math.floor(rnd() * 4)
		local ox = 4 + cx * cellW + math.floor(rnd() * math.max(1, cellW - w - gap))
		local oy = 4 + cy * cellH + math.floor(rnd() * math.max(1, cellH - h - gap))
		local kind = if i == 1 then "camp" elseif i == 2 then "vault" elseif i == #cells then "hatch" else "hall"
		local room = { x = ox, y = oy, w = w, h = h, kind = kind }
		table.insert(rooms, room)
		carve(f, ox, oy, ox + w - 1, oy + h - 1)
	end
	-- hallways along the growth tree plus two loops
	local function center(r: Room): (number, number)
		return r.x + r.w // 2, r.y + r.h // 2
	end
	for i = 2, #rooms do
		local ax, ay = center(rooms[i - 1])
		local bx, by = center(rooms[i])
		carve(f, ax - 2, ay - 2, bx + 2, ay + 2)
		carve(f, bx - 2, ay - 2, bx + 2, by + 2)
	end
	if #rooms >= 4 then
		local ax, ay = center(rooms[1])
		local bx, by = center(rooms[#rooms])
		carve(f, ax - 2, ay - 2, bx + 2, ay + 2)
		carve(f, bx - 2, ay - 2, bx + 2, by + 2)
		if #rooms >= 6 then
			local cx, cy = center(rooms[3])
			local dx, dy = center(rooms[5])
			carve(f, cx - 2, cy - 2, dx + 2, cy + 2)
			carve(f, dx - 2, cy - 2, dx + 2, dy + 2)
		end
	end
	f.rooms = rooms
	-- den / shrine / graves among leftover halls (js/62-delve.js assignRoomKinds)
	local leftover: { Room } = {}
	for _, r in rooms do
		if r.kind == "hall" then
			table.insert(leftover, r)
		end
	end
	for _, kind in { "den", "shrine", "graves" } do
		if #leftover == 0 then
			break
		end
		local j = 1 + math.floor(rnd() * #leftover)
		leftover[j].kind = kind
		table.remove(leftover, j)
	end
	return f
end

function Delve.inRoom(f: Floor, x: number, y: number): Room?
	for _, r in f.rooms do
		if x >= r.x and y >= r.y and x < r.x + r.w and y < r.y + r.h then
			return r
		end
	end
	return nil
end

-- Square Field tiles: pad the 88×68 floor with stone so Field.size stays one number.
function Delve.toMap(f: Floor): {
	id: string,
	size: number,
	wide: number,
	long: number,
	deepFrom: number?,
	home: { number },
	supply: { number },
	chestAt: { { number } },
	ground: { string },
	height: { string },
	plants: { string },
	spawns: { { number } },
}
	local size = math.max(f.wide, f.long)
	local area = Delve.areaAt(f.floor)
	local ground: { string } = {}
	local height: { string } = {}
	local plants: { string } = {}
	local wall, zero, none = string.rep("#", size), string.rep("0", size), string.rep(".", size)
	for y = 0, size - 1 do
		if y >= f.long then
			table.insert(ground, wall)
			table.insert(height, zero)
			table.insert(plants, none)
		else
			local g = table.create(size)
			local h = table.create(size)
			local p = table.create(size)
			for x = 0, size - 1 do
				local open = x < f.wide and f.open[y * f.wide + x + 1] == true
				if not open then
					g[x + 1], h[x + 1], p[x + 1] = "#", "0", "."
				elseif area.wet and not Delve.inRoom(f, x, y) then
					g[x + 1], h[x + 1], p[x + 1] = "~", "0", "."
				else
					g[x + 1], h[x + 1], p[x + 1] = ".", "0", "."
				end
			end
			table.insert(ground, table.concat(g))
			table.insert(height, table.concat(h))
			table.insert(plants, table.concat(p))
		end
	end
	local grand = f.rooms[1]
	local vault = f.rooms[2] or grand
	local hx = grand.x + grand.w // 2
	local hy = grand.y + grand.h // 2
	local vx = vault.x + vault.w // 2
	local vy = vault.y + vault.h // 2
	local spawns: { { number } } = {}
	for i = 2, #f.rooms do
		local r = f.rooms[i]
		table.insert(spawns, { r.x + r.w // 2, r.y + r.h // 2 })
	end
	return {
		id = "delve",
		size = size,
		wide = f.wide,
		long = f.long,
		deepFrom = if area.wet then 3 else nil,
		home = { hx, hy },
		supply = { hx, hy },
		chestAt = { { vx, vy } },
		ground = ground,
		height = height,
		plants = plants,
		spawns = spawns,
	}
end

function Delve.walkable(f: Floor, x: number, y: number): boolean
	if x < 0 or y < 0 or x >= f.wide or y >= f.long then
		return false
	end
	return f.open[index(f, x, y)] == true
end

-- Flood-fill from the first room: the floor must be one connected open set.
function Delve.connected(f: Floor): boolean
	if #f.rooms == 0 then
		return false
	end
	local sx, sy = f.rooms[1].x + f.rooms[1].w // 2, f.rooms[1].y + f.rooms[1].h // 2
	local seen = table.create(f.wide * f.long, false)
	local todo = { index(f, sx, sy) }
	seen[todo[1]] = true
	local n = 1
	local around = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
	while #todo > 0 do
		local i = table.remove(todo) :: number
		local x, y = (i - 1) % f.wide, (i - 1) // f.wide
		for _, d in around do
			local nx, ny = x + d[1], y + d[2]
			if Delve.walkable(f, nx, ny) then
				local ni = index(f, nx, ny)
				if not seen[ni] then
					seen[ni] = true
					n += 1
					table.insert(todo, ni)
				end
			end
		end
	end
	local open = 0
	for _, v in f.open do
		if v then
			open += 1
		end
	end
	return n == open and open > 80
end

Delve.looks = {
	goblin = 10,
	grunt = 11,
	archer = 12,
	brute = 13,
	orc = 14,
	orc_archer = 15,
	skeleton = 16,
	skeleton_archer = 17,
	skeleton_mage = 18,
	troll = 19,
	mercenary = 20,
	mercenary_archer = 21,
	undead = 22,
} :: { [string]: number }

local DG = (Numbers :: any).dungeon

function Delve.numbers(): any
	return DG
end

function Delve.floorLevel(n: number): number
	local per = ((Numbers.scaling :: any).levelsPerFloor or 1.7)
	return math.clamp(math.round(1 + math.max(0, n - 1) * per), 1, Numbers.levels.max or 20)
end

-- A floor's kills together are worth the levels between it and the next (js/62-delve.js floorXp).
function Delve.floorXp(n: number, xpNeed: (number) -> number): number
	local maxLv = Numbers.levels.max or 20
	local from = math.min(Delve.floorLevel(n), maxLv - 1)
	local upto = math.max(from + 1, Delve.floorLevel(n + 1))
	local sum = 0
	for l = from, upto - 1 do
		sum += xpNeed(l)
	end
	return sum
end

function Delve.vaultAt(f: Floor): (number, number)
	local vault: Room? = nil
	for _, r in f.rooms do
		if r.kind == "vault" then
			vault = r
			break
		end
	end
	local r = vault or f.rooms[2] or f.rooms[1]
	return r.x + r.w // 2, r.y + r.h // 2
end

export type Secret = { doorX: number, doorY: number, x: number, y: number, w: number, h: number, open: boolean }

-- A 3×3 chamber behind a cracked north or west wall (js/62-delve.js digSecret).
function Delve.secret(f: Floor, rng: () -> number): Secret?
	local order = table.clone(f.rooms)
	for i = #order, 2, -1 do
		local j = 1 + math.floor(rng() * i)
		order[i], order[j] = order[j], order[i]
	end
	local function stone(x0: number, y0: number, w: number, h: number): boolean
		if x0 < 1 or y0 < 1 or x0 + w > f.wide - 1 or y0 + h > f.long - 1 then
			return false
		end
		for y = y0, y0 + h - 1 do
			for x = x0, x0 + w - 1 do
				if Delve.walkable(f, x, y) then
					return false
				end
			end
		end
		return true
	end
	for _, r in order do
		local northFirst = rng() < 0.5
		for pass = 1, 2 do
			local north = if pass == 1 then northFirst else not northFirst
			local span = if north then r.w else r.h
			for k = 3, span - 4 do
				local dx = if north then r.x + k else r.x - 1
				local dy = if north then r.y - 1 else r.y + k
				local fx = if north then dx else dx + 1
				local fy = if north then dy + 1 else dy
				local cx = if north then dx - 1 else dx - 3
				local cy = if north then dy - 3 else dy - 1
				if not Delve.walkable(f, fx, fy) then
					continue
				end
				if not stone(cx - 1, cy - 1, 5, 5) then
					continue
				end
				for y = cy, cy + 2 do
					for x = cx, cx + 2 do
						if x >= 0 and y >= 0 and x < f.wide and y < f.long then
							f.open[index(f, x, y)] = true
						end
					end
				end
				return { doorX = dx, doorY = dy, x = cx, y = cy, w = 3, h = 3, open = false }
			end
		end
	end
	return nil
end

function Delve.openSecret(f: Floor, s: Secret)
	s.open = true
	if s.doorX >= 0 and s.doorY >= 0 and s.doorX < f.wide and s.doorY < f.long then
		f.open[index(f, s.doorX, s.doorY)] = true
	end
end

function Delve.hatchAt(f: Floor): (number, number)
	local hatch: Room? = nil
	for _, r in f.rooms do
		if r.kind == "hatch" then
			hatch = r
			break
		end
	end
	local r = hatch or f.rooms[#f.rooms]
	return r.x + r.w // 2, r.y + r.h // 2
end

function Delve.parseMix(mix: string, strong: string, at: number): { { string | number } }
	local skip: { [string]: boolean } = {}
	for part in string.gmatch(strong .. ",", "([^,]+),") do
		local id = string.match(part, "^%s*([%w_]+)")
		if id then
			skip[id] = true
		end
	end
	local out: { { string | number } } = {}
	for part in string.gmatch(mix .. ",", "([^,]+),") do
		local id, n = string.match(part, "^%s*([%w_]+)%s*x%s*(%d+)%s*$")
		if not id then
			id = string.match(part, "^%s*([%w_]+)")
			n = "1"
		end
		if id and (Numbers :: any)[id] and not (skip[id] and at < 2) then
			table.insert(out, { id, tonumber(n) or 1 })
		end
	end
	return out
end

function Delve.pickEnemy(floor: number, rng: () -> number): string
	local A = Delve.areaAt(floor)
	local d = DG and DG[A.id]
	local mix = if d then Delve.parseMix(d.mix, d.strong or "", A.at) else {}
	if #mix == 0 then
		return "goblin"
	end
	local sum = 0
	for _, row in mix do
		sum += row[2] :: number
	end
	local r = rng() * sum
	for _, row in mix do
		r -= row[2] :: number
		if r < 0 then
			return row[1] :: string
		end
	end
	return mix[1][1] :: string
end

export type Spawn = { name: string, x: number, y: number, boss: boolean, bearer: boolean, hpMul: number }

function Delve.populate(f: Floor, partyN: number, rng: () -> number): { Spawn }
	local A = Delve.areaAt(f.floor)
	local last = A.last
	local dg = DG or {}
	local perRoom = dg.foesPerRoom or Delve.foesPerRoom
	local perMem = dg.foesPerMember or Delve.foesPerMember
	local denExtra = dg.denFoes or Delve.denFoes
	local keyMul = dg.keyBearerHealth or Delve.keyBearerHealth
	local bossMul = 1 + (dg.bossHealthPerMember or Delve.bossHealthPerMember) * math.max(0, partyN - 1)
	local list: { Spawn } = {}
	local function roomCount(r: Room): number
		if r.kind == "camp" then
			return 0
		end
		if r.kind == "hatch" and last then
			return 0
		end
		local more = (partyN - 1) * perMem + (if r.kind == "den" then denExtra else 0)
		return math.max(0, math.round(perRoom + more))
	end
	for _, r in f.rooms do
		local from = #list
		for _ = 1, roomCount(r) do
			local placed = false
			for _ = 1, 12 do
				local x = r.x + 2 + math.floor(rng() * math.max(1, r.w - 4)) + 0.5
				local y = r.y + 2 + math.floor(rng() * math.max(1, r.h - 4)) + 0.5
				if Delve.walkable(f, math.floor(x), math.floor(y)) then
					local crowded = false
					for _, s in list do
						if math.sqrt((s.x - x) ^ 2 + (s.y - y) ^ 2) < 0.9 then
							crowded = true
							break
						end
					end
					if not crowded then
						table.insert(list, {
							name = Delve.pickEnemy(f.floor, rng),
							x = x,
							y = y,
							boss = false,
							bearer = false,
							hpMul = 1,
						})
						placed = true
						break
					end
				end
			end
			if not placed then
				break
			end
		end
		if r.kind == "den" and #list > from then
			list[from + 1].bearer = true
			list[from + 1].hpMul = keyMul
		end
	end
	if last then
		local hx, hy = Delve.hatchAt(f)
		local d = DG and DG[A.id]
		local bossName = if d and (Numbers :: any)[d.boss] then d.boss else "troll"
		table.insert(list, {
			name = bossName,
			x = hx + 0.5,
			y = hy + 0.5,
			boss = true,
			bearer = false,
			hpMul = bossMul * ((d and d.bossHealth) or A.bossHealth) / math.max(1, ((Numbers :: any)[bossName] and (Numbers :: any)[bossName].hp) or 1),
		})
	end
	return list
end

export type Decor = { kind: string, x: number, y: number, w: number, d: number, solid: boolean, fire: boolean }

function Delve.themeOf(r: Room, areaId: string, n: number): string
	if r.kind == "camp" or r.kind == "den" or r.kind == "shrine" or r.kind == "graves" or r.kind == "hatch" or r.kind == "vault" then
		return if r.kind == "vault" then "treasure" else r.kind
	end
	local d = DG and DG[areaId]
	local themes = if d then d.themes else "ruin, mess, armory"
	local list: { string } = {}
	for part in string.gmatch(themes .. ",", "([^,]+),") do
		local t = string.match(part, "^%s*(%S+)")
		if t then
			table.insert(list, t)
		end
	end
	if #list == 0 then
		return "ruin"
	end
	return list[(n - 1) % #list + 1]
end

function Delve.furnish(f: Floor, rng: () -> number): { Decor }
	local data = Furniture :: any
	local props = data.props
	local themes = data.themes
	local area = Delve.areaAt(f.floor)
	local out: { Decor } = {}
	local occupied: { [string]: boolean } = {}
	local function taken(x: number, y: number): boolean
		return occupied[`{x},{y}`] == true
	end
	local function occupy(x: number, y: number, w: number, d: number)
		for ty = y, y + d - 1 do
			for tx = x, x + w - 1 do
				occupied[`{tx},{ty}`] = true
			end
		end
	end
	local sx, sy = f.rooms[1].x + f.rooms[1].w // 2, f.rooms[1].y + f.rooms[1].h // 2
	for i, r in f.rooms do
		local theme = Delve.themeOf(r, area.id, i)
		local kinds = themes[theme] or themes.ruin
		if type(kinds) ~= "table" then
			continue
		end
		local spots: { { number } } = {}
		for y = r.y + 1, r.y + r.h - 2 do
			for x = r.x + 1, r.x + r.w - 2 do
				if Delve.walkable(f, x, y) then
					local edge = math.min(x - r.x, y - r.y, r.x + r.w - 1 - x, r.y + r.h - 1 - y)
					table.insert(spots, { edge + rng() * 1.5, x, y })
				end
			end
		end
		table.sort(spots, function(a, b)
			return a[1] < b[1]
		end)
		for _, kind in kinds do
			local P = props[kind]
			if type(P) ~= "table" then
				continue
			end
			local from = 1 + math.floor(rng() * math.max(1, #spots * 0.6))
			for k = 0, #spots - 1 do
				local s = spots[(from + k - 1) % #spots + 1]
				local x, y = s[2], s[3]
				if x + P.w > r.x + r.w - 1 or y + P.d > r.y + r.h - 1 then
					continue
				end
				if math.sqrt((x - sx) ^ 2 + (y - sy) ^ 2) < 4 then
					continue
				end
				local free = true
				for ty = y, y + P.d - 1 do
					for tx = x, x + P.w - 1 do
						if not Delve.walkable(f, tx, ty) or taken(tx, ty) then
							free = false
							break
						end
					end
					if not free then
						break
					end
				end
				if free then
					occupy(x, y, P.w, P.d)
					table.insert(out, {
						kind = kind,
						x = x,
						y = y,
						w = P.w,
						d = P.d,
						solid = P.solid == true,
						fire = P.fire ~= nil,
					})
					break
				end
			end
		end
	end
	return out
end

function Delve.rng(seed: number): () -> number
	local n = seed % 2147483648
	return function()
		n = (n * 1103515245 + 12345) % 2147483648
		return n / 2147483648
	end
end

return Delve
