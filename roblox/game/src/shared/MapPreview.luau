--!strict
-- Top-down and isometric pictures of the packed Waves maps (web js/62-map-pick.js).
-- The live web field generator (waveLand) is not in the port; these use Maps.field / Maps.islands.
local Maps = require("./Maps")

local MapPreview = {}

MapPreview.CLIENT_SAFE = true

-- Web biome / floor colours, simplified to the packed ground alphabet.
local GROUND: { [string]: { number } } = {
	["#"] = { 0.22, 0.20, 0.18 },
	["*"] = { 0.28, 0.42, 0.24 },
	["."] = { 0.55, 0.50, 0.32 },
	["~"] = { 0.22, 0.38, 0.52 },
	["w"] = { 0.18, 0.32, 0.48 },
	["="] = { 0.42, 0.38, 0.30 },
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

function MapPreview.color(ch: string, elev: number): (number, number, number)
	local c = GROUND[ch] or GROUND["*"]
	local lift = 1 + elev * 0.07
	return math.clamp(c[1] * lift, 0, 1), math.clamp(c[2] * lift, 0, 1), math.clamp(c[3] * lift, 0, 1)
end

export type Pixel = { x: number, y: number, r: number, g: number, b: number }

-- Downsampled top-down grid. Fast enough to paint as GUI frames.
function MapPreview.sample(id: string, outW: number, outH: number): { Pixel }
	local m = Maps.get(id)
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
			local r, g, b = MapPreview.color(ch, heightAt(height, sx, sy))
			table.insert(out, { x = ox, y = oy, r = r, g = g, b = b })
		end
	end
	return out
end

-- Web-style isometric strips. step=2 is a 72×72 field (fast); step=1 is full 144.
function MapPreview.iso(id: string, step: number?): { Pixel }
	local skip = math.max(1, step or 2)
	local m = Maps.get(id)
	local n = m.size
	local ground = m.ground
	local height = m.height
	local tw, th, tz = 4, 2, 9
	local out: { Pixel } = {}
	for sum = 0, (n + n - 2), skip do
		local y0 = math.max(0, sum - n + 1)
		local y1 = math.min(sum, n - 1)
		for y = y0, y1, skip do
			local x = sum - y
			local gx, gy = x + 1, y + 1
			local ch = chAt(ground, gx, gy)
			if ch ~= "#" or (x > 0 and y > 0 and x < n - 1 and y < n - 1) then
				local z = heightAt(height, gx, gy)
				local px = (x - y + n - 1) * tw
				local py = (x + y) * th - z * tz
				local r, g, b = MapPreview.color(ch, z)
				table.insert(out, { x = px, y = py, r = r, g = g, b = b })
			end
		end
	end
	return out
end

-- Dense iso picture sized for a GUI. ~2 ms for the baked 144 field at step 2.
function MapPreview.raster(id: string, outW: number, outH: number): { Pixel }
	local iso = MapPreview.iso(id, 2)
	if #iso == 0 or outW < 1 or outH < 1 then
		return MapPreview.sample(id, outW, outH)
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
	local out: { Pixel } = {}
	for y = 1, outH do
		local row = grid[y]
		for x = 1, outW do
			local r, g, b = 0.12, 0.14, 0.12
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
		{ name = "Your party", r = 0.95, g = 0.82, b = 0.22 },
		{ name = "Zombies arrive", r = 0.78, g = 0.18, b = 0.16 },
	}
end

return MapPreview
