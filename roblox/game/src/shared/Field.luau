--!strict
--!native
--!optimize 2
-- The Zombie Field as tiles, and the paths the horde takes over it. No Roblox objects, so it runs in tests too.
local Data = require("./data/Field")

local SIZE = Data.size
local Field = { size = SIZE, spawns = Data.spawns }

local solid = table.create(SIZE * SIZE, false)
local water = table.create(SIZE * SIZE, false)
local height = table.create(SIZE * SIZE, 0)
for y = 0, SIZE - 1 do
	for x = 0, SIZE - 1 do
		local i = y * SIZE + x + 1
		local ground = string.sub(Data.ground[y + 1], x + 1, x + 1)
		local plant = string.byte(Data.plants[y + 1], x + 1)
		height[i] = tonumber(string.sub(Data.height[y + 1], x + 1, x + 1)) or 0
		-- a bridge lies half a step over the river
		if ground == "w" then
			height[i] += 1
		end
		water[i] = ground == "~"
		-- small letters are trees
		solid[i] = ground == "#" or (plant >= 97 and plant <= 122)
	end
end

local function index(x: number, y: number): number
	return math.clamp(y // 1, 0, SIZE - 1) * SIZE + math.clamp(x // 1, 0, SIZE - 1) + 1
end

function Field.ground(x: number, y: number): string
	return string.sub(Data.ground[y + 1], x + 1, x + 1)
end
function Field.plant(x: number, y: number): string
	return string.sub(Data.plants[y + 1], x + 1, x + 1)
end
-- in half steps
function Field.height(x: number, y: number): number
	return height[index(x, y)]
end
local fortBlock: ((number, number) -> boolean)? = nil

function Field.setFortBlock(fn: ((number, number) -> boolean)?)
	fortBlock = fn
end

function Field.solid(x: number, y: number): boolean
	local tx, ty = math.floor(x), math.floor(y)
	if fortBlock and fortBlock(tx, ty) then
		return true
	end
	return solid[index(x, y)]
end
function Field.water(x: number, y: number): boolean
	return water[index(x, y)]
end

-- Whether a walker may go from one spot to the next: not into something solid, and no more than half a step up.
function Field.passable(x: number, y: number, toX: number, toY: number): boolean
	local to = index(toX, toY)
	return not solid[to] and height[to] - height[index(x, y)] <= 1
end

-- Whether nothing solid stands between two spots.
function Field.clear(x: number, y: number, toX: number, toY: number): boolean
	local dx, dy = toX - x, toY - y
	local n = math.ceil(math.sqrt(dx * dx + dy * dy) / 0.2)
	for k = 1, n - 1 do
		if solid[index(x + dx * k / n, y + dy * k / n)] then
			return false
		end
	end
	return true
end

export type Flow = { [number]: number }
local AROUND = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }

-- For every tile within reach of a target, the tile to walk to next. Spreads out from the targets.
function Field.flow(targets: { { x: number, y: number } }, reach: number): Flow
	local nextTile = table.create(SIZE * SIZE, 0)
	local queue, far = table.create(4096, 0), table.create(4096, 0)
	local head, tail = 1, 0
	for _, t in targets do
		local i = index(t.x, t.y)
		if nextTile[i] == 0 then
			tail += 1
			queue[tail], far[tail], nextTile[i] = i, 0, i
		end
	end
	while head <= tail do
		local i, d = queue[head], far[head]
		head += 1
		if d < reach then
			local x, y = (i - 1) % SIZE, (i - 1) // SIZE
			for k = 1, 8 do
				local dx, dy = AROUND[k][1], AROUND[k][2]
				local nx, ny = x + dx, y + dy
				if nx >= 0 and ny >= 0 and nx < SIZE and ny < SIZE then
					local n = ny * SIZE + nx + 1
					-- walked the other way round: from n up or down to i
					if nextTile[n] == 0 and not solid[n] and height[i] - height[n] <= 1 then
						local sideA, sideB = y * SIZE + nx + 1, ny * SIZE + x + 1
						-- no cutting corners past trees or ledges
						if k <= 4 or not (solid[sideA] or solid[sideB] or height[sideA] - height[n] > 1 or height[sideB] - height[n] > 1) then
							nextTile[n] = i
							tail += 1
							queue[tail], far[tail] = n, d + 1
						end
					end
				end
			end
		end
	end
	return nextTile
end

-- The middle of the tile a walker at (x, y) should head for, or nothing when no path leads on.
function Field.follow(flow: Flow, x: number, y: number): (number?, number?)
	local to = flow[index(x, y)]
	if not to or to == 0 then
		return nil, nil
	end
	return (to - 1) % SIZE + 0.5, (to - 1) // SIZE + 0.5
end

export type Box = { x: number, y: number, wide: number, long: number, ground: string, height: number }
-- The ground as few flat boxes: neighbouring tiles of one kind and height put together.
function Field.boxes(): { Box }
	local done = table.create(SIZE * SIZE, false)
	local function same(x: number, y: number, ground: string, high: number): boolean
		return x < SIZE
			and y < SIZE
			and not done[y * SIZE + x + 1]
			and height[y * SIZE + x + 1] == high
			and Field.ground(x, y) == ground
	end
	local boxes: { Box } = {}
	for y = 0, SIZE - 1 do
		for x = 0, SIZE - 1 do
			if not done[y * SIZE + x + 1] then
				local ground, high = Field.ground(x, y), height[y * SIZE + x + 1]
				local wide, long = 1, 1
				while same(x + wide, y, ground, high) do
					wide += 1
				end
				while true do
					local whole = true
					for k = x, x + wide - 1 do
						whole = whole and same(k, y + long, ground, high)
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
				table.insert(boxes, { x = x, y = y, wide = wide, long = long, ground = ground, height = high })
			end
		end
	end
	return boxes
end

return Field
