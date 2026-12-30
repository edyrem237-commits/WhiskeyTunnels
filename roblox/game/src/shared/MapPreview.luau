--!strict
-- Pictures of the Waves maps (web js/62-map-pick.js drawMapPicture).
-- Field pictures use WaveLand.toMap(seed), the same land Field.load uses for the run.
local Maps = require("./Maps")

local MapPreview = {}

MapPreview.CLIENT_SAFE = true

-- Web BIOME_PALETTE / FLOORC / WAVE_VIS, packed ground alphabet.
-- * snow, . forest, ~ water, w water/bridge, = road, # wall.
local HEX = {
	snow = { 0.812, 0.847, 0.875 }, -- #cfd8df
	forest = { 0.169, 0.208, 0.137 }, -- #2b3523
	water = { 0.165, 0.42, 0.62 }, -- #2a6b9e
	road = { 0.353, 0.333, 0.302 }, -- #5a554d
	stone = { 0.169, 0.157, 0.145 }, -- #2b2825
	back = { 0.063, 0.078, 0.09 }, -- #101417
	treeSnow = { 0.333, 0.459, 0.424 }, -- #55756c
	treeForest = { 0.165, 0.239, 0.114 }, -- #2a3d1d
	party = { 0.941, 0.929, 0.894 }, -- #f0ede4
	zombie = { 0.847, 0.337, 0.31 }, -- #d8564f
	islandFloor = { 0.659, 0.588, 0.439 }, -- #a89670
	islandWater = { 0.129, 0.247, 0.306 }, -- #213f4e
	islandRoad = { 0.459, 0.376, 0.247 }, -- #75603f
}

local function chAt(rows: { string }, x: number, y: number): string
	local row = rows[y]
	if not row then
		return "#"
	end
	return string.sub(row, x, x)
end

local function heightAt(rows: { string }?, x: number, y: number): number
	if not rows then
		return 0
	end
	local row = rows[y]
	if not row then
		return 0
	end
	local d = tonumber(string.sub(row, x, x))
	return d or 0
end

function MapPreview.back(_id: string): (number, number, number)
	local c = HEX.back
	return c[1], c[2], c[3]
end

-- Same cell count live Menu and the proof use, so pictures match.
function MapPreview.gridSize(w: number, h: number, attract: boolean?): (number, number)
	local capC = if attract then 56 else 72
	local capR = if attract then 42 else 48
	return math.max(12, math.min(capC, math.floor(w / 4))), math.max(10, math.min(capR, math.floor(h / 4)))
end

function MapPreview.color(ch: string, elev: number, id: string?): (number, number, number)
	local pal = id == "islands"
	local c: { number }
	if ch == "~" or ch == "w" then
		c = if pal then HEX.islandWater else HEX.water
	elseif ch == "=" then
		c = if pal then HEX.islandRoad else HEX.road
	elseif ch == "#" then
		c = HEX.stone
	elseif ch == "*" then
		c = if pal then HEX.islandFloor else HEX.snow
	elseif ch == "." then
		c = if pal then HEX.islandFloor else HEX.forest
	else
		c = if pal then HEX.islandFloor else HEX.forest
	end
	local lift = 1 + elev * 0.09
	return math.clamp(c[1] * lift, 0, 1), math.clamp(c[2] * lift, 0, 1), math.clamp(c[3] * lift, 0, 1)
end

function MapPreview.treeColor(ch: string): (number, number, number)
	local c = if ch == "*" then HEX.treeSnow else HEX.treeForest
	return c[1], c[2], c[3]
end

export type Pixel = { x: number, y: number, r: number, g: number, b: number }

function MapPreview.sample(id: string, outW: number, outH: number, seed: number?): { Pixel }
	local m = Maps.get(id, seed)
	local n = m.size
	local ground = m.ground
	local height = m.height
	local out: { Pixel } = {}
	if n < 1 or outW < 1 or outH < 1 then
		return out
	end
	for oy = 1, outH do
		local sy = math.clamp(math.floor((oy - 0.5) * n / outH) + 1, 1, n)
		for ox = 1, outW do
			local sx = math.clamp(math.floor((ox - 0.5) * n / outW) + 1, 1, n)
			local ch = chAt(ground, sx, sy)
			local r, g, b = MapPreview.color(ch, heightAt(height, sx, sy), id)
			table.insert(out, { x = ox, y = oy, r = r, g = g, b = b })
		end
	end
	return out
end

local function isoAt(x: number, y: number, z: number, n: number, tw: number, th: number, tz: number): (number, number)
	return (x - y + n - 1) * tw, (x + y) * th - z * tz
end

-- Web-style isometric strips (MAP_TW=4 MAP_TH=2 MAP_TZ=9). Trees from plants, party + spawn marks.
function MapPreview.iso(id: string, step: number?, seed: number?, origin: { number }?, span: number?): { Pixel }
	local skip = math.max(1, step or 2)
	local m = Maps.get(id, seed)
	local n = m.size
	local ground = m.ground
	local height = m.height
	local plants = m.plants
	local tw, th, tz = 4, 2, 9
	local cx = if origin then origin[1] else n // 2
	local cy = if origin then origin[2] else n // 2
	local rad = span or n
	local out: { Pixel } = {}
	local x0 = math.max(0, math.floor(cx - rad))
	local x1 = math.min(n - 1, math.ceil(cx + rad))
	local yLo = math.max(0, math.floor(cy - rad))
	local yHi = math.min(n - 1, math.ceil(cy + rad))
	for sum = x0 + yLo, x1 + yHi, skip do
		local y0 = math.max(yLo, sum - x1)
		local y1 = math.min(sum - x0, yHi)
		for y = y0, y1, skip do
			local x = sum - y
			if x < x0 or x > x1 then
				continue
			end
			local gx, gy = x + 1, y + 1
			local ch = chAt(ground, gx, gy)
			if ch ~= "#" or (x > 0 and y > 0 and x < n - 1 and y < n - 1) then
				local z = heightAt(height, gx, gy)
				local px, py = isoAt(x, y, z, n, tw, th, tz)
				local r, g, b = MapPreview.color(ch, z, id)
				table.insert(out, { x = px, y = py, r = r, g = g, b = b })
				local plant = chAt(plants, gx, gy)
				if plant ~= "" and plant ~= "." and plant ~= "#" and plant ~= " " then
					local tr, tg, tb = MapPreview.treeColor(ch)
					table.insert(out, { x = px + tw, y = py - 6, r = tr, g = tg, b = tb })
				end
			end
		end
	end
	return out
end

function MapPreview.raster(id: string, outW: number, outH: number, seed: number?, close: boolean?): { Pixel }
	local origin: { number }? = nil
	local span: number? = nil
	if close then
		local m = Maps.get(id, seed)
		origin = m.home or { m.size // 2, m.size // 2 }
		span = 18
	end
	local iso = MapPreview.iso(id, if close then 1 else 2, seed, origin, span)
	if #iso == 0 or outW < 1 or outH < 1 then
		return MapPreview.sample(id, outW, outH, seed)
	end
	local minX, minY, maxX, maxY = iso[1].x, iso[1].y, iso[1].x, iso[1].y
	for _, p in iso do
		if p.x < minX then
			minX = p.x
		end
		if p.y < minY then
			minY = p.y
		end
		if p.x > maxX then
			maxX = p.x
		end
		if p.y > maxY then
			maxY = p.y
		end
	end
	local spanX = math.max(1, maxX - minX + 8)
	local spanY = math.max(1, maxY - minY + 8)
	local br, bg, bb = MapPreview.back(id)
	local grid: { { number } } = {}
	local function put(x: number, y: number, r: number, g: number, b: number)
		if x < 1 or y < 1 or x > outW or y > outH then
			return
		end
		local row = grid[y]
		if not row then
			row = {}
			grid[y] = row
		end
		local i = (x - 1) * 3
		row[i + 1], row[i + 2], row[i + 3] = r, g, b
	end
	for _, p in iso do
		local x = math.floor((p.x - minX) / spanX * outW) + 1
		local y = math.floor((p.y - minY) / spanY * outH) + 1
		put(x, y, p.r, p.g, p.b)
		put(x + 1, y, p.r, p.g, p.b)
		put(x, y + 1, p.r, p.g, p.b)
	end
	local land = Maps.get(id, seed)
	local n = land.size
	local height = land.height
	local function stamp(gx: number, gy: number, col: { number }, rad: number)
		local x, y = gx - 1, gy - 1
		local z = heightAt(height, gx, gy)
		local px, py = isoAt(x, y, z, n, 4, 2, 9)
		local ox = math.floor((px - minX) / spanX * outW) + 1
		local oy = math.floor((py - minY) / spanY * outH) + 1
		for dy = -rad, rad do
			for dx = -rad, rad do
				if dx * dx + dy * dy <= rad * rad then
					put(ox + dx, oy + dy, col[1], col[2], col[3])
				end
			end
		end
	end
	-- Web drawMapPicture: procedural `from` is empty (party only); Islands marks lane spots.
	if id == "islands" then
		local nSpawn = #land.spawns
		if nSpawn > 0 then
			stamp(land.spawns[1][1], land.spawns[1][2], HEX.zombie, 1)
			if nSpawn > 1 then
				stamp(land.spawns[nSpawn][1], land.spawns[nSpawn][2], HEX.zombie, 1)
			end
		end
	end
	local home = land.home or { n // 2, n // 2 }
	stamp(home[1], home[2], HEX.party, 2)
	local out: { Pixel } = {}
	for y = 1, outH do
		local row = grid[y]
		for x = 1, outW do
			local r, g, b = br, bg, bb
			if row then
				local i = (x - 1) * 3
				if row[i + 1] ~= nil then
					r, g, b = row[i + 1], row[i + 2], row[i + 3]
				end
			end
			table.insert(out, { x = x, y = y, r = r, g = g, b = b })
		end
	end
	return out
end

function MapPreview.legend(): { { name: string, r: number, g: number, b: number } }
	return {
		{ name = "Your party", r = HEX.party[1], g = HEX.party[2], b = HEX.party[3] },
		{ name = "Zombies arrive", r = HEX.zombie[1], g = HEX.zombie[2], b = HEX.zombie[3] },
	}
end

return MapPreview
