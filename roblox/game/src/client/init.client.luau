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
Hud.say("Zombie Waves", if Hud.touch then nil else "Click to cut, hold right click to block, Shift to sprint", 6)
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
	look: number, state: number, side: number, walked: number,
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
	Packet.read(packet, function(slot, x, y, face, look, state, side)
		if gone[slot] and now - gone[slot] < 1 then
			return
		end
		local z = zombies[slot]
		if not z or math.abs(x - z.x) + math.abs(y - z.y) > 5 or z.look ~= look then
			if z then
				Panels.give(z.panel)
			end
			z = {
				x = x, y = y, high = groundAt(x, y), toX = x, toY = y, face = face, look = look, state = state, side = side,
				walked = slot % 4, heard = now, panel = Panels.take(),
			}
			zombies[slot] = z
		end
		z.toX, z.toY, z.face, z.state, z.side, z.heard = x, y, face, state, side, now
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
local side = 1 -- which way the guard is held
local forward, sideways = 0, 0 -- tiles this step of the combo goes
local covered = 0
local blocking = false
local quickFor, quickBy = 0, 1 -- after a parry or a hit the next swing is nearly instant for a moment
local landed = false -- this swing has hit something
local push = Vector3.zero -- thrown back by a blow, in studs a second

local function radius(z: Zombie): number
	return if z.look == 4 then Numbers.armored.size elseif z.look == 2 then Numbers.runner.size else Numbers.zombie.size
end

-- The zombie a swing is meant for: under the mouse, or the nearest one on a touch screen or with a gamepad.
local function meant(from: Vector3): (number, Zombie?)
	local reach = Numbers.combo.assist
	local slot, best, score = 0, nil :: Zombie?, math.huge
	local pointing = UserInputService.MouseEnabled and not Hud.touch
	local camera = workspace.CurrentCamera :: Camera
	local mouse = UserInputService:GetMouseLocation()
	local scale = camera.ViewportSize.Y / 800 -- the web game's pixels
	for i, z in zombies do
		local d = math.sqrt((z.x - from.X / TILE) ^ 2 + (z.y - from.Z / TILE) ^ 2)
		if d - radius(z) <= reach then
			if pointing then
				-- on the drawn body
				local at = camera:WorldToViewportPoint(Vector3.new(z.x * TILE, z.high, z.y * TILE))
				local dx, dy = (mouse.X - at.X) / scale, (mouse.Y - at.Y) / scale
				if math.abs(dx) > 22 or dy > 14 or dy < -70 then
					continue
				end
				d = math.sqrt(dx * dx + (dy + 22) ^ 2)
			end
			if d < score then
				slot, best, score = i, z, d
			end
		end
	end
	return slot, best
end

-- Where a swing goes, and at whom.
local function aim(from: Vector3): (number, number)
	local slot, z = meant(from)
	if z then
		return math.atan2(z.y - from.Z / TILE, z.x - from.X / TILE), slot
	end
	if UserInputService.MouseEnabled and not Hud.touch then
		local mouse = UserInputService:GetMouseLocation()
		local ray = (workspace.CurrentCamera :: Camera):ViewportPointToRay(mouse.X, mouse.Y)
		local far = (from.Y - ray.Origin.Y) / ray.Direction.Y
		local at = ray.Origin + ray.Direction * far - from
		return math.atan2(at.Z, at.X), 0
	end
	return face, 0
end

-- A step carries the Knight up to the zombie it is meant for, a little farther than usual if need be.
local function plan(from: Vector3, slot: number)
	local step = swing:step()
	if not step then
		return
	end
	covered, forward, sideways = 0, step.forward, step.side
	local z = zombies[slot]
	if z then
		local d = math.sqrt((z.x - from.X / TILE) ^ 2 + (z.y - from.Z / TILE) ^ 2)
		local gap = d - Numbers.knight.size - radius(z) - Numbers.combo.assistGap
		forward = math.clamp(gap, 0, step.forward + Numbers.combo.assistExtra)
		sideways = 0
	end
end

local feetNow = Vector3.zero
local tired = 0
local function begin(toward: number, slot: number)
	local quick = if quickFor > 0 then quickBy else 1
	quickFor, landed = 0, false
	swing:begin(toward, held.attack, fact(me, "Stamina", 100) / fact(me, "MaxStamina", 100), quick)
	face = toward
	plan(feetNow, slot)
	play(if swing.n == #Numbers.combo.steps then "heavy" else "swing", 0.94 + math.random() * 0.12)
end
local function canSwing(): boolean
	return standing(me) and me:GetAttribute("Stunned") ~= true and not held.block
end
local function pressAttack()
	held.attack = true
	if not canSwing() then
		return
	end
	local toward, slot = aim(feetNow)
	if swing.n > 0 then
		swing.queued = true
	elseif fact(me, "Stamina", 100) >= Numbers.knight.swingCost then
		begin(toward, slot)
	else
		if tired <= 0 then
			tired = 2
			Hud.say("", "Winded", 1)
		end
		return
	end
	act:FireServer("attack", nil, toward, slot)
end
-- Letting go strikes: a held wind-up is aimed again.
local function letGo()
	if not held.attack then
		return
	end
	held.attack = false
	local toward, slot = aim(feetNow)
	if swing.held then
		if swing:waiting() then
			swing.face, face = toward, toward
			plan(feetNow, slot)
		end
		swing.held = false
	end
	act:FireServer("strike", nil, toward, slot)
end

---------- keys, buttons and pads ----------
local function hold(what: string, on: boolean)
	if what == "attack" then
		if on then
			pressAttack()
		else
			letGo()
		end
	else
		(held :: any)[what] = on
	end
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
UserInputService.InputBegan:Connect(function(input, taken)
	if taken then
		return
	end
	local what = KEYS[input.KeyCode] or MOUSE[input.UserInputType]
	if what then
		hold(what, true)
	elseif input.KeyCode == Enum.KeyCode.N or input.KeyCode == Enum.KeyCode.ButtonSelect then
		act:FireServer("skip")
	elseif input.KeyCode == Enum.KeyCode.Z or input.KeyCode == Enum.KeyCode.ButtonY then
		act:FireServer("bandage")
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

-- The guard points the way the mouse last moved, the thumb slides on the Block button, or the right stick leans.
local function lean(dx: number, dy: number)
	side = if math.abs(dx) > math.abs(dy) then (if dx < 0 then 0 else 1) else (if dy < 0 then 2 else 3)
end
UserInputService.InputChanged:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.Thumbstick2 and input.Position.Magnitude > 0.5 then
		lean(input.Position.X, -input.Position.Y)
	end
end)
local lastMouse: Vector2? = nil
local driftX, driftY = 0, 0
local function readMouse()
	local mouse = UserInputService:GetMouseLocation()
	if lastMouse and (mouse.X ~= lastMouse.X or mouse.Y ~= lastMouse.Y) then
		driftX, driftY = driftX * 0.8 + mouse.X - lastMouse.X, driftY * 0.8 + mouse.Y - lastMouse.Y
		if math.sqrt(driftX * driftX + driftY * driftY) > 6 then
			lean(driftX, driftY)
		end
	end
	lastMouse = mouse
end

local function holdButton(button: TextButton, what: string)
	button.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1 then
			hold(what, true)
			local start = input.Position
			local done: RBXScriptConnection
			done = input.Changed:Connect(function()
				if input.UserInputState == Enum.UserInputState.End or input.UserInputState == Enum.UserInputState.Cancel then
					done:Disconnect()
					hold(what, false)
				elseif what == "block" then
					local slid = input.Position - start
					if slid.Magnitude > 14 then
						lean(slid.X, slid.Y)
						start = input.Position
					end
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
Hud.bandage.Activated:Connect(function()
	act:FireServer("bandage")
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
local HAPPENED: { [string]: (a: any, b: any, c: any, d: any, e: any) -> () } = {
	hit = function(slot, damage, by, plated)
		if by == me.UserId then
			landed = true
			swing:hit()
		end
		if plated then
			play("guard", 1.8)
		end
		local z = zombies[slot]
		if z then
			z.state = 3
			Hud.number(damage, Vector3.new(z.x * TILE, z.high + 5.5, z.y * TILE), false)
		end
	end,
	die = function(slot, damage, away, by)
		if by == me.UserId then
			landed = true
			swing:hit()
		end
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
			s:begin(toward, false, 1, 1)
			play("swing", 0.9)
		end
	end,
	hurt = function(id, damage, away, strength, hard)
		local player = Players:GetPlayerByUserId(id)
		local at = chest(player)
		if at then
			Hud.number(damage, at, true)
		end
		if player == me then
			Hud.hurt()
			push += Vector3.new(math.cos(away), 0, math.sin(away)) * strength * TILE
			if hard then
				shake = 0.5
			end
		end
	end,
	block = function(id)
		if id == me.UserId then
			play("guard", 1.5)
			quickFor, quickBy = Numbers.intensity.riposteWindow, Numbers.intensity.riposteWindup
		end
	end,
	parry = function(id)
		if id == me.UserId then
			play("guard", 2)
			Hud.say("", "Parry!", 0.8)
			quickFor, quickBy = Numbers.intensity.riposteWindow, Numbers.intensity.riposteWindup
		end
	end,
	broken = function(id)
		if id == me.UserId then
			Hud.say("", "Guard broken", 1.2)
		end
	end,
	wrong = function(id)
		if id == me.UserId then
			Hud.say("", "Wrong guard", 0.8)
		end
	end,
	infected = function(id)
		if id == me.UserId then
			Hud.say("", "Infected", 1.5)
		end
	end,
	fury = function(id)
		if id == me.UserId then
			Hud.say("", "Aggression", 0.8)
		end
	end,
	turned = function(id)
		local player = Players:GetPlayerByUserId(id)
		Hud.say("", `{if player then player.DisplayName else "A friend"} has turned`, 2.5)
	end,
	surge = function()
		Hud.say("", "Horde surge", 3)
		play("guard", 0.6)
	end,
	blast = function(x, y)
		local at = Vector3.new(x * TILE, groundAt(x, y) + 1, y * TILE)
		local boom = Instance.new("Explosion")
		boom.BlastPressure = 0
		boom.BlastRadius = 0
		boom.DestroyJointRadiusPercent = 0
		boom.ExplosionType = Enum.ExplosionType.NoCraters
		boom.Position = at
		boom.Parent = workspace
		if (at - spot).Magnitude < 9 * TILE then
			shake = 0.5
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
		Hud.say(`Wave {wave}`, if tougher then "Tougher zombies" else nil)
		play("guard", 0.7)
	end,
	cleared = function(wave, skipped)
		Hud.say(`Wave {wave} {if skipped then "skipped" else "cleared"}`)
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
			what(n[2], n[3], n[4], n[5], n[6])
		end
	end
end)

---------- every frame ----------
local sent = { block = false, sprint = false, help = false, face = 0, side = 1, at = 0 }
local function tell(what: string, on: boolean)
	if (sent :: any)[what] ~= on then
		(sent :: any)[what] = on
		act:FireServer(what, on, face, side)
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
	feetNow = feet
	local up = standing(me)
	local stunned = me:GetAttribute("Stunned") == true
	local moving = human.MoveDirection.Magnitude > 0.1
	quickFor = math.max(0, quickFor - dt)
	if not up or stunned then
		swing:stop()
	end
	local ended, again = swing:tick(dt, held.block)
	if ended then
		if landed and fact(me, "Level", 1) >= Numbers.levels.spike then
			quickFor, quickBy = Numbers.levels.followWindow, Numbers.levels.followWindup
		end
		if again and canSwing() and fact(me, "Stamina", 100) >= Numbers.knight.swingCost then
			local toward, slot = aim(feet)
			begin(toward, slot)
			-- where it goes; the server knows from the press that it is wanted
			if not held.attack then
				act:FireServer("strike", nil, toward, slot)
			end
		end
	end
	blocking = held.block and up and not stunned and swing.n == 0 and fact(me, "Stamina", 100) > 0
	if up and (swing.n == 0 or swing:waiting()) then
		if UserInputService.MouseEnabled and not Hud.touch then
			local mouse = UserInputService:GetMouseLocation()
			local ray = (workspace.CurrentCamera :: Camera):ViewportPointToRay(mouse.X, mouse.Y)
			local at = ray.Origin + ray.Direction * ((feet.Y + 1.5 - ray.Origin.Y) / ray.Direction.Y) - feet
			face = math.atan2(at.Z, at.X)
		elseif blocking or swing.n > 0 then
			face = aim(feet)
		elseif moving then
			face = math.atan2(human.MoveDirection.Z, human.MoveDirection.X)
		end
		if swing.n > 0 then
			swing.face = face
		end
	end
	local sprinting = held.sprint and moving and up and not blocking and swing.n == 0 and fact(me, "Stamina", 100) > 0
	tell("block", held.block and up)
	tell("sprint", sprinting)
	tell("help", held.help and up)
	local turned = math.abs(sent.face - face) > 0.1 and os.clock() - sent.at > 0.15
	if sent.block and (side ~= sent.side or turned) then
		sent.at, sent.face, sent.side = os.clock(), face, side
		act:FireServer("block", true, face, side)
	end
	Hud.guard(side, blocking, if Hud.touch or not up then nil else UserInputService:GetMouseLocation())

	local pace = Numbers.knight.speed * TILE
	if not up or stunned or swing:rooted() then
		pace = 0
	elseif swing.n > 0 or blocking then
		pace *= 0.5
	elseif sprinting then
		pace *= Numbers.knight.sprint
	end
	if me:GetAttribute("Slow") then
		pace *= 0.5
	end
	if me:GetAttribute("Fury") then
		pace *= Numbers.intensity.burstSpeed
	end
	local x, y = feet.X / TILE, feet.Z / TILE
	if Field.water(x, y) and feet.Y < groundAt(x, y) + 0.3 then
		pace *= Numbers.water
	end
	human.WalkSpeed = pace
	-- too tired to jump
	human:SetStateEnabled(Enum.HumanoidStateType.Jumping, up and not stunned and fact(me, "Stamina", 100) >= Numbers.jump.cost)

	local goX, goY = push.X * dt / TILE, push.Z * dt / TILE
	push *= 0.02 ^ dt
	if swing.n > 0 then
		local part = swing:glide() - covered
		covered += part
		local c, sn = math.cos(swing.face), math.sin(swing.face)
		local ahead = forward * part
		-- stop at a zombie in the way instead of passing through
		for _, z in zombies do
			local along = (z.x - x) * c + (z.y - y) * sn
			local across = math.abs((z.y - y) * c - (z.x - x) * sn)
			local room = radius(z) + Numbers.knight.size + 0.08
			if along > 0 and across < room then
				ahead = math.min(ahead, math.max(0, along - room))
			end
		end
		goX += c * ahead - sn * sideways * part
		goY += sn * ahead + c * sideways * part
	end
	-- a crowd pushes you about, as you push it
	if up then
		for _, z in zombies do
			local dx, dy = x - z.x, y - z.y
			local room = radius(z) + Numbers.knight.size
			local d = math.sqrt(dx * dx + dy * dy)
			if d > 0.01 and d < room then
				goX += dx / d * (room - d) * math.min(0.5, 15 * dt)
				goY += dy / d * (room - d) * math.min(0.5, 15 * dt)
			end
		end
	end
	local jump = Vector3.zero
	local far = math.sqrt(goX * goX + goY * goY)
	-- the spot half a body ahead must be free, or the move would end inside a tree
	if far > 1e-4 and Field.passable(x, y, x + goX + goX / far * 0.3, y + goY + goY / far * 0.3) then
		jump = Vector3.new(goX, 0, goY) * TILE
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

-- jumping costs stamina
local function onCharacter(character: Model)
	local human = character:WaitForChild("Humanoid") :: Humanoid
	human.UseJumpPower = false
	human.JumpHeight = Numbers.jump.up * STEP * 2
	human.StateChanged:Connect(function(_, new)
		if new == Enum.HumanoidStateType.Jumping then
			act:FireServer("jump")
		end
	end)
end
me.CharacterAdded:Connect(onCharacter)
if me.Character then
	task.spawn(onCharacter, me.Character)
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
			f.swing:tick(dt, blockNow)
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
		if z.state == 1 and (feet - spot).Magnitude < 5 * TILE then
			Hud.sign(feet + Vector3.new(0, 6.4, 0), z.side)
		end
		-- trees must not hide the ones close enough to bite
		if #people < 16 and (feet - spot).Magnitude < 4 * TILE then
			table.insert(people, feet)
		end
	end
	Hud.signsDone()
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
	if phase ~= "lost" then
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
	Hud.over(`You fell in wave {fact(workspace, "Wave", 1)}`, lines)
end

local sinceHud = 1
RunService:BindToRenderStep("Game", Enum.RenderPriority.Camera.Value + 1, function(dt)
	dt = math.min(dt, 0.1)
	readMouse()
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
			fact(me, "Stamina", 1) / fact(me, "MaxStamina", 1),
			fact(me, "Infection", 0) / 100,
			fact(me, "Bandages", 0)
		)
		Hud.down(not standing(me) and phase == "fight")
		Hud.wave(fact(workspace, "Wave", 0), phase :: string, fact(workspace, "Timer", 0))
		results(phase :: string)
	end
end)
