--!strict
--!native
--!optimize 2
-- The crowd: every zombie walks at the nearest player and is pushed off its neighbours. Positions are in tiles.
-- Plain numbers in arrays, no Roblox objects, so it runs outside Roblox too (see test.luau).
local Config = require("./Config")

local Sim = {}
Sim.__index = Sim

export type Target = { x: number, y: number }

function Sim.new()
	return setmetatable({ count = 0, x = {} :: { number }, y = {} :: { number }, face = {} :: { number } }, Sim)
end

export type Sim = typeof(Sim.new())

function Sim.reset(self: Sim, count: number, near: Target)
	self.count = count
	table.clear(self.x)
	table.clear(self.y)
	table.clear(self.face)
	for i = 1, count do
		local a = math.random() * 2 * math.pi
		local d = Config.spawnNear + math.random() * (Config.spawnFar - Config.spawnNear)
		self.x[i] = math.clamp(near.x + math.cos(a) * d, 1, Config.size - 1)
		self.y[i] = math.clamp(near.y + math.sin(a) * d, 1, Config.size - 1)
		self.face[i] = 0
	end
end

function Sim.step(self: Sim, dt: number, targets: { Target })
	local n, xs, ys, face = self.count, self.x, self.y, self.face
	local size, spacing = Config.size, Config.spacing
	-- a linked list of zombies per tile, so each one only looks at its neighbours
	local first = table.create(size * size, 0)
	local after = table.create(n, 0)
	for i = 1, n do
		local cell = math.floor(ys[i]) * size + math.floor(xs[i]) + 1
		after[i] = first[cell]
		first[cell] = i
	end
	local moveX, moveY = table.create(n, 0), table.create(n, 0)
	for i = 1, n do
		local px, py = xs[i], ys[i]
		local best, bx, by = math.huge, 0, 0
		for _, t in targets do
			local dx, dy = t.x - px, t.y - py
			local d = dx * dx + dy * dy
			if d < best then
				best, bx, by = d, dx, dy
			end
		end
		local walkX, walkY, pushX, pushY, blocked = 0, 0, 0, 0, false
		if best < math.huge then
			local d = math.sqrt(best)
			if d > Config.reach then
				walkX, walkY = bx / d * Config.speed, by / d * Config.speed
			end
			face[i] = math.atan2(by, bx)
		end
		local cx, cy = math.floor(px), math.floor(py)
		for gy = math.max(0, cy - 1), math.min(size - 1, cy + 1) do
			for gx = math.max(0, cx - 1), math.min(size - 1, cx + 1) do
				local j = first[gy * size + gx + 1]
				while j ~= 0 do
					if j ~= i then
						local ox, oy = px - xs[j], py - ys[j]
						local d = ox * ox + oy * oy
						if d < spacing * spacing and d > 1e-8 then
							d = math.sqrt(d)
							local push = (spacing - d) / d * 5
							pushX += ox * push
							pushY += oy * push
							-- someone stands in the way: press on slowly, or the middle of the crowd is squeezed flat
							blocked = blocked or ox * walkX + oy * walkY < 0
						end
					end
					j = after[j]
				end
			end
		end
		local pace = if blocked then 0.3 else 1
		moveX[i], moveY[i] = walkX * pace + pushX, walkY * pace + pushY
	end
	for i = 1, n do
		xs[i] = math.clamp(xs[i] + moveX[i] * dt, 0, size - 0.01)
		ys[i] = math.clamp(ys[i] + moveY[i] * dt, 0, size - 0.01)
	end
end

return Sim
