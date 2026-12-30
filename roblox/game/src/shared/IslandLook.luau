--!strict
-- The Islands' sand, shore, water bands and plank walks (js/67-islandlook.js). Picture only:
-- collisions still come from Field tiles. Colours are ISLE from the web look.
local Field = require("./Field")

local IslandLook = {}

-- js/67-islandlook.js ISLE as r,g,b. World turns these into Color3 (this module is CLI-safe).
export type Rgb = { number }
local ISLE: { [string]: Rgb } = {
	sand = { 168, 150, 112 },
	damp = { 148, 131, 95 },
	wet = { 118, 104, 72 },
	path = { 140, 122, 88 },
	foam = { 207, 207, 189 },
	plank = { 117, 96, 63 },
	rock = { 107, 102, 92 },
	shallows = { 141, 148, 120 },
	water1 = { 102, 133, 125 },
	water2 = { 75, 112, 118 },
	water3 = { 57, 96, 108 },
	deep = { 33, 63, 78 },
}

-- maps.json islands.look.paths — dirt tracks that should not look like open sand.
local PATHS: { { number } } = {
	{ 77, 80, 84, 80.5 },
	{ 84, 80.5, 98, 80.5 },
	{ 84, 80.5, 87.5, 88 },
	{ 87.5, 88, 94, 87 },
	{ 81.5, 88, 87.5, 88 },
	{ 86, 91, 91, 97 },
	{ 104, 30, 101, 31.5 },
	{ 48, 71, 60, 73 },
	{ 60, 73, 72, 68 },
	{ 60, 73, 71, 80 },
	{ 103, 81, 110, 76 },
	{ 110, 76, 111, 68 },
	{ 92, 109, 101, 117 },
	{ 101, 117, 106, 120 },
	{ 134, 32, 141, 32 },
	{ 141, 32, 142, 38 },
}

export type Piece = { id: string, x: number, y: number, rot: number, tint: number, state: string? }

-- maps.json islands.look.pieces. Used as scenery; Field collisions stay as authored.
local PIECES: { Piece } = {
	{ id = "mooring_post", x = 120, y = 35, rot = 0, tint = 0 },
	{ id = "mooring_post", x = 124, y = 35, rot = 0, tint = 0 },
	{ id = "mooring_post", x = 124, y = 41, rot = 0, tint = 0 },
	{ id = "rope_coil", x = 122, y = 35, rot = 0, tint = 0 },
	{ id = "dock_crane", x = 120, y = 42, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 122, y = 37, rot = 0, tint = 0 },
	{ id = "baggage_cart", x = 115, y = 38, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 119, y = 38, rot = 0, tint = 0 },
	{ id = "queue_rail", x = 110, y = 39, rot = 0, tint = 0 },
	{ id = "queue_rail", x = 110, y = 40, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 113, y = 41, rot = 0, tint = 0 },
	{ id = "check_gate", x = 107, y = 38, rot = 0, tint = 0 },
	{ id = "check_gate", x = 107, y = 41, rot = 0, tint = 0 },
	{ id = "quarantine_flag", x = 109, y = 34, rot = 0, tint = 0 },
	{ id = "wash_trough", x = 104, y = 41, rot = 0, tint = 0 },
	{ id = "registry_desk", x = 104, y = 38, rot = 0, tint = 0 },
	{ id = "shore_hut", x = 79, y = 26, rot = 0, tint = 1 },
	{ id = "shore_hut", x = 88, y = 26, rot = 0, tint = 2 },
	{ id = "shore_hut", x = 97, y = 26, rot = 0, tint = 0 },
	{ id = "waiting_bench", x = 91, y = 37, rot = 0, tint = 0 },
	{ id = "waiting_bench", x = 91, y = 39, rot = 0, tint = 0 },
	{ id = "waiting_bench", x = 91, y = 41, rot = 0, tint = 0 },
	{ id = "waiting_bench", x = 80, y = 37, rot = 0, tint = 0 },
	{ id = "waiting_bench", x = 80, y = 39, rot = 0, tint = 0 },
	{ id = "luggage", x = 94, y = 39, rot = 0, tint = 0 },
	{ id = "luggage", x = 83, y = 37, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 97, y = 35, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 86, y = 43, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 84, y = 28, rot = 0, tint = 0 },
	{ id = "fuel_drums", x = 77, y = 28, rot = 0, tint = 0 },
	{ id = "quarantine_flag", x = 93, y = 29, rot = 0, tint = 0 },
	{ id = "sick_cart", x = 80, y = 43, rot = 0, tint = 0 },
	{ id = "sick_ward", x = 75, y = 45, rot = 0, tint = 0 },
	{ id = "covered_bodies", x = 81, y = 53, rot = 0, tint = 0 },
	{ id = "barricade", x = 71, y = 44, rot = 0, tint = 0 },
	{ id = "barricade", x = 73, y = 44, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 74, y = 42, rot = 0, tint = 0 },
	{ id = "baggage_cart", x = 71, y = 41, rot = 0, tint = 0 },
	{ id = "luggage", x = 73, y = 46, rot = 0, tint = 0 },
	{ id = "winch", x = 71, y = 49, rot = 0, tint = 0 },
	{ id = "fuel_drums", x = 71, y = 53, rot = 0, tint = 0 },
	{ id = "cut_rope", x = 71, y = 58, rot = 0, tint = 0 },
	{ id = "mooring_mast", x = 75, y = 55, rot = 0, tint = 0 },
	{ id = "mooring_post", x = 92, y = 68, rot = 0, tint = 0 },
	{ id = "mooring_post", x = 101, y = 68, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 98, y = 69, rot = 0, tint = 0 },
	{ id = "fuel_drums", x = 94, y = 69, rot = 0, tint = 0 },
	{ id = "rope_coil", x = 92, y = 70, rot = 0, tint = 0 },
	{ id = "baggage_cart", x = 95, y = 63, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 98, y = 60, rot = 0, tint = 0 },
	{ id = "dock_lamp", x = 95, y = 51, rot = 0, tint = 0 },
	{ id = "net_rack", x = 90, y = 48, rot = 0, tint = 0 },
	{ id = "boat", x = 90, y = 52, rot = 1, tint = 0 },
	{ id = "shore_rocks", x = 110, y = 27, rot = 0, tint = 0 },
	{ id = "driftwood", x = 102, y = 18, rot = 0, tint = 0 },
	{ id = "sick_tent", x = 60, y = 77, rot = 0, tint = 0, state = "burnt" },
	{ id = "quarantine_flag", x = 65, y = 77, rot = 0, tint = 0 },
	{ id = "graves", x = 63, y = 83, rot = 0, tint = 0 },
	{ id = "sick_cart", x = 68, y = 80, rot = 0, tint = 0 },
	{ id = "shore_rocks", x = 50, y = 79, rot = 0, tint = 0 },
	{ id = "driftwood", x = 63, y = 91, rot = 0, tint = 0 },
	{ id = "lighthouse", x = 81, y = 86, rot = 0, tint = 0 },
	{ id = "shore_hut", x = 90, y = 80, rot = 0, tint = 1 },
	{ id = "fuel_drums", x = 83, y = 80, rot = 0, tint = 0 },
	{ id = "net_rack", x = 94, y = 86, rot = 0, tint = 0 },
	{ id = "steam_wreck", x = 82, y = 92, rot = 0, tint = 0 },
	{ id = "shore_rocks", x = 80, y = 93, rot = 0, tint = 0 },
	{ id = "shore_rocks", x = 92, y = 91, rot = 0, tint = 0 },
	{ id = "luggage", x = 88, y = 90, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 91, y = 87, rot = 0, tint = 0 },
	{ id = "fallen_airship", x = 105, y = 82, rot = 0, tint = 0 },
	{ id = "luggage", x = 113, y = 79, rot = 0, tint = 0 },
	{ id = "luggage", x = 109, y = 80, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 106, y = 75, rot = 0, tint = 0 },
	{ id = "shore_rocks", x = 112, y = 69, rot = 0, tint = 0 },
	{ id = "driftwood", x = 127, y = 73, rot = 0, tint = 0 },
	{ id = "signal_tower", x = 103, y = 111, rot = 0, tint = 0 },
	{ id = "fuel_drums", x = 100, y = 112, rot = 0, tint = 0 },
	{ id = "dock_stores", x = 104, y = 117, rot = 0, tint = 0 },
	{ id = "net_rack", x = 101, y = 122, rot = 0, tint = 0 },
	{ id = "boat", x = 97, y = 124, rot = 0, tint = 0 },
	{ id = "shore_rocks", x = 113, y = 114, rot = 0, tint = 0 },
	{ id = "driftwood", x = 84, y = 130, rot = 0, tint = 0 },
	{ id = "wash_trough", x = 136, y = 35, rot = 0, tint = 0 },
	{ id = "sick_cart", x = 136, y = 33, rot = 0, tint = 0 },
	{ id = "sick_ward", x = 138, y = 27, rot = 0, tint = 0 },
	{ id = "covered_bodies", x = 141, y = 33, rot = 0, tint = 0 },
	{ id = "graves", x = 150, y = 27, rot = 0, tint = 0 },
}

-- maps.json islands.look.grass. furnishIslands stamps tall_grass on sand neighbours.
local GRASS: { { number } } = {
	{ 105, 25 },
	{ 110, 29 },
	{ 95, 28 },
	{ 107, 43 },
	{ 78, 87 },
	{ 94, 83 },
	{ 93, 90 },
	{ 86, 91 },
	{ 76, 24 },
	{ 70, 42 },
	{ 83, 51 },
	{ 100, 52 },
	{ 53, 80 },
	{ 67, 85 },
	{ 58, 67 },
	{ 69, 76 },
	{ 115, 70 },
	{ 106, 72 },
	{ 108, 87 },
	{ 107, 113 },
	{ 98, 123 },
	{ 109, 118 },
	{ 101, 131 },
	{ 145, 34 },
}

local SIZE: { [string]: { number } } = {
	shore_hut = { 3.2, 3.2, 2.4 },
	sick_ward = { 4.2, 3.4, 2.6 },
	sick_tent = { 3.4, 3.4, 1.8 },
	lighthouse = { 2.2, 2.2, 7.2 },
	signal_tower = { 4, 4, 4.2 },
	dock_crane = { 2.4, 2.0, 4.2 },
	dock_stores = { 2.4, 2.0, 1.6 },
	fallen_airship = { 6.0, 3.2, 2.2 },
	steam_wreck = { 4.4, 2.6, 1.8 },
	mooring_mast = { 0.7, 0.7, 5.4 },
	mooring_post = { 0.45, 0.45, 1.5 },
	dock_lamp = { 0.28, 0.28, 2.4 },
	queue_rail = { 1.6, 0.22, 0.9 },
	check_gate = { 1.8, 0.4, 1.6 },
	waiting_bench = { 1.6, 0.5, 0.55 },
	baggage_cart = { 1.5, 0.9, 0.9 },
	sick_cart = { 1.6, 0.9, 0.9 },
	fuel_drums = { 1.2, 1.2, 0.9 },
	luggage = { 0.8, 0.6, 0.5 },
	rope_coil = { 0.9, 0.9, 0.4 },
	barricade = { 1.8, 0.5, 1.1 },
	winch = { 1.1, 1.1, 1.2 },
	net_rack = { 1.6, 0.5, 1.4 },
	boat = { 3.2, 1.3, 0.7 },
	shore_rocks = { 1.8, 1.4, 0.9 },
	driftwood = { 1.6, 0.5, 0.35 },
	graves = { 1.2, 0.7, 0.4 },
	covered_bodies = { 1.6, 0.8, 0.35 },
	quarantine_flag = { 0.2, 0.2, 2.8 },
	wash_trough = { 1.4, 0.6, 0.5 },
	registry_desk = { 1.4, 0.7, 0.9 },
	cut_rope = { 1.2, 0.3, 0.15 },
}

local function pathDist(x: number, y: number): number
	local best = 99
	for _, p in PATHS do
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

function IslandLook.active(): boolean
	return Field.id == "islands"
end

function IslandLook.colorOf(band: string): Rgb
	return ISLE[band] or ISLE.sand
end

function IslandLook.textureName(band: string): string
	if band == "plank" then
		return "bridge"
	end
	if band == "foam" or band == "shallows" or band == "water1" or band == "water2" or band == "water3" or band == "deep" then
		return "water"
	end
	if band == "path" or band == "wet" or band == "damp" or band == "sand" then
		return "sand"
	end
	if band == "rock" then
		return "road"
	end
	return "sand"
end

function IslandLook.band(x: number, y: number): string
	local g = Field.ground(x, y)
	-- Web islandTile: type 9 (road `=`) and piers (`w`) are islandPlanks.
	if g == "w" or g == "=" then
		return "plank"
	end
	if g == "#" then
		return "rock"
	end
	if Field.water(x, y) then
		local d = Field.shoreDist(x, y)
		if d <= 1 then
			return "foam"
		elseif d <= 2 then
			return "shallows"
		elseif d <= 3 then
			return "water1"
		elseif d <= 5 then
			return "water2"
		elseif d <= 8 then
			return "water3"
		end
		return "deep"
	end
	if pathDist(x + 0.5, y + 0.5) < 0.85 then
		return "path"
	end
	local wetN = 0
	for dy = -1, 1 do
		for dx = -1, 1 do
			if not (dx == 0 and dy == 0) and Field.water(x + dx, y + dy) then
				wetN += 1
			end
		end
	end
	if wetN >= 3 then
		return "wet"
	end
	if wetN >= 1 then
		return "damp"
	end
	return "sand"
end

export type Box = { x: number, y: number, wide: number, long: number, ground: string, height: number, band: string }

-- Deep ocean may merge; the shore is one tile so IslandPaint can colour each cell.
function IslandLook.boxes(): { Box }
	local SIZE = Field.size
	local function maxFor(band: string): number
		return if band == "deep" then 12 else 1
	end
	local done = table.create(SIZE * SIZE, false)
	local function same(x: number, y: number, band: string, high: number): boolean
		return x < SIZE
			and y < SIZE
			and not done[y * SIZE + x + 1]
			and Field.height(x, y) == high
			and IslandLook.band(x, y) == band
	end
	local boxes: { Box } = {}
	for y = 0, SIZE - 1 do
		for x = 0, SIZE - 1 do
			if not done[y * SIZE + x + 1] then
				local band, high = IslandLook.band(x, y), Field.height(x, y)
				local g = Field.ground(x, y)
				local MAX = maxFor(band)
				local wide, long = 1, 1
				while wide < MAX and same(x + wide, y, band, high) do
					wide += 1
				end
				while long < MAX do
					local whole = true
					for k = x, x + wide - 1 do
						whole = whole and same(k, y + long, band, high)
					end
					if not whole then
						break
					end
					long += 1
				end
				for v = y, y + long - 1 do
					for u = x, x + wide - 1 do
						done[v * SIZE + u + 1] = true
					end
				end
				table.insert(boxes, { x = x, y = y, wide = wide, long = long, ground = g, height = high, band = band })
			end
		end
	end
	return boxes
end

function IslandLook.pieces(): { Piece }
	return PIECES
end

function IslandLook.grass(): { { number } }
	return GRASS
end

function IslandLook.propSize(id: string): { number }
	return SIZE[id] or { 1.1, 1.1, 0.9 }
end

function IslandLook.paths(): { { number } }
	return PATHS
end

function IslandLook.isle(): { [string]: Rgb }
	return ISLE
end

return IslandLook
