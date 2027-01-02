--!strict
-- The supply post, gamble chest, and weapons on the ground.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Gear = require(Shared.Gear)
local Numbers = require(Shared.data.Numbers)
local Vision = require(Shared.Vision)
local Furniture = require(Shared.data.Furniture)
local Atlas = require(Shared.data.Atlas)
local function supplyAt(): { number }
	return Field.supply or Numbers.kit.supply
end
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step

local supply = Panels.take("prop", "supply")
local gamble = Panels.take("prop", "gamble")
local dropPanels: { [string]: Panels.Panel } = {}
local gambleX, gambleY = -1, -1
local gambleOpen = false
local lastDim, lastTint = 0, 0
-- declared up here: Props.cover reads them every dark frame
local decorFolder: Folder? = nil
local hatchPart: Part? = nil
local decorPanels: { Panels.Panel } = {}
local decorSpots: { { name: string, x: number, y: number } } = {}

local function feet(x: number, y: number): Vector3
	return Vector3.new((x + 0.5) * TILE, Field.height(x, y) * STEP + 0.4, (y + 0.5) * TILE)
end

local Props = {} :: any

function Props.boot()
	if Field.id == "delve" then
		Panels.show(supply, supply.name, supply.part.Position, 1)
		return
	end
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
	for i, spot in decorSpots do
		local panel = decorPanels[i]
		if panel then
			local z0 = Field.height(spot.x, spot.y) * STEP
			Panels.show(panel, spot.name, Vector3.new(spot.x * TILE, z0 + 0.05, spot.y * TILE), Vision.coverClear(spot.x, spot.y, dim, nightTint))
		end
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
			panel = Panels.take("pickup", child.Name)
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

local function hexColor(c: string): Color3
	local r = tonumber(string.sub(c, 2, 3), 16) or 100
	local g = tonumber(string.sub(c, 4, 5), 16) or 100
	local b = tonumber(string.sub(c, 6, 7), 16) or 100
	return Color3.fromRGB(r, g, b)
end

local PX = STEP * 2 / 32 -- web Z_PX pixels to studs

function Props.clearDecor()
	if decorFolder then
		decorFolder:Destroy()
		decorFolder = nil
	end
	hatchPart = nil
	for _, panel in decorPanels do
		Panels.give(panel)
	end
	table.clear(decorPanels)
	table.clear(decorSpots)
end

-- Original js/48-dungeon.js furniture: filmed 2× isometric art when `dprop_*` is in the atlas.
function Props.delveDecor(list: { any }, stairsX: number?, stairsY: number?, open: boolean?)
	Props.clearDecor()
	local folder = Instance.new("Folder")
	folder.Name = "Decor"
	folder.Parent = workspace
	decorFolder = folder
	local props = (Furniture :: any).props
	for _, d in list do
		local pic = `dprop_{d.kind}`
		if Atlas.pics[pic] then
			local panel = Panels.take("prop", `dprop_{d.kind}`)
			table.insert(decorPanels, panel)
			table.insert(decorSpots, { name = pic, x = d.x, y = d.y })
			local z0 = Field.height(d.x, d.y) * STEP
			Panels.show(panel, pic, Vector3.new(d.x * TILE, z0 + 0.05, d.y * TILE), 0)
			continue
		end
		local P = props[d.kind]
		if d.kind == "chest" and (type(P) ~= "table" or type(P.boxes) ~= "table") then
			P = {
				solid = true,
				boxes = {
					{ 0.15, 0.2, 0.85, 0.8, 0, 14, "#c98a4a" },
					{ 0.18, 0.24, 0.82, 0.76, 14, 6, "#6b4a2e" },
					{ 0.4, 0.38, 0.6, 0.62, 16, 4, "#e3c26a" },
				},
			}
		end
		if type(P) ~= "table" or type(P.boxes) ~= "table" then
			continue
		end
		local z0 = Field.height(d.x, d.y) * STEP
		for _, box in P.boxes do
			local x0, y0, x1, y1, base, h, color = box[1], box[2], box[3], box[4], box[5], box[6], box[7]
			local part = Instance.new("Part")
			part.Anchored = true
			part.CanCollide = P.solid == true
			part.CanQuery = false
			part.CastShadow = false
			part.Material = Enum.Material.SmoothPlastic
			part.Color = if type(color) == "string" then hexColor(color) else Color3.fromRGB(90, 80, 70)
			local sx = math.max(0.12, (x1 - x0) * TILE)
			local sz = math.max(0.12, (y1 - y0) * TILE)
			local sy = math.max(0.08, h * PX)
			part.Size = Vector3.new(sx, sy, sz)
			part.Position = Vector3.new((d.x + (x0 + x1) * 0.5) * TILE, z0 + base * PX + sy * 0.5, (d.y + (y0 + y1) * 0.5) * TILE)
			part.Parent = folder
		end
	end
	if stairsX and stairsY then
		local part = Instance.new("Part")
		part.Name = "Hatch"
		part.Anchored = true
		part.CanCollide = open ~= true
		part.Material = Enum.Material.SmoothPlastic
		part.Color = Color3.fromRGB(48, 44, 40)
		part.Size = Vector3.new(TILE * 1.4, 0.35, TILE * 1.4)
		part.Position = Vector3.new(stairsX * TILE, Field.height(stairsX, stairsY) * STEP + 0.2, stairsY * TILE)
		part.Parent = folder
		hatchPart = part
	end
end

function Props.hatchOpen(open: boolean)
	if hatchPart then
		hatchPart.CanCollide = not open
		hatchPart.Transparency = if open then 0.55 else 0
		hatchPart.Color = if open then Color3.fromRGB(28, 24, 20) else Color3.fromRGB(48, 44, 40)
	end
end

return Props