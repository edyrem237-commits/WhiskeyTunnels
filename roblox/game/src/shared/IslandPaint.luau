--!strict
-- Per-pixel Islands ground from js/67-islandlook.js islandGround / islandShore / islandPlanks.
-- Picture only: Field tiles still decide walking. CLI-safe (no Color3).
local Field = require("./Field")
local IslandLook = require("./IslandLook")

local IslandPaint = {}

-- js/04-world.js hash2D / Math.imul, in unsigned 32-bit so grain matches the web.
local function umul32(a: number, b: number): number
	a = bit32.band(a, 0xFFFFFFFF)
	b = bit32.band(b, 0xFFFFFFFF)
	local a1, a2 = bit32.band(a, 0xFFFF), bit32.rshift(a, 16)
	local b1, b2 = bit32.band(b, 0xFFFF), bit32.rshift(b, 16)
	local t = a1 * b1
	t = bit32.band(t + bit32.lshift(bit32.band(a1 * b2, 0xFFFF), 16), 0xFFFFFFFF)
	t = bit32.band(t + bit32.lshift(bit32.band(a2 * b1, 0xFFFF), 16), 0xFFFFFFFF)
	return t
end

local function hash2(ix: number, iy: number, seed: number): number
	local h = bit32.band(umul32(ix, 374761393) + umul32(iy, 668265263) + umul32(seed, 1442695041), 0xFFFFFFFF)
	h = umul32(bit32.bxor(h, bit32.rshift(h, 13)), 1274126177)
	return bit32.bxor(h, bit32.rshift(h, 16)) / 4294967296
end

function IslandPaint.hashAt(x: number, y: number, seed: number): number
	return hash2(x, y, seed)
end

local function valueNoise(x: number, y: number, s: number): number
	local x0, y0 = math.floor(x), math.floor(y)
	local fx, fy = x - x0, y - y0
	local a, b = hash2(x0, y0, s), hash2(x0 + 1, y0, s)
	local c, d = hash2(x0, y0 + 1, s), hash2(x0 + 1, y0 + 1, s)
	local u = fx * fx * (3 - 2 * fx)
	local v = fy * fy * (3 - 2 * fy)
	return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
end

local function pathDist(x: number, y: number): number
	local best = 9
	for _, p in IslandLook.paths() do
		local x0, y0, x1, y1 = p[1], p[2], p[3], p[4]
		local dx, dy = x1 - x0, y1 - y0
		local den = dx * dx + dy * dy
		local t = if den > 1e-6 then math.clamp(((x - x0) * dx + (y - y0) * dy) / den, 0, 1) else 0
		local d = math.sqrt((x - x0 - dx * t) ^ 2 + (y - y0 - dy * t) ^ 2)
		if d < best then
			best = d
		end
	end
	return best
end

local corners: { number }? = nil
local cornerW = 0
local landGrid: { boolean }? = nil
local landSize = 0

local function landAt(x: number, y: number): boolean
	local g = landGrid
	if not g or x < 0 or y < 0 or x >= landSize or y >= landSize then
		return false
	end
	return g[y * landSize + x + 1]
end

function IslandPaint.rebuild()
	local SIZE = Field.size
	landSize = SIZE
	local land = table.create(SIZE * SIZE, false)
	for y = 0, SIZE - 1 do
		for x = 0, SIZE - 1 do
			local t = Field.ground(x, y)
			if t == "~" then
				land[y * SIZE + x + 1] = false
			elseif t == "w" then
				land[y * SIZE + x + 1] = Field.shoreDist(x, y) <= 3
			else
				land[y * SIZE + x + 1] = true
			end
		end
	end
	landGrid = land
	local W = SIZE + 1
	local R = 8
	local s = table.create(W * W, 0)
	for y = 0, SIZE do
		for x = 0, SIZE do
			local n = 0
			if landAt(x, y) then
				n += 1
			end
			if landAt(x - 1, y) then
				n += 1
			end
			if landAt(x, y - 1) then
				n += 1
			end
			if landAt(x - 1, y - 1) then
				n += 1
			end
			if n > 0 and n < 4 then
				s[y * W + x + 1] = 0
				continue
			end
			local wantLand = n > 0
			local best = R
			for dy = -R, R - 1 do
				for dx = -R, R - 1 do
					if landAt(x + dx, y + dy) == wantLand then
						continue
					end
					local d = math.sqrt(math.max(dx, -dx - 1) ^ 2 + math.max(dy, -dy - 1) ^ 2)
					if d < best then
						best = d
					end
				end
			end
			s[y * W + x + 1] = if wantLand then -best else best
		end
	end
	for _ = 1, 3 do
		local o = s
		s = table.create(W * W, 0)
		for y = 0, SIZE do
			for x = 0, SIZE do
				if x == 0 or y == 0 or x == SIZE or y == SIZE then
					s[y * W + x + 1] = o[y * W + x + 1]
					continue
				end
				local t = 0
				for dy = -1, 1 do
					for dx = -1, 1 do
						t += o[(y + dy) * W + (x + dx) + 1]
					end
				end
				s[y * W + x + 1] = t / 9
			end
		end
	end
	corners, cornerW = s, W
end

local function corner(x: number, y: number): number
	if not corners then
		IslandPaint.rebuild()
	end
	local W = cornerW
	local s = corners :: { number }
	local cx = math.clamp(x, 0, W - 1)
	local cy = math.clamp(y, 0, W - 1)
	return s[cy * W + cx + 1]
end

local WATER: { { number } } = {
	{ 0.62, 141, 148, 120 },
	{ 1.35, 102, 133, 125 },
	{ 2.4, 75, 112, 118 },
	{ 3.6, 57, 96, 108 },
	{ 5.4, 43, 79, 94 },
	{ 99, 33, 63, 78 },
}

local function shade(c: IslandLook.Rgb, k: number): (number, number, number)
	return math.clamp(c[1] * k, 0, 255), math.clamp(c[2] * k, 0, 255), math.clamp(c[3] * k, 0, 255)
end

-- World XY (tiles). Matches islandGround's `s` at that point, plus plank boards.
function IslandPaint.rgbAt(X: number, Y: number): (number, number, number)
	local tx, ty = math.floor(X), math.floor(Y)
	local g = Field.ground(tx, ty)
	local ISLE = IslandLook.isle()
	if g == "#" then
		return shade(ISLE.rock or { 107, 102, 92 }, 0.92 + hash2(tx, ty, 11) * 0.16)
	end
	if g == "w" or g == "=" then
		local function deck(a: number, b: number): boolean
			local t = Field.ground(a, b)
			return t == "w" or t == "="
		end
		local function span(dx: number, dy: number): number
			local n = 1
			for _, s in { 1, -1 } do
				for k = 1, 8 do
					if not deck(tx + dx * k * s, ty + dy * k * s) then
						break
					end
					n += 1
				end
			end
			return n
		end
		local alongX = span(1, 0) >= span(0, 1)
		local R = if alongX then tx else ty
		local Q = if alongX then ty else tx
		local q = if alongX then Y - ty else X - tx
		local r = if alongX then X - tx else Y - ty
		local k = math.clamp(math.floor(q * 4), 0, 3)
		local row = R * 4 + k
		local shift = math.floor(hash2(row, 5, 71) * 3)
		local cell = math.floor((Q + shift) / 3)
		local t = hash2(row, cell, 73)
		local plank = ISLE.plank
		local tone = 0.82 + hash2(row, cell, 79) * 0.34
		-- board gap and grain (js/67-islandlook.js islandPlanks bar + nails)
		local across = q * 4 - k
		if across < 0.08 then
			tone *= 0.42
		elseif across < 0.14 then
			tone *= 0.7
		end
		local grainLine = (r * 22 + hash2(row, math.floor(r * 7), 83) * 0.3) % 1
		if grainLine < 0.04 then
			tone *= 0.86
		elseif grainLine > 0.96 then
			tone *= 1.08
		end
		local edge = (not deck(tx, ty - 1) or not deck(tx + 1, ty) or not deck(tx, ty + 1) or not deck(tx - 1, ty))
		if edge then
			local onEdge = (not alongX and (q < 0.12 or q > 0.88)) or (alongX and (q < 0.12 or q > 0.88))
			if onEdge then
				tone *= 0.55
			end
		end
		if t > 0.94 then
			return shade({ 141, 122, 90 }, tone)
		end
		if t < 0.06 then
			return shade({ 87, 70, 50 }, tone)
		end
		return shade(plank, tone)
	end
	local a, b = corner(tx, ty), corner(tx + 1, ty)
	local c, d = corner(tx, ty + 1), corner(tx + 1, ty + 1)
	local u, v = X - tx, Y - ty
	local base = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
	local rough = valueNoise(X * 0.9, Y * 0.9, 31) - 0.5
	local fine = valueNoise(X * 5, Y * 5, 37) - 0.5
	local s = base + rough * 0.8 + fine * 0.14
	local grain = hash2(math.floor(X * 22), math.floor(Y * 22), 41)
	if s < 0 then
		local col: IslandLook.Rgb
		if s < -1.05 - fine * 0.4 then
			col = ISLE.sand
		elseif s < -0.42 then
			col = ISLE.damp
		else
			col = ISLE.wet
		end
		local k = 1
		if s < -0.42 then
			local p = pathDist(X, Y)
			if p < 0.62 + rough * 0.5 + fine * 0.35 then
				col = ISLE.path
				k = if grain < 0.1 then 0.84 elseif grain > 0.93 then 1.13 else 1
			else
				k = if grain < 0.04 then 0.88 elseif grain > 0.965 then 1.1 else 1
				local wind = valueNoise(X * 0.32, Y * 0.32, 43)
				if wind > 0.52 and s < -1.05 then
					local r = (X + Y * 0.25 + valueNoise(X * 0.8, Y * 0.8, 47) * 1.3) * 2.6
					local f = r - math.floor(r)
					if valueNoise(X * 1.6, Y * 1.1, 53) > 0.36 then
						k *= if f < 0.16 then 1.1 elseif f < 0.34 then 0.87 else 1
					end
				elseif wind < 0.3 then
					k *= 0.95
				end
			end
		elseif grain > 0.96 then
			k = 1.2
		end
		return shade(col, k)
	end
	local lap = s + (valueNoise(X * 2.2, Y * 2.2, 59) - 0.5) * 0.3
	if s < 0.09 or (lap > 0.56 and lap < 0.63 and valueNoise(X * 1.3, Y * 1.3, 61) > 0.42) then
		return shade(ISLE.foam, 1)
	end
	local col = WATER[#WATER]
	for _, q in WATER do
		if s < q[1] then
			col = q
			break
		end
	end
	local r = valueNoise((X - Y) * 1.1, (X + Y) * 5, 67)
	local k = if r > 0.86 then 1.17 elseif r < 0.12 then 0.9 else 1
	if s < 1.35 and grain > 0.985 then
		k = 0.8
	end
	return shade({ col[2], col[3], col[4] }, k)
end

-- Fill a top-down RGBA buffer covering the map. `px` is pixels per tile.
function IslandPaint.fill(buf: buffer, px: number, mapSize: number)
	local w = mapSize * px
	for ty = 0, mapSize - 1 do
		for tx = 0, mapSize - 1 do
			for py = 0, px - 1 do
				for qx = 0, px - 1 do
					local X = tx + (qx + 0.5) / px
					local Y = ty + (py + 0.5) / px
					local r, g, b = IslandPaint.rgbAt(X, Y)
					local i = ((ty * px + py) * w + (tx * px + qx)) * 4
					buffer.writeu8(buf, i, r // 1)
					buffer.writeu8(buf, i + 1, g // 1)
					buffer.writeu8(buf, i + 2, b // 1)
					buffer.writeu8(buf, i + 3, 255)
				end
			end
		end
	end
end

function IslandPaint.ready(): boolean
	return corners ~= nil
end

-- js/67-islandlook.js furnishIslands: tall_grass on sand neighbours with hash2D < 0.7.
function IslandPaint.grassTiles(): { { number } }
	local out: { { number } } = {}
	local seen: { [number]: boolean } = {}
	local SIZE = Field.size
	for _, g in IslandLook.grass() do
		for _, d in { { 0, 0 }, { 1, 0 }, { 0, 1 }, { 1, 1 }, { -1, 1 } } do
			local x, y = g[1] + d[1], g[2] + d[2]
			if x >= 0 and y >= 0 and x < SIZE and y < SIZE and Field.ground(x, y) == "." then
				if IslandPaint.hashAt(x, y, 113) < 0.7 then
					local i = y * SIZE + x
					if not seen[i] then
						seen[i] = true
						table.insert(out, { x, y })
					end
				end
			end
		end
	end
	return out
end

return IslandPaint
