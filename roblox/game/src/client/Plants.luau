--!strict
-- Islands tall_grass from maps.json look.grass (js/67-islandlook.js furnishIslands).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local IslandPaint = require(Shared.IslandPaint)
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step

local plants: { [number]: Panels.Panel } = {}

local Plants = {}

local function picName(x: number, y: number): string
	local v = if ((x * 73856093) + (y * 19349663)) % 2 == 0 then 0 else 1
	local name = `plant1_{v}`
	if Atlas.pics[name] then
		return name
	end
	return if Atlas.pics["plant1_0"] then "plant1_0" else "plant4_0"
end

function Plants.clear()
	for i, p in plants do
		Panels.give(p)
		plants[i] = nil
	end
end

function Plants.boot()
	Plants.clear()
	if Field.id ~= "islands" then
		return
	end
	for _, t in IslandPaint.grassTiles() do
		local x, y = t[1], t[2]
		local i = y * Field.size + x
		local panel = Panels.take("plant", `p{i}`)
		local feet = Vector3.new((x + 0.5) * TILE, Field.height(x, y) * STEP, (y + 0.5) * TILE)
		Panels.show(panel, picName(x, y), feet, 0)
		plants[i] = panel
	end
end

return Plants
