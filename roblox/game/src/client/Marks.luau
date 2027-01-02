--!strict
-- The marks on the last few zombies of a wave (web js/54-wavelast.js) and the bombers' powder on the ground
-- (js/54-powdertrail.js). The server decides both; this only draws them.
local Players = game:GetService("Players")

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Numbers = require(Shared.data.Numbers)
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step
local B = (Numbers.waves :: any).bomber
local RED = Color3.fromRGB(255, 56, 56)

local Marks = {}

Marks.tint = RED

---------- the last few ----------
local marked: { [number]: boolean } = {}
type Tag = { gui: BillboardGui, part: Part, arrow: TextLabel }
local tags: { [number]: Tag } = {}
local screen: ScreenGui? = nil

local function drop(slot: number)
	local t = tags[slot]
	if t then
		t.part:Destroy()
		t.arrow:Destroy()
		tags[slot] = nil
	end
end

function Marks.set(slots: { number })
	local want: { [number]: boolean } = {}
	for _, slot in slots do
		want[slot] = true
	end
	marked = want
	for slot in tags do
		if not want[slot] then
			drop(slot)
		end
	end
end

function Marks.has(slot: number): boolean
	return marked[slot] == true
end

local function label(parent: Instance, text: string): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Text = text
	l.TextColor3 = RED
	l.TextStrokeTransparency = 0.4
	l.TextScaled = true
	l.Parent = parent
	return l
end

local function tag(slot: number): Tag
	local t = tags[slot]
	if t then
		return t
	end
	if not screen then
		local s = Instance.new("ScreenGui")
		s.Name = "LastZombies"
		s.ResetOnSpawn = false
		s.Parent = (Players.LocalPlayer :: Player):WaitForChild("PlayerGui")
		screen = s
	end
	local part = Instance.new("Part")
	part.Anchored, part.CanCollide, part.CanQuery, part.CanTouch, part.Transparency = true, false, false, false, 1
	part.Size = Vector3.new(0.1, 0.1, 0.1)
	part.Parent = workspace
	local gui = Instance.new("BillboardGui")
	gui.AlwaysOnTop = true
	gui.Size = UDim2.fromOffset(18, 18)
	gui.Parent = part
	label(gui, "▼").Size = UDim2.fromScale(1, 1)
	local arrow = label(screen :: ScreenGui, "▶")
	arrow.Size = UDim2.fromOffset(22, 22)
	arrow.AnchorPoint = Vector2.new(0.5, 0.5)
	arrow.Visible = false
	local made = { gui = gui, part = part, arrow = arrow }
	tags[slot] = made
	return made
end

-- Over a marked zombie: a marker drawn above scenery, and an arrow at the screen's edge when it is off screen.
function Marks.follow(slot: number, feet: Vector3, tall: number)
	local t = tag(slot)
	t.part.CFrame = CFrame.new(feet + Vector3.new(0, tall + 0.6, 0))
	local camera = workspace.CurrentCamera
	if not camera then
		return
	end
	local at, on = camera:WorldToViewportPoint(feet)
	t.arrow.Visible = not on
	if on then
		return
	end
	local size = camera.ViewportSize
	local dx, dy = at.X - size.X / 2, at.Y - size.Y / 2
	if at.Z < 0 then
		dx, dy = -dx, -dy
	end
	local k = math.min((size.X / 2 - 60) / math.max(1e-6, math.abs(dx)), (size.Y / 2 - 100) / math.max(1e-6, math.abs(dy)))
	t.arrow.Position = UDim2.fromOffset(size.X / 2 + dx * k, size.Y / 2 + dy * k)
	t.arrow.Rotation = math.deg(math.atan2(dy, dx))
end

function Marks.gone(slot: number)
	marked[slot] = nil
	drop(slot)
end

---------- powder ----------
type Pinch = { at: Vector3, grains: Part, flame: any?, left: number }
local powder: { [number]: Pinch } = {}

function Marks.powder(id: number, x: number, y: number)
	local at = Vector3.new(x * TILE, Field.height(x, y) * STEP, y * TILE)
	local p = Instance.new("Part")
	p.Name = "Powder"
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Material = Enum.Material.Sand
	p.Color = Color3.fromRGB(42, 32, 24)
	p.Size = Vector3.new(0.22 * TILE, 0.04, 0.16 * TILE)
	p.CFrame = CFrame.new(at + Vector3.new(0, 0.03, 0)) * CFrame.Angles(0, id * 2.4, 0)
	p.Parent = workspace
	powder[id] = { at = at, grains = p, flame = nil, left = B.trailPowderFade }
end

function Marks.lit(id: number, x: number, y: number, seconds: number)
	if not powder[id] then
		Marks.powder(id, x, y)
	end
	local p = powder[id]
	p.flame = p.flame or Panels.take("powder", `p{id}`)
	p.left = seconds
	p.grains.Transparency = 1
end

function Marks.off(id: number)
	local p = powder[id]
	if p then
		p.grains:Destroy()
		if p.flame then
			Panels.give(p.flame)
		end
		powder[id] = nil
	end
end

function Marks.frame(dt: number)
	for id, p in powder do
		p.left -= dt
		if p.flame then
			Panels.show(p.flame, "fire1", p.at, 0, 0, 0, 0.6 + 0.15 * math.sin(p.left * 20 + id))
		else
			p.grains.Transparency = math.clamp(1 - p.left / B.trailPowderFade, 0, 0.9)
		end
	end
end

function Marks.clear()
	for id in powder do
		Marks.off(id)
	end
	Marks.set({})
end

return Marks
