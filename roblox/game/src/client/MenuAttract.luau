--!strict
-- Client-only Islands dock in the home window. Uses the match's ground/prefab
-- drawing and DollDraw/FoePose. Does not talk to the server or Game.luau.
-- Field is snapshotted via IslandDock.withIslands and restored before return.
--
-- Studio-only (cannot be proven from luau / PNG proofs): ViewportFrame lighting,
-- Decal/TextureContent on Parts inside a WorldModel, camera frustum vs ATTRACT_ZOOM,
-- and that the live match camera/Field are untouched while this is mounted. Until
-- the owner plays it in Studio this is unconfirmed, not fixed. 2D ImageLabels never
-- appear in a ViewportFrame; match drawing uses Part+Decal (Panels), which should.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Look = require(Shared.Look)
local IslandDock = require(Shared.IslandDock)
local IslandLook = require(Shared.IslandLook)
local IslandPaint = require(Shared.IslandPaint)
local IslandPrefabs = require(Shared.IslandPrefabs)
local Looks = require(Shared.Looks)
local FoePose = require(Shared.FoePose)
local DollPose = require(Shared.DollPose)
local Panels = require(script.Parent.Panels)
local DollDraw = require(script.Parent.DollDraw)
local Sounds = require(script.Parent.Sounds)

local MenuAttract = {}

local TILE, STEP = Config.tile, Config.step
local LENS = 20
local BACK = CFrame.lookAt(Vector3.new(math.cos(math.pi / 6), math.sqrt(2) / 2, math.cos(math.pi / 6)), Vector3.zero)
local DISTANCE = Look.cameraDistance(TILE) / IslandDock.ZOOM
local DEEP = 4

local PARTY = {
	{ class = "knight", subclass = "knight", gender = "Male", dx = 0, dy = 0 },
	{ class = "ranger", subclass = "musketeer", gender = "Female", dx = 1.4, dy = -0.6 },
	{ class = "cleric", subclass = "cleric", gender = "Male", dx = -1.2, dy = 1.1 },
	{ class = "engineer", subclass = "glyph_engineer", gender = "Female", dx = 1.1, dy = 1.3 },
}

local FOE_N = 16

local host: ViewportFrame? = nil
local world: WorldModel? = nil
local cam: Camera? = nil
local conn: RBXScriptConnection? = nil
local figures: { DollDraw.Figure } = {}
local foes: { Panels.Panel } = {}
local homeX, homeY = 86, 39
local homeHigh = 0
local clock = 0
local live = false

local function rgb(c: IslandLook.Rgb): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function block(parent: Instance, name: string, from: Vector3, to: Vector3, color: Color3): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Material = Enum.Material.SmoothPlastic
	part.Color = color
	part.Size = Vector3.new(math.max(0.08, to.X - from.X), math.max(0.08, to.Y - from.Y), math.max(0.08, to.Z - from.Z))
	part.Position = (from + to) * 0.5
	part.Parent = parent
	return part
end

local function parkPanels()
	local home = Panels.home()
	for _, f in figures do
		if f.dolls then
			for _, p in f.dolls do
				p.part.Parent = home
			end
		end
		DollDraw.release(f)
	end
	table.clear(figures)
	for _, p in foes do
		p.part.Parent = home
		Panels.give(p)
	end
	table.clear(foes)
end

local capturedHigh: { [number]: number } = {}

local function FieldHeight(x: number, y: number): number
	local h = capturedHigh[y * 1000 + x]
	if h ~= nil then
		return h
	end
	return homeHigh
end

local function buildWorld(parent: Instance)
	table.clear(capturedHigh)
	IslandDock.withIslands(function()
		homeX, homeY = IslandDock.home()
		homeHigh = Field.height(homeX, homeY) * STEP
		capturedHigh[homeY * 1000 + homeX] = homeHigh
		local ground = Instance.new("Folder")
		ground.Name = "Ground"
		ground.Parent = parent
		for _, b in IslandDock.tiles() do
			capturedHigh[b.y * 1000 + b.x] = b.height * STEP
			local x0, y0 = b.x * TILE, b.y * TILE
			local x1, y1 = (b.x + 1) * TILE, (b.y + 1) * TILE
			local top = b.height * STEP
			local r, g, bl = IslandPaint.rgbAt(b.x + 0.5, b.y + 0.5)
			local color = Color3.fromRGB(r, g, bl)
			if b.ground == "w" or b.ground == "=" or b.band == "plank" then
				block(ground, "bridge", Vector3.new(x0, top - 0.6, y0), Vector3.new(x1, top, y1), rgb(IslandLook.colorOf("plank")))
				top -= STEP
			end
			local wet = b.ground == "~"
				or b.ground == "w"
				or b.band == "foam"
				or b.band == "shallows"
				or string.sub(b.band, 1, 5) == "water"
				or b.band == "deep"
			if wet then
				block(ground, "water", Vector3.new(x0, top - 0.7, y0), Vector3.new(x1, top - 0.3, y1), color)
				top -= 0.9
			end
			block(
				ground,
				if wet then "bed" else "sand",
				Vector3.new(x0, -DEEP, y0),
				Vector3.new(x1, top, y1),
				if wet then rgb(IslandLook.colorOf("deep")) else color
			)
		end
		local props = Instance.new("Folder")
		props.Name = "IslandProps"
		props.Parent = parent
		local dark = Color3.fromRGB(59, 42, 28)
		for _, p in IslandDock.pieces() do
			capturedHigh[p.y * 1000 + p.x] = Field.height(p.x, p.y) * STEP
			local boxes = IslandPrefabs.boxes(p.id)
			local high = Field.height(p.x, p.y) * STEP
			local rot = p.rot or 0
			if #boxes == 0 then
				local sz = IslandLook.propSize(p.id)
				local from = Vector3.new(p.x * TILE, high, p.y * TILE)
				block(props, p.id, from, from + Vector3.new(sz[1] * TILE, sz[3] * STEP * 2, sz[2] * TILE), rgb(IslandLook.colorOf("plank")))
				continue
			end
			for _, b in boxes do
				local x, y, w, d = b.x, b.y, b.w, b.d
				if rot % 2 == 1 then
					x, y, w, d = b.y, b.x, b.d, b.w
				end
				local col = if p.state == "burnt" then dark else Color3.fromRGB(b.r, b.g, b.b)
				local from = Vector3.new((p.x + x) * TILE, high + b.z * STEP * 2, (p.y + y) * TILE)
				local to = from + Vector3.new(math.max(0.08, w) * TILE, math.max(0.08, b.h) * STEP * 2, math.max(0.08, d) * TILE)
				local part = block(props, p.id, from, to, col)
				if math.abs(b.r - b.g) < 14 and math.abs(b.g - b.b) < 14 then
					part.Material = Enum.Material.Metal
				elseif b.r > 160 and b.g > 150 and b.b > 130 then
					part.Material = Enum.Material.Fabric
				else
					part.Material = Enum.Material.Wood
				end
			end
		end
	end)
end

local function adopt(panel: Panels.Panel, parent: Instance)
	panel.part.Parent = parent
end

local function step(dt: number)
	if not live or not cam or not world then
		return
	end
	clock += dt
	local hx, hy = homeX + 0.5, homeY + 0.5
	local leanX = 0.8 * math.sin(clock * 0.35)
	local leanY = 0.6 * math.cos(clock * 0.28)
	local spot = Vector3.new((hx + leanX) * TILE, homeHigh, (hy + leanY) * TILE)
	cam.FieldOfView = LENS
	cam.CFrame = BACK.Rotation + spot - BACK.LookVector * DISTANCE
	for i, who in PARTY do
		local f = figures[i]
		if not f then
			f = { class = who.class }
			figures[i] = f
		end
		f.class = who.class
		local look = Looks.blank(who.gender, i - 1)
		local phase = clock * 1.4 + i * 1.1
		local stride = 0.45 + 0.4 * math.abs(math.sin(phase))
		local x = hx + who.dx + 0.15 * math.sin(clock * 0.9 + i)
		local y = hy + who.dy + 0.12 * math.sin(clock * 2.2 + i * 0.8)
		local high = FieldHeight(math.floor(x), math.floor(y))
		local feet = Vector3.new(x * TILE, high, y * TILE)
		local o: DollPose.PoseIn = {
			face = math.pi * 0.5 + 0.2 * math.sin(clock * 0.5 + i),
			stride = stride,
			clock = clock,
			partyIndex = i - 1,
			still = false,
		}
		pcall(function()
			DollDraw.body(f, o, feet, 0, look, "", who.subclass)
		end)
		if f.dolls then
			for _, p in f.dolls do
				adopt(p, world :: WorldModel)
			end
		end
	end
	for i = 1, FOE_N do
		local p = foes[i]
		if not p then
			p = Panels.take("zombie", `attract{i}`)
			foes[i] = p
		end
		adopt(p, world :: WorldModel)
		local a = clock * 0.55 + i * 0.62
		local rad = 3.2 + (i % 4) * 0.7
		local x = hx + math.cos(a) * rad
		local y = hy + math.sin(a) * rad * 0.85
		local high = FieldHeight(math.floor(x), math.floor(y))
		local pic = FoePose.pic({
			look = (i - 1) % 5,
			face = a + math.pi,
			state = if i % 3 == 0 then 1 else 0,
			n = math.floor(clock * 3 + i) % 4,
			walked = clock * 1.2 + i * 0.3,
			falling = false,
			clock = clock,
			still = 0,
		})
		pcall(Panels.show, p, pic, Vector3.new(x * TILE, high, y * TILE), 0)
	end
	Panels.flush()
end

function MenuAttract.stop()
	live = false
	if conn then
		conn:Disconnect()
		conn = nil
	end
	parkPanels()
	if world then
		world:Destroy()
		world = nil
	end
	if cam then
		cam:Destroy()
		cam = nil
	end
	if host then
		host:Destroy()
		host = nil
	end
end

function MenuAttract.mount(box: GuiObject)
	if host and host.Parent == box then
		return
	end
	MenuAttract.stop()
	local vf = Instance.new("ViewportFrame")
	vf.Name = "dock"
	vf.BackgroundTransparency = 1
	vf.BorderSizePixel = 0
	vf.Size = UDim2.fromScale(1, 1)
	vf.LightColor = Color3.fromRGB(255, 255, 255)
	vf.Ambient = Color3.fromRGB(255, 255, 255)
	vf.LightDirection = -BACK.LookVector
	vf.ZIndex = box.ZIndex
	vf.Parent = box
	local wm = Instance.new("WorldModel")
	wm.Parent = vf
	local camera = Instance.new("Camera")
	camera.FieldOfView = LENS
	camera.Parent = vf
	vf.CurrentCamera = camera
	host, world, cam = vf, wm, camera
	clock = 0
	pcall(buildWorld, wm)
	live = true
	conn = RunService.Heartbeat:Connect(function(dt)
		if not live then
			return
		end
		Sounds.noMuffle = true
		local ok, err = pcall(step, math.min(dt, 0.05))
		Sounds.noMuffle = false
		if not ok then
			warn(err)
		end
	end)
	Sounds.noMuffle = true
	pcall(step, 0)
	Sounds.noMuffle = false
end

function MenuAttract.shown(): boolean
	return live
end

return MenuAttract
