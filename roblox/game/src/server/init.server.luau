--!strict
-- Runs the game for everyone: tells the rules where players stand and what they press, and tells players what happened.
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Fort = require(Shared.Fort)
local Divine = require(Shared.Divine)
local Numbers = require(Shared.data.Numbers)
local Game = require(Shared.Game)
local Orders = require(Shared.Orders)
local Packet = require(Shared.Packet)
local FoePose = require(Shared.FoePose)
local Waves = require(Shared.Waves)
local Delve = require(Shared.Delve)
local PlayStart = require(Shared.PlayStart)
local Keys = require(Shared.Keys)
local Perks = require(Shared.Perks)
local ClassPaths = require(Shared.ClassPaths)
local ClassTree = require(Shared.ClassTree)
local Skills = require(Shared.Skills)
local SoundsVol = require(Shared.SoundsVol)
local SimMove = require(Shared.SimMove)
local Look = require(Shared.Look)
local BuildKinds = require(Shared.BuildKinds)
local Gear = require(Shared.Gear)
local Musket = require(Shared.Musket)
local Bayonet = require(Shared.Bayonet)
local World = require(script.World)
local HideAvatar = require(Shared.HideAvatar)
local MenuParty = require(Shared.MenuParty)
local Act = require(Shared.Act)
local Dev = require(Shared.Dev)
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

-- companions make up a party of four. The rest timer does not start until Play.
local run = Game.new(true)
run.begun = false
run:bootKit()
local members: { [Player]: Game.Member } = {}

---------- players ----------
-- Roblox's own figure does the walking and stays invisible; clients draw the Knight in its place.
local function onCharacter(character: Model)
	HideAvatar.watch(character)
	local human = character:FindFirstChildOfClass("Humanoid")
	if human then
		human.WalkSpeed = 0
		human.JumpHeight = 0
		human.UseJumpPower = false
		human:SetStateEnabled(Enum.HumanoidStateType.Jumping, false)
	end
end
local function allowDev(player: Player)
	local rank: number? = nil
	if game.CreatorType == Enum.CreatorType.Group then
		local ok, got = pcall(function()
			return player:GetRankInGroup(game.CreatorId)
		end)
		rank = if ok then got else 0
	end
	player:SetAttribute("DevAllowed", Dev.allowed(RunService:IsStudio(), player.UserId, game.CreatorId, rank))
end
local function onPlayer(player: Player)
	if members[player] then
		return
	end
	members[player] = run:join(player.UserId)
	task.spawn(allowDev, player)
	player.CharacterAdded:Connect(onCharacter)
	if player.Character then
		onCharacter(player.Character)
	end
	local host = run:hostIdOf()
	if host then
		workspace:SetAttribute("HostId", host)
	end
	if not run.begun then
		workspace:SetAttribute("Begun", false)
	end
end
local moveHits: { [Player]: { t: number, n: number } } = {}
Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	onPlayer(player)
end
Players.PlayerRemoving:Connect(function(player)
	members[player] = nil
	moveHits[player] = nil
	run:leave(player.UserId)
end)

local function bodyOf(player: Player): Game.Member?
	local m = members[player]
	if not m then
		return nil
	end
	return run:pilotOf(player.UserId) or m
end

local function moveRateOk(player: Player): boolean
	local now = os.clock()
	local hit = moveHits[player]
	if not hit or now - hit.t >= 1 then
		moveHits[player] = { t = now, n = 1 }
		return true
	end
	hit.n += 1
	-- 30 Hz plus jitter/burst slack. The sim still processes one sample per step;
	-- this only admits packets into the queue so a hitch does not drop a jump.
	return hit.n <= 90
end

act.OnServerEvent:Connect(function(player, what: unknown, a: unknown, b: unknown, c: unknown, d: unknown, e: unknown, f: unknown, g: unknown)
	local m = bodyOf(player)
	local knight = members[player]
	if not m or not knight then
		return
	end
	local face = Act.face(b, m.face)
	local aimed = Act.aimed(c)
	if what == "attack" then
		Act.combat(run, m, what, a, b, c)
	elseif what == "strike" then
		Act.combat(run, m, what, a, b, c)
	elseif what == "block" then
		m.face = face
		run:block(m, a == true, if type(c) == "number" and c >= 0 and c <= 3 then c // 1 else m.side)
	elseif what == "jump" then
		run:jump(m)
		if type(a) == "number" then
			m.inputSeq = a
		end
	elseif what == "move" then
		if type(a) ~= "number" or type(b) ~= "number" or type(c) ~= "number" then
			return
		end
		if not moveRateOk(player) then
			return
		end
		-- Inputs only: seq, direction, facing, crouch/sprint/jump. Never a position.
		run:applyMove(m, a, b, c, e == true, f == true, g == true, if type(d) == "number" then d else nil)
	elseif what == "bandage" then
		run:bandage(m)
	elseif what == "heal" then
		run:heal(m)
	elseif what == "potion" then
		run:potion(m)
	elseif what == "sprint" then
		m.sprintHeld = a == true
		m.sprinting = a == true
	elseif what == "help" then
		m.helping = a == true
	elseif what == "steer" then
		if type(a) == "number" and type(b) == "number" then
			run:steer(m, a, b, if type(c) == "number" then c else nil)
		end
	elseif what == "skip" then
		run:voteSkip(player.UserId, a ~= false)
	elseif what == "interact" then
		if not run:interact(m) then
			table.insert(run.news, { "denied", m.id })
		end
	elseif what == "buy" then
		if type(a) == "number" and not run:buy(m, a // 1) then
			table.insert(run.news, { "denied", m.id })
		end
	elseif what == "pack" then
		run:swapFromPack(m, if type(a) == "number" then a // 1 else nil)
	elseif what == "inv" then
		if type(a) == "string" then
			run:invAct(m, a, b, c)
		end
	elseif what == "switch" then
		run:switch(player.UserId)
	elseif what == "order" then
		if type(a) == "number" and type(b) == "string" then
			local extra: any = c
			local everyone = false
			if b == "go" and type(c) == "number" and type(d) == "number" then
				extra = { x = c, y = d }
				everyone = e == true
			else
				everyone = d == true
			end
			if not run:order(player.UserId, a // 1, b, extra, everyone) then
				table.insert(run.news, { "denied", m.id })
			end
		end
	elseif what == "cast" then
		if type(a) == "string" then
			local slot = if type(c) == "number" then c // 1 else 0
			local ally = if type(d) == "number" then d // 1 else nil
			local tx = if type(e) == "number" then e else nil
			local ty = if type(f) == "number" then f else nil
			run:cast(m, a, slot, ally, tx, ty, b == true)
		end
	elseif what == "cancelSpell" then
		run:cancelSpell(m)
	elseif what == "spell" then
		if type(a) == "string" then
			run:pickSpell(m, a, if type(b) == "number" then b // 1 else nil)
		end
	elseif what == "placeSpell" then
		if type(a) == "string" and type(b) == "number" then
			run:placeSpell(m, a, b // 1)
		end
	elseif what == "takeOffSpell" then
		if type(a) == "number" then
			run:takeOffSpell(m, a // 1)
		end
	elseif what == "build" then
		if type(a) == "string" and type(b) == "number" and type(c) == "number" then
			if not run:build(m, a, b // 1, c // 1, if type(d) == "string" then d else "wood") then
				table.insert(run.news, { "denied", m.id })
			end
		end
	elseif what == "skill" then
		if (type(a) == "number" or type(a) == "string") and not run:buySkill(m, a) then
			table.insert(run.news, { "denied", m.id })
		end
	elseif what == "crouch" then
		run:crouch(m, a == true, m.sprintHeld == true or m.sprinting == true)
	elseif what == "torch" then
		run:torch(m, if type(a) == "boolean" then a else nil)
	elseif what == "light" then
		run:light(m)
	elseif what == "binds" then
		if type(a) == "string" and Keys.validEncode(a) then
			player:SetAttribute("KeyBinds", a)
		end
	elseif what == "vols" then
		if type(a) == "string" and SoundsVol.validEncode(a) then
			player:SetAttribute("Volumes", a)
		end
	elseif what == "xb" then
		local tag = run:xbKey(m)
		if tag == "loaded" then
			table.insert(run.news, { "xbSay", m.id, "Already loaded" })
		elseif tag == "pull" then
			table.insert(run.news, { "xbSay", m.id, "Pull straight down to draw the string" })
		end
	elseif what == "xbMove" then
		if type(a) == "number" and type(b) == "number" and type(c) == "number" and type(d) == "number" then
			local vw = if type(e) == "number" then e else 1280
			local vh = if type(f) == "number" then f else 800
			if run:xbMove(m, a, b, c, d, vw, vh) then
				table.insert(run.news, { "xbSay", m.id, "Loaded" })
			end
		end
	elseif what == "play" then
		-- Boot menu. Host is the Knight, not the body ~ is holding.
		if type(a) == "string" then
			local before = run.mapId
			local was = run.mode
			local party = if type(b) == "string" then b else nil
			if PlayStart.begin(run, knight.id, a, party) then
				if run.mapId ~= before or run.mode ~= was then
					World()
				end
				workspace:SetAttribute("MapId", run.mapId)
				workspace:SetAttribute("MapSeed", run.waveSeed or 7)
				workspace:SetAttribute("Begun", true)
				local host = run:hostIdOf()
				if host then
					workspace:SetAttribute("HostId", host)
				end
			end
		end
	elseif what == "map" then
		if type(a) == "string" then
			local before = run.mapId
			if PlayStart.pickMap(run, knight.id, a) then
				if run.mapId ~= before then
					World()
				end
				workspace:SetAttribute("MapId", run.mapId)
			end
		end
	elseif what == "delve" then
		local already = run.mode == "delve" and (run.delveFloor or 0) >= 1
		if PlayStart.pickMap(run, knight.id, "delve") then
			if not already then
				World()
			end
			workspace:SetAttribute("MapId", run.mapId)
		end
	elseif what == "musket" then
		if type(a) == "string" then
			run:musketKey(m, a)
		end
	elseif what == "glyph" then
		if type(b) == "number" and type(c) == "number" then
			run:glyph(m, if type(a) == "string" then a else nil, b, c, d == true)
		end
	elseif what == "glyphCycle" then
		run:cycleGlyph(m)
	elseif what == "prayerPick" then
		if type(a) == "string" then
			Divine.queue(run, m, a)
		end
	elseif what == "prayerPray" then
		local why = Divine.startPrayer(run, m)
		if why ~= "" then
			table.insert(run.news, { "holy", m.id, why })
		end
	elseif what == "aim" then
		if type(a) == "number" and type(b) == "number" and a == a and b == b then
			run:aimAt(m, a, b)
		end
	elseif what == "pathAbility" then
		run:pathAbility(m)
	elseif what == "pathUltimate" then
		run:rangerPath(m, true)
	elseif what == "turn" then
		run:ability(m, face)
	elseif what == "ability" then
		Act.combat(run, m, what, a, b, c)
	elseif what == "execution" then
		local toward = if type(a) == "number" then a else face
		local ax = if type(b) == "number" then b else nil
		local ay = if type(c) == "number" then c else nil
		run:execution(m, toward, ax, ay)
	elseif what == "class" then
		if type(a) == "number" then
			run:cycleClass(a // 1)
		end
	elseif what == "looks" then
		if type(a) == "string" then
			run:setLooks(knight, a)
			run.guestLooks[player.UserId] = a
		end
	elseif what == "party" then
		if type(a) == "string" and PlayStart.hostAllows(run, knight.id) then
			workspace:SetAttribute("HostParty", a)
		end
	elseif what == "pick" then
		if type(a) == "number" then
			run:pickSlot(player.UserId, a // 1, if type(b) == "string" then b else nil)
			player:SetAttribute("PickSlot", run.guestPick[player.UserId])
		end
	elseif what == "dev" then
		-- F4 kit. Server-authoritative. Does not write saves. The server decides who may use it.
		if not player:GetAttribute("DevAllowed") then
			return
		end
		if a == "god" then
			run:setGod(b == true)
		elseif a == "allSpells" then
			run:unlockSpells(m)
		elseif a == "spell" and type(b) == "string" then
			run:pickSpell(m, b)
		end
	end
end)

-- Publish the last processed input and pose. The server does not pull the Humanoid; the client
-- reapplies newer numbered inputs onto this snapshot and eases only the drawn figure.
local function publishPose()
	for player, knight in members do
		local pilot = run:pilotOf(player.UserId) or knight
		player:SetAttribute("MoveSeq", pilot.inputSeq or 0)
		player:SetAttribute("MoveX", math.floor(pilot.x * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveY", math.floor(pilot.y * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveZ", math.floor((pilot.z or SimMove.groundZ(pilot.x, pilot.y)) * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveVx", math.floor((pilot.vx or 0) * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveVy", math.floor((pilot.vy or 0) * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveVz", math.floor((pilot.vz or 0) * 1000 + 0.5) / 1000)
		player:SetAttribute("MoveHop", math.floor((pilot.hopSp or 0) * 100 + 0.5) / 100)
		player:SetAttribute("MoveLastSp", math.floor((pilot.lastSp or 0) * 100 + 0.5) / 100)
		player:SetAttribute("MovePushX", math.floor((pilot.pushX or 0) * 100 + 0.5) / 100)
		player:SetAttribute("MovePushY", math.floor((pilot.pushY or 0) * 100 + 0.5) / 100)
	end
end

---------- telling the players ----------
-- Companions have no Roblox figure: each is a folder of facts, and clients draw them from that.
local party = Instance.new("Folder")
party.Name = "Party"
party.Parent = workspace
local function spellCsv(m: Game.Member): string
	local t: { string } = {}
	if Divine.rite(m) and (m :: any).devSpells ~= true then
		return table.concat(Divine.wheel(m), ",")
	end
	for id, on in m.stats.spells do
		if on then
			table.insert(t, id)
		end
	end
	table.sort(t)
	return table.concat(t, ",")
end

-- What the client draws of the Cleric's and the Nun's magic (client/DivineView).
local function holy(facts: Instance, m: any)
	facts:SetAttribute("HolyOn", m.divinity == true or m.pray ~= nil or m.cast ~= nil or m.voidDash ~= nil)
	local healing = m.healing
	facts:SetAttribute("HolyHeal", if healing and run.clock - healing.at < 0.2 then healing.to.id else nil)
	local P = m.pray
	facts:SetAttribute("HolyPray", if P then string.format("%.2f,%.2f,%.1f,%.2f", P.x, P.y, P.r, math.min(1, P.t / P.dur)) else "")
	local C = m.cast
	local cast = ""
	if C then
		local charge = (Numbers :: any).divine.spells[C.id].charge
		cast = string.format("%d,%.2f,%.2f,%.2f", if C.id == "divine_smite" then 1 else 2, C.x, C.y, math.min(1, C.t / charge))
	end
	facts:SetAttribute("HolyCast", cast)
	facts:SetAttribute("Prayers", table.concat(m.prayers or {}, ","))
	facts:SetAttribute("HolyLevel", m.level)
end

local function eachCompanion(tell: (m: Game.Member, facts: Instance) -> ())
	for _, m in run.members do
		if m.mind and m.kit then
			local name = tostring(m.id)
			local facts = party:FindFirstChild(name)
			if not facts then
				local new = Instance.new("Configuration")
				new.Name = name
				new:SetAttribute("Name", MenuParty.title(m.subclass, m.kit.name))
				new:SetAttribute("Class", m.mind.class)
				facts = new
				tell(m, new)
				new.Parent = party
			else
				tell(m, facts)
			end
		end
	end
end
local function moveCompanions()
	for _, facts in party:GetChildren() do
		local there = false
		for _, m in run.members do
			there = there or tostring(m.id) == facts.Name
		end
		if not there then
			facts:Destroy()
		end
	end
	eachCompanion(function(m, facts)
		facts:SetAttribute("X", m.x * 100 // 1 / 100)
		facts:SetAttribute("Y", m.y * 100 // 1 / 100)
		facts:SetAttribute("Z", (m.z or SimMove.groundZ(m.x, m.y)) * 100 // 1 / 100)
		facts:SetAttribute("Face", m.face * 20 // 1 / 20)
		facts:SetAttribute("Block", m.blocking)
		facts:SetAttribute("Crouch", m.crouch == true)
		facts:SetAttribute("Sliding", m.sliding == true)
		facts:SetAttribute("Weapon", m.weapon or "")
		facts:SetAttribute("Reload", m.reload or 0)
		holy(facts, m)
		facts:SetAttribute("Spell", m.spell or "")
		facts:SetAttribute("Spells", spellCsv(m))
		facts:SetAttribute("SpellWheel", Game.spellWheelCsv(m))
		facts:SetAttribute("Class", m.mind.class)
		facts:SetAttribute("Subclass", m.subclass or m.mind.class)
		facts:SetAttribute("Looks", m.looks or "")
		facts:SetAttribute("Gender", m.gender or "Male")
		facts:SetAttribute("EqBody", if m.eq then m.eq.body or "" else "")
		do
			local eq = m.eq
			facts:SetAttribute("EqWeapon", if eq then eq.weapon or "" else m.weapon or "")
			facts:SetAttribute("EqSecondary", if eq then eq.secondary or "" else "")
			facts:SetAttribute("EqOffhand", if eq then eq.offhand or "" else "")
			local cells = {}
			if m.inv then
				for _, e in m.inv do
					table.insert(cells, `{e.id}:{e.x}:{e.y}:{e.rot}`)
				end
			end
			facts:SetAttribute("InvGrid", table.concat(cells, ","))
			facts:SetAttribute("HeldId", if m.held then m.held.id else "")
			facts:SetAttribute("HeldRot", if m.held then m.held.rot else 0)
		end
		facts:SetAttribute("BowDraw", m.bowDraw)
		facts:SetAttribute("BowDrawing", m.bowDrawing == true)
		facts:SetAttribute("AimTime", m.aimTime)
		facts:SetAttribute("AimBlend", m.aimBlend or 0)
		facts:SetAttribute("Aiming", m.aiming == true)
		facts:SetAttribute("FiredAt", m.firedAt or -1)
		facts:SetAttribute("Reload", m.reload or 0)
		facts:SetAttribute("Stunned", m.stun > 0)
		facts:SetAttribute("ExecSlot", run:execCue(m))
		facts:SetAttribute("Name", MenuParty.title(m.subclass, m.kit.name))
		facts:SetAttribute("Weapon", m.weapon or "")
		facts:SetAttribute("Instrument", m.instrument or 1)
		facts:SetAttribute("Playing", m.playing == true)
		Orders.ensure(m)
		local rts = m.rts
		if rts then
			facts:SetAttribute("RtsPost", rts.post)
			facts:SetAttribute("RtsFire", rts.fire)
			facts:SetAttribute("RtsDist", rts.dist)
			local flags = {}
			for flag, on in rts.allowed do
				table.insert(flags, flag .. "=" .. (if on then "1" else "0"))
			end
			table.sort(flags)
			facts:SetAttribute("RtsAllowed", table.concat(flags, ","))
		end
		facts:SetAttribute("HoldX", if m.holdAt then m.holdAt.x else nil)
		facts:SetAttribute("HoldY", if m.holdAt then m.holdAt.y else nil)
		facts:SetAttribute("Task", if m.task then m.task.type else "")
	end)
end

-- Slow facts travel as attributes, which Roblox sends only when they change.
local function publish()
	local function shared(m: Game.Member, facts: Instance)
		facts:SetAttribute("Hp", math.ceil(m.hp))
		facts:SetAttribute("MaxHp", m.maxHp)
		facts:SetAttribute("Level", m.level)
		facts:SetAttribute("Xp", m.xp / Waves.xpNeed(m.level) * 100 // 1)
		facts:SetAttribute("Down", math.ceil(m.down))
		facts:SetAttribute("Help", m.help * 20 // 1 / 20)
		facts:SetAttribute("Dead", m.dead)
		facts:SetAttribute("Infection", math.ceil(m.infection * 100))
		facts:SetAttribute("Kills", m.kills)
		facts:SetAttribute("Damage", m.damage)
		facts:SetAttribute("Revives", m.revives)
		facts:SetAttribute("Torch", Game.lightOf(m) > 0)
		facts:SetAttribute("Lamp", m.lamp == true)
		facts:SetAttribute("Orb", Game.orbOf(m) ~= nil)
		facts:SetAttribute("OrbKind", Game.orbOf(m) or "")
	end
	eachCompanion(function(m, facts)
		shared(m, facts)
		facts:SetAttribute("Stamina", m.stamina // 1)
		facts:SetAttribute("MaxStamina", m.maxStamina)
		facts:SetAttribute("Mana", m.mana // 1)
		facts:SetAttribute("MaxMana", m.maxMana)
		facts:SetAttribute("Bandages", m.bandages)
		facts:SetAttribute("Potions", m.potions)
		facts:SetAttribute("Pack", #m.pack)
		facts:SetAttribute("SkillPoints", m.points or 0)
			facts:SetAttribute("PathPoints", m.pathPts or 0)
		facts:SetAttribute("TreePoints", m.treePts or 0)
		facts:SetAttribute("SkillRanks", Perks.encodeRanks(m.ranks))
		facts:SetAttribute("TreeOwned", Skills.encodeOwned(m.tree))
		facts:SetAttribute("PathPick", ClassPaths.capstone(m) or "")
		facts:SetAttribute("Subclass", m.subclass or "")
	end)
	for player, knight in members do
		local m = run:pilotOf(player.UserId) or knight
		-- The Player object is always the Knight's own card. Pilot vitals live on the companion folder / belt bodyFacts.
		shared(knight, player)
		player:SetAttribute("Class", "knight")
		player:SetAttribute("Stamina", knight.stamina // 1)
		player:SetAttribute("MaxStamina", knight.maxStamina)
		player:SetAttribute("Mana", knight.mana // 1)
		player:SetAttribute("MaxMana", knight.maxMana)
		player:SetAttribute("Bandages", knight.bandages)
		player:SetAttribute("Potions", knight.potions)
		player:SetAttribute("Pack", #knight.pack)
		player:SetAttribute("Weapon", knight.weapon or "")
		player:SetAttribute("Block", knight.blocking)
		player:SetAttribute("Crouch", knight.crouch == true)
		player:SetAttribute("Sliding", knight.sliding == true)
		player:SetAttribute("Side", m.side)
		player:SetAttribute("Slow", m.slow > 0)
		player:SetAttribute("Fury", m.burst > 0)
		player:SetAttribute("Stunned", m.stun > 0)
		player:SetAttribute("Face", knight.face * 20 // 1 / 20)
		player:SetAttribute("ShopOpen", run.kit.shops[m.id] == true)
		player:SetAttribute("Pilot", run:pilotId(player.UserId))
		player:SetAttribute("KnightX", knight.x)
		player:SetAttribute("KnightY", knight.y)
		holy(player, m)
		player:SetAttribute("Spell", m.spell or "")
		player:SetAttribute("Spells", spellCsv(m))
		player:SetAttribute("SpellWheel", Game.spellWheelCsv(m))
		player:SetAttribute("PilotClass", if m.mind then m.mind.class else "knight")
		player:SetAttribute("LevelsClass", if m.mind then ClassPaths.classOf(m) or m.mind.class else ClassTree.classOf(m))
		player:SetAttribute("PilotSubclass", m.subclass or (if m.mind then m.mind.class else "knight"))
		player:SetAttribute("SkillPoints", m.points or knight.points or 0)
		player:SetAttribute("PathPoints", m.pathPts or knight.pathPts or 0)
		player:SetAttribute("TreePoints", m.treePts or knight.treePts or 0)
		player:SetAttribute("SkillRanks", Perks.encodeRanks(m.ranks or knight.ranks))
		player:SetAttribute("TreeOwned", Skills.encodeOwned(m.tree or knight.tree))
		player:SetAttribute("PathPick", ClassPaths.capstone(m) or "")
		player:SetAttribute("Reload", m.reload or 0)
		player:SetAttribute("PilotWeapon", m.weapon or knight.weapon or "")
		player:SetAttribute("PackList", table.concat(m.pack, ","))
		do
			local cells = {}
			if m.inv then
				for _, e in m.inv do
					table.insert(cells, `{e.id}:{e.x}:{e.y}:{e.rot}`)
				end
			end
			player:SetAttribute("InvGrid", table.concat(cells, ","))
			-- Satchel of who you hold lives on the companion folder / bodyFacts. Knight EqBody is this card.
			local keq = knight.eq
			player:SetAttribute("EqWeapon", if keq then keq.weapon or "" else knight.weapon or "")
			player:SetAttribute("EqSecondary", if keq then keq.secondary or "" else "")
			player:SetAttribute("EqOffhand", if keq then keq.offhand or "" else "")
			player:SetAttribute("EqBody", if keq then keq.body or "" else "")
			player:SetAttribute("HeldId", if m.held then m.held.id else "")
			player:SetAttribute("HeldRot", if m.held then m.held.rot else 0)
			player:SetAttribute("Looks", knight.looks or "")
			player:SetAttribute("Gender", knight.gender or "Male")
		end
		-- shared(knight) already wrote Torch / Lamp / Orb / OrbKind for the parked Knight.
		player:SetAttribute("AimTime", m.aimTime)
		player:SetAttribute("AimBlend", knight.aimBlend or m.aimBlend or 0)
		player:SetAttribute("Aiming", (knight.aiming or m.aiming) == true)
		player:SetAttribute("FiredAt", knight.firedAt or m.firedAt or -1)
		player:SetAttribute("BowDraw", knight.bowDraw)
		player:SetAttribute("BowDrawing", knight.bowDrawing == true)
		player:SetAttribute("Playing", m.playing == true)
		local xb = m.xb
		player:SetAttribute("XbActive", xb ~= nil and xb.active == true)
		player:SetAttribute("XbStage", if xb and xb.active then "pull" else "")
		player:SetAttribute("XbProgress", if xb then xb.progress else 0)
		local bay = Bayonet.of(m)
		player:SetAttribute("BayonetFixed", bay.fixed == true)
		player:SetAttribute("BayonetAction", bay.action or "")
		player:SetAttribute("BayonetProgress", Bayonet.progress(m))
		local ld = if m.loads then m.loads[Gear.weaponOf(m)] else nil
		player:SetAttribute("MusketLoaded", Musket.loaded(m))
		player:SetAttribute("MusketStep", if ld then ld.step else 5)
		player:SetAttribute("MusketAct", if ld then ld.act else "")
		player:SetAttribute("MusketT", if ld then ld.t else 0)
		player:SetAttribute("MusketDur", if ld then ld.dur else 0)
		player:SetAttribute("MusketPan", if ld then ld.pan else 0)
		player:SetAttribute("MusketCharge", if ld then ld.charge else "ok")
		local runes = m.runes
		player:SetAttribute("RuneAct", if runes then runes.act else "")
		player:SetAttribute("RuneT", if runes then runes.t else 0)
		player:SetAttribute("RuneDur", if runes then runes.dur else 0)
		player:SetAttribute("RuneList", if runes and runes.list then table.concat(runes.list, ",") else "")
	end
	workspace:SetAttribute("Wave", run.wave)
	workspace:SetAttribute("Phase", run.phase)
	workspace:SetAttribute("Timer", math.max(0, math.ceil(run.timer)))
	workspace:SetAttribute("Mode", run.mode)
	workspace:SetAttribute("Floor", run.delveFloor)
	workspace:SetAttribute("Area", if run.mode == "delve" then Delve.areaAt(run.delveFloor).name else "")
	workspace:SetAttribute("Points", math.floor(run.kit.coins))
	workspace:SetAttribute("ReviveCost", run.kit.reviveCost)
	do
		local deadName = ""
		for _, mem in run.members do
			if mem.dead then
				deadName = if mem.kit then mem.kit.name elseif mem.mind then mem.mind.class else "Ally"
				break
			end
		end
		run.kit.deadName = deadName
		workspace:SetAttribute("DeadName", deadName)
	end
	workspace:SetAttribute("Wood", run.kit.wood)
	workspace:SetAttribute("Iron", run.kit.iron)
	local sky = Look.sky(run.clock, false)
	workspace:SetAttribute("Night", sky.night)
	workspace:SetAttribute("Weather", sky.weather)
	workspace:SetAttribute("FogStart", sky.fogStart)
	workspace:SetAttribute("FogEnd", sky.fogEnd)
	workspace:SetAttribute("Clock", run.clock)
	workspace:SetAttribute("DevGod", run.devGod == true)
	local g = run.kit.gamble
	workspace:SetAttribute("GambleX", if g then g.x else -1)
	workspace:SetAttribute("GambleY", if g then g.y else -1)
	workspace:SetAttribute("GambleRoll", if g then g.roll else 0)
	local drops = workspace:FindFirstChild("Drops") :: Folder?
	if not drops then
		drops = Instance.new("Folder")
		drops.Name = "Drops"
		drops.Parent = workspace
	end
	local live: { [number]: boolean } = {}
	for _, p in run.pickups do
		live[p.id] = true
		local name = tostring(p.id)
		local facts = drops:FindFirstChild(name)
		if not facts then
			facts = Instance.new("Configuration")
			facts.Name = name
			facts.Parent = drops
		end
		facts:SetAttribute("X", p.x * 100 // 1 / 100)
		facts:SetAttribute("Y", p.y * 100 // 1 / 100)
		facts:SetAttribute("Item", p.item)
	end
	for _, child in drops:GetChildren() do
		local pid = tonumber(child.Name)
		if pid and not live[pid] then
			child:Destroy()
		end
	end
	local forts = workspace:FindFirstChild("Forts") :: Folder?
	if not forts then
		forts = Instance.new("Folder")
		forts.Name = "Forts"
		forts.Parent = workspace
	end
	local liveFort: { [string]: boolean } = {}
	local STEP = Config.step
	local WOOD = Color3.fromRGB(138, 106, 58) -- web fort_break puff #8a6a3a
	local IRON = Color3.fromRGB(143, 163, 184) -- #8fa3b8
	local function fortBox(kind: string): Vector3
		if kind == "spikes" then
			return Vector3.new(TILE * 0.9, STEP * 0.35, TILE * 0.9)
		elseif kind == "platform" then
			return Vector3.new(TILE * 0.95, STEP * 0.28, TILE * 0.95)
		elseif kind == "steps" then
			return Vector3.new(TILE * 0.7, STEP * 0.5, TILE * 0.7)
		elseif kind == "barricade" then
			return Vector3.new(TILE * 0.92, STEP * 1.1, TILE * 0.45)
		elseif kind == "ballista" then
			return Vector3.new(TILE * 0.8, STEP * 1.6, TILE * 0.8)
		elseif kind == "brazier" then
			return Vector3.new(TILE * 0.4, STEP * 1.5, TILE * 0.4)
		elseif kind == "piano" then
			return Vector3.new(TILE * 0.9, STEP * 1.3, TILE * 0.7)
		elseif kind == "barrier" then
			return Vector3.new(TILE * 0.5, STEP * 1.2, TILE * 0.15)
		end
		return Vector3.new(TILE * 0.92, STEP * 2.4, TILE * 0.36)
	end
	for i, f in Fort.pieces do
		if not f.built then
			continue
		end
		local name = `{math.floor(f.x)}_{math.floor(f.y)}_{i}`
		liveFort[name] = true
		local part = forts:FindFirstChild(name)
		if not part then
			part = Instance.new("Part")
			part.Name = name
			part.Anchored = true
			part.CastShadow = false
			part.Material = Enum.Material.Wood
			part.TopSurface = Enum.SurfaceType.Smooth
			part.BottomSurface = Enum.SurfaceType.Smooth
			part.Parent = forts
		end
		local box = fortBox(f.kind)
		local top = Field.height(f.x, f.y) * STEP
		;(part :: Part).Color = if f.mat == "iron" then IRON else WOOD
		;(part :: Part).Size = box
		;(part :: Part).CFrame = CFrame.new(f.x * TILE, top + box.Y / 2, f.y * TILE)
		;(part :: Part).CanCollide = BuildKinds.collides(f.kind) and f.kind ~= "gate"
		;(part :: Part).Transparency = 1 -- client draws the filmed web fort picture
		;(part :: Part):SetAttribute("Kind", f.kind)
		;(part :: Part):SetAttribute("Mat", f.mat)
		;(part :: Part):SetAttribute("Aim", (f :: any).aim)
		;(part :: Part):SetAttribute("Open", f.open == true)
		;(part :: Part):SetAttribute("Hp", f.hp)
		;(part :: Part):SetAttribute("MaxHp", f.maxHp)
	end
	for _, child in forts:GetChildren() do
		if not liveFort[child.Name] then
			child:Destroy()
		end
	end
	local guns = workspace:FindFirstChild("Guns") :: Folder?
	if not guns then
		guns = Instance.new("Folder")
		guns.Name = "Guns"
		guns.Parent = workspace
	end
	local liveGun: { [string]: boolean } = {}
	for i, g in run.guns do
		local name = `gun_{i}_{g.by}`
		liveGun[name] = true
		local part = guns:FindFirstChild(name)
		if not part then
			part = Instance.new("Part")
			part.Name = name
			part.Anchored = true
			part.CastShadow = false
			part.CanCollide = false
			part.Transparency = 1
			part.Parent = guns
		end
		local box = Vector3.new(TILE * 0.7, STEP * 1.4, TILE * 0.7)
		local top = Field.height(g.x, g.y) * STEP
		;(part :: Part).Size = box
		;(part :: Part).CFrame = CFrame.new(g.x * TILE, top + box.Y / 2, g.y * TILE)
		;(part :: Part):SetAttribute("Kind", g.kind)
		;(part :: Part):SetAttribute("Auto", g.auto == true)
		;(part :: Part):SetAttribute("Face", g.face)
		;(part :: Part):SetAttribute("Hp", g.hp)
		;(part :: Part):SetAttribute("MaxHp", g.maxHp)
	end
	for _, child in guns:GetChildren() do
		if not liveGun[child.Name] then
			child:Destroy()
		end
	end
end

local hordeSeen: { Packet.Seen } = {}
local function sendHorde()
	for player, knight in members do
		-- Around the body this player holds (~), not the parked Knight. Studio after ~
		-- otherwise got an empty horde at spawn while the PC fought elsewhere.
		local m = run:pilotOf(player.UserId) or knight
		local x, y = m.x, m.y
		if m.dead then
			local friend: Game.Member? = nil
			for _, other in run.members do
				-- players before companions, as their screens choose
				if other.hp > 0 and not other.dead and (not friend or (friend.mind and not other.mind)) then
					friend = other
				end
			end
			if friend then
				x, y = friend.x, friend.y
			end
		end
		table.clear(hordeSeen)
		for _, z in run.zombies do
			local dx, dy = z.x - x, z.y - y
			if math.abs(dx) < Config.near and math.abs(dy) < Config.near then
				-- Visual act/n only (js/59-foeart.js pick). Does not change windup, bite, or recover clocks.
				local pose = FoePose.fromSim({
					look = z.look,
					state = z.state,
					t = z.t,
					hurt = z.hurt,
					side = z.side,
					kind = z.kind,
				})
				local hpShare = if z.maxHp > 0 then z.hp / z.maxHp else 1
				table.insert(hordeSeen, { slot = z.slot, x = z.x, y = z.y, face = z.face, look = z.look, state = pose.state, side = pose.side, n = pose.n, hp = hpShare, air = z.z or 0 })
			end
		end
		for first = 1, #hordeSeen, Packet.most do
			horde:FireClient(player, Packet.write(hordeSeen, first))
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
		run:step(1 / Config.simRate)
		publishPose()
	end
	if #run.news > 0 then
		news:FireAllClients(run.news)
		run.news = {}
	end
	if toSend >= 1 / Config.sendRate then
		toSend %= 1 / Config.sendRate
		sendHorde()
		moveCompanions()
	end
	if toPublish >= 0.1 then
		toPublish %= 0.1
		publish()
	end
end)
