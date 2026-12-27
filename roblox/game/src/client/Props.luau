--!strict
-- The supply post and gamble chest, as flat pictures in the world.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Numbers = require(Shared.data.Numbers)
local Supply = Numbers.kit.supply
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step

local supply = Panels.take()
local gamble = Panels.take()

local function feet(x: number, y: number): Vector3
	return Vector3.new((x + 0.5) * TILE, Field.height(x, y) * STEP, (y + 0.5) * TILE)
end

Panels.show(supply, "prop_supply_post", feet(Supply[1], Supply[2]), 0)

local Props = {} :: any

function Props.gambleAt(x: number, y: number, rolling: boolean)
	if x < 0 then
		Panels.show(gamble, gamble.name, gamble.part.Position, 1)
		return
	end
	Panels.show(gamble, if rolling then "prop_gamble_chest_open" else "prop_gamble_chest", feet(x, y), 0)
end

return Props