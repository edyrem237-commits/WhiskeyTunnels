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
-- Uses Field.solid so built forts count (js/06-build.js fortStands). Terrain flow still uses the raw solid[] grid
-- so the horde paths at walls and then chews them instead of treating a killbox as unpathable.
function Field.passable(x: number, y: number, toX: number, toY: number): boolean
	if Field.solid(toX, toY) then
		return false
	end
	return height[index(toX, toY)] - height[index(x, y)] <= 1
end

-- Whether nothing solid stands between two spots.
function Field.clear(x: number, y: number, toX: number, toY: number): boolean
	local dx, dy = toX - x, toY - y
	local n = math.ceil(math.sqrt(dx * dx + dy * dy) / 0.2)
	for k = 1, n - 1 do
		if Field.solid(x + dx * k / n, y + dy * k / n) then
			return false
		end
	end
	return true
end

export type Flow = { [number]: number }
local AROUND = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }

export type FlowRun = {
	nextTile: { number },
	queue: { number },
	far: { number },
	head: number,
	tail: number,
	reach: number,
	done: boolean,
}

local function flowEnqueue(run: FlowRun, i: number, d: number)
	local nextTile, queue, far = run.nextTile, run.queue, run.far
	if nextTile[i] ~= 0 then
		return
	end
	run.tail += 1
	queue[run.tail], far[run.tail], nextTile[i] = i, d, i
end

function Field.flowBegin(targets: { { x: number, y: number } }, reach: number): FlowRun
	local nextTile = table.create(SIZE * SIZE, 0)
	local run: FlowRun = {
		nextTile = nextTile,
		queue = table.create(4096, 0),
		far = table.create(4096, 0),
		head = 1,
		tail = 0,
		reach = reach,
		done = false,
	}
	for _, t in targets do
		flowEnqueue(run, index(t.x, t.y), 0)
	end
	return run
end

function Field.flowStep(run: FlowRun, steps: number): Flow?
	if run.done then
		return nil
	end
	local nextTile, queue, far = run.nextTile, run.queue, run.far
	while run.head <= run.tail and steps > 0 do
		local i, d = queue[run.head], far[run.head]
		run.head += 1
		steps -= 1
		if d < run.reach then
			local x, y = (i - 1) % SIZE, (i - 1) // SIZE
			for k = 1, 8 do
				local dx, dy = AROUND[k][1], AROUND[k][2]
				local nx, ny = x + dx, y + dy
				if nx >= 0 and ny >= 0 and nx < SIZE and ny < SIZE then
					local n = ny * SIZE + nx + 1
					if nextTile[n] == 0 and not solid[n] and height[i] - height[n] <= 1 then
						local sideA, sideB = y * SIZE + nx + 1, ny * SIZE + x + 1
						if k <= 4 or not (solid[sideA] or solid[sideB] or height[sideA] - height[n] > 1 or height[sideB] - height[n] > 1) then
							nextTile[n] = i
							run.tail += 1
							queue[run.tail], far[run.tail] = n, d + 1
						end
					end
				end
			end
		end
	end
	if run.head > run.tail then
		run.done = true
		return nextTile
	end
	return nil
end

Field.FLOW_STEPS = 2000

function Field.flow(targets: { { x: number, y: number } }, reach: number): Flow
	local run = Field.flowBegin(targets, reach)
	while true do
		local f = Field.flowStep(run, math.huge)
		if f then
			return f
		end
	end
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
