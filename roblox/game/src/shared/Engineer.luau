--!strict
-- Engineer field turret (js/44-engineer.js, ABIL.swivelGun / glyphTurret / quickBarricade).
local Field = require("./Field")

local SWIVEL = {
	cooldown = 32,
	hp = 85,
	shots = 12,
	range = 10,
	reload = 0.9,
	damage = 0.95,
	boltSpeed = 18,
	pierce = 2,
	back = 5,
}
local GLYPH = {
	cooldown = 28,
	hp = 65,
	bolts = 10,
	range = 7.5,
	reload = 1.15,
	damage = 0.55,
	boltSpeed = 15,
	pierce = 1,
	idle = 45,
	back = 4,
}
local BARRICADE = { cooldown = 16, hp = 60, time = 12, ahead = 1.6, tiles = 3 }
local WORKS = { fieldCap = 3, reach = 2.2, tap = 0.35, barricadeSpike = 10, barricadeSlow = 0.45 }

export type Gun = {
	x: number,
	y: number,
	face: number,
	hp: number,
	maxHp: number,
	shots: number,
	cd: number,
	auto: boolean,
	glyph: boolean,
	by: number, -- member id
	kind: string, -- turret | barricade
	left: number,
	idle: number,
	spikes: boolean?,
	spikeAcc: number?,
}

local Engineer = {}
Engineer.swivel = SWIVEL
Engineer.glyph = GLYPH
Engineer.barricade = BARRICADE
Engineer.works = WORKS

function Engineer.spec(auto: boolean): typeof(SWIVEL)
	return if auto then GLYPH else SWIVEL
end

function Engineer.owned(guns: { Gun }, id: number): number
	local n = 0
	for _, g in guns do
		if g.by == id then
			n += 1
		end
	end
	return n
end

function Engineer.place(guns: { Gun }, m: { id: number, x: number, y: number, face: number, subclass: string? }, auto: boolean): Gun?
	if Engineer.owned(guns, m.id) >= WORKS.fieldCap then
		return nil
	end
	local spec = Engineer.spec(auto)
	local a = m.face
	for _, turn in { 0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14 } do
		local x = m.x + math.cos(a + turn) * 1.4
		local y = m.y + math.sin(a + turn) * 1.4
		if Field.passableParty(m.x, m.y, x, y) and not Field.solid(x, y) then
			for i = #guns, 1, -1 do
				if guns[i].by == m.id then
					table.remove(guns, i)
				end
			end
			local g: Gun = {
				x = math.floor(x) + 0.5,
				y = math.floor(y) + 0.5,
				face = a,
				hp = spec.hp,
				maxHp = spec.hp,
				shots = if auto then spec.bolts else spec.shots,
				cd = 0.4,
				auto = auto,
				glyph = auto,
				by = m.id,
				kind = "turret",
				left = if auto then spec.bolts else spec.shots,
				idle = 0,
			}
			table.insert(guns, g)
			return g
		end
	end
	return nil
end

-- js/44-engineer.js fieldRoom: empty tile, same height, no fort.
function Engineer.fieldRoom(tx: number, ty: number, z: number): boolean
	if tx < 0 or ty < 0 or tx >= Field.size or ty >= Field.size then
		return false
	end
	local x, y = tx + 0.5, ty + 0.5
	if Field.solid(x, y) then
		return false
	end
	if math.abs(Field.elev(x, y) - z) >= 0.55 then
		return false
	end
	return true
end

-- js/44-engineer.js setBarricade: three tiles across the facing, timed, free (ability).
-- Carpenter: +25% hp and spikes. Cost is 0 wood — not Game.build.
function Engineer.placeBarricade(guns: { Gun }, m: { id: number, x: number, y: number, face: number, subclass: string?, z: number? }): boolean
	if Engineer.owned(guns, m.id) + BARRICADE.tiles > WORKS.fieldCap then
		return false
	end
	local a = m.face
	local eighth = math.floor(a / (math.pi / 4) + 0.5)
	local dx = math.floor(math.cos(eighth * math.pi / 4) + 0.5)
	local dy = math.floor(math.sin(eighth * math.pi / 4) + 0.5)
	local cx = math.floor(m.x + math.cos(a) * BARRICADE.ahead)
	local cy = math.floor(m.y + math.sin(a) * BARRICADE.ahead)
	local z = m.z or 0
	if not Field.los(m.x, m.y, cx + 0.5, cy + 0.5) or not Engineer.fieldRoom(cx, cy, z) then
		return false
	end
	local carpenter = m.subclass == "carpenter"
	local hp = if carpenter then math.round(BARRICADE.hp * 1.25) else BARRICADE.hp
	local n = 0
	for i = -1, 1 do
		local tx = cx - dy * i
		local ty = cy + dx * i
		local taken = false
		for _, g in guns do
			if math.floor(g.x) == tx and math.floor(g.y) == ty then
				taken = true
				break
			end
		end
		if not taken and Engineer.fieldRoom(tx, ty, z) then
			local g: Gun = {
				x = tx + 0.5,
				y = ty + 0.5,
				face = a,
				hp = hp,
				maxHp = hp,
				shots = 0,
				cd = 0,
				auto = false,
				glyph = false,
				by = m.id,
				kind = "barricade",
				left = BARRICADE.time,
				idle = 0,
				spikes = carpenter,
				spikeAcc = 0,
			}
			table.insert(guns, g)
			n += 1
		end
	end
	return n > 0
end

function Engineer.near(guns: { Gun }, m: { x: number, y: number }, id: number): Gun?
	local best: Gun? = nil
	local bd = WORKS.reach
	for _, g in guns do
		if g.by == id and g.kind == "turret" then
			local d = math.sqrt((g.x - m.x) ^ 2 + (g.y - m.y) ^ 2)
			if d < bd then
				best, bd = g, d
			end
		end
	end
	return best
end

function Engineer.pickup(guns: { Gun }, g: Gun, cd: { [string]: number })
	local spec = Engineer.spec(g.auto)
	local i = table.find(guns, g)
	if i then
		table.remove(guns, i)
	end
	cd.swivelGun = spec.back
end

return Engineer
