--!strict
-- Draws the horde, holds the camera and measures the frame rate.
local AssetService = game:GetService("AssetService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Art = require(Shared.Art)
local Config = require(Shared.Config)
local Packet = require(Shared.Packet)
local Views = require(script.Views)
local horde = ReplicatedStorage:WaitForChild("Horde") :: UnreliableRemoteEvent
local setCount = ReplicatedStorage:WaitForChild("SetCount") :: RemoteEvent

local TILE = Config.tile
local me = Players.LocalPlayer

---------- readout and buttons ----------
local gui = Instance.new("ScreenGui")
gui.Name = "Readout"
gui.ResetOnSpawn = false
gui.DisplayOrder = 10
gui.Parent = me:WaitForChild("PlayerGui")

local function dress(thing: TextLabel | TextButton, size: number)
	thing.BorderSizePixel = 0
	thing.BackgroundColor3 = Color3.fromRGB(28, 26, 25)
	thing.BackgroundTransparency = 0.15
	thing.TextColor3 = Color3.fromRGB(238, 230, 212)
	thing.TextSize = size
	thing.Font = Enum.Font.SourceSans
end

local readout = Instance.new("TextLabel")
dress(readout, 16)
readout.Position = UDim2.fromOffset(8, 8)
readout.Size = UDim2.fromOffset(250, 84)
readout.TextXAlignment = Enum.TextXAlignment.Left
readout.Text = "  Loading the art..."
readout.Parent = gui

local function button(text: string, x: number, width: number, pressed: () -> ()): TextButton
	local b = Instance.new("TextButton")
	dress(b, 16)
	b.Position = UDim2.fromOffset(x, 98)
	b.Size = UDim2.fromOffset(width, 36)
	b.Text = text
	b.Parent = gui
	b.Activated:Connect(function()
		pressed()
	end)
	return b
end

local results = Instance.new("TextButton")
dress(results, 14)
results.AnchorPoint = Vector2.new(0.5, 0.5)
results.Position = UDim2.fromScale(0.5, 0.5)
results.Size = UDim2.fromOffset(400, 260)
results.BackgroundTransparency = 0.05
results.Font = Enum.Font.Code
results.Visible = false
results.Parent = gui
results.Activated:Connect(function()
	results.Visible = false
end)

-- numbers the server publishes about itself
local function published(name: string): number
	local value = workspace:GetAttribute(name)
	return if type(value) == "number" then value else 0
end

---------- the sprite sheet ----------
local function loadSheet(): Content
	local image = AssetService:CreateEditableImage({ Size = Vector2.new(Art.width, Art.height) })
	assert(image, "no memory left for the picture")
	image:WritePixelsBuffer(Vector2.zero, Vector2.new(Art.width, Art.height), Art.pixels())
	local content = Content.fromObject(image)
	-- a finished picture is much cheaper to keep once it can no longer be edited
	local ok, result, fixed = pcall(function()
		return AssetService:CreateDataModelContentAsync(content)
	end)
	if ok and result == Enum.CreateContentResult.Success then
		image:Destroy()
		return fixed
	end
	return content
end
local ok, sheet = pcall(loadSheet)
if not ok then
	readout.Size = UDim2.fromOffset(420, 84)
	readout.TextWrapped = true
	readout.Text = "The art could not load. In a published game, turn on Allow Mesh / Image APIs in Experience Settings, Security. ("
		.. tostring(sheet)
		.. ")"
	return
end

---------- the horde, as last heard from the server ----------
type Zombie = { x: number, y: number, toX: number, toY: number, face: number, walked: number }
local zombies: { Zombie } = {}
local total = 0
horde.OnClientEvent:Connect(function(packet: buffer)
	total = Packet.read(packet, function(i, x, y, face)
		local z = zombies[i]
		if not z then
			zombies[i] = { x = x, y = y, toX = x, toY = y, face = face, walked = i % 4 }
			return
		end
		z.toX, z.toY, z.face = x, y, face
		if math.abs(x - z.x) + math.abs(y - z.y) > 4 then
			z.x, z.y = x, y -- a new horde, not a step
		end
	end)
end)

---------- camera ----------
-- From high in the +x +z corner through a narrow lens, which comes close to the web game's flat angle.
local LENS = 20
local BACK = CFrame.lookAt(Vector3.new(math.cos(math.pi / 6), math.sqrt(2) / 2, math.cos(math.pi / 6)), Vector3.zero)
local VIEW_TALL = 800 * TILE * math.sqrt(2) / 88
local DISTANCE = VIEW_TALL / 2 / math.tan(math.rad(LENS / 2))
local spotX, spotY = Config.size / 2, Config.size / 2

local function follow()
	local camera = workspace.CurrentCamera :: Camera
	camera.CameraType = Enum.CameraType.Scriptable
	camera.FieldOfView = LENS
	camera.CFrame = BACK.Rotation + Vector3.new(spotX * TILE, 0, spotY * TILE) - BACK.LookVector * DISTANCE
end

---------- views ----------
local makers: { () -> Views.View } = {
	function()
		return Views.panels(sheet, BACK)
	end,
	function()
		return Views.billboards(sheet, BACK)
	end,
	function()
		return Views.flat(sheet, function()
			return spotX, spotY
		end)
	end,
}
local chosen = 1
local view = makers[chosen]()
local function choose(n: number)
	view.destroy()
	chosen = n
	view = makers[n]()
end

---------- measuring ----------
local frameTimes: { number } = {}
-- average frames a second, and the rate in the slowest twentieth of the frames
local function rates(times: { number }): (number, number)
	if #times == 0 then
		return 0, 0
	end
	local sorted = table.clone(times)
	table.sort(sorted)
	local sum = 0
	for _, t in sorted do
		sum += t
	end
	return #sorted / sum, 1 / sorted[math.ceil(#sorted * 0.95)]
end

local step = 1
local wanted = Config.counts[step]
local function ask(count: number)
	wanted = count
	table.clear(zombies)
	total = 0
	setCount:FireServer(count)
end

local testing = false
local function runTest()
	if testing then
		return
	end
	testing = true
	results.Visible = false
	local size = (workspace.CurrentCamera :: Camera).ViewportSize
	local device = if UserInputService.TouchEnabled then "touch" else "computer"
	local out = {
		string.format("HORDE TEST  %s  %dx%d", device, size.X, size.Y),
		"",
		string.format("%-17s %5s %5s %5s %7s", "drawing", "count", "fps", "slow", "server"),
	}
	for n = 1, #makers do
		choose(n)
		for _, count in Config.testCounts do
			ask(count)
			task.wait(Config.settle)
			table.clear(frameTimes)
			task.wait(Config.measure)
			local average, slow = rates(frameTimes)
			local server = published("StepMs")
			table.insert(out, string.format("%-17s %5d %5.0f %5.0f %5.1fms", view.name, count, average, slow, server))
		end
	end
	table.insert(out, "")
	table.insert(out, "Take a screenshot. Tap to close.")
	results.Text = table.concat(out, "\n")
	results.Visible = true
	print(results.Text)
	choose(1)
	ask(Config.counts[step])
	testing = false
end

button("Zombies", 8, 80, function()
	if not testing then
		step = step % #Config.counts + 1
		ask(Config.counts[step])
	end
end)
button("Drawing", 93, 80, function()
	if not testing then
		choose(chosen % #makers + 1)
	end
end)
button("Run test", 178, 80, function()
	task.spawn(runTest)
end)

---------- every frame ----------
local faces: { [Player]: number } = {}
Players.PlayerRemoving:Connect(function(player)
	faces[player] = nil
end)
local sinceText = 0
RunService:BindToRenderStep("Horde", Enum.RenderPriority.Camera.Value + 1, function(dt)
	table.insert(frameTimes, dt)
	if not testing and #frameTimes > 120 then
		table.remove(frameTimes, 1)
	end
	local count = 0
	for _, player in Players:GetPlayers() do
		local character = player.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if root and root:IsA("BasePart") then
			local x, y = root.Position.X / TILE, root.Position.Z / TILE
			if player == me then
				spotX, spotY = x, y
			end
			local going = root.AssemblyLinearVelocity
			if math.abs(going.X) + math.abs(going.Z) > 1 then
				faces[player] = math.atan2(going.Z, going.X)
			end
			count += 1
			view.place(count, x, y, Art.knight(faces[player] or 0))
		end
	end
	follow()
	local ease = 1 - math.exp(-12 * dt)
	for i = 1, total do
		local z = zombies[i]
		if z then
			local dx, dy = (z.toX - z.x) * ease, (z.toY - z.y) * ease
			z.x += dx
			z.y += dy
			z.walked += math.sqrt(dx * dx + dy * dy) * 4
			count += 1
			view.place(count, z.x, z.y, Art.zombie(i, z.face, math.floor(z.walked)))
		end
	end
	view.flush(count)
	sinceText += dt
	if sinceText > 0.5 then
		sinceText = 0
		local average, slow = rates(frameTimes)
		readout.Text = string.format(
			"  %s%s\n  %d zombies\n  %.0f FPS, slowest %.0f\n  server %.1f ms a step, %.0f KB/s",
			view.name,
			if testing then " (testing)" else "",
			wanted,
			average,
			slow,
			published("StepMs"),
			published("KBs")
		)
	end
end)
