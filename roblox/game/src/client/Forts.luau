--!strict
-- World pictures of built pieces, filmed from js/12-forts.js. Collision parts stay on the server.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local BuildKinds = require(Shared.BuildKinds)
local Atlas = require(Shared.data.Atlas)
local Vision = require(Shared.Vision)
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step
local drawn: { [string]: Panels.Panel } = {}

local Forts = {}

function Forts.frame(dim: number?, nightTint: number?)
	local folder = workspace:FindFirstChild("Forts")
	if not folder then
		for name, panel in drawn do
			Panels.give(panel)
			drawn[name] = nil
		end
		return
	end
	local live: { [string]: boolean } = {}
	for _, child in folder:GetChildren() do
		if not child:IsA("BasePart") then
			continue
		end
		local kind = child:GetAttribute("Kind")
		local mat = child:GetAttribute("Mat")
		if type(kind) ~= "string" or type(mat) ~= "string" then
			continue
		end
		live[child.Name] = true
		local open = child:GetAttribute("Open") == true
		local name = BuildKinds.pic(kind, mat, open)
		if not Atlas.pics[name] then
			name = BuildKinds.pic(kind, "wood", open)
		end
		if not Atlas.pics[name] then
			-- Do not stamp idle_0 (knight film) on a fort.
			local leftover = drawn[child.Name]
			if leftover then
				Panels.park(leftover)
			end
			continue
		end
		local panel = drawn[child.Name]
		if not panel then
			panel = Panels.take("fort", child.Name)
			drawn[child.Name] = panel
		end
		local hp = child:GetAttribute("Hp")
		local maxHp = child:GetAttribute("MaxHp")
		local share = 1
		if type(hp) == "number" and type(maxHp) == "number" and maxHp > 0 then
			share = math.clamp(hp / maxHp, 0, 1)
		end
		local clear = math.clamp((1 - share) * 0.45, 0, 0.45)
		local fx, fy = child.Position.X / TILE, child.Position.Z / TILE
		if dim ~= nil then
			clear = math.max(clear, Vision.coverClear(fx, fy, dim, nightTint or 0))
		end
		local feet = Vector3.new(child.Position.X, Field.height(fx, fy) * STEP, child.Position.Z)
		Panels.show(panel, name, feet, clear)
	end
	local guns = workspace:FindFirstChild("Guns")
	if guns then
		for _, child in guns:GetChildren() do
			if not child:IsA("BasePart") then
				continue
			end
			live[child.Name] = true
			local face = child:GetAttribute("Face")
			local d = if type(face) == "number" then (face / (math.pi / 4) + 0.5) // 1 % 8 else 2
			local pic = `engineer_block_{d}`
			if not Atlas.pics[pic] then
				pic = "engineer_idle_2"
			end
			local panel = drawn[child.Name]
			if not panel then
				panel = Panels.take("doll", child.Name)
				drawn[child.Name] = panel
			end
			local fx, fy = child.Position.X / TILE, child.Position.Z / TILE
			local clear = 0
			if dim ~= nil then
				clear = Vision.coverClear(fx, fy, dim, nightTint or 0)
			end
			local feet = Vector3.new(child.Position.X, Field.height(fx, fy) * STEP, child.Position.Z)
			Panels.show(panel, pic, feet, clear)
		end
	end
	for name, panel in drawn do
		if not live[name] then
			Panels.give(panel)
			drawn[name] = nil
		end
	end
end

return Forts
