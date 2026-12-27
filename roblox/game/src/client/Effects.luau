--!strict
--!native
-- What spells look like: small bright balls that fly, rise and fade. Only for show; the server decides what they do.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)

local TILE, STEP = Config.tile, Config.step
local MOST = 420
local HAND = 3.2 -- studs over the ground at which spells fly
local AWAY = CFrame.new(0, -1000, 0)
local DULL, ORANGE, AMBER, PALE = Color3.fromRGB(150, 48, 26), Color3.fromRGB(232, 104, 40), Color3.fromRGB(246, 178, 66), Color3.fromRGB(255, 236, 170)
local FIRE = { DULL, ORANGE, ORANGE, AMBER, AMBER, PALE }
local GOLD, GREEN = Color3.fromRGB(248, 222, 140), Color3.fromRGB(126, 210, 126)
local DUST = Color3.fromRGB(128, 118, 98)

type Bit = { part: Part, at: Vector3, go: Vector3, left: number, faded: boolean, color: Color3 }
type Shot = { at: Vector3, go: Vector3, left: number, spell: string }
type Fire = { x: number, y: number, at: Vector3, left: number, light: boolean }

local folder = Instance.new("Folder")
folder.Name = "Effects"
folder.Parent = workspace
local bits: { Bit } = {}
for i = 1, MOST do
	local part = Instance.new("Part")
	part.Shape = Enum.PartType.Ball
	part.Material = Enum.Material.Neon
	part.Color = GOLD
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.CFrame = AWAY
	part.Parent = folder
	bits[i] = { part = part, at = Vector3.zero, go = Vector3.zero, left = 0, faded = true, color = GOLD }
end
local nextBit = 1
local shots: { [number]: Shot } = {}
local fires: { [number]: Fire } = {}

local function spark(at: Vector3, go: Vector3, wide: number, seconds: number, color: Color3)
	local b = bits[nextBit]
	nextBit = nextBit % MOST + 1
	b.at, b.go, b.left, b.faded = at, go, seconds, false
	b.part.Size = Vector3.new(wide, wide, wide)
	b.part.Transparency = 0.1
	if b.color ~= color then
		b.color = color
		b.part.Color = color
	end
end
local function any(size: number): Vector3
	return Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 2 * size
end
local function ground(x: number, y: number): number
	return Field.height(x, y) * STEP
end
local function spot(x: number, y: number, up: number): Vector3
	return Vector3.new(x * TILE, ground(x, y) + up, y * TILE)
end

local Effects = {}

function Effects.shot(id: number, spell: string, x: number, y: number, goX: number, goY: number)
	shots[id] = { at = spot(x, y, HAND), go = Vector3.new(goX, 0, goY) * TILE, left = 1.5, spell = spell }
end
function Effects.shotEnd(id: number, x: number, y: number)
	local s = shots[id]
	shots[id] = nil
	if not s then
		return
	end
	local at = spot(x, y, HAND)
	if s.spell == "fireball" then
		for _ = 1, 46 do
			local go = any(1)
			spark(at + go, go * 16 + Vector3.new(0, 4, 0), 0.7 + math.random() * 0.9, 0.35 + math.random() * 0.3, FIRE[math.random(#FIRE)])
		end
	else
		for _ = 1, 8 do
			spark(at, any(9), 0.4, 0.25, if s.spell == "smite" then GOLD else FIRE[math.random(2, #FIRE)])
		end
	end
end
-- A fifth of a second of the stream.
function Effects.flame(feet: Vector3, angle: number)
	for _ = 1, 16 do
		local a = angle + (math.random() - 0.5) * 0.24
		local way = Vector3.new(math.cos(a), 0, math.sin(a))
		local lead = math.random() * 4
		spark(feet + Vector3.new(0, HAND, 0) + way * (2 + lead), way * 58 + any(3), 0.6 + math.random() * 0.9, 0.38, FIRE[math.random(#FIRE)])
	end
end
function Effects.fire(x: number, y: number, seconds: number, light: boolean)
	fires[y * Field.size + x] = { x = x, y = y, at = spot(x + 0.5, y + 0.5, 0.3), left = seconds, light = light }
end
function Effects.burn(feet: Vector3)
	for _ = 1, 3 do
		spark(feet + Vector3.new(0, 2.5, 0) + any(1), Vector3.new(0, 5, 0), 0.5, 0.4, FIRE[math.random(#FIRE)])
	end
end
-- A ring that widens to so many tiles.
function Effects.ring(x: number, y: number, reach: number, holy: boolean)
	local at = spot(x, y, 0.6)
	for k = 1, 22 do
		local a = k / 22 * 2 * math.pi
		local go = Vector3.new(math.cos(a), 0, math.sin(a)) * reach * TILE / 0.45
		spark(at, go, 0.55, 0.45, if holy then GREEN else GOLD)
	end
end
function Effects.dust(feet: Vector3)
	for _ = 1, 12 do
		spark(feet + any(0.8) + Vector3.new(0, 0.8, 0), any(4), 0.6, 0.35, DUST)
	end
end
function Effects.clear()
	table.clear(shots)
	table.clear(fires)
end

local moved: { BasePart }, frames: { CFrame } = {}, {}
local owed = 0
-- `middle` is what the camera looks at: fires out of view cost nothing.
function Effects.frame(dt: number, middle: Vector3)
	for id, s in shots do
		s.left -= dt
		s.at += s.go * dt
		if s.left <= 0 then
			shots[id] = nil
			continue
		end
		local holy = s.spell == "smite"
		local wide = if s.spell == "fireball" then 1.9 else 0.95
		spark(s.at, Vector3.zero, wide, 0.05, if holy then PALE else AMBER)
		spark(s.at - s.go * dt * 0.5, any(1.5), wide * 0.6, 0.2, if holy then GOLD else FIRE[math.random(#FIRE)])
	end
	owed += dt * 30
	local puffs = owed // 1
	owed -= puffs
	for i, f in fires do
		f.left -= dt
		if f.left <= 0 then
			fires[i] = nil
		elseif (f.at - middle).Magnitude < 13 * TILE then
			for _ = 1, puffs do
				if math.random() < (if f.light then 0.25 else 0.5) then
					local small = if f.light then 0.6 else 1
					local up = Vector3.new(0, (4 + math.random() * 5) * small, 0)
					local at = f.at + Vector3.new(math.random() - 0.5, 0, math.random() - 0.5) * TILE * 0.9
					spark(at, up, (0.5 + math.random() * 0.7) * small, 0.3 + math.random() * 0.3, FIRE[math.random(#FIRE)])
				end
			end
		end
	end
	for _, b in bits do
		if b.left > 0 then
			b.left -= dt
			b.at += b.go * dt
			if b.left < 0.15 and not b.faded then
				b.faded = true
				b.part.Transparency = 0.55
			end
			table.insert(moved, b.part)
			table.insert(frames, if b.left > 0 then CFrame.new(b.at) else AWAY)
		end
	end
	if #moved > 0 then
		workspace:BulkMoveTo(moved, frames, Enum.BulkMoveMode.FireCFrameChanged)
		table.clear(moved)
		table.clear(frames)
	end
end

return Effects
