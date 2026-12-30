--!strict
-- Procedural Zombie Field (js/04-world.js waveLand + the spawn ring in buildWaves).
-- Same seed as the web game: mulberry32, hash2D, fbm2D, then tiles / heights / trees / river.
-- Touches nothing of a run, so the menu picture and Field.load are the same land.
export type Lane = { name: string, drop: boolean, spots: { { number } } }
export type MapData = {
	id: string?,
	size: number,
	wide: number?,
	long: number?,
	deepFrom: number?,
	home: { number }?,
	supply: { number }?,
	chestAt: { { number } }?,
	lanes: { Lane }?,
	ground: { string },
	height: { string },
	plants: { string },
	spawns: { { number } },
}

local WaveLand = {}

WaveLand.CLIENT_SAFE = true
WaveLand.SIZE = 144
WaveLand.TREE_DENSITY = 0.16
WaveLand.CLEAR_RADIUS = 9

-- js/02-core.js Math.imul in unsigned 32-bit (same helper as IslandPaint).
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

local function hash2D(ix: number, iy: number, seed: number): number
	local h = bit32.band(umul32(ix, 374761393) + umul32(iy, 668265263) + umul32(seed, 1442695041), 0xFFFFFFFF)
	h = umul32(bit32.bxor(h, bit32.rshift(h, 13)), 1274126177)
	return bit32.bxor(h, bit32.rshift(h, 16)) / 4294967296
end

local function smoothstep(t: number): number
	return t * t * (3 - 2 * t)
end

local function valueNoise2D(x: number, y: number, seed: number): number
	local ix, iy = math.floor(x), math.floor(y)
	local fx, fy = smoothstep(x - ix), smoothstep(y - iy)
	local a, b = hash2D(ix, iy, seed), hash2D(ix + 1, iy, seed)
	local c, d = hash2D(ix, iy + 1, seed), hash2D(ix + 1, iy + 1, seed)
	return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
end

local function fbm2D(x: number, y: number, seed: number, octaves: number): number
	local val, amp, freq, norm = 0, 0.5, 1, 0
	for o = 0, octaves - 1 do
		val += valueNoise2D(x * freq, y * freq, seed + o * 1013) * amp
		norm += amp
		amp *= 0.5
		freq *= 2
	end
	return val / norm
end

-- js/02-core.js mulberry32. State stays uint32; the divide matches `(t ^ (t>>>14)) >>> 0`.
local function mulberry32(seed: number): () -> number
	local a = bit32.band(seed, 0xFFFFFFFF)
	return function()
		a = bit32.band(a + 0x6D2B79F5, 0xFFFFFFFF)
		local t = umul32(bit32.bxor(a, bit32.rshift(a, 15)), bit32.bor(1, a))
		t = bit32.bxor(bit32.band(t + umul32(bit32.bxor(t, bit32.rshift(t, 7)), bit32.bor(61, t)), 0xFFFFFFFF), t)
		return bit32.bxor(t, bit32.rshift(t, 14)) / 4294967296
	end
end

local function clamp(v: number, lo: number, hi: number): number
	return math.max(lo, math.min(hi, v))
end

local function int32(n: number): number
	return bit32.band(math.floor(n), 0xFFFFFFFF)
end

export type Land = {
	map: { number },
	biome: { number },
	elev: { number },
	decks: { [number]: boolean },
	spawns: { { number } },
	home: { number },
}

function WaveLand.hash2D(ix: number, iy: number, seed: number): number
	return hash2D(ix, iy, seed)
end

function WaveLand.fbm2D(x: number, y: number, seed: number, octaves: number?): number
	return fbm2D(x, y, seed, octaves or 4)
end

function WaveLand.mulberry(seed: number): () -> number
	return mulberry32(seed)
end

function WaveLand.land(seed: number): Land
	local S = WaveLand.SIZE
	local n = S * S
	local rng = mulberry32(bit32.bxor(int32(seed), 0x5F3759DF))
	local map = table.create(n, 0)
	local biome = table.create(n, 0)
	local elev = table.create(n, 0)
	local decks: { [number]: boolean } = {}
	local cx, cy = bit32.rshift(S, 1), bit32.rshift(S, 1)

	local numMountains = if rng() < 0.35 then 2 else 1
	local mountains: { { x: number, y: number, r: number, peak: number } } = {}
	local mAngle0 = -math.pi * 0.65 + (rng() - 0.5) * 0.7
	for mi = 0, numMountains - 1 do
		local ang = if mi == 0 then mAngle0 else mAngle0 + math.pi * (0.65 + rng() * 0.5)
		local distR = 38 + rng() * 18
		table.insert(mountains, {
			x = clamp(math.round(cx + math.cos(ang) * distR), 18, S - 19),
			y = clamp(math.round(cy + math.sin(ang) * distR), 18, S - 19),
			r = 16 + rng() * 6,
			peak = 3.0 + (if rng() < 0.5 then 0.5 else 0),
		})
	end

	local snowAngle = mAngle0 + (rng() - 0.5) * 0.4
	local snowDx, snowDy = math.cos(snowAngle), math.sin(snowAngle)
	local cliffAngle = mAngle0 + math.pi * 0.85
	local cliffCx = clamp(math.round(cx + math.cos(cliffAngle) * 32), 20, S - 21)
	local cliffCy = clamp(math.round(cy + math.sin(cliffAngle) * 32), 20, S - 21)

	for y = 0, S - 1 do
		for x = 0, S - 1 do
			local i = y * S + x + 1
			if x == 0 or y == 0 or x == S - 1 or y == S - 1 then
				map[i] = 1
				continue
			end
			local dc = math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy))
			local nHill = fbm2D(x * 0.035, y * 0.035, seed + 17, 4)
			local h = 0
			if nHill > 0.54 then
				h = math.min(1.5, math.round(((nHill - 0.54) / 0.24) * 3) * 0.5)
			end
			local dCliff = math.sqrt((x - cliffCx) * (x - cliffCx) + (y - cliffCy) * (y - cliffCy))
			if dCliff < 15 + (fbm2D(x * 0.1, y * 0.1, seed + 91, 2) - 0.5) * 6 then
				h = math.max(h, if dCliff < 11 then 1.5 else 0)
			end
			for _, mt in mountains do
				local dm = math.sqrt((x - mt.x) * (x - mt.x) + (y - mt.y) * (y - mt.y))
				if dm < mt.r then
					local t = 1 - dm / mt.r
					local jitter = (fbm2D(x * 0.12, y * 0.12, seed + 211, 2) - 0.5) * 0.45
					local mh = math.max(0, math.round((t * t * mt.peak + jitter) * 2) / 2)
					h = math.max(h, math.min(3.5, mh))
				end
			end
			if dc < 13 then
				h = 0
			elseif dc < 17 then
				h = math.min(h, 0.5)
			end
			elev[i] = h
			local proj = ((x - cx) * snowDx + (y - cy) * snowDy) / (S * 0.5)
			local nSnow = fbm2D(x * 0.04, y * 0.04, seed + 503, 3)
			biome[i] = if h >= 2.0 or proj + (nSnow - 0.5) * 0.55 > 0.22 then 1 else 0
		end
	end

	local m0 = mountains[1]
	local rx = clamp(m0.x + (if m0.x < cx then 6 else -6), 8, S - 9)
	local ry = clamp(m0.y + (if m0.y < cy then 6 else -6), 8, S - 9)
	local targetX = cx + (if m0.x < cx then 55 else -55)
	local targetY = cy + (if m0.y < cy then 55 else -55)
	local riverPts: { { x: number, y: number } } = {}
	local riverSet: { [number]: boolean } = {}
	local steps = S * 2
	for st = 0, steps - 1 do
		local t = st / steps
		local baseX = rx + (targetX - rx) * t
		local baseY = ry + (targetY - ry) * t
		local wiggle = (fbm2D(t * 5.5, 1.3, seed + 709, 3) - 0.5) * 26
		local span = math.max(1, math.sqrt((targetX - rx) * (targetX - rx) + (targetY - ry) * (targetY - ry)))
		local perpX = -(targetY - ry) / span
		local perpY = (targetX - rx) / span
		local curX = clamp(baseX + perpX * wiggle, 3, S - 4)
		local curY = clamp(baseY + perpY * wiggle, 3, S - 4)
		local dCenter = math.sqrt((curX - cx) * (curX - cx) + (curY - cy) * (curY - cy))
		if dCenter < 15 then
			local push = (15 - dCenter) / math.max(0.1, dCenter)
			curX = clamp(curX + (curX - cx) * push, 3, S - 4)
			curY = clamp(curY + (curY - cy) * push, 3, S - 4)
		end
		local ix, iy = math.round(curX), math.round(curY)
		local key = iy * S + ix
		if not riverSet[key] then
			riverSet[key] = true
			table.insert(riverPts, { x = ix, y = iy })
		end
	end

	local waterfalls = 0
	local prevRiverZ = math.max(1.5, elev[riverPts[1].y * S + riverPts[1].x + 1])
	local waterfallMade = false
	for pi = 1, #riverPts do
		local pt = riverPts[pi]
		local z = math.min(prevRiverZ, elev[pt.y * S + pt.x + 1])
		if not waterfallMade and pi - 1 >= math.floor(#riverPts * 0.22) and prevRiverZ >= 1.0 then
			z = math.max(0, prevRiverZ - 1.5)
			waterfallMade = true
		end
		local drop = prevRiverZ - z
		if drop >= 0.5 and pi > 1 then
			waterfalls += 1
		end
		prevRiverZ = z
		for oy = -1, 1 do
			for ox = -1, 1 do
				if math.abs(ox) + math.abs(oy) > 1 and rng() > 0.35 then
					continue
				end
				local tx, ty = pt.x + ox, pt.y + oy
				if tx <= 1 or ty <= 1 or tx >= S - 2 or ty >= S - 2 then
					continue
				end
				if math.sqrt((tx - cx) * (tx - cx) + (ty - cy) * (ty - cy)) < 11 then
					continue
				end
				local idx = ty * S + tx + 1
				map[idx] = 11
				elev[idx] = z
			end
		end
	end
	if waterfalls == 0 and #riverPts > 10 then
		local wi = math.floor(#riverPts * 0.25)
		local wp = riverPts[wi + 1]
		for j = 1, wi do
			local p = riverPts[j]
			local idx = p.y * S + p.x + 1
			elev[idx] = math.max(elev[idx], 1.5)
		end
		elev[wp.y * S + wp.x + 1] = 0
	end

	local bridgePt: { x: number, y: number }? = nil
	local bestBd = 1e9
	for _, pt in riverPts do
		local d = math.sqrt((pt.x - cx) * (pt.x - cx) + (pt.y - cy) * (pt.y - cy))
		if d < bestBd and d > 12 then
			bestBd = d
			bridgePt = pt
		end
	end
	if bridgePt then
		for oy = -1, 1 do
			for ox = -1, 1 do
				local bx, by = bridgePt.x + ox, bridgePt.y + oy
				if bx <= 1 or by <= 1 or bx >= S - 2 or by >= S - 2 then
					continue
				end
				local key0 = by * S + bx
				if map[key0 + 1] == 11 then
					decks[key0] = true
				end
			end
		end
	end

	local densSnow = WaveLand.TREE_DENSITY * 0.72
	local clearR = WaveLand.CLEAR_RADIUS + 2
	for y = 2, S - 3 do
		for x = 2, S - 3 do
			local i = y * S + x + 1
			if map[i] ~= 0 then
				continue
			end
			if math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) <= clearR then
				continue
			end
			if elev[i] >= 2.5 then
				continue
			end
			local nTree = fbm2D(x * 0.08, y * 0.08, seed + 997, 2)
			local dens = if biome[i] == 1 then densSnow else WaveLand.TREE_DENSITY * (0.65 + nTree * 0.7)
			if rng() < dens then
				map[i] = 2
			end
		end
	end

	for y = cy - 3, cy + 3 do
		for x = cx - 3, cx + 3 do
			map[y * S + x + 1] = 9
		end
	end

	local spawns: { { number } } = {}
	for k = 0, 63 do
		local a = (k / 64) * math.pi * 2
		local r = 26 + (k % 3) * 12
		local sx = clamp(math.round(cx + math.cos(a) * r), 4, S - 5)
		local sy = clamp(math.round(cy + math.sin(a) * r), 4, S - 5)
		local idx = sy * S + sx + 1
		local t = map[idx]
		if t ~= 1 and t ~= 2 and t ~= 6 and t ~= 7 and t ~= 8 and t ~= 16 and t ~= 17 and t ~= 11 and elev[idx] <= 1.5 then
			table.insert(spawns, { sx, sy })
		end
	end
	if #spawns == 0 then
		spawns = { { cx + 22, cy }, { cx - 22, cy }, { cx, cy + 22 }, { cx, cy - 22 } }
	end

	return {
		map = map,
		biome = biome,
		elev = elev,
		decks = decks,
		spawns = spawns,
		home = { cx, cy },
	}
end

local cache: { [number]: MapData } = {}

local function digit(n: number): string
	local d = math.clamp(math.round(n * 2), 0, 9)
	return string.char(48 + d)
end

function WaveLand.toMap(seed: number): MapData
	local s = int32(seed)
	local hit = cache[s]
	if hit then
		return hit
	end
	local land = WaveLand.land(s)
	local S = WaveLand.SIZE
	-- Tile 6 chest/crate/supply are solidT not opaqueT; Field.load marks solid[] when id=="field".
	local ground, height, plants = {}, {}, {}
	for y = 0, S - 1 do
		local g, h, p = table.create(S), table.create(S), table.create(S)
		for x = 0, S - 1 do
			local i = y * S + x + 1
			local t = land.map[i]
			local ch: string
			if t == 1 then
				ch = "#"
			elseif t == 11 then
				ch = if land.decks[y * S + x] then "w" else "~"
			elseif t == 9 then
				ch = "="
			elseif land.biome[i] == 1 then
				ch = "*"
			else
				ch = "."
			end
			-- Tile 6 props are solidT, not opaqueT: Field.load marks solid[] without "#".
			g[x + 1] = ch
			h[x + 1] = digit(land.elev[i])
			p[x + 1] = if t == 2 then "a" else "."
		end
		ground[y + 1] = table.concat(g)
		height[y + 1] = table.concat(h)
		plants[y + 1] = table.concat(p)
	end
	local data: MapData = {
		id = "field",
		size = S,
		home = land.home,
		supply = { land.home[1] + 6, land.home[2] },
		ground = ground,
		height = height,
		plants = plants,
		spawns = land.spawns,
	}
	cache[s] = data
	return data
end

function WaveLand.clearCache()
	table.clear(cache)
end

return WaveLand
