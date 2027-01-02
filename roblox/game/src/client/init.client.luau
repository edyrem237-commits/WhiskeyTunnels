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
local WaveKit = require(Shared.WaveKit)
local DivineView = require(script.Parent.DivineView)
local Effects = require(script.Effects)
local Marks = require(script.Marks)
local Props = require(script.Props)
local Hud = require(script.Hud)
local Panels = require(script.Panels)
local Trees = require(script.Trees)
local SkillTree = require(script.SkillTree)
local Orders = require(Shared.Orders)
local OrdersMenu = require(Shared.OrdersMenu)
local Skills = require(Shared.Skills)
local Sounds = require(script.Sounds)
local SpellRadial = require(script.SpellRadial)
local SpellWheel = require(Shared.SpellWheel)
local Move = require(Shared.Move)
local Play = require(Shared.Play)
local PlayStart = require(Shared.PlayStart)
local HudView = require(Shared.HudView)
local Pose = require(Shared.Pose)
local Stance = require(Shared.Stance)
local SimMove = require(Shared.SimMove)
local Snap = require(Shared.Snap)
local Controls = require(Shared.Controls)
local Forts = require(script.Forts)
local Weather = require(script.Weather)
local Look = require(Shared.Look)
local BuildKinds = require(Shared.BuildKinds)
local Crossbow = require(Shared.Crossbow)
local Bow = require(Shared.Bow)
local Gear = require(Shared.Gear)
local Melee = require(Shared.Melee)
local KnightExec = require(Shared.KnightExec)
local Vision = require(Shared.Vision)
local Fog = require(script.Fog)
local Interp = require(Shared.Interp)
local Classes = require(Shared.data.Classes)
local Maps = require(Shared.Maps)
local Water = require(Shared.Water)
local Glyphs = require(Shared.Glyphs)
local Delve = require(Shared.Delve)
local Falls = require(Shared.Falls)
local Death = require(Shared.Death)
local Ships = require(Shared.Ships)
local Looks = require(Shared.Looks)
local News = require(Shared.News)
local Atlas = require(Shared.data.Atlas)
local Keys = require(Shared.Keys)
local Inv = require(Shared.Inv)
local Clothes = require(Shared.Clothes)
local MageOrbs = require(script.MageOrbs)
local Plants = require(script.Plants)
local DyeRun = require(script.DyeRun)
local DollDraw = require(script.DollDraw)
local Warm = require(script.Warm)
local play = Sounds.play
local horde = ReplicatedStorage:WaitForChild("Horde") :: UnreliableRemoteEvent
local news = ReplicatedStorage:WaitForChild("News") :: RemoteEvent
local act = ReplicatedStorage:WaitForChild("Act") :: RemoteEvent

-- Luau/Roblox allow 200 locals per function. This file's main chunk sat at 199
-- (0c6e51ab) until 0612e53c added `local Melee = require(Shared.Melee)` and
-- the 200th register failed to allocate. Requires stay in the chunk; the rest
-- of the client runs in clientMain so each function stays under the limit.
local function clientMain()
local Act = require(Shared.Act)
local CombatLog = require(Shared.CombatLog)
local CombatDraw = require(Shared.CombatDraw)
local Crowd = require(Shared.Crowd)
local TILE, STEP = Config.tile, Config.step
-- data/defaults.json water.sink: body drawn that share of its height below the surface.
local me = Players.LocalPlayer
do
	local saved = me:GetAttribute("KeyBinds")
	if type(saved) == "string" then
		Keys.decode(saved)
	end
	local vols = me:GetAttribute("Volumes")
	if type(vols) == "string" then
		local SoundsVol = require(Shared.SoundsVol)
		if SoundsVol.validEncode(vols) then
			SoundsVol.setAll(SoundsVol.decode(vols))
		end
	end
end

---------- camera ----------
-- From high in the +x +z corner through a narrow lens, which comes close to the web game's flat angle.
local LENS = 20
local BACK: CFrame = CFrame.lookAt(Vector3.new(math.cos(math.pi / 6), math.sqrt(2) / 2, math.cos(math.pi / 6)), Vector3.zero)
local DISTANCE = Look.cameraDistance(TILE)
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
Panels.dress()
Props.boot()
Hud.loading(nil)
Hud.showMenu()
Hud.say(Config.title, "Choose a mode", 4)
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
local function standing(who: Instance): boolean
	return fact(who, "Hp", 1) > 0 and not who:GetAttribute("Dead")
end
local function rootOf(player: Player): BasePart?
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	return if root and root:IsA("BasePart") then root else nil
end
-- where a figure's feet are
local function rootLift(human: Humanoid?, root: BasePart): number
	if human and human.RigType == Enum.HumanoidRigType.R15 then
		return Move.rootLift(human.HipHeight, root.Size.Y, true)
	end
	return Move.rootLift(0, root.Size.Y, false)
end
local function feetOf(player: Player, root: BasePart): Vector3
	local human = (player.Character :: Model):FindFirstChildOfClass("Humanoid")
	return root.Position - Vector3.new(0, rootLift(human, root), 0)
end

---------- zombies ----------
type Zombie = {
	shownTint: Color3?,
	x: number, y: number, high: number,
	fromX: number, fromY: number, fromT: number, toX: number, toY: number, toT: number, face: number,
	look: number, said: number, state: number, side: number, walked: number,
	heard: number, panel: Panels.Panel,
	hp: number,
	air: number,
	bar: BillboardGui?,
	barHp: number?,
	barFill: Frame?,
	shownName: string?, shownX: number?, shownY: number?, shownZ: number?, shownClear: number?, shownLit: boolean?,
	flip: number?, back: number?, ringT: number?, wet: boolean?,
	fallKind: Falls.Kind?,
	n: number?,
	still: number?,
}
type Body = { panel: Panels.Panel, name: string, feet: Vector3, age: number, side: number, slide: Vector3, look: number, face: number, how: string?, seed: number }
local zombies: { [number]: Zombie } = {}
local gone: { [number]: number } = {} -- slots of the newly dead: a late message must not raise them
local bodies: { Body } = {}
local nearZombies: { { slot: number, z: Zombie } } = {}
local NEAR_COMBAT = Numbers.combo.assist + Numbers.armored.size + 2

local function refreshNearZombies(x: number, y: number)
	table.clear(nearZombies)
	for slot, z in zombies do
		if math.abs(z.x - x) + math.abs(z.y - y) < NEAR_COMBAT then
			table.insert(nearZombies, { slot = slot, z = z })
		end
	end
end

local function showZombiePanel(z: Zombie, name: string, feet: Vector3, hide: boolean, tint: Color3?)
	local clear = if hide then 1 else 0
	if
		z.shownName == name
		and z.shownClear == clear
		and z.shownLit == not hide
		and z.shownTint == tint
		and z.shownX
		and (feet.X - z.shownX) ^ 2 + (feet.Y - z.shownY) ^ 2 + (feet.Z - z.shownZ) ^ 2 < 0.04
	then
		return
	end
	z.shownTint = tint
	z.shownName, z.shownX, z.shownY, z.shownZ, z.shownClear, z.shownLit = name, feet.X, feet.Y, feet.Z, clear, not hide
	Panels.show(z.panel, name, feet, clear, nil, nil, nil, tint)
end

local function groundAt(x: number, y: number): number
	return Field.height(x, y) * STEP
end

horde.OnClientEvent:Connect(function(packet: buffer)
	local now = os.clock()
	Packet.read(packet, function(slot, x, y, face, look, state, side, hp, air, n)
		if gone[slot] and now - gone[slot] < 1 then
			return
		end
		local z = zombies[slot]
		if not z or math.abs(x - z.x) + math.abs(y - z.y) > 5 or z.look ~= look then
			if z then
				if z.bar then
					Warm.giveBar(z.bar)
				end
				Panels.give(z.panel)
			end
			z = {
				x = x, y = y, high = groundAt(x, y), fromX = x, fromY = y, fromT = now - 1 / Config.sendRate, toX = x, toY = y, toT = now, face = face, look = look, said = 0, state = state, side = side,
				walked = slot % 4, heard = now, panel = Panels.take("zombie", `z{slot}`), hp = hp or 1, air = air or 0, bar = nil :: BillboardGui?,
				fallKind = Falls.pick(look * 19 + slot),
				n = n or 0, still = 9,
			}
			zombies[slot] = z
		else
			Interp.push(z, x, y, now, 1 / Config.sendRate, 0.008)
		end
		z.face, z.state, z.side, z.heard, z.hp, z.air, z.n = face, state, side, now, hp or 1, air or 0, n or 0
	end)
end)

-- Screen right is +x -y of the field, and away from the viewer is -x -y.
local function zombiePicture(z: Zombie, clock: number): string
	local pose = {
		look = z.look,
		face = z.face,
		state = z.state,
		walked = z.walked,
		falling = false,
		flip = z.flip,
		back = z.back,
		n = z.n,
		side = z.side,
		still = z.still,
		clock = clock,
	}
	local name = Pose.zombie(pose)
	z.flip, z.back = pose.flip, pose.back
	return name
end

local function drop(slot: number, away: number?, how: string?)
	local z = zombies[slot]
	Marks.gone(slot)
	gone[slot] = os.clock()
	if not z then
		return
	end
	if z.bar then
		Warm.giveBar(z.bar)
	end
	zombies[slot] = nil
	local slide = if away then Vector3.new(math.cos(away), 0, math.sin(away)) * 5 else Vector3.zero
	z.state = 3
	table.insert(bodies, {
		panel = z.panel,
		-- FoeArt.fall / DeathArt use the hurt cell, never ship-drop CLAWS.fall.
		name = Pose.zombie({ look = z.look, face = z.face, state = 3, walked = z.walked, falling = false }),
		feet = Vector3.new(z.x * TILE, z.high, z.y * TILE),
		age = 0,
		look = z.look,
		face = z.face,
		side = if slide:Dot(BACK.RightVector) >= 0 then 1 else -1,
		slide = slide,
		how = how,
		seed = z.look * 19 + slot,
	})
end

---------- the Knight here ----------
local swing = Swing.new()
local knightRipAtk: any? = nil -- web atk.knightRip on the local combo
local execAtk: any? = nil -- web atk.execution / hiltGrip on the local combo
local face = math.pi / 4
local held = { attack = false, block = false, sprint = false, help = false, crouch = false, skip = 0 }
local spellPick = 1
local spellReady: string? = nil
local spellHand = false
local glyphHand = false
local glyphId = "light"
local lastSpellAim = 0
local pred = SimMove.fresh(Field.size / 2 + 0.5, Field.size / 2 + 0.5)
local vis = SimMove.fresh(Field.size / 2 + 0.5, Field.size / 2 + 0.5)
local stance = pred
local lastPace = 0
local slideDir: Move.Dir? = nil
local pending: { SimMove.Sample } = {}
local inputSeq = 0
local lastAck = 0
local moveAcc = 0
local jumpQueued = false
local hardDraw = true
local drawX, drawY = pred.x, pred.y
local snapMode, snapErr = "keep", 0
local buildOn = false
local buildKind = "wall"
local buildMat = "wood"
local pendingOrder: { target: number, kind: string, all: boolean? }? = nil
local orderPress: { id: number, at: number, x: number, y: number }? = nil

local function pilotId(): number
	local p = me:GetAttribute("Pilot")
	return if type(p) == "number" then p // 1 else me.UserId
end

local function spellIds(facts: Instance): { string }
	local csv = facts:GetAttribute("Spells")
	if type(csv) == "string" and csv ~= "" then
		return string.split(csv, ",")
	end
	return {}
end

local function bodyFacts(): Instance
	local id = pilotId()
	if id == me.UserId then
		return me
	end
	local folder = workspace:FindFirstChild("Party")
	if folder then
		local facts = folder:FindFirstChild(tostring(id))
		if facts then
			return facts
		end
	end
	return me
end

local function spellKnown(): { [string]: boolean }
	local t: { [string]: boolean } = {}
	for _, id in spellIds(bodyFacts()) do
		t[id] = true
	end
	return t
end

local function wheelSlots(facts: Instance): { string? }
	local csv = facts:GetAttribute("SpellWheel")
	if type(csv) == "string" and csv ~= "" then
		return SpellWheel.parse(csv)
	end
	local ids = spellIds(facts)
	local out = table.create(SpellWheel.slotCount())
	for i = 1, #out do
		out[i] = ids[i]
	end
	return out
end

local function pilotSpeed(): number
	local cls = me:GetAttribute("PilotClass")
	return Move.classSpeed(if type(cls) == "string" then cls else "knight", fact(bodyFacts(), "Level", 1))
end

type Kit = { combo: Swing.Combo, swingCost: number?, reset: number? }
local function kitOf(class: string?): Kit?
	if not class then
		return nil
	end
	local extra = (Classes :: any).kits
	return (Numbers.companions.kits :: any)[class] or (if extra then extra[class] else nil)
end

local function swingCost(): number
	local cls = me:GetAttribute("PilotClass")
	if cls == nil or cls == "knight" then
		return Numbers.knight.swingCost
	end
	local kit = kitOf(cls)
	return if kit and kit.swingCost then kit.swingCost else Numbers.knight.swingCost
end

---------- the party (before combat input; Luau locals are not hoisted) ----------
type Figure = {
	panel: Panels.Panel, swing: Swing.Swing, face: number, walked: number, last: Vector3?, roll: number,
	name: string, art: string, class: string, npc: boolean,
	feet: Vector3?, x: number, y: number, high: number,
	fromX: number, fromY: number, fromT: number, toX: number, toY: number, toT: number,
	hurtT: number, clock: number, octant: number?, trailT: number, ringT: number, wet: boolean, moving: boolean,
	layers: { [string]: Panels.Panel },
	dyeKey: string?,
	dolls: { Panels.Panel }?,
	dollState: DollPose.ViewState?,
	dollCreated: number?,
}
local figures: { [number]: Figure } = {}
local function figureOf(id: number, name: string, class: string?): Figure
	local f = figures[id]
	local kit = kitOf(class)
	local combo = if kit then kit.combo else nil
	if not f then
		f = {
			panel = Panels.take("doll", `fig{id}`), swing = Swing.new(combo, if combo then combo.reset * 2 else nil), face = math.pi / 4,
			walked = 0, last = nil, roll = 0, name = name, art = Pose.prefix(class), class = class or "knight",
			npc = class ~= nil,
			feet = nil, x = -99, y = -99, high = 0, fromX = -99, fromY = -99, fromT = 0, toX = -99, toY = -99, toT = 0,
			hurtT = 0, clock = id % 7 * 0.11, trailT = 0, ringT = 0, wet = false, moving = false,
			layers = {}, dyeKey = nil,
		} :: Figure
		figures[id] = f
	elseif class and class ~= f.class then
		f.class = class
		f.art = Pose.prefix(class)
		f.name = name
		if combo then
			f.swing = Swing.new(combo, combo.reset * 2)
		end
		for _, p in f.layers do
			Panels.give(p)
		end
		f.layers = {}
		DollDraw.release(f)
	end
	f.layers = f.layers or {}
	return f
end

local function showLayer(f: Figure, key: string, picName: string?, at: Vector3, roll: number, flash: number, tint: Color3?)
	local p = f.layers[key]
	if not picName then
		if p then
			Panels.park(p)
		end
		return
	end
	if not p then
		p = Panels.take("doll", key)
		f.layers[key] = p
	end
	Panels.show(p, picName, at + Vector3.new(0, 0.04, 0), 0, roll, flash, nil, tint)
end
local function forget(id: number)
	local f = figures[id]
	if f then
		Panels.give(f.panel)
		for _, p in f.layers do
			Panels.give(p)
		end
		DollDraw.release(f)
		figures[id] = nil
		Hud.name(id, nil)
	end
	MageOrbs.forget(id)
end
Players.PlayerRemoving:Connect(function(player)
	forget(player.UserId)
end)
local party = workspace:WaitForChild("Party")
party.ChildRemoved:Connect(function(facts)
	forget(tonumber(facts.Name) :: number)
end)
type Someone = { id: number, facts: Instance, figure: Figure, player: Player? }
local everyoneList: { Someone } = {}
local function everyone(): { Someone }
	table.clear(everyoneList)
	for _, player in Players:GetPlayers() do
		local figure = figureOf(player.UserId, player.DisplayName)
		table.insert(everyoneList, { id = player.UserId, facts = player, figure = figure, player = player })
	end
	for _, facts in party:GetChildren() do
		local id = tonumber(facts.Name) :: number
		local figure = figureOf(id, facts:GetAttribute("Name") :: string, facts:GetAttribute("Class") :: string)
		table.insert(everyoneList, { id = id, facts = facts, figure = figure })
	end
	return everyoneList
end
local function nameOf(id: number): string
	local f = figures[id]
	return if f then f.name else "A friend"
end
local function fakeMember(id: number, facts: Instance): any
	local spells: { [string]: boolean } = {}
	for _, sid in spellIds(facts) do
		spells[sid] = true
	end
	local class = facts:GetAttribute("Class")
	local sub = facts:GetAttribute("Subclass")
	local allowed: { [string]: boolean } = {}
	local csv = facts:GetAttribute("RtsAllowed")
	if type(csv) == "string" and csv ~= "" then
		for _, flag in string.split(csv, ",") do
			local eq = string.find(flag, "=", 1, true)
			if eq then
				allowed[string.sub(flag, 1, eq - 1)] = string.sub(flag, eq + 1) == "1"
			else
				allowed[flag] = true
			end
		end
	end
	local holdX, holdY = facts:GetAttribute("HoldX"), facts:GetAttribute("HoldY")
	local task = facts:GetAttribute("Task")
	return {
		id = id,
		mind = if type(class) == "string" then { class = class } else nil,
		subclass = if type(sub) == "string" then sub else nil,
		task = if type(task) == "string" and task ~= "" then { type = task } else nil,
		stats = { spells = spells },
		hp = fact(facts, "Hp", 1),
		maxHp = fact(facts, "MaxHp", 1),
		stamina = fact(facts, "Stamina", 1),
		maxStamina = fact(facts, "MaxStamina", 1),
		mana = fact(facts, "Mana", 0),
		maxMana = fact(facts, "MaxMana", 0),
		infection = fact(facts, "Infection", 0) / 100,
		down = fact(facts, "Down", 0),
		holdAt = if type(holdX) == "number" and type(holdY) == "number" then { x = holdX, y = holdY } else nil,
		rts = {
			post = facts:GetAttribute("RtsPost") or "follow",
			fire = facts:GetAttribute("RtsFire") or "free",
			dist = facts:GetAttribute("RtsDist") or "mid",
			allowed = allowed,
		},
		kit = { name = facts:GetAttribute("Name") or "Companion" },
	}
end
local function pilotMember(): Someone?
	for _, one in everyone() do
		if one.id == pilotId() then
			return one
		end
	end
	return nil
end
local function feetFromFacts(facts: Instance): Vector3
	local x, y = fact(facts, "X", 0), fact(facts, "Y", 0)
	local z = facts:GetAttribute("Z")
	local gy = if type(z) == "number" then SimMove.studsY(z, STEP) else groundAt(x, y)
	return Vector3.new(x * TILE, gy, y * TILE)
end
local function plantRoot(root: BasePart, at: Vector3)
	local character = me.Character
	local human = if character then character:FindFirstChildOfClass("Humanoid") else nil
	local lift = rootLift(human, root)
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	root.CFrame = CFrame.new(at.X, at.Y + lift, at.Z)
	spot = Vector3.new(at.X, at.Y, at.Z)
	if human then
		human.PlatformStand = false
		human.Sit = false
		human.AutoRotate = false
		human:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
		human:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
		human:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false)
		human:ChangeState(Enum.HumanoidStateType.Running)
	end
	swing:stop()
	Stance.resetMotion(stance)
	slideDir = nil
	lastPace = 0
	pred.x, pred.y = at.X / TILE, at.Z / TILE
	pred.z, pred.vz = SimMove.groundZ(pred.x, pred.y), 0
	pred.vx, pred.vy = 0, 0
	pred.steerX, pred.steerY = 0, 0
	table.clear(pending)
	hardDraw = true
	drawX, drawY = pred.x, pred.y
	local ackNow = me:GetAttribute("MoveSeq")
	lastAck = if type(ackNow) == "number" then ackNow else lastAck
	SimMove.copyPose(pred, vis)
	for _, f in figures do
		f.last = nil
		f.walked = 0
	end
end
local function snapToPilot(id: number)
	local root = rootOf(me)
	if not root then
		return
	end
	if id == me.UserId then
		local kx = me:GetAttribute("KnightX")
		local ky = me:GetAttribute("KnightY")
		if type(kx) == "number" and type(ky) == "number" then
			plantRoot(root, Vector3.new(kx * TILE, groundAt(kx, ky), ky * TILE))
		end
		return
	end
	for _, one in everyone() do
		if one.id == id then
			plantRoot(root, feetFromFacts(one.facts))
			break
		end
	end
end
me:GetAttributeChangedSignal("Pilot"):Connect(function()
	snapToPilot(pilotId())
end)
me:GetAttributeChangedSignal("PilotClass"):Connect(function()
	local cls = HudView.casterClass(me:GetAttribute("PilotClass"), me:GetAttribute("PilotSubclass"))
	-- All spells keeps the chosen id after ~ so the F4 list / wheel still casts.
	if cls ~= "mage" and cls ~= "cleric" and not Hud.devCasting() then
		spellHand = false
		spellReady = nil
	end
end)
local function openCompanionOrders(targetId: number)
	local ctrl = pilotMember() or everyone()[1]
	if not ctrl then
		return
	end
	local target: Someone? = nil
	for _, one in everyone() do
		if one.id == targetId then
			target = one
			break
		end
	end
	if not target or target.player then
		return
	end
	local rows = Orders.rows(fakeMember(target.id, target.facts), fakeMember(ctrl.id, ctrl.facts))
	local function reopen()
		openCompanionOrders(targetId)
	end
	Hud.ordersOpen(target.figure.name, rows, function(orderId, extra, everyone)
		if orderId == "attack" then
			pendingOrder = { target = targetId, kind = "attack", all = everyone }
			Hud.say("", "Click a zombie to attack", 1.2)
			Hud.ordersPickHint("click an enemy   right click: cancel")
			return
		end
		if orderId == "go" then
			pendingOrder = { target = targetId, kind = "go", all = everyone }
			Hud.say("", "Click where they should stand", 1.2)
			Hud.ordersPickHint("click the spot to hold   right click: cancel")
			return
		end
		act:FireServer("order", targetId, orderId, extra, everyone == true)
		if extra ~= nil then
			reopen()
		end
	end, function()
		local ids = {}
		for _, one in everyone() do
			if not one.player and fact(one.facts, "Hp", 1) > 0 then
				table.insert(ids, one.id)
			end
		end
		if #ids == 0 then
			return
		end
		local at = 1
		for i, id in ids do
			if id == targetId then
				at = i
				break
			end
		end
		openCompanionOrders(ids[at % #ids + 1])
	end)
end
Hud.partyCycle(function(memberId)
	-- Fight: left-click a portrait takes that body (web setCtrl / takeControl). Rest: cycle companion class.
	local phase = workspace:GetAttribute("Phase")
	if phase == "fight" or memberId == me.UserId then
		act:FireServer("order", memberId, "control")
		return
	end
	if memberId < 0 then
		act:FireServer("class", memberId)
	end
end)
Hud.onInv(function(op, a, b)
	act:FireServer("inv", op, a, b)
end)
Hud.onPlay(function(mode, party)
	Hud.loading("Loading")
	local coded = party or Hud.partyEncode()
	local packs = PlayStart.warmModes(mode, coded)
	local ok, problem = pcall(function()
		local lookNames: { string } = {}
		for _, s in PlayStart.memberLooks(coded) do
			for _, name in Looks.picNamesFor(Looks.decode(s)) do
				table.insert(lookNames, name)
			end
		end
		for _, name in PlayStart.weaponPics(coded) do
			table.insert(lookNames, name)
		end
		for _, name in PlayStart.dollPics(coded) do
			table.insert(lookNames, name)
		end
		local lookSheets = Panels.sheetsForPics(lookNames)
		local stages = math.max(1, #packs + 1)
		for i, pack in packs do
			Panels.loadMode(pack, function(share: number)
				Hud.loading(`Loading {math.floor((i - 1 + share) / stages * 100)}%`)
			end)
			task.wait()
		end
		Panels.loadSheets(lookSheets, function(share: number)
			Hud.loading(`Loading {math.floor((#packs + share) / stages * 100)}%`)
		end)
		task.wait()
		Warm.play(coded, function(msg: string)
			Hud.loading(msg)
		end)
	end)
	if not ok then
		Hud.loading("The art could not load. (" .. tostring(problem) .. ")")
		return
	end
	Hud.loading(nil)
	act:FireServer("looks", Hud.looksEncode())
	act:FireServer("play", mode, coded)
	Hud.hideMenu()
	Hud.say(Config.title, PlayStart.label(mode), 3)
end)
Hud.onMap(function(id)
	Hud.loading("Loading")
	pcall(function()
		for _, mode in PlayStart.artModes(id) do
			Panels.loadMode(mode)
			task.wait()
		end
	end)
	Hud.loading(nil)
	if id == "delve" then
		act:FireServer("delve")
	else
		act:FireServer("map", id)
	end
end)
Hud.partyOrder(function(memberId)
	openCompanionOrders(memberId)
end)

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
	for _, entry in nearZombies do
		local i, z = entry.slot, entry.z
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

-- Tile under the mouse, or a few steps along facing (touch / gamepad).
local function cursorTile(from: Vector3): (number, number)
	if UserInputService.MouseEnabled and not Hud.touch then
		local mouse = UserInputService:GetMouseLocation()
		local ray = (workspace.CurrentCamera :: Camera):ViewportPointToRay(mouse.X, mouse.Y)
		if math.abs(ray.Direction.Y) > 1e-4 then
			local far = (from.Y - ray.Origin.Y) / ray.Direction.Y
			local at = ray.Origin + ray.Direction * far
			return at.X / TILE, at.Z / TILE
		end
	end
	return from.X / TILE + math.cos(face) * 4, from.Z / TILE + math.sin(face) * 4
end

-- Where a swing goes, and at whom.
local function aim(from: Vector3): (number, number)
	local slot, z = meant(from)
	if z then
		return math.atan2(z.y - from.Z / TILE, z.x - from.X / TILE), slot
	end
	local tx, ty = cursorTile(from)
	return math.atan2(ty - from.Z / TILE, tx - from.X / TILE), 0
end

-- Abilities that land on a spot need to know where the cursor is.
local function tellCursor(from: Vector3)
	local x, y = cursorTile(from)
	act:FireServer("aim", x, y)
end

-- A step carries the Knight up to the zombie it is meant for, and stops near the end of the weapon's reach.
local function plan(from: Vector3, slot: number)
	local step = swing:step()
	if not step then
		return
	end
	covered, forward, sideways = 0, step.forward, step.side
	local z = zombies[slot]
	local wid = bodyFacts():GetAttribute("Weapon")
	if type(wid) ~= "string" or wid == "" then
		wid = me:GetAttribute("PilotWeapon")
	end
	local body = { size = Numbers.knight.size, weapon = if type(wid) == "string" then wid else nil, mind = { class = "knight" } }
	if z then
		local d = math.sqrt((z.x - from.X / TILE) ^ 2 + (z.y - from.Z / TILE) ^ 2)
		forward, sideways = Melee.planLunge(body, step, Numbers.combo, d, radius(z))
	end
end

local feetNow = Vector3.zero
local tired = 0
-- Declared before pressAttack: Luau locals are not hoisted, so a later `local function tileHere` is a nil global.
local function tileHere(): { x: number, y: number }
	return { x = feetNow.X / TILE, y = feetNow.Z / TILE }
end
local function begin(toward: number, slot: number)
	local quick = if quickFor > 0 then quickBy else 1
	quickFor, landed = 0, false
	local bf = bodyFacts()
	swing:begin(toward, held.attack, fact(bf, "Stamina", 100) / fact(bf, "MaxStamina", 100), quick)
	face = toward
	knightRipAtk = nil
	execAtk = nil
	if quick == Numbers.intensity.riposteWindup then
		local cls = bf:GetAttribute("Class") or me:GetAttribute("PilotClass") or "knight"
		local wid = bf:GetAttribute("Weapon")
		if type(wid) ~= "string" or wid == "" then
			wid = me:GetAttribute("PilotWeapon")
		end
		local body = { size = Numbers.knight.size, weapon = if type(wid) == "string" then wid else nil, mind = { class = cls } }
		local K = Melee.knightRiposteKit(body)
		if K then
			Melee.applyKnightRiposteSwing(swing, 1, 1, K)
			knightRipAtk = K
			local step = Melee.knightRiposteStep(K)
			local z = zombies[slot]
			if z then
				local d = math.sqrt((z.x - feetNow.X / TILE) ^ 2 + (z.y - feetNow.Z / TILE) ^ 2)
				forward, sideways = Melee.planLunge(body, step, Numbers.combo, d, radius(z))
			else
				forward, sideways = step.forward or 0.48, step.side or 0
			end
			covered = 0
		end
	end
	if not knightRipAtk then
		plan(feetNow, slot)
	end
	play("swing_sword")
end
local function canSwing(): boolean
	return standing(bodyFacts()) and bodyFacts():GetAttribute("Stunned") ~= true and not held.block
end
local function currentSpell(): string
	local facts = bodyFacts()
	local spells = spellIds(facts)
	local ready = spellReady or facts:GetAttribute("Spell")
	if type(ready) == "string" and ready ~= "" then
		return ready
	end
	return spells[spellPick] or spells[1] or ""
end

local function aimAlly(from: Vector3, reach: number): number?
	local tx, ty = cursorTile(from)
	local best: number? = nil
	local score = math.huge
	for _, one in everyone() do
		if fact(one.facts, "Hp", 0) <= 0 then
			continue
		end
		local f = one.figure.feet
		if not f then
			continue
		end
		local mx, my = from.X / TILE, from.Z / TILE
		local px, py = f.X / TILE, f.Z / TILE
		if (px - mx) ^ 2 + (py - my) ^ 2 > reach * reach then
			continue
		end
		local d = (px - tx) ^ 2 + (py - ty) ^ 2
		if d < score then
			best, score = one.id, d
		end
	end
	return best
end

local function castSpell(on: boolean): boolean
	local facts = bodyFacts()
	local class = facts:GetAttribute("Class") or me:GetAttribute("PilotClass")
	local spell = currentSpell()
	-- F4 All spells lets the Knight (or any class) hold a book. Empty spell still blocks.
	if spell == "" then
		return false
	end
	local sub = facts:GetAttribute("Subclass") or me:GetAttribute("PilotSubclass")
	local caster = HudView.casterClass(class, sub)
	if caster ~= "mage" and caster ~= "cleric" and not Hud.devCasting() then
		return false
	end
	local _, slot = aim(feetNow)
	local tx, ty = cursorTile(feetNow)
	local ally: number? = nil
	if spell == "heal" then
		-- the server checks the true reach (Longer Reach adds to it)
		ally = aimAlly(feetNow, (Numbers :: any).divine.spells.heal.maxRange + (Numbers :: any).pathSkills.longerReach.range)
	end
	act:FireServer("cast", spell, on, slot, ally, tx, ty)
	return true
end

local function pressAttack()
	if DivineView.bookOpen() then
		return
	end
	held.attack = true
	if glyphHand then
		local t = tileHere()
		act:FireServer("glyph", glyphId, t.x, t.y, UserInputService:IsKeyDown(Enum.KeyCode.LeftShift))
		glyphHand = false
		return
	end
	if spellHand then
		castSpell(true)
		return
	end
	if buildOn then
		local t = tileHere()
		act:FireServer("build", buildKind, t.x, t.y, buildMat)
		return
	end
	local wid = bodyFacts():GetAttribute("Weapon")
	if type(wid) ~= "string" or wid == "" then
		wid = me:GetAttribute("PilotWeapon")
	end
	if type(wid) == "string" and Gear.item(wid) and Gear.item(wid).shape == "crossbow" then
		local toward, slot = aim(feetNow)
		act:FireServer(Act.fireArgs("attack", inputSeq, toward, slot))
		return
	end
	if pendingOrder then
		local toward, slot = aim(feetNow)
		if pendingOrder.kind == "attack" then
			act:FireServer("order", pendingOrder.target, "attack", slot, pendingOrder.all == true)
		elseif pendingOrder.kind == "go" then
			local t = tileHere()
			act:FireServer("order", pendingOrder.target, "go", t.x, t.y, pendingOrder.all == true)
		end
		pendingOrder = nil
		Hud.ordersClose()
		return
	end
	if not canSwing() then
		return
	end
	local toward, slot = aim(feetNow)
	if swing.n > 0 then
		swing.queued = true
	elseif fact(bodyFacts(), "Stamina", 100) >= swingCost() then
		begin(toward, slot)
	else
		if tired <= 0 then
			tired = 2
			Hud.say("", "Winded", 1)
			play("winded")
		end
		return
	end
	act:FireServer(Act.fireArgs("attack", inputSeq, toward, slot))
end
-- Letting go strikes: a held wind-up is aimed again.
local function letGo()
	if not held.attack then
		return
	end
	if spellHand then
		held.attack = false
		castSpell(false)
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
	act:FireServer(Act.fireArgs("strike", inputSeq, toward, slot))
end

---------- keys, buttons and pads ----------
local Pickups = require(Shared.Pickups)

local function nearDrop(m: { x: number, y: number }): boolean
	local folder = workspace:FindFirstChild("Drops")
	if not folder or not folder:IsA("Folder") then
		return false
	end
	for _, child in folder:GetChildren() do
		if not child:IsA("Configuration") then
			continue
		end
		local x = child:GetAttribute("X")
		local y = child:GetAttribute("Y")
		if type(x) == "number" and type(y) == "number" then
			local d = math.sqrt((x - m.x) ^ 2 + (y - m.y) ^ 2)
			if d < Pickups.REACH then
				return true
			end
		end
	end
	return false
end

-- Same order as Game.interact: drop, gamble chest, supply post.
local function nearWorldInteract(): boolean
	local m = tileHere()
	if nearDrop(m) then
		return true
	end
	local gx = workspace:GetAttribute("GambleX")
	local gy = workspace:GetAttribute("GambleY")
	if type(gx) == "number" and type(gy) == "number" and gx >= 0 and WaveKit.nearGambleTile(gx, gy, m) then
		return true
	end
	if WaveKit.nearSupply(m) then
		return true
	end
	return false
end

local function hold(what: string, on: boolean)
	if what == "ability" then
		if on then
			-- Web: E while the list or wheel is up closes it; a tap with no move leaves the wheel open.
			if SpellRadial.isOpen() then
				SpellRadial.pressAbility()
				return
			end
			local cls = HudView.casterClass(me:GetAttribute("PilotClass"), me:GetAttribute("PilotSubclass"))
			local facts = bodyFacts()
			local slots = wheelSlots(facts)
			-- Wheel is Mage/Cleric, or F4 All spells. A book on another class must not steal E
			-- (ranger mark, engineer turret, bard tune, barbarian charge) when the kit is off.
			if cls == "mage" or cls == "cleric" or Hud.devCasting() then
				local className = if type(cls) == "string" then cls else "mage"
				SpellRadial.open(slots, spellKnown(), function(id, index)
					spellReady = id
					spellHand = true
					spellPick = index
					act:FireServer("spell", id, index)
					Hud.say(SpellWheel.title(id), "Hold left click to cast", 1.1)
				end, Hud.devCasting(), {
					className = className,
					current = spellReady,
					abilityKey = Keys.keyOf("ability"),
					onPlace = function(id, index)
						act:FireServer("placeSpell", id, index)
					end,
					onTakeOff = function(index)
						act:FireServer("takeOffSpell", index)
					end,
					onLocked = function(msg)
						Hud.say("", msg, 0.8)
					end,
				})
			elseif cls == "ranger" or cls == "engineer" or cls == "bard" or cls == "barbarian" or cls == "knight" then
				local toward = aim(feetNow)
				tellCursor(feetNow)
				act:FireServer(Act.fireArgs("ability", inputSeq, toward, 0))
			end
		else
			if SpellRadial.isOpen() then
				SpellRadial.release()
			end
		end
		return
	end
	if what == "help" then
		if on then
			if SpellRadial.isOpen() then
				return
			end
			if not Hud.help.Visible and nearWorldInteract() then
				act:FireServer("interact")
				return
			end
			if Hud.help.Visible then
				(held :: any).help = true
				return
			end
		else
			(held :: any).help = false
		end
		return
	end
	if what == "block" then
		if spellHand then
			if on then
				held.attack = false
				act:FireServer("cancelSpell")
			end
			return
		end
		(held :: any).block = on
		return
	end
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
local HOLD = { sprint = true, crouch = true, help = true, ability = true, attack = true, block = true }
local KEYS: { [Enum.KeyCode]: string } = {
	[Enum.KeyCode.ButtonB] = "crouch",
	[Enum.KeyCode.ButtonR2] = "attack",
	[Enum.KeyCode.ButtonL2] = "block",
	[Enum.KeyCode.ButtonL3] = "sprint",
	[Enum.KeyCode.ButtonX] = "help",
	[Enum.KeyCode.ButtonY] = "ability",
}
local function namedAction(input: InputObject): string?
	if input.KeyCode == Enum.KeyCode.Unknown then
		return nil
	end
	return Keys.actionOf(input.KeyCode.Name)
end
local MOUSE: { [Enum.UserInputType]: string } = {
	[Enum.UserInputType.MouseButton1] = "attack",
	[Enum.UserInputType.MouseButton2] = "block",
}
local jumpSent = 0
local function sendJump()
	local now = os.clock()
	if now - jumpSent < 0.08 then
		return
	end
	jumpSent = now
	jumpQueued = true
	pred.jumpBufT = Stance.MOVE.jumpBuf
end

UserInputService.InputBegan:Connect(function(input, taken)
	-- Roblox chat / any text box: typing must not walk, attack, or jump (web chat layout).
	local typing = UserInputService:GetFocusedTextBox() ~= nil
	if typing then
		return
	end
	-- Space is often GameProcessed by the Humanoid; still tell the sim so coyote and jump-buffer match the web game.
	if input.KeyCode == Enum.KeyCode.Space or input.KeyCode == Enum.KeyCode.ButtonA then
		sendJump()
	end
	-- Wheel / list eat mouse even if a GuiObject marked the input processed.
	if SpellRadial.isOpen() and (input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.MouseButton2) then
		SpellRadial.click(if input.UserInputType == Enum.UserInputType.MouseButton1 then 0 else 2)
		return
	end
	if taken then
		return
	end
	if Hud.eatKey(input) then
		return
	end
	local named = namedAction(input)
	if Hud.menuShown() then
		if named == "map" then
			Hud.toggleSettings()
		end
		return
	end
	if input.UserInputType == Enum.UserInputType.MouseButton2 then
		if pendingOrder then
			pendingOrder = nil
			Hud.ordersClose()
			Hud.say("", "Cancelled", 0.8)
		elseif Hud.ordersShown() then
			Hud.ordersClose()
		end
		local loc = UserInputService:GetMouseLocation()
		local camera = workspace.CurrentCamera
		local id: number? = nil
		if camera then
			local bd = 28
			for _, one in everyone() do
				if one.player or fact(one.facts, "Hp", 1) <= 0 or not one.figure.feet then
					continue
				end
				local f = one.figure
				local at = camera:WorldToViewportPoint(Vector3.new(f.feet.X, (f.high or f.feet.Y) + 2, f.feet.Z))
				local d = math.sqrt((loc.X - at.X) ^ 2 + ((loc.Y - at.Y) * 0.75) ^ 2)
				if d < bd then
					bd = d
					id = one.id
				end
			end
		end
		orderPress = if id then { id = id, at = os.clock(), x = loc.X, y = loc.Y } else nil
	end
	local what = KEYS[input.KeyCode] or MOUSE[input.UserInputType]
	if not what and named and HOLD[named] then
		what = named
	end
	if what then
		hold(what, true)
	elseif named == "switch" then
		act:FireServer("switch")
	elseif named == "skip" then
		-- held, not tapped, so a stray press does not throw the round away (web waves.skip.holdSeconds)
		held.skip = held.skip + 1
		local mine = held.skip
		task.delay((Numbers.waves :: any).skip.holdSeconds, function()
			if held.skip == mine then
				act:FireServer("skip", true)
			end
		end)
	elseif named == "path" then
		tellCursor(feetNow)
		act:FireServer("pathAbility")
	elseif named == "ultimate" then
		local facts = bodyFacts()
		local sub = facts:GetAttribute("Subclass") or me:GetAttribute("PilotSubclass")
		local cls = HudView.casterClass(facts:GetAttribute("Class") or me:GetAttribute("PilotClass"), sub)
		if cls == "ranger" then
			act:FireServer("pathUltimate")
			return
		end
		if sub == "nun" then
			if DivineView.bookOpen() then
				DivineView.closeBook(true)
			elseif (facts:GetAttribute("HolyPray") or "") ~= "" then
				act:FireServer("turn")
			else
				held.attack = false
				DivineView.openBook(bodyFacts, function(...)
					act:FireServer(...)
				end)
			end
		elseif cls == "mage" then
			glyphId = Glyphs.next(glyphId)
			act:FireServer("glyphCycle")
			glyphHand = true
			Hud.say(glyphId:gsub("_", " "), "Click a tile · Shift+click a floor trap", 1.6)
		elseif cls == "cleric" or sub == "cleric" then
			act:FireServer("turn")
		elseif cls == "mage" or cls == "cleric" then
			local id, index = SpellWheel.cycle(wheelSlots(facts), spellPick)
			if id then
				spellPick = index
				spellReady = id
				spellHand = true
				act:FireServer("spell", id, index)
				Hud.say(id:gsub("_", " "), "Hold left click to cast", 1.2)
			end
		end
	elseif named == "execution" then
		if not buildOn then
			local toward = aim(feetNow)
			local t = tileHere()
			act:FireServer("execution", toward, t.x, t.y)
		end
	elseif named == "light" then
		act:FireServer("light")
	elseif named == "skills" then
		local cls = me:GetAttribute("LevelsClass") :: string or "knight"
		local facts = bodyFacts()
		SkillTree.toggle(cls, fact(facts, "Level", fact(me, "Level", 1)), fact(facts, "SkillPoints", fact(me, "SkillPoints", 0)), function(nodeId)
			act:FireServer("skill", nodeId)
		end, function()
			local now = bodyFacts()
			local nowClass = me:GetAttribute("LevelsClass") :: string or "knight"
			return {
				pathPick = now:GetAttribute("PathPick") or me:GetAttribute("PathPick"),
				cid = nowClass,
				level = fact(now, "Level", fact(me, "Level", 1)),
				points = fact(now, "SkillPoints", fact(me, "SkillPoints", 0)),
				pathPts = fact(now, "PathPoints", fact(me, "PathPoints", 0)),
				treePts = fact(now, "TreePoints", fact(me, "TreePoints", 0)),
				maxMana = fact(now, "MaxMana", fact(me, "MaxMana", 0)),
				ranks = require(Shared.Perks).decodeRanks((now:GetAttribute("SkillRanks") or me:GetAttribute("SkillRanks")) :: string?),
				tree = Skills.decodeOwned((now:GetAttribute("TreeOwned") or me:GetAttribute("TreeOwned")) :: string?),
			}
		end)
	elseif named == "build" then
		buildOn = not buildOn
		Hud.build(buildOn, buildKind, buildMat)
		Hud.say(if buildOn then "Build" else "Fight", if buildOn then "1–9 pick a piece, T wood/iron, click to place" else nil, 1.8)
	elseif buildOn and input.KeyCode == Enum.KeyCode.T then
		buildMat = if buildMat == "wood" then "iron" else "wood"
		Hud.build(true, buildKind, buildMat)
		Hud.say(buildMat, nil, 0.8)
	elseif
		buildOn
		and ({
			[Enum.KeyCode.One] = 1,
			[Enum.KeyCode.Two] = 2,
			[Enum.KeyCode.Three] = 3,
			[Enum.KeyCode.Four] = 4,
			[Enum.KeyCode.Five] = 5,
			[Enum.KeyCode.Six] = 6,
			[Enum.KeyCode.Seven] = 7,
			[Enum.KeyCode.Eight] = 8,
			[Enum.KeyCode.Nine] = 9,
		})[input.KeyCode]
	then
		local pick = ({
			[Enum.KeyCode.One] = 1,
			[Enum.KeyCode.Two] = 2,
			[Enum.KeyCode.Three] = 3,
			[Enum.KeyCode.Four] = 4,
			[Enum.KeyCode.Five] = 5,
			[Enum.KeyCode.Six] = 6,
			[Enum.KeyCode.Seven] = 7,
			[Enum.KeyCode.Eight] = 8,
			[Enum.KeyCode.Nine] = 9,
		})[input.KeyCode]
		buildKind = BuildKinds.at(pick :: number)
		Hud.build(true, buildKind, buildMat)
		Hud.say(BuildKinds.names[buildKind] or buildKind, buildMat, 0.9)
	elseif input.KeyCode == Enum.KeyCode.ButtonSelect then
		act:FireServer("skip")
	elseif me:GetAttribute("ShopOpen") then
		local buy = ({
			[Enum.KeyCode.One] = 0,
			[Enum.KeyCode.Two] = 1,
			[Enum.KeyCode.Three] = 2,
			[Enum.KeyCode.Four] = 3,
			[Enum.KeyCode.Five] = 4,
			[Enum.KeyCode.Six] = 5,
		})[input.KeyCode]
		if buy then
			act:FireServer("buy", buy)
		end
	elseif named == "reload" then
		if Hud.satchelShown() then
			act:FireServer("inv", "rot")
		else
			local heldW = me:GetAttribute("PilotWeapon") or me:GetAttribute("Weapon")
			local it = if type(heldW) == "string" then Gear.item(heldW) else nil
			if it and it.shape == "musket" then
				act:FireServer("musket", "A")
			else
				act:FireServer("xb")
			end
		end
	elseif named == "prime" then
		act:FireServer("musket", "B")
	elseif named == "dump" then
		act:FireServer("musket", "dump")
	elseif named == "bayonet" then
		local facts = bodyFacts()
		local cls = facts:GetAttribute("Class") or me:GetAttribute("PilotClass")
		if cls == "cleric" then
			act:FireServer("turn")
		else
			act:FireServer("musket", "V")
		end
	elseif input.KeyCode == Enum.KeyCode.Three then
		act:FireServer("torch")
	elseif named == "bandage" or input.KeyCode == Enum.KeyCode.ButtonY then
		act:FireServer("bandage")
	elseif named == "satchel" then
		Hud.toggleSatchel(function(i)
			act:FireServer("pack", i)
		end)
	elseif named == "map" or input.KeyCode == Enum.KeyCode.Escape then
		Hud.toggleSettings()
	elseif named == "pack" then
		act:FireServer("pack")
		if not Hud.satchelShown() then
			Hud.toggleSatchel(function(i)
				act:FireServer("pack", i)
			end)
		end
	elseif input.KeyCode == Enum.KeyCode.Four then
		act:FireServer("heal")
	elseif input.KeyCode == Enum.KeyCode.F3 then
		Hud.perfToggle()
	elseif input.KeyCode == Enum.KeyCode.F4 and me:GetAttribute("DevAllowed") then
		Hud.devToggle(function(kind, id)
			act:FireServer("dev", kind, id)
			if kind == "allSpells" then
				Hud.devCasting(true)
			elseif kind == "spell" and type(id) == "string" then
				spellReady = id
				spellHand = true
			end
		end)
	end
end)
UserInputService.InputEnded:Connect(function(input)
	local named = namedAction(input)
	local what = KEYS[input.KeyCode] or MOUSE[input.UserInputType]
	if not what and named and HOLD[named] then
		what = named
	end
	if what then
		hold(what, false)
	end
	if named == "skip" then
		held.skip = held.skip + 1
		act:FireServer("skip", false)
	end
	if input.UserInputType == Enum.UserInputType.MouseButton2 then
		local P = orderPress
		orderPress = nil
		if P then
			local loc = UserInputService:GetMouseLocation()
			if OrdersMenu.shortTap(P.at, os.clock(), loc.X - P.x, loc.Y - P.y) then
				openCompanionOrders(P.id)
			end
		end
	end
end)
UserInputService.WindowFocusReleased:Connect(function()
	for _, what in { "attack", "block", "sprint", "help", "ability", "crouch" } do
		hold(what, false)
	end
end)

-- The guard points the way the mouse last moved, the thumb slides on the Block button, or the right stick leans.
local function lean(dx: number, dy: number)
	side = if math.abs(dx) > math.abs(dy) then (if dx < 0 then 0 else 1) else (if dy < 0 then 2 else 3)
end
local stickX, stickY = 0, 0
UserInputService.InputChanged:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.Thumbstick2 and input.Position.Magnitude > 0.5 then
		lean(input.Position.X, -input.Position.Y)
	elseif input.KeyCode == Enum.KeyCode.Thumbstick1 then
		stickX, stickY = input.Position.X, -input.Position.Y
		if math.abs(stickX) < 0.2 then
			stickX = 0
		end
		if math.abs(stickY) < 0.2 then
			stickY = 0
		end
	end
end)
local lastMouse: Vector2? = nil
local driftX, driftY = 0, 0
local xbDx, xbDy, sinceXb = 0, 0, 0
local function readMouse()
	local mouse = UserInputService:GetMouseLocation()
	if lastMouse and (mouse.X ~= lastMouse.X or mouse.Y ~= lastMouse.Y) then
		driftX, driftY = driftX * 0.8 + mouse.X - lastMouse.X, driftY * 0.8 + mouse.Y - lastMouse.Y
		xbDx += mouse.X - lastMouse.X
		xbDy += mouse.Y - lastMouse.Y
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
Hud.execute.Activated:Connect(function()
	local toward = aim(feetNow)
	local t = tileHere()
	act:FireServer("execution", toward, t.x, t.y)
end)
holdButton(Hud.help, "help")
holdButton(Hud.crouch, "crouch")
Hud.interact.Activated:Connect(function()
	act:FireServer("interact")
end)
-- on a touch screen sprinting stays on until tapped again, since the thumbs are busy
Hud.sprint.Activated:Connect(function()
	held.sprint = not held.sprint
end)
Hud.bandage.Activated:Connect(function()
	act:FireServer("bandage")
end)
Hud.torch.Activated:Connect(function()
	act:FireServer("torch")
end)
local torchDirty = false
local lastHudTorch: boolean? = nil
Hud.potion.Activated:Connect(function()
	act:FireServer("heal")
end)
Hud.pack.Activated:Connect(function()
	Hud.toggleSatchel(function(i)
		act:FireServer("pack", i)
	end)
end)
for _, b in { Hud.skip, Hud.again } do
	b.Activated:Connect(function()
		act:FireServer("skip")
	end)
end
for i = 1, 6 do
	Hud.shopTile(i).Activated:Connect(function()
		act:FireServer("buy", i - 1)
	end)
end

---------- what happened ----------
local function chest(id: number): Vector3?
	local f = figures[id]
	return if f and f.feet then f.feet + Vector3.new(0, 5, 0) else nil
end
-- what the caster of a spell looks like depends on its level
local function levelOf(id: number): number
	for _, one in everyone() do
		if one.id == id then
			return fact(one.facts, "Level", 1)
		end
	end
	return 1
end
local WEAPONS: { [string]: string } = { [""] = "swing_sword", barbarian_ = "swing_axe", cleric_ = "swing_mace" }
local function struck(slot: number, damage: number, by: number, plated: boolean?, how: string, dead: boolean)
	if HudView.mineFeel(by, pilotId()) and how == "swing" then
		landed = true
		swing:hit()
	end
	local z = zombies[slot]
	if not z then
		return
	end
	local feet = Vector3.new(z.x * TILE, z.high, z.y * TILE)
	local burning = how == "burn" or how == "tick"
	if burning then
		Effects.play("burn", feet)
	elseif how == "swing" then
		Effects.play(if plated then "block" else "hit", feet)
		play(if plated then "block" else "hit_flesh", feet)
	end
	if dead then
		play("zombie_death", feet)
	else
		z.state = 3
	end
	local kind = if burning then "fire" elseif plated then "plate" else "hit"
	Hud.number(damage, feet + Vector3.new(0, 5.5, 0), kind, HudView.dealtNumberOther(by, pilotId()))
end
local function guarded(id: number, how: string)
	local f = figures[id]
	if f and f.feet then
		Effects.play(how, f.feet)
		play(if how == "broken" then "guard_break" else how, f.feet)
	end
end
local function floorAt(x: number, y: number): Vector3
	return Vector3.new(x * TILE, groundAt(x, y), y * TILE)
end
local HAPPENED: { [string]: (a: any, b: any, c: any, d: any, e: any, f: any, g: any) -> () } = {
	hit = function(slot, damage, by, plated, how, seq)
		local kind = if type(by) == "number" and by < 0 then "companion" else (how or "swing")
		CombatLog.push({ ev = "hit", kind = kind, src = by, dst = slot, dmg = damage, seq = seq })
		struck(slot, damage, by, plated, how, false)
	end,
	die = function(slot, damage, away, by, how)
		struck(slot, damage, by, false, how, true)
		drop(slot, away, how)
	end,
	rot = function(slot)
		drop(slot)
	end,
	swing = function(id, n, toward, flags)
		local exec = type(flags) == "number" and bit32.band(flags, 4) ~= 0
		-- Execution is server-started (the `;` key is not a local combo). Other cuts the held body already began.
		if Play.usesLocalCombo(id, pilotId()) and not exec then
			return
		end
		if Play.usesLocalCombo(id, pilotId()) and exec then
			local C = (Numbers :: any).knightExecution
			if C then
				local bf = bodyFacts()
				local wid = bf:GetAttribute("Weapon")
				if type(wid) ~= "string" or wid == "" then
					wid = me:GetAttribute("PilotWeapon")
				end
				local wind, strike, rec = KnightExec.clocks({
					size = Numbers.knight.size,
					weapon = if type(wid) == "string" then wid else nil,
					mind = { class = "knight" },
					stats = { haste = 0 },
				})
				swing.n = 1
				swing.t = 0
				swing.wind, swing.strike, swing.recover = wind, strike, rec
				swing.face = toward
				swing.held = false
				swing.queued = false
				swing.freeze = 0
				execAtk = C
				knightRipAtk = nil
				face = toward
				play("swing_sword")
			end
			return
		end
		local f = figures[id]
		if f then
			local s = f.swing
			s.last, s.window = n - 1, 1
			s:begin(toward, false, 1, 1)
			;(f :: any).knightRip = nil
			;(f :: any).execAtk = nil
			if exec then
				local C = (Numbers :: any).knightExecution
				if C then
					local wind, strike, rec = KnightExec.clocks({
						size = Numbers.knight.size,
						weapon = f.art,
						mind = { class = "knight" },
						stats = { haste = 0 },
					})
					s.wind, s.strike, s.recover = wind, strike, rec
					;(f :: any).execAtk = C
				end
			elseif type(flags) == "number" and bit32.band(flags, 2) ~= 0 then
				local K = (Numbers.intensity :: any).knightRiposte
				if K then
					Melee.applyKnightRiposteSwing(s, 1, 1, K)
					;(f :: any).knightRip = K
				end
			end
			play(WEAPONS[f.art] or "swing_mace", f.feet)
		end
	end,
	riposteHit = function(id, seconds)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("Riposte!", nil, if type(seconds) == "number" then seconds else 0.85)
			play("parry")
		end
	end,
	hurt = function(id, damage, away, strength, hard, kind, src)
		CombatLog.push({ ev = "hurt", kind = kind or "hurt", src = src, dst = id, dmg = damage })
		local at = chest(id)
		if at then
			Hud.number(damage, at, "hurt", HudView.hurtNumberOther(id, me.UserId, pilotId()))
			play("hurt", at)
		end
		local fig = figures[id]
		if fig then
			fig.hurtT = 0.35
		end
		-- Web `ctrl`: the full-screen flash is only the body you hold. A parked Knight still ticks on his card.
		if HudView.screenFlash(id, pilotId()) then
			Hud.hurt()
			push += Vector3.new(math.cos(away), 0, math.sin(away)) * strength * TILE
			if hard then
				shake = 0.5
			end
		end
	end,
	winded = function(id)
		CombatLog.push({ ev = "refuse", kind = "winded", dst = id })
		if Play.usesLocalCombo(id, pilotId()) then
			swing:stop()
			knightRipAtk = nil
			execAtk = nil
			Hud.say("", "Winded", 1)
			play("winded")
		end
	end,
	miss = function(id, seq, tiles)
		CombatLog.push({ ev = "miss", kind = "swing", src = id, seq = seq, miss = tiles })
	end,
	block = function(id)
		guarded(id, "block")
		if HudView.mineFeel(id, pilotId()) then
			quickFor, quickBy = Numbers.intensity.riposteWindow, Numbers.intensity.riposteWindup
		end
	end,
	parry = function(id)
		guarded(id, "parry")
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "Parry!", 0.8)
			quickFor, quickBy = Numbers.intensity.riposteWindow, Numbers.intensity.riposteWindup
		end
	end,
	broken = function(id)
		guarded(id, "broken")
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "Guard broken", 1.2)
		end
	end,
	wrong = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "Wrong guard", 0.8)
		end
	end,
	infected = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "Infected", 1.5)
		end
	end,
	fury = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "Aggression", 0.8)
		end
	end,
	turned = function(id)
		Hud.say("", `{nameOf(id)} has turned`, 2.5)
	end,
	heal = function(id, amount)
		local at = chest(id)
		if at and amount > 0 then
			Hud.word(`+{amount}`, at, Color3.fromRGB(126, 224, 126))
		end
	end,
	shot = function(id, spell, x, y, goX, goY, by)
		local ox, oy = News.shotFeet(x, y, by, pilotId(), feetNow.X / TILE, feetNow.Z / TILE)
		Effects.shot(id, spell, ox, oy, goX, goY, levelOf(by))
		play(
			if spell == "smite"
				then "clerical"
				elseif spell == "bow" or spell == "crossbow" or spell == "turret" or spell == "ballista" then "bow_shot"
				else "cast_fire",
			floorAt(x, y)
		)
	end,
	shotEnd = function(id, x, y)
		if Effects.shotEnd(id, x, y) == "fireball" then
			play("fireball_boom", floorAt(x, y))
		end
	end,
	flame = function(id, toward, x, y)
		local f = figures[id]
		local at = if f then f.feet else nil
		-- Held body: predicted feet. Others: the server pose the stream actually left from.
		if not (id == pilotId() and at) and type(x) == "number" and type(y) == "number" then
			at = Vector3.new(x * TILE, groundAt(x, y), y * TILE)
		end
		if at then
			local new = Effects.flame(id, at, toward, levelOf(id))
			play(if new then "flame_ignite" else "flame_roar", at)
		end
	end,
	god = function(on)
		Hud.devGod(on == 1 or on == true)
	end,
	devSpells = function(id, n)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("All spells", `{n} unlocked`, 2)
			Hud.devCasting(true)
		end
	end,
	spellWait = function(id, spell, seconds)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say(SpellWheel.title(spell), `{seconds}s`, 0.6)
		end
	end,
	wheelDenied = function(id, why)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", why, 1.2)
		end
	end,
	fire = function(x, y, seconds, light)
		Effects.fire(x, y, seconds, light)
	end,
	smite = function(x, y, radius, level)
		DivineView.smite(x, y, radius, level)
		play("clerical", floorAt(x, y))
	end,
	angel = function(x, y, dx, dy)
		DivineView.angel(x, y, dx, dy)
		play("clerical", floorAt(x, y))
	end,
	sweep = function(x, y, dx, dy)
		DivineView.sweep(x, y, dx, dy)
		play("block", floorAt(x, y))
	end,
	voidDash = function(_id, x, y, dx, dy)
		DivineView.voidDash(x, y, dx, dy)
		play("clerical", floorAt(x, y))
	end,
	barrier = function(_id, x, y)
		DivineView.barrier(x, y)
		play("build_place", floorAt(x, y))
	end,
	prayed = function(x, y, r)
		DivineView.prayed(x, y, r)
		play("clerical", floorAt(x, y))
	end,
	shielded = function(id)
		local at = chest(id)
		if at then
			DivineView.shielded(at)
			play("block", at)
		end
	end,
	holy = function(id, words)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", words, 1.2)
		end
	end,
	bless = function(x, y, reach, by)
		Effects.bless(x, y, reach, levelOf(by))
		play("clerical", floorAt(x, y))
	end,
	refresh = function(x, y)
		Effects.play("refresh", floorAt(x, y))
		play("clerical", floorAt(x, y))
	end,
	charge = function(id)
		local f = figures[id]
		if f and f.feet then
			f.swing:stop()
			Effects.play("dust", f.feet)
			play("swing_axe", f.feet)
		end
	end,
	rage = function(id)
		local at = chest(id)
		if at then
			Hud.word("Rage!", at + Vector3.new(0, 2, 0), Color3.fromRGB(255, 143, 106))
		end
	end,
	surge = function()
		Hud.say("", "Horde surge", 3)
		play("wave_start")
	end,
	blast = function(x, y)
		local at = floorAt(x, y)
		Effects.play("blast", at)
		play("fireball_boom", at)
		if (at - spot).Magnitude < 9 * TILE then
			shake = 0.5
		end
	end,
	light = function(id, on, tag)
		if not HudView.mineFeel(id, pilotId()) then
			return
		end
		if tag == "noTorch" then
			Hud.say("", "No torch", 1.4)
		elseif tag == "stowed" then
			Hud.say("", "Hands full: the torch is stowed", 1.6)
		else
			Hud.say("", if on then "Light on" else "Light off", 1.2)
		end
	end,
	fall = function(id)
		play("member_fall")
		if not HudView.mineFeel(id, pilotId()) then
			Hud.say("", `{nameOf(id)} is down`, 2.5)
		end
	end,
	level = function(id, level)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", `Level {level}`, 2)
			play("level_up")
		end
	end,
	wave = function(wave, tougher)
		Hud.say(`Wave {wave}`, if tougher then "Tougher zombies" else nil)
		play("wave_start")
	end,
	cleared = function(wave, skipped, wood, iron, kills, points, level)
		local paid = `+{wood} wood, +{iron} iron`
		Hud.say(
			`Wave {wave} {if skipped then "done" else "cleared"}`,
			if skipped then paid else `{paid} · {kills} kills, +{points} {Numbers.waves.points.name:lower()} · level {level}`,
			5
		)
		play("wave_clear")
	end,
	restart = function()
		for slot in zombies do
			drop(slot)
		end
		Effects.clear()
		Marks.clear()
		MageOrbs.clear()
	end,
	map = function(id, seed)
		if type(id) ~= "string" then
			return
		end
		Field.load(Maps.get(id, if type(seed) == "number" then seed else nil))
		Vision.reset()
		Fog.clear()
		Trees.clear()
		Effects.clear()
		Plants.clear()
		Props.clearDecor()
		pcall(function()
			require(script.IslandFloor).clear()
		end)
		Props.boot()
		Plants.boot()
		Ships.reset(Ships.forMap(id))
		MageOrbs.clear()
		task.spawn(function()
			for _, mode in PlayStart.artModes(id) do
				pcall(Panels.loadMode, mode)
			end
		end)
		Hud.say(Maps.label(id), "Zombie Waves map", 2)
		local root = rootOf(me)
		if root then
			local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
			plantRoot(root, Vector3.new(hx * TILE, groundAt(hx, hy), hy * TILE))
		end
	end,
	delve = function(floor, seed, area, open)
		if type(floor) ~= "number" or type(seed) ~= "number" then
			return
		end
		local Delve = require(Shared.Delve)
		local f = Delve.generate(seed, floor)
		Field.load(Delve.toMap(f))
		Vision.reset()
		Fog.clear()
		Trees.clear()
		Effects.clear()
		Plants.clear()
		pcall(function()
			require(script.IslandFloor).clear()
		end)
		local rng = Delve.rng(seed * 31 + floor * 7919)
		local hx, hy = Delve.hatchAt(f)
		local decor = Delve.furnish(f, rng)
		local vx, vy = Delve.vaultAt(f)
		table.insert(decor, { kind = "chest", x = vx, y = vy, w = 1, d = 1, solid = true, fire = false })
		Props.delveDecor(decor, hx + 0.5, hy + 0.5, open == 1)
		Props.boot()
		MageOrbs.clear()
		task.spawn(function()
			pcall(Panels.loadMode, "delve")
		end)
		Hud.say(if type(area) == "string" then area else "Dungeons", `Floor {floor}`, 2.4)
		local root = rootOf(me)
		if root then
			local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
			plantRoot(root, Vector3.new(hx * TILE, groundAt(hx, hy), hy * TILE))
		end
	end,
	stairs = function()
		Props.hatchOpen(true)
		Hud.say("Stairs open", "Press F on the hatch", 2)
	end,
	boss = function(name)
		Hud.say(if type(name) == "string" then string.upper(name) .. " SLAIN" else "BOSS SLAIN", nil, 2.4)
		play("wave_clear")
	end,
	key = function()
		Hud.say("Vault key", nil, 1.8)
		play("coin")
	end,
	won = function(floors, kills)
		Hud.say("Dungeons cleared", `{kills or 0} kills, {floors or 12} floors`, 4)
		play("level_up")
	end,
	coin = function(_id, n)
		play("coin")
		if feetNow and n > 0 then
			Hud.word(`+{n}`, feetNow + Vector3.new(0, 5, 0), Color3.fromRGB(227, 194, 106))
		end
	end,
	points = function(_id, extra, label)
		if feetNow and extra > 0 then
			Hud.word(`+{extra} {label}`, feetNow + Vector3.new(0, 6, 0), Color3.fromRGB(227, 194, 106))
		end
	end,
	shop = function(id, title, note)
		if id == me.UserId then
			Hud.say(title, note, 1.2)
			play("ui_click")
		end
	end,
	snap = function(userId, x, y)
		if userId == me.UserId then
			local root = rootOf(me)
			if root then
				plantRoot(root, Vector3.new(x * TILE, groundAt(x, y), y * TILE))
			end
		end
	end,
	pilot = function(userId, id)
		if userId == me.UserId then
			local name = nameOf(id)
			Hud.say("You: " .. name, nil, 1.5)
			snapToPilot(id)
			-- All spells is on the body you hold. After ~, unlock the new body too.
			if Hud.devCasting() then
				act:FireServer("dev", "allSpells", true)
			end
		end
	end,
	say = function(memberId, _kind, _word)
		Hud.word(nameOf(memberId), chest(memberId) or spot, Color3.fromRGB(240, 237, 228))
	end,
	gambleSay = function(x, y, words, jackpot)
		Hud.say(words, nil, if jackpot then 2.2 else 1.8)
		if jackpot then
			play("level_up")
		end
		play("container_open")
	end,
	equip = function(id, _wid, name)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say(name, nil, 2)
		end
	end,
	equipSay = function(id, name)
		Hud.say("", `{nameOf(id)} takes the {name}`, 1.6)
	end,
	potion = function(id, amount)
		if HudView.mineFeel(id, pilotId()) then
			play("heal_item")
			if feetNow and amount > 0 then
				Hud.word(`+{amount}`, feetNow + Vector3.new(0, 5, 0), Color3.fromRGB(126, 224, 126))
			end
		end
	end,
	pack = function(id, _wid, name)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say(name, "In your satchel", 2)
		end
	end,
	drop = function(x, y, _item, name)
		if feetNow then
			Hud.word(name, Vector3.new((x + 0.5) * TILE, Field.height(x, y) * STEP + 4, (y + 0.5) * TILE), Color3.fromRGB(240, 237, 228))
		end
	end,
	full = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", "No room in your satchel", 1.2)
		end
	end,
	denied = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("", `Not enough {Numbers.waves.points.name:lower()}`, 1)
		end
	end,
	skipNo = function(userId, why)
		if userId == me.UserId then
			Hud.say("", why, 1.4)
		end
	end,
	skipVote = function(have, need)
		Hud.say("", `Skip the wave: {have}/{need} holding`, 1.4)
	end,
	lastFew = function(slots)
		Marks.set(slots)
	end,
	powder = function(id, x, y)
		Marks.powder(id, x, y)
	end,
	powderLit = function(id, x, y, seconds)
		Marks.lit(id, x, y, seconds)
	end,
	powderOff = function(id)
		Marks.off(id)
	end,
	ring = function(x, y, r, color, seconds)
		Effects.ring(floorAt(x, y), r * TILE, Color3.fromHex(color), seconds)
	end,
	xbSay = function(id, words)
		if HudView.mineFeel(id, pilotId()) and type(words) == "string" then
			Hud.say("", words, 1.05)
			if words == "Loaded" then
				play("musket_cock")
			elseif words == "Pull straight down to draw the string" then
				play("draw_weapon")
			elseif words == "No execution target" then
				play("ui_denied")
			end
		end
	end,
	class = function(_id, name)
		if type(name) == "string" then
			Hud.say(name, "Click a portrait to cycle class", 1.6)
		end
	end,
	tune = function(id, _instId, instName)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say(if type(instName) == "string" then instName else "Instrument", "Hold left click to play", 1.3)
		end
	end,
	turret = function(x, y)
		play("build_place", floorAt(x, y))
	end,
	fold = function(id, x, y)
		play("build_place", floorAt(x, y))
	end,
	mark = function(id)
		if HudView.mineFeel(id, pilotId()) then
			Hud.say("Marked", "15% more damage for 8s", 1.1)
		end
	end,
}
news.OnClientEvent:Connect(function(list: { { any } })
	for _, n in list do
		News.call(HAPPENED :: any, n)
	end
end)

---------- every frame ----------
local sent = { block = false, sprint = false, help = false, face = 0, side = 1, at = 0, steerX = 0, steerY = 0, steerAt = 0 }
local function tell(what: string, on: boolean)
	if (sent :: any)[what] ~= on then
		(sent :: any)[what] = on
		act:FireServer(what, on, face, side)
	end
end

local function control(dt: number)
	tired = math.max(0, tired - dt)
	if me:GetAttribute("XbActive") == true and lastMouse then
		sinceXb += dt
		if sinceXb >= 1 / 20 then
			sinceXb = 0
			local cam = workspace.CurrentCamera
			local vs = if cam then cam.ViewportSize else Vector2.new(1280, 800)
			act:FireServer("xbMove", xbDx, xbDy, lastMouse.X, lastMouse.Y, vs.X, vs.Y)
			xbDx, xbDy = 0, 0
		end
	end
	local root = rootOf(me)
	local human = me.Character and me.Character:FindFirstChildOfClass("Humanoid")
	if not root or not human then
		return
	end
	local feet = feetOf(me, root)
	feetNow = feet
	refreshNearZombies(feet.X / TILE, feet.Z / TILE)
	if spellHand and held.attack and os.clock() - lastSpellAim > 0.1 then
		lastSpellAim = os.clock()
		castSpell(true)
	end
	local who = bodyFacts()
	local up = standing(who)
	local stunned = who:GetAttribute("Stunned") == true
	local ux = stickX
		+ (if UserInputService:IsKeyDown(Enum.KeyCode.D) or UserInputService:IsKeyDown(Enum.KeyCode.Right) then 1 else 0)
		- (if UserInputService:IsKeyDown(Enum.KeyCode.A) or UserInputService:IsKeyDown(Enum.KeyCode.Left) then 1 else 0)
	local uy = stickY
		+ (if UserInputService:IsKeyDown(Enum.KeyCode.S) or UserInputService:IsKeyDown(Enum.KeyCode.Down) then 1 else 0)
		- (if UserInputService:IsKeyDown(Enum.KeyCode.W) or UserInputService:IsKeyDown(Enum.KeyCode.Up) then 1 else 0)
	local walkDir = Move.isoDir(ux, uy)
	local moving = human.MoveDirection.Magnitude > 0.1 or walkDir ~= nil
	quickFor = math.max(0, quickFor - dt)
	if not up or stunned then
		swing:stop()
	end
	local ended, again = swing:tick(dt, held.block)
	if ended then
		knightRipAtk = nil
		execAtk = nil
		if landed and fact(who, "Level", 1) >= Numbers.levels.spike then
			quickFor, quickBy = Numbers.levels.followWindow, Numbers.levels.followWindup
		end
		if again and canSwing() and fact(who, "Stamina", 100) >= swingCost() then
			local toward, slot = aim(feet)
			begin(toward, slot)
			-- where it goes; the server knows from the press that it is wanted
			if not held.attack then
				act:FireServer(Act.fireArgs("strike", inputSeq, toward, slot))
			end
		end
	end
	blocking = held.block and up and not stunned and swing.n == 0 and fact(who, "Stamina", 100) > 0
	if up and (swing.n == 0 or swing:waiting()) then
		if UserInputService.MouseEnabled and not Hud.touch then
			local mouse = UserInputService:GetMouseLocation()
			local ray = (workspace.CurrentCamera :: Camera):ViewportPointToRay(mouse.X, mouse.Y)
			local at = ray.Origin + ray.Direction * ((feet.Y + 1.5 - ray.Origin.Y) / ray.Direction.Y) - feet
			face = math.atan2(at.Z, at.X)
		elseif blocking or swing.n > 0 then
			face = aim(feet)
		elseif walkDir then
			face = math.atan2(walkDir.y, walkDir.x)
		elseif moving then
			face = math.atan2(human.MoveDirection.Z, human.MoveDirection.X)
		end
		if swing.n > 0 then
			swing.face = face
		end
	end
	local canSprint = Controls.canSprint({
		sprint = held.sprint,
		moving = moving,
		up = up,
		blocking = blocking,
		swinging = swing.n > 0,
		stamina = fact(who, "Stamina", 100),
	})
	tell("block", held.block and up)
	-- Web canSprint does not drop the sprint key when C is down; that is how sprint+C starts a slide.
	tell("sprint", Controls.sprintRemote(canSprint, stance.sliding))
	tell("help", held.help and up)
	tell("crouch", Controls.crouchRemote(held.crouch, up))
	human.AutoRotate = false
	human.WalkSpeed = 0
	human.JumpHeight = 0
	human:SetStateEnabled(Enum.HumanoidStateType.Jumping, false)
	if not Hud.touch then
		human:Move(Vector3.zero, true)
	end
	if Hud.touch and not walkDir and human.MoveDirection.Magnitude > 0.1 then
		local md = human.MoveDirection
		local len = math.sqrt(md.X * md.X + md.Z * md.Z)
		if len > 0.01 then
			walkDir = { x = md.X / len, y = md.Z / len }
			moving = true
		end
	end
	local sx, sy = 0, 0
	if walkDir then
		sx, sy = walkDir.x, walkDir.y
	end
	local turned = math.abs(sent.face - face) > 0.1 and os.clock() - sent.at > 0.15
	if sent.block and (side ~= sent.side or turned) then
		sent.at, sent.face, sent.side = os.clock(), face, side
		act:FireServer("block", true, face, side)
	end
	Hud.guard(side, blocking, if Hud.touch or not up then nil else UserInputService:GetMouseLocation())

	local baseTiles = pilotSpeed()
	local sta = fact(who, "Stamina", 100)
	pred.stamina = sta
	pred.blocking = blocking
	pred.swing = swing
	pred.stun = if stunned then 1 else 0
	pred.slow = if me:GetAttribute("Slow") == true then 1 else 0
	pred.burst = if me:GetAttribute("Fury") == true then 1 else 0
	pred.face = face
	if not up then
		sx, sy = 0, 0
	end
	local ack = me:GetAttribute("MoveSeq")
	if type(ack) == "number" and ack ~= lastAck then
		local snap = SimMove.fresh(fact(me, "MoveX", pred.x), fact(me, "MoveY", pred.y))
		snap.z = fact(me, "MoveZ", pred.z or 0)
		snap.vz = fact(me, "MoveVz", pred.vz or 0)
		snap.vx = fact(me, "MoveVx", pred.vx or 0)
		snap.vy = fact(me, "MoveVy", pred.vy or 0)
		snap.hopSp = fact(me, "MoveHop", 0)
		snap.lastSp = fact(me, "MoveLastSp", 0)
		snap.pushX = fact(me, "MovePushX", 0)
		snap.pushY = fact(me, "MovePushY", 0)
		snap.stamina = sta
		snap.blocking = blocking
		snap.sliding = who:GetAttribute("Sliding") == true
		snap.crouch = who:GetAttribute("Crouch") == true
		snap.heading, snap.face = pred.heading, face
		snap.coyoteT = if SimMove.onGround(snap) then Stance.MOVE.coyote else 0
		snap.jumpBufT = 0
		snap.swing = swing
		pending = SimMove.drop(pending, ack)
		SimMove.replay(pred, snap, pending, ack, baseTiles, Field.passableParty)
		lastAck = ack
		push = Vector3.zero
	end
	local STEP_DT = 1 / Config.simRate
	moveAcc += dt
	if moveAcc > STEP_DT * 3 then
		moveAcc = STEP_DT * 3
	end
	while moveAcc >= STEP_DT do
		moveAcc -= STEP_DT
		inputSeq += 1
		local sample: SimMove.Sample = {
			seq = inputSeq,
			dt = STEP_DT,
			steerX = sx,
			steerY = sy,
			face = face,
			wantCrouch = held.crouch and up and not stunned,
			sprintHeld = Controls.sprintRemote(canSprint, stance.sliding),
			jump = jumpQueued,
			blocking = blocking,
		}
		jumpQueued = false
		table.insert(pending, sample)
		if #pending > 48 then
			table.remove(pending, 1)
		end
		act:FireServer("move", sample.seq, sample.steerX, sample.steerY, face, sample.wantCrouch, sample.sprintHeld, sample.jump)
		SimMove.applySample(pred, sample)
		SimMove.step(pred, STEP_DT, baseTiles, Field.passableParty)
		lastPace = pred.lastSp or lastPace
		if sample.jump then
			play("jump")
		end
		-- Knockback the predictor does apply. Web party overlap also shoves the held body; predict that half.
		local goX, goY = push.X * STEP_DT / TILE, push.Z * STEP_DT / TILE
		do
			local others: { { x: number, y: number, size: number } } = {}
			for _, one in everyone() do
				if one.id ~= pilotId() and fact(one.facts, "Hp", 0) > 0 then
					local f = one.figure
					if f and type(f.x) == "number" then
						table.insert(others, { x = f.x, y = f.y, size = Numbers.knight.size })
					end
				end
			end
			local px, py = Crowd.partyPush(pred.x, pred.y, Numbers.knight.size, others)
			goX += px
			goY += py
		end
		push *= 0.02 ^ STEP_DT
		if swing.n > 0 then
			local part = swing:glide() - covered
			covered += part
			local c, sn = math.cos(swing.face), math.sin(swing.face)
			local ahead = forward * part
			for _, entry in nearZombies do
				local z = entry.z
				local along = (z.x - pred.x) * c + (z.y - pred.y) * sn
				local across = math.abs((z.y - pred.y) * c - (z.x - pred.x) * sn)
				local room = radius(z) + Numbers.knight.size + 0.08
				if along > 0 and across < room then
					ahead = math.min(ahead, math.max(0, along - room))
				end
			end
			goX += c * ahead - sn * sideways * part
			goY += sn * ahead + c * sideways * part
		end
		if math.abs(goX) > 1e-5 or math.abs(goY) > 1e-5 then
			Field.moveBody(pred, goX, goY)
		end
	end
	-- Leftover time until the next 30 Hz sample: same locomote, so 60/144 Hz
	-- drawing moves every frame and a new key starts on this frame.
	SimMove.preview(vis, pred, moveAcc, {
		seq = inputSeq + 1,
		dt = moveAcc,
		steerX = sx,
		steerY = sy,
		face = face,
		wantCrouch = held.crouch and up and not stunned,
		sprintHeld = Controls.sprintRemote(canSprint, stance.sliding),
		jump = jumpQueued,
		blocking = blocking,
	}, baseTiles, Field.passableParty)
	drawX, drawY, snapMode, snapErr = Snap.draw(drawX, drawY, vis.x, vis.y, dt, hardDraw, vis.lastSp or lastPace)
	hardDraw = false
	if stance.sliding and walkDir then
		slideDir = walkDir
	elseif walkDir then
		slideDir = walkDir
	end
	local lift = rootLift(human, root)
	local newY = SimMove.studsY(vis.z or pred.z or 0, STEP) + lift
	root.CFrame = CFrame.new(drawX * TILE, newY, drawY * TILE)
	root.AssemblyLinearVelocity = Vector3.zero
end

-- Web jump is vz + gravity in SimMove; the Humanoid must not add its own hop.
-- Hide Roblox hair/face/clothes here too: appearance often loads on the client after
-- the server hide, and after ~ the root sits on the held companion (screen centre).
local function onCharacter(character: Model)
	require(Shared.HideAvatar).watch(character)
	local human = character:WaitForChild("Humanoid") :: Humanoid
	human.UseJumpPower = false
	human.JumpHeight = 0
	human.WalkSpeed = 0
	human.AutoRotate = false
	human:SetStateEnabled(Enum.HumanoidStateType.Jumping, false)
	human:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
	human:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
	human:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false)
end
me.CharacterAdded:Connect(onCharacter)
if me.Character then
	task.spawn(onCharacter, me.Character)
end
Players.PlayerAdded:Connect(function(player)
	if player == me then
		return
	end
	player.CharacterAdded:Connect(function(character)
		require(Shared.HideAvatar).watch(character)
	end)
	if player.Character then
		require(Shared.HideAvatar).watch(player.Character)
	end
end)
for _, player in Players:GetPlayers() do
	if player ~= me then
		player.CharacterAdded:Connect(function(character)
			require(Shared.HideAvatar).watch(character)
		end)
		if player.Character then
			require(Shared.HideAvatar).watch(player.Character)
		end
	end
end

local FLOORS: { [string]: string } = { ["*"] = "snow", ["="] = "stone", ["w"] = "wood", ["~"] = "water" }
local function drawParty(dt: number, people: { Vector3 })
	local friendDown = false
	local liftShare = 0
	for _, one in everyone() do
		local f, facts, player = one.figure, one.facts, one.player
		local root = player and rootOf(player)
		if facts:GetAttribute("Dead") or (player and not root) then
			Panels.park(f.panel)
			for _, p in f.layers do
				Panels.park(p)
			end
			DollDraw.hide(f)
			Hud.name(one.id, nil)
			f.last, f.feet = nil, nil
			continue
		end
		local feet: Vector3
		if not player and one.id == pilotId() and pilotId() ~= me.UserId then
			local proot = rootOf(me)
			if proot then
				feet = feetOf(me, proot)
			else
				feet = feetFromFacts(facts)
			end
			f.x, f.y, f.high = feet.X / TILE, feet.Z / TILE, feet.Y
		elseif player == me and root and pilotId() == me.UserId then
			-- Local predicted figure. Camera follows this pose directly.
			feet = feetOf(me, root)
			f.x, f.y, f.high = feet.X / TILE, feet.Z / TILE, feet.Y
		elseif player == me then
			local x = fact(player, "KnightX", f.x)
			local y = fact(player, "KnightY", f.y)
			local now = os.clock()
			local delay = 1 / Config.sendRate
			if math.abs(x - f.x) + math.abs(y - f.y) > 5 then
				f.fromX, f.fromY, f.fromT = x, y, now - delay
				f.toX, f.toY, f.toT = x, y, now
				f.high = groundAt(x, y)
			else
				Interp.push(f, x, y, now, delay, 0.005)
			end
			f.x = Interp.at(f.fromX, f.toX, f.fromT, f.toT, now, delay)
			f.y = Interp.at(f.fromY, f.toY, f.fromT, f.toT, now, delay)
			f.high += (groundAt(f.x, f.y) - f.high) * math.min(1, 14 * dt)
			feet = Vector3.new(f.x * TILE, f.high, f.y * TILE)
		elseif player then
			-- Other players: interpolate server snapshots. Their Humanoid is not moved.
			local x = fact(player, "MoveX", fact(player, "KnightX", f.x))
			local y = fact(player, "MoveY", fact(player, "KnightY", f.y))
			local now = os.clock()
			local delay = 1 / Config.sendRate
			if math.abs(x - f.x) + math.abs(y - f.y) > 5 then
				f.fromX, f.fromY, f.fromT = x, y, now - delay
				f.toX, f.toY, f.toT = x, y, now
				f.high = groundAt(x, y)
			else
				Interp.push(f, x, y, now, delay, 0.005)
			end
			f.x = Interp.at(f.fromX, f.toX, f.fromT, f.toT, now, delay)
			f.y = Interp.at(f.fromY, f.toY, f.fromT, f.toT, now, delay)
			f.high += (groundAt(f.x, f.y) - f.high) * math.min(1, 14 * dt)
			feet = Vector3.new(f.x * TILE, f.high, f.y * TILE)
		else
			local x, y = fact(facts, "X", 0), fact(facts, "Y", 0)
			local now = os.clock()
			local delay = 1 / Config.sendRate
			if math.abs(x - f.x) + math.abs(y - f.y) > 5 then
				f.fromX, f.fromY, f.fromT = x, y, now - delay
				f.toX, f.toY, f.toT = x, y, now
				f.high = groundAt(x, y)
			else
				Interp.push(f, x, y, now, delay, 0.005)
			end
			f.x = Interp.at(f.fromX, f.toX, f.fromT, f.toT, now, delay)
			f.y = Interp.at(f.fromY, f.toY, f.fromT, f.toT, now, delay)
			f.high += (groundAt(f.x, f.y) - f.high) * math.min(1, 14 * dt)
			feet = Vector3.new(f.x * TILE, f.high, f.y * TILE)
		end
		local going = feet - (f.last or feet)
		f.last, f.feet = feet, feet
		going = Vector3.new(going.X, 0, going.Z)
		local blockNow = facts:GetAttribute("Block") == true
		local poseSwing = f.swing
		if Play.usesLocalCombo(one.id, pilotId()) then
			poseSwing, f.face, blockNow = swing, face, blocking
		else
			f.swing:tick(dt, blockNow and player ~= nil)
			if f.swing.n > 0 then
				f.face = f.swing.face
			elseif not player then
				-- they turn, rather than snap, to whoever they look at
				local off = (fact(facts, "Face", 0) - f.face + math.pi) % (2 * math.pi) - math.pi
				f.face += math.clamp(off, -Numbers.companions.steady.turn * dt, Numbers.companions.steady.turn * dt)
			elseif blockNow then
				f.face = fact(facts, "Face", f.face)
			elseif going.Magnitude > 0.02 then
				f.face = math.atan2(going.Z, going.X)
			end
			poseSwing = f.swing
		end
		local down = fact(facts, "Hp", 1) <= 0
		f.hurtT = math.max(0, f.hurtT - dt)
		f.clock += dt
		f.roll += ((if down then Move.downRoll else 0) - f.roll) * math.min(1, 10 * dt)
		local goingTiles = going.Magnitude / TILE
		if f.moving then
			f.moving = goingTiles > dt * 0.08
		else
			f.moving = goingTiles > dt * 0.22
		end
		local movingNow = f.moving
		local heldNow = Play.usesLocalCombo(one.id, pilotId())
		local sprintingNow = heldNow and stance.sprinting and movingNow
		local crouchingNow = if heldNow then stance.crouch else facts:GetAttribute("Crouch") == true
		local slidingNow = if heldNow then stance.sliding else facts:GetAttribute("Sliding") == true
		local castingNow = heldNow and spellHand
		if movingNow then
			local before = f.walked
			f.walked += goingTiles
			if before // Move.stepDistance ~= f.walked // Move.stepDistance then
				local stepName = "step_" .. (FLOORS[Field.ground(feet.X / TILE // 1, feet.Z / TILE // 1)] or "grass")
				play(stepName, feet, Stance.stepVolume(crouchingNow == true, sprintingNow))
			end
		end
		local coded = facts:GetAttribute("Looks")
		local look: Looks.Look
		if type(coded) == "string" and coded ~= "" then
			look = Looks.decode(coded)
		elseif player == me then
			look = Looks.decode(Hud.looksEncode())
		else
			local g = facts:GetAttribute("Gender")
			look = Looks.blank(if type(g) == "string" then g else "Male")
		end
		local eqBody = facts:GetAttribute("EqBody")
		local bodyId = if type(eqBody) == "string" then eqBody else ""
		local subclassAttr = facts:GetAttribute("Subclass")
		local subclass = if type(subclassAttr) == "string" and subclassAttr ~= "" then subclassAttr else nil
		f.art = Looks.bodyPrefix(f.class, Looks.feminine(look), bodyId)
		local poseIn = {
			art = f.art,
			face = f.face,
			down = down,
			dead = facts:GetAttribute("Dead") == true,
			hurt = false,
			help = fact(facts, "Help", 0),
			swingN = poseSwing.n,
			swingCell = if poseSwing.n > 0 then poseSwing:picture() else 0,
			blocking = blockNow,
			casting = castingNow == true,
			sprinting = sprintingNow,
			crouching = crouchingNow,
			sliding = slidingNow,
			moving = movingNow,
			stride = f.walked,
			clock = f.clock,
			playerCut = true,
			lastFacing = f.octant,
		}
		local name = Pose.party(poseIn)
		f.octant = poseIn.lastFacing
		local bob = 0
		if not down and poseSwing.n == 0 and not slidingNow then
			if movingNow then
				bob = Move.walkBob(Move.stridePhase(f.walked), sprintingNow)
			else
				bob = Move.idleBob(f.clock)
			end
		end
		local flash = if f.hurtT > 0 then math.clamp(f.hurtT / 0.35, 0, 1) else 0
		local sink = 0
		local wetNow = Field.water(f.x, f.y)
		if wetNow then
			local _, tall = Panels.size(name)
			sink = tall * Field.wadeSink(f.x, f.y) * Water.sink
		end
		if wetNow and not f.wet then
			play("splash_in", feet)
		end
		f.wet = wetNow
		if wetNow and movingNow then
			f.ringT -= dt
			if f.ringT <= 0 then
				f.ringT = 0.18
				Effects.ring(feet)
			end
		end
		local at = feet + Vector3.new(0, bob - sink, 0)
		local roll = if f.roll > 0.02 then f.roll else 0
		local dyeKey = DyeRun.clothesKey(f.class, bodyId, Looks.feminine(look))
		local useDoll = DollDraw.ready(f.class, Looks.feminine(look), bodyId, subclass)
		local dollPlan = nil
		if useDoll then
			if type(f.dyeKey) == "string" then
				DyeRun.release(f.dyeKey)
				f.dyeKey = nil
			end
			local dollIn = {
				face = f.face,
				stride = f.walked % Move.stepDistance,
				clock = f.clock,
				partyIndex = one.id % 5,
				hp = fact(facts, "Hp", 1),
				sprint = sprintingNow,
				sliding = slidingNow,
				crouch = if crouchingNow then 1 else 0,
				blocking = blockNow,
				guardT = if blockNow then 1 else 0,
				bobWalk = movingNow,
				leftStep = (f.walked // Move.stepDistance) % 2 == 1,
				cid = f.class,
				still = not movingNow and poseSwing.n == 0,
				roll = roll,
				radius = Numbers.knight.size,
				level = fact(facts, "Level", 1),
				mode = if type(workspace:GetAttribute("Mode")) == "string" then workspace:GetAttribute("Mode") :: string else nil,
				hurt = f.hurtT > 0,
				winded = fact(facts, "Stamina", 1) < 0.1,
				aimBlend = (function()
					local b = facts:GetAttribute("AimBlend")
					if type(b) == "number" then
						return b
					end
					local aimTime = facts:GetAttribute("AimTime")
					if type(aimTime) ~= "number" then
						aimTime = me:GetAttribute("AimTime")
					end
					if type(aimTime) == "number" then
						return 1
					end
					return if castingNow then 1 else 0
				end)(),
				help = fact(facts, "Help", 0),
				fallT = if down then math.max(0.92, f.clock % 8) else nil,
				expression = if castingNow then "aim" else nil,
				reloadLeft = fact(facts, "Reload", 0),
				reloading = fact(facts, "Reload", 0) > 0,
			}
			local heldW = facts:GetAttribute("Weapon")
			if type(heldW) == "string" and heldW ~= "" then
				dollIn.weaponId = heldW
			end
			local secW = facts:GetAttribute("EqSecondary")
			if type(secW) ~= "string" or secW == "" then
				secW = me:GetAttribute("EqSecondary")
			end
			if type(secW) == "string" and secW ~= "" then
				dollIn.secondaryId = secW
			end
			local bowDraw = facts:GetAttribute("BowDraw")
			if type(bowDraw) == "number" then
				dollIn.bowDraw = bowDraw
				dollIn.bowDrawing = facts:GetAttribute("BowDrawing") == true or bowDraw > 0.02
			end
			local firedAt = facts:GetAttribute("FiredAt")
			if type(firedAt) == "number" then
				dollIn.firedAt = firedAt
			end
			if player == me then
				local cam = workspace.CurrentCamera
				if cam then
					local sp, onScreen = cam:WorldToViewportPoint(at)
					if onScreen then
						local mouse = UserInputService:GetMouseLocation()
						dollIn.gaze = math.atan2((mouse.Y - sp.Y + 32) / 22, (mouse.X - sp.X) / 44) - math.pi / 4
					end
				end
			end
			if poseSwing.n > 0 then
				local K = if Play.usesLocalCombo(one.id, pilotId()) then knightRipAtk else (f :: any).knightRip
				local E = if Play.usesLocalCombo(one.id, pilotId()) then execAtk else (f :: any).execAtk
				dollIn.atk = {
					t = poseSwing.t,
					wind = poseSwing.wind,
					strike = poseSwing.strike,
					rec = poseSwing.recover,
					fig = true,
					n = poseSwing.n,
					-- Web aimSwing: foot = n%2 ? -1 : 1 with 0-based n. Swing.n is 1-based.
					move = { foot = if poseSwing.n % 2 == 1 then 1 else -1 },
					knightRip = K,
					hiltGrip = E ~= nil,
					crouch = if E then 0.28 else nil,
					dir = if E then "thrust" elseif K then K.dir else nil,
					keys = if E then E.pose elseif K then K.pose else nil,
					smear = if E then 1.2 elseif K then K.smear else nil,
				}
				dollIn.still = false
			else
				(f :: any).knightRip = nil
				(f :: any).execAtk = nil
			end
			dollPlan = DollDraw.body(f, dollIn, at, flash, look, bodyId, subclass)
			Panels.show(f.panel, name, Vector3.new(0, -1000, 0), 1)
		else
			DollDraw.hide(f)
			if f.dyeKey ~= dyeKey then
				if type(f.dyeKey) == "string" then
					DyeRun.release(f.dyeKey)
				end
				f.dyeKey = dyeKey
				if dyeKey then
					DyeRun.hold(dyeKey)
				end
			end
			Panels.show(f.panel, name, at, 0, roll, flash, nil, nil, DyeRun.pic(dyeKey, name), DyeRun.art(dyeKey, name))
		end
		local orbKind = facts:GetAttribute("OrbKind")
		local kind = if type(orbKind) == "string" and orbKind ~= "" then orbKind elseif facts:GetAttribute("Orb") == true then "white" else nil
		local _, spriteH = Panels.size(name)
		MageOrbs.draw(one.id, kind, f.face, f.x, f.y, at.Y, spriteH, f.clock, dt)
		local dir = f.octant or Pose.facing(f.face)
		local faceOn = dir <= 4
		if useDoll then
			-- Eyes, mouth, hair and beard are Doll.plan layers on the head affine, not idle-film lifts.
			showLayer(f, "armor", nil, at, roll, flash)
			showLayer(f, "hair", nil, at, roll, flash)
			showLayer(f, "beard", nil, at, roll, flash)
			showLayer(f, "eyes", nil, at, roll, flash)
			showLayer(f, "mouth", nil, at, roll, flash)
		else
			local overlayOn = Clothes.usesPlateLayer(f.class, bodyId)
			local armorPic = if overlayOn then Looks.pic("armor", bodyId, dir) else nil
			showLayer(f, "armor", armorPic, at, roll, flash)
			local idle = Looks.idlePic(f.art, dir)
			local headAt = at + Vector3.new(0, Looks.poseLiftStuds(name, idle, TILE), 0)
			local hairPic = if Looks.hairOnFilm(look) then nil else Looks.pic("hair", look.hair, dir)
			showLayer(f, "hair", hairPic, headAt, roll, flash)
			showLayer(f, "beard", if faceOn then Looks.pic("beard", look.beard or "none", dir) else nil, headAt, roll, flash)
			showLayer(f, "eyes", if faceOn then Looks.pic("eyes", look.eyes or "", dir) else nil, headAt, roll, flash)
			showLayer(f, "mouth", if faceOn then Looks.pic("mouth", look.mouth or "", dir) else nil, headAt, roll, flash)
		end
		if slidingNow then
			local sp = goingTiles / math.max(dt, 1e-4)
			f.trailT -= dt
			if f.trailT <= 0 and sp > 1.2 then
				f.trailT = 0.09
				Effects.puff(feet)
			end
		end
		table.insert(people, feet)
		if player ~= me then
			local note = nil
			local helpShare = 0
			local lifting = false
			if down then
				helpShare = fact(facts, "Help", 0)
				local near = (feet - spot).Magnitude < Numbers.down.reach * TILE
				lifting = near and held.help
				note = HudView.reviveHint(lifting, helpShare, fact(facts, "Down", 0), near, Keys.keyOf("help"))
				friendDown = friendDown or near
				if near then
					liftShare = helpShare
				end
			end
			Hud.name(one.id, feet + Vector3.new(0, 7.6, 0), f.name, note, if down and helpShare > 0 then helpShare else nil, lifting)
		end
	end
	Hud.help.Visible = friendDown and standing(bodyFacts())
	if Hud.help.Visible then
		Hud.help.Text = if held.help
			then HudView.reviveHint(true, liftShare, 0, true, Keys.keyOf("help"))
			else (if Hud.touch then "Hold to help up" else "Hold F to help up")
	end
	if not Hud.help.Visible and Hud.touch then
		held.help = false
	end
end

local function drawZombies(dt: number, people: { Vector3 })
	local delay = 1 / Config.sendRate
	local now = os.clock()
	held.foeClock = (held.foeClock or 0) + dt
	for slot, z in zombies do
		if now - z.heard > 0.6 then
			-- walked out of what the server tells us about
			if z.bar then
				Warm.giveBar(z.bar)
				z.bar, z.barFill = nil, nil
			end
			Panels.give(z.panel)
			Marks.gone(slot)
			zombies[slot] = nil
			continue
		end
		local nx = Interp.at(z.fromX, z.toX, z.fromT, z.toT, now, delay)
		local ny = Interp.at(z.fromY, z.toY, z.fromT, z.toT, now, delay)
		local dx, dy = nx - z.x, ny - z.y
		z.x, z.y = nx, ny
		local dropping = (z.air or 0) > 0.12
		if dropping then
			z.high = groundAt(z.x, z.y) + z.air * STEP
		else
			z.high += (groundAt(z.x, z.y) - z.high) * math.min(1, 14 * dt)
		end
		local moved = math.sqrt(dx * dx + dy * dy)
		z.walked = Pose.zombieWalk(z.walked, moved)
		-- js/59-foeart.js still: walking while still < 5, else idle breath.
		if moved > 0.0008 and moved < 1 then
			z.still = 0
		else
			z.still = (z.still or 9) + 1
		end
		local pic: string
		local dropRoll, dropSquash = 0, 1
		if dropping then
			local pose = { look = z.look, face = z.face, state = z.state, walked = z.walked, falling = true, fallAge = z.air, flip = z.flip, back = z.back }
			pic = Pose.zombie(pose)
			z.flip, z.back = pose.flip, pose.back
			dropRoll, dropSquash = Falls.pose(z.fallKind or "flail", math.min(1, z.air / 4), z.air)
		else
			pic = zombiePicture(z, held.foeClock or 0)
		end
		local feet = Vector3.new(z.x * TILE, z.high, z.y * TILE)
		if Field.water(z.x, z.y) then
			local _, tall = Panels.size(pic)
			feet = feet - Vector3.new(0, tall * Field.wadeSink(z.x, z.y) * Water.sink, 0)
			if math.sqrt(dx * dx + dy * dy) > 0.01 then
				z.ringT = (z.ringT or 0) - dt
				if (z.ringT or 0) <= 0 then
					z.ringT = 0.22
					Effects.ring(feet)
				end
			end
		end
		-- Web draws enemies only on vis tiles (js/12-render.js). Park the rest; pose still updates.
		-- Melee-range foes still draw when unlit so a swing at your feet is visible.
		local hidden = not Vision.lit(z.x, z.y)
		if hidden then
			for _, p in people do
				if CombatDraw.inMelee(z.x, z.y, p.X / TILE, p.Z / TILE) then
					hidden = false
					break
				end
			end
		end
		local marked = Marks.has(slot)
		if marked then
			hidden = false
			local _, tall = Panels.size(pic)
			Marks.follow(slot, feet, tall)
		end
		if hidden and not dropping then
			if z.shownLit ~= false then
				Panels.park(z.panel)
				if z.bar then
					z.bar.Enabled = false
				end
				z.shownLit, z.shownName = false, nil
			end
		elseif dropping then
			Panels.show(z.panel, pic, feet, if hidden then 1 else 0, dropRoll, 0, dropSquash)
			z.shownName = nil
		else
			showZombiePanel(z, pic, feet, hidden, if marked then Marks.tint else nil)
		end
		if (z.hp or 1) < 0.999 and not hidden then
			local bar = z.bar
			if not bar then
				bar = Warm.takeBar()
				bar.Adornee = z.panel.part
				bar.Parent = z.panel.part
				z.bar = bar
				z.barFill = Warm.barFill(bar)
				z.barHp = nil
			end
			local fill = z.barFill
			local hpNow = math.clamp(z.hp, 0, 1)
			if fill and z.barHp ~= hpNow then
				z.barHp = hpNow
				fill.Size = UDim2.fromScale(hpNow, 1)
			end
			bar.Enabled = true
		elseif z.bar then
			z.bar.Enabled = false
		end
		if z.state ~= z.said then
			z.said = z.state
			if not hidden then
				if z.state == 1 then
					play("enemy_windup", feet)
				elseif z.state == 2 then
					play("zombie_attack", feet)
				end
			end
		elseif not hidden and (slot % 17 + math.floor(z.walked)) % 23 < dt * 1.9 then
			play("zombie_groan", feet)
		end
		if not hidden then
			if z.state == 1 and (feet - spot).Magnitude < 5 * TILE then
				Hud.sign(feet + Vector3.new(0, 6.4, 0), z.side)
			end
			-- trees must not hide the ones close enough to bite
			if #people < 16 and (feet - spot).Magnitude < 4 * TILE then
				table.insert(people, feet)
			end
		end
	end
	Hud.signsDone()
	for i = #bodies, 1, -1 do
		local b = bodies[i]
		b.age += dt
		local dur = Death.duration(b.how)
		if b.age > dur + 0.25 then
			Panels.give(b.panel)
			bodies[i] = bodies[#bodies]
			bodies[#bodies] = nil
			continue
		end
		-- Web FoeArt.fall / DeathArt: hurt pose, tip, fade. Ship-drop FALLS stay on airships.
		local pose = Death.pose(b.how, b.age, b.side, b.seed)
		b.feet += b.slide * dt * 0.45
		local hurtName = Pose.zombie({ look = b.look, face = b.face, state = 3, walked = 0, falling = false })
		Panels.show(b.panel, hurtName, b.feet, pose.fade, pose.roll, 0, pose.squash, Death.tintColor(pose.tint, pose.k))
	end
end

local shipPanels: { Panels.Panel } = {}
local shipPartPanels: { { Panels.Panel } } = {}
local function drawShips()
	local list = Ships.list
	while #shipPanels > #list do
		Panels.give(table.remove(shipPanels) :: Panels.Panel)
		local extra = table.remove(shipPartPanels)
		if extra then
			for _, p in extra do
				Panels.give(p)
			end
		end
	end
	local clock = os.clock()
	for i, s in list do
		if not shipPanels[i] then
			shipPanels[i] = Panels.take("ship", `ship{i}`)
			shipPartPanels[i] = {}
		end
		local dir = Ships.heading(s.face)
		local name = Ships.pic(s.kind, s.face)
		if not Pose.has(name) then
			local alt = `ship_{s.kind}_4`
			name = if Pose.has(alt) then alt else `ship_{s.kind}_0`
			dir = if Pose.has(alt) then 4 else 0
		end
		local feet = Vector3.new(s.x * TILE, Field.height(s.x, s.y) * STEP + (s.z or 0) * STEP, s.y * TILE)
		if Pose.has(name) then
			Panels.show(shipPanels[i], name, feet, 0)
		end
		local packed = Atlas.pics[name]
		local parts = Ships.parts(s.kind, dir)
		local bucket = shipPartPanels[i]
		while #bucket > #parts do
			Panels.give(table.remove(bucket) :: Panels.Panel)
		end
		for k, part in parts do
			if not bucket[k] then
				bucket[k] = Panels.take("ship", `ship{i}p{k}`)
			end
			local frame = Ships.partFrame(part, clock)
			local uv = Panels.shipPart(s.kind, dir, part, frame)
			if uv and packed then
				Panels.showUv(
					bucket[k],
					`{name}_p{k}_{frame}`,
					packed[1],
					uv.offset,
					uv.scale,
					uv.size,
					uv.shift,
					feet
				)
			end
		end
	end
end

local function results(phase: string)
	if phase ~= "lost" then
		Hud.over(nil, {})
		return
	end
	local lines = {}
	for _, one in everyone() do
		local kills, damage, up = fact(one.facts, "Kills", 0), fact(one.facts, "Damage", 0), fact(one.facts, "Revives", 0)
		table.insert(lines, `{one.figure.name}: {kills} kills, {damage} damage, {up} helped up`)
	end
	table.insert(lines, "")
	table.insert(lines, `Starts again in {fact(workspace, "Timer", 0)} s`)
	Hud.over(`You fell in wave {fact(workspace, "Wave", 1)}`, lines)
end
local sinceHud = 1
local sinceVis = 1
local peopleBuf: { Vector3 } = {}
local visEyes: { Vision.Eye } = {}
local function updateVision(dt: number)
	local clock = workspace:GetAttribute("Clock")
	local nightF = Look.nightFactor(if type(clock) == "number" then clock else 0)
	-- Unset before the first publish: Knight starts with a torch (web loadout).
	local torchOn = bodyFacts():GetAttribute("Torch") ~= false
	if torchDirty then
		sinceVis = 1
		torchDirty = false
	end
	sinceVis += dt
	local dim = Vision.fogDim(nightF, torchOn)
	local nightTint = Vision.nightTint(nightF, torchOn)
	if sinceVis > 1 / 12 then
		local step = sinceVis
		sinceVis = 0
		table.clear(visEyes)
		for _, one in everyone() do
			if fact(one.facts, "Hp", 0) <= 0 then
				continue
			end
			local f = one.figure
			if not f.feet then
				continue
			end
			local px, py = f.feet.X / TILE, f.feet.Z / TILE
			table.insert(visEyes, {
				x = px,
				y = py,
				face = f.face,
				ctrl = one.id == pilotId(),
				hp = 1,
				light = if fact(one.facts, "Hp", 0) > 0 and (one.facts:GetAttribute("Torch") == true or (one.id == pilotId() and torchOn)) then Vision.TORCH else 0,
				mz = Field.height(px, py) / 2,
			})
		end
		Vision.compute(visEyes, nightF)
		Vision.fadeAround(spot.X / TILE, spot.Z / TILE, 28, step)
		Fog.frame(spot.X / TILE, spot.Z / TILE, dim, nightTint)
		Props.cover(dim, nightTint)
	end
	return dim, nightTint
end
local function perfStamp(name: string, t0: number)
	Hud.perfAdd(name, os.clock() - t0)
end
RunService:BindToRenderStep("Game", Enum.RenderPriority.Camera.Value + 1, function(dt)
	dt = math.min(dt, 0.1)
	local t0 = os.clock()
	readMouse()
	control(dt)
	-- the camera stays with you, or with a friend once you are out
	local root = rootOf(me)
	local feet = if root then feetOf(me, root) else nil
	if me:GetAttribute("Dead") then
		for _, one in everyone() do
			if fact(one.facts, "Hp", 0) > 0 and not one.facts:GetAttribute("Dead") and one.figure.feet then
				feet = one.figure.feet
				break
			end
		end
	end
	if feet then
		-- Follow the figure directly. Extra camera ease hid SNAP hitch and added input delay.
		spot = feet
	end
	follow(dt)
	SpellRadial.frame()
	perfStamp("sim", t0)
	table.clear(peopleBuf)
	t0 = os.clock()
	DyeRun.step()
	perfStamp("dye", t0)
	t0 = os.clock()
	drawParty(dt, peopleBuf)
	perfStamp("party", t0)
	t0 = os.clock()
	local fogDim, fogTint = updateVision(dt)
	perfStamp("vis", t0)
	t0 = os.clock()
	drawZombies(dt, peopleBuf)
	drawShips()
	Forts.frame(fogDim, fogTint)
	do
		local list = {}
		for _, one in everyone() do
			table.insert(list, { id = one.id, facts = one.facts, feet = one.figure.feet })
		end
		DivineView.frame(list)
		DivineView.walls()
		DivineView.bookFrame()
	end
	perfStamp("zom", t0)
	t0 = os.clock()
	Weather.frame(spot, DISTANCE)
	do
		local w = workspace:GetAttribute("Weather")
		Sounds.weather(if type(w) == "string" then w else "sunny")
	end
	Sounds.listen(spot)
	Trees.frame(dt, BACK, spot.X / TILE, spot.Z / TILE, peopleBuf, fogDim, fogTint)
	Effects.frame(dt, spot)
	Marks.frame(dt)
	perfStamp("fx", t0)
	t0 = os.clock()
	Panels.flush()
	perfStamp("flush", t0)
	t0 = os.clock()
	do
		local hud = bodyFacts()
		local cls = hud:GetAttribute("Class") or me:GetAttribute("PilotClass") or "knight"
		Hud.riposteWindow(HudView.knightRiposteOpen(if type(cls) == "string" then cls else "knight", quickFor, 1, 1))
		local execSlot = fact(hud, "ExecSlot", 0)
		local z = if execSlot > 0 then zombies[execSlot] else nil
		if z then
			Hud.execution(
				Vector3.new(z.x * TILE, z.high or 0, z.y * TILE),
				HudView.executionPrompt(Keys.pretty(Keys.keyOf("execution")), Hud.touch)
			)
		else
			Hud.execution(nil)
		end
		if Hud.touch then
			Hud.execute.Visible = HudView.executeTouchVisible(true, if type(cls) == "string" then cls else nil)
		end
	end
	Hud.frame(dt)
	if SkillTree.isOpen() then
		SkillTree.sync()
	end
	perfStamp("hud", t0)
	Hud.perfSample(dt, snapMode, snapErr)
	sinceHud += dt
	if sinceHud > 0.1 then
		sinceHud = 0
		local drops = workspace:FindFirstChild("Drops")
		Props.syncDrops(if drops and drops:IsA("Folder") then drops else nil)
		local phase = workspace:GetAttribute("Phase")
		phase = if type(phase) == "string" then phase else "rest"
		local hud = bodyFacts()
		do
			local torchNow = hud:GetAttribute("Torch") == true
			if lastHudTorch ~= nil and lastHudTorch ~= torchNow then
				torchDirty = true
				Hud.say(if torchNow then "TORCH ON" else "TORCH OFF", nil, 1.2)
			end
			lastHudTorch = torchNow
		end
		local holding = pilotId()
		local who, cls = "Knight", "knight"
		for _, one in everyone() do
			if one.id == holding then
				who = one.figure.name
				cls = one.figure.class
			end
		end
		Hud.me(
			fact(hud, "Hp", 1),
			fact(hud, "MaxHp", 1),
			fact(hud, "Stamina", 1),
			fact(hud, "MaxStamina", 1),
			fact(hud, "Infection", 0) / 100,
			fact(hud, "Bandages", fact(me, "Bandages", 0)),
			fact(hud, "Potions", fact(me, "Potions", 0)),
			fact(hud, "Xp", 0) / 100,
			fact(hud, "Mana", 0),
			fact(hud, "MaxMana", 0),
			cls,
			who
		)
		Hud.packSize(fact(hud, "Pack", fact(me, "Pack", 0)))
		Hud.interactNear(nearWorldInteract() and not Hud.help.Visible)
		local friends = {}
		for _, one in everyone() do
			-- Each row is that member's own facts. Never copy the piloted body onto the original Knight's card.
			local facts = one.facts
			local class = facts:GetAttribute("Class")
			if one.player == me and (class == nil or class == "") then
				class = "knight"
			end
			local down = fact(facts, "Hp", 1) <= 0
			local row = {
				id = one.id,
				name = one.figure.name,
				class = if type(class) == "string" and class ~= "" then class else "knight",
				level = fact(facts, "Level", 1),
				health = fact(facts, "Hp", 0) / math.max(1, fact(facts, "MaxHp", 1)),
				stamina = fact(facts, "Stamina", 0) / math.max(1, fact(facts, "MaxStamina", 0)),
				mana = if fact(facts, "MaxMana", 0) > 0 then fact(facts, "Mana", 0) / fact(facts, "MaxMana", 0) else nil,
				xp = fact(facts, "Xp", 0) / 100,
				infection = fact(facts, "Infection", 0),
				down = if down then fact(facts, "Down", 0) else nil,
				dead = facts:GetAttribute("Dead") == true,
				selected = one.id == holding,
				hit = one.figure.hurtT > 0,
			}
			if one.player == me then
				table.insert(friends, 1, row)
			else
				table.insert(friends, row)
			end
		end
		Hud.party(friends)
		local reloadLeft = fact(hud, "Reload", fact(me, "Reload", 0))
		local heldW = me:GetAttribute("PilotWeapon")
		if type(heldW) ~= "string" or heldW == "" then
			heldW = hud:GetAttribute("Weapon")
		end
		if Hud.satchelShown() then
			local cells = {}
			local grid = hud:GetAttribute("InvGrid")
			if type(grid) ~= "string" or grid == "" then
				grid = me:GetAttribute("InvGrid")
			end
			if type(grid) == "string" and grid ~= "" then
				for token in string.gmatch(grid, "[^,]+") do
					local id, xs, ys, rs = string.match(token, "([^:]+):(%d+):(%d+):(%d+)")
					if id then
						local rot = tonumber(rs) or 0
						local w, h = Inv.dims(id, rot)
						table.insert(cells, { id = id, x = tonumber(xs) or 0, y = tonumber(ys) or 0, rot = rot, w = w, h = h })
					end
				end
			end
			local eqW = hud:GetAttribute("EqWeapon")
			local eqS = hud:GetAttribute("EqSecondary")
			local eqB = hud:GetAttribute("EqBody")
			local eqOff = hud:GetAttribute("EqOffhand")
			local heldId = hud:GetAttribute("HeldId")
			Hud.satchel({
				primary = Gear.displayName(if type(eqW) == "string" and eqW ~= "" then eqW elseif type(heldW) == "string" then heldW else ""),
				secondary = if type(eqS) == "string" and eqS ~= "" then Gear.displayName(eqS) else "—",
				torch = hud:GetAttribute("Torch") == true or eqOff == "torch",
				body = if type(eqB) == "string" and eqB ~= "" then Gear.displayName(eqB) else "—",
				held = if type(heldId) == "string" and heldId ~= "" then { id = heldId, rot = fact(hud, "HeldRot", 0) } else nil,
				cells = cells,
			})
		end
		local xbStage = me:GetAttribute("XbStage")
		if type(xbStage) == "string" and xbStage ~= "" then
			Hud.reload(nil)
			Hud.crossbow({
				progress = fact(me, "XbProgress", 0),
				pullVel = 0,
				active = me:GetAttribute("XbActive") == true,
				tick = 0,
			}, feetNow, hud:GetAttribute("Crouch") == true)
		elseif type(heldW) == "string" and reloadLeft > 0 and Gear.item(heldW) then
			Hud.crossbow(nil)
			Hud.reload(feetNow, Crossbow.share(reloadLeft, heldW, fact(hud, "Level", 1)))
		else
			Hud.crossbow(nil)
			Hud.reload(nil)
		end
		local shape = if type(heldW) == "string" then Gear.item(heldW) else nil
		local face = fact(hud, "Face", fact(me, "Face", 0))
		if shape and shape.shape == "crossbow" and feetNow then
			local aiming = me:GetAttribute("AimTime") :: number?
			local crouched = hud:GetAttribute("Crouch") == true
			local cone = if crouched then Color3.fromRGB(126, 224, 126) else nil
			Hud.spread(feetNow, face, Crossbow.spread(aiming, crouched), cone)
		elseif shape and shape.shape == "bow" and hud:GetAttribute("BowDraw") ~= nil and feetNow then
			local bm = Bow.metrics(fact(hud, "BowDraw", 0), 1)
			local col = if bm.phase == "sweet"
				then Color3.fromRGB(126, 224, 126)
				elseif bm.phase == "overhold" then Color3.fromRGB(225, 75, 75)
				else Color3.fromRGB(240, 237, 228)
			Hud.spread(feetNow, face + bm.sway, bm.spread, col)
		else
			Hud.spread(nil)
		end
		Hud.down(not standing(bodyFacts()) and phase == "fight")
		Hud.wave(
			fact(workspace, "Wave", 0),
			phase :: string,
			fact(workspace, "Timer", 0),
			workspace:GetAttribute("Mode") :: string?,
			fact(workspace, "Floor", 0),
			workspace:GetAttribute("Area") :: string?
		)
		do
			local cls = bodyFacts():GetAttribute("Class") or me:GetAttribute("PilotClass")
			local sub = bodyFacts():GetAttribute("Subclass") or me:GetAttribute("PilotSubclass") or cls
			cls = HudView.casterClass(cls, sub)
			if shape and shape.shape == "musket" then
				local loaded = me:GetAttribute("MusketLoaded") == true
				local act = me:GetAttribute("BayonetAction")
				local fixed = me:GetAttribute("BayonetFixed") == true
				local prog = fact(me, "BayonetProgress", 0)
				if type(act) == "string" and act ~= "" then
					Hud.musket(nil)
					Hud.runes(nil)
					Hud.bayonet(string.upper(act) .. " BAYONET " .. math.floor(prog * 100) .. "%")
				elseif fixed then
					Hud.musket(nil)
					Hud.runes(nil)
					Hud.bayonet("[V] BAYONET: FIXED  ·  LMB THRUST  ·  NO SHOOTING")
				else
					Hud.gun(nil)
					if loaded then
						Hud.musket(nil)
					else
						Hud.musket({
							loaded = false,
							step = fact(me, "MusketStep", 0),
							act = me:GetAttribute("MusketAct") or "",
							t = fact(me, "MusketT", 0),
							dur = fact(me, "MusketDur", 0),
							pan = fact(me, "MusketPan", 0),
							charge = me:GetAttribute("MusketCharge") or "ok",
						})
					end
					if sub == "mage_musketeer" and loaded then
						Hud.runes({
							act = me:GetAttribute("RuneAct") or "",
							t = fact(me, "RuneT", 0),
							dur = fact(me, "RuneDur", 0),
							list = me:GetAttribute("RuneList") or "",
						})
					else
						Hud.runes(nil)
					end
					if loaded then
						Hud.bayonet("[V] BAYONET: READY (OFF)")
					else
						Hud.gun(nil)
					end
				end
			elseif cls == "mage" then
				Hud.musket(nil)
				Hud.runes(nil)
				Hud.gun("Glyphs  Q cycle  click tile  Shift+click trap")
			else
				Hud.musket(nil)
				Hud.runes(nil)
				Hud.gun(nil)
			end
		end
		results(phase :: string)
		local kit = {
			coins = fact(workspace, "Points", 0),
			earned = 0,
			wood = fact(workspace, "Wood", 0),
			iron = fact(workspace, "Iron", 0),
			shop = nil,
			gamble = nil,
			deadName = workspace:GetAttribute("DeadName"),
			reviveCost = fact(workspace, "ReviveCost", 300),
		}
		Hud.points(kit.coins, kit.wood, kit.iron, Numbers.waves.points.name)
		local open = me:GetAttribute("ShopOpen") == true
		Hud.shop(
			open,
			WaveKit.shelf(kit),
			kit.coins,
			if Hud.touch
				then "SUPPLY POST   TAP TO BUY"
				else "SUPPLY POST   1–6: BUY   E: CLOSE"
		)
		local gx, gy = workspace:GetAttribute("GambleX"), workspace:GetAttribute("GambleY")
		local roll = workspace:GetAttribute("GambleRoll")
		if type(gx) == "number" and type(gy) == "number" and gx >= 0 then
			Props.gambleAt(gx, gy, (roll :: number) > 0)
			local here = { x = feetNow.X / TILE, y = feetNow.Z / TILE }
			if feetNow and not WaveKit.nearGambleTile(gx, gy, here) then
				Hud.gamblePointer(Vector3.new((gx + 0.5) * TILE, Field.height(gx, gy) * STEP + 4, (gy + 0.5) * TILE))
			else
				Hud.gamblePointer(nil)
			end
		else
			Props.gambleAt(-1, 0, false)
			Hud.gamblePointer(nil)
		end
	end
end)
end
clientMain()
