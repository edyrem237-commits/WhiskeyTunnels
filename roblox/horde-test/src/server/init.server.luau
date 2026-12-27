--!strict
-- Builds the field, moves the horde and tells every player where it is.
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Packet = require(Shared.Packet)
local Sim = require(Shared.Sim)
local horde = ReplicatedStorage:WaitForChild("Horde") :: UnreliableRemoteEvent
local setCount = ReplicatedStorage:WaitForChild("SetCount") :: RemoteEvent

local TILE, SIZE = Config.tile, Config.size
local LIMIT = Config.counts[#Config.counts]

Lighting.GlobalShadows = false
Lighting.Ambient = Color3.fromRGB(190, 190, 190)
Lighting.OutdoorAmbient = Color3.fromRGB(190, 190, 190)

local ground = Instance.new("Part")
ground.Name = "Ground"
ground.Anchored = true
ground.Size = Vector3.new(SIZE * TILE, 2, SIZE * TILE)
ground.Position = Vector3.new(SIZE * TILE / 2, -1, SIZE * TILE / 2)
ground.Color = Color3.fromRGB(74, 84, 58)
ground.Material = Enum.Material.Grass
ground.Parent = workspace

local spawnPoint = Instance.new("SpawnLocation")
spawnPoint.Anchored = true
spawnPoint.CanCollide = false
spawnPoint.Transparency = 1
spawnPoint.Size = Vector3.new(4, 1, 4)
spawnPoint.Position = ground.Position + Vector3.new(0, 1.5, 0)
spawnPoint.Neutral = true
spawnPoint.Duration = 0
spawnPoint.Parent = workspace

-- Roblox's own figure does the walking and stays invisible; the client draws the knight in its place.
local function hide(thing: Instance)
	if thing:IsA("BasePart") or thing:IsA("Decal") then
		(thing :: any).Transparency = 1
	elseif thing:IsA("Humanoid") then
		thing.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	end
end
local function onCharacter(character: Model)
	character.DescendantAdded:Connect(hide)
	for _, thing in character:GetDescendants() do
		hide(thing)
	end
end
local function onPlayer(player: Player)
	player.CharacterAdded:Connect(onCharacter)
	if player.Character then
		onCharacter(player.Character)
	end
end
Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	onPlayer(player)
end

local function targets(): { Sim.Target }
	local list = {}
	for _, player in Players:GetPlayers() do
		local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
		if root and root:IsA("BasePart") then
			table.insert(list, { x = root.Position.X / TILE, y = root.Position.Z / TILE })
		end
	end
	return list
end

local crowd = Sim.new()
local function restart(count: number)
	crowd:reset(count, targets()[1] or { x = SIZE / 2, y = SIZE / 2 })
end
restart(Config.counts[1])
setCount.OnServerEvent:Connect(function(_player, count: unknown)
	if type(count) == "number" and count >= 1 and count <= LIMIT and count % 1 == 0 then
		restart(count)
	end
end)

local toStep, toSend, cost, steps, sent, tally = 0, 0, 0, 0, 0, 0
RunService.Heartbeat:Connect(function(dt)
	-- one step at most each time round: a busy server slows the zombies down instead of doing extra work and falling further behind
	toStep = math.min(toStep + dt, 2 / Config.simRate)
	toSend += dt
	tally += dt
	if toStep >= 1 / Config.simRate then
		toStep -= 1 / Config.simRate
		local began = os.clock()
		crowd:step(1 / Config.simRate, targets())
		cost += os.clock() - began
		steps += 1
	end
	if toSend >= 1 / Config.sendRate then
		toSend %= 1 / Config.sendRate
		for first = 1, crowd.count, Packet.perPacket do
			local packet = Packet.write(crowd, first)
			sent += buffer.len(packet)
			horde:FireAllClients(packet)
		end
	end
	if tally >= 1 then
		workspace:SetAttribute("StepMs", cost / math.max(1, steps) * 1000)
		workspace:SetAttribute("KBs", sent / tally / 1000)
		cost, steps, sent, tally = 0, 0, 0, 0
	end
end)
