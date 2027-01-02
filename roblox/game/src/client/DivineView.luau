--!nonstrict
-- What the Cleric's and the Nun's magic looks like, and the Nun's prayer book (js/63-divine.js, 63-smite.js,
-- 63-smite-look.js, 63-prayerbook.js in the web game). Only for show and for choosing: the server decides everything.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local Numbers = require(Shared.data.Numbers)

local TILE, STEP = Config.tile, Config.step
local D: any = (Numbers :: any).divine
local SP = D.spells
local GOLD = Color3.fromRGB(255, 217, 90)
local PALE = Color3.fromRGB(255, 242, 176)
local WHITE = Color3.fromRGB(255, 253, 240)
local VOID = Color3.fromRGB(91, 35, 148)

local View = {}

local folder = Instance.new("Folder")
folder.Name = "Holy"
folder.Parent = workspace

local function ground(x: number, y: number): Vector3
	return Vector3.new(x * TILE, Field.height(x, y) * STEP, y * TILE)
end

local function part(shape: Enum.PartType?, size: Vector3, cf: CFrame, color: Color3, see: number): Part
	local p = Instance.new("Part")
	p.Shape = shape or Enum.PartType.Block
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Material = Enum.Material.Neon
	p.Size, p.CFrame, p.Color, p.Transparency = size, cf, color, see
	p.Parent = folder
	return p
end

-- A flat disc lying on the ground, `r` tiles across from the middle.
local function disc(at: Vector3, r: number, color: Color3, see: number, up: number): Part
	return part(
		Enum.PartType.Cylinder,
		Vector3.new(0.15, r * 2 * TILE, r * 2 * TILE),
		CFrame.new(at + Vector3.new(0, up, 0)) * CFrame.Angles(0, 0, math.pi / 2),
		color,
		see
	)
end

-- Fades out, and goes.
local function fade(p: Part, seconds: number, grow: Vector3?, to: CFrame?)
	local goal: { [string]: any } = { Transparency = 1 }
	if grow then
		goal.Size = grow
	end
	if to then
		goal.CFrame = to
	end
	TweenService:Create(p, TweenInfo.new(seconds, Enum.EasingStyle.Quad, Enum.EasingDirection.In), goal):Play()
	task.delay(seconds, function()
		p:Destroy()
	end)
end

local function beam(at: Vector3, wide: number, tall: number, color: Color3, see: number, seconds: number)
	local p = part(
		Enum.PartType.Cylinder,
		Vector3.new(tall, wide, wide),
		CFrame.new(at + Vector3.new(0, tall / 2, 0)) * CFrame.Angles(0, 0, math.pi / 2),
		color,
		see
	)
	fade(p, seconds, Vector3.new(tall, wide * 0.2, wide * 0.2))
end

local function motes(at: Vector3, r: number, n: number, color: Color3)
	for i = 1, n do
		local a, q = i * 2.4, math.sqrt((i - 0.5) / n) * r * TILE
		local from = at + Vector3.new(math.cos(a) * q, 0.5, math.sin(a) * q)
		local p = part(Enum.PartType.Ball, Vector3.one * 0.35, CFrame.new(from), color, 0.1)
		fade(p, 0.7 + math.random() * 0.7, nil, CFrame.new(from + Vector3.new(0, 4 + math.random() * 5, 0)))
	end
end

-- Three looks by the caster's level (web SMITE_LOOKS): 1-7, 8-14, 15 and up.
function View.smite(x: number, y: number, radius: number, level: number)
	local at = ground(x, y)
	local look = if level >= 15 then 3 elseif level >= 8 then 2 else 1
	local wide = radius * TILE * ({ 0.55, 0.85, 1.2 })[look]
	beam(at, wide, 40, GOLD, 0.45, 0.5)
	beam(at, wide * 0.4, 40, WHITE, 0.1, 0.4)
	local d = disc(at, radius * 0.4, PALE, 0.25, 0.2)
	fade(d, 0.5, Vector3.new(0.15, radius * 2 * TILE, radius * 2 * TILE))
	motes(at, radius, ({ 6, 14, 26 })[look], PALE)
	if look >= 2 then
		local ring = disc(at, radius * 0.5, GOLD, 0.6, 0.15)
		fade(ring, 0.8, Vector3.new(0.15, radius * 2.8 * TILE, radius * 2.8 * TILE))
	end
	if look >= 3 then
		for i = 0, 5 do
			local a = i * math.pi / 3
			local spot = at + Vector3.new(math.cos(a), 0, math.sin(a)) * radius * TILE
			beam(spot, 1.2, 22, GOLD, 0.3, 0.75)
		end
	end
end

-- A tall golden knight with wings, a halo and a glaive walks out, sweeps once and is gone.
function View.angel(x: number, y: number, dx: number, dy: number)
	local s = SP.angel_summon
	local walk = s.distance / s.speed
	local dir = Vector3.new(dx, 0, dy)
	local start = CFrame.lookAt(ground(x, y), ground(x, y) + dir)
	local goal = CFrame.lookAt(ground(x + dx * s.distance, y + dy * s.distance), ground(x + dx * s.distance, y + dy * s.distance) + dir)
	local figure = {
		{ Vector3.new(0.8, 2.6, 0.8), CFrame.new(-0.6, 1.3, 0), GOLD },
		{ Vector3.new(0.8, 2.6, 0.8), CFrame.new(0.6, 1.3, 0), GOLD },
		{ Vector3.new(2.4, 2.8, 1.4), CFrame.new(0, 4, 0), PALE },
		{ Vector3.new(1.4, 1.5, 1.4), CFrame.new(0, 6.2, 0), PALE },
		{ Vector3.new(1.8, 0.2, 1.8), CFrame.new(0, 7.6, 0), WHITE },
		{ Vector3.new(3.2, 4.2, 0.2), CFrame.new(-2.4, 5.2, 0.9) * CFrame.Angles(0, -0.3, 0.5), PALE },
		{ Vector3.new(3.2, 4.2, 0.2), CFrame.new(2.4, 5.2, 0.9) * CFrame.Angles(0, 0.3, -0.5), PALE },
		{ Vector3.new(0.3, 7.5, 0.3), CFrame.new(1.7, 4, -0.6), GOLD },
		{ Vector3.new(0.2, 2, 1.2), CFrame.new(1.7, 8.4, -1), WHITE },
	}
	for _, row in figure do
		local p = part(nil, row[1], start * row[2], row[3], 0.35)
		TweenService:Create(p, TweenInfo.new(walk, Enum.EasingStyle.Linear), { CFrame = goal * row[2] }):Play()
		task.delay(walk, function()
			fade(p, s.fade)
		end)
	end
end

function View.sweep(x: number, y: number, dx: number, dy: number)
	local s = SP.angel_summon
	local at = ground(x, y) + Vector3.new(0, 3, 0)
	local face = math.atan2(dy, dx)
	for i = 0, 10 do
		local a = face - 1.9 + i * 0.36
		local dir = Vector3.new(math.cos(a), 0, math.sin(a))
		local from = at + dir * s.reach * TILE * 0.75
		local p = part(nil, Vector3.new(0.4, 0.4, s.reach * TILE * 0.5), CFrame.lookAt(from, from + dir), if i % 2 == 0 then PALE else GOLD, 0.2)
		task.delay(i * 0.018, function()
			fade(p, s.fade)
		end)
	end
end

function View.voidDash(x: number, y: number, dx: number, dy: number)
	local s = SP.void_circle
	local n = 14
	for i = 0, n do
		local k = i / n * s.distance
		task.delay(k / s.speed, function()
			local at = ground(x + dx * k, y + dy * k)
			local ball = part(Enum.PartType.Ball, Vector3.one * s.width * TILE, CFrame.new(at + Vector3.new(0, 3, 0)), VOID, 0.25)
			fade(ball, 0.45, Vector3.one * s.width * TILE * 2)
			local scar = disc(at, s.width * 0.7, Color3.fromRGB(24, 4, 38), 0.15, 0.1)
			fade(scar, 3.2)
			motes(at, s.width, 3, GOLD)
		end)
	end
	task.delay(s.distance / s.speed, function()
		local at = ground(x + dx * s.distance, y + dy * s.distance)
		beam(at, 6, 24, VOID, 0.2, 0.75)
		motes(at, 2, 20, PALE)
	end)
end

function View.barrier(x: number, y: number)
	motes(ground(x, y), 0.3, 4, PALE)
end

function View.prayed(x: number, y: number, r: number)
	local at = ground(x, y)
	beam(at, 5, 32, GOLD, 0.35, 0.8)
	local d = disc(at, r * 0.3, PALE, 0.35, 0.2)
	fade(d, 0.8, Vector3.new(0.15, r * 2.2 * TILE, r * 2.2 * TILE))
	motes(at, r, 26, PALE)
end

function View.shielded(at: Vector3)
	local p = part(Enum.PartType.Ball, Vector3.one * 5, CFrame.new(at), GOLD, 0.6)
	fade(p, 0.35, Vector3.one * 8)
end

---------- what lasts ----------
-- Per figure: the parts that follow it while something is on.
local worn: { [number]: any } = {}

local function keep(w: any, key: string, on: boolean, make: () -> Part): Part?
	if on then
		w[key] = w[key] or make()
	elseif w[key] then
		w[key]:Destroy()
		w[key] = nil
	end
	return w[key]
end

local function split(s: any): { number }
	local out = {}
	if type(s) == "string" and s ~= "" then
		for _, bit in string.split(s, ",") do
			table.insert(out, tonumber(bit) or 0)
		end
	end
	return out
end

-- `all`: { id, facts, feet } for everyone in the party.
function View.frame(all: { { id: number, facts: Instance, feet: Vector3? } })
	local feetOf: { [number]: Vector3 } = {}
	for _, one in all do
		if one.feet then
			feetOf[one.id] = one.feet
		end
	end
	local seen: { [number]: boolean } = {}
	local clock = os.clock()
	for _, one in all do
		local feet = one.feet
		if not feet then
			continue
		end
		seen[one.id] = true
		local w = worn[one.id]
		if not w then
			w = {}
			worn[one.id] = w
		end
		local facts = one.facts
		local aura = keep(w, "aura", facts:GetAttribute("HolyOn") == true, function()
			return disc(feet, 0.55, GOLD, 0.55, 0.25)
		end)
		if aura then
			aura.CFrame = CFrame.new(feet + Vector3.new(0, 0.25, 0)) * CFrame.Angles(0, 0, math.pi / 2)
			aura.Transparency = 0.6 + 0.15 * math.sin(clock * 5)
		end
		local healing = facts:GetAttribute("HolyHeal")
		local to = if type(healing) == "number" then feetOf[healing] else nil
		local line = keep(w, "heal", to ~= nil and healing ~= one.id, function()
			return part(nil, Vector3.one, CFrame.new(feet), GOLD, 0.35)
		end)
		if line and to then
			local a, b = feet + Vector3.new(0, 4, 0), to + Vector3.new(0, 4, 0)
			local wide = 0.35 + 0.15 * math.sin(clock * 12)
			line.Size = Vector3.new(wide, wide, (b - a).Magnitude)
			line.CFrame = CFrame.lookAt((a + b) / 2, b)
		end
		-- prayer circle: x, y, reach, how far along
		local pray = split(facts:GetAttribute("HolyPray"))
		local circle = keep(w, "circle", #pray == 4, function()
			return disc(ground(pray[1], pray[2]), pray[3], GOLD, 0.82, 0.12)
		end)
		local fill = keep(w, "fill", #pray == 4, function()
			return disc(ground(pray[1], pray[2]), 0.1, PALE, 0.65, 0.18)
		end)
		if circle and fill then
			local r = math.max(0.1, pray[3] * pray[4]) * 2 * TILE
			fill.Size = Vector3.new(0.15, r, r)
		end
		-- wind-up: kind (1 smite, 2 void), x, y, how far along
		local cast = split(facts:GetAttribute("HolyCast"))
		local mark = keep(w, "mark", #cast == 4 and cast[1] == 1, function()
			return disc(ground(cast[2], cast[3]), SP.divine_smite.radius, PALE, 0.8, 0.14)
		end)
		if mark and #cast == 4 then
			mark.CFrame = CFrame.new(ground(cast[2], cast[3]) + Vector3.new(0, 0.14, 0)) * CFrame.Angles(0, 0, math.pi / 2)
			mark.Transparency = 0.85 - 0.35 * cast[4]
		end
		local ball = keep(w, "ball", #cast == 4 and cast[1] == 2, function()
			return part(Enum.PartType.Ball, Vector3.one, CFrame.new(feet), VOID, 0.15)
		end)
		if ball and #cast == 4 then
			local size = 0.6 + 1.6 * cast[4] + (if cast[4] >= 1 then 0.25 * math.sin(clock * 40) else 0)
			ball.Size = Vector3.one * size
			ball.CFrame = CFrame.new(feet + Vector3.new(1.6, 3 + 2 * cast[4], 0))
		end
	end
	for id, w in worn do
		if not seen[id] then
			for _, p in w do
				p:Destroy()
			end
			worn[id] = nil
		end
	end
end

-- The barrier's pieces stand in workspace.Forts; they are drawn here, as a low hexagon of light.
local walls: { [Instance]: Part } = {}
function View.walls()
	local forts = workspace:FindFirstChild("Forts")
	local live: { [Instance]: boolean } = {}
	for _, child in if forts then forts:GetChildren() else {} do
		if not child:IsA("BasePart") or child:GetAttribute("Kind") ~= "barrier" then
			continue
		end
		live[child] = true
		local w = walls[child]
		if not w then
			local aim = child:GetAttribute("Aim") or 0
			local x, y = child.Position.X / TILE, child.Position.Z / TILE
			local at = ground(x, y) + Vector3.new(0, 2.6, 0)
			local along = Vector3.new(math.cos(aim), 0, math.sin(aim))
			w = part(nil, Vector3.new(0.35, 5.2, SP.divine_barrier.segment * TILE), CFrame.lookAt(at, at + along), GOLD, 0.35)
			walls[child] = w
		end
		local hp, max = child:GetAttribute("Hp"), child:GetAttribute("MaxHp")
		if type(hp) == "number" and type(max) == "number" and max > 0 then
			w.Transparency = 0.35 + 0.45 * (1 - math.clamp(hp / max, 0, 1))
		end
	end
	for child, w in walls do
		if not live[child] then
			motes(w.Position - Vector3.new(0, 2.6, 0), 0.3, 5, GOLD)
			w:Destroy()
			walls[child] = nil
		end
	end
end

---------- the Nun's prayer book ----------
local RESTORE = { "restore_health", "restore_stamina", "restore_mana" }
local BLESS = { "bless_stamina", "bless_breath", "bless_health", "divine_shield", "bless_mana" }

local function effect(id: string, level: number): string
	local s = SP[id]
	local function pct(v: number): string
		return `{math.floor(v * 100 + 0.5)}%`
	end
	if s.restores == "mana" then
		return `Gives back {pct(s.share)} mana, not hers`
	elseif s.restores then
		return `Gives back {pct(s.share)} {s.restores}`
	elseif s.buff == "divineShield" then
		local hits = 1
		for _, row in D.prayer.shieldHits do
			if level >= row[1] then
				hits = row[2]
			end
		end
		return `Blocks {hits} {if hits > 1 then "hits" else "hit"} for {s.duration} s`
	end
	local what = { maxStamina = "max stamina", staminaGain = "stamina gain", maxHealth = "max health", maxMana = "max mana" }
	return `+{pct(s.bonus)} {what[s.buff]} for {s.duration} s`
end

local book: ScreenGui? = nil
local rows: { [string]: TextButton } = {}
local foot: TextLabel? = nil
local state: any = nil -- { facts, fire }

local function text(parent: Instance, kind: string, size: UDim2, pos: UDim2, words: string, px: number): any
	local t = Instance.new(kind)
	t.Size, t.Position, t.Text = size, pos, words
	t.BackgroundTransparency = 1
	t.Font = Enum.Font.Garamond
	t.TextSize = px
	t.TextColor3 = Color3.fromRGB(58, 38, 16)
	t.TextWrapped = true
	t.Parent = parent
	return t
end

function View.bookOpen(): boolean
	return book ~= nil
end

-- pray: begin what was chosen. Without it the choices simply stay.
function View.closeBook(pray: boolean)
	if not book then
		return
	end
	book:Destroy()
	book, foot = nil, nil
	table.clear(rows)
	local s = state
	if pray and s then
		local chosen = s.facts():GetAttribute("Prayers")
		if type(chosen) == "string" and chosen ~= "" then
			s.fire("prayerPray")
		end
	end
end

-- `facts` answers the body held now; `fire` tells the server.
function View.openBook(facts: () -> Instance, fire: (...any) -> ())
	View.closeBook(false)
	state = { facts = facts, fire = fire }
	local gui = Instance.new("ScreenGui")
	gui.Name = "PrayerBook"
	gui.ResetOnSpawn = false
	gui.DisplayOrder = 30
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	book = gui
	local page = Instance.new("Frame")
	page.AnchorPoint = Vector2.new(0.5, 0.5)
	page.Position = UDim2.fromScale(0.5, 0.45)
	page.Size = UDim2.fromOffset(660, 430)
	page.BackgroundColor3 = Color3.fromRGB(232, 217, 176)
	page.BorderSizePixel = 6
	page.BorderColor3 = Color3.fromRGB(104, 62, 24)
	page.Active = true
	page.Parent = gui
	local scale = Instance.new("UIScale")
	local camera = workspace.CurrentCamera
	if camera then
		scale.Scale = math.min(1, camera.ViewportSize.X / 690, camera.ViewportSize.Y / 470)
	end
	scale.Parent = page
	text(page, "TextLabel", UDim2.new(0.5, 0, 0, 30), UDim2.fromOffset(0, 8), "Restoring", 24)
	text(page, "TextLabel", UDim2.new(0.5, 0, 0, 30), UDim2.fromScale(0.5, 0) + UDim2.fromOffset(0, 8), "Blessings", 24)
	local level = facts():GetAttribute("HolyLevel") or 1
	for side, list in { RESTORE, BLESS } do
		local row = 0
		for _, id in list do
			local s = SP[id]
			if s and level >= (s.level or 1) then
				local b = text(
					page,
					"TextButton",
					UDim2.new(0.5, -16, 0, 56),
					UDim2.fromScale((side - 1) * 0.5, 0) + UDim2.fromOffset(8, 44 + row * 60),
					`{s.name}  ·  {s.mana} MP\n{effect(id, level)}`,
					18
				)
				b.BackgroundColor3 = GOLD
				b.Activated:Connect(function()
					fire("prayerPick", id)
				end)
				rows[id] = b
				row += 1
			end
		end
	end
	foot = text(page, "TextLabel", UDim2.new(1, -200, 0, 50), UDim2.new(0, 10, 1, -58), "", 20)
	local go = text(page, "TextButton", UDim2.fromOffset(110, 40), UDim2.new(1, -182, 1, -52), "Pray", 24)
	go.BackgroundTransparency, go.BackgroundColor3 = 0, GOLD
	go.Activated:Connect(function()
		View.closeBook(true)
	end)
	local shut = text(page, "TextButton", UDim2.fromOffset(60, 40), UDim2.new(1, -66, 1, -52), "Close", 20)
	shut.Activated:Connect(function()
		View.closeBook(false)
	end)
	View.bookFrame()
end

function View.bookFrame()
	if not book or not state then
		return
	end
	local facts = state.facts()
	if facts:GetAttribute("Subclass") ~= "nun" and facts:GetAttribute("PilotSubclass") ~= "nun" then
		View.closeBook(false)
		return
	end
	local chosen = string.split(facts:GetAttribute("Prayers") or "", ",")
	local list, mana, base = {}, 0, D.prayer.restoreBase
	for _, id in chosen do
		if SP[id] then
			table.insert(list, SP[id].name)
			mana += SP[id].mana
			base = if SP[id].buff then D.prayer.buffBase else base
		end
	end
	for id, b in rows do
		b.BackgroundTransparency = if table.find(chosen, id) then 0.25 else 1
	end
	if foot then
		local seconds = if #list > 0 then math.min(D.prayer.cap, base * 2 ^ (#list - 1)) else 0
		foot.Text = if #list == 0 then `Choose up to {D.prayer.max} prayers` else `{table.concat(list, ", ")}  ·  {seconds} s  ·  {mana} MP`
	end
end

return View
