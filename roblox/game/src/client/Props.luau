--!strict
-- The supply post, gamble chest, and weapons on the ground.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Gear = require(Shared.Gear)
local Numbers = require(Shared.data.Numbers)
local Vision = require(Shared.Vision)
local function supplyAt(): { number }
	return Field.supply or Numbers.kit.supply
end
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step

local supply = Panels.take()
local gamble = Panels.take()
local dropPanels: { [string]: Panels.Panel } = {}
local gambleX, gambleY = -1, -1
local gambleOpen = false
local lastDim, lastTint = 0, 0

local function feet(x: number, y: number): Vector3
	return Vector3.new((x + 0.5) * TILE, Field.height(x, y) * STEP + 0.4, (y + 0.5) * TILE)
end

local Props = {} :: any

function Props.boot()
	local s = supplyAt()
	Panels.show(supply, "prop_supply_post", feet(s[1], s[2]), 0)
end

function Props.gambleAt(x: number, y: number, rolling: boolean)
	gambleX, gambleY = x, y
	gambleOpen = rolling
	if x < 0 then
		Panels.show(gamble, gamble.name, gamble.part.Position, 1)
		return
	end
	local hide = Vision.coverClear(x, y, lastDim, lastTint)
	Panels.show(gamble, if rolling then "prop_gamble_chest_open" else "prop_gamble_chest", feet(x, y), hide)
end

function Props.cover(dim: number, nightTint: number)
	lastDim, lastTint = dim, nightTint
	local s = supplyAt()
	Panels.show(supply, "prop_supply_post", feet(s[1], s[2]), Vision.coverClear(s[1], s[2], dim, nightTint))
	if gambleX >= 0 then
		local name = if gambleOpen then "prop_gamble_chest_open" else "prop_gamble_chest"
		Panels.show(gamble, name, feet(gambleX, gambleY), Vision.coverClear(gambleX, gambleY, dim, nightTint))
	end
end

function Props.syncDrops(folder: Folder?)
	if not folder then
		for key, panel in dropPanels do
			Panels.give(panel)
			dropPanels[key] = nil
		end
		return
	end
	local seen: { [string]: boolean } = {}
	for _, child in folder:GetChildren() do
		if not child:IsA("Configuration") then
			continue
		end
		local x = child:GetAttribute("X")
		local y = child:GetAttribute("Y")
		local item = child:GetAttribute("Item")
		if type(x) ~= "number" or type(y) ~= "number" or type(item) ~= "string" then
			continue
		end
		seen[child.Name] = true
		local panel = dropPanels[child.Name]
		if not panel then
			panel = Panels.take()
			dropPanels[child.Name] = panel
		end
		local pic = "slot_weapon"
		local it = Gear.item(item)
		if it and it.type == "weapon" then
			pic = "slot_weapon"
		elseif item == "bandage" then
			pic = "slot_bandage"
		elseif item == "health_potion" then
			pic = "slot_potion"
		end
		local hide = math.max(0.35, Vision.coverClear(x, y, lastDim, lastTint))
		Panels.show(panel, pic, feet(x, y), hide)
	end
	for key, panel in dropPanels do
		if not seen[key] then
			Panels.give(panel)
			dropPanels[key] = nil
		end
	end
end

return Props