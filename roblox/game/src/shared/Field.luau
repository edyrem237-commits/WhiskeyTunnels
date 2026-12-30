--!strict
--!native
--!optimize 2
-- The Zombie Field as tiles, and the paths the horde takes over it. No Roblox objects, so it runs in tests too.
local Data = require("./data/Field")
local Water = require("./Water")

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

local Field = {
	size = Data.size,
	spawns = Data.spawns,
	id = "field",
	home = { Data.size // 2, Data.size // 2 },
	supply = { (Data.size // 2) + 6, Data.size // 2 },
	deepFrom = nil :: number?,
	chestAt = nil :: { { number } }?,
	lanes = nil :: { Lane }?,
}

local SIZE = Data.size
local solid = table.create(SIZE * SIZE, false)
local water = table.create(SIZE * SIZE, false)
local height = table.create(SIZE * SIZE, 0)
local groundRows: { string } = Data.ground
local plantRows: { string } = Data.plants
local shore: { number }? = nil
local propSolid: { [number]: boolean } = {}
-- Web tile 6 (chest/crate/supply): solidT for arrows, not opaqueT for vision / companion los.
local shotSolid = table.create(SIZE * SIZE, false)

local function index(x: number, y: number): number
	return math.clamp(y // 1, 0, SIZE - 1) * SIZE + math.clamp(x // 1, 0, SIZE - 1) + 1
end

local function fillShore()
	if not Field.deepFrom then
		shore = nil
		return
	end
	local n = SIZE * SIZE
	local dist = table.create(n, 255)
	local todo: { number } = {}
	for i = 1, n do
		if not water[i] then
			dist[i] = 0
			table.insert(todo, i)
		end
	end
	local around = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }
	local k = 1
	while k <= #todo do
		local i = todo[k]
		k += 1
		local x, y = (i - 1) % SIZE, (i - 1) // SIZE
		for _, d in around do
			local nx, ny = x + d[1], y + d[2]
			if nx >= 0 and ny >= 0 and nx < SIZE and ny < SIZE then
				local ni = ny * SIZE + nx + 1
				if dist[ni] == 255 then
					dist[ni] = math.min(254, dist[i] + 1)
					table.insert(todo, ni)
				end
			end
		end
	end
	shore = dist
end

function Field.load(data: MapData)
	SIZE = data.size
	Field.size = SIZE
	Field.spawns = data.spawns
	Field.id = data.id or "field"
	Field.home = data.home or { SIZE // 2, SIZE // 2 }
	Field.supply = data.supply or { (SIZE // 2) + 6, SIZE // 2 }
	Field.deepFrom = data.deepFrom
	Field.chestAt = data.chestAt
	Field.lanes = data.lanes
	groundRows = data.ground
	plantRows = data.plants
	solid = table.create(SIZE * SIZE, false)
	water = table.create(SIZE * SIZE, false)
	height = table.create(SIZE * SIZE, 0)
	for y = 0, SIZE - 1 do
		for x = 0, SIZE - 1 do
			local i = y * SIZE + x + 1
			local ground = string.sub(groundRows[y + 1], x + 1, x + 1)
			local plant = string.byte(plantRows[y + 1], x + 1)
			height[i] = tonumber(string.sub(data.height[y + 1], x + 1, x + 1)) or 0
			if ground == "w" then
				height[i] += 1
			end
			water[i] = ground == "~"
			solid[i] = ground == "#" or (plant >= 97 and plant <= 122)
		end
	end
	-- js/04-world.js buildWaves addProp chest/crate + js/54-wavekit.js supply_post:
	-- those stamp map tile 6: solidT for arrows (top elev+1), not opaqueT for vision.
	-- land.map never holds 6. Do not put them in solid[]: Field.clear/companion los
	-- would hide the shot (web los is opaqueT, then the arrow dies on solidT).
	shotSolid = table.create(SIZE * SIZE, false)
	if Field.id == "field" then
		local hx, hy = Field.home[1], Field.home[2]
		local function stampShot(tx: number, ty: number)
			if tx < 0 or ty < 0 or tx >= SIZE or ty >= SIZE then
				return
			end
			shotSolid[ty * SIZE + tx + 1] = true
		end
		stampShot(hx - 3, hy - 3)
		stampShot(hx + 3, hy - 3)
		local sup = Field.supply
		stampShot(sup[1], sup[2])
	end
	fillShore()
	table.clear(propSolid)
end

function Field.ground(x: number, y: number): string
	local tx, ty = math.floor(x), math.floor(y)
	local row = groundRows[ty + 1]
	if type(row) ~= "string" then
		return "."
	end
	return string.sub(row, tx + 1, tx + 1)
end
function Field.plant(x: number, y: number): string
	local tx, ty = math.floor(x), math.floor(y)
	local row = plantRows[ty + 1]
	if type(row) ~= "string" then
		return "."
	end
	return string.sub(row, tx + 1, tx + 1)
end
-- in half steps
function Field.height(x: number, y: number): number
	return height[index(x, y)]
end
-- Web elevAt: Field.height is half-steps, m.z is blocks (SimMove.groundZ).
function Field.elev(x: number, y: number): number
	return Field.height(x, y) * 0.5
end
-- js/05-physics.js floorZAt: terrain plus a finished platform or steps (js/06-build.js fortRise).
local fortRiseAt: ((number, number) -> number)? = nil

function Field.setFortRise(fn: ((number, number) -> number)?)
	fortRiseAt = fn
end

function Field.floorZ(x: number, y: number): number
	local ez = Field.elev(x, y)
	if fortRiseAt then
		return ez + fortRiseAt(x, y)
	end
	return ez
end
-- Plant bytes a–z are trees (Field.load). Web treeTopAt falls back to 1.8 with no species.
function Field.isTree(x: number, y: number): boolean
	local ch = Field.plant(x, y)
	if not ch or ch == "" then
		return false
	end
	local b = string.byte(ch)
	return b >= 97 and b <= 122
end
-- js/05-physics.js solidTopZ: trees elev+treeTop (1.8 default), keep/towers +2.2, else +1.0.
function Field.solidTopZ(x: number, y: number): number
	local ez = Field.elev(x, y)
	if Field.isTree(x, y) then
		return ez + 1.8
	end
	return ez + 1.0
end
local fortBlock: ((number, number, boolean?) -> boolean)? = nil

Field.load(Data :: MapData)

function Field.setFortBlock(fn: ((number, number, boolean?) -> boolean)?)
	fortBlock = fn
end

function Field.clearPropSolid()
	table.clear(propSolid)
end

-- Furniture and dungeon props that occupy tiles (js/48-dungeon.js prefabSolidCells).
function Field.setPropSolid(tiles: { { number } })
	table.clear(propSolid)
	for _, t in tiles do
		propSolid[index(t[1] + 0.5, t[2] + 0.5)] = true
	end
end

function Field.baseSolid(x: number, y: number): boolean
	return solid[index(x, y)]
end

-- Web tile 6 props: projectileTerrainHit solidT, not opaqueT / los.
function Field.blocksShot(x: number, y: number): boolean
	return shotSolid[index(x, y)] == true
end

-- Crack a dungeon wall: that tile becomes open floor (js/62-delve.js breakSecret).
function Field.setOpen(x: number, y: number)
	local tx, ty = math.floor(x), math.floor(y)
	if tx < 0 or ty < 0 or tx >= SIZE or ty >= SIZE then
		return
	end
	local i = ty * SIZE + tx + 1
	solid[i] = false
	local row = groundRows[ty + 1]
	if type(row) == "string" and #row >= tx + 1 then
		groundRows[ty + 1] = string.sub(row, 1, tx) .. "." .. string.sub(row, tx + 2)
	end
end

function Field.solid(x: number, y: number, party: boolean?): boolean
	local tx, ty = math.floor(x), math.floor(y)
	if fortBlock and fortBlock(tx, ty, party == true) then
		return true
	end
	if propSolid[index(tx + 0.5, ty + 0.5)] then
		return true
	end
	return solid[index(x, y)]
end
function Field.water(x: number, y: number): boolean
	return water[index(x, y)]
end

function Field.shoreDist(x: number, y: number): number
	if not shore then
		return 0
	end
	return shore[index(x, y)]
end

function Field.deep(x: number, y: number): boolean
	local from = Field.deepFrom
	if not from then
		return false
	end
	return Field.water(x, y) and Field.shoreDist(x, y) >= from
end

-- Tiles from (x, y) in water to the nearest dry tile, looking no further than `far` (js/05-physics.js shoreGap).
function Field.shoreGap(x: number, y: number, far: number): number
	if not Field.water(x, y) then
		return 0
	end
	if shore then
		return math.min(far, Field.shoreDist(x, y))
	end
	local tx, ty = math.floor(x), math.floor(y)
	local r = math.ceil(far)
	local best = far
	for j = ty - r, ty + r do
		for i = tx - r, tx + r do
			if i < 0 or j < 0 or i >= SIZE or j >= SIZE then
				continue
			end
			if Field.water(i + 0.5, j + 0.5) then
				continue
			end
			local dx = x - math.clamp(x, i, i + 1)
			local dy = y - math.clamp(y, j, j + 1)
			local d = math.sqrt(dx * dx + dy * dy)
			if d < best then
				best = d
			end
		end
	end
	return best
end

function Field.wadeSink(x: number, y: number): number
	if not Field.water(x, y) then
		return 0
	end
	local d = Field.shoreGap(x, y, Water.wadeTiles + 1)
	local shallow = math.min(1, d / Water.wadeTiles)
	if Field.deep(x, y) then
		return shallow + (Water.deepSink - 1) * math.clamp(d - Water.wadeTiles, 0, 1)
	end
	return shallow
end

-- Whether a walker may go from one spot to the next: not into something solid, and no more than half a step up.
-- Uses Field.solid so built forts count (js/06-build.js fortStands). Terrain flow still uses the raw solid[] grid
-- so the horde can path through walls at extra cost (js/05-physics.js flowFortCost) instead of treating a killbox
-- as unpathable. `party` lets the party walk a gate the horde still chews.
-- `swim` is the player only: companions and the horde stop at deep water (js/66-deepwater.js shunsDeep).
function Field.passable(x: number, y: number, toX: number, toY: number, party: boolean?, swim: boolean?): boolean
	if Field.solid(toX, toY, party) then
		return false
	end
	if Field.deep(toX, toY) and swim ~= true then
		return false
	end
	return height[index(toX, toY)] - height[index(x, y)] <= 1
end

function Field.passableParty(x: number, y: number, toX: number, toY: number): boolean
	return Field.passable(x, y, toX, toY, true, false)
end

function Field.passablePlayer(x: number, y: number, toX: number, toY: number): boolean
	return Field.passable(x, y, toX, toY, true, true)
end

-- js/05-physics.js MOVE.walkStep / air step / stepClearZ.
local WALK_STEP = 0.51
local AIR_STEP = 0.12
local STEP_CLEAR = 0.45

-- Fort outline (js/06-build.js fortPen): true when the new spot sinks further into a piece.
local fortMove: ((number, number, number, number, number, boolean, number) -> boolean)? = nil

function Field.setFortMove(fn: ((number, number, number, number, number, boolean, number) -> boolean)?)
	fortMove = fn
end

local function onMap(x: number, y: number): boolean
	return x >= 0 and y >= 0 and x < SIZE and y < SIZE
end

-- js/05-physics.js solidAtFor: terrain and props, not forts (those use fortPen in blocked).
function Field.solidAtFor(x: number, y: number, z: number, grounded: boolean): boolean
	if not onMap(x, y) then
		return true
	end
	local ez = Field.elev(x, y)
	if Field.baseSolid(x, y) then
		local tx, ty = math.floor(x), math.floor(y)
		local jumpable = not Field.isTree(x, y) and tx > 0 and ty > 0 and tx < SIZE - 1 and ty < SIZE - 1
		if not (jumpable and z >= ez + STEP_CLEAR) then
			return true
		end
	end
	if propSolid[index(x, y)] then
		return true
	end
	local maxStep = if grounded then WALK_STEP else AIR_STEP
	local fz = Field.floorZ(x, y)
	if fz > z + maxStep then
		return true
	end
	return false
end

function Field.collides(x: number, y: number, r: number, z: number, grounded: boolean): boolean
	return Field.solidAtFor(x - r, y - r, z, grounded)
		or Field.solidAtFor(x + r, y - r, z, grounded)
		or Field.solidAtFor(x - r, y + r, z, grounded)
		or Field.solidAtFor(x + r, y + r, z, grounded)
end

local function radiusOf(o: any): number
	if type(o.r) == "number" then
		return o.r
	end
	if type(o.size) == "number" then
		return o.size
	end
	local kind = o.kind
	if type(kind) == "table" and type(kind.size) == "number" then
		return kind.size
	end
	return 0.3
end

local function partyOf(o: any): boolean
	if o.party == true then
		return true
	end
	return o.kind == nil
end

local function swimOf(o: any): boolean
	if o.swim == true then
		return true
	end
	if o.kind ~= nil then
		return false
	end
	return o.mind == nil
end

-- js/05-physics.js unstick: pull a body that already overlaps a wall back into its own tile.
local function unstick(o: any, r: number)
	local tx, ty = math.floor(o.x), math.floor(o.y)
	if r >= 0.5 or Field.baseSolid(tx + 0.5, ty + 0.5) then
		return
	end
	local m = r + 0.001
	o.x = math.min(math.max(o.x, tx + m), tx + 1 - m)
	o.y = math.min(math.max(o.y, ty + m), ty + 1 - m)
end

-- js/05-physics.js blocked: four corners + deep water + fort outlines.
function Field.blocked(o: any, x: number, y: number): boolean
	local r = radiusOf(o)
	local z = o.z
	if type(z) ~= "number" then
		z = Field.floorZ(o.x, o.y)
	end
	local gZ = Field.floorZ(o.x, o.y)
	local grounded = z <= gZ + 0.05
	if Field.collides(x, y, r, z, grounded) then
		return true
	end
	if Field.deep(x, y) and not swimOf(o) then
		return true
	end
	if fortMove and fortMove(x, y, r, o.x, o.y, partyOf(o), z) then
		return true
	end
	return false
end

-- js/05-physics.js moveBody: sub-steps, axis slide, unstick. Same radius as web o.r.
function Field.moveBody(o: any, dx: number, dy: number)
	local r = radiusOf(o)
	o.r = r
	local z = o.z
	if type(z) ~= "number" then
		z = Field.floorZ(o.x, o.y)
		o.z = z
	end
	local gZ = Field.floorZ(o.x, o.y)
	-- A body spawned at z=0 on a hill sits inside the floor (web sets elevAt on spawn). Snap up.
	if z < gZ - 0.05 then
		o.z = gZ
		z = gZ
	end
	local grounded = z <= gZ + 0.05
	if grounded and Field.collides(o.x, o.y, r, z, true) then
		unstick(o, r)
		gZ = Field.floorZ(o.x, o.y)
	end
	local mag = math.sqrt(dx * dx + dy * dy)
	local steps = if mag > 0.12 then math.min(24, math.ceil(mag / 0.1)) else 1
	local sx, sy = dx / steps, dy / steps
	for _ = 1, steps do
		if not Field.blocked(o, o.x + sx, o.y) then
			o.x += sx
			gZ = Field.floorZ(o.x, o.y)
		elseif o.vx then
			o.vx = 0
		end
		if not Field.blocked(o, o.x, o.y + sy) then
			o.y += sy
			gZ = Field.floorZ(o.x, o.y)
		elseif o.vy then
			o.vy = 0
		end
		z = o.z or z
		if grounded and math.abs(gZ - z) <= WALK_STEP and gZ ~= z then
			o.z = gZ
			z = gZ
			gZ = Field.floorZ(o.x, o.y)
		end
	end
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

-- js/05-physics.js los / losZ: eye-height 0.85, opaque walls/trees, cliffs.
-- opaqueT is t===1|2|7|8|16; on the field that is ground "#" and plant trees.
function Field.los(ax: number, ay: number, bx: number, by: number): boolean
	local az = Field.elev(ax, ay) + 0.85
	local bz = Field.elev(bx, by) + 0.85
	local dx, dy, dz = bx - ax, by - ay, bz - az
	local d = math.sqrt(dx * dx + dy * dy)
	local n = math.max(1, math.ceil(d / 0.25))
	for i = 1, n - 1 do
		local f = i / n
		local rx, ry, rz = ax + dx * f, ay + dy * f, az + dz * f
		local ez = Field.elev(rx, ry)
		local tree = Field.isTree(rx, ry)
		local wall = Field.ground(rx, ry) == "#"
		if (tree or wall) and ez + (if tree then 1.8 else 1.0) > rz then
			return false
		end
		if ez >= rz + 0.15 then
			return false
		end
	end
	return true
end

export type Flow = { [number]: number }
local AROUND = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }
local INF = 1e9
local fortCost: ((number, number) -> number)? = nil

-- js/05-physics.js flowCost: wading is slow, so paths prefer a bridge or the bank
-- when that is quicker. Deep water is already unwalkable above (handoff). Diagonals
-- pay 1.414 like web `flowCost * (k > 3 ? 1.414 : 1)`.
local function flowTileCost(n: number): number
	if not water[n] then
		return 1
	end
	local mul = Water.speed
	if mul <= 0 then
		return 1
	end
	return 1 / mul
end

function Field.setFortCost(fn: ((number, number) -> number)?)
	fortCost = fn
end

export type FlowRun = {
	nextTile: { number },
	cost: { number },
	heapI: { number },
	heapD: { number },
	hn: number,
	reach: number,
	done: boolean,
}

local function heapPush(run: FlowRun, i: number, d: number)
	run.hn += 1
	local k = run.hn
	local heapI, heapD = run.heapI, run.heapD
	while k > 1 do
		local p = k // 2
		if heapD[p] <= d then
			break
		end
		heapI[k], heapD[k] = heapI[p], heapD[p]
		k = p
	end
	heapI[k], heapD[k] = i, d
end

local function heapPop(run: FlowRun): (number, number)
	local heapI, heapD = run.heapI, run.heapD
	local i, d = heapI[1], heapD[1]
	local n = run.hn
	run.hn = n - 1
	if n <= 1 then
		return i, d
	end
	local lastI, lastD = heapI[n], heapD[n]
	local k = 1
	while true do
		local m = k * 2
		if m > run.hn then
			break
		end
		if m + 1 <= run.hn and heapD[m + 1] < heapD[m] then
			m += 1
		end
		if heapD[m] >= lastD then
			break
		end
		heapI[k], heapD[k] = heapI[m], heapD[m]
		k = m
	end
	heapI[k], heapD[k] = lastI, lastD
	return i, d
end

function Field.flowBegin(targets: { { x: number, y: number } }, reach: number): FlowRun
	local n = SIZE * SIZE
	local nextTile = table.create(n, 0)
	local cost = table.create(n, INF)
	local run: FlowRun = {
		nextTile = nextTile,
		cost = cost,
		heapI = table.create(4096, 0),
		heapD = table.create(4096, 0),
		hn = 0,
		reach = reach,
		done = false,
	}
	for _, t in targets do
		local i = index(t.x, t.y)
		if cost[i] > 0 then
			cost[i] = 0
			nextTile[i] = i
			heapPush(run, i, 0)
		end
	end
	return run
end

function Field.flowStep(run: FlowRun, steps: number): Flow?
	if run.done then
		return nil
	end
	local nextTile, cost = run.nextTile, run.cost
	while run.hn > 0 and steps > 0 do
		local i, d = heapPop(run)
		steps -= 1
		if d > cost[i] + 1e-6 then
			continue
		end
		if d >= run.reach then
			continue
		end
		local x, y = (i - 1) % SIZE, (i - 1) // SIZE
		local hereCost = if fortCost then fortCost(x, y) else 0
		for k = 1, 8 do
			local dx, dy = AROUND[k][1], AROUND[k][2]
			local nx, ny = x + dx, y + dy
			if nx >= 0 and ny >= 0 and nx < SIZE and ny < SIZE then
				local n = ny * SIZE + nx + 1
				if not solid[n] and not (Field.deepFrom ~= nil and water[n] and shore and shore[n] >= (Field.deepFrom :: number)) and height[i] - height[n] <= 1 then
					local sideA, sideB = y * SIZE + nx + 1, ny * SIZE + x + 1
					if k <= 4 or not (solid[sideA] or solid[sideB] or height[sideA] - height[n] > 1 or height[sideB] - height[n] > 1) then
						-- Pay breach cost once when stepping onto a standing piece from open ground.
						local extra = 0
						if fortCost then
							local onto = fortCost(nx, ny)
							if onto > 0 and hereCost <= 0 then
								extra = onto
							end
						end
						local nd = d + extra + flowTileCost(n) * (if k > 4 then 1.414 else 1)
						if nd < cost[n] then
							cost[n] = nd
							nextTile[n] = i
							heapPush(run, n, nd)
						end
					end
				end
			end
		end
	end
	if run.hn == 0 then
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
