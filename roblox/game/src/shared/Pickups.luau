--!strict
-- Weapons on the ground (js/24-flooritems.js, js/54-wavekit.js giveOrDrop).
local Config = require("./Config")

export type Pickup = { id: number, x: number, y: number, item: string }

local Pickups = {}

Pickups.REACH = 1.3
Pickups.PACK_MAX = 24

function Pickups.near(list: { Pickup }, x: number, y: number): Pickup?
	local best: Pickup? = nil
	local bestD = Pickups.REACH
	for _, p in list do
		local d = math.sqrt((p.x - x) ^ 2 + (p.y - y) ^ 2)
		if d < bestD then
			bestD = d
			best = p
		end
	end
	return best
end

function Pickups.nearMember(list: { Pickup }, m: { x: number, y: number }): Pickup?
	return Pickups.near(list, m.x, m.y)
end

-- keep pickups inside replicated horde radius
function Pickups.prune(list: { Pickup }, x: number, y: number)
	local far = Config.near + 2
	local i = 1
	while i <= #list do
		local p = list[i]
		if math.abs(p.x - x) > far or math.abs(p.y - y) > far then
			table.remove(list, i)
		else
			i += 1
		end
	end
end

return Pickups