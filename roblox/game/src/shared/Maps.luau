--!strict
-- Zombie Waves maps on the menu. Procedural field from WaveLand(seed) and The Islands.
local FieldData = require("./data/Field")
local Islands = require("./data/Islands")
local WaveLand = require("./WaveLand")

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

local Maps = {}

Maps.field = FieldData :: MapData
if not Maps.field.id then
	(Maps.field :: any).id = "field"
end

Maps.islands = Islands :: MapData

-- Packed Field.json is waveLand(7) from an older export. Live runs use WaveLand.toMap(seed)
-- so the menu seed, the preview, and Field.load are the same land.
function Maps.get(id: string?, seed: number?): MapData
	if id == "islands" then
		return Maps.islands
	end
	local s = if type(seed) == "number" then seed else 7
	return WaveLand.toMap(s)
end

function Maps.ids(): { string }
	return { "field", "islands" }
end

function Maps.label(id: string): string
	return if id == "islands" then "The Islands" else "Zombie Field"
end

-- maps.json islands.ships. Kind, tile, height, heading, and whether zombies leave it.
function Maps.ships(id: string?): { any }
	if id ~= "islands" then
		return {}
	end
	return {
		{ kind = "afloat", x = 31, y = 72, z = 0, face = 1.5708, drop = false, turn = -1, fell = 0 },
		{ kind = "small", x = 93, y = 121, z = 4.5, face = 1.5708, drop = true, turn = -1, fell = 0 },
		{ kind = "large", x = 120.5, y = 77, z = 6, face = 1.5708, drop = true, turn = -1, fell = 0 },
		{ kind = "small", x = 132.5, y = 35.5, z = 4.5, face = 1.5708, drop = true, turn = -1, fell = 0 },
	}
end

return Maps
