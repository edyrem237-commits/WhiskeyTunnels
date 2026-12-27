--!strict
-- Runs the game for everyone: tells the rules where players stand and what they press, and tells players what happened.
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Game = require(Shared.Game)
local Packet = require(Shared.Packet)
local World = require(script.World)
local horde = ReplicatedStorage:WaitForChild("Horde") :: UnreliableRemoteEvent
local news = ReplicatedStorage:WaitForChild("News") :: RemoteEvent
local act = ReplicatedStorage:WaitForChild("Act") :: RemoteEvent

local TILE = Config.tile

-- the pictures carry their own light and shade, so the world is lit evenly
Lighting.GlobalShadows = false
Lighting.Brightness = 0
Lighting.Ambient = Color3.fromRGB(255, 255, 255)
Lighting.OutdoorAmbient = Color3.fromRGB(255, 255, 255)
Lighting.EnvironmentDiffuseScale = 0
Lighting.EnvironmentSpecularScale = 0
World()

local run = Game.new()
local members: { [Player]: Game.Member } = {}

---------- players ----------
-- Roblox's own figure does the walking and stays invisible; clients draw the Knight in its place.
local function hide(thing: Instance)
	if thing:IsA("BasePart") or thing:IsA("Decal") then
		(thing :: any).Transparency = 1
	elseif thing:IsA("Humanoid") then
		thing.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
		thing.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
	end
end
local function onCharacter(character: Model)
	character.DescendantAdded:Connect(hide)
	for _, thing in character:GetDescendants() do
		hide(thing)
	end
end
local function onPlayer(player: Player)
	if members[player] then
		return
	end
	members[player] = run:join(player.UserId)
	player.CharacterAdded:Connect(onCharacter)
	if player.Character then
		onCharacter(player.Character)
	end
end
Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	onPlayer(player)
end
Players.PlayerRemoving:Connect(function(player)
	members[player] = nil
	run:leave(player.UserId)
end)

act.OnServerEvent:Connect(function(player, what: unknown, a: unknown, b: unknown, c: unknown)
	local m = members[player]
	if not m then
		return
	end
	local face = if type(b) == "number" and b == b and math.abs(b) < 100 then b else m.face
	local aimed = if type(c) == "number" then c else 0
	if what == "attack" then
		run:attack(m, face, aimed)
	elseif what == "strike" then
		run:strike(m, face, aimed)
	elseif what == "block" then
		m.face = face
		run:block(m, a == true, if type(c) == "number" and c >= 0 and c <= 3 then c // 1 else m.side)
	elseif what == "jump" then
		run:jump(m)
	elseif what == "bandage" then
		run:bandage(m)
	elseif what == "sprint" then
		m.sprinting = a == true
	elseif what == "help" then
		m.helping = a == true
	elseif what == "skip" then
		run:skip()
	end
end)

local function place()
	for player, m in members do
		local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
		if root and root:IsA("BasePart") then
			m.x, m.y = root.Position.X / TILE, root.Position.Z / TILE
		end
	end
end

---------- telling the players ----------
-- Slow facts travel as attributes, which Roblox sends only when they change.
local function publish()
	for player, m in members do
		player:SetAttribute("Hp", math.ceil(m.hp))
		player:SetAttribute("MaxHp", m.maxHp)
		player:SetAttribute("Stamina", m.stamina // 1)
		player:SetAttribute("MaxStamina", m.maxStamina)
		player:SetAttribute("Level", m.level)
		player:SetAttribute("Down", math.ceil(m.down))
		player:SetAttribute("Help", m.help * 20 // 1 / 20)
		player:SetAttribute("Dead", m.dead)
		player:SetAttribute("Block", m.blocking)
		player:SetAttribute("Side", m.side)
		player:SetAttribute("Slow", m.slow > 0)
		player:SetAttribute("Fury", m.burst > 0)
		player:SetAttribute("Infection", math.ceil(m.infection * 100))
		player:SetAttribute("Bandages", m.bandages)
		player:SetAttribute("Stunned", m.stun > 0)
		player:SetAttribute("Face", m.face * 20 // 1 / 20)
		player:SetAttribute("Kills", m.kills)
		player:SetAttribute("Damage", m.damage)
		player:SetAttribute("Revives", m.revives)
	end
	workspace:SetAttribute("Wave", run.wave)
	workspace:SetAttribute("Phase", run.phase)
	workspace:SetAttribute("Timer", math.max(0, math.ceil(run.timer)))
end

local STATES: { [string]: number } = { chase = 0, wind = 1, recover = 0, stun = 3 }
local function sendHorde()
	for player, m in members do
		-- someone out of the run watches a friend, so they need what is around that friend
		local x, y = m.x, m.y
		if m.dead then
			for _, other in run.members do
				if other.hp > 0 then
					x, y = other.x, other.y
					break
				end
			end
		end
		local seen: { Packet.Seen } = {}
		for _, z in run.zombies do
			if math.abs(z.x - x) < Config.near and math.abs(z.y - y) < Config.near then
				-- the bite itself shows for the first moment of getting over it
				local state = if z.hurt > 0 and z.state ~= "wind" then 3 elseif z.state == "recover" and z.t > z.kind.recover - 0.2 then 2 else STATES[z.state]
				table.insert(seen, { slot = z.slot, x = z.x, y = z.y, face = z.face, look = z.look, state = state, side = z.side })
			end
		end
		for first = 1, #seen, Packet.most do
			horde:FireClient(player, Packet.write(seen, first))
		end
	end
end

local toStep, toSend, toPublish = 0, 0, 0
RunService.Heartbeat:Connect(function(dt)
	-- one step at most each time round: a busy server slows the game down instead of falling further behind
	toStep = math.min(toStep + dt, 2 / Config.simRate)
	toSend += dt
	toPublish += dt
	if toStep >= 1 / Config.simRate then
		toStep -= 1 / Config.simRate
		place()
		run:step(1 / Config.simRate)
	end
	if #run.news > 0 then
		news:FireAllClients(run.news)
		run.news = {}
	end
	if toSend >= 1 / Config.sendRate then
		toSend %= 1 / Config.sendRate
		sendHorde()
	end
	if toPublish >= 0.1 then
		toPublish %= 0.1
		publish()
	end
end)
