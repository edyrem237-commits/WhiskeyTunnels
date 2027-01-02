--!strict
--!native
--!optimize 2
-- Fire on the ground, which spells leave and which spreads over grass (igniteTile and updateFireTiles in js/08-magic.js in
-- the web game). Trees do not catch here.
local ClassPaths = require("./ClassPaths")
local Common = require("./Common")
local Field = require("./Field")
local Numbers = require("./data/Numbers")

local F, M = Numbers.companions.fire, Numbers.companions.magic
local SIZE = Field.size
local TICK = 0.5
type Run = Common.Run
type Member = Common.Member

local Fire = {}

local function place(x: number, y: number): number
	return y // 1 * SIZE + x // 1 + 1
end

-- How hot it is: 1 to 4.
local function rank(heat: number): number
	return if heat < 1.35 then 1 elseif heat < 2.25 then 2 elseif heat < 3.25 then 3 else 4
end

-- Sets a tile alight, if it burns. A `light` fire is small and short, and leaves the grass as it was.
function Fire.light(run: Run, x: number, y: number, by: Member, boost: number, light: boolean)
	x, y = x // 1, y // 1
	if x < 0 or y < 0 or x >= SIZE or y >= SIZE then
		return
	end
	local i, ground = place(x, y), Field.ground(x, y)
	local snow = ground == "*"
	if (ground ~= "." and not snow) or Field.solid(x, y) or run.fires.burnt[i] then
		return
	end
	local old = run.fires.tiles[i]
	-- a real fire takes over a light one
	if old and (light or not old.light) or not old and run.fires.count >= F.cap then
		return
	elseif snow and math.random() > 0.35 then
		return
	end
	run.fires.count += if old then 0 else 1
	local life = if light then 2 + math.random() else (5.4 + math.random() * 1.4) * (if snow then 0.55 else 1)
	run.fires.tiles[i] = {
		x = x, y = y, light = light, left = life, life = life, by = by, boost = math.clamp(boost, 0, 2.2),
		spread = (1.9 + math.random() * 0.9) / (if snow then F.snow.spreads else F.forest.spreads), rank = 1,
	}
	table.insert(run.news, { "fire", x, y, life, light })
end

function Fire.area(run: Run, x: number, y: number, radius: number, by: Member, boost: number)
	local far = math.ceil(radius)
	for ty = y // 1 - far, y // 1 + far do
		for tx = x // 1 - far, x // 1 + far do
			local d = math.sqrt((tx + 0.5 - x) ^ 2 + (ty + 0.5 - y) ^ 2)
			if d <= radius + 0.35 then
				local more = math.max(0, boost * (1 - d / (radius + 0.5)) + (if d < 0.9 then 0.35 else 0))
				Fire.light(run, tx, ty, by, more, false)
			end
		end
	end
end

-- Water puts out the fire on a tile.
function Fire.douse(run: Run, x: number, y: number)
	if x < 0 or y < 0 or x >= SIZE or y >= SIZE then
		return
	end
	local i = place(x, y)
	if run.fires.tiles[i] then
		run.fires.tiles[i] = nil
		run.fires.count -= 1
	end
end

-- Firewall (layFire and updateZones in js/08-magic.js): laid under the cursor while held, a point every third of a
-- tile, paid by the tile. One wall each; its cooldown starts when it is finished.
local STEP = 0.34

local function walls(run: Run): { any }
	local a = run :: any
	a.walls = a.walls or {}
	return a.walls
end

local function point(run: Run, wall: any, x: number, y: number, s: any)
	local seconds = s.duration * ClassPaths.lasting(wall.by)
	table.insert(wall.pts, { x = x, y = y, t = seconds })
	local tile = place(x, y)
	if not wall.shown[tile] then
		wall.shown[tile] = true
		-- the flames show on any ground, grass or not
		table.insert(run.news, { "fire", x // 1, y // 1, seconds, false })
	end
	Fire.area(run, x, y, 0.9, wall.by, 0.65)
end

-- `pay` takes the mana for so many tiles, or says no. Returns whether a wall is being laid.
function Fire.lay(run: Run, m: Member, x: number, y: number, s: any, pay: (number) -> boolean): boolean
	local d = math.sqrt((x - m.x) ^ 2 + (y - m.y) ^ 2)
	if d > s.maxRange then
		x, y = m.x + (x - m.x) / d * s.maxRange, m.y + (y - m.y) / d * s.maxRange
	end
	local list = walls(run)
	local wall: any = nil
	for _, w in list do
		if w.by == m and w.live > 0 then
			wall = w
		end
	end
	if Field.solid(x // 1, y // 1) then
		if wall then
			wall.live = 0.4
		end
		return wall ~= nil
	end
	if not wall then
		if not pay(STEP) then
			return false
		end
		for i = #list, 1, -1 do
			if list[i].by == m then
				table.remove(list, i)
			end
		end
		wall = { by = m, s = s, pts = {}, shown = {}, tick = 0, len = STEP, lx = x, ly = y, live = 0.4 }
		table.insert(list, wall)
		point(run, wall, x, y, s)
		return true
	end
	wall.live = 0.4
	local far = math.sqrt((x - wall.lx) ^ 2 + (y - wall.ly) ^ 2)
	local fromX, fromY = wall.lx, wall.ly
	local k = STEP
	while k <= far and wall.len + STEP <= s.maxTiles + 1e-6 and pay(STEP) do
		wall.lx, wall.ly = fromX + (x - fromX) * k / far, fromY + (y - fromY) * k / far
		wall.len += STEP
		point(run, wall, wall.lx, wall.ly, s)
		k += STEP
	end
	return true
end

-- The button is up: the wall is finished and the spell starts coming back.
function Fire.finish(run: Run, m: Member)
	for _, w in walls(run) do
		if w.by == m and w.live > 0 then
			w.live = 0
			local mind = m.mind or (m :: any).castMind
			if mind then
				mind.cooldowns.firewall = w.s.cooldown
			end
		end
	end
end

local function burnWalls(run: Run, rules: Common.Rules, dt: number)
	local list = walls(run)
	for i = #list, 1, -1 do
		local w = list[i]
		if w.live > 0 and (w.live <= dt or not Common.standing(w.by)) then
			Fire.finish(run, w.by)
		end
		w.live = math.max(0, w.live - dt)
		for k = #w.pts, 1, -1 do
			w.pts[k].t -= dt
			if w.pts[k].t <= 0 then
				table.remove(w.pts, k)
			end
		end
		w.tick -= dt
		if w.tick <= 0 and #w.pts > 0 then
			w.tick = 0.5
			for _, z in table.clone(run.zombies) do
				for _, p in w.pts do
					if z.hp > 0 and math.sqrt((p.x - z.x) ^ 2 + (p.y - z.y) ^ 2) < 0.3 + z.kind.size then
						z.burn = math.max(z.burn, w.s.burnTime)
						rules.hit(run, w.by, z, w.s.damagePerSecond * 0.5, 0, z, "burn")
						break
					end
				end
			end
		end
		if #w.pts == 0 and w.live <= 0 then
			table.remove(list, i)
		end
	end
end

function Fire.clear(run: Run)
	local a = run :: any
	a.walls, a.waterRuns = {}, {}
	run.fires = { tiles = {}, burnt = {}, count = 0, tick = 0 }
end

local function spreadFrom(run: Run, f: Common.Flame)
	for dy = -1, 1 do
		for dx = -1, 1 do
			local x, y = f.x + dx, f.y + dy
			if (dx ~= 0 or dy ~= 0) and x >= 0 and y >= 0 and x < SIZE and y < SIZE then
				local chance = 0.11
					* (if dx ~= 0 and dy ~= 0 then 0.55 else 1)
					* (if Field.ground(x, y) == "*" then F.snow.catches else F.forest.catches)
					* F.levels[f.rank].spread
					* (if f.light then 0.25 else 1)
				if math.random() < chance then
					Fire.light(run, x, y, f.by, 0, f.light)
				end
			end
		end
	end
end

function Fire.step(run: Run, rules: Common.Rules, dt: number)
	burnWalls(run, rules, dt)
	local fires = run.fires
	local tick = false
	fires.tick -= dt
	if fires.tick <= 0 then
		fires.tick = TICK
		tick = true
	end
	local ready: { Common.Flame } = {}
	for i, f in fires.tiles do
		f.left -= dt
		f.boost = math.max(0, f.boost - dt * 0.35)
		if f.left <= 0 then
			fires.tiles[i] = nil
			fires.count -= 1
			fires.burnt[i] = not f.light or nil
			continue
		end
		if tick then
			local beside = 0
			for dy = -1, 1 do
				for dx = -1, 1 do
					beside += if (dx ~= 0 or dy ~= 0) and fires.tiles[i + dy * SIZE + dx] then 1 else 0
				end
			end
			-- it catches, burns full, and dies down
			local share = f.left / f.life
			local full = if share > 0.78
				then 0.78 + (1 - share) / 0.22 * 0.24
				elseif share >= 0.26 then 1.04
				else 0.28 + share / 0.26 * 0.76
			f.rank = if f.light then 1 else rank((0.95 + beside * 0.34 + f.boost) * full)
		end
		f.spread -= dt
		if f.spread <= 0 then
			local snow = Field.ground(f.x, f.y) == "*"
			f.spread = (2.3 + math.random() * 1.2) / (if snow then F.snow.spreads else F.forest.spreads)
			table.insert(ready, f)
		end
	end
	for _, f in ready do
		spreadFrom(run, f)
	end
	if tick and fires.count > 0 then
		for i = #run.zombies, 1, -1 do
			local z = run.zombies[i]
			local f = fires.tiles[place(z.x, z.y)]
			if f then
				z.burn = math.max(z.burn, 1.5)
				rules.hit(run, f.by, z, math.round((if f.light then 2 else 6) * F.levels[f.rank].damage), 0, z, "burn")
			end
		end
		for _, m in run.members do
			local f = fires.tiles[place(m.x, m.y)]
			if f and Common.standing(m) then
				m.burn = math.max(m.burn, 1.2)
				rules.scorch(run, m, math.round((if f.light then 1 else 4) * F.levels[f.rank].damage), f.by)
			end
		end
	end
	-- and whoever caught fire burns on, in the name of whoever last hurt the zombie
	for i = #run.zombies, 1, -1 do
		local z = run.zombies[i]
		if z.burn > 0 then
			z.burn -= dt
			z.burnTick -= dt
			if z.burnTick <= 0 then
				z.burnTick = M.burnTick
				if z.lastBy then
					rules.hit(run, z.lastBy, z, M.burn, 0, z, "burn")
				end
			end
		end
	end
	for _, m in run.members do
		if m.burn > 0 and Common.standing(m) then
			m.burn -= dt
			m.burnTick -= dt
			if m.burnTick <= 0 then
				m.burnTick = M.burnTick
				rules.scorch(run, m, M.burn)
			end
		end
	end
end

return Fire
