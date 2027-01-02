--!strict
--!native
-- Fire, spells, sparks and blessings, played from pictures the web game drew. Only for show; the server decides what
-- they do.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Field = require(Shared.Field)
local FireFx = require(Shared.FireFx)
local Numbers = require(Shared.data.Numbers)
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)

local TILE, STEP = Config.tile, Config.step
local FILMS = Atlas.films
local HAND = 1.7 -- studs over the ground at which spells fly
local MOST = 240 -- pictures at once
local STREAM_RATE = 110 -- blobs of fire a second

type Film = { panel: Panels.Panel, name: string, at: Vector3, age: number, length: number, frames: number }
type Blob = { panel: Panels.Panel, name: string, at: Vector3, go: Vector3, age: number, life: number }
type Shot = { panel: Panels.Panel, name: string, at: Vector3, go: Vector3, left: number, spell: string, tier: number }
type Fire = { panel: Panels.Panel?, name: string, at: Vector3, left: number, start: number }
type Stream = { from: Vector3, angle: number, left: number, owed: number, tier: number }

local films: { Film } = {}
local blobs: { Blob } = {}
local shots: { [number]: Shot } = {}
local fires: { [number]: Fire } = {}
local streams: { [number]: Stream } = {}
local clock = 0

local function spot(x: number, y: number, up: number): Vector3
	return Vector3.new(x * TILE, Field.height(x, y) * STEP + up, y * TILE)
end
-- The look of a spell grows with its caster, at the same levels as in the web game.
local function tierOf(level: number): number
	local tier = 1
	for i, from in Atlas.tiers do
		if level >= from then
			tier = i
		end
	end
	return tier
end

local Effects = {}

function Effects.play(name: string, at: Vector3)
	local film = FILMS[name]
	if film and #films < MOST then
		table.insert(films, { panel = Panels.take("effect", name), name = name, at = at, age = 0, length = film.seconds, frames = film.frames })
	end
end
function Effects.shot(id: number, spell: string, x: number, y: number, goX: number, goY: number, level: number)
	local tier = tierOf(level)
	local d = (math.atan2(goY, goX) / (math.pi / 4) + 0.5) // 1 % 8
	local name = `{spell}{tier}_{d}`
	if not Atlas.pics[name] then
		name = `fire_bolt1_{d}`
	end
	shots[id] = {
		panel = Panels.take("projectile", name), name = name, at = spot(x, y, HAND), go = Vector3.new(goX, 0, goY) * TILE,
		left = if spell == "fireball" then 3 else 1.5, spell = spell, tier = tier,
	}
	if spell == "fireball" then
		Effects.play("cast_fire", spot(x, y, 0))
	elseif spell == "smite" then
		Effects.play("cast_clerical", spot(x, y, 0))
	end
end
function Effects.shotEnd(id: number, x: number, y: number): string?
	local s = shots[id]
	if not s then
		return nil
	end
	shots[id] = nil
	Panels.give(s.panel)
	local name = `{s.spell}_hit{s.tier}`
	Effects.play(if FILMS[name] then name else "hit", spot(x, y, 0))
	-- origin/main d141211: a tier-1 Firebolt bursts on a body, a wall or the ground.
	if s.spell == "fire_bolt" or s.spell == "firebolt" then
		Effects.burst(spot(x, y, HAND * 0.35))
	end
	return s.spell
end
-- A fifth of a second of the stream. True when it has only just begun.
function Effects.flame(id: number, feet: Vector3, angle: number, level: number): boolean
	local s = streams[id]
	if s then
		s.from, s.angle, s.left = feet, angle, 0.25
		return false
	end
	streams[id] = { from = feet, angle = angle, left = 0.25, owed = 0, tier = tierOf(level) }
	return true
end
function Effects.fire(x: number, y: number, seconds: number, light: boolean)
	local i = y * Field.size + x
	local had = fires[i]
	fires[i] = {
		panel = had and had.panel, name = if light then "fire1" else "fire2", at = spot(x + 0.5, y + 0.5, 0), left = seconds,
		start = (x * 0.37 + y * 0.61) % 1,
	}
end
-- `reach` is in tiles: a blessing for one, or a prayer for all around.
function Effects.bless(x: number, y: number, reach: number, level: number)
	Effects.play(if reach > 1.5 then "prayer" else `bless{tierOf(level)}`, spot(x, y, 0))
end
-- Web slide trail: ivory puff `#d8d0b8` every 0.09s while sliding faster than 1.2 (js/11-update.js).
local TRAIL = Color3.fromRGB(216, 208, 184)
local RING = Color3.fromRGB(160, 200, 210)
type Speck = { part: Part, age: number, life: number, kind: string, vx: number, vy: number, vz: number }
local dust: { Speck } = {}
local rings: { { part: Part, age: number, life: number } } = {}
local spareDust: { Part } = {}
local spareRings: { Part } = {}
local madeDust = 0
local madeRings = 0
local dustMoved: { BasePart } = {}
local dustFrames: { CFrame } = {}

local function mintDust(): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	madeDust += 1
	return p
end

local function mintRing(): Part
	local hoop = Instance.new("Part")
	hoop.Shape = Enum.PartType.Cylinder
	hoop.Anchored = true
	hoop.CanCollide = false
	hoop.CanQuery = false
	hoop.CanTouch = false
	hoop.CastShadow = false
	madeRings += 1
	return hoop
end

-- Web js/26-fx.js fireboltBurst: shards, sparks, smoke, scorch. Untextured parts; no extra atlas sheet.
local FLAME: { Color3 } = {}
for _, rgb in FireFx.flame do
	table.insert(FLAME, Color3.fromRGB(rgb[1], rgb[2], rgb[3]))
end
local SMOKE = Color3.fromRGB(FireFx.smokeRgb[1], FireFx.smokeRgb[2], FireFx.smokeRgb[3])
local function speck(name: string, at: Vector3, size: Vector3, color: Color3, life: number, kind: string, vx: number, vy: number, vz: number)
	if #dust >= 96 then
		return
	end
	local p = table.remove(spareDust)
	if not p then
		p = mintDust()
	end
	p.Name = name
	p.Material = if kind == "spark" then Enum.Material.Neon else Enum.Material.SmoothPlastic
	p.Color = color
	p.Size = size
	p.Transparency = 0
	p.CFrame = CFrame.new(at)
	p.Parent = workspace
	table.insert(dust, { part = p, age = 0, life = life, kind = kind, vx = vx, vy = vy, vz = vz })
end
-- A ring on the ground where a path skill lands or waits.
function Effects.ring(at: Vector3, radius: number, color: Color3, seconds: number)
	local hoop = Instance.new("Part")
	hoop.Name = "PathRing"
	hoop.Shape = Enum.PartType.Cylinder
	hoop.Anchored, hoop.CanCollide, hoop.CanQuery, hoop.CanTouch, hoop.CastShadow = true, false, false, false, false
	hoop.Material = Enum.Material.Neon
	hoop.Color = color
	hoop.Transparency = 0.82
	hoop.Size = Vector3.new(0.06, radius * 2, radius * 2)
	hoop.CFrame = CFrame.new(at + Vector3.new(0, 0.1, 0)) * CFrame.Angles(0, 0, math.pi / 2)
	hoop.Parent = workspace
	game:GetService("Debris"):AddItem(hoop, seconds)
end

function Effects.burst(at: Vector3)
	-- flame ring
	local hoop = table.remove(spareRings)
	if not hoop then
		hoop = mintRing()
	end
	hoop.Name = "BurstRing"
	hoop.Material = Enum.Material.Neon
	hoop.Color = Color3.fromRGB(255, 138, 61)
	hoop.Transparency = 0.2
	hoop.Size = Vector3.new(0.08, 0.9, 0.9)
	hoop.CFrame = CFrame.new(at + Vector3.new(0, 0.12, 0)) * CFrame.Angles(0, 0, math.pi / 2)
	hoop.Parent = workspace
	table.insert(rings, { part = hoop, age = 0, life = FireFx.ringLife })
	-- scorch mark on the ground (web r=0.4 tiles)
	local scorchW = FireFx.scorchR * 2 * TILE
	speck("Scorch", at + Vector3.new(0, 0.03, 0), Vector3.new(scorchW, 0.04, scorchW), Color3.fromRGB(36, 28, 24), FireFx.scorchLife, "scorch", 0, 0, 0)
	for i = 0, FireFx.shards - 1 do
		local a = (i / 9) * math.pi * 2
		local d = 0.22 + (i % 3) * 0.07
		speck(
			"Burst",
			at + Vector3.new(math.cos(a) * d * TILE * 0.12, 0.2, math.sin(a) * d * TILE * 0.12),
			Vector3.new(0.28, 0.28, 0.28),
			FLAME[(i % #FLAME) + 1],
			0.22 + i * 0.012,
			"shard",
			math.cos(a) * 4,
			8 + i,
			math.sin(a) * 4
		)
	end
	for i = 0, FireFx.sparks - 1 do
		local a = (i / 14) * math.pi * 2 + 0.2
		speck(
			"Spark",
			at + Vector3.new(0, 0.4, 0),
			Vector3.new(0.12, 0.12, 0.12),
			FLAME[(i % #FLAME) + 1],
			0.3 + (i % 5) * 0.08,
			"spark",
			math.cos(a) * (6 + i % 4),
			12 + i % 6,
			math.sin(a) * (6 + i % 4)
		)
	end
	for i = 0, FireFx.smoke - 1 do
		local a = i * 1.6
		speck(
			"Smoke",
			at + Vector3.new(math.cos(a) * 0.2, 0.3, math.sin(a) * 0.2),
			Vector3.new(0.45, 0.45, 0.45),
			SMOKE,
			0.5 + i * 0.08,
			"smoke",
			math.cos(a) * 0.8,
			2.2,
			math.sin(a) * 0.8
		)
	end
end

function Effects.puff(at: Vector3)
	speck("Puff", at + Vector3.new(0, 0.04, 0), Vector3.new(0.55, 0.08, 0.18), TRAIL, 0.22, "puff", 0, 0.4, 0)
end

-- Wade rings (js/12-actors.js). Expanding cyan hoop at the feet; no extra atlas sheet.
function Effects.ring(at: Vector3)
	if #rings >= 24 then
		return
	end
	local p = table.remove(spareRings)
	if not p then
		p = mintRing()
	end
	p.Name = "WadeRing"
	p.Shape = Enum.PartType.Cylinder
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.SmoothPlastic
	p.Color = RING
	p.Transparency = 0.35
	p.Size = Vector3.new(0.06, 0.9, 0.9)
	p.CFrame = CFrame.new(at + Vector3.new(0, 0.08, 0)) * CFrame.Angles(0, 0, math.pi / 2)
	p.Parent = workspace
	table.insert(rings, { part = p, age = 0, life = 0.42 })
end

function Effects.clear()
	for _, list in { films, blobs, shots, fires } :: { { [number]: any } } do
		for _, thing in list do
			if thing.panel then
				Panels.give(thing.panel)
			end
		end
		table.clear(list)
	end
	table.clear(streams)
	for _, d in dust do
		d.part.Parent = nil
		table.insert(spareDust, d.part)
	end
	table.clear(dust)
	for _, r in rings do
		r.part.Parent = nil
		table.insert(spareRings, r.part)
	end
	table.clear(rings)
end

function Effects.madeParts(): number
	return madeDust + madeRings
end

function Effects.warm(dustN: number?, ringN: number?)
	local dNeed = (dustN or 96) - #spareDust
	for _ = 1, math.max(0, dNeed) do
		table.insert(spareDust, mintDust())
	end
	local rNeed = (ringN or 24) - #spareRings
	for _ = 1, math.max(0, rNeed) do
		table.insert(spareRings, mintRing())
	end
end

function Effects.liveParts(): number
	return #dust + #rings
end

local function pour(s: Stream, dt: number)
	local fire = Numbers.companions.spells.firebolt
	s.owed += dt * STREAM_RATE
	while s.owed >= 1 do
		s.owed -= 1
		if #blobs >= MOST then
			continue
		end
		local a = s.angle + (math.random() - 0.5) * math.rad(fire.arc) * 0.85
		local life = 0.34 + math.random() * 0.1
		local way = Vector3.new(math.cos(a), 0, math.sin(a))
		local go = way * (fire.range / life * (1.05 + math.random() * 0.25) * TILE)
		table.insert(blobs, {
			panel = Panels.take("projectile", "stream"), name = `stream{s.tier}{if math.random() < 0.3 then "a" else "b"}`,
			at = s.from + Vector3.new(0, HAND, 0) + way * 0.45 * TILE + go * math.random() * dt, go = go, age = 0, life = life,
		})
	end
end

-- `middle` is what the camera looks at: fires out of view cost nothing.
function Effects.frame(dt: number, middle: Vector3)
	clock += dt
	for id, s in streams do
		s.left -= dt
		if s.left <= 0 then
			streams[id] = nil
		else
			pour(s, dt)
		end
	end
	for id, s in shots do
		s.left -= dt
		if s.left <= 0 then
			shots[id] = nil
			Panels.give(s.panel)
		else
			s.at += s.go * dt
			Panels.show(s.panel, s.name, s.at, 0)
		end
	end
	local drag = 0.35 ^ dt
	for i = #blobs, 1, -1 do
		local b = blobs[i]
		b.age += dt
		if b.age >= b.life then
			Panels.give(b.panel)
			blobs[i] = blobs[#blobs]
			blobs[#blobs] = nil
		else
			b.at += b.go * dt
			b.go *= drag
			Panels.show(b.panel, `{b.name}_{b.age / b.life * 6 // 1}`, b.at, 0)
		end
	end
	for i = #films, 1, -1 do
		local f = films[i]
		if f.age >= f.length then
			Panels.give(f.panel)
			films[i] = films[#films]
			films[#films] = nil
		else
			Panels.show(f.panel, `{f.name}_{f.age / f.length * f.frames // 1}`, f.at, 0)
			f.age += dt
		end
	end
	for i, f in fires do
		f.left -= dt
		local seen = f.left > 0 and (f.at - middle).Magnitude < 13 * TILE
		if seen then
			local panel = f.panel or Panels.take("effect", f.name)
			f.panel = panel
			local film = FILMS[f.name]
			local frame = ((clock / film.seconds + f.start) % 1 * film.frames) // 1
			Panels.show(panel, `{f.name}_{frame}`, f.at, if f.left < 0.5 then 1 - f.left * 2 else 0)
		elseif f.panel then
			Panels.give(f.panel)
			f.panel = nil
		end
		if f.left <= 0 then
			fires[i] = nil
		end
	end
	table.clear(dustMoved)
	table.clear(dustFrames)
	for i = #dust, 1, -1 do
		local d = dust[i]
		d.age += dt
		if d.age >= d.life then
			d.part.Parent = nil
			table.insert(spareDust, d.part)
			dust[i] = dust[#dust]
			dust[#dust] = nil
		else
			local fade = 1 - d.age / d.life
			local kind = d.kind
			table.insert(dustMoved, d.part)
			table.insert(dustFrames, d.part.CFrame + Vector3.new(d.vx, d.vy, d.vz) * dt)
			d.vy -= if kind == "scorch" then 0 else 28 * dt
			d.vx *= 0.92
			d.vz *= 0.92
			if kind == "scorch" then
				d.part.Transparency = 1 - fade * 0.7
			elseif kind == "smoke" then
				d.part.Transparency = 0.4 + (1 - fade) * 0.55
				local s = 0.45 + d.age * 1.4
				d.part.Size = Vector3.new(s, s, s)
			elseif kind == "spark" then
				d.part.Transparency = 1 - fade
				local s = 0.12 * fade
				d.part.Size = Vector3.new(s, s, s)
			elseif d.part.Name == "Burst" or kind == "shard" then
				d.part.Transparency = 1 - fade * 0.75
				local s = 0.28 * fade
				d.part.Size = Vector3.new(s, s, s)
			else
				d.part.Transparency = 1 - fade * 0.75
				d.part.Size = Vector3.new(0.55 + d.age * 1.1, 0.08, 0.18 + d.age * 0.4)
			end
		end
	end
	if #dustMoved > 0 then
		workspace:BulkMoveTo(dustMoved, dustFrames, Enum.BulkMoveMode.FireCFrameChanged)
	end
	for i = #rings, 1, -1 do
		local r = rings[i]
		r.age += dt
		if r.age >= r.life then
			r.part.Parent = nil
			table.insert(spareRings, r.part)
			rings[i] = rings[#rings]
			rings[#rings] = nil
		else
			local u = r.age / r.life
			local wide = 0.9 + u * 2.4
			r.part.Size = Vector3.new(0.06, wide, wide)
			r.part.Transparency = 0.35 + u * 0.6
		end
	end
end

return Effects
