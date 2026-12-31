--!strict
-- Tree / prop occupancy around a camera tile. Same gather window as Trees.luau
-- so streaming tests and web occupancy goldens compare the same set.
local Field = require("./Field")
local TreeKind = require("./TreeKind")

local WorldDraw = {}

WorldDraw.ROUND = 17
WorldDraw.DOWN = 11
WorldDraw.ACROSS = 21

export type TreeSpot = { x: number, y: number, kind: number, cell: string, snow: boolean }

function WorldDraw.treeCell(x: number, y: number): (string, number, boolean)
	local snow = Field.ground(x, y) == "*"
	local k = TreeKind.kind(x, y)
	return TreeKind.pic(x, y, snow), k, snow
end

function WorldDraw.showsTree(x: number, y: number): boolean
	-- Web map[i]===2. Field.solid also includes forts/props — those must not
	-- take a tree cell when a panel is recycled.
	return Field.isTree(x, y)
end

function WorldDraw.treesAround(spotX: number, spotY: number, roundN: number?, downN: number?): { TreeSpot }
	local round = roundN or WorldDraw.ROUND
	local down = downN or WorldDraw.DOWN
	local out: { TreeSpot } = {}
	local size = Field.size
	for y = math.max(0, spotY - round), math.min(size - 1, spotY + round + down) do
		for x = math.max(0, spotX - round), math.min(size - 1, spotX + round + down) do
			if math.abs((x - spotX) - (y - spotY)) < WorldDraw.ACROSS and WorldDraw.showsTree(x, y) then
				local cell, kind, snow = WorldDraw.treeCell(x, y)
				table.insert(out, { x = x, y = y, kind = kind, cell = cell, snow = snow })
			end
		end
	end
	return out
end

return WorldDraw
