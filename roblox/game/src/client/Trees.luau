--!strict
--!native
--!optimize 2
-- The forest: flat trees near the player only, and those standing in front of someone turn faint.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Vision = require(Shared.Vision)
local Panels = require(script.Parent.Panels)

local TILE = Config.tile
local ROUND, DOWN = 17, 11 -- tiles kept round the player, and further toward the camera, since tall trees reach up into view

type Tree = { panel: Panels.Panel, name: string, feet: Vector3, half: number, tall: number, clear: number, seen: number }
local trees: { [number]: Tree } = {}
local spare: { Panels.Panel } = {}
local Trees = {}

-- stands of one kind, with a few strays
local function kind(x: number, y: number): number
	local stray = (x * 73856093 + y * 19349663) % 97
	if stray < 24 then
		return stray % 4
	end
	local n = math.noise(x / 11, y / 11, 4.2)
	return if n < -0.12 then 2 elseif n < 0.1 then 0 elseif n < 0.3 then 3 else 1
end

local lastX, lastY, turnNo = -99, -99, 0

function Trees.clear()
	for i, t in trees do
		Panels.give(t.panel)
		trees[i] = nil
	end
	for _, p in spare do
		Panels.give(p)
	end
	table.clear(spare)
	lastX, lastY = -99, -99
end

function Trees.warm(n: number)
	for _ = 1, n do
		local p = Panels.take()
		Panels.park(p)
		table.insert(spare, p)
	end
end
local function gather(spotX: number, spotY: number)
	turnNo += 1
	lastX, lastY = spotX, spotY
	for y = math.max(0, spotY - ROUND), math.min(Field.size - 1, spotY + ROUND + DOWN) do
		for x = math.max(0, spotX - ROUND), math.min(Field.size - 1, spotX + ROUND + DOWN) do
			-- what is far to the left or right never shows
			if math.abs((x - spotX) - (y - spotY)) < 21 and Field.solid(x, y) and Field.ground(x, y) ~= "#" then
				local i = y * Field.size + x
				local t = trees[i]
				if not t then
					local name = `tree{kind(x, y)}_{if Field.ground(x, y) == "*" then 1 else 0}`
					local wide, tall = Panels.size(name)
					local feet = Vector3.new((x + 0.5) * TILE, Field.height(x, y) * Config.step, (y + 0.5) * TILE)
					local panel = table.remove(spare) or Panels.take()
					t = { panel = panel, name = name, feet = feet, half = wide / 2, tall = tall, clear = 0, seen = 0 }
					trees[i] = t
					Panels.show(t.panel, name, feet, 0)
				end
				t.seen = turnNo
			end
		end
	end
	for i, t in trees do
		if t.seen ~= turnNo then
			Panels.park(t.panel)
			table.insert(spare, t.panel)
			trees[i] = nil
		end
	end
end

-- `camera` is the fixed view, `people` the spots that must stay visible.
-- Fog cover hides trees outside vision the way the web overlay paints over them.
function Trees.frame(dt: number, camera: CFrame, spotX: number, spotY: number, people: { Vector3 }, dim: number?, nightTint: number?)
	local x, y = spotX // 1, spotY // 1
	if math.abs(x - lastX) + math.abs(y - lastY) > 2 then
		gather(x, y)
	end
	local fogDim = dim or 0
	local tint = nightTint or 0
	for i, t in trees do
		local tx = (i % Field.size)
		local ty = (i // Field.size)
		local goal = Vision.coverClear(tx + 0.5, ty + 0.5, fogDim, tint)
		for _, p in people do
			local d = t.feet - p
			if d:Dot(camera.LookVector) < 0 then
				local up = -d:Dot(camera.UpVector)
				if math.abs(d:Dot(camera.RightVector)) < t.half + 1 and up > -3 and up < t.tall then
					goal = math.max(goal, 0.88) -- faint enough to see through several
					break
				end
			end
		end
		if t.clear ~= goal then
			t.clear = if goal > t.clear then math.min(goal, t.clear + dt * 4) else math.max(goal, t.clear - dt * 4)
			Panels.show(t.panel, t.name, t.feet, t.clear)
		end
	end
end

return Trees
