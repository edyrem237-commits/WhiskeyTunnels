--!strict
-- Painted tree variant per tile. Shared by Trees.gather and CLI world-draw tests
-- so streaming uses the same cell names the identity check expects.
local TreeKind = {}

local function noise3(x: number, y: number, z: number): number
	local fn = (math :: any).noise
	if type(fn) == "function" then
		return fn(x, y, z)
	end
	-- CLI has no Perlin. Occupancy tests pass explicit cells; this only
	-- keeps TreeKind.kind from throwing when luau runs test.luau.
	local n = math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
	return (n - math.floor(n)) * 2 - 1
end

-- stands of one kind, with a few strays (client Trees.luau)
function TreeKind.kind(x: number, y: number): number
	local stray = (x * 73856093 + y * 19349663) % 97
	if stray < 24 then
		return stray % 4
	end
	local n = noise3(x / 11, y / 11, 4.2)
	return if n < -0.12 then 2 elseif n < 0.1 then 0 elseif n < 0.3 then 3 else 1
end

function TreeKind.pic(x: number, y: number, snow: boolean): string
	return `tree{TreeKind.kind(x, y)}_{if snow then 1 else 0}`
end

return TreeKind
