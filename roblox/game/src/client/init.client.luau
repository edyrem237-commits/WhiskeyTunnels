--!strict
--!native
-- What one player sees and presses. The Knight answers at once here; the server decides what a cut or a guard does.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Numbers = require(Shared.data.Numbers)
local Packet = require(Shared.Packet)
local Swing = require(Shared.Swing)
local Hud = require(script.Hud)
local Panels = require(script.Panels)
local Trees = require(script.Trees)
local play = require(script.Sounds)
local horde = ReplicatedStorage:WaitForChild("Horde") :: UnreliableRemoteEvent
local news = ReplicatedStorage:WaitForChild("News") :: RemoteEvent
local act = ReplicatedStorage:WaitForChild("Act") :: RemoteEvent

local TILE, STEP = Config.tile, Config.step
local TAU = 2 * math.pi
local me = Players.LocalPlayer

---------- camera ----------
-- From high in the +x +z corner through a narrow lens, which comes close to the web game's flat angle.
local LENS = 20
local BACK: CFrame = CFrame.lookAt(Vector3.new(math.cos(math.pi / 6), math.sqrt(2) / 2, math.cos(math.pi / 6)), Vector3.zero)
local DISTANCE = 800 * TILE * math.sqrt(2) / 88 / 2 / math.tan(math.rad(LENS / 2))
local spot = Vector3.new((Field.size / 2 + 0.5) * TILE, 0, (Field.size / 2 + 0.5) * TILE)
local shake: number = 0
local function follow(dt: number)
	local camera = workspace.CurrentCamera :: Camera
	shake = math.max(0, shake - dt * 4)
	local t = os.clock() * 25
	local across: number, up: number = math.noise(t, 1) * shake, math.noise(t, 9) * shake
	local jolt = BACK.RightVector * across + BACK.UpVector * up
	camera.CameraType = Enum.CameraType.Scriptable
	camera.FieldOfView = LENS
	camera.CFrame = BACK.Rotation + spot + jolt - BACK.LookVector * DISTANCE
end
follow(0)

---------- loading ----------
Hud.loading("Loading")
Panels.aim(BACK)
do
	local ok, problem = pcall(Panels.load, function(share: number)
		Hud.loading(`Loading {math.floor(share * 100)}%`)
	end)
	if not ok then
		Hud.loading(
			"The art could not load. In a published game, turn on Allow Mesh / Image APIs in Experience Settings, Security. ("
				.. tostring(problem)
				.. ")"
		)
		return
	end
end
task.spawn(Panels.paintGround, workspace:WaitForChild("Ground"))
Hud.loading(nil)
Hud.say("Zombie Waves", if Hud.touch then nil else "Click to cut, right click to block, Shift to sprint", 6)
task.spawn(function()
	-- resetting would only move you back to the start
	for _ = 1, 10 do
		if pcall(StarterGui.SetCore, StarterGui, "ResetButtonCallback", false) then
			return
		end
		task.wait(1)
	end
end)

---------- facts from the server ----------
local function fact(from: Instance, name: string, default: number): number
	local v = from:GetAttribute(name)
	return if type(v) == "number" then v else default
end
local function standing(player: Player): boolean
	return fact(player, "Hp", 1) > 0 and not player:GetAttribute("Dead")
end
local function rootOf(player: Player): BasePart?
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	return if root and root:IsA("BasePart") then root else nil
end
-- where a figure's feet are
local function feetOf(player: Player, root: BasePart): Vector3
	local human = (player.Character :: Model):FindFirstChildOfClass("Humanoid")
	local up = if human and human.RigType == Enum.HumanoidRigType.R15 then human.HipHeight + root.Size.Y / 2 else 3
	return root.Position - Vector3.new(0, up, 0)
end

---------- zombies ----------
type Zombie = {
	x: number, y: number, high: number,
	toX: number, toY: number, face: number,
	look: number, state: number, walked: number,
	heard: number, panel: Panels.Panel,
}
type Body = { panel: Panels.Panel, name: string, feet: Vector3, age: number, side: number, slide: Vector3 }
local zombies: { [number]: Zombie } = {}
local gone: { [number]: number } = {} -- slots of the newly dead: a late message must not raise them
local bodies: { Body } = {}

local function groundAt(x: number, y: number): number
	return Field.height(x, y) * STEP
end

horde.OnClientEvent:Connect(function(packet: buffer)
	local now = os.clock()
	Packet.read(packet, function(slot, x, y, face, look, state)
		if gone[slot] and now - gone[slot] < 1 then
			return
		end
		local z = zombies[slot]
		if not z or math.abs(x - z.x) + math.abs(y - z.y) > 5 or z.look ~= look then
			if z then
				Panels.give(z.panel)
			end
			z = {
				x = x, y = y, high = groundAt(x, y), toX = x, toY = y, face = face, look = look, state = state,
				walked = slot % 4, heard = now, panel = Panels.take(),
			}
			zombies[slot] = z
		end
		z.toX, z.toY, z.face, z.state, z.heard = x, y, face, state, now
	end)
end)

-- Screen right is +x -y of the field, and away from the viewer is -x -y.
local function zombiePicture(z: Zombie): string
	local c, s = math.cos(z.face), math.sin(z.face)
	local cell = if z.state == 0 then z.walked // 1 % 4 else z.state + 3
	return `foe{z.look}_{if c + s < -0.1 then 1 else 0}{if c < s then 1 else 0}_{cell}`
end

local function drop(slot: number, away: number?)
	local z = zombies[slot]
	gone[slot] = os.clock()
	if not z then
		return
	end
	zombies[slot] = nil
	local slide = if away then Vector3.new(math.cos(away), 0, math.sin(away)) * 5 else Vector3.zero
	z.state = 3
	table.insert(bodies, {
		panel = z.panel, name = zombiePicture(z), feet = Vector3.new(z.x * TILE, z.high, z.y * TILE), age = 0,
		-- it tips over the way it was struck
		side = if slide:Dot(BACK.RightVector) >= 0 then 1 else -1, slide = slide,
	})
end

---------- the Knight here ----------
local swing = Swing.new()
local face = math.pi / 4
local held = { attack = false, block = false, sprint = false, help = false }
local forward = 0 -- tiles this step of the combo goes
local covered = 0
local blocking = false

local function pointed(from: Vector3): number?
	-- the zombie to help a touch player hit, or where the mouse points
	if UserInputService.MouseEnabled and not Hud.touch then
		local mouse = UserInputService:GetMouseLocation()
		local ray = (workspace.CurrentCamera :: Camera):ViewportPointToRay(mouse.X, mouse.Y)
		local far = (from.Y + 1.5 - ray.Origin.Y) / ray.Direction.Y
		local at = ray.Origin + ray.Direction * far - from
		return math.atan2(at.Z, at.X)
	end
	local best, angle = Numbers.combo.assist, nil :: number?
	for _, z in zombies do
		local dx, dy = z.x - from.X / TILE, z.y - from.Z / TILE
		local d = math.sqrt(dx * dx + dy * dy)
		if d < best then
			best, angle = d, math.atan2(dy, dx)
		end
	end
	return angle
end

-- A step carries the Knight up to the zombie in front of him, a little farther than usual if need be.
local function plan(from: Vector3)
	local step = swing:step()
	if not step then
		return
	end
	covered, forward = 0, step.forward
	local best = Numbers.combo.assist
	for _, z in zombies do
		local dx, dy = z.x - from.X / TILE, z.y - from.Z / TILE
		local d = math.sqrt(dx * dx + dy * dy)
		if d < best and math.abs((math.atan2(dy, dx) - swing.face + math.pi) % TAU - math.pi) < 0.6 then
			best = d
			local gap = d - Numbers.knight.size - Numbers.zombie.size - Numbers.combo.assistGap
			forward = math.clamp(gap, 0, step.forward + Numbers.combo.assistExtra)
		end
	end
end

local function began(from: Vector3)
	face = swing.face
	plan(from)
	local last = swing.n == #Numbers.combo.steps
	play(if last then "heavy" else "swing", 0.94 + math.random() * 0.12)
	if last then
		shake = 0.25
	end
end

local tired = 0
local function attack(from: Vector3)
	local toward = pointed(from) or face
	if swing.n == 0 then
		if fact(me, "Stamina", 100) < Numbers.knight.swingCost then
			if tired <= 0 then
				tired = 2
				Hud.say("", "Out of breath", 1)
			end
			return
		end
		swing:press(toward)
		began(from)
		act:FireServer("attack", nil, toward)
	elseif not swing.queued and swing:through() > 0.3 then
		swing:press(toward)
		act:FireServer("attack", nil, toward)
	end
end

---------- keys, buttons and pads ----------
local function hold(what: string, on: boolean)
	(held :: any)[what] = on
end
local KEYS: { [Enum.KeyCode]: string } = {
	[Enum.KeyCode.LeftShift] = "sprint",
	[Enum.KeyCode.F] = "block",
	[Enum.KeyCode.E] = "help",
	[Enum.KeyCode.ButtonR2] = "attack",
	[Enum.KeyCode.ButtonL2] = "block",
	[Enum.KeyCode.ButtonL3] = "sprint",
	[Enum.KeyCode.ButtonX] = "help",
}
local MOUSE: { [Enum.UserInputType]: string } = {
	[Enum.UserInputType.MouseButton1] = "attack",
	[Enum.UserInputType.MouseButton2] = "block",
}
local pressed = false -- a tap shorter than a frame still counts
UserInputService.InputBegan:Connect(function(input, taken)
	if taken then
		return
	end
	local what = KEYS[input.KeyCode] or MOUSE[input.UserInputType]
	if what then
		hold(what, true)
		pressed = pressed or what == "attack"
	elseif input.KeyCode == Enum.KeyCode.N or input.KeyCode == Enum.KeyCode.ButtonSelect then
		act:FireServer("skip")
	end
end)
UserInputService.InputEnded:Connect(function(input)
	local what = KEYS[input.KeyCode] or MOUSE[input.UserInputType]
	if what then
		hold(what, false)
	end
end)
UserInputService.WindowFocusReleased:Connect(function()
	for _, what in { "attack", "block", "sprint", "help" } do
		hold(what, false)
	end
end)
local function holdButton(button: TextButton, what: string)
	button.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1 then
			hold(what, true)
			pressed = pressed or what == "attack"
			local done: RBXScriptConnection
			done = input:GetPropertyChangedSignal("UserInputState"):Connect(function()
				if input.UserInputState == Enum.UserInputState.End or input.UserInputState == Enum.UserInputState.Cancel then
					done:Disconnect()
					hold(what, false)
				end
			end)
		end
	end)
end
holdButton(Hud.attack, "attack")
holdButton(Hud.block, "block")
holdButton(Hud.help, "help")
-- on a touch screen sprinting stays on until tapped again, since the thumbs are busy
Hud.sprint.Activated:Connect(function()
	held.sprint = not held.sprint
end)
for _, b in { Hud.skip, Hud.again } do
	b.Activated:Connect(function()
		act:FireServer("skip")
	end)
end

---------- other Knights ----------
type Figure = { panel: Panels.Panel, swing: Swing.Swing, face: number, walked: number, last: Vector3?, roll: number }
local figures: { [Player]: Figure } = {}
local function figureOf(player: Player): Figure
	local f = figures[player]
	if not f then
		local new: Figure = { panel = Panels.take(), swing = Swing.new(), face = math.pi / 4, walked = 0, last = nil, roll = 0 }
		figures[player] = new
		return new
	end
	return f
end
Players.PlayerRemoving:Connect(function(player)
	local f = figures[player]
	if f then
		Panels.give(f.panel)
		figures[player] = nil
	end
end)

---------- what happened ----------
local function chest(player: Player?): Vector3?
	local root = player and rootOf(player)
	return if root then root.Position + Vector3.new(0, 2, 0) else nil
end
local HAPPENED: { [string]: (a: any, b: any, c: any) -> () } = {
	hit = function(slot, damage)
		local z = zombies[slot]
		if z then
			z.state = 3
			Hud.number(damage, Vector3.new(z.x * TILE, z.high + 5.5, z.y * TILE), false)
		end
	end,
	die = function(slot, damage, away)
		local z = zombies[slot]
		if z then
			Hud.number(damage, Vector3.new(z.x * TILE, z.high + 5.5, z.y * TILE), false)
		end
		drop(slot, away)
	end,
	rot = function(slot)
		drop(slot)
	end,
	swing = function(id, n, toward)
		local player = Players:GetPlayerByUserId(id)
		if player and player ~= me then
			local s = figureOf(player).swing
			s.last, s.window = n - 1, 1
			s:begin(toward)
			play("swing", 0.9)
		end
	end,
	hurt = function(id, damage)
		local player = Players:GetPlayerByUserId(id)
		local at = chest(player)
		if at then
			Hud.number(damage, at, true)
		end
		if player == me then
			Hud.hurt()
			shake = math.max(shake, 0.3)
		end
	end,
	block = function(id)
		if id == me.UserId then
			play("guard", 1.5)
		end
	end,
	parry = function(id)
		if id == me.UserId then
			play("guard", 2)
			Hud.say("", "Parried", 0.8)
		end
	end,
	broken = function(id)
		if id == me.UserId then
			Hud.say("", "Your guard is broken", 1.2)
		end
	end,
	fall = function(id)
		if id ~= me.UserId then
			local player = Players:GetPlayerByUserId(id)
			Hud.say("", `{if player then player.DisplayName else "A friend"} is down`, 2.5)
		end
	end,
	level = function(id, level)
		if id == me.UserId then
			Hud.say("", `Level {level}`, 2)
		end
	end,
	wave = function(wave, tougher)
		Hud.say(`Wave {wave}`, if tougher then "They are tougher now" else nil)
		play("guard", 0.7)
	end,
	cleared = function(wave)
		Hud.say(`Wave {wave} cleared`)
	end,
	restart = function()
		for slot in zombies do
			drop(slot)
		end
	end,
}
news.OnClientEvent:Connect(function(list: { { any } })
	for _, n in list do
		local what = HAPPENED[n[1]]
		if what then
			what(n[2], n[3], n[4])
		end
	end
end)

---------- every frame ----------
local sent = { block = false, sprint = false, help = false, face = 0, at = 0 }
local function tell(what: string, on: boolean)
	if (sent :: any)[what] ~= on then
		(sent :: any)[what] = on
		act:FireServer(what, on, face)
	end
end

local function control(dt: number)
	tired = math.max(0, tired - dt)
	local root = rootOf(me)
	local human = me.Character and me.Character:FindFirstChildOfClass("Humanoid")
	if not root or not human then
		return
	end
	local feet = feetOf(me, root)
	local up = standing(me)
	local stunned = me:GetAttribute("Stunned") == true
	local moving = human.MoveDirection.Magnitude > 0.1
	local queuedFace = swing.queuedFace
	if swing:tick(dt) and up and not stunned and fact(me, "Stamina", 100) >= Numbers.knight.swingCost then
		swing:begin(queuedFace)
		began(feet)
	end
	if not up or stunned then
		swing:stop()
	end
	blocking = held.block and up and not stunned and swing.n == 0
	if up and not stunned and not held.block and (held.attack or pressed) then
		attack(feet)
	end
	pressed = false
	if swing.n == 0 and up then
		local toward = if Hud.touch and not blocking then nil else pointed(feet)
		if toward then
			face = toward
		elseif moving then
			face = math.atan2(human.MoveDirection.Z, human.MoveDirection.X)
		end
	end
	local sprinting = held.sprint and moving and up and not blocking and swing.n == 0 and fact(me, "Stamina", 100) > 1
	tell("block", blocking)
	tell("sprint", sprinting)
	tell("help", held.help and up)
	if blocking and os.clock() - sent.at > 0.15 and math.abs(sent.face - face) > 0.1 then
		sent.at, sent.face = os.clock(), face
		act:FireServer("block", true, face)
	end

	local pace = Numbers.knight.speed * TILE
	if not up or stunned then
		pace = 0
	elseif swing.n > 0 then
		pace *= 0.35
	elseif blocking then
		pace *= 0.5
	elseif sprinting then
		pace *= Numbers.knight.sprint
	end
	if Field.water(feet.X / TILE, feet.Z / TILE) then
		pace *= 0.6
	end
	human.WalkSpeed = pace

	local jump = Vector3.zero
	if swing.n > 0 then
		local goal = forward * swing:glide()
		local go = goal - covered
		covered = goal
		local dx, dy = math.cos(swing.face) * go, math.sin(swing.face) * go
		local x, y = feet.X / TILE, feet.Z / TILE
		-- the spot half a body ahead must be free, or the step would end inside a tree
		if Field.passable(x, y, x + dx + math.cos(swing.face) * 0.35, y + dy + math.sin(swing.face) * 0.35) then
			jump = Vector3.new(dx, 0, dy) * TILE
		end
	end
	-- lifts the feet over a ledge of half a step, which some Roblox figures would stop at
	local way = if moving then human.MoveDirection else jump
	if way.Magnitude > 0.01 then
		local ahead = feet + way.Unit * 1.7
		local rise = groundAt(ahead.X / TILE, ahead.Z / TILE) - feet.Y
		if rise > 0.3 and rise < STEP + 0.3 and not Field.solid(ahead.X / TILE, ahead.Z / TILE) then
			jump += Vector3.new(0, rise + 0.05, 0)
		end
	end
	if jump ~= Vector3.zero then
		root.CFrame += jump
	end
end

local function drawKnights(dt: number, people: { Vector3 })
	local friendDown = false
	for _, player in Players:GetPlayers() do
		local root = rootOf(player)
		local f = figureOf(player)
		if not root or player:GetAttribute("Dead") then
			if f.panel.part.Position.Y > -500 then
				Panels.show(f.panel, "idle_0", Vector3.new(0, -1000, 0), 1)
			end
			Hud.name(player, nil)
			f.last = nil
			continue
		end
		local feet = feetOf(player, root)
		local going = feet - (f.last or feet)
		f.last = feet
		going = Vector3.new(going.X, 0, going.Z)
		local blockNow = player:GetAttribute("Block") == true
		if player == me then
			f.swing, f.face, blockNow = swing, face, blocking
		else
			f.swing:tick(dt)
			if f.swing.n > 0 then
				f.face = f.swing.face
			elseif blockNow then
				f.face = fact(player, "Face", f.face)
			elseif going.Magnitude > 0.02 then
				f.face = math.atan2(going.Z, going.X)
			end
		end
		local down = fact(player, "Hp", 1) <= 0
		f.roll += ((if down then math.pi / 2 else 0) - f.roll) * math.min(1, 10 * dt)
		local d = (f.face / (math.pi / 4) + 0.5) // 1 % 8
		local name = `idle_{d}`
		if not down then
			if f.swing.n > 0 then
				name = `cut{f.swing.n - 1}{f.swing:picture()}_{d}`
			elseif blockNow then
				name = `block_{d}`
			elseif going.Magnitude > dt * 2 then
				f.walked += going.Magnitude / TILE * 5
				name = `walk{f.walked // 1 % 6}_{d}`
			end
		end
		Panels.show(f.panel, name, feet, 0, if f.roll > 0.02 then f.roll else 0)
		table.insert(people, feet)
		if player ~= me then
			local note = nil
			if down then
				local help = fact(player, "Help", 0)
				note = if help > 0 then `Getting up {math.floor(help * 100)}%` else `Down, {fact(player, "Down", 0)} s left`
				friendDown = friendDown or (feet - spot).Magnitude < Numbers.down.reach * TILE
			end
			Hud.name(player, feet + Vector3.new(0, 7.6, 0), note)
		end
	end
	Hud.help.Visible = friendDown and standing(me)
	if not Hud.help.Visible and Hud.touch then
		held.help = false
	end
end

local function drawZombies(dt: number, people: { Vector3 })
	local ease = 1 - math.exp(-12 * dt)
	local now = os.clock()
	for slot, z in zombies do
		if now - z.heard > 0.6 then
			-- walked out of what the server tells us about
			Panels.give(z.panel)
			zombies[slot] = nil
			continue
		end
		local dx, dy = (z.toX - z.x) * ease, (z.toY - z.y) * ease
		z.x += dx
		z.y += dy
		z.high += (groundAt(z.x, z.y) - z.high) * math.min(1, 14 * dt)
		z.walked += math.sqrt(dx * dx + dy * dy) * 4
		local feet = Vector3.new(z.x * TILE, z.high, z.y * TILE)
		Panels.show(z.panel, zombiePicture(z), feet, 0)
		-- trees must not hide the ones close enough to bite
		if #people < 16 and (feet - spot).Magnitude < 4 * TILE then
			table.insert(people, feet)
		end
	end
	for i = #bodies, 1, -1 do
		local b = bodies[i]
		b.age += dt
		if b.age > 1.4 then
			Panels.give(b.panel)
			bodies[i] = bodies[#bodies]
			bodies[#bodies] = nil
			continue
		end
		local fallen = math.min(1, b.age / 0.3)
		b.feet += b.slide * dt * (1 - fallen)
		-- the panel looks back at us, so turning it right means turning the other way round
		local clear = math.max(0, (b.age - 0.8) / 0.6) * 10 // 1 / 10
		Panels.show(b.panel, b.name, b.feet, clear, fallen * fallen * math.pi / 2 * b.side)
	end
end

local function results(phase: string)
	if phase ~= "lost" and phase ~= "won" then
		Hud.over(nil, {})
		return
	end
	local lines = {}
	for _, player in Players:GetPlayers() do
		table.insert(
			lines,
			`{player.DisplayName}: {fact(player, "Kills", 0)} kills, {fact(player, "Damage", 0)} damage, {fact(player, "Revives", 0)} helped up`
		)
	end
	table.insert(lines, "")
	table.insert(lines, `Starts again in {fact(workspace, "Timer", 0)} s`)
	Hud.over(if phase == "won" then "You held the field" else `You fell in wave {fact(workspace, "Wave", 1)}`, lines)
end

local sinceHud = 1
RunService:BindToRenderStep("Game", Enum.RenderPriority.Camera.Value + 1, function(dt)
	dt = math.min(dt, 0.1)
	control(dt)
	-- the camera stays with you, or with a friend once you are out
	local watched = me
	if me:GetAttribute("Dead") then
		for _, player in Players:GetPlayers() do
			if standing(player) then
				watched = player
				break
			end
		end
	end
	local root = rootOf(watched)
	if root then
		local feet = feetOf(watched, root)
		-- height eases, so ledges and jumps don't jerk the view
		spot = Vector3.new(feet.X, spot.Y + (feet.Y - spot.Y) * math.min(1, 6 * dt), feet.Z)
	end
	follow(dt)
	local people: { Vector3 } = {}
	drawKnights(dt, people)
	drawZombies(dt, people)
	Trees.frame(dt, BACK, spot.X / TILE, spot.Z / TILE, people)
	Panels.flush()
	Hud.frame(dt)
	sinceHud += dt
	if sinceHud > 0.1 then
		sinceHud = 0
		local phase = workspace:GetAttribute("Phase")
		phase = if type(phase) == "string" then phase else "rest"
		Hud.me(
			fact(me, "Level", 1),
			fact(me, "Hp", 1) / fact(me, "MaxHp", 1),
			fact(me, "Stamina", 1) / fact(me, "MaxStamina", 1)
		)
		Hud.down(not standing(me) and phase == "fight")
		Hud.wave(fact(workspace, "Wave", 0), phase :: string, fact(workspace, "Timer", 0))
		results(phase :: string)
	end
end)
