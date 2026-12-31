--!strict
-- One neon ball per party figure. Lifetime: switch, death, leave, map change, restart.
-- Positions from MageLight (web trail + bob). Never parent a new ball to workspace
-- and look it up on the sprite — that leaked a part every frame on 5f21e2a.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local MageLight = require(Shared.MageLight)
local Orb = require(Shared.Orb)

local TILE = Config.tile
-- Web 3*ZS bob, ~3 px. One tile is 88 packed pixels in the film.
local PX = TILE / 88

local folder = Instance.new("Folder")
folder.Name = "MageOrbs"
folder.Parent = workspace

local st = MageLight.fresh()
local parts: { [number]: BasePart } = {}
local lastAt: { [number]: Vector3 } = {}
local lastKind: { [number]: string } = {}
local lastOn: { [number]: boolean } = {}
local lastPulse: { [number]: number } = {}

local MageOrbs = {}

local function make(id: number, kind: string): BasePart
	local ball = Instance.new("Part")
	ball.Name = "MageOrb_" .. tostring(id)
	ball.Shape = Enum.PartType.Ball
	ball.Anchored = true
	ball.CanCollide = false
	ball.CanQuery = false
	ball.CanTouch = false
	ball.CastShadow = false
	ball.Material = Enum.Material.Neon
	ball:SetAttribute("Owner", id)
	local pl = Instance.new("PointLight")
	pl.Name = "Glow"
	pl.Parent = ball
	ball.Parent = folder
	return ball
end

local function paint(ball: BasePart, kind: string, on: boolean, pulse: number)
	local rgb = Orb.rgb(kind)
	local lit = Orb.lightRgb(kind)
	ball.Color = Color3.fromRGB(rgb[1], rgb[2], rgb[3])
	local r = (6 + pulse) * PX
	ball.Size = Vector3.new(r * 2, r * 2, r * 2)
	ball.Transparency = if on then 0.12 else 1
	local pl = ball:FindFirstChildOfClass("PointLight")
	if pl then
		pl.Enabled = on
		pl.Color = Color3.fromRGB(lit[1], lit[2], lit[3])
		pl.Brightness = if kind == "fire" then 2.4 else 1.8
		pl.Range = if on then 22 else 0
	end
end

function MageOrbs.draw(id: number, kind: string?, face: number, x: number, y: number, high: number, tall: number, time: number, dt: number)
	local ballState = MageLight.step(st, id, kind, face, x, y, time, dt)
	local part = parts[id]
	if not ballState then
		if part then
			part.Transparency = 1
			local pl = part:FindFirstChildOfClass("PointLight")
			if pl then
				pl.Enabled = false
			end
		end
		return
	end
	if not part then
		part = make(id, ballState.kind)
		parts[id] = part
	end
	local bob, pulse = Orb.bob(time, x, ballState.kind == "fire")
	local lift = tall * 1.25 + bob * PX
	local at = Vector3.new(ballState.x * TILE, high + lift, ballState.y * TILE)
	local prev = lastAt[id]
	if prev == nil or (at - prev).Magnitude > 0.02 then
		part.CFrame = CFrame.new(at)
		lastAt[id] = at
	end
	if lastKind[id] ~= ballState.kind or lastOn[id] ~= ballState.on or lastPulse[id] ~= pulse then
		paint(part, ballState.kind, ballState.on, pulse)
		lastKind[id], lastOn[id], lastPulse[id] = ballState.kind, ballState.on, pulse
	end
end

function MageOrbs.forget(id: number)
	MageLight.forget(st, id)
	local part = parts[id]
	if part then
		part:Destroy()
		parts[id] = nil
	end
	lastAt[id], lastKind[id], lastOn[id], lastPulse[id] = nil, nil, nil, nil
end

function MageOrbs.clear()
	MageLight.clear(st)
	for id, part in parts do
		part:Destroy()
		parts[id] = nil
	end
	table.clear(lastAt)
	table.clear(lastKind)
	table.clear(lastOn)
	table.clear(lastPulse)
end

function MageOrbs.created(): number
	return st.created
end

function MageOrbs.live(): number
	return MageLight.live(st)
end

return MageOrbs
