--!strict
-- CLI fingerprint of WaveLand, same JSON shape as tools/dump-waveland.js
local WaveLand = require("./src/shared/WaveLand")

local function int32(n: number): number
	return bit32.band(math.floor(n), 0xFFFFFFFF)
end

local function fingerprint(seed: number): { [string]: any }
	local S = WaveLand.SIZE
	local land = WaveLand.land(seed)
	local mapSum, biomeSum, elevSum, deckN = 0, 0, 0, 0
	for i = 1, S * S do
		local t = land.map[i]
		mapSum = bit32.band(mapSum + t * i, 0xFFFFFFFF)
		if mapSum >= 0x80000000 then
			mapSum -= 4294967296
		end
		biomeSum += land.biome[i]
		elevSum += land.elev[i]
	end
	for _ in land.decks do
		deckN += 1
	end
	if mapSum >= 0x80000000 then
		mapSum -= 4294967296
	end
	local cells = {}
	for _, xy in { { 1, 1 }, { 72, 72 }, { 40, 40 }, { 100, 20 }, { 20, 100 }, { 130, 130 } } do
		local x, y = xy[1], xy[2]
		local i = y * S + x + 1
		table.insert(cells, {
			x = x,
			y = y,
			t = land.map[i],
			b = land.biome[i],
			e = land.elev[i],
			d = if land.decks[y * S + x] then 1 else 0,
		})
	end
	local rng = WaveLand.mulberry(bit32.bxor(int32(seed), 0x5F3759DF))
	local rolls = { rng(), rng(), rng(), rng(), rng() }
	return {
		seed = seed,
		mapSum = mapSum,
		biomeSum = biomeSum,
		elevSum = math.round(elevSum * 1e6) / 1e6,
		deckN = deckN,
		spawnN = #land.spawns,
		spawns = { land.spawns[1], land.spawns[2], land.spawns[3], land.spawns[4], land.spawns[5], land.spawns[6], land.spawns[7], land.spawns[8] },
		lastSpawn = land.spawns[#land.spawns],
		cells = cells,
		rolls = rolls,
		hash0 = WaveLand.hash2D(10, 20, seed),
		fbm = WaveLand.fbm2D(1.2, 3.4, seed + 17, 4),
	}
end

local seeds = { 7, 1, 42, 99, 12345, 481516, 999999, 2024, 314159, 65536 }
local rows = {}
for _, s in seeds do
	table.insert(rows, fingerprint(s))
end

local function json(v: any): string
	local t = typeof(v)
	if t == "nil" then
		return "null"
	elseif t == "boolean" then
		return if v then "true" else "false"
	elseif t == "number" then
		if v ~= v then
			return "null"
		end
		if v == math.floor(v) and math.abs(v) < 1e15 then
			return tostring(v)
		end
		return string.format("%.15g", v)
	elseif t == "string" then
		return '"' .. (v :: string) .. '"'
	elseif t == "table" then
		local arr = true
		local n = 0
		for k in v do
			n += 1
			if typeof(k) ~= "number" then
				arr = false
			end
		end
		if arr then
			local parts = {}
			for i = 1, n do
				table.insert(parts, json(v[i]))
			end
			return "[" .. table.concat(parts, ",") .. "]"
		end
		local keys = {}
		for k in v do
			table.insert(keys, k)
		end
		table.sort(keys)
		local parts = {}
		for _, k in keys do
			table.insert(parts, '"' .. k .. '":' .. json(v[k]))
		end
		return "{" .. table.concat(parts, ",") .. "}"
	end
	return "null"
end

print(json(rows))
