--!strict
-- Dungeons floor layout (js/48-dungeon.js / js/62-delve.js). Generates a connected room
-- grid, converts it to Field tiles, and holds the area / revive numbers from
-- data/defaults.json `dungeon`. Foes, bosses, furniture and a playable run still need
-- those enemy bodies filmed — Roblox only has wave zombies today.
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
		local kind = if i == 1 then "grand" elseif i == 2 then "vault" else "hall"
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

return Delve
