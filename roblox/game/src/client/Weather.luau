--!strict
-- Fog, night tint and rain from the web vision/weather cycle. Looks only; the sim stays on the server.
local Lighting = game:GetService("Lighting")
local Config = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Config)
local Look = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Look)

local TILE = Config.tile
local Weather = {}

local rain: Part? = nil
local drops: ParticleEmitter? = nil

local function rainPart(): ParticleEmitter
	if rain and drops then
		return drops
	end
	local p = Instance.new("Part")
	p.Name = "Rain"
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.Transparency = 1
	p.Size = Vector3.new(80, 1, 80)
	p.Parent = workspace
	local e = Instance.new("ParticleEmitter")
	e.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	e.Color = ColorSequence.new(Color3.fromRGB(170, 190, 210))
	e.Size = NumberSequence.new(0.12, 0.04)
	e.Transparency = NumberSequence.new(0.35, 1)
	e.Lifetime = NumberRange.new(0.4, 0.7)
	e.Speed = NumberRange.new(40, 55)
	e.SpreadAngle = Vector2.new(8, 8)
	e.Acceleration = Vector3.new(6, -80, 6)
	e.Rate = 0
	e.Parent = p
	rain, drops = p, e
	return e
end

function Weather.frame(spot: Vector3)
	local night = workspace:GetAttribute("Night") == true
	local weather = workspace:GetAttribute("Weather")
	weather = if type(weather) == "string" then weather else "sunny"
	local fogStart = workspace:GetAttribute("FogStart")
	local fogEnd = workspace:GetAttribute("FogEnd")
	fogStart = if type(fogStart) == "number" then fogStart else 4
	fogEnd = if type(fogEnd) == "number" then fogEnd else 16
	local rgb = Look.fogColor(night)
	Lighting.FogColor = Color3.fromRGB(rgb[1], rgb[2], rgb[3])
	Lighting.FogStart = fogStart * TILE
	Lighting.FogEnd = fogEnd * TILE
	if night then
		Lighting.Ambient = Color3.fromRGB(70, 78, 96)
		Lighting.OutdoorAmbient = Color3.fromRGB(48, 54, 72)
		Lighting.Brightness = 0
	else
		Lighting.Ambient = Color3.fromRGB(255, 255, 255)
		Lighting.OutdoorAmbient = Color3.fromRGB(255, 255, 255)
		Lighting.Brightness = 0
	end
	local raining = weather == "rainy" or weather == "thunder"
	local e = rainPart()
	e.Rate = if raining then 180 else 0
	e.Enabled = raining
	if rain then
		rain.CFrame = CFrame.new(spot + Vector3.new(0, 28, 0))
	end
	if weather == "thunder" and math.random() < 0.008 then
		Lighting.Ambient = Color3.fromRGB(220, 230, 255)
	end
end

return Weather
