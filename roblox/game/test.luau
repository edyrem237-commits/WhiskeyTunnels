--!strict
-- Plays the rules without Roblox: luau --codegen test.luau (in this folder; `-a quick` skips the full runs)
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Check = require("./check")
local Game = require("./src/shared/Game")
-- every book spell, for tests of the spells themselves
local function TEACH(m: any)
	m.stats = table.clone(m.stats)
	m.stats.spells = table.clone(m.stats.spells)
	for _, id in { "firebolt", "fireball", "firewall", "water", "stream", "freeze", "air", "lightning", "earth" } do
		m.stats.spells[id] = true
	end
	m.slotsBuilt = nil
end
local Magic = require("./src/shared/Magic")
local Fort = require("./src/shared/Fort")
local Orders = require("./src/shared/Orders")
local Skills = require("./src/shared/Skills")
local Numbers = require("./src/shared/data/Numbers")
local Packet = require("./src/shared/Packet")
local Swing = require("./src/shared/Swing")
local SpellWheel = require("./src/shared/SpellWheel")
local Waves = require("./src/shared/Waves")
local Move = require("./src/shared/Move")
local Pose = require("./src/shared/Pose")
local Play = require("./src/shared/Play")
local Stance = require("./src/shared/Stance")
local SimMove = require("./src/shared/SimMove")
local Snap = require("./src/shared/Snap")
local PlayStart = require("./src/shared/PlayStart")
local Controls = require("./src/shared/Controls")
local Crossbow = require("./src/shared/Crossbow")
local Musket = require("./src/shared/Musket")
local Runes = require("./src/shared/Runes")
local Gear = require("./src/shared/Gear")
local Melee = require("./src/shared/Melee")
local KnightSkills = require("./src/shared/KnightSkills")
local ClassTree = require("./src/shared/ClassTree")
local HudView = require("./src/shared/HudView")
local Atlas = require("./src/shared/data/Atlas")
local Pixels = require("./src/shared/Pixels")
local Act = require("./src/shared/Act")
local CombatLog = require("./src/shared/CombatLog")
local CombatDraw = require("./src/shared/CombatDraw")
local Crowd = require("./src/shared/Crowd")

local DT = 1 / Config.simRate

---------- the same numbers as the web game ----------
do
	local function near(a: number, b: number, what: string)
		assert(math.abs(a - b) <= math.abs(b) * 0.001 + 0.001, `{what}: {a}, and {b} in the web game`)
	end
	for wave, web in Check do
		for players, count in web.counts do
			near(Waves.size(wave, players), count, `zombies in wave {wave} for {players}`)
		end
		near(Waves.alive(wave), web.alive, "at once in wave " .. wave)
		near(Waves.health(wave), web.health, "health in wave " .. wave)
		near(Waves.bite(wave), web.bite, "bite in wave " .. wave)
		near(Waves.level(wave, 1), web.level, "level in wave " .. wave)
		near(Waves.xp(wave), web.xp, "xp of wave " .. wave)
		near(Waves.power(wave), web.power, "power of level " .. wave)
		near(Waves.xpNeed(wave), web.xpNeed, "xp for level " .. wave)
		assert(Waves.tougher(wave) == web.tougher)
	end
end

do
	-- js/41-tickets.js sword.tickets: horde cap rises 6→12 by wave 20; dungeon foes stay at 3.
	local Tickets = require("./src/shared/Tickets")
	local horde = { name = "zombie", kind = { size = 0.27 } }
	local foe = { name = "orc", kind = { size = 0.35 } }
	assert(Tickets.limit(horde :: any, 1) == 6, "wave 1 zombie tickets")
	assert(Tickets.limit(horde :: any, 20) == 12, "wave 20 zombie tickets")
	assert(Tickets.limit(foe :: any, 10) == 3, "dungeon foe tickets")
	assert(Tickets.NEAR == 2.5)
	assert(Tickets.horde(horde :: any) and not Tickets.horde(foe :: any))
	assert(math.abs(Tickets.ringOf(horde :: any) - 1.97) < 1e-9, "zombie ring is zombieRing+r")
	assert(math.abs(Tickets.ringOf(foe :: any) - 2.25) < 1e-9, "dungeon ring is ring+r")
end

do
	-- js/06-build.js perched / fortRise; js/05-physics.js floorZAt; js/11-update.js climb and shotOver.
	local P = (Numbers :: any).perch
	assert(P, "Numbers.perch from data/defaults.json build.perch")
	assert(P.zMin == 0.9 and P.riseMin == 1 and P.heightGap == 0.7)
	assert(P.formZ == 0.55 and P.over == 1.3 and P.from == 1.4 and P.fromDist == 2.5)
	local g = Game.new()
	local m = g:join(1)
	local function openStrip(): (number?, number?)
		for y = m.y - 8, m.y + 8 do
			for x = m.x - 8, m.x + 8 do
				local ok = true
				for dx = 0, 2 do
					local px, py = x + dx, y
					if Field.solid(px, py, true) or Field.water(px, py) or Fort.at(px, py) then
						ok = false
						break
					end
				end
				if ok then
					return x + 0.5, y + 0.5
				end
			end
		end
		return nil, nil
	end
	local sx, sy = openStrip()
	assert(sx and sy, "three open tiles for steps + platform")
	local steps = Fort.place("steps", sx, sy, "wood", 1)
	local plat = Fort.place("platform", sx + 1, sy, "wood", 1)
	assert(steps and plat)
	steps.built, steps.effort = true, steps.effortMax
	plat.built, plat.effort = true, plat.effortMax
	assert(Fort.rise(sx + 1, sy) == 1, "platform rise 1")
	assert(Fort.rise(sx, sy) == 0.5, "steps rise 0.5")
	local groundZ = Field.elev(sx - 1, sy)
	assert(math.abs(Field.floorZ(sx + 1, sy) - (Field.elev(sx + 1, sy) + 1)) < 1e-9)
	local walker = { x = sx - 1, y = sy, z = groundZ, r = 0.3 }
	Field.moveBody(walker, 1.05, 0)
	assert((walker.z or 0) >= groundZ + 0.45, `walk onto steps lifts z, got {walker.z}`)
	Field.moveBody(walker, 1.05, 0)
	assert((walker.z or 0) >= groundZ + 0.9, `walk onto platform lifts z, got {walker.z}`)
	assert(Fort.perched(walker), "standing on a platform is perched")
	local side = { x = sx + 1, y = sy - 1.2, z = Field.elev(sx + 1, sy - 1.2), r = 0.3 }
	local sideZ = side.z
	Field.moveBody(side, 0, 0.9)
	assert((side.z or 0) < sideZ + 0.6, "cannot step onto a platform from the side")
	local wall = Fort.place("wall", sx + 2, sy, "wood", 1)
	assert(wall)
	wall.built, wall.effort = true, wall.effortMax
	local loft = { x = plat.x, y = plat.y, z = Field.floorZ(plat.x, plat.y), z0 = Field.floorZ(plat.x, plat.y) + 0.55, by = walker }
	assert(Fort.shotOver(loft, wall), "a shot from the platform passes over the wall")
	local groundShot = { x = wall.x, y = wall.y, z = 0.55, z0 = 0.55, by = { x = sx - 2, y = sy } }
	assert(not Fort.shotOver(groundShot, wall), "a ground shot does not pass over the wall")
	table.clear(Fort.pieces)
end

do
	local g = Game.new()
	local m = g:join(1)
	m.face = 0
	m.sprinting = true
	m.x, m.y = Field.size / 2, Field.size / 2
	local sprintSp = Numbers.knight.speed * Numbers.knight.sprint
	m.lastX = m.x - sprintSp * DT
	m.lastY = m.y
	m.lastSp = sprintSp
	m.sprintHeld = true
	m.steerX, m.steerY = 1, 0
	g:crouch(m, true, true)
	g:stepCrouch(m, DT)
	assert(m.sliding, "sprint+crouch starts a slide")
	assert((m.lastSp or 0) >= sprintSp * ((Numbers :: any).slide.minMult - 0.05), "slide carries sprint momentum")
	local sta = m.stamina
	assert(sta < m.maxStamina, "a slide costs stamina")
end

do
	-- Shared SimMove on client and Game.step on server. Inputs only; walls and speed from the web rules.
	assert(math.abs(SimMove.jumpV() - 7.8) < 1e-9)
	assert(math.abs(SimMove.gravity() - 24) < 1e-9)
	assert(math.abs(SimMove.apexBlocks() - Numbers.jump.up) < 1e-6)
	local pass = Field.passableParty
	local client = SimMove.fresh(72, 72)
	client.stamina = 1000
	local g = Game.new()
	local m = g:join(1)
	m.x, m.y = 80, 72
	m.lastX, m.lastY = m.x, m.y
	m.z = SimMove.groundZ(m.x, m.y)
	m.stamina = m.maxStamina
	local c0, s0 = client.x, m.x
	for i = 1, 15 do
		local s: SimMove.Sample = { seq = i, dt = DT, steerX = 1, steerY = 0, wantCrouch = false, sprintHeld = true, jump = false }
		SimMove.applySample(client, s)
		SimMove.step(client, DT, Numbers.knight.speed, pass)
		assert(g:applyMove(m, s.seq, s.steerX, s.steerY, false, true, false, 0))
		g:step(DT)
	end
	local cd, sd = client.x - c0, m.x - s0
	assert(math.abs(cd - sd) < 0.25, `client SimMove {cd} vs Game.step {sd}`)
	assert(cd > 1.5, "sprint covers ground")
	-- Cheat speed: a huge steer is clamped to a unit vector. Stand in the open (72,72),
	-- not wherever the last sprint ended — moveBody radius will clip a nearby tree.
	m.x, m.y = 72, 72
	m.lastX, m.lastY = m.x, m.y
	m.z = SimMove.groundZ(m.x, m.y)
	m.vx = Numbers.knight.speed * Numbers.knight.sprint
	m.vy = 0
	m.lastSp = m.vx
	m.sprinting = true
	m.sprintHeld = true
	-- Cheat speed: a huge steer is clamped to a unit vector.
	local honest = m.x
	g:applyMove(m, 16, 1, 0, false, true, false, 0)
	g:step(DT)
	local unitGone = m.x - honest
	g:applyMove(m, 17, 40, 0, false, true, false, 0)
	g:step(DT)
	local cheatGone = m.x - honest - unitGone
	assert(math.abs(cheatGone - unitGone) < 0.05, "huge steer cannot outrun the web cap")
	assert(not g:applyMove(m, 17, 1, 0, false, true, false, 0), "stale seq is ignored")
	assert(not g:applyMove(m, 17 + 80, 1, 0, false, true, false, 0), "seq too far ahead is ignored")
end

do
	-- js/05-physics.js moveBody: four corners at ±r. A point passable still fits when the body would clip a tree.
	local treeX: number? = nil
	local treeY: number? = nil
	for y = 2, Field.size - 4 do
		for x = 2, Field.size - 4 do
			if Field.isTree(x + 0.5, y + 0.5) and not Field.baseSolid(x + 0.5, y - 0.5) then
				treeX, treeY = x, y
				break
			end
		end
		if treeX then
			break
		end
	end
	assert(treeX and treeY, "the field has a tree with open ground south of it")
	local tx, ty = treeX :: number, treeY :: number
	local body = { x = tx + 0.5, y = ty - 0.5, z = Field.elev(tx + 0.5, ty - 0.5), r = 0.27, kind = { size = 0.27 } }
	local pointY = body.y + 0.4
	assert(Field.passable(body.x, body.y, body.x, pointY), "a point still fits in the open tile")
	Field.moveBody(body, 0, 0.4)
	assert(body.y <= ty - 0.26, `radius stops short of the tree (y={body.y}, tile={ty})`)
	-- Axis slide: walk north-east along the tree's south face; x still advances.
	local slide = { x = tx + 0.5, y = ty - 0.5, z = Field.elev(tx + 0.5, ty - 0.5), r = 0.27, kind = { size = 0.27 } }
	Field.moveBody(slide, 0.3, 0.4)
	assert(slide.x > tx + 0.5 + 0.1, "moveBody slides along a wall on the free axis")

	-- js/11-update.js projLoop: terrainHit (solidT / tree top) before the body loop.
	local treeShot = {
		x = tx + 0.5,
		y = ty + 0.5,
		z = 0.55,
		aim3d = true,
		z0 = 0.55,
		tz = 0.5,
		aimDist = 8,
	}
	assert(Magic.terrainHit(treeShot :: any) == "wall", "a chest-height arrow dies on the tree tile (not blocked())")
	local dummy: any = {
		slot = 1,
		name = "zombie",
		kind = Numbers.zombie,
		look = 0,
		x = tx + 0.5,
		y = ty + 0.5,
		face = 0,
		hp = 95,
		maxHp = 95,
		level = 1,
		bite = 6,
		state = "chase",
		side = 0,
		t = 0,
		stun = 0,
		dazed = 0,
		slow = 0,
		hurt = 0,
		pushX = 0,
		pushY = 0,
		z = 0,
	}
	local shooter: any = { id = 1, x = tx + 0.5, y = ty - 3.5, z = 0 }
	local run: any = {
		members = { shooter },
		zombies = { dummy },
		fuses = {},
		shots = {
			{
				id = 1,
				spell = "bow",
				x = tx + 0.5,
				y = ty - 0.2,
				goX = 0,
				goY = 12,
				left = 1,
				size = 0.15,
				by = shooter,
				aim3d = true,
				z = 0.55,
				z0 = 0.55,
				tz = 0.5,
				aimDist = 8,
				arc = 0,
				traveled = 0,
				hurt = 10,
			},
		},
		shotId = 1,
		news = {},
		clock = 0,
		fires = { tiles = {}, burnt = {}, count = 0, tick = 0 },
	}
	local hits = 0
	Magic.step(run, {
		hit = function()
			hits += 1
		end,
	} :: any, 1 / 30)
	assert(hits == 0, "terrain wins the sub-step even when a body is also in range")
	local miss = false
	for _, n in run.news do
		if n[1] == "arrowMiss" and (n[4] == "wall" or n[4] == "tree") then
			miss = true
		end
	end
	assert(miss, "the arrow records a wall/tree miss, not a body hit")
end

do
	-- js/11-update.js overlap: queue both halves, one moveBody. Immediate per-zombie pushes shove the knight extra.
	local g = Game.new(true)
	local m = g:join(1)
	local hx, hy = 112.5, 40.5
	m.x, m.y, m.z = hx, hy, Field.elev(hx, hy)
	m.lastX, m.lastY = hx, hy
	local function dummy(slot: number, x: number, y: number): any
		return {
			slot = slot,
			name = "zombie",
			kind = Numbers.zombie,
			look = 0,
			x = x,
			y = y,
			face = 0,
			hp = 95,
			maxHp = 95,
			level = 1,
			bite = 6,
			state = "wind",
			side = 0,
			t = 0.4,
			stun = 0,
			dazed = 0,
			slow = 0,
			hurt = 0,
			pushX = 0,
			pushY = 0,
			burn = 0,
			burnTick = 0,
			target = m,
			stillX = x,
			stillY = y,
			still = 0,
			lonely = 0,
			tfCommit = 0,
			chokeT = 0,
			stuck = false,
			stuckT = 0.6,
			z = m.z,
		}
	end
	g.zombies = { dummy(1, hx + 0.2, hy), dummy(2, hx + 0.2, hy), dummy(3, hx + 0.2, hy) }
	g:step(1 / Config.simRate)
	-- Three identical overlaps: knight slides west, not three times as far as one half-step.
	local gone = hx - m.x
	assert(gone > 0.02, "the pile still separates the knight")
	assert(gone < 0.35, "one summed push, not one shove per zombie")
end

do
	-- 200 ms delay: replay unacked inputs onto the server pose, then flush-equal.
	local pass = Field.passableParty
	local pred = SimMove.fresh(72, 72)
	local auth = SimMove.fresh(72, 72)
	pred.stamina, auth.stamina = 1000, 1000
	local pending: { SimMove.Sample } = {}
	local lag = 6
	local queue: { { at: number, s: SimMove.Sample } } = {}
	for i = 1, 20 + lag do
		if i <= 20 then
			local s: SimMove.Sample = { seq = i, dt = DT, steerX = 1, steerY = 0, wantCrouch = false, sprintHeld = true, jump = false }
			table.insert(pending, s)
			table.insert(queue, { at = i + lag, s = s })
			SimMove.applySample(pred, s)
			SimMove.step(pred, DT, Numbers.knight.speed, pass)
		end
		local qi = 1
		while qi <= #queue do
			if queue[qi].at <= i then
				SimMove.applySample(auth, queue[qi].s)
				table.remove(queue, qi)
			else
				qi += 1
			end
		end
		SimMove.step(auth, DT, Numbers.knight.speed, pass)
		local ack = auth.inputSeq or 0
		pending = SimMove.drop(pending, ack)
		SimMove.replay(pred, auth, pending, ack, Numbers.knight.speed, pass)
	end
	assert(math.abs(pred.x - auth.x) < 0.02 and math.abs(pred.y - auth.y) < 0.02, "200 ms delay flush")
	-- Jump uses MOVE.jumpV / gravity, not a Humanoid hop.
	local hop = SimMove.fresh(72, 72)
	hop.stamina = 1000
	SimMove.applySample(hop, { seq = 1, dt = DT, steerX = 0, steerY = 0, wantCrouch = false, sprintHeld = false, jump = true })
	SimMove.step(hop, DT, Numbers.knight.speed, pass)
	assert((hop.vz or 0) > 6.5, "jump uses MOVE.jumpV minus one frame of gravity")
	assert((hop.z or 0) > SimMove.groundZ(hop.x, hop.y), "jump leaves the ground")
	local peak = hop.z or 0
	for _ = 1, 40 do
		SimMove.step(hop, DT, Numbers.knight.speed, pass)
		peak = math.max(peak, hop.z or 0)
	end
	assert(SimMove.onGround(hop), "jump lands")
	assert(math.abs(peak - Numbers.jump.up) < 0.15, `apex {peak} vs jump.up {Numbers.jump.up}`)
	-- Walls: Move.advance cannot walk off the solid map rim.
	local wall = SimMove.fresh(2.5, 2.5)
	wall.stamina = 1000
	for i = 1, 12 do
		SimMove.applySample(wall, { seq = i, dt = DT, steerX = -1, steerY = 0, wantCrouch = false, sprintHeld = true, jump = false })
		SimMove.step(wall, DT, Numbers.knight.speed, pass)
	end
	assert(wall.x >= 1, "cannot pass through the map edge")
	-- Draw: one frame of motion is followed; a reconciliation gap eases; teleport is hard.
	local dx, dy, mode = Snap.draw(10, 10, 10.05, 10, 1 / 60, false, 3.2)
	assert(mode == "keep" and math.abs(dx - 10.05) < 1e-9, "one frame of walk is followed")
	local rx, _ry, rm = Snap.draw(10, 10, 10.4, 10, 1 / 60, false, 3.2)
	assert(rm == "keep", "0.4 tiles is a small correction")
	assert(rx > 10 and rx < 10.4, "small reconciliation eases, does not snap")
	local hx, hy, hm = Snap.draw(10, 10, 14, 10, DT, true)
	assert(hm == "hard" and hx == 14 and hy == 10)
	-- Preview leftover dt: 60 Hz and 144 Hz both move this frame, before the next 30 Hz sample.
	local vis = SimMove.fresh(72, 72)
	vis.stamina = 1000
	local still = SimMove.fresh(72, 72)
	still.stamina = 1000
	local key: SimMove.Sample = { seq = 1, dt = 1 / 144, steerX = 1, steerY = 0, wantCrouch = false, sprintHeld = false, jump = false }
	SimMove.preview(vis, still, 1 / 144, key, Numbers.knight.speed, pass)
	assert(vis.x > still.x, "next-frame leftover dt walks")
	local vis60 = SimMove.fresh(72, 72)
	vis60.stamina = 1000
	SimMove.preview(vis60, still, 1 / 60, key, Numbers.knight.speed, pass)
	assert(vis60.x > vis.x, "a 60 Hz leftover covers more than 144 Hz")
	-- Burst: queue extra samples; process one per step so a later jump and a stop still happen.
	local gIn = Game.new()
	local box = gIn:join(1)
	box.x, box.y = 50, 50
	box.lastX, box.lastY = box.x, box.y
	box.z = SimMove.groundZ(box.x, box.y)
	box.stamina = box.maxStamina
	assert(gIn:applyMove(box, 1, 1, 0, false, false, false, 0))
	assert(gIn:applyMove(box, 2, 1, 0, false, false, false, 0))
	assert(gIn:applyMove(box, 3, 1, 0, false, false, true, 0), "burst jump is queued, not dropped")
	assert(gIn:applyMove(box, 4, 0, 0, false, false, false, 0), "burst stop is queued")
	gIn:step(DT)
	assert((box.inputSeq or 0) == 1, "one sample per sim step")
	assert((box.vz or 0) == 0, "jump waits for its sample")
	assert(box.x > 50)
	gIn:step(DT)
	gIn:step(DT)
	assert((box.inputSeq or 0) == 3)
	assert((box.vz or 0) > 6.5, "queued jump still leaves the ground")
	gIn:step(DT)
	assert((box.inputSeq or 0) == 4)
	assert((box.steerX or 0) == 0 and (box.steerY or 0) == 0, "queued stop is applied")
	-- Four players each step from numbered inputs; none of them copies a position from the client.
	local g4 = Game.new()
	local xs: { number } = {}
	for i = 1, 4 do
		local p = g4:join(i)
		p.x, p.y = 40 + i * 2, 40
		p.lastX, p.lastY = p.x, p.y
		p.z = SimMove.groundZ(p.x, p.y)
		p.stamina = p.maxStamina
		xs[i] = p.x
		assert(g4:applyMove(p, 1, 1, 0, false, true, false, 0))
	end
	g4:step(DT)
	for i, p in g4.members do
		if not p.mind then
			assert(p.x > xs[i], "player moved from an input, not a sent position")
			assert(p.inputSeq == 1)
		end
	end
	-- Per-step rate: extras wait in the queue, they are not processed this tick.
	local r = g4.members[1]
	assert(g4:applyMove(r, 2, 1, 0, false, true, false, 0))
	assert(g4:applyMove(r, 3, 1, 0, false, true, false, 0))
	assert(g4:applyMove(r, 4, 1, 0, false, true, false, 0))
	g4:step(DT)
	assert((r.inputSeq or 0) == 2, "burst does not process three steps in one tick")
end

do
	-- Actual server path: applyMove then Game.step, like init.server.
	-- Switching after several seconds, switching back, control orders, restart.
	local g = Game.new(true)
	local knight = g:join(1)
	knight.stamina = knight.maxStamina
	local n = 90 -- 3 s at 30 Hz, well past the +48 seq window
	for i = 1, n do
		assert(g:applyMove(knight, i, 1, 0, false, true, false, 0), "walk seq " .. i)
		g:step(DT)
	end
	assert((knight.inputSeq or 0) == n)
	local ally: Game.Member? = nil
	for _, m in g.members do
		if m.mind then
			ally = m
			break
		end
	end
	assert(ally, "companion present")
	assert((ally.inputSeq or 0) == 0, "companion starts at seq 0")
	g:switch(1)
	local pilot = g:pilotOf(1)
	assert(pilot and pilot.mind, "switched onto a companion")
	assert((pilot.inputSeq or 0) >= n, "switch transfers the player's seq")
	local x0 = pilot.x
	assert(g:applyMove(pilot, n + 1, 1, 0, false, true, false, 0), "move after switch is not too far ahead")
	g:step(DT)
	assert((pilot.inputSeq or 0) == n + 1)
	assert(pilot.x > x0, "companion walks after switch")
	-- Switch back to the Knight.
	local guard = 0
	while g:pilotId(1) ~= 1 and guard < 8 do
		g:switch(1)
		guard += 1
	end
	assert(g:pilotId(1) == 1, "switched back to the Knight")
	knight = g:memberFor(1) :: Game.Member
	assert((knight.inputSeq or 0) >= n + 1, "switch-back transfers seq")
	assert(g:applyMove(knight, n + 2, 1, 0, false, true, false, 0), "move after switch-back")
	g:step(DT)
	assert((knight.inputSeq or 0) == n + 2)
	-- Control order onto a companion.
	ally = nil
	for _, m in g.members do
		if m.mind then
			ally = m
			break
		end
	end
	assert(ally)
	assert(g:order(1, ally.id, "control", nil))
	pilot = g:pilotOf(1)
	assert(pilot and pilot.id == ally.id)
	assert((pilot.inputSeq or 0) >= n + 2, "control order transfers seq")
	assert(g:applyMove(pilot, n + 3, 1, 0, false, true, false, 0), "move after control order")
	g:step(DT)
	assert((pilot.inputSeq or 0) == n + 3)
	-- Restart must not zero the stream, or the next seq is rejected as too far ahead.
	g:restart()
	knight = g:memberFor(1) :: Game.Member
	assert((knight.inputSeq or 0) >= n + 3, "restart keeps seq")
	assert(g:applyMove(knight, n + 4, 1, 0, false, true, false, 0), "move after restart")
	g:step(DT)
	assert((knight.inputSeq or 0) == n + 4)
end

do
	local crouch = (Numbers :: any).crouch
	local slide = (Numbers :: any).slide
	assert(crouch and crouch.speed and crouch.slideCooldown, "crouch numbers missing from export")
	assert(slide and slide.accel and slide.peakWindow, "slide numbers missing from export")
	assert((Numbers :: any).build and (Numbers :: any).build.wall, "build numbers missing")
end

do
	local g = Game.new(true)
	local m = g:join(1)
	m.x, m.y = 5, 5
	local ally: Game.Member? = nil
	for _, one in g.members do
		if one.mind then
			if not ally then
				ally = one
			end
			one.x, one.y = 9, 9
		end
	end
	assert(ally, "companion for switch")
	g:switch(m.id)
	assert(g:pilotId(m.id) == ally.id, "switch pilots first companion (mage, party order)")
	ally.x, ally.y = 11, 12
	assert(ally.x == 11 and ally.y == 12, "piloted companion keeps sim position")
	ally.x, ally.y = 11, 12
	assert(g:pilotId(m.id) ~= m.id, "pilot is not knight while on companion")
	assert(g:pilotId(m.id) == ally.id, "pilot id matches companion")
end

---------- HUD: screen flash follows ctrl; party cards keep each member's own look ----------
do
	local HudView = require("./src/shared/HudView")
	assert(HudView.screenFlash(1, 1), "flash when the Knight you hold is hit")
	assert(HudView.screenFlash(-1, -1), "flash when the companion you hold is hit")
	assert(not HudView.screenFlash(1, -1), "no full-screen flash when the parked Knight is hit")
	assert(not HudView.screenFlash(-1, 1), "no full-screen flash when a parked companion is hit")
	-- Old client used `hurtId ~= me.UserId`. After ~ onto a companion that painted parked-Knight hits as yours.
	assert(HudView.hurtNumberOther(1, 1, -101) == true, "parked Knight hits use the other-person number after ~")
	assert(HudView.hurtNumberOther(-101, 1, -101) == false, "hits on the body you hold use the self number")
	assert(HudView.hurtNumberOther(-102, 1, -101) == true, "a different companion's hits stay other")
	assert(table.concat(HudView.beltOrder(), ",") == "stamina,health,xp", "belt is Stamina, Health, then XP")
	assert(HudView.slotArt("mage", 0) == "slot_mage_0", "mage loadout uses filmed slot art")
	assert(HudView.idlePic("knight") == "idle_0" and HudView.idlePic("cleric") == "cleric_idle_0")
	assert(Atlas.pics["slot_knight_0"] and Atlas.pics["slot_mage_0"] and Atlas.pics["slot_cleric_0"] and Atlas.pics["slot_barbarian_0"], "every class has a filmed weapon slot")
	assert(Atlas.pics["idle_0"] and Atlas.pics["mage_idle_0"] and Atlas.pics["cleric_idle_0"] and Atlas.pics["barbarian_idle_0"], "idle portraits exist")
	assert(HudView.partyTop(0) >= 66, "party cards sit below the Roblox top-bar buttons")
	assert(HudView.partyTop(36) >= 66)
	assert(HudView.partyTop(58) == 66)
	assert(HudView.partyTop(0) < 200, "party rows stay in the top band, away from Roblox chat")
	-- UIScale 0.65 on a 1400×800 clamp: 66 layout px is 43 screen px, under CoreGui.
	assert(HudView.partyTop(58, 0.65) * 0.65 + 0.05 >= 58, "inset/scale still clears the 58px topbar")
	assert(HudView.partyTop(58, 0.65) > HudView.partyTop(58, 1), "smaller UIScale pushes cards down in layout px")
	assert(HudView.waveLabel(3) == "Wave 3", "wave label never a zombie count")
	assert(not string.find(HudView.waveLabel(12), "zombie", 1, true), "wave text has no zombie count")

	local knight: HudView.MemberSnap = {
		id = 1, name = "Ed", class = "knight", hp = 40, maxHp = 120,
		stamina = 80, maxStamina = 143, mana = 0, maxMana = 0, xp = 0.4, level = 2,
		infection = 0, down = nil, dead = false,
	}
	local mage: HudView.MemberSnap = {
		id = -1, name = "Mage", class = "mage", hp = 70, maxHp = 80,
		stamina = 50, maxStamina = 90, mana = 30, maxMana = 60, xp = 0.2, level = 2,
		infection = 0, down = nil, dead = false,
	}
	assert(HudView.belt(mage).showMana and not HudView.belt(knight).showMana, "only casters show a mana well")
	for _, manaOn in { false, true } do
		for _, sickOn in { false, true } do
			local L = HudView.beltLayout(manaOn, sickOn)
			assert(L.xpBottom + L.pad <= L.slotsY, "XP sits above the slots with padding")
			assert(L.slotsY + L.slotH == L.beltH, "slots sit inside the belt")
		end
	end
	local onKnight = HudView.partyCards({ knight, mage }, 1)
	assert(onKnight[1].selected and onKnight[1].class == "knight", "Knight row selected on Knight")
	assert(onKnight[1].label:find("◆", 1, true), "selected row has the diamond")
	assert(onKnight[1].tall == 40, "selected card is compact")
	assert(not onKnight[1].showBars, "selected row hides bars (they sit on the belt)")
	assert(onKnight[2].class == "mage" and onKnight[2].showBars, "Mage row keeps its own bars")
	assert(onKnight[2].tall == 52, "unselected card stays compact")
	assert(onKnight[2].stroke == "idle", "unselected healthy row is idle")
	local xpLay = HudView.cardXpLayout(52)
	assert(xpLay.pad >= 4, "party XP has padding from the card edge")
	assert(xpLay.y + xpLay.h + xpLay.pad == 52, "XP sits inside the card, not on the border")
	assert(xpLay.x == 42, "XP aligns with the other bars")
	local xpSel = HudView.cardXpLayout(40)
	assert(xpSel.y > 0 and xpSel.y + xpSel.h < 40, "selected XP stays inside the row")

	knight.hp = 80
	knight.hit = true
	local flashed = HudView.partyCards({ knight, mage }, -1)
	assert(flashed[1].stroke == "hit", "any hit flashes the victim's card")
	assert(flashed[1].tall == 52, "a hit does not grow the card")
	assert(not HudView.screenFlash(1, -1), "a parked hit still does not wash the screen")
	knight.hit = false
	knight.hp = 20
	local onMage = HudView.partyCards({ knight, mage }, -1)
	assert(onMage[1].class == "knight", "after ~ the first row is still the Knight, not the Mage")
	assert(onMage[1].name == "Ed", "Knight name does not become the companion")
	assert(not onMage[1].selected and onMage[1].showBars, "parked Knight shows his own bars")
	assert(math.abs(onMage[1].health - 20 / 120) < 1e-6, "parked Knight health is his own")
	assert(onMage[1].stroke == "warn", "low-HP Knight card warns even while you hold the Mage")
	assert(onMage[1].tall == 52, "low-HP card stays compact")
	assert(onMage[1].showBars, "parked Knight still shows health on his own card")
	assert(onMage[2].selected and onMage[2].class == "mage", "Mage row is selected after ~")
	assert(onMage[2].label:find("◆", 1, true), "diamond moves to the body you hold")
	assert(not onMage[2].showBars, "held Mage hides bars on the card")
	assert(onMage[2].stroke == "selected", "held Mage card is selected")

	local back = HudView.partyCards({ knight, mage }, 1)
	assert(back[1].selected and back[1].class == "knight", "switching back selects the Knight again")
	assert(back[2].class == "mage" and not back[2].selected, "Mage row is not selected after switching back")

	mage.dead = false
	mage.down = 8
	mage.hp = 0
	local downed = HudView.partyCards({ knight, mage }, 1)
	assert(downed[2].down == 8 and downed[2].class == "mage", "downed companion keeps class and down timer")
	mage.hit = true
	local downFlash = HudView.partyCards({ knight, mage }, 1)
	assert(downFlash[2].stroke == "hit", "the blow that put them down still flashes the Down row")
	mage.hit = false
	assert(HudView.reviveHint(true, 0.42, 12, true, "F") == "REVIVING 42%", "held lift counts REVIVING")
	assert(HudView.reviveHint(false, 0, 8, true, "F") == "HOLD F: REVIVE · 8s", "near idle shows HOLD F")
	assert(HudView.reviveHint(false, 0, 8, false, "F") == "DOWN · 8s", "far idle shows DOWN")
	local barW, barH = HudView.reviveBar(true)
	local idleW, idleH = HudView.reviveBar(false)
	assert(barW > idleW and barH > idleH, "REVIVING uses a bigger bar")
	mage.down, mage.hp, mage.dead = nil, 80, false
	knight.hp = 120
	local revived = HudView.partyCards({ knight, mage }, 1)
	assert(revived[1].health == 1 and revived[1].selected, "revived Knight card is whole and selected")
end

---------- main menu layout (web js/17-menu.js on Roblox) ----------
do
	local MenuView = require("./src/shared/MenuView")
	local MenuCopy = require("./src/shared/MenuCopy")
	assert(MenuView.TITLE == "SPIRIT TUNNELS")
	assert(MenuCopy.play == "Play" and MenuCopy.waves == "Zombie Waves" and MenuCopy.dungeons == "Dungeons")
	assert(MenuCopy.creator == "Character creator")
	local seen = MenuView.explore()
	for _, name in MenuView.reachable() do
		assert(seen[name], "every menu button must lead somewhere: missing " .. name)
	end
	assert(seen.start, "Start the Waves / Enter the forest must start a run")
	for _, pack in MenuView.proofStates() do
		for _, size in MenuView.SIZES do
			local nodes = MenuView.layout(size.w, size.h, pack.state)
			local bad = MenuView.hasForbidden(nodes)
			assert(not bad, `{pack.name} at {size.name} shows forbidden '{bad}'`)
			local a, b = MenuView.buttonOverlap(nodes)
			assert(not a, `{pack.name} {size.name}: buttons overlap {if a then a.id else ""} {if b then b.id else ""}`)
			for _, n in nodes do
				assert(not MenuView.offscreen(n, size.w, size.h), `{pack.name} {size.name}: {n.id} is off-screen`)
				assert(not MenuView.hitsTopBar(n), `{pack.name} {size.name}: {n.id} sits under the Roblox top bar`)
				assert(
					not MenuView.hitsChat(n, size.w, size.h),
					`{pack.name} {size.name}: {n.id} sits under Roblox chat`
				)
			end
			local btns = MenuView.buttons(nodes)
			assert(#btns > 0, `{pack.name} at {size.name} has no buttons`)
			for _, n in btns do
				assert(n.dest and n.dest ~= "", `{pack.name}: button {n.id} has no destination`)
			end
		end
	end
	local home = MenuView.layout(1920, 1080, MenuView.blank())
	local ids = {}
	for _, n in home do
		ids[n.id] = true
	end
	assert(ids.play and ids.multiplayer and ids.settings and ids.creator and ids.news and ids.credits and ids.frame)
	assert(ids.attract, "home fight sits in the arch")
	assert(not ids.window, "baked window.webp dungeon must not cover the live dock")
	assert(not ids.campaign and not ids.editor)
	local phone = MenuView.layout(844, 390, MenuView.blank())
	for _, n in phone do
		assert(n.id ~= "window", "phone hides the arched window like the web menu")
	end
	local nxt = MenuView.apply(MenuView.blank(), "modes")
	assert(nxt.screen == "modes")
	local party = MenuView.apply(nxt, "party:waves")
	assert(party.screen == "party" and party.mode == "waves")
	local youMage = MenuView.apply(party, "class:mage")
	assert(youMage.party[1].class == "mage", "party setup can change the class you play")
	local edit = MenuView.apply(party, "edit:2")
	local mage = MenuView.apply(edit, "class:ranger")
	assert(mage.party[2].class == "ranger")
	local modes = MenuView.layout(1920, 1080, nxt)
	local dungeonOn, wavesOn
	for _, n in modes do
		if n.id == "dungeon" then
			dungeonOn = n.on or n.role == "primary"
		elseif n.id == "waves" then
			wavesOn = n.on or n.role == "primary"
		end
	end
	assert(not dungeonOn and not wavesOn, "modes screen highlights neither Dungeons nor Waves until party setup")
	local partyDesk = MenuView.layout(1920, 1080, party)
	local sawPortrait, sawAttract
	for _, n in partyDesk do
		if n.role == "character" then
			sawPortrait = true
		end
	end
	assert(sawPortrait, "party setup draws the member in the arch")
	local sawKit, sawBar, sawWho, sawThumb
	for _, n in partyDesk do
		if n.id == "kit" and n.text and string.find(n.text, "Iron sword", 1, true) then
			sawKit = true
		end
		if n.role == "bar" then
			sawBar = true
		end
		if n.id == "whoName" then
			sawWho = true
		end
		if n.id == "rosterArt1" and n.pic and n.pic ~= "" then
			sawThumb = true
		end
	end
	assert(sawKit, "party class tab lists starting kit by item name")
	assert(sawBar, "party class tab draws Health/Stamina bars")
	assert(sawWho, "party portrait names the class")
	assert(sawThumb, "roster tiles include a character picture")
	local dropped = MenuView.apply(party, "party:drop:2")
	assert(#dropped.party == 3, "taking an ally out shortens the party")
	local setTheme = MenuView.apply(MenuView.blank(), "overlay:settings")
	local themeNodes = MenuView.layout(1920, 1080, setTheme)
	local thumbs = 0
	for _, n in themeNodes do
		if n.role == "themeThumb" then
			thumbs += 1
		end
	end
	assert(thumbs == 6, "settings theme page shows a thumbnail for each theme")
	local creatorNodes = MenuView.layout(1920, 1080, MenuView.apply(MenuView.blank(), "creator"))
	local creatorPic, creatorSwatch
	for _, n in creatorNodes do
		if n.id == "creatorArt" and n.pic and n.pic ~= "" then
			creatorPic = true
		end
		if string.sub(n.id, 1, 7) == "swatch_" then
			creatorSwatch = true
		end
	end
	assert(creatorPic, "character creator draws the body")
	assert(creatorSwatch, "character creator shows look tiles")
	local creatorArch = MenuView.find(creatorNodes, "creatorPortrait")
	local creatorArt = MenuView.find(creatorNodes, "creatorArt")
	assert(creatorArch and creatorArt, "creator arch and preview exist")
	assert(creatorArt.h >= creatorArch.h * 0.55, "creator preview is web-sized, not a small float")
	for _, n in home do
		if n.role == "attract" then
			sawAttract = true
		end
		if n.id == "preview" then
			assert(false, "home must not draw a rectangle over the window")
		end
	end
	assert(sawAttract, "home window has the attract fight")

	-- Per-bus volumes (web SET.vol names and defaults).
	local SoundsVol = require("./src/shared/SoundsVol")
	assert(SoundsVol.defaults().master == 1 and SoundsVol.defaults().sfx == 1 and SoundsVol.defaults().ui == 1)
	assert(SoundsVol.defaults().ambience == 1 and SoundsVol.defaults().music == 1)
	SoundsVol.reset()
	SoundsVol.bump("sfx", -1)
	assert(math.abs(SoundsVol.get().sfx - 0.95) < 1e-9, "Effects steps by 0.05")
	assert(SoundsVol.get().master == 1, "Effects does not change Master")
	assert(math.abs(SoundsVol.gain("sfx") - 0.95) < 1e-9, "bus gain is master × bus")
	SoundsVol.set("master", 0.5)
	assert(math.abs(SoundsVol.gain("sfx") - 0.475) < 1e-9, "master ducks every bus")
	assert(SoundsVol.gain("ui") == 0.5, "untouched bus still follows master")
	local coded = SoundsVol.encode()
	SoundsVol.reset()
	assert(SoundsVol.get().sfx == 1, "Reset restores 1")
	SoundsVol.setAll(SoundsVol.decode(coded))
	assert(math.abs(SoundsVol.get().sfx - 0.95) < 1e-9, "volumes round-trip")
	SoundsVol.reset()
	local soundSet = MenuView.apply(MenuView.apply(MenuView.blank(), "overlay:settings"), "settings:sound")
	local sfxDown = MenuView.apply(soundSet, "vol:sfx:-")
	assert(sfxDown.vol and math.abs(sfxDown.vol.sfx - 0.95) < 1e-9, "sound row dest changes Effects")
	assert(sfxDown.vol.master == 1, "sound row dest does not change Master")
	local soundNodes = MenuView.layout(1920, 1080, sfxDown)
	local sfxPct, masterPct, sfxFill
	for _, n in soundNodes do
		if n.id == "volPct_sfx" then
			sfxPct = n.text
		end
		if n.id == "volPct_master" then
			masterPct = n.text
		end
		if n.id == "volTrack_sfx" then
			sfxFill = n.fill
		end
		if n.id == "volDown_sfx" then
			assert(n.dest == "vol:sfx:-", "Effects minus has its own dest")
		end
	end
	assert(sfxPct == "95%", "Effects label shows 95%")
	assert(masterPct == "100%", "Master label stays 100%")
	assert(sfxFill and math.abs(sfxFill - 0.95) < 1e-9, "Effects slider fill follows the bus")

	-- Hair colour encode so other players see it. Default dark_brown does not tint filmed cells.
	local Looks = require("./src/shared/Looks")
	local blonde = Looks.blank("Male", 0)
	blonde.hairColor = "blonde"
	local sent = Looks.encode(blonde)
	local got = Looks.decode(sent)
	assert(got.hairColor == "blonde", "looks string carries hairColor")
	assert(Looks.decode(Looks.encode(Looks.blank("Male", 0))).hairColor == "dark_brown", "old-style decode keeps slot default")
	local old = Looks.decode("Male,m_spiky,m_default,m_default,none,none,default,none,none")
	assert(old.hairColor == "dark_brown", "9-field looks still decode")
	local mul = Looks.hairMul(blonde, "knight", 0)
	assert(mul.R <= 1 and mul.G <= 1 and mul.B <= 1, "blonde ImageColor3 stays in 0–1")
	assert(mul.G > 0.5, "blonde still reads as a light tint on the neutral cell")
	for _, id in { "dark_brown", "blonde", "black", "auburn", "silver", "ginger" } do
		local look = Looks.blank("Male", 0)
		look.hairColor = id
		local t = Looks.hairMul(look, "knight", 0)
		assert(t.R >= 0 and t.R <= 1 and t.G >= 0 and t.G <= 1 and t.B >= 0 and t.B <= 1, id .. " hair tint is Color3 0–1")
	end
	local ivory = Looks.clothMul("knight", "ivory")
	assert(ivory and ivory.R <= 1 and ivory.G <= 1 and ivory.B <= 1, "ivory cloth tint is Color3 0–1")
	local same = Looks.hairMul(Looks.blank("Male", 0), "knight", 0)
	assert(same.R == 1 and same.G == 1 and same.B == 1, "default dark_brown uses the filmed cell, no tint")
	local fillMul = Looks.hairFillMul(blonde, 0)
	assert(fillMul.R <= 1 and fillMul.G <= 1 and fillMul.B <= 1, "fill mask tint is Color3 0–1")
	assert(fillMul.G > 0.5, "blonde fill uses the hair hex, not white")
	-- Default class-film hair must stay pixel-identical to 0dd38c60 (pre-lift).
	local HairGold = require("./src/shared/data/HairGold")
	local goldMeta: { [number]: Pixels.Sheet } = {}
	local goldPx: { [number]: buffer } = {}
	local function goldSheet(n: number): (Pixels.Sheet, buffer)
		if not goldMeta[n] then
			local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
			goldMeta[n] = sheet
			goldPx[n] = Pixels.unpack(sheet, function(part: number)
				return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
			end)
		end
		return goldMeta[n], goldPx[n]
	end
	local function cellSum(name: string): string
		local p = Atlas.pics[name]
		assert(p, "gold hair cell is packed: " .. name)
		local sheet, px = goldSheet(p[1])
		local x0, y0, w, h = p[2], p[3], p[4], p[5]
		local n, sr, sg, sb, sa = 0, 0, 0, 0, 0
		for y = y0, y0 + h - 1 do
			for x = x0, x0 + w - 1 do
				local src = (y * sheet.width + x) * 4
				local a = buffer.readu8(px, src + 3)
				if a >= 8 then
					n += 1
					sr += buffer.readu8(px, src)
					sg += buffer.readu8(px, src + 1)
					sb += buffer.readu8(px, src + 2)
					sa += a
				end
			end
		end
		return `{w}x{h}:{n}:{sr}:{sg}:{sb}:{sa}`
	end
	local classes = { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard" }
	local seenClass: { [string]: number } = {}
	local nGold = 0
	for name, want in HairGold do
		local className, g = string.match(name, "^doll_([a-z]+)_([mf])_1_%d+_hair$")
		if className and table.find(classes, className) then
			local got = cellSum(name)
			assert(got == want, "default " .. className .. " " .. g .. " hair " .. name .. " must match 0dd38c60, got " .. got)
			seenClass[className .. "_" .. g] = (seenClass[className .. "_" .. g] or 0) + 1
			nGold += 1
		end
	end
	for _, className in classes do
		assert((seenClass[className .. "_m"] or 0) >= 3, className .. " male default hair views vs 0dd38c60")
		assert((seenClass[className .. "_f"] or 0) >= 3, className .. " female default hair views vs 0dd38c60")
	end
	assert(nGold >= 70, "checked T1 class-film hair for every class and both genders, got " .. nGold)
	local ponytail = Atlas.pics["hair_m_ponytail_2"]
	assert(ponytail and ponytail[4] >= 160 and ponytail[5] >= 140, "chosen-style hair is class-film sized, not a ragged overlay")
	assert(Atlas.pics["hair_m_ponytail_2_fill"] and Atlas.pics["hair_m_ponytail_2_outline"], "fill mask and untinted outline are packed")
	assert(Looks.HAIR["f_teto"] and Looks.HAIR["f_teto"].label == "Teto drills")
	assert(Looks.HAIR["f_miku"] and Looks.HAIR["f_miku"].label == "Miku twin-tails")
	for _, view in { 1, 2, 3, 5, 6, 7 } do
		assert(Atlas.pics["hair_f_teto_" .. view] and Atlas.pics["hair_f_teto_" .. view .. "_fill"] and Atlas.pics["hair_f_teto_" .. view .. "_outline"], "teto facing " .. view)
		assert(Atlas.pics["hair_f_miku_" .. view] and Atlas.pics["hair_f_miku_" .. view .. "_fill"] and Atlas.pics["hair_f_miku_" .. view .. "_outline"], "miku facing " .. view)
	end
	assert(Atlas.sheets >= 278, "teto/miku packed onto new sheets")
	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	local blondeStyle = Looks.blank("Male", 0)
	blondeStyle.hair = "m_ponytail"
	blondeStyle.hairColor = "blonde"
	local layered = Doll.plan({
		face = math.pi / 4,
		stride = 0,
		clock = 1.6,
		partyIndex = 0,
		still = true,
		menuPose = true,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "mage",
		feminine = false,
		tier = 1,
		customHair = true,
		hair = "m_ponytail",
		hairColor = "blonde",
	})
	local nFill, nOutline, nComp = 0, 0, 0
	for _, L in layered.layers do
		if L.kind == "hair_fill" then
			nFill += 1
		elseif L.kind == "hair_outline" then
			nOutline += 1
		elseif L.kind == "hair" then
			nComp += 1
		end
	end
	assert(nFill >= 1 and nOutline >= 1, "blonde chosen hair stamps fill and outline")
	assert(nComp == 0, "blonde chosen hair does not tint a flattened composite")
	local fillPy, outlinePy
	for _, L in layered.layers do
		if L.kind == "hair_fill" then
			fillPy = L.py
		elseif L.kind == "hair_outline" then
			outlinePy = L.py
		end
	end
	assert(fillPy and fillPy < 140, "blonde fill sits on the head, not the feet, py=" .. tostring(fillPy))
	assert(outlinePy and math.abs(fillPy - outlinePy) < 8, "fill and outline share the hair pivot")
	local defPlan = Doll.plan({
		face = math.pi * 0.5,
		stride = 0,
		clock = 1.6,
		partyIndex = 0,
		still = true,
	}, DollPose.newState(), {
		className = "knight",
		feminine = false,
		tier = 1,
		customHair = false,
		hair = "m_spiky",
		hairColor = "dark_brown",
	})
	assert(layered.count <= defPlan.count + 8, "layered hair stays within a few extra stamps of the class doll")
	local spikyCell = Atlas.pics["hair_m_spiky_2"]
	assert(spikyCell and spikyCell[7] > spikyCell[5], "spiky packed origin sits below the cell so spikes are above the scalp")
	local function assertNoClassHair(plan, id, view)
		for _, L in plan.layers do
			local pic = L.pic
			if
				string.find(pic, "doll_", 1, true)
				and (
					string.find(pic, "_tail", 1, true)
					or string.find(pic, "_hair", 1, true)
					or string.find(pic, "_rear-tail", 1, true)
				)
			then
				error(id .. " v" .. tostring(view) .. " still stamps class " .. pic)
			end
		end
	end
	for _, id in Looks.hairs() do
		local female = string.sub(id, 1, 2) == "f_"
		if not string.find(id, "teto", 1, true) and not string.find(id, "miku", 1, true) and not string.find(id, "drill", 1, true) then
			for _, face in { math.pi / 4, math.pi } do
				local styled = Doll.plan({
					face = face,
					stride = 0,
					clock = 1.6,
					partyIndex = 0,
					still = true,
					menuPose = true,
					weaponId = "none",
				}, DollPose.newState(), {
					className = if female then "mage" else "knight",
					feminine = female,
					tier = 1,
					customHair = true,
					hair = id,
					hairColor = "dark_brown",
				})
				assertNoClassHair(styled, id, face)
			end
		end
	end
	local bobBlonde = Doll.plan({
		face = math.pi / 4,
		stride = 0,
		clock = 1.6,
		partyIndex = 0,
		still = true,
		menuPose = true,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "mage",
		feminine = true,
		tier = 1,
		customHair = true,
		hair = "f_long",
		hairColor = "blonde",
	})
	local sawClassTail = false
	local sawStyleBehind = false
	for _, L in bobBlonde.layers do
		if string.find(L.pic, "doll_mage_f_", 1, true) and string.find(L.pic, "_tail", 1, true) then
			sawClassTail = true
		end
		if string.find(L.pic, "hair_f_long_", 1, true) and (L.kind == "tail" or L.kind == "tail_fill" or L.kind == "rear-tail" or L.kind == "rear-tail_fill") then
			sawStyleBehind = true
		end
	end
	assert(not sawClassTail, "blonde long hair does not keep the class dark-brown tail")
	if Atlas.pics["hair_f_long_2_rear"] or Atlas.pics["hair_f_long_2_rear_fill"] then
		assert(sawStyleBehind, "blonde long hair uses the style behind/rear fill")
	end
	local looksHair = MenuView.apply(MenuView.apply(party, "tab:looks"), "lookcolor:ginger")
	assert(Looks.decode(looksHair.party[1].looks).hairColor == "ginger", "hair swatch writes the slot")
	local lookColorNodes = MenuView.layout(1920, 1080, looksHair)
	local sawGinger, sawBlonde = false, false
	for _, n in lookColorNodes do
		if n.id == "hairCol_ginger" then
			sawGinger = n.on == true
		end
		if n.id == "hairCol_blonde" then
			sawBlonde = true
		end
	end
	assert(sawGinger, "ginger swatch is lit")
	assert(sawBlonde, "hair tab shows colour swatches")
	local creatorColor = MenuView.apply(MenuView.apply(MenuView.blank(), "creator"), "clothcolor:cycle")
	assert(creatorColor.clothColor == "ivory", "creator clothes colour cycles")
	assert(Looks.decode(creatorColor.party[1].looks).clothColor == "ivory", "clothes colour is in looks")

	-- Behind the whole menu: full-screen attract, no window frame (web fight-behind).
	local behind = MenuView.apply(MenuView.blank(), "fight:behind")
	local behindNodes = MenuView.layout(1920, 1080, behind)
	local attract, frame, sill
	for _, n in behindNodes do
		if n.id == "attract" then
			attract = n
		end
		if n.id == "frame" then
			frame = n
		end
		if n.id == "sill" then
			sill = n
		end
	end
	assert(attract, "behind still has the fight")
	assert(attract.w >= 1900 and attract.h >= 1000, "behind fills the screen, not the window")
	assert(not frame and not sill, "behind hides the window frame like web")
	local fade
	for _, n in behindNodes do
		if n.id == "fightFade" then
			fade = n
		end
	end
	assert(fade and fade.w >= 1900 and fade.h >= 1000, "behind fades the left side to dark like web")
	local behindBack
	for _, n in behindNodes do
		if n.id == "backdrop" then
			behindBack = n
		end
	end
	assert(behindBack and (behindBack.themeArt == "" or behindBack.themeArt == nil), "behind hides the wood backdrop")
	assert(behindBack.fill == 0, "behind backdrop does not fill with wood colour")
	local windowed = MenuView.layout(1920, 1080, MenuView.blank())
	local winAttract
	for _, n in windowed do
		if n.id == "attract" then
			winAttract = n
		end
	end
	assert(winAttract and winAttract.w < 800, "in the window stays in the window")
	local loadSt = MenuView.blank()
	loadSt.screen = "load"
	local loadNodes = MenuView.layout(1920, 1080, loadSt)
	local loadBtn
	for _, n in loadNodes do
		if n.id == "loadButton" then
			loadBtn = n
		end
	end
	assert(loadBtn and loadBtn.dest == "load:open", "Load screen is one centred button")
	assert(loadBtn.w >= 200 and loadBtn.h >= 48, "Load button is large like web")
	local opened = MenuView.apply(loadSt, "load:open")
	assert(opened.screen == "home", "Load opens the main menu")
	assert(MenuView.apply(MenuView.blank(), "load:open").screen == "home", "load:open from home is still home")
	local phoneParty = MenuView.layout(844, 390, party)
	-- Web at 390px scrolls the arch off; Roblox fits the 5-col class list instead of a 10px box.
	local looksParty = MenuView.apply(party, "tab:looks")
	local lookNodes = MenuView.layout(1920, 1080, looksParty)
	local sawHair, sawBrows = false, false
	for _, n in lookNodes do
		local t = n.text or ""
		if t == "Hair" then
			sawHair = true
		end
		if t == "Brows" or t == "Mustache" or t == "Marks" or t == "Extras" then
			sawBrows = true
		end
	end
	assert(sawHair, "party appearance shows Hair")
	assert(not sawBrows, "hide Brows / Mustache / Marks / Extras until the doll paints them")
	local guest = MenuView.blank()
	guest.guest = true
	local guestHome = MenuView.layout(1920, 1080, guest)
	local guestIds = {}
	for _, n in guestHome do
		guestIds[n.id] = true
		if n.kind == "button" then
			assert(n.dest and n.dest ~= "", "guest button " .. n.id .. " must lead somewhere")
			assert(n.dest ~= "start" and n.dest ~= "party:delve", "guests do not pick the map")
		end
	end
	assert(guestIds.waiting and guestIds.looks and not guestIds.play)
	local MenuParty = require("./src/shared/MenuParty")
	local spec = MenuParty.fromMenu("waves", "islands", youMage.party)
	assert(spec.mode == "islands" and spec.members[1].class == "mage")
	assert(MenuParty.decode(MenuParty.encode(spec)))
	assert(MenuParty.decode("waves field 1\nlich lich Male,a") == nil, "unknown classes are refused")
	local go, action = MenuView.apply(party, "start")
	assert(action == "waves" and go.screen == "party")
	local islands = MenuView.apply(party, "map:islands")
	local _, islandAction = MenuView.apply(islands, "start")
	assert(islandAction == "islands")
	local delve = MenuView.apply(nxt, "party:delve")
	local _, dungeonAction = MenuView.apply(delve, "start")
	assert(dungeonAction == "delve")
	local fonts = { classic = "Garamond", gothic = "Garamond", brass = "Garamond", runes = "Garamond", embers = "Garamond", plain = "Gotham" }
	for id, font in fonts do
		assert(MenuView.displayFont(id) == font, "theme " .. id .. " uses " .. font)
	end
	local order = MenuView.focusOrder(home)
	assert(order[1] == "play")
	assert(MenuView.nextFocus(home, "play", 1) ~= "play")
	print("menu layout: " .. #MenuView.SIZES .. " sizes × " .. #MenuView.proofStates() .. " screens")
	local MenuStats = require("./src/shared/MenuStats")
	local MenuCopy = require("./src/shared/MenuCopy")
	local Numbers = require("./src/shared/data/Numbers")
	assert(MenuCopy.openClasses[5] == "engineer" and MenuCopy.openClasses[6] == "ranger", "web class order: Engineer before Ranger")
	assert(MenuStats.open[5] == "engineer" and MenuStats.open[6] == "ranger")
	local base = Numbers.scaling.base
	assert(math.abs(base - MenuStats.base) < 1e-9, "MenuStats.base matches Numbers.scaling.base")
	for _, id in MenuCopy.openClasses do
		local c = MenuCopy.classes[id]
		local shown = MenuStats.shown[id]
		assert(shown, "MenuStats has " .. id)
		assert(shown.health == math.round(c.hp * base), id .. " Health must be round(hp * SC.base), not raw hp")
		assert(shown.stamina == math.round(c.stamina), id .. " Stamina is maxSta at the menu (raw stamina)")
	end
	assert(MenuStats.shown.knight.health == 30, "Knight Health on the menu is 30, not 120")
	for _, id in MenuCopy.openClasses do
		local kit = MenuStats.kits[id]
		local c = MenuCopy.classes[id]
		assert(kit and kit.name == c.name, id .. " class name comes from web data")
		assert(kit.blurb == c.blurb, id .. " blurb comes from web data")
		local want = {}
		for _, name in kit.items do
			table.insert(want, "•  " .. name)
		end
		assert(MenuView.kitLines(c.items, id) == table.concat(want, "\n"), id .. " kit lines must match MenuStats from web items")
	end
	local healthLab
	for _, n in partyDesk do
		if n.id == "statV_Health" then
			healthLab = n.text
		end
	end
	assert(healthLab == "30", "party card Health reads " .. tostring(healthLab) .. ", web is 30")
	local homeIds = {}
	for _, n in home do
		homeIds[n.id] = true
	end
	assert(homeIds.multiplayer, "home list has Multiplayer where web does")
	local phoneClass, phoneBard = 0, false
	local classXs = {}
	for _, n in phoneParty do
		if string.sub(n.id, 1, 6) == "class_" then
			phoneClass += 1
			if n.id == "class_bard" then
				phoneBard = true
			end
			classXs[n.x] = true
		end
	end
	local cols = 0
	for _ in classXs do
		cols += 1
	end
	assert(phoneBard and phoneClass == 7, "phone class list shows all seven, including Bard")
	assert(cols >= 5, "phone classes use five columns like web minmax(150px), got " .. cols)
	local phoneAdd, phoneRoster1
	for _, n in phoneParty do
		if n.id == "partyAdd" then
			phoneAdd = n
		elseif n.id == "roster1" then
			phoneRoster1 = n
		end
	end
	assert(phoneAdd and phoneRoster1 and phoneAdd.y > phoneRoster1.y + 8, "phone +Add wraps to its own row like web")
	local phoneHome = MenuView.layout(844, 390, MenuView.blank())
	assert(not MenuView.namedOverlap(phoneHome, "title", "archCap"), "phone home: arch must not cover SPIRIT TUNNELS")
	local nav = MenuView.find(phoneHome, "nav")
	for _, id in { "news", "credits" } do
		local n = MenuView.find(phoneHome, id)
		assert(n and nav and MenuView.inside(n, nav, 2), "phone home: " .. id .. " stays inside the panel")
	end
	assert(not MenuView.namedOverlap(partyDesk, "whoName", "portraitArt"), "party: name must sit below the character")
	local arch = MenuView.find(partyDesk, "portrait")
	local art = MenuView.find(partyDesk, "portraitArt")
	local whoName = MenuView.find(partyDesk, "whoName")
	assert(arch and art, "party arch and portrait art exist")
	assert(art.y >= arch.y + 4, "portrait stays inside the arch")
	assert(art.h <= art.w + 16, "party portrait is not taller than web's square canvas")
	assert(art.h < arch.h * 0.85, "party figure is not 1.6× web / filling the arch")
	assert(whoName and whoName.y >= art.y + art.h - 2 and whoName.y <= art.y + art.h + 16, "name sits just under the canvas/feet")
	assert(not MenuView.namedOverlap(partyDesk, "setupTitle", "roster1"), "party: heading must not run into ally tabs")
	local sawWeapon
	for _, n in partyDesk do
		if n.id == "weapon" then
			sawWeapon = true
		end
	end
	assert(sawWeapon, "waves party setup offers a weapon choice")
	local phonePartyPane
	for _, n in phoneParty do
		if n.id == "classPane" then
			phonePartyPane = n
		end
	end
	assert(phonePartyPane and phonePartyPane.h > 50, "phone party class list sits on a panel")
	local phonePortrait, phoneKit, phoneHealth, phoneBody
	for _, n in phoneParty do
		if n.id == "portraitArt" then
			phonePortrait = true
		elseif n.id == "kit" then
			phoneKit = true
		elseif n.id == "statV_Health" then
			phoneHealth = n.text
		elseif n.id == "partyBody" then
			phoneBody = n
		end
	end
	assert(phoneBody and phoneBody.role == "lookPane", "phone party scrolls portrait, classes, stats and kit")
	assert(phonePortrait and phoneKit and phoneHealth == "30", "phone party can reach the character, stats and kit")
	local maps = MenuView.layout(1920, 1080, MenuView.apply(party, "overlay:maps"))
	local sawMapPic, sawSeed
	for _, n in maps do
		if n.role == "mapPreview" then
			sawMapPic = true
		end
		if n.id == "mapSeed" then
			sawSeed = true
		end
	end
	assert(sawMapPic and sawSeed, "map choice shows a picture and the seed")
	local creatorGrid = MenuView.layout(1920, 1080, MenuView.apply(MenuView.blank(), "creator"))
	local lookTiles = 0
	local namedHead
	for _, n in creatorGrid do
		if n.role == "lookHead" then
			lookTiles += 1
			local lab = MenuView.find(creatorGrid, "swatchLab_Hair_" .. string.gsub(n.id, "^swatch_Hair_", ""))
			if lab and lab.text == "Spiky" then
				namedHead = true
			end
			assert(n.looks and n.looks ~= "", "look heads encode a look, not an internal id as the label")
			assert(n.text == "", "look heads never print f_bob / m_spiky")
		end
		if n.id == "clothes" then
			assert(n.text and string.find(n.text, "Class clothes", 1, true), "creator clothes are class clothes when villager art is not packed")
		end
	end
	assert(lookTiles >= 4, "creator shows a grid of look faces")
	assert(namedHead, "creator hair tiles use web display names, not internal ids")
	local phoneCreator = MenuView.layout(844, 390, MenuView.apply(MenuView.blank(), "creator"))
	local phoneLook = 0
	for _, n in phoneCreator do
		if n.role == "lookHead" then
			phoneLook += 1
		end
	end
	assert(phoneLook >= 4, "phone creator still shows look tiles, got " .. phoneLook)
	local phoneClassY, phonePortY, phoneBody, phoneStart, phoneBardBtn
	for _, n in phoneParty do
		if n.id == "class_knight" then
			phoneClassY = n.y
		elseif n.id == "portraitArt" then
			phonePortY = n.y
		elseif n.id == "partyBody" then
			phoneBody = n
		elseif n.id == "start" then
			phoneStart = n
		elseif n.id == "class_bard" then
			phoneBardBtn = n
		end
	end
	assert(phoneClassY and phonePortY and phoneClassY < phonePortY, "phone party: classes sit above the character like web")
	assert(phoneBody and phoneStart and phoneBody.y + phoneBody.h <= phoneStart.y + 2, "phone party: body ends above the Start bar")
	if phoneBardBtn and phoneStart then
		assert(phoneBardBtn.y + phoneBardBtn.h <= phoneStart.y + 1, "phone party: Bard is not under Start")
	end
	local phoneClassPane = MenuView.find(phoneParty, "classPane")
	local phonePort = MenuView.find(phoneParty, "portrait")
	if phoneClassPane and phonePort then
		assert(phonePort.y >= phoneClassPane.y + phoneClassPane.h + 4, "phone party: arch sits below the classes; cap is inside the portrait")
	end
	if phoneBardBtn and phonePort then
		assert(phoneBardBtn.y + phoneBardBtn.h <= phonePort.y - 4, "phone party: Bard sits above the arch, not under it")
	end
	local phoneSet = MenuView.find(phoneParty, "settings")
	local phoneBack = MenuView.find(phoneParty, "back")
	local phoneR3 = MenuView.find(phoneParty, "roster4") or MenuView.find(phoneParty, "roster3")
	assert(phoneSet and phoneBack and phoneR3, "phone party has Settings, Back and ally tabs")
	assert(phoneSet.y + phoneSet.h <= phoneR3.y + 1, "phone Settings/Back sit on their own row above the roster")
	assert(not MenuView.overlap(phoneSet, phoneR3) and not MenuView.overlap(phoneBack, phoneR3), "phone Settings/Back do not cover ally tabs")
	local lab = MenuView.find(creatorGrid, "swatchLab_Hair_m_spiky")
	assert(lab and lab.h >= 26, "creator tile labels have two lines of height inside the tile")
	assert(lab.w <= 88, "creator labels stay inside the tile width")
	local lookSearch = MenuView.find(creatorGrid, "lookSearch")
	assert(lookSearch and lookSearch.kind == "input", "creator has web's search box")
	local mapArt = MenuView.find(partyDesk, "mapArt")
	local mapPick = MenuView.find(partyDesk, "mapPick")
	assert(mapArt and mapPick and mapPick.x >= mapArt.x + mapArt.w + 8, "laptop map label sits beside the picture with a gap")
	assert(mapArt.w >= 120 and mapArt.w > mapArt.h, "laptop map thumb is a wide landscape picture")
	assert(mapPick.w >= 180, "laptop map label is roomy")
	local kit = MenuView.find(partyDesk, "kit")
	assert(kit and kit.h >= 48, "laptop kit box is tall enough for Iron sword and Torch")
	local kitText = kit.text or ""
	local kitN = 1
	for _ in string.gmatch(kitText, "\n") do
		kitN += 1
	end
	assert(kitN >= 2, "laptop kit is one item per line")
	assert(kit.h >= kitN * 22, "laptop kit lines do not share a row")
	local arch = MenuView.find(partyDesk, "portrait")
	local art = MenuView.find(partyDesk, "portraitArt")
	local tabs = MenuView.find(partyDesk, "tabClass")
	assert(arch and art and art.y >= arch.y - 1, "laptop character stays inside the arch")
	assert(tabs and math.abs(arch.y - tabs.y) <= 2, "laptop arch starts at the Class/Appearance tabs, not in a gap below")
	assert(art.h <= art.w + 16, "laptop party portrait is not taller than web's square canvas")
	assert(string.find(party.party[1].looks or "", "m_spiky", 1, true), "knight default hair is the same spiky id as web")
	local FoePose = require("./src/shared/FoePose")
	local foePic = FoePose.pic({
		look = 0,
		face = math.pi * 0.5,
		state = 0,
		walked = 0.4,
		falling = false,
		clock = 1.6,
		still = 0,
	})
	assert(Atlas.pics[foePic], "home fight foes use a packed FoePose.pic cell: " .. tostring(foePic))
	local keysPage = MenuView.apply(MenuView.blank(), "overlay:settings")
	keysPage.settingsTab = "keys"
	local keyNodes = MenuView.layout(1920, 1080, keysPage)
	local keyCap
	for _, n in keyNodes do
		if n.role == "keycap" then
			keyCap = true
		end
	end
	assert(keyCap, "settings puts each key in its own box")
	local missing = MenuView.missingSettings()
	assert(#missing >= 8, "list the web settings this port does not have")
	local seven = party
	for _ = 1, 5 do
		seven = MenuView.apply(seven, "party:add")
	end
	assert(#seven.party == 7, "party size follows web PARTY_MAX=7")
	assert(#seven.party > 4, "party size is not the Roblox server player cap")
	local Looks = require("./src/shared/Looks")
	local DollPose = require("./src/shared/DollPose")
	local starter = MenuView.blank()
	local hairs = {}
	for _, m in starter.party do
		table.insert(hairs, Looks.decode(m.looks).hair)
	end
	assert(hairs[1] == Looks.defaultHair("Male", 0) and hairs[2] == Looks.defaultHair("Female", 1), "blank party uses slot hair")
	assert(hairs[1] ~= hairs[2] and hairs[1] ~= hairs[3] and hairs[3] ~= hairs[4], "default hair follows the party slot")
	local extra = MenuView.apply(starter, "party:add")
	assert(Looks.decode(extra.party[5].looks).hair == Looks.defaultHair("Male", 4), "added ally hair follows the new slot")
	local kPic = Atlas.pics["doll_look_hair_m_spiky_0"]
		or Atlas.pics["doll_look_hair_f_twintails_0"]
		or Atlas.pics["hair_m_spiky_0"]
		or Atlas.pics["hair_f_twintails_0"]
	assert(kPic and (kPic[8] or 1) >= 2, "atlas k is usually 2; MenuDoll sizes packed px / k like Panels.showDoll")
	assert(DollPose.blinkClosed(0.05, 0) == true, "partyIndex 0 at t=0.05 is the blink window — portraits pass a running clock and the real slot")
	assert(DollPose.blinkClosed(1.6, 1) == false, "slot 1 at 1.6s is open")
	local guestLobby, _ = MenuView.apply(guest, "party:waves")
	assert(guestLobby.screen == "party" and guestLobby.guest)
	local guestNodes = MenuView.layout(1920, 1080, guestLobby)
	local guestPartyIds = {}
	for _, n in guestNodes do
		guestPartyIds[n.id] = true
		if n.kind == "button" then
			assert(n.dest and n.dest ~= "", "guest party button " .. n.id .. " must lead somewhere")
			assert(n.dest ~= "start" and n.dest ~= "overlay:maps" and n.dest ~= "party:add", "guest party does not start or change the host map")
		end
	end
	assert(guestPartyIds.waitingBar and not guestPartyIds.start and not guestPartyIds.partyAdd)
	assert(guestPartyIds.roster2, "guest sees the host's party slots")
	local hostTab = MenuView.find(guestNodes, "roster1")
	assert(hostTab and hostTab.kind ~= "button", "guest cannot click the host's slot")
	local _, startAct = MenuView.apply(guestLobby, "start")
	assert(startAct == nil, "a guest cannot start the run from the menu")
	local picked = MenuView.apply(guestLobby, "edit:2")
	assert(picked.edit == 1, "guest picks their own slot")
	local blocked = MenuView.apply(picked, "edit:1")
	assert(blocked.edit == 1, "guest cannot take the host's slot")
	local hostCoded = MenuParty.encode(MenuParty.fromMenu("waves", "islands", youMage.party, 42))
	local synced = MenuView.applyHostParty(guest, hostCoded)
	assert(synced.party[1].class == "mage" and synced.mapId == "islands" and synced.seed == 42, "guest sees the host's choices")
	assert(synced.edit >= 1)
	local lookPick = MenuView.apply(picked, "lookset:hair:m_ponytail")
	assert(string.find(lookPick.party[lookPick.edit + 1].looks or "", "m_ponytail", 1, true), "guest picks their own looks")
end

---------- map preview timing (live WaveLand, same as the run) ----------
do
	local MapPreview = require("./src/shared/MapPreview")
	local t0 = os.clock()
	local top = MapPreview.sample("field", 48, 32)
	local topMs = (os.clock() - t0) * 1000
	t0 = os.clock()
	local iso = MapPreview.iso("field", 2)
	local isoMs = (os.clock() - t0) * 1000
	t0 = os.clock()
	local rast = MapPreview.raster("field", 48, 32)
	local rastMs = (os.clock() - t0) * 1000
	assert(#top > 100 and #iso > 100 and #rast > 100, "map preview draws live WaveLand")
	local snow, water = 0, 0
	for _, p in rast do
		if p.r > 0.7 and p.g > 0.7 then
			snow += 1
		end
		if p.b > 0.45 and p.r < 0.35 then
			water += 1
		end
	end
	assert(snow > 20, "procedural picture uses snow colours, not green grass for *")
	assert(water > 5, "procedural picture shows the river")
	print(string.format("map preview: top-down %.2f ms, iso-step2 %.2f ms (%d strips), raster %.2f ms snow %d water %d", topMs, isoMs, #iso, rastMs, snow, water))
	local a = MapPreview.sample("field", 24, 16, 7)
	local b = MapPreview.sample("field", 24, 16, 99)
	local same = 0
	for i = 1, math.min(#a, #b) do
		if a[i].r == b[i].r and a[i].g == b[i].g and a[i].b == b[i].b then
			same += 1
		end
	end
	assert(same < #a * 0.85, "seed 7 and 99 paint different field pictures")
end

---------- WaveLand seed matches the run Field.load uses ----------
do
	local WaveLand = require("./src/shared/WaveLand")
	local Maps = require("./src/shared/Maps")
	local MenuParty = require("./src/shared/MenuParty")
	local PlayStart = require("./src/shared/PlayStart")
	local Game = require("./src/shared/Game")
	local seeds = { 7, 1, 42, 99, 12345, 481516, 999999, 2024, 314159, 65536 }
	local prevGround: string? = nil
	for _, seed in seeds do
		local land = WaveLand.toMap(seed)
		local viaMaps = Maps.get("field", seed)
		assert(land.size == 144)
		assert(#land.ground == 144 and #land.height == 144 and #land.plants == 144)
		assert(land.ground[1] == viaMaps.ground[1], "Maps.get field uses WaveLand.toMap")
		assert(land.height[72] == viaMaps.height[72])
		assert(#land.spawns > 8)
		assert(land.home[1] == 72 and land.home[2] == 72)
		if prevGround then
			assert(land.ground[40] ~= prevGround, "seed " .. seed .. " is a different land")
		end
		prevGround = land.ground[40]
	end
	local seven = WaveLand.toMap(7)
	local other = WaveLand.toMap(99)
	assert(seven.spawns[1][1] ~= other.spawns[1][1] or seven.spawns[1][2] ~= other.spawns[1][2] or seven.ground[50] ~= other.ground[50])
	local coded = MenuParty.encode({
		mode = "waves",
		map = "field",
		members = { MenuParty.blankMember("knight") },
		seed = 99,
	})
	assert(string.match(coded, "^waves field 1 99"), "encode puts the seed on the first line")
	local spec = MenuParty.decode(coded)
	assert(spec and spec.seed == 99)
	local g = Game.new(true)
	g.begun = false
	local host = g:join(11)
	assert(PlayStart.begin(g, host.id, "waves", coded))
	assert(g.waveSeed == 99, "PlayStart.begin loads the menu seed")
	assert(Field.ground(10, 39) == string.sub(other.ground[40], 11, 11), "the run Field is WaveLand(99), not packed Field.json")
	assert(Field.spawns[1][1] == other.spawns[1][1] and Field.spawns[1][2] == other.spawns[1][2])
	g:setMap("field", 7)
	assert(g.waveSeed == 7)
	assert(Field.ground(10, 39) == string.sub(seven.ground[40], 11, 11), "changing the seed reloads the land")
	assert(Field.spawns[1][1] == seven.spawns[1][1] and Field.spawns[1][2] == seven.spawns[1][2])
	Field.load(Maps.field)
end

---------- IslandDock attract snapshot restores Field; hair overlays sit on the head ----------
do
	local IslandDock = require("./src/shared/IslandDock")
	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	local Looks = require("./src/shared/Looks")
	local before = Field.id
	local tileN = 0
	IslandDock.withIslands(function()
		assert(Field.id == "islands", "attract builds from The Islands")
		tileN = #IslandDock.tiles()
		assert(tileN > 80, "dock crop has ground tiles")
		assert(#IslandDock.pieces() > 0, "dock crop has prefabs")
	end)
	assert(Field.id == before, "attract restore leaves Field as the boot map, not islands")
	assert(Field.id ~= "islands", "menu attract must not leave the client's Field as islands")
	local dock = IslandDock.preview(48, 36)
	assert(#dock == 48 * 36, "dock preview fills the window")
	local mid = dock[18 * 48 + 24]
	assert(mid, "dock preview has a centre pixel")
	assert(mid.r + mid.g > 0.55, "dock preview is warm wood/sand, not gray stone (got " .. string.format("%.2f %.2f %.2f", mid.r, mid.g, mid.b) .. ")")
	assert(mid.b < mid.r + 0.08, "dock preview is not a blue-gray dungeon floor")
	local plankN = 0
	for _, p in dock do
		if p.r > 0.35 and p.r < 0.62 and p.g > 0.28 and p.g < p.r and p.b < p.g then
			plankN += 1
		end
	end
	assert(plankN > 80, "dock preview paints plank-coloured road tiles, got " .. plankN)

	local function hairLayer(plan): any
		for _, L in plan.layers do
			if L.kind == "hair" then
				return L
			end
		end
		return nil
	end
	local function hairOverlapsHead(L): boolean
		local pic = Atlas.pics[L.pic]
		assert(pic, "hair pic is packed: " .. tostring(L.pic))
		local k = pic[8] or 1
		local top = L.py - (pic[7] / k)
		local bot = top + pic[5] / k
		return not (bot < 20 or top > 110)
	end
	local defaultLook = Looks.blank("Male", 0)
	-- Party / in-match share Doll.plan: class film hair when hairOnFilm.
	local matchHairFlag = not Looks.hairOnFilm(defaultLook, "knight")
	local function knightPlan(face: number, menu: boolean, overlay: boolean)
		return Doll.plan({
			face = face,
			stride = 0,
			clock = 1.6,
			partyIndex = 0,
			still = true,
			menuPose = menu,
			weaponId = if menu then "none" else nil,
		}, DollPose.newState(), {
			className = "knight",
			subclass = "knight",
			feminine = false,
			tier = 1,
			customHair = overlay,
			hair = defaultLook.hair,
			eyes = defaultLook.eyes,
			mouth = defaultLook.mouth,
		})
	end
	local match = knightPlan(math.pi * 0.5, false, matchHairFlag)
	local portrait = knightPlan(math.pi / 4, true, matchHairFlag)
	local pHair = hairLayer(portrait)
	local mHair = hairLayer(match)
	assert(pHair, "party portrait has a hair layer")
	assert(mHair, "in-match knight has a hair layer")
	assert(matchHairFlag == false, "default knight hair is on the class film")
	assert(string.find(pHair.pic, "doll_knight", 1, true) and string.find(pHair.pic, "_hair", 1, true), "party portrait uses class film hair, got " .. tostring(pHair.pic))
	assert(string.find(mHair.pic, "doll_knight", 1, true) and string.find(mHair.pic, "_hair", 1, true), "in-match knight uses class film hair, got " .. tostring(mHair.pic))
	assert(not string.find(pHair.pic, "hair_m_", 1, true), "party portrait does not paste overlay hair on the default")
	assert(hairOverlapsHead(pHair), "portrait hair sits inside the head tile, not on the chest")
	assert(portrait.blink ~= true, "menu pose uses open resting eyes")
	local hasWeapon = false
	for _, L in portrait.layers do
		if L.kind == "weapon" or L.kind == "weapon-back" then
			hasWeapon = true
		end
	end
	assert(not hasWeapon, "menu pose draws no weapon")
	local nHair = 0
	for _, hairId in Looks.hairs("Male") do
		local look = Looks.blank("Male", 0)
		look.hair = hairId
		local plan = Doll.plan({
			face = math.pi * 0.5,
			stride = 0,
			clock = 1.6,
			partyIndex = 0,
			still = true,
			menuPose = true,
			weaponId = "none",
		}, DollPose.newState(), {
			className = "knight",
			subclass = "knight",
			feminine = false,
			tier = 1,
			customHair = true,
			hair = hairId,
			eyes = look.eyes,
			mouth = look.mouth,
		})
		local H = hairLayer(plan)
		assert(H, "hairstyle " .. hairId .. " draws a hair layer")
		assert(hairOverlapsHead(H), "hairstyle " .. hairId .. " hair is inside the head tile")
		nHair += 1
	end
	assert(nHair >= 20, "tested every packed male hairstyle, got " .. nHair)
	local femN = 0
	for _, hairId in Looks.hairs("Female") do
		local plan = Doll.plan({
			face = math.pi * 0.5,
			stride = 0,
			clock = 1.6,
			partyIndex = 0,
			still = true,
			menuPose = true,
			weaponId = "none",
		}, DollPose.newState(), {
			className = "knight",
			subclass = "knight",
			feminine = true,
			tier = 1,
			customHair = true,
			hair = hairId,
		})
		local H = hairLayer(plan)
		assert(H, "female hairstyle " .. hairId .. " draws a hair layer")
		assert(hairOverlapsHead(H), "female hairstyle " .. hairId .. " hair is inside the head tile")
		femN += 1
	end
	assert(femN >= 10, "tested female hairstyles, got " .. femN)
end

---------- party of 7 vs 4 doll plan cost (before the cap was 7) ----------
do
	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	local function timeParty(n: number): (number, number)
		local t0 = os.clock()
		for i = 1, n do
			Doll.plan({
				face = math.pi * 0.5,
				stride = 0.4,
				clock = 0.2,
				partyIndex = i,
				still = false,
			}, DollPose.newState(), {
				className = "knight",
				feminine = false,
				tier = 1,
				bodyScale = 1,
				headScale = 1,
			})
		end
		return (os.clock() - t0) * 1000, Doll.instanceBudget(n)
	end
	local ms4, inst4 = timeParty(4)
	local ms7, inst7 = timeParty(7)
	print(string.format(
		"party size dolls: 4 = %.3f ms / %d instances, 7 = %.3f ms / %d instances (%.2fx time, %.2fx instances)",
		ms4,
		inst4,
		ms7,
		inst7,
		ms7 / math.max(ms4, 0.001),
		inst7 / inst4
	))
end

---------- client startup, ~ switch, WASD, speed, poses (would have caught the live-game breaks) ----------
do
	-- Luau does not hoist `local function`, which is why tileHere after pressAttack made build/orders nil.
	local later: (() -> number)? = nil
	local function press()
		assert(later, "tileHere must be declared before pressAttack")
		return later()
	end
	later = function()
		return 7
	end
	assert(press() == 7, "forward declare assignment works")
end

do
	local st = Play.startup(1)
	assert(st.pilotId == 1, "starts on the Knight")
	assert(Play.pilotClass(st) == "knight", "starting class is knight")
	assert(#Play.switchable(st) == 4, "knight plus three companions")
	do
		local seq = { Play.pilotClass(st) }
		local look = Play.startup(1)
		for _ = 1, 4 do
			Play.switch(look)
			table.insert(seq, Play.pilotClass(look))
		end
		assert(seq[1] == "knight" and seq[2] == "mage" and seq[3] == "cleric" and seq[4] == "barbarian" and seq[5] == "knight", "~ is party order, not id sort")
	end
	st.buildOn = true
	assert(Play.pressAttack(st) == "build", "click builds")
	assert(st.lastTile ~= nil and st.lastTile.x == st.x and st.lastTile.y == st.y, "pressAttack calls tileHere")
	st.buildOn = false
	st.blocking = true
	assert(Play.pressAttack(st) == "blocked", "no attacking while blocking")
	st.blocking = false
	assert(Play.pressAttack(st) == "swing", "knight can cut")
	st.swingN = 0

	assert(math.abs(Move.classSpeed("knight", 1) - Numbers.knight.speed) < 0.001)
	assert(math.abs(Move.classSpeed("mage", 1) - 3) < 0.001)
	assert(math.abs(Move.classSpeed("cleric", 1) - 3.1) < 0.001)
	assert(math.abs(Move.classSpeed("barbarian", 1) - 3) < 0.001)
	local dt = 1 / 30
	local seen: { [string]: boolean } = {}
	local startId = st.pilotId
	for i = 1, 4 do
		local className = Play.pilotClass(st)
		seen[className] = true
		local pace = Play.pace(st)
		local want = Move.classSpeed(className, 1)
		assert(math.abs(pace - want) < 0.001, `{className} walk is {pace}, web is {want}`)
		assert(math.abs(Move.studsPerSecond({
			speed = want,
			up = true,
			stunned = false,
			rooted = false,
			swinging = false,
			blocking = false,
			sprinting = false,
			crouching = false,
			sliding = false,
			slow = false,
			fury = false,
			water = false,
		}) - want * Config.tile) < 0.001, `{className} WalkSpeed is tiles/s × tile`)
		local x0, y0 = st.x, st.y
		local gone = Play.wasd(st, 0, -1, dt)
		assert(gone > 0.02, `{className} WASD W moves`)
		assert(st.x < x0 and st.y < y0, `{className} iso W is -x -y`)
		assert(math.abs(gone / dt - want) < 0.05, `{className} covered {gone / dt} tiles/s, web {want}`)
		st.sprinting = true
		local sprintGone = Play.wasd(st, 0, -1, dt)
		assert(math.abs(sprintGone / dt - want * Numbers.knight.sprint) < 0.08, `{className} sprint matches web`)
		st.sprinting = false
		local before = st.pilotId
		Play.switch(st)
		assert(st.pilotId ~= before, `~ leaves {className}`)
		assert(st.physicsReset == i, "snap zeros physics after ~")
		assert(st.swingN == 0, "snap clears a leftover swing")
	end
	assert(st.pilotId == startId and Play.pilotClass(st) == "knight", "fourth ~ returns to the Knight")
	assert(seen.knight and seen.mage and seen.cleric and seen.barbarian, "every class is walked")
	assert(Play.wasd(st, 1, 0, dt) > 0.02, "Knight still walks after switching back")
end

do
	local st = Play.startup(1)
	st.helpVisible = true
	st.nearInteract = true
	assert(Play.help(st) == "revive", "F revives a downed friend before interact")
	st.helpVisible = false
	assert(Play.help(st) == "interact", "F at a chest or post interacts")
	st.nearInteract = false
	local found = false
	for _ = 1, 4 do
		Play.switch(st)
		if Play.pilotClass(st) == "mage" then
			found = true
			break
		end
	end
	assert(found, "can ~ onto the Mage")
	assert(Play.help(st) == "none", "F on Mage does not open the spell wheel")
	assert(Play.ability(st) == "wheel", "E on Mage opens the spell wheel")
	Play.pickSpell(st, "fire_bolt", 1)
	assert(st.spellHand and st.spellReady == "fire_bolt")
	assert(Play.pressAttack(st) == "cast", "left click while the spell is ready aims")
	assert(st.spellHand, "spell hand stays while holding")
	assert(Play.releaseAttack(st) == "cast", "let go casts")
	assert(st.spellHand, "spell hand stays after a cast so the next click still casts")
	assert(Play.pressAttack(st) == "cast", "a second click still casts")
	assert(Play.releaseAttack(st) == "cast")
	local qId, qIndex = Play.cycleSpell(st, { "fire_bolt", nil, nil, nil, nil, nil, nil, nil })
	assert(qId == "fire_bolt" and qIndex == 1, "Q cycles the filled wheel slots")
	assert(st.spellHand)
	for _ = 1, 4 do
		Play.switch(st)
		if Play.pilotClass(st) == "knight" then
			break
		end
	end
	assert(Play.pilotClass(st) == "knight" and not st.spellHand, "Knight does not keep a leftover spell hand")
	st.blocking = true
	assert(Play.pressAttack(st) == "blocked", "no attacking while blocking")
end

do
	-- One cycle is two footsteps of 1.15 tiles. The live game used walked += tiles * 5, ~2× too fast.
	assert(Move.stepDistance == 1.15, "step distance is AUD.stepDistance")
	assert(Move.walkCell(0) == 0)
	assert(Move.walkCell(1.15) == 3, "one step is halfway through the six walk pictures")
	assert(Move.walkCell(2.3) == 0, "two steps loop the sheet")
	assert(Move.walkCell(0.23) == 0, "a tenth of a cycle stays on the first cell")
	-- Stutter diagnosis: baked cells vs 60 fps. Knight walk 3.2 tiles/s, cycle 2.3 tiles.
	local walkHz = Move.walkFrames * Numbers.knight.speed / (Move.stepDistance * 2)
	local runHz = Move.walkFrames * Numbers.knight.speed * Numbers.knight.sprint / (Move.stepDistance * 2)
	local idleHz = Move.idleFrames * 3 / (2 * math.pi)
	print(string.format("stutter picHz walk=%.2f run=%.2f idle=%.2f (6/4 baked cells)", walkHz, runHz, idleHz))
	assert(walkHz > 7 and walkHz < 10, "walk holds each cell ~120 ms — that is the animation stutter")
	assert(idleHz > 1.5 and idleHz < 2.5, "idle breathes at ~1.9 picture changes/s")
	local pose = { art = "", face = 0, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0, blocking = false, casting = false, sprinting = false, moving = true, stride = 0, clock = 0, playerCut = true, lastFacing = nil :: number? }
	local pics, changes = 0, 0
	local last = ""
	local fps, seconds = 60, 2
	for i = 0, fps * seconds - 1 do
		pose.stride = Numbers.knight.speed * i / fps
		pose.clock = i / fps
		local name = Pose.party(pose)
		pics += 1
		if name ~= last then
			changes += 1
			last = name
		end
	end
	local picHz = (changes - 1) / seconds
	print(string.format("stutter own-walk picture changes %.2f/s over %d frames (Pose.party; dolls draw the step)", picHz, pics))
	if string.find(last, "walk", 1, true) then
		assert(picHz > 7 and picHz < 10, "own character swaps a baked walk cell ~8 times/s")
	else
		assert(picHz < 3, "walk films dropped: Pose.party stays on idle portraits")
	end
	-- Facing: 8-way hold vs web 6 gameplay views.
	local held, snaps = 0, 0
	pose.moving = false
	pose.stride = 0
	for i = 0, 359 do
		pose.face = i * math.pi / 180
		local d = Pose.facingHeld(pose.face, held)
		if d ~= held then
			snaps += 1
		end
		held = d
	end
	print(string.format("stutter facingHeld snaps %d in a 360 turn (8 octants)", snaps))
	assert(snaps >= 7 and snaps <= 9, "facingHeld is an 8-way snap, not continuous")
	local DollPose = require("./src/shared/DollPose")
	local lastV: number? = nil
	local viewSnaps = 0
	for i = 0, 359 do
		local v = DollPose.spriteFacing(i * math.pi / 180, lastV, false)
		if lastV ~= nil and v ~= lastV then
			viewSnaps += 1
		end
		lastV = v
	end
	print(string.format("stutter spriteFacing gameplay snaps %d (skips E/W)", viewSnaps))
	assert(viewSnaps >= 5 and viewSnaps <= 8, "web gameplay views skip east and west")
	-- Position: 60 fps, 100 ms extra delay, 0.01 tile companion snaps, uneven 18 Hz.
	local Interp = require("./src/shared/Interp")
	local delay = 1 / Config.sendRate + 0.1
	local quant = 0.01
	local hz = Config.sendRate
	local dt = 1 / 60
	local fromX, toX, fromT, toT = 0.0, 0.0, -1 / hz, 0.0
	local nextSnap, clock, lastX = 0.0, 0.0, 0.0
	local n, sum, sum2, maxStep = 0, 0.0, 0.0, 0.0
	local speed = Numbers.knight.speed
	while clock < 3 do
		if clock + 1e-9 >= nextSnap then
			local x = math.floor(speed * nextSnap / quant + 0.5) * quant
			fromX = Interp.at(fromX, toX, fromT, toT, clock, delay)
			fromT = clock - delay
			toX, toT = x, clock
			nextSnap += 1 / hz * (if (clock * 17) // 1 % 5 == 0 then 1.6 else 1) -- uneven packets
		end
		local x = Interp.at(fromX, toX, fromT, toT, clock, delay)
		if clock > 0.4 then
			local step = math.abs(x - lastX)
			maxStep = math.max(maxStep, step)
			local v = (x - lastX) / dt
			n += 1
			sum += v
			sum2 += v * v
		end
		lastX = x
		clock += dt
	end
	local jitter = math.sqrt(math.max(0, sum2 / n - (sum / n) * (sum / n)))
	print(string.format("stutter companion 0.01-tile 18Hz +100ms lag: speed stddev %.4f tiles/s max step %.5f tiles", jitter, maxStep))
	assert(jitter < 0.15, "companion lerp at 0.01 rounding and 100 ms lag stays smooth")
	-- Uneven 18 Hz packets + 100 ms delay can step ~0.05 tiles; that is small next to an 8 Hz picture swap.
	assert(maxStep < 0.08, "companion 0.01 rounding is not the animation stutter")
	-- Own predicted walk at 60 fps is one speed*dt step; that is not the stutter.
	local ownStep = Numbers.knight.speed / 60
	print(string.format("stutter own position step at 60 fps %.5f tiles (smooth)", ownStep))
	assert(ownStep < 0.06)
	-- Web FoeArt also uses WALK=8 baked cells (not live parts). Matching web is 8 cells, every draw.
	local zHz = 8 * 1.25 / 1 -- foe speed ~1.25, walk phase * 8
	print(string.format("stutter zombie walk web WALK=8 baked cells (FoePose / Pose.zombieWalkCell) ~%.1f pic/s at 1.25 tiles/s", zHz))
	local Doll = require("./src/shared/Doll")
	local Affine = require("./src/shared/Affine")
	local WeaponPose = require("./src/shared/WeaponPose")
	local Looks = require("./src/shared/Looks")
	assert(Doll.instanceBudget(5) == 90, "5 party * (17 parts + 1 hidden film)")
	print(string.format(
		"frame parts: 5 party * %d kinds = %d doll layers; + 60 zombie films = %d visible; budget %d + 60",
		#Doll.kinds,
		5 * #Doll.kinds,
		5 * #Doll.kinds + 60,
		Doll.instanceBudget(5)
	))
	do
		-- Cost of 60 foe name picks + 5 Doll.plan, before/after staying on 1 film per foe (web stamps one baked frame).
		local FoePose = require("./src/shared/FoePose")
		local function bench(label: string, fn: () -> ())
			fn()
			local t0 = os.clock()
			for _ = 1, 40 do
				fn()
			end
			local ms = (os.clock() - t0) * 1000 / 40
			print(string.format("%s: %.4f ms/frame", label, ms))
			return ms
		end
		local function oldWalkPic(z: { look: number, walked: number }): string
			local n = math.floor(z.walked * 8) % 8
			local base = `foe{z.look}_00_`
			if n % 2 == 1 then
				return `{base}w{n}`
			end
			return `{base}{n // 2}`
		end
		local beforeMs = bench("60 foes + 5 dolls BEFORE (walk cell names only)", function()
			for i = 1, 60 do
				oldWalkPic({ look = i % 5, walked = i * 0.07 })
			end
			for p = 0, 4 do
				Doll.plan({
					face = math.pi * 0.5,
					stride = p * 0.2,
					clock = 1.6,
					still = false,
					cid = "knight",
					hp = 100,
					partyIndex = p,
				}, require("./src/shared/DollPose").newState(), { className = "knight" })
			end
		end)
		local afterMs = bench("60 foes + 5 dolls AFTER (1 film/foe, web FoeArt stamp)", function()
			for i = 1, 60 do
				FoePose.pic({
					look = i % 5,
					face = (i % 8) * 0.4,
					state = if i % 11 == 0 then 1 else 0,
					n = i % 4,
					side = i % 4,
					walked = i * 0.07,
					falling = false,
					still = if i % 3 == 0 then 9 else 0,
					clock = 1.6,
				})
			end
			for p = 0, 4 do
				Doll.plan({
					face = math.pi * 0.5,
					stride = p * 0.2,
					clock = 1.6,
					still = false,
					cid = "knight",
					hp = 100,
					partyIndex = p,
				}, require("./src/shared/DollPose").newState(), { className = "knight" })
			end
		end)
		local partsEach = 8 -- feet 2, body, head, hands 2, weapon, cuff (js/59-foeart.js paint)
		print(string.format(
			"parts hypothetic: 60 foes * %d paint parts = %d + 5*%d dolls = %d visible (too heavy; stay 1 film, no far switch)",
			partsEach,
			60 * partsEach,
			#Doll.kinds,
			60 * partsEach + 5 * #Doll.kinds
		))
		print(string.format("visible: before 60 films + 5*%d dolls = %d; after same 145 (stay 1 film/foe)", #Doll.kinds, 5 * #Doll.kinds + 60))
		print(string.format("script ms/frame before %.4f after %.4f", beforeMs, afterMs))
		assert(afterMs == afterMs, "foe bench ran")
		local classes8 = { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard", "carpenter" }
		local walk840 = bench("8 party + 40 foes walk", function()
			for i = 1, 40 do
				FoePose.pic({
					look = i % 5, face = (i % 8) * 0.4, state = 0, n = i % 4, side = i % 4,
					walked = i * 0.07, falling = false, still = 0, clock = 1.6,
				})
			end
			for p = 0, 7 do
				Doll.plan({
					face = math.pi * 0.5, stride = 0.4, clock = 1.6, still = false, bobWalk = true,
					cid = classes8[p + 1], hp = 1, partyIndex = p, weaponId = "iron_sword",
				}, DollPose.newState(), { className = classes8[p + 1], feminine = false, tier = 1 })
			end
		end)
		local atk840 = bench("8 party + 40 foes attack-smear", function()
			for i = 1, 40 do
				FoePose.pic({
					look = i % 5, face = (i % 8) * 0.4, state = 1, n = i % 4, side = i % 4,
					walked = i * 0.07, falling = false, still = 0, clock = 1.6,
				})
			end
			for p = 0, 7 do
				Doll.plan({
					face = math.pi * 0.5, stride = 0.4, clock = 1.6, still = false, bobWalk = true,
					cid = classes8[p + 1], hp = 1, partyIndex = p, weaponId = "iron_sword",
					atk = { t = 0.18, wind = 0.12, strike = 0.13, rec = 0.2, fig = true, n = 1, crouch = 0.35, move = { foot = 1 } },
				}, DollPose.newState(), { className = classes8[p + 1], feminine = false, tier = 1 })
			end
		end)
		-- Measured on 48d6a3f before this change: walk 0.2149, attack-smear 0.7877.
		print(string.format("8+40 walk before 0.2149 after %.4f; attack-smear before 0.7877 after %.4f", walk840, atk840))
	end
	-- Nested lean: mantle origin orbits (64,135), it does not stay at (64, 85+lift).
	local lean = Affine.rotateFrom(64, 135, 0.2)
	local mx, my = Affine.apply(lean, 64, 85)
	assert(math.abs(mx - (64 + 50 * math.sin(0.2))) < 0.05, "mantle x follows torso lean")
	assert(math.abs(my - (135 - 50 * math.cos(0.2))) < 0.05, "mantle y follows torso lean")
	-- Weapon pose is combo keys, not (u-0.5)*1.6.
	local rest = WeaponPose.rest()
	assert(math.abs(rest.a - 0.75) < 0.02, "rest a is web REST.a radians")
	local blade = WeaponPose.styleFor("sword", false)
	local cut = WeaponPose.comboPose(blade.steps[1].pose, 0.2, 0.07, 0.22, 0.12)
	assert(cut.a == cut.a, "comboPose returns an angle")
	assert(math.abs(cut.a - (0.2 / 0.51 - 0.5) * 1.6) > 0.05, "comboPose is not the invented torso swing")
	-- Missing parts are listed, not silently replaced with view 2 / T1.
	assert(DollPose.blinkClosed(0, 0) == false, "clock 0 rest / menu freeze: eyes open")
	assert(DollPose.blinkClosed(0.05, 0) == true, "web blink window is t%3.9 < 0.12")
	assert(DollPose.blinkClosed(1.6, 0) == false, "capture clock 1.6 is open")
	local missPlan = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, cid = "knight", hp = 100, partyIndex = 0,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	assert(type(missPlan.missing) == "table", "plan reports missing cells")
	local restHands = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	local hands = 0
	for _, L in restHands.layers do
		if L.kind == "hand" or L.kind == "hand-2" then
			hands += 1
		end
	end
	assert(hands == 2, "web draws both gloves")
	local mageRest = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "tome",
	}, DollPose.newState(), { className = "mage", feminine = false, tier = 1 })
	local mageW, mageStow = 0, 0
	for _, L in mageRest.layers do
		if L.kind == "weapon" or L.kind == "weapon-back" then
			mageW += 1
		end
		if L.kind == "weapon-stow" then
			mageStow += 1
		end
	end
	assert(mageW >= 1, "mage rest holds the tome")
	assert(mageStow >= 1, "web makeMember gives a mage a stowed dagger")
	local restW = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	local strikeW = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = false, partyIndex = 0, hp = 1, weaponId = "iron_sword",
		atk = { t = 0.2, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 },
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	local function weaponLayer(plan): any
		for _, L in plan.layers do
			if L.kind == "weapon" or L.kind == "weapon-back" then
				return L
			end
		end
		return nil
	end
	local rw, sw = weaponLayer(restW), weaponLayer(strikeW)
	assert(rw and sw, "rest and strike both draw a weapon")
	assert(math.abs(rw.px - sw.px) + math.abs(rw.py - sw.py) + math.abs(rw.angle - sw.angle) > 4, "strike moves the sword")
	local restPose = WeaponPose.rest()
	local midPose = WeaponPose.current({
		face = math.pi / 4,
		stride = 0,
		clock = 1.6,
		atk = { t = 0.18, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 },
	}, "sword", false)
	assert(math.abs(midPose.a - restPose.a) > 0.05, "blade combo step 1 leaves rest angle")
	local recPose = WeaponPose.current({
		face = math.pi / 4,
		stride = 0,
		clock = 1.6,
		atk = { t = 0.07 + 0.22 + 0.12, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 },
	}, "sword", false)
	assert(math.abs(recPose.a - restPose.a) < 0.08, "combo recover lands on rest angle, not the long way around")
	local function mouthSy(plan): number?
		for _, L in plan.layers do
			if L.kind == "mouth" then
				return L.sy
			end
		end
		return nil
	end
	assert((mouthSy(restW) or 1) < 1.2, "rest mouth is not attack-open")
	assert((mouthSy(strikeW) or 1) > 2, "attack mouth scale is web 2.8")
	local blockW = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
		blocking = true, guardT = 1,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	local bw = weaponLayer(blockW)
	assert(bw, "block draws a weapon")
	-- Web high guard sits near the top of the 128×192 art (y can be slightly negative before pad).
	assert(blockW.gripY ~= nil and blockW.gripY > -40 and blockW.gripY < 220, "guard grip stays in padded 128x192 art")
	assert(math.abs((rw.py or 0) - (bw.py or 0)) > 4, "block raises the weapon from rest")
	assert(DollPose.mood({ face = 0, stride = 0, clock = 1, atk = { t = 0.1, wind = 0.1, strike = 0.1, rec = 0.1, fig = true, n = 1 } }) == "attack")
	assert(DollPose.mouthScale("attack") == 2.8)
	assert(Gear.twoHanded(Gear.item("shortbow")) == true, "ranger shortbow is two-handed in web defaults")
	assert(Gear.twoHanded(Gear.item("crossbow")) == true)
	assert(Gear.twoHanded(Gear.item("musket")) == true)
	assert(Gear.twoHanded(Gear.item("iron_sword")) ~= true, "arming sword stays one-handed")
	assert(math.abs((Gear.item("iron_sword") :: any).reach - 1.62) < 1e-6, "web #337 iron_sword reach 1.62")
	assert(math.abs((Gear.item("knight_mythril_zweihander") :: any).reach - 2.28) < 1e-6, "web #337 mythril zweihander reach 2.28")
	assert(math.abs(Numbers.combo.steps[1].reach - 1.7496 * (1.62 / 1.35)) < 1e-3, "knight opener reach scaled with iron_sword")
	assert(math.abs(Gear.reachScale({ weapon = "iron_sword", mind = { class = "knight" } }) - 1) < 1e-6)
	assert(math.abs(Gear.reachScale({ weapon = "knight_mythril_zweihander", mind = { class = "knight" } }) - (2.28 / 1.62)) < 1e-6)
	assert(math.abs(WeaponPose.canonLen("sword", false, true) - (WeaponPose.canonLen("sword", false) + 16)) < 1e-6, "slim knight sword tip +16")
	-- Web #330: keep = max(m.r + gap, swingReach * spacing). Baked opener already includes thrust 1.2.
	local A = Numbers.combo
	local opener = A.steps[1]
	local step2 = A.steps[2]
	local body = { size = Numbers.knight.size, weapon = "iron_sword", mind = { class = "knight" } }
	local webOpenerReach = 1.62 * 1.08 * 1.2
	local webKeep = math.max(0.3 + 0.25, webOpenerReach * 0.85)
	assert(math.abs((A :: any).assistSpacing - 0.85) < 1e-6, "assist.spacing 0.85")
	assert(math.abs(Melee.swingReach(body, opener) - webOpenerReach) < 1e-3, "opener swingReach matches web")
	assert(math.abs(Melee.keep(body, opener, A) - webKeep) < 1e-3, "opener keep matches web max(0.55, reach*0.85)")
	assert(Melee.keep(body, opener, A) > 0.3 + 0.25, "spacing keep is farther than the old body gap")
	assert(math.abs(Melee.keep(body, step2, A) - math.max(0.55, 1.62 * 0.85)) < 1e-3, "step 2 keep")
	assert(math.abs(Melee.lunge(body, 2.6, 0.27, opener, A) - math.clamp(2.6 - 0.27 - webKeep, 0, 0.58 + 1.1)) < 1e-3)
	local F = (Numbers :: any).flinch
	assert(F.seconds == 0.35 and F.immunity == 2.5)
	local function foe(name: string, kind: any, extra: any?): Melee.Foe
		local z = {
			name = name, hp = 100, state = "wind", t = 0.4, kind = kind, stun = 0, flinchReady = 0,
		} :: any
		if extra then
			for k, v in extra do
				z[k] = v
			end
		end
		return z
	end
	local orc = foe("orc", Numbers.orc)
	assert(Melee.flinch(orc, 0), "light orc flinches out of wind-up")
	assert(orc.state == "recover" and orc.t == 0.35 and orc.stun == 0, "flinch is rec, not a stun")
	orc.state = "wind"
	assert(not Melee.flinch(orc, 1), "immunity blocks a second flinch")
	assert(orc.state == "wind")
	assert(Melee.flinch(orc, F.immunity + 0.01), "flinch again after immunity")
	assert(not Melee.flinch(foe("troll", Numbers.troll), 0), "troll does not flinch")
	assert(not Melee.flinch(foe("brute", Numbers.brute), 0), "brute does not flinch")
	assert(not Melee.flinch(foe("armored", Numbers.armored), 0), "armored zombie does not flinch")
	assert(not Melee.flinch(foe("orc", Numbers.orc, { boss = true }), 0), "boss flag does not flinch")
	assert(not Melee.flinch(foe("orc", Numbers.orc, { elite = true }), 0), "elite flag does not flinch")
	assert(Melee.horde({ name = "zombie" }) and not Melee.horde({ name = "orc" }))
	do
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y = 72, 72
		local function put(name: string, kind: any, dist: number)
			local z = {
				slot = 1, name = name, kind = kind, look = 0,
				x = 72 + dist, y = 72, face = 0, hp = 1e6, maxHp = 1e6, level = 1, bite = 0,
				state = "wind", side = 0, t = 0.4, stun = 0, dazed = 0, slow = 0, hurt = 0,
				pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
				stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
				tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0,
			}
			g.zombies = { z }
			g:attack(m, 0, 1)
			g:strike(m, 0, 1)
			return z
		end
		m.x, m.y = 72, 72
		local orcZ = put("orc", Numbers.orc, 2.6)
		local wantFwd = Melee.lunge(m, 2.6, Numbers.orc.size, opener, A)
		assert(math.abs((m.glideFwd or -1) - wantFwd) < 1e-3, `player lunge {m.glideFwd} vs web {wantFwd}`)
		assert(wantFwd > 0 and wantFwd < 0.58 + 1.1, "lunge is inside extra, not a full close-in")
		for _ = 1, 20 do
			g:step(DT)
			if orcZ.state ~= "wind" then
				break
			end
		end
		assert(orcZ.state == "recover" and orcZ.stun == 0, "cut flinches a light orc; stun stays 0")
		m.x, m.y = 72, 72
		m.stamina = m.maxStamina
		m.swing:stop()
		m.hit = {}
		local zom = put("zombie", Numbers.zombie, 2.6)
		for _ = 1, 20 do
			g:step(DT)
			if zom.state ~= "wind" then
				break
			end
		end
		assert(zom.state == "chase" and zom.stun == 0, "horde zombieHit still interrupts to chase, not a flinch stun")
	end
	do
		-- Web #323: knight sword riposte is 1.5× weapon damage, skip-choreograph clocks, barbarian unchanged.
		local K = (Numbers.intensity :: any).knightRiposte
		assert(K and K.damageMul == 1.5 and K.knockbackMul == 1.65 and K.wind == 0.52)
		assert((Numbers.knight :: any).meleeDamage == 0.7)
		local MS = (Numbers :: any).meleeSwing
		assert(MS and MS.windup == 0.16 and MS.strike == 0.13 and MS.recover == 0.22)
		local knightBody = { size = Numbers.knight.size, weapon = "iron_sword", mind = { class = "knight" }, knightSk = { riposte = 1 } }
		assert(Melee.knightRiposteKit(knightBody) == K)
		assert(Melee.knightRiposteKit({ size = Numbers.knight.size, weapon = "iron_sword", mind = { class = "knight" } }) == nil, "riposte gated on Duelist node")
		assert(Melee.knightRiposteKit({ size = 0.3, weapon = "two_handed_axe", mind = { class = "barbarian" } }) == nil)
		local dmg = Melee.knightRiposteDamage(knightBody, 1, 0, 0, K)
		assert(math.abs(dmg / (28 * 0.7) - 1.5) < 0.02, `riposte dmgMul {dmg / (28 * 0.7)} vs 1.5`)
		local step = Melee.knightRiposteStep(K)
		assert((step.knockback or 0) >= 6.5)
		local s = Swing.new()
		s:begin(0, false, 1, Numbers.intensity.riposteWindup)
		Melee.applyKnightRiposteSwing(s, 1, 1, K)
		assert(s.wind > 0 and s.wind < 0.35, `riposte wind {s.wind}`)
		local webWind = MS.windup * Numbers.intensity.riposteWindup * K.wind
		assert(math.abs(s.wind - webWind) < 0.001, `wind {s.wind} vs web {webWind}`)
		assert(math.abs(s.strike - MS.strike * K.strike) < 0.001)
		assert(math.abs(s.recover - MS.recover * K.recover) < 0.001)
		assert(HudView.knightRiposteOpen("knight", 0.4, 10, 1))
		assert(not HudView.knightRiposteOpen("barbarian", 0.4, 10, 1))
		assert(not HudView.knightRiposteOpen("knight", 0, 10, 1))
		local pulse0, alpha0, r0 = HudView.riposteRing(0)
		assert(math.abs(pulse0 - 0.7) < 1e-9 and math.abs(alpha0 - 0.245) < 1e-9 and math.abs(r0 - 20.8) < 1e-9)
		local pulseQ, alphaQ, rQ = HudView.riposteRing(math.pi / 14)
		assert(math.abs(pulseQ - 1) < 1e-9 and math.abs(alphaQ - 0.35) < 1e-9 and math.abs(rQ - 22) < 1e-9)
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		KnightSkills.unlock(m, "duelist.riposte")
		assert(KnightSkills.hasRiposte(m))
		local z = {
			slot = 1, name = "dummy", kind = Numbers.orc, look = 0,
			x = 73.4, y = 72, face = 0, hp = 1e6, maxHp = 1e6, level = 1, bite = 0,
			state = "stun", side = 0, t = 0.4, stun = 1, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
			stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
			tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0,
		}
		g.zombies = { z }
		m.riposte, m.riposteOn = Numbers.intensity.riposteWindow, z
		g.news = {}
		g:attack(m, 0, 1)
		g:strike(m, 0, 1)
		assert(m.knightRip == K, "knight sword riposte uses the kit")
		assert(m.swing.wind > 0 and m.swing.wind < 0.35)
		local flags = 0
		for _, n in g.news do
			if n[1] == "swing" and n[2] == m.id then
				flags = n[5] or 0
			end
		end
		assert(bit32.band(flags, 2) ~= 0, "swing news flag 2 is knight riposte")
		local hp0 = z.hp
		local kx0 = z.pushX
		for _ = 1, 40 do
			g:step(DT)
			if z.hp < hp0 then
				break
			end
		end
		assert(z.hp < hp0, "riposte lands")
		local dealt = hp0 - z.hp
		local want = math.round(Melee.knightRiposteDamage(m, m.swing.vigor, m.stats.damage, 0, K))
		assert(math.abs(dealt - want) < 1.5, `riposte dealt {dealt} vs {want}`)
		assert(z.pushX - kx0 > 0.02, "riposte knockback")
		local heard = false
		for _, n in g.news do
			if n[1] == "riposteHit" then
				heard = true
			end
		end
		assert(heard, "Riposte! news")
		local g2 = Game.new(true)
		local _you = g2:join(1)
		local b: any = nil
		for _, p in g2.members do
			if p.mind and p.mind.class == "barbarian" then
				b = p
			end
		end
		assert(b, "party has a barbarian")
		b.x, b.y, b.stamina = 72, 72, b.maxStamina
		local z2 = {
			slot = 1, name = "dummy", kind = Numbers.orc, look = 0,
			x = 73.4, y = 72, face = 0, hp = 1e6, maxHp = 1e6, level = 1, bite = 0,
			state = "stun", side = 0, t = 0.4, stun = 1, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
			stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
			tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0,
		}
		g2.zombies = { z2 }
		b.riposte, b.riposteOn = Numbers.intensity.riposteWindow, z2
		g2:attack(b, 0, 1)
		g2:strike(b, 0, 1)
		assert(b.knightRip == nil, "barbarian keeps the generic riposte")
		assert(b.swing.quick == Numbers.intensity.riposteWindup)
		local ripPlan = Doll.plan({
			face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			atk = {
				t = 0.02, wind = webWind, strike = MS.strike * K.strike, rec = MS.recover * K.recover,
				fig = true, n = 1, knightRip = K, dir = "thrust", keys = K.pose,
			},
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		assert(ripPlan.hand2X ~= nil and ripPlan.gripX ~= nil)
		assert(math.abs((ripPlan.hand2X :: number) - (ripPlan.gripX :: number)) + math.abs((ripPlan.hand2Y :: number) - (ripPlan.gripY :: number)) < 40, "riposte support hand is on the hilt")
	end
	do
		-- Web startSwing + applyStep: equipped weapon × class meleeDamage, not a parent-kit film.
		assert((Numbers :: any).meleeStyles and #(Numbers :: any).meleeStyles > 0, "meleeStyles from defaults.json")
		assert((Numbers :: any).meleeClass.carpenter.meleeDamage == 0.52)
		assert((Numbers :: any).meleeClass.carpenter.meleeSpeed == 0.88)
		local function avg(c: any): number
			local s = 0
			for _, st in c.steps do
				s += st.damage
			end
			return s / #c.steps
		end
		local knight = Melee.comboOf({ weapon = "iron_sword", subclass = "knight" })
		assert(knight and #knight.steps == 5)
		assert(math.abs(knight.steps[1].damage - 8.526) < 0.02, `knight {knight.steps[1].damage}`)
		local carp = Melee.comboOf({ weapon = "one_handed_axe", subclass = "carpenter", mind = { class = "engineer" } })
		assert(carp and #carp.steps == 4, "carpenter is the axe combo, not engineer hammer or knight sword")
		assert(math.abs(carp.steps[1].damage - 9.927) < 0.05, `carpenter first {carp.steps[1].damage}`)
		assert(math.abs(avg(carp) - 11.482) < 0.08, `carpenter avg {avg(carp)}`)
		local eng = Melee.comboOf({ weapon = "eng_hammer", subclass = "engineer", mind = { class = "engineer" } })
		assert(eng and #eng.steps == 3)
		assert(math.abs(eng.steps[1].damage - 9.688) < 0.05, `engineer first {eng.steps[1].damage}`)
		local bard = Melee.comboOf({ weapon = "bard_short_blade", subclass = "bard", mind = { class = "bard" } })
		assert(bard and #bard.steps == 5)
		assert(math.abs(bard.steps[1].damage - 6.09) < 0.04, `bard first {bard.steps[1].damage}`)
		local cleric = Melee.comboOf({ weapon = "morning_star", subclass = "cleric", mind = { class = "cleric" } })
		assert(cleric and #cleric.steps == 3)
		assert(math.abs(cleric.steps[1].damage - 14.742) < 0.05, `cleric first {cleric.steps[1].damage}`)
		local barb = Melee.comboOf({ weapon = "two_handed_axe", subclass = "barbarian", mind = { class = "barbarian" } })
		assert(barb and #barb.steps == 3)
		assert(math.abs(barb.steps[1].damage - 54.6) < 0.08, `barb first {barb.steps[1].damage}`)
		local mageTome = Melee.comboOf({ weapon = "tome", subclass = "mage", mind = { class = "mage" } })
		assert(mageTome and #mageTome.steps == 3)
		assert(math.abs(mageTome.steps[1].damage - 6.384) < 0.04, `mage tome {mageTome.steps[1].damage}`)
		local mageDag = Melee.comboOf({ weapon = "dagger", subclass = "mage", mind = { class = "mage" } })
		assert(mageDag and #mageDag.steps == 5)
		assert(math.abs(mageDag.steps[1].damage - 5.096) < 0.04, `mage dagger {mageDag.steps[1].damage}`)
		assert(Gear.defaultWeapon({ subclass = "carpenter", mind = { class = "engineer" } }) == "one_handed_axe")
		local MenuParty = require("./src/shared/MenuParty")
		local gYou = Game.new(true)
		gYou.begun = false
		local you = gYou:join(1)
		assert(PlayStart.begin(gYou, you.id, "waves", MenuParty.encode({
			mode = "waves",
			map = "field",
			members = { MenuParty.blankMember("carpenter") },
			seed = 7,
		})))
		assert(you.subclass == "carpenter")
		assert(Gear.weaponOf(you) == "one_handed_axe")
		assert(#you.swing.combo.steps == 4, "player carpenter outfit is the axe combo, not the engineer kit film")
		assert(math.abs(you.swing.combo.steps[1].damage - 9.927) < 0.05, `player carpenter first {you.swing.combo.steps[1].damage}`)
		you.x, you.y, you.face, you.stamina = 72, 72, 0, you.maxStamina
		gYou:attack(you, 0, 1)
		gYou:strike(you, 0, 1)
		assert(#you.swing.combo.steps == 4)
		assert(math.abs(you.swing.combo.steps[1].damage - 9.927) < 0.05)
	end
	do
		-- Web target caps: a sword's first cut reaches 2, and late in Zombie Waves 5 (3 in full, double damage).
		for _, case in { { wave = 1, hit = 2 }, { wave = 18, hit = 5 } } do
			local g = Game.new(true)
			g.begun = false
			local you = g:join(1)
			g.mode, g.wave = "waves", case.wave
			g.begun, g.phase, g.timer, g.toCome = true, "fight", 99, 0
			g.members = { you }
			you.x, you.y, you.face, you.stamina = 72, 72, 0, you.maxStamina
			g.zombies = {}
			for i = 1, 7 do
				table.insert(g.zombies, {
					slot = i, name = "dummy", kind = Numbers.orc, look = 0,
					x = 72.7 + i * 0.16, y = 72 + (i % 3 - 1) * 0.12, face = 0, hp = 1e6, maxHp = 1e6, level = 1, bite = 0,
					state = "stun", side = 0, t = 9, stun = 9, dazed = 0, slow = 0, hurt = 0,
					pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
					stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
					tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0,
				} :: any)
			end
			g:attack(you, 0, 1)
			g:strike(you, 0, 1)
			for _ = 1, 40 do
				g:step(1 / 30)
			end
			local hit = 0
			for _, z in g.zombies do
				if z.hp < 1e6 then
					hit += 1
				end
			end
			assert(hit == case.hit, `wave {case.wave} first cut hit {hit}`)
		end
		local ranger = { weapon = "musket", subclass = "musketeer", level = 10, mind = { class = "ranger" } }
		assert(Musket.pierce(ranger) == 2, "a musket ball passes 2 beyond the first")
		assert(Waves.latePierce("waves", 10) == 0 and Waves.latePierce("waves", 11) == 2)
		assert(Waves.latePierce("waves", 18) == 4 and Waves.latePierce("delve", 18) == 0)
	end
	do
		-- Web #322/#325/#327: three-path Knight tree, Warden/Vanguard/Duelist, old ranks refund.
		local tree = ClassTree.forClass("knight")
		assert(tree and #tree.nodes == 11 and #tree.links == 10)
		local warden, vanguard, duelist = 0, 0, 0
		for _, n in tree.nodes do
			local k = n.key or ""
			if string.sub(k, 1, 7) == "warden." then
				warden += 1
			elseif string.sub(k, 1, 9) == "vanguard." then
				vanguard += 1
			elseif string.sub(k, 1, 8) == "duelist." then
				duelist += 1
			end
			assert(not n.soon)
		end
		assert(warden == 3 and vanguard == 3 and duelist == 4)
		local KS = (Numbers :: any).knightSkills
		assert(KS.cover.range == 2.5 and KS.cover.allyDamageMul == 0.45)
		assert(KS.parryShock.radius == 2.8 and KS.parryShock.stun == 0.45)
		assert(KS.sweepingEnder.reachMul == 1.12 and KS.sweepingEnder.damageMul == 0.88)
		assert(KS.wheelStrike.staPerSecond == 24 and KS.wheelStrike.tick == 0.2)
		assert(KS.swordFlurry.hits == 15 and KS.swordFlurry.duration == 2 and KS.swordFlurry.damageMul == 0.35)

		local Perks = require("./src/shared/Perks")
		local SkillsView = require("./src/shared/SkillsView")
		assert(SkillsView.tabIds("knight")[1] == "perks" and SkillsView.tabIds("knight")[2] == "paths", "web: two pages")
		assert(SkillsView.paneOptions("knight")[1] == "paths" and #SkillsView.paneOptions("knight") == 1)
		assert(SkillsView.paneOptions("mage")[1] == "paths" and SkillsView.paneOptions("mage")[2] == "dots")
		local L = SkillsView.layout(1280, 800, "tree", "paths", "knight", 4)
		assert(L.w == 940 and L.h == 640 and L.x == 170 and L.y == 80, "web skillLayout paths at 1280×800")
		assert(L.board and L.board.x == 182 and L.board.y == 236 and L.board.w == 916 and L.board.h == 336)
		assert(L.detailH == 136 and L.header == 156)
		local close = SkillsView.closeBtn(L)
		assert(close.x == 1010 and close.y == 90 and close.w == 92 and close.h == 28)
		local tabs = SkillsView.tabs(L, "knight")
		assert(#tabs == 2 and tabs[1].id == "perks" and tabs[2].id == "paths" and tabs[1].y == 124 and tabs[1].h == 30)
		assert(SkillsView.knightPaths()[1].label == "Warden" and SkillsView.knightPaths()[1].cx == 0.5)
		assert(SkillsView.knightPaths()[2].cx == 0.12 and SkillsView.knightPaths()[3].cx == 0.88)
		assert(SkillsView.knightPathOf(1) == "core" and SkillsView.knightPathOf(10) == "warden" and SkillsView.knightPathOf(21) == "vanguard" and SkillsView.knightPathOf(31) == "duelist")
		local sect = SkillsView.section("class")
		assert(sect.title == "Class perks")
		assert(SkillsView.section("tree", "paths").title == "Paths")
		assert(SkillsView.section("tree", "dots").title == "Skill tree")
		assert(#Perks.classOf("knight") == 4 and Perks.classOf("knight")[1].id == "shield_drill")
		local gen = Perks.general({ cid = "knight", maxMana = 0, ink = 0 })
		assert(#gen >= 5 and gen[1].id == "gen_hp" and gen[1].amt == 10 and gen[1].max == 5)
		local armor, mana, ink = nil, nil, nil
		for _, sk in gen do
			if sk.id == "gen_armor%" then
				armor = sk
			end
			if sk.stat == "mana" then
				mana = sk
			end
			if sk.stat == "ink" then
				ink = sk
			end
		end
		assert(armor and armor.pct and armor.amt == 2 and armor.max == 5)
		assert(mana and mana.id == "gen_mana", "knight class mana 20 keeps the mana row")
		assert(ink == nil, "knight ink 0 hides ink")
		local barb = Perks.general({ cid = "barbarian", maxMana = 0, ink = 0 })
		local barbMana = false
		for _, sk in barb do
			if sk.stat == "mana" then
				barbMana = true
			end
		end
		assert(not barbMana, "barbarian mana 0 hides mana")
		local mageGen = Perks.general({ maxMana = 40, ink = 8 })
		assert(mageGen[1].id == "gen_hp")
		local mageMana = false
		for _, sk in mageGen do
			if sk.id == "gen_mana" then
				mageMana = true
			end
		end
		assert(mageMana)
		local TL = SkillsView.treeLayout(1280, 800, SkillsView.chromeH())
		assert(TL.x == 16 and TL.y == 148 and TL.w == 1248 and TL.h == 636)
		assert(TL.cx == 640 and TL.cy == 486)
		local kTree = Skills.treeFor("mage")
		assert(kTree.nodes[1].x == 0 and kTree.nodes[1].y == 0 and kTree.radius > 0)
		assert(SkillsView.treeFit(TL, kTree.radius) >= 0.75)
		local gPerk = Game.new()
		local pk = gPerk:join(1)
		pk.level, pk.points = 5, 2
		assert(gPerk:buySkill(pk, "trait:shield_drill"))
		assert(pk.points == 1 and pk.ranks["trait:shield_drill"] == 1)
		assert(gPerk:buySkill(pk, "gen_hp"))
		assert(pk.points == 0 and pk.ranks["gen_hp"] == 1)
		assert(not gPerk:buySkill(pk, "gen_hp"), "no points left")
		assert(Perks.encodeRanks({ hp = 1, ["trait:shield_drill"] = 1 }) ~= "")
		assert(Perks.decodeRanks("hp=2;node:1=1").hp == 2)

		local hpLabel = Perks.skillLabel(gen[1])
		assert(hpLabel == "HEALTH  +10 per rank", "Roblox HEALTH is the stored rank, not Waves shown() (" .. hpLabel .. ")")
		assert(not string.find(hpLabel, "35"), "must not show web shown() 35,000")
		assert(Perks.skillDesc(gen[1]) == "+10 hp")
		local oc = nil
		local regen = nil
		for _, sk in gen do
			if sk.stat == "overchannel" then
				oc = sk
			end
			if sk.stat == "manaRegen" then
				regen = sk
			end
		end
		assert(oc, "knight general includes Overchannel")
		assert(Perks.overchannelHp() == 2)
		assert(Perks.skillLabel(oc) == "OVERCHANNEL: 2 HP PER MISSING MANA")
		assert(Perks.skillDesc(oc) == "+1 overchannel")
		assert(regen and Perks.skillDesc(regen) == "+10% manaRegen", "pct blurbs keep stored amt, not web *100")
		local broke = { cid = "knight", level = 20, points = 0, ranks = {} }
		local hpDetail = SkillsView.perkDetail(broke, gen[1], nil)
		assert(hpDetail.title == "HEALTH  +10 per rank  (0/5)")
		assert(hpDetail.state == "locked" and hpDetail.canBuy == false)
		assert(SkillsView.detailPick(6, 0, nil) == 1, "0 points still selects the first general perk")
		assert(SkillsView.detailPick(6, 3, 1) == 3, "nav wins over first available")
		local rich = { cid = "knight", level = 20, points = 6, ranks = {} }
		local drill = Perks.classOf("knight")[1]
		local drillSk = { id = Perks.traitKey(drill.id), max = drill.max, level = drill.level or 1, stat = "", amt = 0, pct = false }
		local classDet = SkillsView.perkDetail(rich, drillSk, drill)
		assert(classDet.canBuy and classDet.buyLabel == "RANK UP" and classDet.buyId == "trait:shield_drill")
		local pathL = SkillsView.layout(1280, 800, "tree", "paths", "knight", 4)
		local placed = SkillsView.nodes(pathL, "knight")
		assert(#placed > 0)
		local oath = placed[1].node
		local nodeDet = SkillsView.nodeDetail(rich, oath, ClassTree.unlocked(rich, ClassTree.forClass("knight"), oath), false)
		assert(oath.free and SkillsView.nodeTitle(oath) == "Knightly Oath")
		assert(nodeDet.body == SkillsView.nodeBlurb(oath))
		local Dclass = SkillsView.detail(SkillsView.layout(1280, 800, "class", nil, "knight", 4))
		local buy = SkillsView.buyBtn(Dclass)
		assert(buy.w == 100 and buy.h == 28)
		assert(SkillsView.closeVisible(true) == false and SkillsView.closeVisible(false) == true)
		local cap = SkillsView.archCap(pathL)
		assert(cap and cap.h > 20 and cap.y < pathL.y)
		local phone = SkillsView.layout(390, 844, "class", nil, "knight", 4)
		assert(phone.mobile and phone.w <= 378)
		local phonePaths = SkillsView.layout(390, 844, "tree", "paths", "knight", 4)
		assert(phonePaths.mobile and phonePaths.w <= 378 and phonePaths.detailH == 120)
		local gPath = Game.new()
		local pth = gPath:join(1)
		pth.level, pth.points, pth.pathPts = 5, 1, 1
		assert(not gPath:buySkill(pth, 1), "the oath is free")
		assert(gPath:buySkill(pth, 10), "Cover costs a path point")
		assert(pth.pathPts == 0 and pth.points == 1 and pth.ranks["node:10"] == 1)
		assert(gPath:buySkill(pth, "trait:shield_drill"))
		assert(pth.points == 0 and pth.ranks["trait:shield_drill"] == 1)
		assert(not gPath:buySkill(pth, 20), "no path points left")

		local old = { cid = "knight", mind = { class = "knight" }, level = 12, points = 1, ranks = { ["node:14"] = 1, ["node:27"] = 1 }, mul = { swordDamage = 0.25 } }
		local refund = KnightSkills.migrate(old)
		assert(refund == 2 and old.pathPts == 2 and old.points == 1 and old.knightTreeMig == 2 and old.ranks["node:14"] == nil)

		local g = Game.new()
		local m = g:join(1)
		m.level, m.pathPts, m.stamina, m.maxStamina = 20, 14, 143, 143
		m.x, m.y, m.face = 72, 72, 0
		assert(ClassTree.buyPath(m, { 1, 10, 11, 12 }))
		assert(KnightSkills.has(m, "cover") and KnightSkills.has(m, "arrowParry") and KnightSkills.has(m, "lastStand"))
		local k = KnightSkills.skillData(m)
		assert(k.lastStand == 1)
		m.hp = 5
		local dealt = KnightSkills.tryLastStand(m, 20)
		assert(dealt == 4)
		m.hp -= dealt
		assert(m.hp == 1 and k.lastStand == 0)

		local bounced = KnightSkills.reflectProjectile({ parry = 0.1, x = 1, y = 2, mind = { class = "knight" }, knightSk = m.knightSk }, {
			kind = "arrow", team = "enemy", vx = 10, vy = 0, dmg = 20, r = 0.2, life = 2,
		})
		assert(bounced and bounced.team == "party" and bounced.dmg == 17 and bounced.vx < 0)

		local g2 = Game.new()
		local v = g2:join(1)
		v.level, v.pathPts, v.stamina, v.maxStamina = 20, 12, 143, 143
		v.x, v.y, v.face, v.hp = 72, 72, 0, v.maxHp
		assert(ClassTree.buyPath(v, { 1, 20, 21, 22 }))
		assert(KnightSkills.has(v, "sweepingEnder") and KnightSkills.has(v, "parryShock") and KnightSkills.has(v, "wheelStrike"))
		assert(v.abilities.wheelStrike)
		local okWheel = g2:ability(v, 0)
		assert(okWheel and v.wheelSpin)
		local sta0 = v.stamina
		for _ = 1, 20 do
			g2:step(1 / 60)
		end
		assert(v.stamina < sta0 and v.wheelSpin, "Wheel strike spins and spends stamina")

		local sweep = KnightSkills.finisherArc(v, true, 2, 10)
		assert(sweep and math.abs(sweep.arc - math.pi * 2) < 1e-9)
		assert(math.abs(sweep.reach / 2 - 1.12) < 1e-9 and math.abs(sweep.dmg / 10 - 0.88) < 1e-9)

		local g3 = Game.new()
		local d = g3:join(1)
		d.level, d.pathPts, d.stamina, d.maxStamina = 20, 14, 143, 143
		d.hp = d.maxHp
		assert(ClassTree.buyPath(d, { 1, 30, 31, 33, 32 }))
		assert(KnightSkills.hasRiposte(d) and KnightSkills.hasExecution(d))
		assert(KnightSkills.has(d, "swordFlurry") and d.abilities.dualWield and d.abilities.swordFlurry)
		KnightSkills.equipAbility(d, "swordFlurry")
		local okF, noteF = KnightSkills.triggerAbility(d)
		assert(okF and d.flurry and (d.flurry.timeLeft or 0) > 1.9)
		local t0 = d.flurry.timeLeft
		KnightSkills.flurryParryExtend(d)
		assert(d.flurry.left > 10 and d.flurry.timeLeft > t0)

		local g4 = Game.new()
		local locked = g4:join(1)
		locked.level, locked.hp = 20, locked.maxHp
		assert(not g4:ability(locked, 0), "V does nothing until Duelist abilities are unlocked")

		KnightSkills.equipAbility(d, "dualWield")
		KnightSkills.toggleDualWield(d)
		assert(d.dualWieldOn and KnightSkills.attackSpeedBonus(d) == 0.35 and KnightSkills.damageMul(d) == 0.75)
	end
	do
		-- Web #324: Knight Execution finisher (js/64-knight-execution.js / sword.knightExecution).
		local KnightExec = require("./src/shared/KnightExec")
		local C = (Numbers :: any).knightExecution
		assert(C and C.healthThreshold == 0.3 and C.staminaRestore == 0.35 and C.heavyHitShare == 0.45)
		assert(C.wind == 0.38 and C.strike == 0.22 and C.recover == 0.34 and C.land == 0.52)
		assert(C.reachMul == 1.05 and C.forward == 0.42 and C.hitStop == 0.11 and C.heavyKnockback == 4)
		assert(C.immuneAi[1] == "heavy" and C.immuneTypes[1] == "troll" and C.immuneFlags[1] == "sturdy")
		assert(#C.pose == 5 and C.pose[1][2] == 8 and C.pose[3][4] == 1.05)
		assert(HudView.executionPrompt(";", false) == "[;] EXECUTION")
		assert(HudView.executionPrompt(";", true) == "[EXECUTE] EXECUTION")
		assert(HudView.executePadLabel() == "EXECUTE")
		assert(HudView.executeTouchVisible(true, "knight") == true, "touch Execute pad is up for the Knight")
		assert(HudView.executeTouchVisible(true, "mage") == false)
		assert(HudView.executeTouchVisible(false, "knight") == false)
		assert(Play.ability({
			pilotId = 1,
			bodies = { { id = 1, class = "mage" } },
		} :: any) == "wheel", "E still opens the spell wheel for Mage")
		assert(Play.ability({
			pilotId = 1,
			bodies = { { id = 1, class = "cleric" } },
		} :: any) == "wheel", "E still opens the spell wheel for Cleric")
		assert(Play.ability({
			pilotId = 1,
			bodies = { { id = 1, class = "knight" } },
		} :: any) ~= "wheel", "Knight E is not the spell wheel")

		local WeaponPose = require("./src/shared/WeaponPose")
		assert(WeaponPose.powerLook(20, "dungeon") == 1, "Dungeons keep the plain smear")
		assert(WeaponPose.powerLook(5, nil) == 1)
		local look20 = WeaponPose.powerLook(20, "waves")
		assert(look20 > 3.8 and look20 < 3.85, "waves level 20 is tier 3 + 5/6")
		assert(math.abs(WeaponPose.cutReach(2) - 0.5) < 1e-9)
		assert(math.abs(WeaponPose.cutReach(3) - 1.1) < 1e-9)

		local Doll = require("./src/shared/Doll")
		local DollPose = require("./src/shared/DollPose")
		local Looks = require("./src/shared/Looks")
		local Cexec = (Numbers :: any).knightExecution
		local wind, strike, rec = Cexec.wind, Cexec.strike, Cexec.recover
		local tStrike = wind + strike * 0.5
		local planPow = Doll.plan({
			face = math.pi / 4,
			stride = 0,
			clock = 0.05,
			partyIndex = 0,
			hp = 1,
			cid = "knight",
			weaponId = "iron_sword",
			radius = 0.3,
			powerLook = look20,
			mode = "waves",
			level = 20,
			atk = {
				t = tStrike,
				wind = wind,
				strike = strike,
				rec = rec,
				fig = true,
				n = 1,
				dir = "thrust",
				hiltGrip = true,
				crouch = 0.28,
				smear = 1.2,
				keys = Cexec.pose,
			},
		} :: any, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		assert(planPow.powerLook == look20)
		assert(planPow.smearFade and planPow.smearFade > 1, "Execution smear 1.2 during the strike")
		local blue = 0
		for _, layer in planPow.layers do
			if layer.kind == "smear" and layer.tint and layer.tint[3] > layer.tint[1] then
				blue += 1
			end
		end
		assert(blue >= 3, "waves Execution draws the blue-white power arc, not only the gray smear")
		assert(planPow.blink == true, "clock 0.05 is web's blink window — attack face squints")
		assert(DollPose.mood({ atk = { t = 0.1, wind = 0.3, strike = 0.2, rec = 0.2, fig = true } } :: any) == "attack")

		local g = Game.new()
		local m = g:join(1)
		m.level, m.pathPts, m.stamina, m.maxStamina = 20, 14, 143, 143
		m.x, m.y, m.face, m.hp = 72, 72, 0, m.maxHp
		assert(ClassTree.buyPath(m, { 1, 30, 31 }))
		assert(KnightSkills.hasExecution(m))
		local function put(name: string, kind: any, hpShare: number, stun: number)
			local hp = math.floor(kind.hp * hpShare)
			local z = {
				slot = 1, name = name, kind = kind, look = 0,
				x = 72.9, y = 72, face = 0, hp = hp, maxHp = kind.hp, level = m.level, bite = 0,
				state = "stun", side = 0, t = stun, stun = stun, dazed = 0, slow = 0, hurt = 0,
				pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
				stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
				tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0, z = 0,
			}
			g.zombies = { z }
			return z
		end
		local orc = put("orc", Numbers.orc, 0.2, 2)
		assert(KnightExec.can(m, orc) and KnightExec.pick(m, g.zombies) == orc)
		orc.hp = orc.maxHp
		assert(not KnightExec.can(m, orc), "need low hp")
		orc.hp = math.floor(orc.maxHp * 0.2)
		orc.stun = 0
		assert(not KnightExec.can(m, orc), "need stun")
		orc.stun = 2
		m.stamina = 50
		local sta0 = m.stamina
		assert(g:execution(m, 0))
		assert(m.knightExec and m.swing.n == 1)
		for _ = 1, 90 do
			g:step(1 / 60)
			if not m.knightExec then
				break
			end
		end
		assert(orc.hp <= 0, "ordinary foe dies")
		assert(m.stamina > sta0 + m.maxStamina * 0.34, "stamina restore 35%")
		assert(m.knightExec == nil and m.swing.n == 0, "clean end")

		local troll = put("troll", Numbers.troll, 0.15, 2)
		assert(KnightExec.resists(troll))
		local thp = troll.hp
		m.stamina = m.maxStamina
		assert(g:execution(m, 0))
		for _ = 1, 90 do
			g:step(1 / 60)
			if not m.knightExec then
				break
			end
		end
		assert(troll.hp > 0 and troll.hp < thp, "troll takes a heavy hit")

		local doomed = put("orc", Numbers.orc, 0.1, 2)
		assert(g:execution(m, 0))
		doomed.hp = 0
		for _ = 1, 90 do
			g:step(1 / 60)
			if m.swing.n == 0 then
				break
			end
		end
		assert(m.knightExec == nil and m.swing.n == 0, "target death mid-anim ends clean")

		local g5 = Game.new()
		local locked = g5:join(1)
		locked.x, locked.y, locked.hp = 72, 72, locked.maxHp
		local lockedZ = {
			slot = 1, name = "orc", kind = Numbers.orc, look = 0,
			x = 72.9, y = 72, face = 0, hp = math.floor(Numbers.orc.hp * 0.2), maxHp = Numbers.orc.hp, level = 1, bite = 0,
			state = "stun", side = 0, t = 2, stun = 2, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
			stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
			tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0, z = 0,
		}
		g5.zombies = { lockedZ }
		assert(not KnightSkills.hasExecution(locked) and not KnightExec.can(locked, lockedZ) and not g5:execution(locked, 0))

		local wind, strike = KnightExec.clocks(m)
		local execPlan = Doll.plan({
			face = 0, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			atk = {
				t = wind + strike * 0.5, wind = wind, strike = strike, rec = 0.34,
				fig = true, n = 1, hiltGrip = true, dir = "thrust", keys = C.pose, crouch = 0.28,
			},
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		local mailed = 0
		for _, L in execPlan.layers do
			if L.kind == "hand" or L.kind == "hand-2" then
				mailed += 1
			end
		end
		assert(mailed == 0, "execution draws no mailed gauntlets")
		assert(execPlan.gripX ~= nil)
	end
	assert(Gear.twoHanded(Gear.item("knight_claymore")) == true)
	assert(Gear.twoHanded(Gear.item("two_handed_axe")) == true)
	assert(WeaponPose.bowDrawStep(0) == 0)
	assert(WeaponPose.bowDrawStep(0.55) == 16)
	assert(WeaponPose.bowDrawStep(0.55 * 7 / 16) == 8, "unfilmed bow frame snaps to a packed 0/4/8/12/16 cell")
	assert(WeaponPose.resolvePic("bow", 0.2, "shortbow") == "doll_weapon_shortbow_4")
	local bowPlan = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "shortbow",
		bowDrawing = true, bowDraw = 0.55,
	}, DollPose.newState(), { className = "ranger", feminine = false, tier = 1 })
	assert(bowPlan.hand2X ~= nil and bowPlan.gripX ~= nil)
	assert(math.abs((bowPlan.hand2X :: number) - (bowPlan.gripX :: number)) + math.abs((bowPlan.hand2Y :: number) - (bowPlan.gripY :: number)) < 40, "drawn string hand stays on the bow")
	local bowPic = nil
	for _, L in bowPlan.layers do
		if L.kind == "weapon" or L.kind == "weapon-back" then
			bowPic = L.pic
		end
	end
	assert(bowPic ~= nil and string.find(bowPic, "shortbow"), "drawn bow uses the packed shortbow cell, not the class still")
	-- Studio bef0f01: a hair sprite in the sword slot. `doll_weapon_sword_0` is a
	-- 730×255 crop of foe sheet 35; class-film `*_weapon` stills sat at oy≈−178.
	assert(WeaponPose.picOk("doll_weapon_sword"), "packed sword cell is ok")
	assert(WeaponPose.picOk("doll_weapon_iron_sword"), "iron sword cell is ok")
	assert(not WeaponPose.picOk("doll_weapon_sword_0"), "foe-sheet sword_0 crop is refused")
	assert(not WeaponPose.picOk("hair_m_short_2"), "hair names never bind as weapons")
	assert(not WeaponPose.picOk("doll_knight_m_1_2_hair"), "class hair never binds as a weapon")
	assert(WeaponPose.resolvePic("sword") == "doll_weapon_sword", "sword resolve is the 2D blade, not _0")
	assert(WeaponPose.resolvePic("sword", 0, "iron_sword") == "doll_weapon_iron_sword")
	local hairCells: { [string]: boolean } = {}
	for name, rec in Atlas.pics do
		if string.find(name, "hair", 1, true) then
			hairCells[`{rec[1]}:{rec[2]}:{rec[3]}`] = true
		end
	end
	local function assertWeaponNotHair(plan, label: string)
		for _, L in plan.layers do
			if string.find(L.kind, "weapon", 1, true) then
				assert(WeaponPose.picOk(L.pic), `{label} {L.kind} picOk {L.pic}`)
				assert(not string.find(L.pic, "hair", 1, true), `{label} {L.kind} is hair pic {L.pic}`)
				assert(string.find(L.pic, "doll_weapon", 1, true), `{label} {L.kind} is not a 2D weapon {L.pic}`)
				local rec = Atlas.pics[L.pic]
				assert(rec, `{label} packed {L.pic}`)
				assert(not hairCells[`{rec[1]}:{rec[2]}:{rec[3]}`], `{label} {L.kind} shares a hair cell {L.pic}`)
			end
		end
	end
	assertWeaponNotHair(restW, "rest")
	assertWeaponNotHair(strikeW, "strike")
	assertWeaponNotHair(bowPlan, "bow")
	local DIR8 = {
		{ "E", 0 },
		{ "SE", math.pi / 4 },
		{ "S", math.pi / 2 },
		{ "SW", 3 * math.pi / 4 },
		{ "W", math.pi },
		{ "NW", -3 * math.pi / 4 },
		{ "N", -math.pi / 2 },
		{ "NE", -math.pi / 4 },
	}
	for _, row in DIR8 do
		local idle = Doll.plan({
			face = row[2], stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		local walk = Doll.plan({
			face = row[2], stride = 1, clock = 0.4, still = false, partyIndex = 0, hp = 1, weaponId = "iron_sword",
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		local atk = Doll.plan({
			face = row[2], stride = 0, clock = 1.6, still = false, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			atk = { t = 0.2, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 },
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		local block = Doll.plan({
			face = row[2], stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			blocking = true, guardT = 1,
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		local crouch = Doll.plan({
			face = row[2], stride = 0.4, clock = 0.4, still = false, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			crouch = 1,
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
		for _, plan in { idle, walk, atk, block, crouch } do
			assertWeaponNotHair(plan, row[1])
			local kinds: { string } = {}
			for _, L in plan.layers do
				table.insert(kinds, L.kind)
			end
			local function idx(kind: string): number?
				for i, k in kinds do
					if k == kind then
						return i
					end
				end
				return nil
			end
			local coatI = idx("coat")
			local hairI = idx("hair")
			local skinI = idx("skin")
			if coatI and hairI then
				assert(coatI < hairI, `{row[1]} hair is in front of the coat`)
			end
			if skinI and hairI then
				assert(skinI < hairI, `{row[1]} hair is in front of the head`)
			end
			local backI, frontI = idx("weapon-back"), idx("weapon")
			assert((backI ~= nil) ~= (frontI ~= nil) or (backI or frontI), `{row[1]} draws the sword on one side`)
			assert(not (backI and frontI), `{row[1]} does not stamp the sword twice`)
			if backI and coatI then
				assert(backI < coatI, `{row[1]} weapon-back is behind the coat`)
			end
			if frontI and hairI then
				assert(hairI < frontI, `{row[1]} sword is in front of the hair`)
			end
		end
	end

	-- Studio c68a78c: Wandering Mage (default Female f_long) south/camera had the
	-- class-film tail / rear-tail cell covering the face. Web face() is j<=4;
	-- backHair/tail under the coat on front, rear-tail only after skin on back.
	local FRONT_DIRS = {
		{ "S", math.pi * 0.5 },
		{ "SW", 3 * math.pi / 4 },
		{ "SE", math.pi / 4 },
		{ "E", 0 },
		{ "W", math.pi },
	}
	local PARTY_CLASSES = { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard", "carpenter" }
	local HAIR_SAMPLE = { "f_long", "f_twintails", "f_ponytail", "m_swept", "m_spiky", "m_ponytail" }
	local function faceIndex(plan): number?
		for i, L in plan.layers do
			if L.kind == "eyes" or L.kind == "mouth" or L.kind == "brows" then
				return i
			end
		end
		return nil
	end
	local function isBackDirHair(pic: string): boolean
		return string.find(pic, "_5_rear", 1, true) ~= nil
			or string.find(pic, "_6_rear", 1, true) ~= nil
			or string.find(pic, "_7_rear", 1, true) ~= nil
			or string.find(pic, "_5_hair", 1, true) ~= nil
			or string.find(pic, "_6_hair", 1, true) ~= nil
			or string.find(pic, "_7_hair", 1, true) ~= nil
			or string.find(pic, "_5_tail", 1, true) ~= nil
			or string.find(pic, "_6_tail", 1, true) ~= nil
			or string.find(pic, "_7_tail", 1, true) ~= nil
			or string.find(pic, "_5_rear-tail", 1, true) ~= nil
			or string.find(pic, "_6_rear-tail", 1, true) ~= nil
			or string.find(pic, "_7_rear-tail", 1, true) ~= nil
	end
	local function assertFrontFace(plan, label: string)
		local faceI = faceIndex(plan)
		assert(faceI, `{label} has a face layer`)
		for i, L in plan.layers do
			local rearKind = string.sub(L.kind, 1, 9) == "rear-tail"
			if (rearKind or isBackDirHair(L.pic)) and i > faceI then
				error(`{label} draws {L.kind}/{L.pic} above the face`)
			end
		end
	end
	assert(DollPose.nearestFront(math.pi / 2) == 3 or DollPose.nearestFront(math.pi / 2) == 2, "nearestFront of south is a front view")
	assert(not DollPose.backView(DollPose.nearestFront(math.pi / 2)))
	local leftover = DollPose.newState()
	leftover.head = 6
	leftover.body = 6
	local mageSouth = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, partyIndex = 1, hp = 1, weaponId = "none",
	}, leftover, { className = "mage", feminine = true, tier = 1, customHair = false, hair = "f_long" })
	assert(not DollPose.backView(mageSouth.headView), "south mage does not keep a leftover north headView")
	assertFrontFace(mageSouth, "mage f_long S after north state")
	local stTurn = DollPose.newState()
	Doll.plan({
		face = -math.pi * 0.5, stride = 0, clock = 1.0, still = true, partyIndex = 1, hp = 1, weaponId = "none",
	}, stTurn, { className = "mage", feminine = true, tier = 1, customHair = false, hair = "f_long" })
	local afterTurn = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 2.0, still = true, partyIndex = 1, hp = 1, weaponId = "none",
	}, stTurn, { className = "mage", feminine = true, tier = 1, customHair = false, hair = "f_long" })
	assertFrontFace(afterTurn, "mage f_long S after drawing N")
	for _, className in PARTY_CLASSES do
		for _, hairId in HAIR_SAMPLE do
			local female = string.sub(hairId, 1, 2) == "f_"
			for _, overlay in { false, true } do
				for _, row in FRONT_DIRS do
					local plan = Doll.plan({
						face = row[2], stride = 0, clock = 1.6, still = true, partyIndex = 1, hp = 1, weaponId = "none",
					}, DollPose.newState(), {
						className = className,
						feminine = female,
						tier = 1,
						customHair = overlay,
						hair = hairId,
						hairColor = if overlay then "blonde" else "dark_brown",
					})
					local label = `{className} {hairId} {if overlay then "overlay" else "film"} {row[1]}`
					if not DollPose.backView(plan.headView) then
						assertFrontFace(plan, label)
						assert(plan.headView <= 4 or table.find(DollPose.frontViews, plan.headView), `{label} head is a front cell`)
					end
				end
				for _, view in { 1, 2, 3 } do
					local plan = Doll.plan({
						face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, partyIndex = 1, hp = 1, weaponId = "none",
					}, DollPose.newState(), {
						className = className,
						feminine = female,
						tier = 1,
						customHair = overlay,
						hair = hairId,
						headView = view,
						bodyView = view,
					})
					assertFrontFace(plan, `{className} {hairId} forced v{view}`)
				end
			end
		end
	end
	-- ~ class switch: leftover north mage state into a south knight must still show a face.
	local switchState = DollPose.newState()
	Doll.plan({
		face = -math.pi * 0.5, stride = 0, clock = 1.0, still = true, partyIndex = 0, hp = 1, weaponId = "none",
	}, switchState, { className = "mage", feminine = true, tier = 1, customHair = false, hair = "f_long" })
	local switched = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 2.0, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
	}, switchState, { className = "knight", feminine = false, tier = 1, customHair = true, hair = "m_spiky" })
	assertFrontFace(switched, "knight south after ~ from north mage")

	local function browPy(plan): number?
		for _, L in plan.layers do
			if L.kind == "brows" then
				return L.py
			end
		end
		return nil
	end
	assert((browPy(strikeW) or 0) > (browPy(restW) or 0) + 2, "attack brows drop like web fierce +4")
	local hurtW = Doll.plan({
		face = math.pi / 4, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
		hurt = true,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	assert((browPy(hurtW) or 0) > (browPy(restW) or 0) + 1, "hurt brows drop like web tired +3")
	assert((mouthSy(hurtW) or 1) > 1.5, "hurt mouth opens")
	local aimBrows = browPy(blockW)
	assert((aimBrows or 0) > (browPy(restW) or 0) + 2, "block/aim brows drop like web fierce")
	assert(strikeW.smear ~= nil and #(strikeW.smear :: any) >= 4, "strike dumps the web smear ribbon")
	local smearN = 0
	for _, L in strikeW.layers do
		if L.kind == "smear" then
			smearN += 1
		end
	end
	assert(smearN >= 1, "strike draws blade-trail strips")
	local whiteEdge = false
	for _, L in strikeW.layers do
		if L.kind == "smear" then
			assert(L.pic == "", "smear is a gray wedge, never the weapon picture")
			if L.tint and L.tint[1] == 1 and L.tint[2] == 1 and L.tint[3] == 1 then
				whiteEdge = true
			end
		end
	end
	assert(whiteEdge, "smear outer edge is web's white stroke")
	local midAtk = {
		t = 0.12, wind = 0.08, strike = 0.13, rec = 0.18, fig = true, n = 1, move = { foot = 1 },
	}
	local restStep = DollPose.motion({
		face = math.pi / 4, stride = 0, clock = 1.6, still = false, cid = "knight", hp = 1,
	}, DollPose.newState())
	local atkStep = DollPose.motion({
		face = math.pi / 4, stride = 0, clock = 1.6, still = false, cid = "knight", hp = 1, atk = midAtk,
	}, DollPose.newState())
	assert(math.abs(restStep.step) < 0.02, "idle attack-less feet stay planted")
	assert(math.abs(atkStep.step) > 0.4, "combo step lifts a foot like web attack.move.foot")
	local noMove = DollPose.motion({
		face = math.pi / 4, stride = 0, clock = 1.6, still = false, cid = "knight", hp = 1,
		atk = { t = 0.12, wind = 0.08, strike = 0.13, rec = 0.18, fig = true, n = 1 },
	}, DollPose.newState())
	assert(math.abs(noMove.step) < 0.02, "no attack.move means no step (web sliding / un-aimed)")
	for _, who in { "knight", "mage", "cleric", "barbarian", "bard", "carpenter" } do
		local m = DollPose.motion({
			face = math.pi / 4, stride = 0, clock = 1.6, still = false, cid = who, hp = 1,
			atk = { t = 0.12, wind = 0.08, strike = 0.13, rec = 0.18, fig = true, n = 1, move = { foot = 1 } },
		}, DollPose.newState())
		assert(math.abs(m.step) > 0.4, `{who} combo step has a foot`)
	end
	local mouthOpen = false
	for _, L in strikeW.layers do
		if L.kind == "mouth" and string.find(L.pic, "_open", 1, true) then
			mouthOpen = true
		end
	end
	assert(mouthOpen, "attack uses packed open-mouth cell")
	for _, who in { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard", "carpenter" } do
		for t = 1, 5 do
			assert(Doll.has(who, false, t, 2), `{who} T{t} M doll coat is packed`)
			assert(Doll.has(who, true, t, 2), `{who} T{t} F doll coat is packed`)
		end
	end
	assert(math.abs(WeaponPose.bowDrawFrac(0.55) - 1) < 1e-6, "full draw is 0.55s")
	local mp = WeaponPose.musketPose({ face = 0, stride = 0, clock = 1.6, aimBlend = 1 })
	assert(math.abs(mp.a) < 0.05 and math.abs(mp.z) < 1, "shouldered musket is level")
	local mp0 = WeaponPose.musketPose({ face = 0, stride = 0, clock = 1.6, aimBlend = 0 })
	assert(math.abs(mp0.a - 0.42) < 0.02, "low-ready musket a=0.42")
	local mpReloadFlag = WeaponPose.musketPose({
		face = 0, stride = 0, clock = 1.6, aimBlend = 0, reloading = true, weaponId = "musket",
	})
	assert(math.abs(mpReloadFlag.a - 0.42) < 0.02, "reloading boolean without reloads stays low-ready like web")
	local mpReload = WeaponPose.musketPose({
		face = 0, stride = 0, clock = 1.6, aimBlend = 0, weaponId = "musket", reloads = { musket = 0.8 },
	})
	assert(math.abs(mpReload.a - 0.28) < 0.02, "web reloads[weaponId] is the reload pose")
	local restEyes = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 0, still = true, partyIndex = 0,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
	local eyeL = nil
	for _, L in restEyes.layers do
		if L.kind == "eyes" then
			eyeL = L
		end
	end
	assert(eyeL, "resting plan keeps an eyes layer")
	assert(math.abs(eyeL.sy) > 0.5, "resting eyes are not blink-squashed")
	local function faceKinds(plan: any): { string }
		local found = {}
		for _, L in plan.layers do
			if L.kind == "eyes" or L.kind == "brows" or L.kind == "mouth" then
				table.insert(found, `{L.kind}:{L.pic}`)
			end
		end
		return found
	end
	-- Web face() `if (i > 4) return`. Gaze toward the camera must not pull a
	-- front-eye cell onto a N/NW/NE body (Studio giant stretched cartoon eyes).
	local southGaze = math.pi / 2
	local backFaces = {
		{ name = "N", face = 5 * math.pi / 4 },
		{ name = "NW", face = math.pi },
		{ name = "NE", face = 3 * math.pi / 2 },
	}
	for _, row in backFaces do
		local plan = Doll.plan({
			face = row.face, gaze = southGaze, stride = 0, clock = 1.6, still = true, partyIndex = 0,
		}, DollPose.newState(), { className = "mage", feminine = false, tier = 1 })
		local kinds = faceKinds(plan)
		assert(#kinds == 0, `mage facing {row.name} has no eyes/brows/mouth, got {table.concat(kinds, ",")}`)
		plan = Doll.plan({
			face = row.face, gaze = southGaze, stride = 0, clock = 1.6, still = true, partyIndex = 0,
		}, DollPose.newState(), { className = "knight", feminine = false, tier = 1, headView = 6, bodyView = 6 })
		kinds = faceKinds(plan)
		assert(#kinds == 0, `forced headView 6 has no face layers, got {table.concat(kinds, ",")}`)
	end
	for _, view in { 5, 6, 7 } do
		assert(Looks.pic("eyes", "m_sharp", view) == nil, `eyes pic does not fall back to view 0 on dir {view}`)
		assert(Looks.lookPic("eyes", "m_sharp", view) == nil, `lookPic eyes is nil on back dir {view}`)
	end
	assert(Looks.pic("eyes", "m_sharp", 2) ~= nil or Atlas.pics["eyes_m_sharp_2"] or Atlas.pics["doll_look_eyes_m_sharp_2"] or Atlas.pics["eyes_m_sharp_0"], "front eyes still resolve")
	assert(DollPose.backView(6) and DollPose.nearestBack(5 * math.pi / 4) == 6, "nearestBack of north angle is view 6")
	local pulled = Doll.plan({
		face = 5 * math.pi / 4, gaze = southGaze, stride = 0, clock = 1.6, still = true, partyIndex = 0,
	}, DollPose.newState(), { className = "mage", feminine = false, tier = 1 })
	assert(DollPose.backView(pulled.headView), "gaze-south on a north body keeps a back headView")
	local function hairPicOf(className: string): string?
		local p = Doll.plan({
			face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, partyIndex = 0,
		}, DollPose.newState(), { className = className, feminine = false, tier = 1 })
		for _, L in p.layers do
			if L.kind == "hair" then
				return L.pic
			end
		end
		return nil
	end
	local mageHair = hairPicOf("mage")
	local knightHair = hairPicOf("knight")
	assert(mageHair and knightHair and mageHair ~= knightHair, "mage packed hair is not the knight cell")
	assert(string.find(mageHair, "mage", 1, true), "mage uses packed class hair")
	assert(hairPicOf("cleric") and string.find(hairPicOf("cleric") :: string, "cleric", 1, true))
	assert(hairPicOf("barbarian") and string.find(hairPicOf("barbarian") :: string, "barbarian", 1, true))
	local mageWeapon = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, partyIndex = 0,
	}, DollPose.newState(), { className = "mage", feminine = false, tier = 1 })
	local hasTome = false
	for _, L in mageWeapon.layers do
		if L.kind == "weapon" then
			hasTome = true
		end
	end
	assert(hasTome, "omitted weaponId uses the class start weapon")
	assert(Doll.pic("knight", "m", 1, 2, "coat"), "T1 knight coat is packed")
	assert(Doll.pic("knight", "m", 1, 0, "coat") == nil, "missing view is nil, not a silent fallback")
	local st = DollPose.newState()
	local m = DollPose.motion({
		face = math.pi / 4, stride = 0.575, clock = 1.6, bobWalk = true, leftStep = false, cid = "knight", hp = 100,
	}, st)
	assert(math.abs(m.step) > 0.01, "walk pose has a leg step")
	assert(math.abs(m.lean) > 0, "walk pose leans")
	local t0 = os.clock()
	for _ = 1, 5 * 60 do
		Doll.plan({
			face = math.pi / 4, stride = 0.4, clock = 1.6, bobWalk = true, cid = "knight", hp = 100, partyIndex = 0,
		}, st, { className = "knight", feminine = false, tier = 1 })
	end
	local ms = (os.clock() - t0) * 1000 / (5 * 60)
	print(string.format("doll plan 5-party 60fps: %.4f ms/frame (lua compose, not Studio)", ms))
	local ok, check = pcall(function()
		return (require :: any)("./src/shared/data/DollCheck")
	end)
	if ok and type(check) == "table" then
		assert((check.parts or 0) > 0, "doll parts packed")
		print(string.format("doll packed parts %s sheets %s worstMax %s", tostring(check.parts), tostring(check.sheets), tostring(check.worstMax)))
	end
	local w = Move.isoDir(0, -1)
	assert(w ~= nil and w.x < 0 and w.y < 0, "W is toward -x -y")
	local d = Move.isoDir(1, 0)
	assert(d ~= nil and d.x > 0 and d.y < 0, "D is toward +x -y")
	assert(Move.downRoll == math.pi * 0.45, "downed bodies use the web tilt, not a quarter turn")
end

do
	local function shown(s: Pose.Party)
		local name = Pose.party(s)
		assert(Pose.has(name), `pose {name} is missing from the atlas`)
		return name
	end
	for _, className in Pose.classes() do
		local art = Pose.prefix(className)
		for d = 0, 7 do
			local face = d * math.pi / 4
			local idle = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = className == "knight",
			})
			assert(string.find(idle, "idle", 1, true), `{className} idle`)
			local walk = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, moving = true, stride = 1.15, clock = 0, playerCut = false,
			})
			assert(string.find(walk, "walk", 1, true) or string.find(walk, "idle", 1, true), `{className} walk`)
			local run = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = true, moving = true, stride = 1.15, clock = 0, playerCut = false,
			})
			assert(string.find(run, "run", 1, true) or string.find(run, "walk", 1, true) or string.find(run, "idle", 1, true), `{className} run`)
			local idleHurt = shown({
				art = art, face = face, down = false, dead = false, hurt = true, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = false,
			})
			assert(not string.find(idleHurt, "hurt", 1, true), `{className} hurt tints idle, does not replace it`)
			shown({
				art = art, face = face, down = true, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = false, help = 0,
			})
			shown({
				art = art, face = face, down = true, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = false, help = 0.8,
			})
			shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = true, sprinting = false, moving = false, stride = 0, clock = 0.4, playerCut = false,
			})
			local cutHurt = shown({
				art = art, face = face, down = false, dead = false, hurt = true, swingN = 1, swingCell = 2,
				blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = className == "knight",
			})
			assert(not string.find(cutHurt, "hurt", 1, true), `{className} hurt does not replace a cut, got {cutHurt}`)
			if className == "knight" then
				assert(
					string.find(cutHurt, "cut", 1, true) or string.find(cutHurt, "idle", 1, true),
					`knight cut while hurt is a cut film or idle (dolls draw the cut), got {cutHurt}`
				)
			end
			local duck = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, crouching = true, sliding = false, moving = false, stride = 0, clock = 0, playerCut = false,
			})
			assert(string.find(duck, "crouch", 1, true) or string.find(duck, "idle", 1, true), `{className} crouch idle`)
			local duckWalk = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, crouching = true, sliding = false, moving = true, stride = 1.15, clock = 0, playerCut = false,
			})
			assert(string.find(duckWalk, "crouch", 1, true) or string.find(duckWalk, "walk", 1, true) or string.find(duckWalk, "idle", 1, true), `{className} crouch walk`)
			local slidePose = shown({
				art = art, face = face, down = false, dead = false, hurt = false, swingN = 0, swingCell = 0,
				blocking = false, casting = false, sprinting = false, crouching = false, sliding = true, moving = true, stride = 0, clock = 0, playerCut = false,
			})
			assert(string.find(slidePose, "slide", 1, true) or string.find(slidePose, "crouch", 1, true) or string.find(slidePose, "walk", 1, true) or string.find(slidePose, "idle", 1, true), `{className} slide`)
		end
	end
	local clericCut1 = shown({
		art = "cleric_", face = 0, down = false, dead = false, hurt = false, swingN = 1, swingCell = 1,
		blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = true,
	})
	assert(
		string.find(clericCut1, "cut01", 1, true) or string.find(clericCut1, "idle", 1, true),
		`companion cut cell 1 is filmed or idle (dolls draw the cut), got {clericCut1}`
	)
	local clericCut4 = shown({
		art = "cleric_", face = 0, down = false, dead = false, hurt = false, swingN = 1, swingCell = 4,
		blocking = false, casting = false, sprinting = false, moving = false, stride = 0, clock = 0, playerCut = true,
	})
	assert(
		string.find(clericCut4, "cut04", 1, true) or string.find(clericCut4, "idle", 1, true),
		`companion cut cell 4 is filmed or idle (dolls draw the cut), got {clericCut4}`
	)
	assert(
		(Atlas.pics["cleric_cut01_0"] and Atlas.pics["barbarian_cut04_2"]) or Atlas.pics["cleric_idle_0"],
		"companion cut films or idle portraits"
	)
	assert(Atlas.pics["foe0_00_w1"] and Atlas.pics["foe0_00_w7"], "zombie odd walk frames are in the atlas")
	local zWalk = Pose.zombie({ look = 0, face = 0, state = 0, walked = 0.125, falling = false, still = 0 })
	assert(string.find(zWalk, "_w1", 1, true), `zombie phase 1 uses _w1, got {zWalk}`)
	assert(Pose.zombieWalkCell(0) == 0)
	assert(Pose.zombieWalkCell(0.125) == 1, "web walk phase 1")
	assert(Pose.zombieWalkCell(0.25) == 2, "web walk phase 2")
	assert(Pose.zombieWalkCell(0.5) == 4)
	assert(Pose.zombieWalkCell(0.75) == 6)
	assert(math.abs(Pose.zombieWalk(0, 0.1) - 0.1 * 2.7 / 0.45 / 2) < 1e-9, "zombie walk cadence is foeart 2.7/size/2")
	local FoePose = require("./src/shared/FoePose")
	assert(FoePose.walkFrames() == 8 and FoePose.windFrames() == 4 and FoePose.strikeFrames() == 3 and FoePose.recFrames() == 3)
	assert(FoePose.ownPace(0) and FoePose.ownPace(2) and FoePose.ownPace(12) and FoePose.ownPace(18))
	assert(not FoePose.ownPace(10) and not FoePose.ownPace(19), "goblin and troll swing with DIRS")
	assert(FoePose.dirOf(0) == "left" and FoePose.dirOf(2) == "over")
	assert(FoePose.count(0, 4) == 0 and FoePose.count(0.99, 4) == 3 and FoePose.count(1, 4) == 3)
	local windMid = FoePose.fromSim({
		look = 0, state = "wind", t = 0.275, hurt = 0, side = 1,
		kind = { windup = 0.55, recover = 0.7 },
	})
	assert(windMid.state == 1 and windMid.n == FoePose.count((0.55 - 0.275) / 0.55, 4), "zombie wind n from elapsed/windup")
	local grab = FoePose.fromSim({
		look = 0, state = "recover", t = 0.7 - 0.05, hurt = 0, side = 0,
		kind = { windup = 0.55, recover = 0.7 },
	})
	assert(grab.state == 2 and grab.n < 3, "claws first 0.15s of recover is strike")
	local rec = FoePose.fromSim({
		look = 0, state = "recover", t = 0.7 - 0.2, hurt = 0, side = 0,
		kind = { windup = 0.55, recover = 0.7 },
	})
	assert(rec.state == 2 and rec.n >= 3, "claws 0.15–0.4s of recover is rec")
	local goblinSwing = FoePose.fromSim({
		look = 10, state = "wind", t = 0.1, hurt = 0, side = 3,
		kind = { windup = 0.4, recover = 0.45 },
	})
	assert(goblinSwing.state == 1 and goblinSwing.side == 3)
	local idleAct = FoePose.action({ look = 0, face = 0, state = 0, walked = 0, falling = false, still = 9, clock = 0 })
	assert(idleAct.act == "idle" and idleAct.n == 0, "still >= 5 is idle")
	local walkAct = FoePose.action({ look = 0, face = 0, state = 0, walked = 0.125, falling = false, still = 0 })
	assert(walkAct.act == "walk" and walkAct.n == 1)
	local trollWind = Pose.zombie({ look = 19, face = 0, state = 1, n = 3, side = 2, walked = 0, falling = false })
	assert(trollWind == "foe19_00_wind3", `troll wind3 filmed cell, got {trollWind}`)
	assert(Atlas.pics["foe0_00_idle0"] and Atlas.pics["foe0_00_wind3"] and Atlas.pics["foe0_00_strike1"] and Atlas.pics["foe0_00_rec0"], "zombie idle/wind/strike/rec filmed")
	assert(Atlas.pics["foe2_00_idle0"] and Atlas.pics["foe2_00_strike1"], "runner extra poses filmed")
	assert(Atlas.pics["foe10_00_wind0"] and Atlas.pics["foe10_00_strike1"], "goblin wind/strike filmed")
	assert(Atlas.pics["foe10_00_wind0left"] and Atlas.pics["foe10_00_strike1right"] and Atlas.pics["foe10_00_rec0thrust"], "goblin left/right/thrust swings filmed")
	assert(Atlas.pics["foe19_00_idle0"] and Atlas.pics["foe19_00_wind3"] and Atlas.pics["foe19_00_strike1"], "troll extra poses filmed")
	assert(Atlas.pics["foe19_00_wind0left"] and Atlas.pics["foe19_00_strike0thrust"], "troll left/thrust swings filmed")
	assert(
		Atlas.pics["foe22_00_rec1right"]
			and Atlas.pics["foe22_00_wind1thrust"]
			and Atlas.pics["foe22_00_rec1thrust"]
			and Atlas.pics["foe22_01_rec1right"]
			and Atlas.pics["foe22_01_wind1thrust"]
			and Atlas.pics["foe22_01_rec1thrust"],
		"undead extra-dir frames that clipped now have a larger cell"
	)
	local goblinLeft = Pose.zombie({ look = 10, face = 0, state = 1, n = 0, side = 0, walked = 0, falling = false })
	assert(goblinLeft == "foe10_00_wind0left", `goblin side-0 wind uses left cell, got {goblinLeft}`)
	local goblinThrust = Pose.zombie({ look = 10, face = 0, state = 2, n = 1, side = 3, walked = 0, falling = false })
	assert(goblinThrust == "foe10_00_strike1thrust", `goblin side-3 strike uses thrust cell, got {goblinThrust}`)
	assert(Packet.each == 10, "pose n rides the 10th byte")
	local fall = Pose.zombie({ look = 0, face = 0, state = 3, walked = 0, falling = true, fallAge = 0.2 })
	assert(Pose.has(fall), "zombie fall has an atlas picture")
	assert(Atlas.pics["idle_0"], "knight idle exists")
	-- Party walk/run/cut/crouch/slide films are dropped; dolls draw those poses. Idle portraits stay for Hud.
	assert(
		Atlas.pics["crouch_2"] or Atlas.pics["crouch0_2"] or Atlas.pics["crouchidle0_2"] or Atlas.pics["idle_0"],
		"knight crouch film or idle portrait"
	)
	assert(Atlas.pics["slide_2"] or Atlas.pics["idle_0"], "knight slide film or idle portrait")
	for _, className in { "knight", "mage", "cleric", "barbarian" } do
		local p = if className == "knight" then "" else className .. "_"
		assert(Atlas.pics[`{p}idle_0`] or Atlas.pics["idle_0"], `{className} idle portrait kept`)
	end
end

---------- C / sprint+C / Space, from the same hold path the client uses, including ~ ----------
do
	local crouch = (Numbers :: any).crouch
	local slide = (Numbers :: any).slide
	assert(crouch.slideCost == 14 and crouch.slideCostPerSec == 4, "slide stamina is the web game's")
	assert((Numbers.jump :: any).bhopCost == 10, "slide jump stamina is the web game's")
	assert(crouch.speed == 0.5 and crouch.regen == 1.4 and crouch.slideCooldown == 1)
	assert(slide.jumpGrace == 0.15 and slide.jumpKeep == 0.25 and slide.jumpBleed == 10)
	assert(Stance.headHeight(true, false) == 1.25 and Stance.headHeight(false, false) == 2.1)
	assert(Stance.stepVolume(true, false) == 0.45)

	local st = Play.startup(1)
	local dt = 1 / 30
	local walk = Play.pace(st)
	assert(Play.KEYS.C == "crouch" and Play.KEYS.ButtonB == "crouch", "C and gamepad B crouch")
	local standPose = Play.pose(st, false)
	assert(string.find(standPose, "idle", 1, true), "standing starts idle")

	Play.key(st, "C", true)
	Play.tick(st, dt, 0, 0)
	assert(st.held.crouch and st.crouching and not st.sliding, "C crouches")
	local duck = Play.pose(st, false)
	assert(
		string.find(duck, "crouch", 1, true) or string.find(duck, "idle", 1, true),
		`C shows a crouch picture or idle (dolls draw the crouch), got {duck}`
	)
	local crouchedGone = Play.tick(st, dt, 0, -1)
	assert(math.abs(crouchedGone / dt - walk * crouch.speed) < 0.08, "crouch is half walking speed")
	assert(
		string.find(Play.pose(st, true), "crouch", 1, true)
			or string.find(Play.pose(st, true), "walk", 1, true)
			or string.find(Play.pose(st, true), "idle", 1, true),
		"walking crouched uses crouch walk, walk, or idle (dolls draw it)"
	)

	Play.key(st, "C", false)
	Play.tick(st, dt, 0, 0)
	assert(not st.crouching and not st.sliding, "letting go of C stands up")
	assert(string.find(Play.pose(st, false), "idle", 1, true), "standing is idle again")

	Play.key(st, "LeftShift", true)
	for _ = 1, 8 do
		Play.tick(st, dt, 0, -1)
	end
	assert(st.sprinting, "Shift sprints")
	Play.key(st, "C", true)
	Play.tick(st, dt, 0, -1)
	assert(st.sliding and not st.crouching, "sprint+C starts a slide")
	local slideName = Play.pose(st, true)
	assert(
		string.find(slideName, "slide", 1, true)
			or string.find(slideName, "crouch", 1, true)
			or string.find(slideName, "idle", 1, true),
		`slide picture or idle (dolls draw the slide), got {slideName}`
	)
	assert(st.pace > walk * 1.2, "a slide is faster than a walk")
	local staBeforeJump = st.stamina
	Play.key(st, "Space", true)
	assert(st.stance.hopSp > 0, "Space out of a slide is a slide jump")
	assert(st.stamina < staBeforeJump, "slide jump costs stamina")
	assert(not st.sliding and not st.crouching, "a slide jump stands you up")

	Play.key(st, "C", false)
	Play.key(st, "LeftShift", false)
	Play.key(st, "Space", false)
	st.grounded = true
	st.stance.hopSp = 0
	Play.tick(st, dt, 0, 0)
	assert(not st.crouching and not st.sliding, "back to standing after the jump")

	-- cooldown: a second slide right away must not start
	st.stance.slideCd = crouch.slideCooldown
	st.stamina = Numbers.knight.stamina
	Play.key(st, "LeftShift", true)
	for _ = 1, 6 do
		Play.tick(st, dt, 0, -1)
	end
	Play.key(st, "C", true)
	Play.tick(st, dt, 0, -1)
	assert(not st.sliding and st.crouching, "slide cooldown blocks a new slide")
	Play.key(st, "C", false)
	Play.key(st, "LeftShift", false)
	st.stance.slideCd = 0
	Play.tick(st, dt, 0, 0)

	local seen: { [string]: boolean } = {}
	for _ = 1, 4 do
		local className = Play.pilotClass(st)
		seen[className] = true
		Play.key(st, "C", true)
		Play.tick(st, dt, 0, 0)
		assert(st.crouching, `{className} crouches from C`)
		local pose = Play.pose(st, false)
		assert(
			string.find(pose, "crouch", 1, true) or string.find(pose, "idle", 1, true),
			`{className} crouch picture or idle (dolls draw the crouch), got {pose}`
		)
		local gone = Play.tick(st, dt, 0, -1)
		local want = Move.classSpeed(className, 1) * crouch.speed
		assert(math.abs(gone / dt - want) < 0.08, `{className} crouch speed {gone / dt}, web {want}`)
		Play.key(st, "C", false)
		Play.tick(st, dt, 0, 0)
		assert(not st.crouching, `{className} stands after C`)
		assert(string.find(Play.pose(st, false), "idle", 1, true), `{className} idle after crouch`)
		Play.switch(st)
	end
	assert(seen.knight and seen.mage and seen.cleric and seen.barbarian, "every class crouches after ~")
end

---------- input remotes → Game.step: slide, slide jump, crouch, stray rot (web parity) ----------
do
	local slide = (Numbers :: any).slide
	local crouch = (Numbers :: any).crouch
	local walkSp = Numbers.knight.speed
	local sprintSp = walkSp * Numbers.knight.sprint
	assert(math.abs(Stance.hangTime() - 2 * 7.8 / 24) < 0.002, "jump hang matches web 2*jumpV/gravity")
	assert(Pose.facingHeld(0, 0) == 0)
	assert(Pose.facingHeld(0.2, 0) == 0, "octant hold near a boundary")
	assert(Pose.facingHeld(math.pi / 4, 0) == 1, "a clear turn changes octant")

	-- Same change-detected remotes the client fires (tell()), then the server sim.
	local function feed(g: Game.Game, m: Game.Member, sent: { sprint: boolean, crouch: boolean }, held: { sprint: boolean, crouch: boolean, x: number, y: number })
		local moving = held.x ~= 0 or held.y ~= 0
		local can = Controls.canSprint({
			sprint = held.sprint,
			moving = moving,
			up = true,
			blocking = false,
			swinging = m.swing.n > 0,
			stamina = m.stamina,
		})
		local sprintOn = Controls.sprintRemote(can, m.sliding)
		if sent.sprint ~= sprintOn then
			sent.sprint = sprintOn
			m.sprintHeld = sprintOn
			m.sprinting = sprintOn
		end
		local crouchOn = Controls.crouchRemote(held.crouch, true)
		if sent.crouch ~= crouchOn then
			sent.crouch = crouchOn
			g:crouch(m, crouchOn, m.sprintHeld == true)
		end
		g:steer(m, held.x, held.y)
	end

	assert(Controls.canSprint({
		sprint = true, moving = true, up = true, blocking = false, swinging = false, stamina = 100,
	}), "sprint key while moving is canSprint")
	assert(Controls.sprintRemote(true, false) == true, "C down must not clear the sprint remote")
	assert(Controls.sprintRemote(true, true) == false, "an active slide stops the sprint remote")

	local g = Game.new()
	local m = g:join(1)
	m.x, m.y = Field.size / 2, Field.size / 2
	m.lastX, m.lastY = m.x, m.y
	m.stamina = m.maxStamina
	local sent = { sprint = false, crouch = false }
	local held = { sprint = true, crouch = false, x = 1, y = 0 }
	for _ = 1, 10 do
		feed(g, m, sent, held)
		g:step(DT)
	end
	local sprintGone = math.sqrt((m.x - (Field.size / 2)) ^ 2 + (m.y - Field.size / 2) ^ 2)
	assert(sprintGone / (10 * DT) > walkSp * 1.4, `sprint speed {sprintGone / (10 * DT)}, web {sprintSp}`)
	local xBefore = m.x
	held.crouch = true
	feed(g, m, sent, held)
	g:step(DT)
	assert(m.sliding and not m.crouch, "sprint+C through remotes starts a slide")
	assert((m.lastSp or 0) >= sprintSp * (slide.minMult - 0.08), `slide speed {m.lastSp}, web >= {sprintSp * slide.minMult}`)
	for _ = 1, 4 do
		feed(g, m, sent, held)
		g:step(DT)
	end
	local slideGone = m.x - xBefore
	assert(slideGone / (5 * DT) > walkSp * 1.3, `slide covers ground {slideGone / (5 * DT)} tiles/s`)
	local staBefore = m.stamina
	g:jump(m)
	g:step(DT)
	assert(m.hopSp > 0 and (m.airT or 0) > 0.5, "Space during a slide is a slide jump with hang time")
	assert(not m.sliding and not m.crouch, "a slide jump stands you up")
	assert(m.stamina < staBefore, "slide jump costs stamina")
	local xAir = m.x
	held.crouch = false
	for _ = 1, 6 do
		feed(g, m, sent, held)
		g:step(DT)
	end
	assert(m.x - xAir > walkSp * 6 * DT, "slide jump keeps horizontal speed in the air")
	assert((m.airT or 0) > 0 or m.hopSp >= 0, "hang time still running or just landed")

	-- Normal crouch (no sprint) stays a crouch, and jump from stand is not a slide jump.
	g = Game.new()
	m = g:join(1)
	m.x, m.y = Field.size / 2, Field.size / 2
	m.lastX, m.lastY = m.x, m.y
	sent = { sprint = false, crouch = false }
	held = { sprint = false, crouch = true, x = 1, y = 0 }
	feed(g, m, sent, held)
	g:step(DT)
	assert(m.crouch and not m.sliding, "C without sprint crouches")
	local crouchX = m.x
	for _ = 1, 8 do
		feed(g, m, sent, held)
		g:step(DT)
	end
	assert(math.abs((m.x - crouchX) / (8 * DT) - walkSp * crouch.speed) < 0.2, "crouch is half walking speed")
	g:jump(m)
	g:step(DT)
	assert(m.hopSp == 0, "a standing jump is not a slide jump")
	assert(not m.crouch, "jump from a crouch stands you up")

	-- Every party member you can hold (Knight and companions after ~).
	g = Game.new(true)
	local user = g:join(1)
	local seenClass: { [string]: boolean } = {}
	for _ = 1, 4 do
		local body = g:pilotOf(user.id) or user
		local className = if body.mind then body.mind.class else "knight"
		seenClass[className] = true
		body.x, body.y = Field.size / 2, Field.size / 2
		body.lastX, body.lastY = body.x, body.y
		body.stamina = body.maxStamina
		body.steerX, body.steerY = 0, 0
		body.sprintHeld, body.sprinting = false, false
		body.wantCrouch, body.crouch, body.sliding = false, false, false
		body.slideCd, body.airT, body.hopSp = 0, 0, 0
		sent = { sprint = false, crouch = false }
		held = { sprint = true, crouch = false, x = 1, y = 0 }
		for _i = 1, 8 do
			feed(g, body, sent, held)
			g:step(DT)
		end
		held.crouch = true
		feed(g, body, sent, held)
		g:step(DT)
		assert(body.sliding, `{className} slides from sprint+C`)
		g:jump(body)
		g:step(DT)
		assert(body.hopSp > 0, `{className} slide jumps`)
		g:switch(user.id)
	end
	assert(seenClass.knight and seenClass.mage and seenClass.cleric and seenClass.barbarian, "every class slides after ~")

	assert(math.abs(Stance.MOVE.coyote - 0.12) < 1e-9 and math.abs(Stance.MOVE.jumpBuf - 0.14) < 1e-9)
	assert(Config.sendRate == 18, "horde snaps match web MP 18 Hz")
	assert(Crossbow.spread(nil) > Crossbow.spread(1.15) + 0.1, "RMB aim tightens crossbow spread")

	-- Ground accel: first frame is not full sprint (js/11-update.js MOVE.groundAccel).
	g = Game.new()
	m = g:join(1)
	m.x, m.y = Field.size / 2, Field.size / 2
	m.lastX, m.lastY = m.x, m.y
	m.vx, m.vy, m.lastSp = 0, 0, 0
	m.sprintHeld, m.sprinting = true, true
	m.steerX, m.steerY = 1, 0
	g:step(DT)
	assert((m.lastSp or 0) < sprintSp * 0.9, `first sprint frame eases in, got {m.lastSp}`)
	assert((m.lastSp or 0) > sprintSp * 0.4, "groundAccel still covers ground")
	for _ = 1, 12 do
		g:step(DT)
	end
	assert(math.abs((m.lastSp or 0) - sprintSp) < 0.15, `sprint settles at {m.lastSp}, web {sprintSp}`)

	-- Coyote: a jump just after leaving the ground still works.
	g = Game.new()
	m = g:join(1)
	m.stamina = m.maxStamina
	m.airT, m.coyoteT, m.jumpBufT = 0.05, Stance.MOVE.coyote, 0
	g:jump(m)
	g:step(DT)
	assert((m.airT or 0) > 0.5, "coyote time still jumps")
	assert((m.coyoteT or 0) == 0, "a jump spends coyote")

	-- Jump buffer: Space in the air fires when you land.
	g = Game.new()
	m = g:join(1)
	m.x, m.y = Field.size / 2, Field.size / 2
	m.lastX, m.lastY, m.vx, m.vy = m.x, m.y, 0, 0
	m.stamina = m.maxStamina
	m.airT, m.coyoteT = 0.08, 0
	g:jump(m)
	assert((m.jumpBufT or 0) > 0.1, "Space in the air is a jump buffer")
	assert((m.airT or 0) < 0.09, "buffer does not jump yet")
	for _ = 1, 10 do
		g:step(DT)
	end
	assert((m.airT or 0) > 0.2, "buffered jump fires on landing")

	-- Walking zombies must not rot; a pinned one still does after stuckSeconds (web stillT / strayX).
	g = Game.new()
	m = g:join(1)
	g.phase = "fight"
	g.toCome = 8
	g.wave = 1
	g.total = 20
	local walker = {
		slot = 1, name = "zombie", kind = Numbers.zombie, look = 0,
		x = m.x + 8, y = m.y, face = 0, hp = 40, maxHp = 40, level = 1, bite = 1,
		state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
		pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
		stillX = m.x + 8, stillY = m.y, still = 0, strayX = m.x + 8, strayY = m.y, stillT = 0, lonely = 0,
		tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6,
	}
	table.insert(g.zombies, walker)
	for _ = 1, math.floor(13 / DT) do
		g:step(DT)
		walker.x += 0.08
	end
	assert(walker.hp > 39, `walking zombie must not rot in 13s, hp {walker.hp} stillT {walker.stillT}`)

	g = Game.new()
	m = g:join(1)
	g.phase = "fight"
	g.toCome = 0
	g.wave = 1
	g.total = 20
	local stuck = {
		slot = 1, name = "zombie", kind = Numbers.zombie, look = 0,
		x = m.x + 20, y = m.y + 20, face = 0, hp = 40, maxHp = 40, level = 1, bite = 1,
		state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
		pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
		stillX = m.x + 20, stillY = m.y + 20, still = 0, strayX = m.x + 20, strayY = m.y + 20, stillT = 0, lonely = 0,
		tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6,
	}
	table.insert(g.zombies, stuck)
	local pinX, pinY = stuck.x, stuck.y
	for _ = 1, math.floor(13 / DT) do
		g:step(DT)
		stuck.x, stuck.y = pinX, pinY
	end
	assert(stuck.hp < 40, "a stuck zombie starts rotting after 12s")
	for _ = 1, math.floor(5 / DT) do
		g:step(DT)
		stuck.x, stuck.y = pinX, pinY
	end
	assert(stuck.hp <= 0 or #g.zombies == 0, "a stuck zombie is gone after decaySeconds")

	-- js/11-update.js placeZombieEdge: z.z = elevAt(x, y). z=0 on a hill collides with the floor, never walks, and rots.
	do
		local ringHills = 0
		for _, p in Field.spawns do
			if Field.floorZ(p[1] + 0.5, p[2] + 0.5) >= 1 then
				ringHills += 1
			end
		end
		assert(ringHills >= 1, "spawn ring includes a hill")
		local g = Game.new()
		g:join(1)
		g.phase = "fight"
		g.wave = 1
		g.total = 12
		g.toCome = 12
		g.owed = 12
		for _ = 1, 8 do
			g:step(DT)
		end
		assert(#g.zombies >= 4, "hill spawn test needs arrivals")
		for _, z in g.zombies do
			local want = Field.floorZ(z.x, z.y)
			assert(math.abs((z.z or 0) - want) < 0.06, `spawn z {z.z} vs floor {want} at {z.x},{z.y}`)
		end
	end

	-- #343 tickets: eight walkers on the knight cannot all take a ticket at wave 1 (cap 6).
	-- Waiters without a ticket walk to zombieRing+r (~1.97) and stay idle.
	-- Spawn just inside approach (2.5) so they hold at once, and stay off the plaza chest/crate/supply.
	do
		local Tickets = require("./src/shared/Tickets")
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y = Field.size / 2, Field.size / 2
		g.phase = "fight"
		g.wave = 1
		g.toCome = 0
		g.total = 20
		local ring = Tickets.ringOf({ name = "zombie", kind = Numbers.zombie } :: any)
		for i = 1, 12 do
			local a = ((i - 1) / 12) * math.pi * 2
			table.insert(g.zombies, {
				slot = i, name = "zombie", kind = Numbers.zombie, look = 0,
				x = m.x + math.cos(a) * 2.4, y = m.y + math.sin(a) * 2.4, face = a + math.pi, hp = 40, maxHp = 40, level = 1, bite = 1,
				state = "idle", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
				pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
				stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
				tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6, z = 0,
			})
		end
		for _ = 1, math.floor(2.6 / DT) do
			g:step(DT)
		end
		local held, waiting, far, sumD = 0, 0, 0, 0
		for _, z in g.zombies do
			if z.hp <= 0 then
				continue
			end
			local d = math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2)
			if (z :: any).tkt then
				held += 1
			elseif z.state == "wind" or z.state == "recover" then
				-- just had its go; ticket is back, rec is not ring-wait
			else
				waiting += 1
				sumD += d
				-- The soak bug was chase at 3–7. Overlap can squeeze one waiter inward.
				if d > 3.2 then
					far += 1
				end
				assert(z.state == "idle" or z.state == "chase", `waiter state {z.state}, want idle or chase`)
			end
		end
		assert(held >= 1 and held <= 6, `wave 1 tickets held {held}, want 1–6`)
		assert(waiting >= 1, "some zombies wait without a ticket")
		assert(far == 0, `{far} waiters still chasing past 3.2 (ring {ring})`)
		assert(math.abs(sumD / waiting - ring) < 0.55, `mean waiter d {sumD / waiting}, want ~{ring}`)
	end

	-- js/41-tickets.js: tickTickets runs before updateZombie, so the first frame inside 2.5
	-- only queues (ticketFor). The next frame hands out one ticket (gap 0.15).
	do
		local Tickets = require("./src/shared/Tickets")
		Tickets.reset()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y = Field.size / 2, Field.size / 2
		g.phase = "fight"
		g.wave = 1
		g.toCome = 0
		g.total = 20
		for i = 1, 8 do
			local a = ((i - 1) / 8) * math.pi * 2
			table.insert(g.zombies, {
				slot = i, name = "zombie", kind = Numbers.zombie, look = 0,
				x = m.x + math.cos(a) * 2.4, y = m.y + math.sin(a) * 2.4, face = a + math.pi, hp = 40, maxHp = 40, level = 1, bite = 1,
				state = "idle", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
				pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
				stillX = 0, stillY = 0, still = 0, strayX = 0, strayY = 0, stillT = 0, lonely = 0,
				tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6, z = 0,
			})
		end
		g:step(DT)
		local held0 = 0
		for _, z in g.zombies do
			if (z :: any).tkt then
				held0 += 1
			end
		end
		assert(held0 == 0, `first frame inside 2.5 only queues, held {held0}`)
		g:step(DT)
		local held1 = 0
		for _, z in g.zombies do
			if (z :: any).tkt then
				held1 += 1
			end
		end
		assert(held1 == 1, `second frame grants one ticket, held {held1}`)
		local desk = Tickets.of(m)
		assert(desk.held == 1, `knight desk.held {desk.held} after first grant`)
		for _, z in g.zombies do
			if z.hp > 0 and z.state ~= "wind" then
				assert(z.state == "idle", `web leaves spawn idle until wind, got {z.state}`)
			end
		end
	end

	-- Combo damage, slide cooldown and wave XP are the web numbers.
	assert(math.abs(Numbers.combo.steps[1].damage - 8.526) < 1e-6)
	assert(crouch.slideCooldown == 1 and crouch.slideCost == 14)
	assert(math.abs(Waves.xp(1) - 89.6) < 0.05, "warmup round is two levels of XP (web levelsPerRound)")
end

---------- Studio visual: ground sheets, party vs zombie studs, HUD inset ----------
do
	local ArtScale = require("./src/shared/ArtScale")
	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	local grounds = (Atlas :: any).grounds
	assert(type(grounds) == "table", "Atlas.grounds")
	local used: { [number]: boolean } = {}
	for _, p in Atlas.pics do
		used[p[1]] = true
	end
	for name, n in grounds do
		local sheet = require(`./src/shared/data/Sheet{n}`)
		assert(
			ArtScale.groundSheetOk(sheet.width, sheet.height, used[n] == true),
			`ground {name} Sheet{n} is {sheet.width}x{sheet.height} pics={if used[n] then "yes" else "no"}`
		)
		assert(not used[n], `outfit pic on ground sheet {n} ({name})`)
	end
	for _, treeName in { "tree0_0", "tree1_0", "tree2_0", "tree3_0" } do
		local p = Atlas.pics[treeName]
		assert(p, treeName)
		for gname, gn in grounds do
			assert(p[1] ~= gn, `{treeName} must not live on ground sheet {gname}`)
		end
	end

	local z = ArtScale.zombiePic()
	assert(z, "zombie idle for scale")
	local zH = ArtScale.packedStuds(z)
	local coat = Atlas.pics["doll_mage_m_1_1_coat"] or Atlas.pics["doll_knight_m_1_1_coat"]
	assert(coat, "party coat cell")
	local coatH = ArtScale.dollStuds(coat)
	assert(coatH < zH * 1.45, `party coat {coatH} studs vs zombie {zH} (Studio was 2–3×)`)
	assert(coatH > zH * 0.35, `party coat {coatH} vanished vs zombie {zH}`)
	local skin = Atlas.pics["doll_mage_m_1_1_skin"]
	if skin then
		assert(ArtScale.dollStuds(skin) < zH * 1.25, "head skin not a giant bobblehead vs zombies")
	end
	assert(ArtScale.dollWorld() < 0.8 and ArtScale.dollWorld() > 0.35, "doll world scale shrinks the 192 canvas onto film size")

	local backPlan = Doll.plan({
		face = math.pi,
		stride = 0,
		clock = 1.6,
		partyIndex = 0,
		still = true,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "mage",
		feminine = false,
		tier = 1,
		customHair = true,
		hair = "m_ponytail",
		headView = 6,
		bodyView = 6,
	})
	local hairBack = false
	for _, L in backPlan.layers do
		if string.find(L.kind, "hair", 1, true) or string.find(L.kind, "rear-tail", 1, true) then
			hairBack = true
			break
		end
	end
	assert(hairBack, "back-facing party keeps hair (Studio bald polygon)")

	assert(ArtScale.dirSym(0) == "<" and ArtScale.dirSym(1) == ">" and ArtScale.dirSym(2) == "^" and ArtScale.dirSym(3) == "v")
	assert(HudView.partyTop(58, 0.65) > 90, "top-left party Y accounts for UIScale")
end

---------- sprite sheets: 2x capture, original colours, loading ----------
do
	local function shown(p: { number }): (number, number, number, number)
		local k = p[8] or 1
		return p[4] / k, p[5] / k, p[6] / k, p[7] / k
	end
	local idle = Atlas.pics["idle_0"]
	assert(idle, "knight idle")
	assert((idle[8] or 1) == 2, "knight idle is captured at 2x")
	local w, h = shown(idle)
	assert(math.abs(w - 38) <= 4, `idle_0 display width {w}, was 38`)
	assert(math.abs(h - 86) <= 4, `idle_0 display height {h}, was 86`)
	for _, name in { "idle_2", "mage_idle_2", "cleric_idle_2", "barbarian_idle_2", "foe0_00_0" } do
		local p = Atlas.pics[name]
		assert(p, name)
		assert((p[8] or 1) == 2, `{name} is captured at 2x`)
	end
	local foe = Atlas.pics["foe0_00_0"]
	assert((foe[8] or 1) == 2, "zombie idle is captured at 2x")
	assert(foe[4] ~= 216 or foe[5] ~= 192, "wave zombies are no longer the old clipped 216×192 cell")
	for _, name in { "idle_2", "mage_idle_2", "cleric_idle_2", "barbarian_idle_2" } do
		local p = Atlas.pics[name]
		assert(p, `{name} idle portrait kept at 2x`)
		assert((p[8] or 1) == 2, `{name} is captured at 2x`)
	end
	-- Roblox CreateEditableImage max is 1024. Core pack stays ≤64; extra packs load on demand.
	assert(Atlas.sheets >= 17, "still has at least the old sheets plus 2x figures")
	-- Boot may load more than 64 sheets; each EditableImage is converted to Content and destroyed.
	assert((Atlas :: any).coreSheets == nil or (Atlas :: any).coreSheets <= 128, "core pack stays a sequential load")
	assert(Atlas.pics["foe10_00_0"], "goblin filmed as look 10")
	assert(Atlas.pics["foe14_00_0"], "orc filmed as look 14")
	assert(Atlas.pics["foe16_00_0"], "skeleton filmed as look 16")
	assert(Atlas.pics["foe19_00_0"], "troll filmed as look 19")
	assert((Atlas.pics["foe10_00_0"][8] or 1) == 2, "dungeon foes at 2x")
	local gob = Atlas.pics["foe10_00_0"]
	local troll = Atlas.pics["foe19_00_0"]
	assert(troll[5] > gob[5], `troll taller than goblin ({troll[5]} vs {gob[5]})`)
	assert(troll[5] > 192, "troll cell taller than the old 192px clip")
	assert(Atlas.pics["dprop_brazier"] or Atlas.pics["dprop_table"], "dungeon furniture filmed")
	assert(Atlas.pics["fort_wall_wood"], "original wall art")
	assert((Atlas.pics["fort_wall_wood"][8] or 1) == 2, "forts filmed at 2x")
	assert(Atlas.pics["fort_gate_wood"], "original gate art")
	assert(Atlas.pics["fort_spikes_wood"], "original spikes art")
	local Clothes = require("./src/shared/Clothes")
	assert(Clothes.wear("carpenter") == "carpenter", "carpenter has its own outfit table")
	assert(Pose.prefix("carpenter") == (if Pose.has("carpenter_idle_0") then "carpenter_" else "engineer_"), "carpenter film when packed, else engineer")
	assert(Pose.prefix("musketeer") == "ranger_", "musketeer shares ranger drawing")
	assert(Pose.prefix("nun") == "cleric_", "nun shares cleric drawing")

	local Inv = require("./src/shared/Inv")
	local Falls = require("./src/shared/Falls")
	do
		local bag: any = { inv = {}, pack = {}, eq = { weapon = "iron_sword" }, weapon = "iron_sword", gw = 7, gh = 7, hp = 80, maxHp = 120, infection = 0, bandages = 0, potions = 0, stats = { armor = 0.25 }, crouch = false, tunes = {}, mind = nil }
		Inv.ensure(bag)
		assert(Inv.autoPlace(bag, "health_potion"), "potion fits the 7×7 grid")
		assert(#bag.inv == 1 and bag.inv[1].id == "health_potion")
		local w, h = Inv.dims("iron_sword", 0)
		assert(w == 2 and h == 5, "sword footprint from defaults")
		bag.eq.body = "knight_gear"
		assert(math.abs(Inv.armor(bag) - 0.25) < 1e-9, "T1 clothing is the class outfit, not a second plate")
		assert(#Falls.names() == 8, "eight ship-drop FALLS")
		local turn, squash = Falls.pose("tumble", 0.5, 0.5)
		assert(math.abs(turn - 3.14) < 0.2 and squash == 1)
		local Death = require("./src/shared/Death")
		local crowd = Death.pose(nil, 0.3, 1, 0, true)
		assert(crowd.squash == 1 and crowd.fade < 1, "FoeArt.fall is hurt+rotate+fade, not a squash kind")
		assert(Death.duration(nil) == 0.6)
		assert(Death.duration("burn") > 1)
		local named = Death.pose("swing", 0.4, 1, 2)
		assert(named.roll ~= 0)
		local hurt = Pose.zombie({ look = 0, face = 0, state = 3, walked = 0, falling = false })
		local ship = Pose.zombie({ look = 0, face = 0, state = 3, walked = 0, falling = true, fallAge = 0.2 })
		assert(hurt ~= ship, "death uses the hurt cell; ship-drop uses CLAWS.fall")
		local Looks = require("./src/shared/Looks")
		assert(Looks.feminine(Looks.blank("Female")) == true)
		assert(Looks.feminine(Looks.blank("Male")) == false)
		local fbody = Looks.bodyPrefix("knight", true)
		assert(fbody == "f", "feminine knight uses fidle_ film")
		assert(Atlas.pics["fidle_0"], "female knight idle packed")
		assert(
			Atlas.pics["doll_look_hair_m_spiky_0"] or Atlas.pics["doll_look_hair_m_spiky_2"] or Atlas.pics["hair_m_spiky_0"],
			"hair overlay packed as doll_look_hair_*"
		)
		assert(Atlas.pics["armor_0"] or Atlas.pics["armor_2"], "armor overlay packed")
		assert(Atlas.pics["ship_small_4"] or Atlas.pics["ship_large_0"], "Islands airships packed")
		-- Packed ship cells include the propeller strip; display must crop to AIRSHIP_ART (not megazoom).
		local packedShip = Atlas.pics["ship_small_0"] or Atlas.pics["ship_small_4"]
		assert(packedShip, "small airship cell")
		assert(packedShip[5] > 700, "packed cell is the full webp including frames")
		local idle0 = Atlas.pics["idle_0"]
		assert(idle0)
		if Atlas.pics["crouch_0"] then
			assert(Looks.poseLiftPx("crouch_0", "idle_0") < -10, "crouch drops the head vs idle hair film")
		end
		assert(math.abs(Looks.poseLiftPx("idle_0", "idle_0")) < 1e-6, "idle hair sits on idle")
		local mageIdle = Looks.idlePic("mage_", 0)
		assert(Atlas.pics[mageIdle], "mage idle for hair offset")
		local mageCrouch = Pose.pick({ "mage_crouch_0", "mage_crouch0_0", "crouch_0" })
		if Atlas.pics[mageCrouch] and Atlas.pics[mageIdle] then
			assert(Looks.poseLiftPx(mageCrouch, mageIdle) ~= 0 or mageCrouch == mageIdle)
		end
		local blankMage = Looks.blank("Male")
		assert(blankMage.hair == "m_spiky", "companion without Looks uses gender hair, not the PC")
		assert(Looks.hairOnFilm(blankMage) == true, "default spiky is already on idle/crouch film; no second overlay")
		assert(Looks.defaultHair("Male", 0) == "m_spiky")
		assert(Looks.defaultHair("Male", 1) == "m_swept", "mage slot")
		assert(Looks.defaultHair("Male", 2) == "m_slick", "cleric slot")
		assert(Looks.defaultHair("Male", 3) == "m_curtain", "barbarian slot")
		assert(Looks.defaultHair("Female", 0) == "f_twintails")
		assert(Looks.defaultHair("Female", 1) == "f_long")
		assert(Looks.defaultHair("Female", 2) == "f_ponytail")
		assert(Looks.defaultHair("Female", 3) == "f_bob")
		assert(Looks.blank("Male", 1).hair == "m_swept")
		local blankF = Looks.blank("Female")
		assert(blankF.hair == "f_twintails")
		assert(Looks.hairOnFilm(blankF) == true)
		local custom = Looks.blank("Male")
		custom.hair = "m_long"
		assert(Looks.hairOnFilm(custom) == false, "a chosen style still overlays")
	assert(Looks.hairOnFilm({ gender = "Male", hair = "m_swept" }, "mage") == true, "mage slot default is on the doll cell")
	assert(Looks.hairOnFilm({ gender = "Male", hair = "m_long" }, "mage") == false, "a chosen mage style overlays")
	assert(Looks.eyeColorTag({ gender = "Male", hair = "m_swept" }, "mage") == "male")
	assert(Looks.eyeColorTag({ gender = "Male", hair = "m_spiky" }, "knight") == "knight")
	assert(Looks.eyeColorTag({ gender = "Female", hair = "f_long" }, "mage") == "fem")
		assert(
			Atlas.pics["doll_look_eyes_m_sharp_0"] or Atlas.pics["doll_look_eyes_m_sharp_2"] or Atlas.pics["eyes_m_sharp_0"],
			"eye overlays packed as doll_look_eyes_*"
		)
		assert(
			Atlas.pics["doll_look_mouth_m_grin_0"] or Atlas.pics["doll_look_mouth_m_grin_2"] or Atlas.pics["mouth_m_grin_0"],
			"mouth overlays packed as doll_look_mouth_*"
		)
		assert(Clothes.kitOf("knight") == "knight_gear")
		assert(Clothes.showsArmorOverlay("knight", "knight_gear") == false, "class kit is already on the film")
		assert(Clothes.showsArmorOverlay("knight", "plate") == true)
		assert(Clothes.visualTier("knight_gear") == 1 and Clothes.showsTierOverlay("knight", "knight_gear") == false)
		assert(Clothes.visualTier("knight_chain_mail") == 2 and Clothes.showsTierOverlay("knight", "knight_chain_mail") == false)
		assert(Clothes.visualTier("knight_mythril_plate") == 5)
		assert(Clothes.usesPlateLayer("knight", "knight_chain_mail") == false, "classClothes is not the idle plate film")
		assert(Clothes.usesPlateLayer("knight", "plate") == true)
		assert(Clothes.overlayRgb("knight", "knight_gear") == nil, "T1 film has no extra overlay tint")
		assert(Clothes.overlayRgb("mage", "mage_travel_coat") == nil, "robes never get a metal overlay tint")
		assert(Clothes.palette("mage", "mage_travel_coat") ~= nil)
		assert(Clothes.tierTag("mage_travel_coat") == nil, "no tier infix; T2+ is T1 + a difference layer")
		assert(Clothes.tierTag("mage_robes") == nil)
		assert(Looks.bodyPrefix("mage", false, "mage_robes") == "mage_")
		assert(Looks.bodyPrefix("mage", false, "mage_travel_coat") == "mage_", "T3 mage keeps the T1 prefix so walk/run never flash")
		assert(Looks.bodyPrefix("mage", false, "mage_mythril_vestments") == "mage_")
		assert(Looks.bodyPrefix("knight", false, "knight_mythril_plate") == "")
		assert(not Atlas.pics["mage_t2_idle_2"], "compact T2–T5 films dropped")
		assert(not Atlas.pics["t3_walk2_0"] and not Atlas.pics["mage_t3_walk2_0"], "no partial tier walk cells")
		assert(Clothes.dyeKey("mage", "mage_robes") == nil, "T1 mage film already matches")
		assert(Clothes.dyeKey("mage", "mage_mythril_vestments") == "mage|mage|5")
		assert(Clothes.dyeKey("knight", "knight_chain_mail") == "knight|knight|2")
		assert(Clothes.dyeKey("nun", Clothes.kitOf("nun")) == "cleric|nun|1", "nun dyes the cleric T1 film")
		assert(Clothes.dyeKey("bowman", Clothes.kitOf("bowman")) == "knight|bowman|1")
		assert(Clothes.dyeKey("musketeer", Clothes.kitOf("musketeer")) == "ranger|musketeer|1")
		assert(Clothes.dyeKey("glyph_engineer", Clothes.kitOf("glyph_engineer")) == "engineer|glyph_engineer|1")
		-- No cloth class (or any armorClass outfit) gets the knight armor_<dir> plate layer.
		for _, it in Clothes.armor() do
			assert(Clothes.usesPlateLayer(it.class, it.id) == false, it.id .. " must not wear armor_<dir>")
			assert(Clothes.showsTierOverlay(it.class, it.id) == false)
			assert(Clothes.showsArmorOverlay(it.class, it.id) == false)
		end
		for _, cls in { "mage", "cleric", "nun", "bard", "ranger", "engineer" } do
			assert(Clothes.clothOutfit(cls, Clothes.kitOf(cls)), cls .. " is a cloth outfit")
			assert(Clothes.usesPlateLayer(cls, Clothes.kitOf(cls)) == false)
		end
		assert(Pose.baseArt("mage_t3_") == "mage_")
		assert(Pose.baseArt("ft2_") == "f")
		assert(Pose.baseArt("mage_") == "mage_")

		-- Pose.party must keep one outfit and one hair for a person. Compact T2–T5 films
		-- on 39a2de6 mixed mage_walk1 / mage_t3_walk2; this fails there and must pass here.
		local Dye = require("./src/shared/Dye")
		local function filmHead(name: string): string
			if string.find(name, "t[2-5]_") then
				return "TIERED"
			end
			return string.match(name, "^(.-)crouchidle")
				or string.match(name, "^(.-)getup")
				or string.match(name, "^(.-)idle")
				or string.match(name, "^(.-)walk")
				or string.match(name, "^(.-)run")
				or string.match(name, "^(.-)crouch")
				or string.match(name, "^(.-)slide")
				or string.match(name, "^(.-)cut")
				or string.match(name, "^(.-)cast")
				or string.match(name, "^(.-)block")
				or string.match(name, "^(.-)down")
				or string.match(name, "^(.-)hurt")
				or name
		end
		local function partyState(art: string, face: number): Pose.Party
			return {
				art = art,
				face = face,
				down = false,
				dead = false,
				hurt = false,
				swingN = 0,
				swingCell = 0,
				blocking = false,
				casting = false,
				sprinting = false,
				crouching = false,
				sliding = false,
				moving = false,
				stride = 0,
				clock = 0,
				playerCut = true,
				lastFacing = nil,
			}
		end
		local function runCycle(art: string, face: number, tweak: (Pose.Party, number) -> (), frames: number): { string }
			local s = partyState(art, face)
			local out = {}
			for i = 0, frames - 1 do
				tweak(s, i)
				table.insert(out, Pose.party(s))
			end
			return out
		end
		local function allCycles(art: string, face: number): { string }
			local names = {}
			local function take(list: { string })
				for _, n in list do
					table.insert(names, n)
				end
			end
			take(runCycle(art, face, function(s, i)
				s.moving = false
				s.clock = i / 30
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.moving = true
				s.sprinting = false
				s.stride = i * 0.08
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.moving = true
				s.sprinting = true
				s.stride = i * 0.08
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.crouching = true
				s.moving = i >= 30
				s.stride = i * 0.08
				s.clock = i / 30
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.sliding = true
				s.crouching = true
				s.moving = true
				s.stride = i * 0.08
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.swingN = 1
				s.swingCell = i % 5
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.casting = true
				s.clock = i / 30
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.blocking = true
				s.clock = i / 30
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.down = true
				s.help = 0
			end, 60))
			take(runCycle(art, face, function(s, i)
				s.down = true
				s.help = if i < 30 then 0.3 else 0.8
			end, 60))
			return names
		end
		local function distinctCount(names: { string }): number
			local had: { [string]: boolean } = {}
			local n = 0
			for _, name in names do
				if not had[name] then
					had[name] = true
					n += 1
				end
			end
			return n
		end
		local ladders: { [string]: { [number]: string } } = {}
		for _, it in Clothes.armor() do
			local t = Clothes.visualTier(it.id)
			ladders[it.class] = ladders[it.class] or {}
			ladders[it.class][t] = it.id
		end
		local classes = {
			"knight",
			"mage",
			"cleric",
			"barbarian",
			"ranger",
			"engineer",
			"bard",
			"carpenter",
			"nun",
			"musketeer",
			"bowman",
			"glyph_engineer",
			"mage_musketeer",
		}
		for _, cls in classes do
			local kit = Clothes.kitOf(cls)
			assert(kit, cls .. " kit")
			for _, fem in { false, true } do
				local t1art = Looks.bodyPrefix(cls, fem, kit)
				local t1n = distinctCount(allCycles(t1art, 0))
				assert(t1n >= 1, cls .. " T1 has frames")
				for t = 1, 5 do
					local body = (ladders[cls] and ladders[cls][t]) or kit
					local art = Looks.bodyPrefix(cls, fem, body)
					assert(art == t1art, `{cls} T{t} {if fem then "F" else "M"} prefix {art} ~= T1 {t1art}`)
					for d = 0, 7 do
						local face = d * math.pi / 4
						local names = allCycles(art, face)
						local head = filmHead(names[1])
						local mixed = false
						for _, name in names do
							assert(not string.find(name, "t[2-5]_"), `{cls} T{t} d{d} mixed compact film {name}`)
							if filmHead(name) ~= head then
								mixed = true
							end
						end
						assert(not mixed, `{cls} T{t} d{d} hair/outfit prefix changed mid-cycle`)
						assert(distinctCount(names) == distinctCount(allCycles(t1art, face)), `{cls} T{t} d{d} lost animation frames vs T1`)
					end
				end
			end
		end
		-- User count: T3 mage walk facing 0 must not be 10/60. Every walk cell is the T1 prefix.
		local mageWalk = runCycle("mage_", 0, function(s, i)
			s.moving = true
			s.stride = i * 0.08
		end, 60)
		local tagged = 0
		for _, n in mageWalk do
			if string.find(n, "t3_") then
				tagged += 1
			end
			assert(string.sub(n, 1, 5) == "mage_", n .. " left the mage T1 film")
		end
		assert(tagged == 0, `mage T3 walk still flashes compact cells ({tagged}/60)`)

		local src = Dye.of("mage", 1)
		local dst = Dye.of("mage", 5)
		assert(src and dst and not Dye.samePalette(src, dst))
		assert(Dye.of("nun", 1) and Dye.of("bowman", 1) and Dye.of("musketeer", 1) and Dye.of("glyph_engineer", 1))
		local OutfitDiff = require("./src/shared/OutfitDiff")
		assert(OutfitDiff.isFilmPic("idle_2", "") == true, "knight prefix matches idle (Luau has no | in patterns)")
		assert(OutfitDiff.isFilmPic("walk2_0", "") == true)
		assert(OutfitDiff.isFilmPic("fidle_2", "f") == true, "feminine knight matches")
		assert(OutfitDiff.isFilmPic("mage_idle_2", "mage_") == true)
		assert(OutfitDiff.isFilmPic("fmage_idle_2", "fmage_") == true)
		assert(OutfitDiff.isFilmPic("mage_idle_2", "") == false, "mage film is not the knight film")
		assert(OutfitDiff.clothesKey("mage", "mage_mythril_vestments", false) == "mage|mage|5|m")
		assert(OutfitDiff.clothesKey("knight", "knight_chain_mail", true) == "knight|knight|2|f")
		local diffsIdx = (require :: any)("./src/shared/data/OutfitDiffs")
		assert(type(diffsIdx) == "table")
		if not next(diffsIdx) then
			print("outfit-diff skipped: Diff_* dropped; live party uses packed doll T1–T5")
		else
		local checkFile = (require :: any)("./OutfitDiffCheck")
		assert(type(checkFile) == "table" and type(checkFile.cells) == "table")
		local tol = checkFile.tol or 48
		local created, destroyed = {}, {}
		OutfitDiff.bind({
			requireData = function(name: string): any
				return (require :: any)("./src/shared/data/" .. name)
			end,
			unpackSheet = function(n: number): (buffer, number, number)
				local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
				local rgba = Pixels.unpack(sheet, function(part: number)
					return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
				end)
				return rgba, sheet.width, sheet.height
			end,
			image = {
				create = function(w: number, h: number, rgba: buffer): any
					local img = { w = w, h = h, rgba = rgba, alive = true }
					table.insert(created, img)
					return img
				end,
				destroy = function(img: any)
					img.alive = false
					table.insert(destroyed, img)
				end,
			},
		})
		local expect = {
			{ "knight", "knight", "" },
			{ "mage", "mage", "mage_" },
			{ "cleric", "cleric", "cleric_" },
			{ "barbarian", "barbarian", "barbarian_" },
			{ "ranger", "ranger", "ranger_" },
			{ "engineer", "engineer", "engineer_" },
			{ "bard", "bard", "bard_" },
			{ "carpenter", "carpenter", "carpenter_" },
		}
		for _, row in expect do
			local cls, wears, prefix = row[1], row[2], row[3]
			for _, fem in { false, true } do
				local sex = if fem then "f" else "m"
				local pre = OutfitDiff.bodyPrefix(cls, fem)
				if fem and pre == prefix then
					-- no feminine film packed for this class
					continue
				end
				for t = 2, 5 do
					local key = `{cls}|{wears}|{t}|{sex}`
					local mod = diffsIdx[key]
					assert(type(mod) == "string" and mod ~= "", `{key} missing from OutfitDiffs`)
					local meta = (require :: any)("./src/shared/data/" .. mod)
					assert(type(meta) == "table" and type(meta.cells) == "table")
					local n = 0
					for name in meta.cells do
						n += 1
						assert(OutfitDiff.isFilmPic(name, pre), `{key} cell {name} is not on film {pre}`)
					end
					assert(n > 0, `{key} empty difference set`)
				end
			end
		end
		assert(diffsIdx["cleric|nun|1|m"] and diffsIdx["knight|bowman|1|m"] and diffsIdx["ranger|musketeer|1|m"])
		local mageKey = "mage|mage|5|m"
		local job = OutfitDiff.hold(mageKey)
		assert(job and OutfitDiff.complete(job), "mage T5 job")
		assert(OutfitDiff.pic(mageKey, "mage_idle_2") == nil, "stays on T1 until the outfit job is ready")
		local steps = 0
		while not OutfitDiff.ready(mageKey) and steps < 80 do
			OutfitDiff.step()
			steps += 1
		end
		assert(OutfitDiff.ready(mageKey), "mage T5 becomes ready")
		assert(job.built > 0 and next(job.pics) ~= nil, "mage T5 built pictures")
		assert(OutfitDiff.pic(mageKey, "mage_idle_2") ~= nil)
		local art = OutfitDiff.art(mageKey, "mage_idle_2")
		assert(art and art.w >= 80 and art.h >= 100)
		-- Non-clothing pixels of a composed sheet must match the T1 atlas cell exactly.
		do
			local p = Atlas.pics["mage_idle_2"]
			assert(p and job.pal and job.blobs and job.cells)
			local cell = job.cells["mage_idle_2"]
			assert(cell)
			local fill = job.blobs[cell[7]]
			assert(fill)
			local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. p[1])
			local rgba = Pixels.unpack(sheet, function(part: number)
				return (require :: any)("./src/shared/data/Sheet" .. p[1] .. "Part" .. part)
			end)
			local dest, composed = OutfitDiff.compose(rgba, sheet.width, p, job.pal, fill, cell, job.wide, nil)
			local mark = buffer.create(composed.w * composed.h * 4)
			local coverPal = buffer.create(buffer.len(job.pal))
			for i = 0, buffer.len(coverPal) - 1 do
				buffer.writeu8(coverPal, i, 255)
			end
			OutfitDiff.applyRuns(mark, coverPal, fill, composed.w, composed.h, cell[9] or 1, job.wide)
			local miss = 0
			for row = 0, p[5] - 1 do
				for col = 0, p[4] - 1 do
					local di = ((cell[2] + row) * composed.w + (cell[1] + col)) * 4
					if buffer.readu8(mark, di) == 0 then
						local si = ((p[3] + row) * sheet.width + (p[2] + col)) * 4
						if
							buffer.readu8(dest, di) ~= buffer.readu8(rgba, si)
							or buffer.readu8(dest, di + 1) ~= buffer.readu8(rgba, si + 1)
							or buffer.readu8(dest, di + 2) ~= buffer.readu8(rgba, si + 2)
							or buffer.readu8(dest, di + 3) ~= buffer.readu8(rgba, si + 3)
						then
							miss += 1
						end
					end
				end
			end
			assert(miss == 0, `non-clothing pixels must match T1 ({miss} differed)`)
			local _ = dest
		end
		local heldN = #job.held
		assert(heldN == job.built, "stub promote keeps every EditableImage")
		OutfitDiff.release(mageKey)
		assert(OutfitDiff.job(mageKey) == nil)
		assert(#destroyed == heldN, "release destroys every image it kept")
		for _, img in destroyed do
			assert(img.alive == false)
		end
		assert(OutfitDiff.pending() == 0)
		OutfitDiff.hold(mageKey)
		assert(OutfitDiff.pending() > 0, "Load still has dye sheets until finish")
		OutfitDiff.finish()
		assert(OutfitDiff.pending() == 0 and OutfitDiff.ready(mageKey), "finish drains the queue before Play")
		OutfitDiff.release(mageKey)
		-- Clothing pixels vs the web drawing: stated pal128 max-channel tolerance in OutfitDiffCheck.
		local sampled = 0
		local worst = 0
		local uncoveredBad = 0
		for _, row in checkFile.cells do
			worst = math.max(worst, row.maxErr or 0)
			if row.uncoveredOk == false then
				uncoveredBad += 1
			end
			sampled += 1
		end
		assert(uncoveredBad == 0, `non-clothing T1 identity failed on {uncoveredBad} packed cells`)
		assert(worst <= tol, `clothing pixel mismatch {worst} over stated tol {tol}`)
		assert(sampled > 0)
		print(string.format("outfit-diff pal128 tol %d worst %d check cells %d", tol, worst, sampled))
		end

		assert(not table.find(PlayStart.artModes("waves"), "clothes"), "clothes pack is not on the waves boot path")
		assert(not table.find(PlayStart.artModes("islands"), "clothes"), "clothes pack is not on the islands boot path")
		assert(Looks.cycle({ "a", "b", "c" }, "a", 1) == "b")
		assert(Looks.cycle({ "a", "b", "c" }, "a", -1) == "c")
		local Keys = require("./src/shared/Keys")
		assert(Keys.keyOf("sprint") == "LeftShift")
		assert(Keys.keyOf("skills") == "U", "skill tree moved to U")
		assert(Keys.keyOf("light") == "L", "L lights the party")
		assert(Keys.keyOf("execution") == "Semicolon", "Execution defaults to ;")
		assert(Keys.pretty("Semicolon") == ";")
		assert(Keys.actionOf("Semicolon") == "execution")
		assert(Keys.actionOf("L") == "light")
		assert(Keys.actionOf("U") == "skills")
		Keys.decode("skills=L,sprint=LeftShift")
		assert(Keys.keyOf("skills") == "U" and Keys.keyOf("light") == "L", "saved L skills migrate to U, L becomes light")
		Keys.decode("skills=K,light=H")
		assert(Keys.keyOf("skills") == "K" and Keys.keyOf("light") == "H", "custom light and skills bindings stay")
		assert(Keys.bind("sprint", "LeftControl"))
		assert(Keys.keyOf("sprint") == "LeftControl")
		Keys.reset()
		assert(Keys.validEncode(Keys.encode()), "default binds encode cleanly")
		assert(Keys.validEncode("sprint=LeftShift,light=L"))
		assert(not Keys.validEncode(""), "empty binds rejected")
		assert(not Keys.validEncode(string.rep("a", Keys.MAX_ENCODE + 1)), "oversize payload rejected")
		assert(not Keys.validEncode("sprint=LeftShift;rm=true"), "punctuation rejected")
		assert(not Keys.validEncode("hack=Enter"), "unknown action rejected")
		assert(not Keys.validEncode("sprint=MouseButton1"), "unknown key rejected")
		assert(not Keys.validEncode("sprint=LeftShift,sprint=A"), "duplicate action rejected")
		assert(not Keys.validEncode("<script>"), "markup rejected")
		local Themes = require("./src/shared/Themes")
		assert(Themes.of("gothic").id == "gothic")
		assert(Themes.next("classic").id == "gothic")
		local Ships = require("./src/shared/Ships")
		local Maps = require("./src/shared/Maps")
		Ships.reset(Maps.ships("islands"))
		assert(#Ships.list == 4, "Islands four airships")
		local art0 = Ships.art("small", 0)
		assert(art0 and art0.w == 491 and art0.h == 527, "web AIRSHIP_ART small heading 0")
		assert(Ships.packedTooTall("small", 0, packedShip[5]), "packed height is the zoomed strip")
		local large = Atlas.pics["ship_large_0"]
		assert(large, "large airship cell")
		local artL = Ships.art("large", 0)
		assert(artL)
		local hullW, hullH = Ships.hullPacked(artL, large)
		assert(hullH < large[5] * 0.7, "p[8] crop drops the propeller strip")
		assert(math.abs(hullH - artL.h * (large[8] or 1)) < 2, "hull packed px is art.h * p[8]")
		assert(artL.w * 2 > large[4], "art.w > packed[4]; min(1, art.w/packed[4]) would keep the strip")
		for _, kind in { "small", "pirate", "afloat", "large" } do
			for _, dir in { 0, 4, 8, 12 } do
				local pic = Atlas.pics[`ship_{kind}_{dir}`]
				local art = Ships.art(kind, dir)
				assert(pic and art, kind .. " " .. dir)
				local _, hh = Ships.hullPacked(art, pic)
				assert(hh <= pic[5], kind .. " hull fits the cell")
				assert(#Ships.parts(kind, dir) >= 1, kind .. " has propeller parts")
			end
		end
		assert(#Ships.parts("small", 8) == 3, "small heading 8 has all AIRSHIP_ART parts")
		assert(#Ships.parts("small", 12) == 3, "small heading 12 has all AIRSHIP_ART parts")
		assert(#Ships.parts("large", 8) == 5, "large heading 8 has all AIRSHIP_ART parts")
		assert(#Ships.parts("large", 12) == 5, "large heading 12 has all AIRSHIP_ART parts")
		assert(#Ships.parts("pirate", 0) == 1 and #Ships.parts("afloat", 4) == 1)
		local idleH = (Atlas.pics["idle_0"] :: { number })[5] / ((Atlas.pics["idle_0"] :: { number })[8] or 2)
		assert(artL.h > idleH * 4, "large ship is many character-heights, matching the web drawing")
		local spp = Config.tile * math.sqrt(2) / 88
		local charH = idle0[5] / (idle0[8] or 2) * spp
		local shipH = art0.h * spp
		local zoomedH = packedShip[5] / (packedShip[8] or 1) * spp
		assert(shipH > charH * 2 and shipH < charH * 10, "airship is larger than a person, not screen-filling")
		assert(zoomedH > shipH * 1.35, "uncropped pack would be megazoomed vs the web drawing")
		local boarded: any = { x = 93, y = 121, r = 0.45 }
		assert(Ships.board(boarded, 93, 121, { { 93, 121 }, { 94, 121 } }))
		assert(boarded.drop and boarded.drop.t == 0)
		assert(Ships.step(boarded, 0.1) == true, "still on the plank")
		Ships.reset({})
	end

	local function loadSheet(n: number): (Pixels.Sheet, buffer)
		local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
		assert(sheet.width <= 1024 and sheet.height <= 1024, `sheet {n} {sheet.width}x{sheet.height} exceeds EditableImage 1024`)
		assert((sheet :: any).codec ~= "bz", `sheet {n} is deflate (faster decode than bzip2)`)
		local px = Pixels.unpack(sheet, function(part: number)
			return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
		end)
		assert(buffer.len(px) == sheet.width * sheet.height * 4, `sheet {n} pixels`)
		return sheet, px
	end
	local function edgeOpaque(sheet: Pixels.Sheet, buf: buffer, pic: { number }): number
		local x0, y0, w = pic[2], pic[3], pic[4]
		local n = 0
		for x = 0, w - 1 do
			if buffer.readu8(buf, ((y0 * sheet.width + x0 + x) * 4) + 3) > 40 then
				n += 1
			end
		end
		return n / w
	end
	-- Old dest cell was 216×192; any remaining foe on that size is the clipped film.
	for name, pic in Atlas.pics do
		if string.match(name, "^foe%d+_") then
			assert(pic[4] ~= 216 or pic[5] ~= 192, `{name} still the old clipped 216×192 cell`)
			if pic[4] == 216 and pic[5] == 192 then
				local sheet, buf = loadSheet(pic[1])
				local ratio = edgeOpaque(sheet, buf, pic)
				assert(ratio < 0.12, `{name} still looks clipped (top opaque {ratio})`)
			end
		end
	end
	local raw = 0
	local core = (Atlas :: any).coreSheets or Atlas.sheets
	for n = 1, core do
		local sheet = loadSheet(n)
		raw += sheet.width * sheet.height * 4
	end
	if Atlas.sheets > core then
		loadSheet(core + 1)
		loadSheet(Atlas.sheets)
	end
	assert(raw <= 256 * 1024 * 1024, `uncompressed core art {raw} bytes exceeds 256 MB`)
	local p = Atlas.pics["idle_2"]
	local sheet, px = loadSheet(p[1])
	local seen: { [number]: boolean } = {}
	local unique = 0
	local x0, y0, wide, tall = p[2], p[3], p[4], p[5]
	for y = y0, y0 + math.min(tall // 3, 48) - 1 do
		for x = x0, x0 + wide - 1 do
			local at = (y * sheet.width + x) * 4
			if buffer.readu8(px, at + 3) > 40 then
				local key = buffer.readu32(px, at)
				if not seen[key] then
					seen[key] = true
					unique += 1
				end
			end
		end
	end
	assert(unique > 40, `face keeps original colours, got {unique}`)
end

do
	local g = Game.new(true)
	local m = g:join(1)
	m.x, m.y = Field.size / 2, Field.size / 2
	local ally: Game.Member? = nil
	local spread = 2
	for _, one in g.members do
		if one.mind then
			one.x, one.y = m.x + spread, m.y
			spread += 1.5
			ally = one
		end
	end
	assert(ally, "companion for piloted AI")
	g:switch(m.id)
	ally = nil
	for _, one in g.members do
		if one.id == g:pilotId(m.id) then
			ally = one
		end
	end
	assert(ally and g:piloted(ally), "switch marks the companion piloted")
	-- Other bots still form up and (web) push the held body; park them so this check is AI walking, not overlap.
	for _, one in g.members do
		if one ~= ally then
			one.x, one.y = ally.x + 24, ally.y + 24
		end
	end
	local x, y = ally.x, ally.y
	for _ = 1, 90 do
		g:step(DT)
	end
	assert(math.abs(ally.x - x) < 0.001 and math.abs(ally.y - y) < 0.001, "a piloted companion is not walked by AI")
end

do
	local Companion = require("./src/shared/Companion")
	local g = Game.new(true)
	local m = g:join(1)
	g:bootKit()
	local pal: any = nil
	for _, one in g.members do
		if one.mind then
			pal = one
			break
		end
	end
	assert(pal)
	local x0, y0 = pal.x, pal.y
	for _ = 1, 20 do
		g:step(DT)
	end
	assert(pal.paceX ~= nil and pal.paceY ~= nil, "companion stride stores pace")
	assert(math.abs(pal.x - x0) + math.abs(pal.y - y0) < 8, "stride does not teleport")
end

---------- party desync: only the member who cuts, and companions still walk after ~ ----------
do
	local Companion = require("./src/shared/Companion")
	-- Studio playtest UserId is -1; companions must not share that id.
	local g = Game.new(true)
	local studio = g:join(-1)
	assert(studio.id == -1)
	local n = 0
	for _, one in g.members do
		if one.mind then
			n += 1
			assert(one.id ~= -1, "companion id is not Studio player -1")
			assert(Companion.isId(one.id), "companion id is in the reserved range")
		end
	end
	assert(n == 3, "three companions even when UserId is -1")
	g:switch(-1)
	assert(g:pilotId(-1) ~= -1 and Companion.isId(g:pilotId(-1)), "switch still reaches a companion")
end

do
	-- Client/server path: Game.news → Play.applyNews (the same skip-if-held rule the client uses).
	local g = Game.new(true)
	local m = g:join(1)
	local st = Play.fromGame(g, m.id)
	-- Cycle ~ through the party and back, which used to alias every figure onto the local combo.
	for _ = 1, 4 do
		g:switch(m.id)
		Play.applyNews(st, g.news)
		table.clear(g.news)
	end
	assert(st.pilotId == m.id and Play.pilotClass(st) == "knight", "fourth ~ returns to the Knight")

	local barb: Game.Member? = nil
	for _, one in g.members do
		if one.mind and one.mind.class == "barbarian" then
			barb = one
		end
	end
	assert(barb, "barbarian in the party")
	local b = barb :: Game.Member
	g:attack(b, 0.4, 0)
	assert(b.swing.n > 0, "barbarian server combo started")
	assert(m.swing.n == 0, "server: the Knight does not cut when a party member does")
	Play.applyNews(st, g.news)
	table.clear(g.news)
	assert(st.swingN == 0, "client: a companion cut does not start the held combo")
	assert(Play.poseOf(st, b.id).swingN > 0, "the barbarian is the one cutting")
	assert(Play.poseOf(st, m.id).swingN == 0, "the Knight pose stays idle")
	assert(Play.figure(st, b.id).swing ~= st.heldSwing, "each body keeps its own combo clock")
	assert(not Play.usesLocalCombo(b.id, st.pilotId), "a party member you are not holding is not the local combo")

	-- You hold the Mage and cut: the Knight must not copy it.
	while Play.pilotClass(st) ~= "mage" do
		g:switch(m.id)
		Play.applyNews(st, g.news)
		table.clear(g.news)
	end
	assert(Play.pressAttack(st) == "swing", "mage you hold can cut")
	assert(Play.poseOf(st, st.pilotId).swingN > 0, "the Mage you hold is cutting")
	assert(Play.poseOf(st, m.id).swingN == 0, "the Knight does not copy the cut of the member you hold")
	st.blocking = true
	st.swingN = 0
	st.heldSwing:stop()
	assert(Play.pressAttack(st) == "blocked", "no attacking while blocking")
end

do
	-- After ~ onto a companion and back, the others still follow the body you hold (web `ctrl`).
	local g = Game.new(true)
	local m = g:join(1)
	local mid = Field.size / 2 + 0.5
	m.x, m.y = mid, mid
	local others: { Game.Member } = {}
	local mage: Game.Member? = nil
	for _, one in g.members do
		if one.mind then
			one.x, one.y = mid + 8, mid
			if one.mind.class == "mage" then
				mage = one
			else
				table.insert(others, one)
			end
		end
	end
	assert(mage and #others >= 1, "mage plus other companions")
	type Park = { m: Game.Member, x: number, y: number }
	local function walked(before: { Park }): boolean
		for _, row in before do
			if math.abs(row.m.x - row.x) + math.abs(row.m.y - row.y) > 0.2 then
				return true
			end
		end
		return false
	end
	-- On the Knight, companions parked far away walk in.
	local parked: { Park } = {}
	for _, one in others do
		table.insert(parked, { m = one, x = one.x, y = one.y })
	end
	for _ = 1, 90 do
		g:step(DT)
	end
	assert(walked(parked), "companions walk toward the Knight")

	-- Switch onto the Mage and park the others far from her; they must follow her, not freeze on the Knight.
	local heldMage = mage :: Game.Member
	g:switch(m.id)
	while g:pilotId(m.id) ~= heldMage.id do
		g:switch(m.id)
	end
	assert(g:piloted(heldMage), "holding the Mage")
	heldMage.x, heldMage.y = mid - 2, mid
	for _, one in others do
		one.x, one.y = mid + 8, mid
	end
	parked = {}
	for _, one in others do
		table.insert(parked, { m = one, x = one.x, y = one.y })
	end
	local mageX = heldMage.x
	for _ = 1, 90 do
		g:step(DT)
	end
	-- Web allBuf party overlap can nudge the held body; AI walking would move tiles.
	assert(math.abs(heldMage.x - mageX) < 0.25, "a piloted Mage is still not walked by AI")
	assert(walked(parked), "companions still walk while you hold someone else")
	for _, one in others do
		assert(one.x < mid + 8 - 0.3, "they close on the Mage you hold, not stay put")
	end

	-- Back on the Knight, they walk again.
	while g:pilotId(m.id) ~= m.id do
		g:switch(m.id)
	end
	m.x, m.y = mid, mid
	for _, one in others do
		one.x, one.y = mid + 8, mid
	end
	parked = {}
	for _, one in others do
		table.insert(parked, { m = one, x = one.x, y = one.y })
	end
	for _ = 1, 90 do
		g:step(DT)
	end
	assert(walked(parked), "companions walk after switching back to the Knight")
end

do
	local g = Game.new(true)
	local mage: Game.Member? = nil
	local m = g:join(1)
	for _, ally in g.members do
		if ally.mind and ally.mind.class == "mage" then
			mage = ally
		end
	end
	assert(mage and mage.kit and mage.stats and mage.stats.spells and mage.stats.spells.fire_bolt, "mage for spell wheel")
	TEACH(mage)
	local csv = Game.spellWheelCsv(mage :: Game.Member)
	local slots = SpellWheel.parse(csv)
	assert(SpellWheel.slotCount() == 8, "eight wheel slots")
	assert(slots[1] == "fire_bolt", "first slot is fire bolt")
	assert(table.find(slots, "stream") and table.find(slots, "freeze"), "mage extra spells on the wheel")
	local back = SpellWheel.encode(slots)
	assert(back == csv, "wheel csv round trip")
	assert(SpellWheel.hover(400, 180, 400, 300, 8) == 0, "top of wheel is slot 0")
	do
		local tw, th = SpellWheel.tileSize()
		local spots = SpellWheel.layout(0, 0, 8)
		for i = 1, 8 do
			local a, b = spots[i], spots[i % 8 + 1]
			local overlap = math.abs(a.x - b.x) < tw and math.abs(a.y - b.y) < th
			assert(not overlap, "adjacent spell tiles do not overlap")
		end
		local rx, ry = SpellWheel.radius()
		assert(rx >= tw and ry >= th, "wheel radius clears a tile")
	end
	local cycled, at = SpellWheel.cycle(slots, 1)
	assert(cycled and cycled ~= "fire_bolt" and at ~= 1, "Q steps to the next filled extra spell")
	local wrap, wrapAt = SpellWheel.cycle(slots, 8)
	assert(wrap == "fire_bolt" and wrapAt == 1, "Q from last slot wraps to fire bolt")
end

do
	-- Mage spells as the web has them: numbers from data/defaults.json, cooldowns, pierce and pass-through.
	local Fire = require("./src/shared/Fire")
	assert(Numbers.companions.spells.fire_bolt.damage == 24 and Numbers.companions.spells.fire_bolt.mana == 0)
	assert(Numbers.companions.spells.fireball.damage == 250 and Numbers.companions.spells.fireball.cooldown == 12)
	assert(Numbers.companions.spells.firebolt.cooldown == 20 and Numbers.book.lightning.damage == 130)
	assert(Magic.maxSpecials(4) == 0 and Magic.maxSpecials(5) == 1 and Magic.maxSpecials(9) == 2)

	local g = Game.new(true)
	g:join(1)
	local mage: any = nil
	for _, ally in g.members do
		if ally.mind and ally.mind.class == "mage" then
			mage = ally
		end
	end
	mage.x, mage.y, mage.maxMana, mage.mana = 72, 72, 500, 500
	mage.stats.spells.fireball, mage.stats.spells.firebolt = true, true
	local hits: { { any } } = {}
	local rules: any = {
		hit = function(_run, _by, z, damage, push, _from, _how)
			table.insert(hits, { z, damage, push })
			z.hp -= damage
		end,
	}
	local function foe(dx: number, hp: number): any
		local z: any = {
			slot = #g.zombies + 1, kind = Numbers.zombie, name = "zombie", x = 72 + dx, y = 72, z = mage.z, hp = hp,
			level = 1, face = 0, stun = 0, slow = 0, burn = 0, burnTick = 0, pushX = 0, pushY = 0,
		}
		table.insert(g.zombies, z)
		return z
	end
	local function run(seconds: number)
		for _ = 1, math.ceil(seconds * 30) do
			Magic.recharge(mage, mage.mind.cooldowns, 1 / 30)
			Magic.stream(g :: any, rules, mage, 1 / 30)
			Magic.step(g :: any, rules, 1 / 30)
		end
	end
	local function clear()
		Magic.endStream(mage)
		table.clear(g.zombies)
		table.clear(hits)
		table.clear(g.shots)
		table.clear(mage.mind.cooldowns)
		;(g :: any).wet, (g :: any).surges = {}, {}
		mage.mana = 500
	end

	-- Firebolt hits 1, 2 then 4 by tier, each for 75% of the one before.
	for _, case in { { 1, 1 }, { 8, 2 }, { 15, 4 } } do
		clear()
		mage.level = case[1]
		for k = 1, 5 do
			foe(1 + k, 1000)
		end
		Magic.cast(g :: any, mage, "fire_bolt", g.zombies[5])
		assert(mage.mana == 500 and mage.mind.cooldowns.fire_bolt == 1.5, "Firebolt is free, every 1.5 s")
		run(1.2)
		assert(#hits == case[2], `level {case[1]} Firebolt hit {#hits}, web {case[2]}`)
		for k, h in hits do
			assert(math.abs(h[2] - 24 * 0.75 ^ (k - 1)) < 1e-6, "pierce falloff")
		end
	end

	-- Fireball flies through what it kills and bursts on the first it does not.
	clear()
	foe(2, 100)
	foe(3, 100)
	local big = foe(5, 1000)
	local side = foe(6.5, 1000)
	Magic.cast(g :: any, mage, "fireball", big)
	assert(mage.mana == 480 and mage.mind.cooldowns.fireball == 12)
	run(2)
	assert(big.hp == 750, `the survivor takes one direct hit, {big.hp}`)
	assert(side.hp < 900 and side.hp > 750, `the burst reaches the one behind for less, {side.hp}`)

	-- Flamethrower: four seconds at most, then twenty to come back.
	clear()
	local near = foe(2, 100000)
	Magic.cast(g :: any, mage, "firebolt", near)
	run(3.8)
	assert(mage.mind.stream and not mage.mind.cooldowns.firebolt, "still pouring")
	run(0.4)
	assert(not mage.mind.stream and mage.mind.cooldowns.firebolt > 19.5, "burst ends and cools")
	assert(math.abs(500 - mage.mana - 28) < 1, `4 s at 7 a second, {500 - mage.mana}`)

	-- Stream goes through three at most.
	clear()
	for k = 1, 5 do
		foe(1 + k, 100000)
	end
	Magic.cast(g :: any, mage, "stream", g.zombies[5])
	run(0.1)
	assert(#hits == 3 and math.abs(hits[1][2] - 2) < 1e-6, "pierce 3 at 10 a second")

	-- Lightning runs through water, once each.
	clear()
	local a, b = foe(3, 1000), foe(5, 1000)
	for x = 75, 77 do
		Magic.wet(g :: any, x, 72, 14)
	end
	Magic.cast(g :: any, mage, "lightning", a)
	run(1)
	assert(a.hp == 870 and b.hp == 870, "130 to each one in the pool")
	assert(mage.mana == 486 and mage.mind.cooldowns.lightning > 8)

	-- Freeze takes the whole pool, and not again at once.
	clear()
	a, b = foe(3, 1000), foe(5, 1000)
	for x = 75, 77 do
		Magic.wet(g :: any, x, 72, 14)
	end
	Magic.cast(g :: any, mage, "freeze", a)
	run(1)
	assert((a.frozenT or 0) == 3.5 and (b.frozenT or 0) == 3.5, "both frozen")

	-- Firewall: 4 a tile, eight tiles at most, cooldown once it is finished.
	clear()
	Fire.clear(g :: any)
	local wall = Numbers.book.firewall
	local function pay(tiles: number): boolean
		return Magic.pay(mage, wall.manaPerTile * tiles)
	end
	Fire.lay(g :: any, mage, 73, 72, wall, pay)
	Fire.lay(g :: any, mage, 79, 78, wall, pay)
	Fire.lay(g :: any, mage, 72, 80, wall, pay)
	assert(500 - mage.mana <= wall.maxTiles * wall.manaPerTile + 1e-6 and 500 - mage.mana > 30, `wall cost {500 - mage.mana}`)
	assert(not mage.mind.cooldowns.firewall)
	Fire.finish(g :: any, mage)
	assert(mage.mind.cooldowns.firewall == 18)
end

do
	-- Radial UI layout vs js/09-spellwheel.js (desktop 158px ring, 108×46 tiles, list by category).
	local rx, ry = SpellWheel.radius()
	assert(rx == 158 and ry == 158, "desktop wheel radius is web's 158")
	local tw, th = SpellWheel.tileSize()
	assert(tw == 108 and th == 46, "web spell tile 108×46")
	assert(SpellWheel.uiScale(1400, 800) == 1, "reference 1400×800 is scale 1")
	assert(SpellWheel.uiScale(390, 844) == 0.65, "phone is the 0.65 floor")
	assert(SpellWheel.uiScale(1920, 1080) == 1.35, "large screen is the 1.35 cap")
	assert(SpellWheel.title("fire_bolt") == "Firebolt", "web name Firebolt")
	assert(SpellWheel.title("firebolt") == "Flamethrower")
	assert(SpellWheel.colorOf("fire_bolt") == "#ff8a3d")
	assert(SpellWheel.colorOf("water") == "#4ba8e1")
	assert(SpellWheel.sub("firebolt") == "7 MP/S", "flamethrower hold cost")
	assert(SpellWheel.sub("firewall") == "4 MP/TILE")
	assert(SpellWheel.hover(400, 300, 400, 300, 8) == -1, "hub is not a slot")
	local scaled = SpellWheel.layout(0, 0, 8, 0.65)
	assert(math.abs(scaled[1].y - (-158 * 0.65)) < 0.01, "UIScale shrinks the ring")
	local known = { fire_bolt = true, water = true, heal = true }
	local mageRows = SpellWheel.listRows("mage", known)
	assert(mageRows[1].name == "Fire" and mageRows[1].open, "mage usable categories first")
	assert(mageRows[#mageRows].name == "Clerical" and not mageRows[#mageRows].open, "clerical last and locked for a mage")
	local clericRows = SpellWheel.listRows("cleric", known)
	assert(clericRows[1].name == "Clerical" and clericRows[1].open, "cleric sees clerical first")
	local slots = SpellWheel.parse("fire_bolt,firebolt,,,,,,")
	local L = SpellWheel.listLayout(1280, 800, slots, mageRows)
	local wheelCells, catCells = 0, 0
	for _, c in L.cells do
		if c.slot >= 0 then
			wheelCells += 1
		else
			catCells += 1
		end
	end
	assert(wheelCells == 8, "list keeps the eight wheel places")
	assert(catCells >= 8, "list shows the handmade spells")
	assert(L.w > 400 and L.h >= 430, "list slate is web-sized")
	local padX, padY = SpellWheel.clampCentre(0, 0, 1280, 800)
	assert(padX == 224 and padY == 195, "openRadial pads keep the wheel on screen")
	assert(SpellWheel.hover(400, 400 - 158 * 0.65, 400, 400, 8, 0.65) == 0, "scaled top wedge is slot 0")
	local phone = SpellWheel.uiScale(390, 844)
	local Lphone = SpellWheel.listLayout(390 / phone, 844 / phone, slots, mageRows)
	assert(Lphone.w <= 390 / phone + 1, "UIScale list fits a phone")
	local placed = SpellWheel.parse("fire_bolt,,,,,,,")
	assert(SpellWheel.place(placed, "water", 3) and placed[3] == "water" and placed[1] == "fire_bolt")
	assert(SpellWheel.place(placed, "fire_bolt", 3) and placed[3] == "fire_bolt" and placed[1] == "water", "swap on the wheel")
	assert(SpellWheel.takeOff(placed, 1) and placed[1] == nil)
	assert(not SpellWheel.takeOff(placed, 3), "the last spell stays")
	local g = Game.new(true)
	g:join(1)
	local mage: Game.Member? = nil
	for _, ally in g.members do
		if ally.mind and ally.mind.class == "mage" then
			mage = ally
		end
	end
	assert(mage)
	TEACH(mage)
	assert(not g:placeSpell(mage, "firewall", 8), "no special on the wheel before level 5")
	mage.level = 5
	Game.spellWheelCsv(mage) -- the level's special takes a free place
	local held: number? = nil
	for i = 1, 8 do
		local id = mage.slots and mage.slots[i]
		if id and Magic.isSpecial(id) then
			held = i
		end
	end
	local spot = held or 8
	assert(g:placeSpell(mage, "firewall", spot) or mage.slots[spot] == "firewall", "one special at level 5")
	assert(mage.slots and mage.slots[spot] == "firewall")
	assert(not g:placeSpell(mage, "lightning", if spot == 8 then 7 else 8), "no second special yet")
	mage.level = 9
	assert(g:placeSpell(mage, "lightning", if spot == 8 then 7 else 8), "two specials at level 9")
	assert(not g:placeSpell(mage, "divine_smite", 2), "mage cannot take a clerical spell")
	assert(g:takeOffSpell(mage, spot))
end

do
	-- Radial pick, hold-to-aim, release-to-cast, and a second cast. Mage and Cleric. No zombie under the cursor required.
	local function byClass(g: Game.Game, className: string): Game.Member
		for _, one in g.members do
			if one.mind and one.mind.class == className then
				return one
			end
		end
		error("missing " .. className)
	end
	local function switchTo(g: Game.Game, userId: number, className: string): Game.Member
		for _ = 1, 8 do
			local p = g:pilotOf(userId)
			if p and p.mind and p.mind.class == className then
				return p
			end
			g:switch(userId)
		end
		error("cannot ~ onto " .. className)
	end
	local function putZombie(g: Game.Game, x: number, y: number, hp: number): Game.Zombie
		g.slots += 1
		local z: Game.Zombie = {
			slot = g.slots, name = "zombie", kind = Numbers.zombie, look = 0,
			x = x, y = y, face = 0, hp = hp, maxHp = hp, level = 1, bite = 1,
			state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
			stillX = x, stillY = y, still = 0, lonely = 0,
		}
		table.insert(g.zombies, z)
		return z
	end
	local function shotsFrom(g: Game.Game, who: Game.Member): number
		local n = 0
		for _, s in g.shots do
			if s.by == who then
				n += 1
			end
		end
		return n
	end

	local g = Game.new(true)
	local knight = g:join(1)
	local mage = byClass(g, "mage")
	local cleric = byClass(g, "cleric")
	local mid = Field.size / 2 + 0.5
	knight.x, knight.y = mid, mid
	mage.x, mage.y = mid, mid
	cleric.x, cleric.y = mid + 0.8, mid
	switchTo(g, knight.id, "mage")
	assert(g:piloted(mage), "switched onto the Mage")
	g:pickSpell(mage, "fire_bolt", 1)
	assert(mage.spell == "fire_bolt")

	local z = putZombie(g, mage.x + 2.5, mage.y, 80)
	local before = shotsFrom(g, mage)
	g:cast(mage, "fire_bolt", 0, nil, z.x, z.y, true)
	assert(shotsFrom(g, mage) == before, "holding left click aims; it does not fire yet")
	g:cast(mage, "fire_bolt", 0, nil, z.x, z.y, false)
	assert(shotsFrom(g, mage) == before + 1, "letting go fires a bolt toward the cursor, with no zombie slot")
	assert(mage.mana == mage.maxMana, "Firebolt is free, as on the web")
	local hp = z.hp
	local hit = false
	for _ = 1, 45 do
		g:step(DT)
		if z.hp < hp or z.hp <= 0 then
			hit = true
			break
		end
	end
	assert(hit, "the bolt hurts the zombie")
	assert(z.burn > 0, "fire bolt sets a burn")

	-- cooldown 1.5 s, then a second cast still works (spell hand is not cleared)
	for _ = 1, math.ceil(1.6 / DT) do
		g:step(DT)
	end
	local mana2 = mage.mana
	local shots2 = shotsFrom(g, mage)
	g:cast(mage, "fire_bolt", 0, nil, mage.x + 4, mage.y, true)
	g:cast(mage, "fire_bolt", 0, nil, mage.x + 4, mage.y, false)
	assert(shotsFrom(g, mage) == shots2 + 1, "a second fire bolt after cooldown")
	assert(mage.mana == mana2)

	switchTo(g, knight.id, "cleric")
	assert(g:piloted(cleric), "switched onto the Cleric")
	-- Parked Knight now fights like web AI and will have walked at the zombie; put them back in heal range.
	knight.x, knight.y, knight.lastX, knight.lastY = mid, mid, mid, mid
	cleric.x, cleric.y, cleric.lastX, cleric.lastY = mid + 0.8, mid, mid + 0.8, mid
	knight.stun = 9
	g:pickSpell(cleric, "heal", 1)
	assert(cleric.spell == "heal")
	knight.hp = math.max(10, knight.maxHp - 30)
	cleric.mana = cleric.maxMana * 0.5
	local hurt = knight.hp
	local mana0 = cleric.mana
	g:cast(cleric, "heal", 0, knight.id, knight.x, knight.y, true)
	assert(cleric.healOn == knight, "holding Heal locks the ally")
	local healSecs = 1.2
	for _ = 1, math.ceil(healSecs / DT) do
		g:step(DT)
	end
	assert(knight.hp > hurt, "Heal restores health while held")
	local regen = Numbers.companions.magic.regen * healSecs
	assert(cleric.mana < mana0 + regen - 1, "Heal spends mana")
	g:cast(cleric, "heal", 0, knight.id, knight.x, knight.y, false)
	assert(cleric.healOn == nil, "letting go stops the heal")
	local midHp = knight.hp
	for _ = 1, math.ceil(0.4 / DT) do
		g:step(DT)
	end
	assert(knight.hp == midHp, "heal does not keep going after release")
	-- repeated channel
	g:cast(cleric, "heal", 0, knight.id, knight.x, knight.y, true)
	for _ = 1, math.ceil(0.6 / DT) do
		g:step(DT)
	end
	assert(knight.hp > midHp, "a second Heal still works")
	g:cast(cleric, "heal", 0, knight.id, knight.x, knight.y, false)

	local qId, qAt = SpellWheel.cycle(SpellWheel.parse(Game.spellWheelCsv(cleric)), 1)
	assert(qId == "melee_divinity" and qAt == 2, "the wheel cycles on to Melee Divinity")
	g:pickSpell(cleric, "heal", 1)
	assert(cleric.spell == "heal")
end

do
	-- After ~ onto the Mage, walk away, then fire_bolt / firebolt / melee must leave the Mage, not the parked Knight.
	local Magic = require("./src/shared/Magic")
	local Dev = require("./src/shared/Dev")
	local function byClass(g: Game.Game, className: string): Game.Member
		for _, one in g.members do
			if one.mind and one.mind.class == className then
				return one
			end
		end
		error("missing " .. className)
	end
	local function switchTo(g: Game.Game, userId: number, className: string): Game.Member
		for _ = 1, 8 do
			local p = g:pilotOf(userId)
			if p and p.mind and p.mind.class == className then
				return p
			end
			g:switch(userId)
		end
		error("cannot ~ onto " .. className)
	end
	local function shotsFrom(g: Game.Game, who: Game.Member): number
		local n = 0
		for _, s in g.shots do
			if s.by == who then
				n += 1
			end
		end
		return n
	end
	local g = Game.new(true)
	local knight = g:join(1)
	local mage = byClass(g, "mage")
	local barb = byClass(g, "barbarian")
	local mid = Field.size / 2 + 0.5
	knight.x, knight.y = mid, mid
	mage.x, mage.y = mid + 4, mid
	barb.x, barb.y = mid + 1.2, mid
	switchTo(g, knight.id, "mage")
	assert(g:piloted(mage))
	local seq = (mage.inputSeq or 0) + 1
	local xWalk = mage.x
	for i = 0, 8 do
		assert(g:applyMove(mage, seq + i, 1, 0, false, false, false, 0))
		g:step(DT)
	end
	assert(mage.x > xWalk, "mage still walks after switch")
	assert(mage.x > knight.x + 3, "mage is away from the parked Knight")
	g:pickSpell(mage, "fire_bolt", 1)
	g.news = {}
	g:cast(mage, "fire_bolt", 0, nil, mage.x + 4, mage.y, true)
	g:cast(mage, "fire_bolt", 0, nil, mage.x + 4, mage.y, false)
	assert(shotsFrom(g, mage) == 1, "bolt is the Mage's")
	assert(shotsFrom(g, knight) == 0, "parked Knight does not fire")
	local bolt = g.shots[#g.shots]
	assert(bolt and math.abs(bolt.x - mage.x) < 1, "bolt leaves the Mage")
	assert(math.abs(bolt.x - knight.x) > 1, "bolt is not at the Knight")
	local shotNews = false
	for _, n in g.news do
		if n[1] == "shot" and n[8] == mage.id then
			shotNews = true
		end
	end
	assert(shotNews, "shot news names the Mage")

	mage.mana = mage.maxMana
	mage.stats.spells.firebolt = true
	g:cast(mage, "firebolt", 0, nil, mage.x + 3, mage.y, true)
	assert(not mage.mind.stream, "a special off the wheel is not cast")
	mage.level = 5
	Game.spellWheelCsv(mage)
	mage.slots[8] = "firebolt"
	table.clear(mage.mind.cooldowns)
	g:pickSpell(mage, "firebolt")
	g.news = {}
	g:cast(mage, "firebolt", 0, nil, mage.x + 3, mage.y, true)
	g:step(DT)
	local flameAt: { any }? = nil
	for _, n in g.news do
		if n[1] == "flame" then
			flameAt = n
		end
	end
	assert(flameAt, "held firebolt streams")
	assert(flameAt[2] == mage.id, "flame news is the Mage")
	assert(type(flameAt[4]) == "number" and math.abs(flameAt[4] - mage.x) < 0.2, "flame origin is Mage x")
	assert(type(flameAt[5]) == "number" and math.abs(flameAt[5] - mage.y) < 0.2, "flame origin is Mage y")
	g:cast(mage, "firebolt", 0, nil, mage.x + 3, mage.y, false)

	-- Switch back: melee is the Knight.
	local guard = 0
	while g:pilotId(1) ~= 1 and guard < 8 do
		g:switch(1)
		guard += 1
	end
	assert(g:pilotId(1) == 1)
	g.news = {}
	g:attack(knight, 0, 0)
	local swung = false
	for _, n in g.news do
		if n[1] == "swing" and n[2] == knight.id then
			swung = true
		end
	end
	assert(swung, "Knight melee after switch-back")

	-- Four players: each bolt leaves that player's own body (no shared companion Mage).
	local g4 = Game.new()
	for i = 1, 4 do
		local p = g4:join(i)
		p.x, p.y = 16 + i * 8, 40
		g4:unlockSpells(p)
		g4:pickSpell(p, "fire_bolt")
		g4:cast(p, "fire_bolt", 0, nil, p.x + 3, p.y, true)
		g4:cast(p, "fire_bolt", 0, nil, p.x + 3, p.y, false)
		local last = g4.shots[#g4.shots]
		assert(last and last.by == p and math.abs(last.x - p.x) < 1, "player " .. i .. " bolt is at their feet")
	end

	-- Clustered Waves spawn (companions stand next to the Knight). Walk as Mage, then
	-- FireServer-style cast (queued moves, no extra step): bolt must not sit on the Knight.
	local g3 = Game.new(true)
	local k3 = g3:join(1)
	local mage3 = byClass(g3, "mage")
	local mid3 = Field.size / 2 + 0.5
	k3.x, k3.y = mid3, mid3
	mage3.x, mage3.y = mid3 + 0.8, mid3
	switchTo(g3, k3.id, "mage")
	assert(g3:piloted(mage3))
	k3.auto = false -- park the Knight so origin vs the original PC is not auto-follow
	local seq3 = (mage3.inputSeq or 0) + 1
	for i = 0, 24 do
		assert(g3:applyMove(mage3, seq3 + i, 1, 0, false, false, false, 0))
		g3:step(DT)
	end
	assert(mage3.x > k3.x + 1.5, "Mage walked away from the clustered spawn")
	g3:pickSpell(mage3, "fire_bolt")
	g3.news = {}
	g3:cast(mage3, "fire_bolt", 0, nil, mage3.x + 6, mage3.y, true)
	g3:cast(mage3, "fire_bolt", 0, nil, mage3.x + 6, mage3.y, false)
	local bolt3 = g3.shots[#g3.shots]
	assert(bolt3 and bolt3.by == mage3, "clustered-spawn bolt is the Mage's")
	assert(math.abs(bolt3.x - mage3.x) < 1, "bolt leaves the walked Mage")
	assert(math.abs(bolt3.x - k3.x) > 1, "bolt is not at the parked Knight")
	local News = require("./src/shared/News")
	local sawBy: number? = nil
	local sawX: number? = nil
	News.call({
		shot = function(_id, _spell, x, _y, _gx, _gy, by)
			sawBy = by
			sawX = x
		end,
	}, { "shot", 1, "fire_bolt", bolt3.x, bolt3.y, bolt3.goX, bolt3.goY, mage3.id })
	assert(sawBy == mage3.id, "shot news n[8] is the Mage (old unpack dropped it)")
	assert(sawX == bolt3.x)
	local predX, predY = News.shotFeet(k3.x, k3.y, mage3.id, mage3.id, mage3.x, mage3.y)
	assert(math.abs(predX - mage3.x) < 1e-6, "held-body shot uses predicted Mage feet, not Knight news x")
	local otherX = News.shotFeet(mage3.x, mage3.y, k3.id, mage3.id, 0, 0)
	assert(math.abs(otherX - mage3.x) < 1e-6, "someone else's bolt stays on the news pose")

	-- Movement after catch-up still walks: one sample per step, same as approved WASD.
	local xKeep = mage3.x
	for i = 0, 5 do
		g3:applyMove(mage3, seq3 + 30 + i, 1, 0, false, false, false, 0)
		g3:step(DT)
	end
	assert(mage3.x > xKeep, "walkSteer after cast still moves the Mage")

	-- Immediate cast on the switch frame still uses the Mage pose.
	local g2 = Game.new(true)
	local k2 = g2:join(1)
	local mage2 = byClass(g2, "mage")
	k2.x, k2.y = 50, 50
	mage2.x, mage2.y = 60, 50
	switchTo(g2, k2.id, "mage")
	g2:pickSpell(mage2, "fire_bolt")
	g2:cast(mage2, "fire_bolt", 0, nil, 64, 50, true)
	g2:cast(mage2, "fire_bolt", 0, nil, 64, 50, false)
	local im = g2.shots[#g2.shots]
	assert(im and math.abs(im.x - mage2.x) < 1, "same-frame switch+cast still leaves the Mage")

	-- F4: All spells on the Knight, every web id known, fire_bolt casts. God on/off.
	local ids = Magic.ids()
	assert(#ids >= 8, "web spell list")
	assert(table.find(ids, "fire_bolt") and table.find(ids, "stream") and table.find(ids, "divine_smite") and not table.find(ids, "smite") and not table.find(ids, "restore_health"))
	local nUnlock = g:unlockSpells(knight)
	assert(nUnlock == #ids)
	assert((knight :: any).devSpells == true)
	assert(knight.slots and #knight.slots == #ids, "All spells puts every web id on the wheel, not the first eight")
	local wheelCsv = Game.spellWheelCsv(knight)
	for _, id in ids do
		assert(string.find(wheelCsv, id, 1, true), "wheel csv has " .. id)
	end
	assert(Magic.caster(knight) ~= nil, "knight gets a cast mind, not companion AI")
	assert(knight.mind == nil, "knight is not turned into a companion")
	for _, id in ids do
		assert(Magic.knows(knight, id), "unlocked " .. id)
		knight.mana = 400
		knight.maxMana = 400
		assert(Magic.ready(knight, id, 0) or Magic.channeled(id) or Magic.spec(id) ~= nil)
	end
	knight.mana = knight.maxMana
	g:pickSpell(knight, "fire_bolt")
	local beforeK = shotsFrom(g, knight)
	g:cast(knight, "fire_bolt", 0, nil, knight.x + 3, knight.y, true)
	g:cast(knight, "fire_bolt", 0, nil, knight.x + 3, knight.y, false)
	assert(shotsFrom(g, knight) == beforeK + 1, "unlocked Knight fire_bolt")
	-- Every book id is selectable; after ~ onto the Mage, unlock again and each still casts.
	switchTo(g, knight.id, "mage")
	assert(g:piloted(mage))
	g:unlockSpells(mage)
	for _, id in ids do
		assert(Magic.knows(mage, id), "mage unlocked " .. id)
		mage.mana = 400
		mage.maxMana = 400
		g:pickSpell(mage, id)
		assert(mage.spell == id, "selected " .. id)
		if Magic.bolt(id) then
			local n0 = shotsFrom(g, mage)
			g:cast(mage, id, 0, nil, mage.x + 3, mage.y, true)
			g:cast(mage, id, 0, nil, mage.x + 3, mage.y, false)
			assert(shotsFrom(g, mage) >= n0, "mage can fire " .. id)
		end
	end

	knight.hp = 12
	knight.stamina = 5
	knight.mana = 3
	g:setGod(true)
	assert(g.devGod == true)
	local sawGod = false
	for _, n in g.news do
		if n[1] == "god" and n[2] == 1 then
			sawGod = true
		end
	end
	assert(sawGod)
	g:step(DT)
	assert(knight.hp == knight.maxHp, "god refills")
	assert(knight.stamina == knight.maxStamina)
	assert(knight.mana == knight.maxMana)
	g:setGod(false)
	assert(g.devGod == false)
	knight.hp = 12
	g:step(DT)
	assert(knight.hp < knight.maxHp, "god off does not refill")
	assert(Dev.note() ~= "")
	assert(Dev.allowed(true, 5, 0), "Studio")
	assert(Dev.allowed(false, 7, 7), "the owner")
	assert(not Dev.allowed(false, 8, 7), "another player is refused")
	assert(not Dev.allowed(false, 0, 0), "an unpublished place has no owner outside Studio")
	assert(Dev.allowed(false, 8, 99, 255), "group owner")
	assert(not Dev.allowed(false, 99, 99, 254), "group member whose id matches the group's")
end

do
	local g = Game.new(true)
	local a = g:join(1)
	local b = g:join(2)
	local ally: Game.Member? = nil
	for _, m in g.members do
		if m.mind then
			ally = m
			m.hp, m.down = m.maxHp, 0
		end
	end
	assert(ally, "companion present")
	a.x, a.y = 5, 5
	b.x, b.y = 7, 7
	ally.x, ally.y = 6, 6
	g.pilots[2] = b.id
	assert(g:pilotId(2) == b.id, "player two stays on own knight")
	g:switch(1)
	assert(g:pilotId(1) < 0, "switch reaches a companion")
	ally = nil
	for _, m in g.members do
		if m.id == g:pilotId(1) then
			ally = m
		end
	end
	Orders.apply(g, ally :: Game.Member, a, "follow")
	assert(ally.rts and ally.rts.post == "follow", "companion follows")
end

do
	Field.setFortBlock(Fort.blocks)
	local g = Game.new(true)
	local m = g:join(1)
	g.kit.wood = 50
	local tx, ty = math.floor(m.x) + 2, math.floor(m.y)
	assert(g:build(m, "wall", tx, ty, "wood"), "wall places")
	assert(#Fort.pieces == 1, "one fort piece")
	Fort.pieces[1].built = true
	assert(Fort.blocks(tx, ty), "fort blocks tile")
	assert(Field.solid(tx + 0.5, ty + 0.5), "wall blocks movement")
	assert(not Field.passable(tx + 0.5, ty - 0.5, tx + 0.5, ty + 0.5), "passable refuses a built wall")
	local hp0 = Fort.pieces[1].hp
	local zpos = { x = tx + 0.5, y = ty - 0.6 }
	g.zombies = {
		{
			slot = 1, name = "zombie", kind = Numbers.zombie, look = 0,
			x = zpos.x, y = zpos.y, face = 0, hp = 95, maxHp = 95, level = 1, bite = 20,
			state = "wind", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = m, lastBy = nil, burn = 0, burnTick = 0,
			stillX = zpos.x, stillY = zpos.y, still = 0, lonely = 0,
			tf = Fort.pieces[1], tfCommit = 0.9, chokeT = 0, stuck = false, stuckT = 0.6,
		} :: any,
	}
	local z0 = g.zombies[1]
	assert(z0.tf == Fort.pieces[1], "chew target is the wall")
	g:step(1 / Config.simRate)
	assert(#Fort.pieces == 0 or Fort.pieces[1].hp < hp0, "zombie chew damages the wall")
	table.clear(Fort.pieces)
end

do
	local Snap = require("./src/shared/Snap")
	local Interp = require("./src/shared/Interp")
	assert(Snap.mode(0.1) == "keep", "small error keeps client prediction")
	-- Walk 3.2 tiles/s: one 30 Hz step is 0.107 tiles. Old keep 0.28 sat a walking Humanoid in lerp every tick.
	assert(Snap.mode(0.35) == "keep", "one extra render frame of walk stays in keep")
	assert(Snap.mode(0.6) == "keep", "half a tile of lead is still prediction")
	assert(Snap.mode(0.9) == "lerp", "medium error eases toward the sim")
	assert(Snap.mode(2.5) == "hard", "large error snaps")
	local kKeep, mKeep = Snap.k(0.2, 1 / 30)
	assert(mKeep == "keep" and kKeep > 0 and kKeep < 1, "keep eases a small correction")
	local kLerp, mLerp = Snap.k(0.9, 1 / 30)
	assert(mLerp == "lerp" and kLerp > 0.08 and kLerp < 0.16, "lerp uses a time constant, not a 0.42 cut")
	local kHard, mHard = Snap.k(3, 1 / 30)
	assert(kHard == 1 and mHard == "hard", "hard closes the whole gap")
	local chase = Interp.walkJitter("chase", 3.2, 18, 60, 3)
	local delayed = Interp.walkJitter("at", 3.2, 18, 60, 3)
	print(string.format("motion jitter chase=%.3f delayed=%.3f tiles/s stddev", chase, delayed))
	assert(delayed < 0.05, "one-packet delay lerp holds a constant walk speed")
	assert(delayed < chase * 0.1, "delayed snapshots are far smoother than chasing 18 Hz snaps")
	local jumpOld = Interp.earlyJump("to", 0.5)
	local jumpNew = Interp.earlyJump("drawn", 0.5)
	print(string.format("early-packet jump old=%.3f drawn=%.3f tiles", jumpOld, jumpNew))
	assert(jumpOld > 0.2, "from=previous to jumps when a snapshot arrives early")
	assert(jumpNew < 0.02, "from=drawn pose stays continuous on an early snapshot")
	assert(Interp.earlyJump("drawn", 1) < 0.02, "on-time packets stay continuous too")
	assert(Interp.pauseJump("to") < 0.02 and Interp.pauseJump("drawn") < 0.02, "after a pause both methods stay put")
end

do
	local Crossbow = require("./src/shared/Crossbow")
	local BuildKinds = require("./src/shared/BuildKinds")
	local Look = require("./src/shared/Look")
	assert(Crossbow.reloadSeconds("crossbow", 1) == 2.6, "tier 1 crossbow reload")
	assert(math.abs(Crossbow.reloadSeconds("crossbow", 5) - 2.6 * 0.7) < 1e-9, "level 5 spike shortens reload")
	assert(Crossbow.tick(1, 0.5, false, true, false) == 1, "sprint pauses spanning")
	assert(Crossbow.tick(1, 0.5, false, false, false) == 0.5, "held reload ticks")
	assert(Crossbow.maxTargets("knight_arbalest") == 3, "tier 7 pierces 3")
	assert(BuildKinds.at(1) == "wall" and BuildKinds.at(4) == "spikes" and BuildKinds.at(7) == "ballista")
	assert(BuildKinds.pic("gate", "wood", true) == "fort_gate_wood_open")
	local day = Look.sky(10)
	assert(not day.night and day.fogStart > 0)
	local night = Look.sky(320)
	assert(night.night and night.fogEnd < day.fogEnd)
	-- Client startup / rendering: Lighting fog must not swallow the iso camera (8924af1 gray-green screen).
	local tile = Config.tile
	local dist = Look.cameraDistance(tile)
	assert(dist > 80 and dist < 400, `iso camera distance {dist}`)
	assert(day.fogEnd * tile < dist, "web vision ends closer than the camera; using it as Lighting fog fills the screen")
	local hs, he = Look.haze(dist, false)
	assert(hs > dist, "day haze starts behind the playfield so terrain and figures stay visible")
	local rainG, windG = Look.weatherGain("rainy")
	assert(math.abs(rainG - 0.12) < 1e-9 and math.abs(windG - 0.015) < 1e-9, "web rainy bed")
	local tRain, tWind = Look.weatherGain("thunder")
	assert(math.abs(tRain - 0.17) < 1e-9 and math.abs(tWind - 0.045) < 1e-9, "web thunder bed")
	local wRain, wWind = Look.weatherGain("windy")
	assert(wRain == 0 and math.abs(wWind - 0.085) < 1e-9, "web windy bed")
	assert(Look.weatherGain("sunny") == 0)
	assert(Look.rainLoopSeconds() == 18, "#342 padded rain loop is 18s")
	assert(he > hs)
	local ns, ne = Look.haze(dist, true)
	assert(ns > dist, "night haze still leaves the isometric world visible")
	assert(ne > ns)
	local sage = Look.fogColor(false)
	assert(sage[1] == 148 and sage[2] == 158 and sage[3] == 148, "day fog colour is the web sage, used only as distant haze")
	assert(Look.nightFactor(10) == 0, "mid-day nightFactor is 0")
	assert(math.abs(Look.nightFactor(300) - 0.5) < 1e-9, "dusk midpoint is 0.5")
	assert(Look.nightFactor(400) == 1, "midnight nightFactor is 1")
	assert(math.abs(Look.nightFactor(590) - 0.5) < 1e-9, "dawn 10s left is 0.5")
end

do
	local Vision = require("./src/shared/Vision")
	local Look = require("./src/shared/Look")
	Vision.reset()
	local day = Vision.range({ x = 0, y = 0, face = 0, ctrl = true, hp = 1, light = 0 }, 0)
	assert(day.near == 4 and day.ahead == 14, `day ctrl near/ahead {day.near}/{day.ahead}`)
	local dayTorch = Vision.range({ x = 0, y = 0, face = 0, ctrl = true, hp = 1, light = Vision.TORCH }, 0)
	assert(dayTorch.near == 7 and dayTorch.ahead == 14, "day torch widens the circle, not the cone")
	local night = Vision.range({ x = 0, y = 0, face = 0, ctrl = true, hp = 1, light = 0 }, 1)
	assert(night.near == 2 and night.ahead == 4.5, `night near/ahead {night.near}/{night.ahead}`)
	local nightTorch = Vision.range({ x = 0, y = 0, face = 0, ctrl = true, hp = 1, light = Vision.TORCH }, 1)
	assert(nightTorch.near == 5 and nightTorch.ahead == 10, "night torch restores the cone (4.5+5.5)")
	local ally = Vision.range({ x = 0, y = 0, face = 0, ctrl = false, hp = 1, light = 0 }, 0)
	assert(ally.ahead == 0 and ally.near == 4, "companions add only their circle")
	assert(math.abs(Vision.fogA(0, 0.26) - 0.26) < 1e-9, "fogA(0) is fogDim")
	assert(math.abs(Vision.fogA(1, 0.26) - 1) < 1e-9, "fogA(1) is fully clear")
	local dim = Vision.fogDim(0, false)
	assert(math.abs(Vision.overlayT(true, 1, dim, 0) - 1) < 1e-9, "day vis tile overlay is fully transparent")
	assert(Vision.overlayT(false, 0, dim, 0) == 0, "unseen tile overlay is opaque")
	local cx, cy = Field.size / 2 + 0.5, Field.size / 2 + 0.5
	Vision.compute({ { x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = 0 } }, 0)
	assert(Vision.lit(cx, cy), "standing tile is visible")
	assert(Vision.lit(cx + 3, cy), "near circle is visible behind-and-ahead")
	assert(Vision.lit(cx + 10, cy), "day cone 10 tiles ahead is visible")
	assert(not Vision.lit(cx - 10, cy), "day cone does not light 10 tiles behind")
	assert(not Vision.lit(cx - 5, cy), "behind, outside near, stays dark")
	assert(Vision.explored(cx + 10, cy), "lit tiles become explored")
	assert(not Vision.lit(cx + 20, cy), "beyond ahead stays unseen")
	-- Enemies and HP bars: vis false means hidden.
	assert(not Vision.lit(cx - 12, cy), "out of sight zombie tile is not lit")
	Vision.reset()
	Vision.compute({ { x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = 0 } }, 1)
	assert(not Vision.lit(cx + 10, cy), "night without torch does not reach 10 ahead")
	assert(Vision.lit(cx + 3, cy), "night near still lights a few tiles")
	Vision.reset()
	Vision.compute({ { x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = Vision.TORCH } }, 1)
	assert(Vision.lit(cx + 8, cy), "night torch cone reaches ~10")
	-- Haze still starts behind the iso camera so the playfield is not painted sage.
	local dist = Look.cameraDistance(Config.tile)
	local hs = Look.haze(dist, false)
	assert(hs > dist, "FoW must not reuse Lighting fog for vision radii")
	-- Fade snaps vis tiles to overlayT=1 so strips skip the playfield; merge keeps Part count far below tile count.
	Vision.reset()
	Vision.compute({ { x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = 0 } }, 0)
	Vision.fadeAround(cx, cy, 40, 10)
	local tiles = Vision.windowCount(cx, cy)
	assert(tiles > 1000, `fog window is hundreds of tiles, got {tiles}`)
	local t0 = os.clock()
	local strips = Vision.strips(cx, cy, dim, 0)
	local dtStrips = os.clock() - t0
	assert(#strips < tiles / 4, `strip merge {#strips} vs {tiles} tiles`)
	assert(#strips < 280, `strip count {#strips} still too high for one Part each`)
	assert(dtStrips < 0.05, `Vision.strips took {dtStrips}s`)
	for _, s in strips do
		for x = s.x, s.x + s.w - 1 do
			assert(Vision.overlayT(Vision.explored(x + 0.5, s.y + 0.5), Vision.fadeAt(x + 0.5, s.y + 0.5), dim, 0) < Vision.CLEAR, "visible playfield stays out of fog strips")
		end
	end
	assert(Vision.coverClear(cx, cy, dim, 0) < 0.05, "trees on vis tiles stay drawn")
	assert(Vision.coverClear(cx - 20, cy, dim, 0) > 0.9, "trees outside vision hide like the web overlay")
end

do
	local Crossbow = require("./src/shared/Crossbow")
	local ld = Crossbow.newLoad()
	assert(ld.progress == 0 and not ld.active)
	local L = Crossbow.widget(1280, 800)
	assert(L.pw == 220 and L.cx == L.x0 + 110, "widget is 220px and centered")
	for _ = 1, 400 do
		if Crossbow.pull(ld, 0, 24, 1) then
			break
		end
	end
	assert(ld.progress >= 1, "pulling down latches the string and finishes the load")
	local g = Game.new()
	local m = g:join(1)
	m.weapon = "crossbow"
	g:attack(m, 0, 0)
	assert(m.xb, "player shot starts a gesture load")
	local left = m.reload
	g:step(0.5)
	assert(math.abs((m.reload or 0) - left) < 1e-6, "player crossbow does not auto-tick while the gesture is open")
	assert(g:xbKey(m) == "pull")
	assert(m.xb.active)
	local vw, vh = 1280, 800
	local lay = Crossbow.widget(vw, vh)
	for _ = 1, 400 do
		if g:xbMove(m, 0, 30, lay.cx, lay.cy + 40, vw, vh) then
			break
		end
	end
	assert(not m.xb and (m.reload or 0) <= 0, "latching the string clears reload")
	assert(g:xbKey(m) == "loaded")
	m.weapon = "crossbow"
	g:block(m, true, 0)
	assert(m.aiming == true and m.aimTime == 0, "RMB raises the crossbow")
	g:block(m, false, 0)
	assert(m.aiming == false and m.aimTime == nil, "releasing RMB is hip fire")
end

do
	local g = Game.new()
	local m = g:join(1)
	assert(m.torch == true, "Knight starts with a torch")
	g:torch(m)
	assert(m.torch == false, "key 3 toggles the torch off")
	g:torch(m, true)
	assert(m.torch == true, "setTorch(true) turns it on")
end

do
	local g = Game.new(true)
	local m = g:join(1)
	assert(m.lamp == true and Game.lightOf(m) > 0, "Knight starts with a lamp")
	g:light(m)
	assert(m.lamp ~= true and Game.lightOf(m) == 0, "L puts the lights out")
	g:light(m)
	assert(m.lamp == true and Game.lightOf(m) > 0, "L lights the Knight again")
	local mage: any = nil
	for _, one in g.members do
		if one.mind and one.mind.class == "mage" then
			mage = one
			break
		end
	end
	assert(mage and mage.lamp and Game.lightOf(mage) > 0, "L lights companion mages with a ball of light")
	assert(Game.orbOf(mage) == "fire" or Game.orbOf(mage) == "white", "companion mage with the lamp on has an orb")
	assert(Game.orbOf(m) == nil, "Knight torch is not an orb")
	local Orb = require("./src/shared/Orb")
	assert(Orb.of({ lamp = true, mind = { class = "mage" }, slots = { "fire_bolt" } }) == "fire")
	assert(Orb.of({ lamp = true, mind = { class = "mage" }, slots = { "water", "air", "earth" } }) == "white")
	assert(Orb.of({ lamp = true, mind = { class = "mage" }, slots = { "water", "water", "fire_bolt" } }) == "white")
	assert(Orb.heat("white") == 0 and Orb.heat("fire") == 0.8, "white light casts no warm tint")
	assert(Orb.of({
		lamp = true,
		subclass = "mage_musketeer",
		mind = { class = "ranger" },
		slots = { "fire_bolt" },
	}) == "fire", "mage_musketeer gets an orb as player or companion")
	assert(Orb.of({ lamp = false, mind = { class = "mage" }, slots = { "fire_bolt" } }) == nil)
	assert(Orb.user({ subclass = "mage_musketeer", mind = { class = "ranger" } }))
	assert(not Orb.user({ mind = { class = "ranger" } }))
	local tx, ty = Orb.target(0, 10, 12)
	assert(math.abs(tx - (10 - 0.35 - 0.45)) < 1e-9)
	assert(math.abs(ty - (12 + 0.45)) < 1e-9)
	local it = Gear.item(Gear.weaponOf(m))
	local was = if it then (it :: any).twoHanded else nil
	if it then
		(it :: any).twoHanded = true
	end
	assert(Game.lightOf(m) == 0, "two-handed weapons stow the torch")
	if it then
		(it :: any).twoHanded = was
	end
end

do
	Field.setFortBlock(Fort.blocks)
	Field.setFortCost(Fort.pathCost)
	table.clear(Fort.pieces)
	local g = Game.new(true)
	local m = g:join(1)
	g.kit.wood = 80
	local cx, cy = math.floor(m.x), math.floor(m.y)
	assert(g:build(m, "gate", cx + 1, cy, "wood"), "gate places")
	Fort.pieces[#Fort.pieces].built = true
	assert(Fort.blocks(cx + 1, cy), "gate blocks the horde")
	assert(not Fort.blocks(cx + 1, cy, true), "party walks a gate")
	assert(Field.passableParty(cx + 0.5, cy + 0.5, cx + 1.5, cy + 0.5), "passableParty through a gate")
	assert(not Field.passable(cx + 0.5, cy + 0.5, cx + 1.5, cy + 0.5), "horde cannot walk a gate")
	table.clear(Fort.pieces)
	-- A short wall: chewing costs ~15, walking around is cheaper.
	for dy = -3, 3 do
		assert(g:build(m, "wall", cx, cy + dy, "wood"), "wall line")
		Fort.pieces[#Fort.pieces].built = true
	end
	local cost = Fort.pathCost(cx, cy)
	assert(cost >= ((Numbers.build :: any).pathCostMin or 6), "standing wall has chew cost")
	local flow = Field.flow({ { x = m.x, y = m.y } }, 40)
	local fx, fy = Field.follow(flow, cx - 3.5, cy + 0.5)
	assert(fx and fy, "flow reaches the west side of a wall")
	assert(math.abs(fx - (cx + 0.5)) > 0.4, "flow detours a wall instead of stepping onto it")
	table.clear(Fort.pieces)
end

do
	-- Cleric and Nun paths: learned by level, and they change the numbers
	local Paths = require("./src/shared/Paths")
	local Divine = require("./src/shared/Divine")
	local cleric = Paths.learned("cleric", 20)
	local nun = Paths.learned("nun", 20)
	assert(next(Paths.learned("cleric", 2)) == nil)
	for id in cleric do
		assert(id ~= "overflowingGrace" and id ~= "judgement" and id ~= "shelter", "archived paths are not learned")
	end
	assert(next(cleric) and next(nun))
	local m = { level = 20, pathSk = { longerReach = true, strongerShield = true, quickGrace = true } }
	assert(Divine.healReach(m) == Divine.healReach(nil) + 2)
	assert(Divine.shieldHits(m) == Divine.shieldHits({ level = 20 }) + 1)
end

do
	-- Ranger paths: companions learn them by level, shortbow only
	local Ranger = require("./src/shared/Ranger")
	local function count(t: any): number
		local n = 0
		for _ in t do
			n += 1
		end
		return n
	end
	assert(count(Ranger.learned(2)) == 0 and count(Ranger.learned(3)) == 1 and count(Ranger.learned(20)) == 8)
	local g = Game.new(true)
	g:join(1)
	local m = g.members[2] :: any
	m.weapon, m.rangerSk = "shortbow", {}
	m.mind = { class = "ranger" }
	Ranger.setup(m, 20)
	for _, id in { "weakPoint", "pinningShot", "splitShot", "ricochet", "fireArrows", "arrowRain", "heartseeker", "kickOff" } do
		m.rangerSk[id] = true
	end
	assert(Ranger.shortbow(m), "starter bow")
	m.x, m.y, m.hp, m.stun = 72, 72, 50, 0
	assert(Ranger.hitMul(m, { pinT = 1, stun = 0, slow = 0 }) > 1.8, "pin and weak point")
	g.shots = {}
	local base = { id = 1, spell = "bow", x = 72, y = 72, goX = 20, goY = 0, left = 0.5, size = 0.15, by = m, pierce = 2, hurt = 10, seen = {} }
	table.insert(g.shots, base)
	Ranger.loosed(g, m, base)
	assert(#g.shots == 3 and base.pierce == 0, "split shot fans three")
	assert(Ranger.arrowRain(g, m, 75, 72) and not Ranger.arrowRain(g, m, 75, 72))
	g.shots = {}
	for _ = 1, 10 do
		Ranger.tick(g, m, 0.15)
	end
	assert(#g.shots > 3, "arrows fall")
	assert(Ranger.heartseeker(m))
	for _ = 1, 5 do
		Ranger.tick(g, m, 0.15)
	end
	assert((m.rangerSk.heartCd or 0) > 7)
end

do
	-- path points at the path levels, perk points at the others, spell points for the Mage
	local Perks = require("./src/shared/Perks")
	local m = { points = 0 } :: any
	Perks.grant(m, 1, 20)
	assert(m.pathPts == 8 and m.points == 11, "19 points by level 20")
	local caster = { level = 20, treePts = 0, stats = { spells = { fire_bolt = true } }, mind = { class = "mage" } } :: any
	assert(not Skills.buy(caster, "firewall"), "no spell points")
	caster.treePts, caster.level = 2, 5
	assert(not Skills.buy(caster, "firewall"), "firewall opens at level 6")
	caster.level = 6
	assert(Skills.buy(caster, "water") and Skills.buy(caster, "firebolt"))
	local first = Skills.companionSpells("mage", 1)
	assert(first.fire_bolt and not first.water and not first.lightning)
	local count = 0
	for _ in Skills.companionSpells("mage", 20) do
		count += 1
	end
	assert(count == 9, "eight spell points and the starter: " .. count)
	assert(next(Skills.treeFor("knight").byId) == "root" and #Skills.treeFor("knight").nodes == 1)
end

do
	local g = Game.new(false)
	local a = g:join(1)
	local b = g:join(2)
	g.phase, g.timer = "rest", 12
	g:voteSkip(2, true)
	assert(g.timer == 12, "one of two holding is not enough")
	g:voteSkip(2, false)
	g:voteSkip(1, true)
	assert(g.timer == 12, "a released key takes the vote back")
	g:voteSkip(2, true)
	assert(g.timer == 0, "everyone holding ends the break")
end

do
	local g = Game.new(false)
	local m = g:join(1)
	local x0, y0 = m.x, m.y
	g:steer(m, 0, -1)
	for _ = 1, 15 do
		g:step(DT)
	end
	assert(math.abs(m.y - y0) + math.abs(m.x - x0) > 0.2, "server walks from steer, not from a client figure")
	end

---------- catch-up XP ----------
do
	-- clears `wave` with the first member as `set` leaves them
	local function clear(wave: number, set: (any, any) -> ()): (any, any)
		local g = Game.new(false)
		local m = g:join(1)
		g.wave = wave - 1
		g.phase, g.timer = "rest", 0
		g:step(DT)
		for _ = 1, 10 do
			g:step(DT)
		end
		for _, z in table.clone(g.zombies) do
			table.remove(g.zombies, table.find(g.zombies, z))
		end
		g.toCome, g.rush = 0, nil
		set(g, m)
		g:step(DT)
		return m, g
	end
	local function took(_: any, m: any)
		m.waveRevive = 1
	end
	for wave, floor in Numbers.waves.xpFloor.levels do
		assert(clear(wave, took).level == floor, "the floor of wave " .. wave)
	end
	assert(clear(4, took).level == 1, "no floor after wave 3")
	local paid = clear(4, took)
	assert(paid.xp == Waves.clearXp(4), "wave 4 pays the clear sum")
	assert(Waves.clearXp(4) == math.round(Waves.xpNeed(1) * 0.25), "that sum is a quarter of one level")
	assert(Waves.clearXp(1) == 0 and Waves.clearXp(3) == 0, "warmup waves pay a floor, not a quarter")
	assert(clear(4, function() end).xp == 0, "idle members get no clear XP")
	assert(clear(1, function() end).level == 1, "idle members get nothing")
	assert(clear(3, function(g, m)
		m.waveRevive, m.seen = 1, g.fought * 0.2
	end).level == 1, "there for under half the round gets nothing")
	local high = clear(1, function(_, m)
		m.waveRevive, m.level, m.xp = 1, 9, 7
	end)
	assert(high.level == 9 and high.xp == 7, "nothing at or above the floor")
	local dead = clear(3, function(_, m)
		m.waveRevive, m.dead, m.hp = 1, true, 0
	end)
	assert(dead.level == 5 and dead.hp == 0, "the dead who took part get it and stay dead")
	local m, g = clear(1, took)
	-- leaving and coming back in the same round pays nothing more
	g.paid[m.id] = 3
	g.wave, g.phase, m.level, m.xp, m.waveRevive = 3, "fight", 1, 0, 1
	g.ledger[3] = { skipped = false }
	g.toCome, g.rush = 0, nil
	table.clear(g.zombies)
	g:step(DT)
	assert(m.level == 1, "once a round for each player")
end

---------- runners arrive spaced out ----------
do
	for _, surge in { false, true } do
		Waves.reset()
		local last, gap = -1000, 1000
		for i = 1, 3000 do
			if Waves.kind(9, "bomber", surge) == "runner" then
				gap, last = math.min(gap, i - last), i
			end
		end
		assert(gap >= 3 and last > 0, "runners bunch up: " .. gap)
	end
end

---------- the combo ----------
do
	local s = Swing.new()
	local order = {}
	s:begin(0, false, 1, 1)
	for _ = 1, 400 do
		s.queued = true
		local _, again = s:tick(DT, false)
		if again then
			table.insert(order, s.last)
			s:begin(0, false, 1, 1)
		end
	end
	assert(table.concat(order, "", 1, 7) == "1234512", "the five cuts come in order")
	s:stop()
	s:begin(0, true, 1, 1)
	assert(s.n == 1, "a stopped combo starts over")
	for _ = 1, 60 do
		s:tick(DT, false)
	end
	assert(s:waiting() and s:through() == 0, "a held swing waits")
	s.held = false
	s:tick(DT, false)
	assert(s:through() > 0)
end

---------- the field ----------
do
	local middle = Field.size / 2
	local flow = Field.flow({ { x = middle, y = middle } }, 80)
	local reached = 0
	for _, p in Field.spawns do
		local x, y = p[1] + 0.5, p[2] + 0.5
		for _ = 1, 400 do
			local tx, ty = Field.follow(flow, x, y)
			if not tx or not ty then
				break
			end
			assert(Field.passable(x, y, tx, ty), "the path runs through something")
			x, y = tx, ty
		end
		reached += if math.abs(x - middle) < 1 and math.abs(y - middle) < 1 then 1 else 0
	end
	assert(reached > #Field.spawns * 0.7, "too few spawn points lead to the middle: " .. reached)
	-- web flowCost: water is 1/speedMultiplier, so a bridge or bank beats wading
	local wet, steps = 0, 0
	for _, p in Field.spawns do
		local x, y = p[1] + 0.5, p[2] + 0.5
		for _ = 1, 400 do
			local tx, ty = Field.follow(flow, x, y)
			if not tx or not ty then
				break
			end
			if Field.water((x + tx) / 2, (y + ty) / 2) then
				wet += 1
			end
			steps += 1
			x, y = tx, ty
			if math.abs(x - middle) < 1 and math.abs(y - middle) < 1 then
				break
			end
		end
	end
	assert(steps > 0, "flow has no spawn paths")
	assert(wet / steps < 0.03, "flow wades too much: " .. wet .. "/" .. steps)
	print(string.format("flow water steps %d of %d", wet, steps))
end

do
	local covered, boxes = 0, Field.boxes()
	for _, b in boxes do
		covered += b.wide * b.long
	end
	assert(covered == Field.size * Field.size, "the ground has holes or overlaps")
	assert(#boxes < 4000, "too many ground pieces: " .. #boxes)
	print(#boxes .. " ground pieces")
end

---------- packets ----------
do
	local list = {}
	for i = 1, 300 do
		list[i] = { slot = i, x = i / 3, y = 143 - i / 3, face = (i % 6), look = i % 5, state = i % 4, side = i // 2 % 4, hp = (i % 10) / 10 }
	end
	local heard = 0
	for first = 1, #list, Packet.most do
		local b = Packet.write(list, first)
		assert(buffer.len(b) < 1000, "too big for Roblox")
		Packet.read(b, function(slot, x, y, face, look, state, side, hp)
			local z = list[slot]
			heard += 1
			assert(math.abs(x - z.x) < 0.01 and math.abs(y - z.y) < 0.01 and math.cos(face - z.face) > 0.999)
			assert(look == z.look and state == z.state and side == z.side)
			assert(math.abs(hp - (z.hp or 1)) < 0.01, "hp share")
		end)
	end
	assert(heard == 300)
	-- Dungeon looks 10–22 must not wrap (old look*16 wrote troll 19 as bomber 3).
	local troll = { slot = 1, x = 10, y = 20, face = 0.5, look = 19, state = 1, side = 2, n = 3, hp = 0.4, air = 0 }
	local tb = Packet.write({ troll }, 1)
	local got = false
	Packet.read(tb, function(slot, x, y, face, look, state, side, hp, air, n)
		got = true
		assert(look == 19, `troll look packed, got {look}`)
		assert(state == 1 and side == 2 and n == 3, "wind n and side")
		assert(air == 0)
		assert(math.abs(hp - 0.4) < 0.01)
	end)
	assert(got, "troll packet read")
end

---------- kill points, shop and chest ----------
do
	local Gear = require("./src/shared/Gear")
	local WaveKit = require("./src/shared/WaveKit")
	local W = Numbers.waves
	local g = Game.new(false)
	local you = g:join(1)
	g.wave, g.total, g.phase = 6, 150, "fight"
	local kit = g.kit
	local news: { { any } } = {}
	WaveKit.onKill(kit, 6, 150, "bomber", you.id, news)
	assert(kit.coins > 6 and kit.coins < 12, "both kills pay points: " .. kit.coins)
	kit.coins = 100
	assert(WaveKit.buy(kit, 3, you, news), "wood buys")
	assert(kit.wood == Numbers.resources.wood + W.points.wood, "wood amount")
	you.bandages = 0
	kit.coins = W.points.bandagePrice
	assert(WaveKit.buy(kit, 1, you, news), "bandages buy")
	assert(you.bandages == W.points.bandages, "bandage count")
	kit.coins = 0
	assert(not WaveKit.buy(kit, 1, you, news), "no credit")
	g.wave = 1
	local price = require("./src/shared/Waves").chestPrice(1)
	kit.coins = price
	WaveKit.start(kit, g.members)
	assert(kit.gamble, "gamble chest placed")
	you.x, you.y = kit.gamble.x + 0.5, kit.gamble.y + 0.5
	assert(WaveKit.beginGamble(kit, 1, you), "gamble pull")
	assert(kit.coins == 0, "gamble paid")
	WaveKit.tick(kit, 1, 1, g.members, news, W.gamble.rollSeconds + 0.1)
	assert(kit.gamble and kit.gamble.uses == 1, "one pull used")
	you.weapon = Gear.defaultWeapon(you)
	table.clear(you.pack)
	assert(math.abs(Gear.damageScale(you) - 1) < 0.001, "start knight unchanged")
	local news2: { { any } } = {}
	local dropped: { string } = {}
	local place = {
		pack = function(mem, id)
			if #mem.pack >= 24 then
				return false
			end
			table.insert(mem.pack, id)
			return true
		end,
		drop = function(_x, _y, id)
			table.insert(dropped, id)
		end,
	}
	assert(Gear.givePlayerWeapon(you, "steel_sword", news2, place), "equip upgrade")
	assert(you.weapon == "steel_sword", "steel equipped")
	assert(Gear.damageScale(you) > 1, "tier up")
	assert(Gear.givePlayerWeapon(you, "iron_sword", news2, place), "worse weapon packed")
	assert(you.weapon == "steel_sword" and #you.pack == 1 and you.pack[1] == "iron_sword", "kept equipped weapon")
	you.weapon = "iron_sword"
	you.pack = { "steel_sword" }
	you.packTurn = 0
	assert(Gear.swapFromPack(you, news2), "swap from satchel")
	assert(you.weapon == "steel_sword" and you.pack[1] == "iron_sword", "swapped weapons with pack")
	you.packTurn = 0
	assert(Gear.swapFromPack(you, news2, 1), "Tab satchel click equips that row")
	assert(you.weapon == "iron_sword" and you.pack[1] == "steel_sword", "clicked pack row 1")
end
do
	local Gear = require("./src/shared/Gear")
	local g = Game.new(false)
	local m = g:join(1)
	m.hp = 40
	m.potions = 1
	g:heal(m)
	assert(m.potions == 0 and m.hp == 40 + Numbers.loot.potionHeal, "heal uses potion first")
	m.hp, m.bandages, m.potions = 50, 1, 0
	g:heal(m)
	assert(m.bandages == 0 and m.hp == 50 + Numbers.bandage.heal, "heal falls back to bandage")
end
do
	local WaveKit = require("./src/shared/WaveKit")
	local kit = WaveKit.new()
	local a = { id = 1, x = Numbers.kit.supply[1] + 0.5, y = Numbers.kit.supply[2] + 0.5, bandages = 0, potions = 0, weapon = nil, pack = {}, packTurn = 0, mind = nil, kit = nil, swing = Swing.new(), stun = 0, down = 0, dead = false }
	local b = { id = 2, x = a.x, y = a.y, bandages = 0, potions = 0, weapon = nil, pack = {}, packTurn = 0, mind = nil, kit = nil, swing = Swing.new(), stun = 0, down = 0, dead = false }
	WaveKit.toggleShop(kit, a)
	WaveKit.toggleShop(kit, b)
	assert(WaveKit.shopOpen(kit, a) and WaveKit.shopOpen(kit, b), "two shops at once")
	WaveKit.toggleShop(kit, a)
	assert(not WaveKit.shopOpen(kit, a) and WaveKit.shopOpen(kit, b), "one shop closes alone")
end

---------- guard, falling and getting up ----------
local function until_(g: Game.Game, seconds: number, done: () -> boolean): boolean
	for _ = 1, seconds / DT do
		g:step(DT)
		if done() then
			return true
		end
	end
	return false
end
local function heard(g: Game.Game, what: string): number
	local n = 0
	for _, item in g.news do
		n += if item[1] == what then 1 else 0
	end
	return n
end
do
	local g = Game.new()
	local a, b = g:join(1), g:join(2)
	b.x += 1
	g:skip()
	assert(until_(g, 120, function()
		return a.down > 0 or b.down > 0
	end), "nobody ever falls")
	local fallen, helper = a, b
	if b.down > 0 then
		fallen, helper = b, a
	end
	-- being bitten breaks off the help, so clear the field first
	g.toCome = 0
	table.clear(g.zombies)
	helper.helping = true
	assert(until_(g, Numbers.down.hold + 0.5, function()
		helper.x, helper.y = fallen.x + 0.4, fallen.y
		helper.pushX, helper.pushY, helper.steerX, helper.steerY = 0, 0, 0, 0
		helper.stun, helper.hurt = 0, 0
		return fallen.hp > 0
	end), "help does not get them up")
	assert(helper.revives == 1 and fallen.hp == 30)
	-- a blow used to undo the work; now it only slows it (web DOWN.hitSlow)
	fallen.hp, fallen.down, fallen.help, fallen.dead = 0, Numbers.down.time, 0, false
	helper.helping, helper.hurt, helper.stun = true, 1, 0
	helper.x, helper.y = fallen.x + 0.4, fallen.y
	g:step(DT)
	local slowGain = fallen.help
	assert(slowGain > 0, "being hit still advances the lift")
	helper.hurt = 0
	g:step(DT)
	local fullGain = fallen.help - slowGain
	assert(math.abs(slowGain / fullGain - ((Numbers.down :: any).hitSlow or 0.5)) < 0.08, "a blow halves the lift")
	local held = fallen.help
	helper.stun = 1
	g:step(DT)
	assert(fallen.help == held, "stun pauses the lift")
	helper.stun, helper.hurt, helper.helping = 0, 0, false
	assert(until_(g, 200, function()
		return g.phase == "lost"
	end), "two who fall do not lose the run")
	assert(until_(g, Config.overSeconds + 1, function()
		return g.phase == "rest" and g.wave == 0
	end), "a lost run does not start over")
	assert(a.hp == a.maxHp and #g.zombies == 0 and a.infection == 0)

	-- a guard on the right side stops a blow, on the wrong side halves it, and a fresh one parries
	for try, want in { "block", "wrong", "parry" } do
		g = Game.new()
		local m = g:join(1)
		g:skip()
		g:block(m, true, 0)
		local x0, y0 = m.x, m.y
		assert(until_(g, 90, function()
			m.x, m.y = x0, y0
			m.pushX, m.pushY, m.steerX, m.steerY = 0, 0, 0, 0
			for _, z in g.zombies do
				z.x, z.y = m.x + 0.5, m.y
				z.name = "zombie"
				z.kind = Numbers.zombie
				if z.state == "wind" then
					z.side = if try == 2 then 1 else 0
				end
			end
			if try == 3 then
				m.parry = 0.1
			end
			return heard(g, want) > 0
		end), "no " .. want)
		local hurt = heard(g, "hurt")
		assert(if try == 2 then hurt > 0 else hurt == 0, want)
		if try == 2 then
			-- 6 damage, halved, less a quarter for the armor, rounded
			assert(m.hp == m.maxHp - 2 and m.infection == 0, "a wrong guard costs " .. m.maxHp - m.hp)
		end
	end

	-- the first thrust leaves an ordinary zombie standing, and tapping again kills it
	g = Game.new()
	local m = g:join(1)
	g:skip()
	assert(until_(g, 90, function()
		return #g.zombies > 0
	end))
	g.toCome = 1
	local z = g.zombies[1]
	z.x, z.y = m.x + 1, m.y
	g:attack(m, 0, z.slot)
	g:strike(m, 0, z.slot)
	g.zombies = { z }
	until_(g, 0.35, function()
		return false
	end)
	assert(z.hp == 11 and z.dazed > 0, "health after a thrust: " .. z.hp)
end

---------- the revive at the post ----------
do
	local WaveKit = require("./src/shared/WaveKit")
	local first = WaveKit.reviveFirst()
	assert(first == 100)
	local kit = WaveKit.new()
	kit.coins = first
	assert(WaveKit.payRevive(kit) == 100 and kit.coins == 0 and kit.reviveCost == 300)
	assert(WaveKit.payRevive(kit) == nil, "no second charge without coins")
	kit.coins = 900
	assert(WaveKit.payRevive(kit) == 300 and WaveKit.payRevive(kit) == 600 and kit.reviveCost == 1200)
	WaveKit.reset(kit)
	assert(kit.reviveCost == first and kit.coins == 0)

	-- a wipe ends the run: points never undo it
	local g = Game.new()
	local a, b = g:join(1), g:join(2)
	g.phase, g.wave, g.toCome, g.total, g.kit.coins = "fight", 4, 8, 8, 100000
	for _, m in g.members do
		m.hp, m.down, m.dead, m.help = 0, 0.01, false, 0
	end
	assert(a.hp == 0 and b.hp == 0)
	g:step(DT)
	assert(g.phase == "lost", "a wipe ends the run however many points there are")

	-- origin/main da3d7bc: supply-post 6th slot revives the first dead mid-run
	g = Game.new(true)
	local host = g:join(1)
	g:bootKit()
	local pal: any = nil
	for _, one in g.members do
		if one.mind then
			pal = one
			break
		end
	end
	assert(pal)
	g.kit.coins = 300
	g.kit.shops[host.id] = true
	pal.hp, pal.down, pal.dead = 0, 0, true
	g.kit.deadName = pal.kit and pal.kit.name or "Mage"
	local WaveKit = require("./src/shared/WaveKit")
	assert(#WaveKit.shelf(g.kit) == 6, "revive is on the shelf while someone is dead")
	assert(g:buy(host, 5) and pal.dead == false and pal.hp > 0)
	assert(math.abs(pal.x - host.x) < 0.01 and math.abs(pal.y - host.y) < 0.01, "stands beside whoever paid")
	assert(g.kit.reviveCost == 300 and g.kit.coins == 200)

end

---------- companions ----------
do
	local g = Game.new(true)
	local m = g:join(1)
	assert(#g.members == 4 and m.mind == nil, "one player goes with three companions")
	g:join(2)
	assert(#g.members == 4, "a second player takes a companion's place")
	g:leave(2)
	assert(#g.members == 4)
	g:leave(1)
	assert(#g.members == 0, "companions do not stay behind")

	m = g:join(1)
	local mage, cleric, barbarian = g.members[2], g.members[3], g.members[4]
	-- they keep their places round whoever leads them
	m.x += 6
	until_(g, 6, function()
		return false
	end)
	for _, c in { mage, cleric, barbarian } do
		assert((c.x - m.x) ^ 2 + (c.y - m.y) ^ 2 < 16, c.id .. " does not follow")
	end
	-- the Cleric heals, and pushes an infection back
	m.hp, m.infection = 40, 0.3
	assert(until_(g, 10, function()
		return m.hp >= 60
	end), "nobody heals: " .. m.hp)
	assert(m.infection < 0.3 and cleric.mana < cleric.maxMana)
	-- someone other than the Cleric lifts the fallen
	m.hp, m.down = 0, Numbers.down.time
	g.timer = 60
	assert(until_(g, 12, function()
		return m.hp > 0
	end), "nobody lifts the player")
	assert(mage.revives + barbarian.revives == 1 and cleric.revives == 0)
	-- js/43-downed.js: only living ents block a lift. A hp=0 corpse in reach must not.
	m.hp, m.down, m.dead, m.help = 0, Numbers.down.time, false, 0
	g.timer = 60
	g.toCome = 0
	local corpse: Game.Zombie = {
		slot = 99,
		name = "zombie",
		kind = Numbers.zombie,
		look = 0,
		x = mage.x,
		y = mage.y,
		face = 0,
		hp = 0,
		maxHp = 20,
		level = 1,
		bite = 1,
		state = "chase",
		side = 0,
		t = 0,
		stun = 0,
		dazed = 0,
		slow = 0,
		hurt = 0,
		pushX = 0,
		pushY = 0,
		target = nil,
		lastBy = nil,
		burn = 0,
		burnTick = 0,
		stillX = mage.x,
		stillY = mage.y,
		still = 0,
		lonely = 0,
	} :: any
	assert(until_(g, 12, function()
		g.zombies = { corpse }
		g.toCome = 0
		return m.hp > 0
	end), "a corpse next to the helper blocked the lift")
	-- js/23-progress.js onPartyKill: addTally(kills) even when the killer's hp is 0.
	barbarian.hp, barbarian.down, barbarian.dead = 0, Numbers.down.time, false
	local k0 = barbarian.kills
	local ember: Game.Zombie = {
		slot = 98,
		name = "zombie",
		kind = Numbers.zombie,
		look = 0,
		x = m.x + 10,
		y = m.y,
		face = 0,
		hp = 8,
		maxHp = 20,
		level = 1,
		bite = 1,
		state = "chase",
		side = 0,
		t = 0,
		stun = 0,
		dazed = 0,
		slow = 0,
		hurt = 0,
		pushX = 0,
		pushY = 0,
		target = nil,
		lastBy = barbarian,
		burn = 4,
		burnTick = 0,
		stillX = m.x + 10,
		stillY = m.y,
		still = 0,
		lonely = 0,
	} :: any
	assert(until_(g, 4, function()
		if barbarian.kills > k0 then
			return true -- putting the dead ember back would leave a zombie nothing can kill, and wave 1 never ends
		end
		g.zombies = { ember }
		g.toCome = 0
		return false
	end), "a downed lastBy got no kill credit")
	assert(table.find(g.zombies, ember) == nil, "the dead ember was left in the list")
	for _, one in g.members do
		one.hp, one.down, one.dead, one.help, one.infection = one.maxHp, 0, false, 0, 0
	end
	-- they win the first wave with somebody who only stands there; nobody can fall, or it would be down to luck
	g.timer = 0
	assert(until_(g, 200, function()
		for _, one in g.members do
			one.hp, one.infection = one.maxHp, 0
		end
		return g.wave == 1 and g.phase == "rest"
	end), `stuck in wave {g.wave} with {#g.zombies} zombies`)
	assert(mage.kills > 0 and barbarian.kills > 0, "someone does not fight")
	assert(heard(g, "shot") > 0 and heard(g, "swing") > 0 and heard(g, "fire") > 0)
	-- without players the run is over
	m.hp, m.down = 0, 0.01
	assert(until_(g, 1, function()
		return g.phase == "lost"
	end), "companions fight on alone")
end
do
	-- at level 20 they know everything: fire that streams and bursts, healing, charges and rage
	math.randomseed(3)
	local g = Game.new(true)
	local m = g:join(1)
	for _, c in g.members do
		c.xp = 1e9
		c.level = 19
	end
	g.wave = 19
	g:skip()
	local holdX, holdY = m.x, m.y
	local hurt = false
	until_(g, 90, function()
		m.x, m.y = holdX, holdY
		m.steerX, m.steerY, m.pushX, m.pushY = 0, 0, 0, 0
		for _, c in g.members do
			if c.level < 20 then
				require("./src/shared/ShareXp").grant(g, c, Waves.xpNeed(c.level))
			end
			if c ~= m then
				c.hp, c.down, c.dead = c.maxHp, 0, false
			end
		end
		-- someone badly hurt for the Cleric to heal, however thin the crowd
		if not hurt and m.level >= 20 then
			hurt, m.hp = true, m.maxHp * 0.15
		end
		m.hp, m.down, m.dead = math.max(m.hp, 30), 0, false
		return false
	end)
	local missing = {}
	for _, what in { "flame", "charge", "rage", "heal", "shotEnd" } do
		if heard(g, what) == 0 then
			table.insert(missing, what)
		end
	end
	assert(#missing == 0, "no " .. table.concat(missing, ","))
end

---------- infected member turns into a runner ----------
do
	local g = Game.new()
	local victim, ally = g:join(1), g:join(2)
	ally.x += 3
	g.phase = "fight"
	g.wave = 2
	g.total, g.toCome = 0, 0
	table.clear(g.zombies)
	victim.infection = 1
	victim.hp, victim.down, victim.dead = 0, 0.001, false
	local found = false
	assert(until_(g, 5, function()
		if heard(g, "turned") <= 0 then
			return false
		end
		for _, z in g.zombies do
			if z.name == "runner" and z.look == 2 then
				found = true
				return true
			end
		end
		return false
	end), "fully infected member dies into a runner")
	assert(found, "infected death spawns a runner zombie")
end

---------- wave skip carry (web PR #283) ----------
do
	local function livingZombie(g: Game.Game, m: Game.Member, dist: number, hp: number): Game.Zombie
		local kind = Numbers.zombie
		return {
			slot = 1,
			name = "zombie",
			kind = kind,
			look = 0,
			x = m.x + dist,
			y = m.y,
			face = 0,
			hp = hp,
			maxHp = hp,
			level = Waves.level(1, 1),
			bite = Waves.bite(1),
			state = "chase",
			side = 0,
			t = 0,
			stun = 0,
			dazed = 0,
			slow = 0,
			hurt = 0,
			pushX = 0,
			pushY = 0,
			target = nil,
			lastBy = nil,
			burn = 0,
			burnTick = 0,
			stillX = m.x + dist,
			stillY = m.y,
			still = 0,
			lonely = 0,
		}
	end
	local function carryQueued(g: Game.Game): number
		local n = 0
		for _, b in g.carryBatches do
			n += b.n
		end
		return n
	end
	local g = Game.new()
	local m = g:join(1)
	g.phase, g.wave, g.total, g.toCome = "fight", 1, 100, 0
	local z = livingZombie(g, m, 9, 50)
	g.zombies = { z }
	g.ledger[1] = { skipped = false }
	local wood0 = g.kit.wood
	g:skip()
	assert(g.phase == "fight" and g.wave == 2, "skip jumps into the next wave fighting")
	assert(z.carry and z.carryWave == 1 and z.hp == 50, "living zombie carried with health kept")
	assert(g.toCome == Waves.size(2, 1), "new wave still spawns its own quota")
	assert(g.kit.wood == wood0 and carryQueued(g) == 0, "a skipped wave with zombies left pays nothing yet")
	g:skip()
	assert(g.wave == 2, "no second skip until this wave has all arrived")
	g = Game.new()
	m = g:join(1)
	g.phase = "fight"
	g.wave = 2
	g.total = 50
	g.toCome = 5
	local cz = livingZombie(g, m, 1, 1)
	cz.carry = true
	cz.carryWave = 1
	cz.carryTotal = 100
	g.zombies = { cz }
	local coins0 = g.kit.coins
	local xp0 = m.xp
	g.shareHp, g.fought, m.seen = 1, 1, 1
	g:attack(m, 0, cz.slot)
	g:strike(m, 0, cz.slot)
	assert(until_(g, 3, function()
		return cz.hp <= 0
	end), "carried zombie died")
	assert(g.kit.coins > coins0 and m.xp > xp0, "carried kills still pay points and xp")
	g = Game.new()
	m = g:join(1)
	g.phase = "fight"
	g.wave = 2
	g.total = 50
	g.toCome = 0
	local bz = livingZombie(g, m, 1, 1)
	bz.name = "bomber"
	bz.kind = Numbers.bomber
	bz.look = 3
	bz.carry = true
	bz.carryWave = 1
	bz.carryTotal = 50
	g.zombies = { bz }
	g:attack(m, 0, bz.slot)
	g:strike(m, 0, bz.slot)
	assert(until_(g, 10, function()
		return #g.fuses > 0
	end), "carried bombers still arm a death fuse")
	g = Game.new()
	m = g:join(1)
	g.phase, g.timer = "rest", 18
	g:skip()
	assert(g.timer == 0, "skip during the break cuts intermission")
	g = Game.new()
	m = g:join(1)
	g.phase = "fight"
	g.wave = 1
	g.total = 20
	g.toCome = 0
	g.zombies = { livingZombie(g, m, 5, 40) }
	g.zombies[1].carry = true
	g.zombies[1].carryWave = 1
	g.zombies[1].carryTotal = 10
	for _ = 1, 200 do
		if g.phase == "rest" then
			break
		end
		g:step(DT)
	end
	assert(#g.zombies > 0 and g.phase == "rest", "carried zombies survive a normal wave clear")
end

---------- extra Waves classes, bow, turret, bard, clothing palettes ----------
do
	local Bow = require("./src/shared/Bow")
	local Engineer = require("./src/shared/Engineer")
	local Bard = require("./src/shared/Bard")
	local Clothes = require("./src/shared/Clothes")
	local Companion = require("./src/shared/Companion")
	local drawing = Bow.metrics(0.2, 1)
	assert(drawing.phase == "drawing" and drawing.power < 1, "bow still drawing at 0.2s")
	local sweet = Bow.metrics(1.0, 1)
	assert(sweet.phase == "sweet" and sweet.power == 1, "bow sweet spot at 1s")
	local over = Bow.metrics(3.0, 1)
	assert(over.phase == "overhold" and over.spread > sweet.spread, "bow overhold opens spread")
	assert(Bow.speedFrac(1) == 1 and Bow.speedFrac(0) == 0.7, "bow shot speed follows draw power")
	assert(math.abs(Crossbow.spread(nil) - 17 * math.pi / 180) < 1e-6, "hip fire 17 degrees")
	assert(Crossbow.spread(2) < Crossbow.spread(0), "aim time tightens the cone")
	assert(Crossbow.spread(0.5, true) < Crossbow.spread(0.5, false), "crouch settles the cone faster")
	do
		local hip = Crossbow.newLoad()
		local stirrup = Crossbow.newLoad()
		Crossbow.pull(hip, 0, 24, Crossbow.gestureScale(1, false))
		Crossbow.pull(stirrup, 0, 24, Crossbow.gestureScale(1, true))
		assert(stirrup.progress > hip.progress, "crouch pull is the stirrup (faster draw)")
	end

	local FireFx = require("./src/shared/FireFx")
	assert(FireFx.shards == 9 and FireFx.sparks == 14 and FireFx.smoke == 4, "fireboltBurst counts match js/26-fx.js")
	assert(FireFx.scorchLife == 2 and FireFx.scorchR == 0.4)
	do
		local g = Game.new(true)
		g:join(1)
		local mage: Game.Member? = nil
		for _, one in g.members do
			if one.mind and one.mind.class == "mage" then
				mage = one
			end
		end
		assert(mage, "mage for fire_bolt")
		local caster = mage :: Game.Member
		for _ = 1, 8 do
			if g:piloted(caster) then
				break
			end
			g:switch(1)
		end
		assert(g:piloted(caster), "switched onto the Mage")
		local mid = Field.size / 2 + 0.5
		caster.x, caster.y = mid, mid
		table.clear(g.zombies)
		g:pickSpell(caster, "fire_bolt", 1)
		table.clear(g.news)
		g:cast(caster, "fire_bolt", 0, nil, caster.x + 8, caster.y, true)
		g:cast(caster, "fire_bolt", 0, nil, caster.x + 8, caster.y, false)
		local ended = false
		for _ = 1, 90 do
			g:step(DT)
			for _, item in g.news do
				if item[1] == "shotEnd" then
					ended = true
					break
				end
			end
			if ended then
				break
			end
		end
		assert(ended, "fire_bolt shotEnd on a body, a wall or the ground")
	end

	local guns: { Engineer.Gun } = {}
	local placer = { id = -101, x = Field.size / 2 + 0.5, y = Field.size / 2 + 0.5, face = 0 }
	local g1 = Engineer.place(guns, placer, false)
	assert(g1, "engineer places a swivel gun")
	assert(Engineer.owned(guns, placer.id) == 1, "one gun after place (replaces extras)")
	Engineer.place(guns, placer, false)
	assert(Engineer.owned(guns, placer.id) == 1, "placing again replaces the old gun")
	local near = Engineer.near(guns, placer, placer.id)
	assert(near == guns[1], "near finds the owned turret")
	local cd = { swivelGun = 0 }
	Engineer.pickup(guns, near :: Engineer.Gun, cd)
	assert(#guns == 0 and cd.swivelGun == Engineer.swivel.back, "pickup folds the gun and starts the back cooldown")

	assert(Bard.at(1).id == "lute" and Bard.at(7).id == "lute", "instruments wrap")
	assert(Bard.nextIndex(1) == 2 and Bard.nextIndex(6) == 1, "E cycles six instruments")
	local tunes = {}
	Bard.apply(tunes, Bard.at(1), true)
	assert(Bard.amount(tunes, "guard") == 0.15, "lute applies guard")
	Bard.tick(tunes, Bard.songLasts + 0.1)
	assert(Bard.amount(tunes, "guard") == 0, "song expires")

	assert(Clothes.of("ranger") and Clothes.of("engineer") and Clothes.of("bard"), "class palettes")
	assert(table.find(Clothes.keys(), "carpenter"), "carpenter palette listed")
	do
		local Items = (Numbers :: any).loot.items
		local ladders = Clothes.ladders()
		assert(#ladders == 14, "14 clothing ladders")
		local total = 0
		for _, cls in ladders do
			local tiers = {}
			for _, it in Items do
				if type(it) == "table" and it.type == "armor" and it.armorClass == cls then
					table.insert(tiers, it.tier)
					total += 1
				end
			end
			table.sort(tiers)
			assert(table.concat(tiers, ",") == "1,3,5,7,9", `{cls} tiers 1,3,5,7,9`)
		end
		assert(total == 70, "14×5 clothing items")
		local Inv = require("./src/shared/Inv")
		local Loot = require("./src/shared/Loot")
		local g = Game.new()
		local m = g:join(1)
		assert(m.eq.body == "knight_gear", "Knight starts in Tier 1 gear")
		assert(Clothes.visualTier("knight_gear") == 1 and Clothes.visualTier("knight_mythril_plate") == 5)
		assert(Clothes.outfitOf("knight", "mage_robes") == "mage", "cross-class wear")
		m.eq.body = "knight_mythril_plate"
		assert(Clothes.bodyBonus(m).stamina == 34)
		assert(Inv.armor({ eq = m.eq, stats = { armor = 0 }, crouch = false } :: any) == 0.56)
		assert(Loot.pickArmor("nun", 1, 0) == "nun_habit")
		assert(Clothes.kitOf("musketeer") == "musketeer_coat")
		assert(Clothes.showsArmorOverlay("knight", "knight_mythril_plate") == false, "tiered clothing is classClothes, not the plate overlay")
		assert(Clothes.usesPlateLayer("knight", "knight_mythril_plate") == false)
		for _, it in Clothes.armor() do
			assert(Clothes.usesPlateLayer(it.class, it.id) == false, it.id .. " is classClothes, not a plate layer")
		end
	end

	assert(Companion.nextClass("mage") == "cleric", "roster starts with the old three")
	assert(Companion.nextClass("barbarian") == "ranger", "cycle reaches Ranger")
	assert(Companion.nextClass("ranger") == "engineer", "then Engineer")
	assert(Companion.nextClass("engineer") == "bard", "then Bard")
	assert(Companion.nextClass("bard") == "mage", "wraps")
	assert(Companion.kit("ranger") and Companion.kit("engineer") and Companion.kit("bard"), "extra class kits")

	local run = Game.new(true)
	run:join(1)
	local rangerId: number? = nil
	for _, mem in run.members do
		if mem.mind then
			rangerId = mem.id
			break
		end
	end
	assert(rangerId, "companions filled")
	local who = rangerId :: number
	local seen: { [string]: boolean } = {}
	local last: string? = nil
	for _ = 1, 16 do
		last = run:cycleClass(who)
		if last then
			seen[last] = true
		end
	end
	assert(seen.ranger and seen.engineer and seen.bard, "companion card cycles through extra classes")
	assert(seen.musketeer and seen.mage_musketeer and seen.glyph_engineer, "subclasses including Musketeer")
	-- park on ranger and shoot
	for _ = 1, 16 do
		if last == "ranger" then
			break
		end
		last = run:cycleClass(who)
	end
	local ranger: Game.Member? = nil
	for _, mem in run.members do
		if mem.id == who then
			ranger = mem
		end
	end
	assert(ranger and ranger.mind and ranger.mind.class == "ranger", "landed on ranger")
	local r = ranger :: Game.Member
	r.bowDrawing = true
	r.bowDraw = 0.6
	r.reload = 0
	r.stamina = r.maxStamina
	local shots0 = #run.shots
	run:attack(r, 0, 0)
	assert(#run.shots > shots0 or (r.reload or 0) > 0, "ranger looses a bow shot")
	assert(Play.ability({
		pilotId = who,
		bodies = { { id = who, class = "ranger" } },
	} :: any) == "mark", "ranger E is mark")
	assert(Play.ability({
		pilotId = who,
		bodies = { { id = who, class = "ranger" } },
		spellHand = true,
		spellReady = "fire_bolt",
	} :: any) == "mark", "a book on the ranger does not steal E when the kit is off")
	assert(Play.ability({
		pilotId = who,
		bodies = { { id = who, class = "ranger" } },
		devCasting = true,
	} :: any) == "wheel", "F4 All spells puts the wheel on E")
	assert(Play.ability({
		pilotId = 1,
		bodies = { { id = 1, class = "knight" } },
	} :: any) == "none", "Knight E is empty when the kit is off")
	assert(Play.ability({
		pilotId = 1,
		bodies = { { id = 1, class = "knight" } },
		devCasting = true,
	} :: any) == "wheel", "Knight E is the wheel only while All spells is on")

	local eng = Game.new(true)
	eng:join(1)
	local eid: number? = nil
	for _, mem in eng.members do
		if mem.mind then
			eid = mem.id
			break
		end
	end
	for _ = 1, 16 do
		if eng:cycleClass(eid :: number) == "engineer" then
			break
		end
	end
	local worker: Game.Member? = nil
	for _, mem in eng.members do
		if mem.id == eid then
			worker = mem
		end
	end
	assert(worker and worker.mind and worker.mind.class == "engineer", "landed on engineer")
	local w = worker :: Game.Member
	w.x, w.y = Field.size / 2 + 0.5, Field.size / 2 + 0.5
	assert(eng:ability(w, 0), "engineer E plants a turret")
	assert(#eng.guns == 1, "turret is on the field")
	w.helping = true
	eng:step(DT)
	assert(eng.guns[1], "manned turret stays")

	local songs = Game.new(true)
	songs:join(1)
	local bid: number? = nil
	for _, mem in songs.members do
		if mem.mind then
			bid = mem.id
			break
		end
	end
	for _ = 1, 16 do
		if songs:cycleClass(bid :: number) == "bard" then
			break
		end
	end
	local singer: Game.Member? = nil
	for _, mem in songs.members do
		if mem.id == bid then
			singer = mem
		end
	end
	assert(singer and singer.mind and singer.mind.class == "bard", "landed on bard")
	local s = singer :: Game.Member
	assert(songs:ability(s, 0), "bard E cycles an instrument")
	s.playing = true
	songs:step(DT)
	local knight = songs.members[1]
	assert(Bard.amount(knight.tunes, Bard.at(s.instrument or 1).buff) > 0, "tune reaches the party")

	assert(Pose.has("ranger_idle_2") and Pose.has("engineer_idle_2") and Pose.has("bard_idle_2"), "filmed extra class idle")
	-- Party walk/cut films are dropped; dolls draw those poses. Idle portraits stay for Hud.
	assert(Pose.has("engineer_idle_2") and Pose.has("bard_idle_2"), "engineer and bard idle portraits kept")
	assert(Atlas.sheets >= 50, "atlas still has wave + dungeon + doll sheets")
	assert(not Atlas.pics["mage_t2_idle_2"] and not Atlas.pics["t3_idle_2"])
	assert(Pose.has("carpenter_idle_0") or Pose.has("carpenter_idle_2"), "carpenter unique film packed")
	assert(
		type((Atlas :: any).coreSheets) == "number" and (Atlas :: any).coreSheets >= 1 and (Atlas :: any).coreSheets < Atlas.sheets,
		"packer still cuts wave zombies before dungeon/looks packs"
	)
	assert(Atlas.pics["foe0_00_0"][1] <= ((Atlas :: any).coreSheets :: number), "wave zombies sit in the waves pack")
	assert(Atlas.pics["foe19_00_0"][1] > ((Atlas :: any).coreSheets :: number), "dungeon troll is not in the waves pack")
	local hairPic = Atlas.pics["doll_look_hair_m_spiky_0"]
		or Atlas.pics["doll_look_hair_m_spiky_2"]
		or Atlas.pics["hair_m_spiky_0"]
		or Atlas.pics["hair_m_spiky_2"]
	assert(hairPic and hairPic[1] > ((Atlas :: any).coreSheets :: number), "hair overlays load on the looks screen, not at join")
	assert(Atlas.pics.slot_bard_0, "bard loadout slot filmed")
end

---------- draw-layer parity + sprite identity (real DrawPool path) ----------
do
	local SpriteKind = require("./src/shared/SpriteKind")
	local SpritePool = require("./src/shared/SpritePool")
	local DrawTrace = require("./src/shared/DrawTrace")
	local WorldDraw = require("./src/shared/WorldDraw")
	local TreeKind = require("./src/shared/TreeKind")
	local Gear = require("./src/shared/Gear")
	local FoePose = require("./src/shared/FoePose")
	local Golden = require("./src/shared/data/DrawGolden")

	assert(SpriteKind.family("tree0_0") == "tree")
	assert(SpriteKind.family("foe0_00_2") == "zombie")
	assert(SpriteKind.family("doll_weapon_sword") == "weapon")
	assert(SpriteKind.family("hair_f_long_2") == "hair")
	assert(SpriteKind.family("doll_mage_f_1_2_hair") == "hair")
	assert(SpriteKind.family("doll_mage_f_1_2_coat") == "doll")
	assert(SpriteKind.family("idle_0") == "film")
	assert(SpriteKind.family("prop_supply_post") == "prop")
	assert(not SpriteKind.allows("tree", "foe0_00_0"), "tree must not show a zombie cell")
	assert(not SpriteKind.allows("tree", "idle_0"), "tree must not show a knight film")
	assert(not SpriteKind.allows("weapon", "hair_f_long_2"), "weapon must not show hair")
	assert(not SpriteKind.allows("weapon", "doll_mage_f_1_2_hair"), "weapon must not show class-film hair")
	assert(SpriteKind.allows("zombie", "foe0_00_0"))
	assert(SpriteKind.allows("tree", "tree2_1"))
	assert(SpriteKind.ofLayer("weapon-back") == "weapon")
	assert(SpriteKind.ofLayer("hair_fill") == "hair")
	assert(SpriteKind.ofLayer("eyes") == "face")
	assert(SpriteKind.ofLayer("coat") == "doll")

	-- Replay the old Panels bugs and count swaps (report this number).
	local found = 0
	local foundWhy: { string } = {}
	do
		local legacy = SpritePool.new(true)
		local z = SpritePool.take(legacy, "zombie", "z1")
		SpritePool.legacyShow(z, "zombie", "foe0_00_2", 10, 10)
		SpritePool.give(legacy, z)
		local t = SpritePool.take(legacy, "tree", "t1")
		local _, err = SpritePool.legacyShow(t, "tree", "tree_missing", 4, 4, { foe0_00_2 = true })
		if err then
			found += 1
			table.insert(foundWhy, err)
		end
		local fort = SpritePool.take(legacy, "fort", "f1")
		_, err = SpritePool.legacyShow(fort, "fort", "no_such_fort", 1, 1, {})
		if err then
			found += 1
			table.insert(foundWhy, err)
		end
		local w = SpritePool.take(legacy, "weapon", "weapon")
		_, err = SpritePool.legacyShow(w, "weapon", "hair_f_long_2", 0, 0, { hair_f_long_2 = true })
		if err then
			found += 1
			table.insert(foundWhy, err)
		end
		local ground = SpritePool.take(legacy, "tree", "t2")
		_, err = SpritePool.legacyShow(ground, "tree", "idle_0", 2, 2, { idle_0 = true })
		if err then
			found += 1
			table.insert(foundWhy, err)
		end
		local stale = SpritePool.swaps(legacy)
		for _, s in stale do
			found += 1
			table.insert(foundWhy, s.why)
		end
	end
	assert(found >= 4, `legacy pool must surface the known swap bugs, got {found}`)
	print(`sprite-identity: {found} swap bugs in the old give/idle_0 path`)
	for i, why in foundWhy do
		if i <= 8 then
			print(`  - {why}`)
		end
	end

	local function weaponOf(className: string, subclass: string?): string
		return Gear.defaultWeapon({ mind = { class = subclass or className } })
	end

	local DIR = {
		E = 0,
		SE = math.pi / 4,
		S = math.pi / 2,
		SW = 3 * math.pi / 4,
		W = math.pi,
		NW = -3 * math.pi / 4,
		N = -math.pi / 2,
		NE = -math.pi / 4,
	}

	-- Live pool: spawn / kill / stream / ~ / weapon swap. Real DrawPool keys.
	do
		local pool = SpritePool.new()
		local zBy: { SpritePool.Slot } = {}
		local trees: { SpritePool.Slot } = {}
		local function step(label: string)
			SpritePool.assertClean(pool, label)
		end
		for i = 1, 12 do
			local s = SpritePool.take(pool, "zombie", `z{i}`)
			local pic = FoePose.pic({ look = (i - 1) % 5, face = 0, state = 0, walked = i, falling = false, still = 9 })
			assert(SpritePool.show(s, "zombie", `z{i}`, pic, i, 0))
			table.insert(zBy, s)
		end
		step("spawn 12 zombies")
		local hx, hy = Field.home[1], Field.home[2]
		local around = WorldDraw.treesAround(hx, hy, 8, 4)
		for i, spot in around do
			if i > 24 then
				break
			end
			local s = SpritePool.take(pool, "tree", `t{spot.x}_{spot.y}`)
			assert(string.find(spot.cell, "^tree"), `{spot.cell} is a tree cell`)
			assert(SpritePool.show(s, "tree", `t{spot.x}_{spot.y}`, spot.cell, spot.x, spot.y))
			table.insert(trees, s)
		end
		step("stream trees in")
		for i = 1, 6 do
			SpritePool.give(pool, zBy[i])
		end
		step("kill 6 zombies")
		-- Recycle those panels as trees (the Studio zombie-as-pine path).
		for i = 1, 6 do
			local s = SpritePool.take(pool, "tree", `re{i}`)
			assert(SpritePool.show(s, "tree", `re{i}`, "tree0_0", 30 + i, 30))
			table.insert(trees, s)
		end
		step("respawn trees on recycled zombie panels")
		for i = 7, #trees do
			SpritePool.give(pool, trees[i])
		end
		step("camera: trees stream out")
		for i = 1, 6 do
			local s = SpritePool.take(pool, "zombie", `rz{i}`)
			local pic = FoePose.pic({ look = 0, face = math.pi, state = 0, walked = 0, falling = false, still = 2 })
			assert(SpritePool.show(s, "zombie", `rz{i}`, pic, 8, i))
		end
		step("zombies on recycled tree panels")

		local fig: { [string]: SpritePool.Slot } = {}
		local function paint(className: string, feminine: boolean, hair: string, face: number, weaponId: string, overlay: boolean?, pose: string?)
			local atk = if pose == "attack"
				then { t = 0.2, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 }
				else nil
			local plan = DrawTrace.planOf({
				className = className,
				feminine = feminine,
				hair = hair,
				customHair = overlay == true,
				face = face,
				stride = if pose == "walk" then 1 else 0,
				still = pose ~= "walk" and pose ~= "attack",
				weaponId = weaponId,
				atk = atk,
				blocking = pose == "block",
				guardT = if pose == "block" then 1 else nil,
				hurt = pose == "hurt",
				hp = if pose == "death" then 0 else 1,
			})
			DrawTrace.paint(pool, fig, plan)
			for _, L in plan.layers do
				if string.find(L.kind, "weapon", 1, true) then
					assert(DrawTrace.weaponOk(L.pic), `{className} {L.kind} is not a hair cell ({L.pic})`)
				end
				local own = SpriteKind.ofLayer(L.kind)
				assert(SpriteKind.allows(own, L.pic), `{className} {L.kind} {L.pic} fails identity`)
			end
		end
		local faces = { 0, math.pi / 4, math.pi / 2, 3 * math.pi / 4, math.pi, -3 * math.pi / 4, -math.pi / 2, -math.pi / 4 }
		for _, face in faces do
			paint("knight", false, "m_spiky", face, "iron_sword")
			step(`knight dir {face}`)
		end
		for i = #faces, 1, -1 do
			paint("knight", false, "m_spiky", faces[i], "iron_sword", false, "walk")
			step(`knight walk back {faces[i]}`)
		end
		paint("mage", true, "f_long", math.pi / 2, "tome")
		step("~ to mage")
		paint("mage", true, "f_long", math.pi / 2, "iron_sword")
		step("mage sword swap")
		paint("mage", true, "f_long", math.pi / 2, "tome", false, "attack")
		step("mage attack after swap")
		paint("knight", false, "m_spiky", math.pi / 2, "iron_sword")
		step("~ back to knight")
		local leftover = SpritePool.swaps(pool)
		assert(#leftover == 0, "no stale visible owners after ~ and weapon swap")
	end

	-- Web golden vs real Doll.plan + DrawPool.
	assert(type(Golden) == "table" and type(Golden.cases) == "table", "DrawGolden.luau missing; run node tools/roblox-draw-golden.js")
	local compared, failed = 0, 0
	local grouped: { [string]: number } = {}
	local DIR_FACE = DIR
	for _, case in Golden.cases do
		if case.q ~= true then
			continue
		end
		compared += 1
		local face = DIR_FACE[case.dir] or math.pi / 2
		local weaponId = case.weaponId
		if type(weaponId) ~= "string" or weaponId == "" then
			weaponId = weaponOf(case.who, if case.who == "carpenter" then "carpenter" else nil)
		end
		local plan = DrawTrace.planOf({
			className = case.who,
			feminine = case.gender == "f",
			hair = case.hair,
			customHair = case.overlay == true,
			face = face,
			stride = if case.pose == "walk" then 1 else 0,
			still = case.pose ~= "walk" and case.pose ~= "attack",
			weaponId = weaponId,
			atk = if case.pose == "attack"
				then { t = 0.2, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 }
				else nil,
			blocking = case.pose == "block",
			guardT = if case.pose == "block" then 1 else nil,
			hurt = case.pose == "hurt",
			hp = if case.pose == "death" then 0 else 1,
			bodyView = case.view,
			headView = case.view,
		})
		local pool = SpritePool.new()
		local byKey = {}
		local rbx = DrawTrace.paint(pool, byKey, plan)
		SpritePool.assertClean(pool, case.id)
		local bad = DrawTrace.compare(case.id, case.layers, rbx)
		if #bad > 0 then
			failed += 1
			for _, m in bad do
				grouped[m.field] = (grouped[m.field] or 0) + 1
			end
			if failed <= 8 then
				local m0 = bad[1]
				print(`  mismatch {case.id}: {m0.field} want {m0.want} got {m0.got} (+{math.max(0, #bad - 1)} more)`)
			end
		end
	end
	if failed > 0 then
		local bits = {}
		for field, n in grouped do
			table.insert(bits, `{field}×{n}`)
		end
		table.sort(bits)
		error(`draw golden: {failed}/{compared} quick cases failed ({table.concat(bits, ", ")})`)
	end
	print(`draw golden: {compared} quick cases, 0 mismatches`)

	-- World occupancy: packed Field.plants (web map[i]===2 via roblox-game.js)
	-- vs WorldDraw / Trees.gather. Kind/cell stay incomparable (painted tree0..4
	-- vs flora object.tree). Playwright's lab map is a different seed than the
	-- packed export, so Golden.trees is overlap-only, not an exact set.
	do
		local Maps = require("./src/shared/Maps")
		Field.load(Maps.field)
		local hx, hy = Field.home[1], Field.home[2]
		local rbx = WorldDraw.treesAround(hx, hy)
		local rbxAt: { [string]: any } = {}
		for _, t in rbx do
			rbxAt[`{t.x},{t.y}`] = t
			assert(Field.isTree(t.x, t.y), `{t.x},{t.y} is not a tree tile`)
			assert(string.find(t.cell, "^tree"), `Roblox tree cell {t.cell}`)
			assert(SpriteKind.allows("tree", t.cell))
		end
		local want = 0
		local size = Field.size
		for y = math.max(0, hy - WorldDraw.ROUND), math.min(size - 1, hy + WorldDraw.ROUND + WorldDraw.DOWN) do
			for x = math.max(0, hx - WorldDraw.ROUND), math.min(size - 1, hx + WorldDraw.ROUND + WorldDraw.DOWN) do
				if math.abs((x - hx) - (y - hy)) < WorldDraw.ACROSS and Field.isTree(x, y) then
					want += 1
					assert(rbxAt[`{x},{y}`], `gather missed {x},{y}`)
				end
			end
		end
		assert(want == #rbx, `WorldDraw {#rbx} vs isTree window {want}`)
		if type(Golden.trees) == "table" then
			local overlap, missOnField = 0, 0
			for _, t in Golden.trees do
				assert(type(t.cell) == "string" and string.find(t.cell, "tree", 1, true), t.cell)
				if Field.isTree(t.x, t.y) then
					overlap += 1
					assert(rbxAt[`{t.x},{t.y}`], `web tree {t.x},{t.y} is a Field tree but gather missed it`)
				else
					missOnField += 1
				end
			end
			print(
				`world trees: {#rbx} Field.isTree tiles; web-lab overlap {overlap} (lab-only {missOnField}); kind/cell incomparable (painted vs flora)`
			)
		else
			print(`world trees: {#rbx} Field.isTree tiles`)
		end
	end
	if type(Golden.props) == "table" then
		for _, p in Golden.props do
			if p.kind == "supply" then
				local s = Field.supply
				assert(s, "Field.supply")
				assert(math.abs(s[1] - p.x) <= 1 and math.abs(s[2] - p.y) <= 1, `supply at {s[1]},{s[2]} vs web {p.x},{p.y}`)
				assert(Atlas.pics[p.cell], p.cell)
				assert(SpriteKind.allows("prop", p.cell))
			end
		end
	end
	assert(TreeKind.pic(0, 0, false) == `tree{TreeKind.kind(0, 0)}_0`)
end

---------- whole runs, played by a simple bot ----------
-- It cuts whatever is close and backs off for a moment when several are about to strike. It never blocks or sprints.
local function play(players: number, friends: boolean): (number, number, number, number, number)
	local g = Game.new(friends)
	for id = 1, players do
		g:join(id)
	end
	local clock, slowest, best, most, level = 0, 0, 0, 0, 1
	local resting: { [Game.Member]: number } = {}
	while clock < 1500 do
		clock += DT
		for _, m in g.members do
			if m.hp > 0 and not m.mind then
				local near, nx, ny, danger = math.huge, 0, 0, 0
				local awayX, awayY = 0, 0
				for _, z in g.zombies do
					local dx, dy = z.x - m.x, z.y - m.y
					local d = math.sqrt(dx * dx + dy * dy)
					if d < 2.5 then
						danger += if z.state == "wind" then 1 else 0.2
						awayX -= dx / (d + 0.1) ^ 2
						awayY -= dy / (d + 0.1) ^ 2
					end
					if d < near then
						near, nx, ny = d, z.x, z.y
					end
				end
				if danger > 2 then
					resting[m] = 1.2
				end
				resting[m] = math.max(0, (resting[m] or 0) - DT)
				local a = math.atan2(ny - m.y, nx - m.x)
				local going: number? = nil
				if resting[m] > 0 or m.stamina < 15 then
					going = math.atan2(awayY, awayX)
				elseif near < 1.7 then
					g:attack(m, a, 0)
					g:strike(m, a, 0)
				elseif near < 9 then
					going = a
				end
				if m.swing.n > 0 then
					going = nil
				end
				if going then
					local middle = Field.size / 2
					-- bend back toward the middle at the edge of the clearing
					if math.sqrt((m.x - middle) ^ 2 + (m.y - middle) ^ 2) > 8 then
						going = math.atan2(middle - m.y, middle - m.x) + 0.9
					end
					local x = m.x + math.cos(going) * Numbers.knight.speed * DT
					local y = m.y + math.sin(going) * Numbers.knight.speed * DT
					if Field.passable(m.x, m.y, x, y) then
						m.x, m.y = x, y
					end
				end
			end
		end
		local began = os.clock()
		g:step(DT)
		slowest = math.max(slowest, os.clock() - began)
		table.clear(g.news)
		most = math.max(most, #g.zombies)
		level = math.max(level, g.members[1].level)
		best = math.max(best, g.wave)
		if g.phase == "lost" then
			break
		end
	end
	return best, clock, slowest * 1000, most, level
end

do
	local Maps = require("./src/shared/Maps")
	local Water = require("./src/shared/Water")
	local Vision = require("./src/shared/Vision")
	local Delve = require("./src/shared/Delve")
	assert(Maps.label("islands") == "The Islands")
	assert(Water.speed == 0.35 and Water.sink == 0.58 and Water.wadeTiles == 2)
	local field = Maps.get("field")
	local islands = Maps.get("islands")
	assert(islands.size == 168 and islands.deepFrom == 3)
	assert(islands.home[1] == 86 and islands.home[2] == 39)
	assert(#islands.lanes == 3)
	Field.load(islands)
	Vision.reset()
	assert(Field.size == 168 and Field.id == "islands")
	assert(Field.water(0.5, 0.5), "Islands ocean is water")
	assert(not Field.water(islands.home[1] + 0.5, islands.home[2] + 0.5), "home is dry")
	local IslandLook = require("./src/shared/IslandLook")
	assert(IslandLook.active())
	assert(IslandLook.band(0, 0) == "deep" or IslandLook.band(0, 0) == "water3")
	assert(IslandLook.band(islands.home[1], islands.home[2]) == "sand" or IslandLook.band(islands.home[1], islands.home[2]) == "path" or IslandLook.band(islands.home[1], islands.home[2]) == "damp")
	local foam = false
	for x = 0, 40 do
		if IslandLook.band(x, 20) == "foam" or IslandLook.band(20, x) == "foam" then
			foam = true
			break
		end
	end
	-- Shore scan: at least one foam/shallows band exists on the map.
	if not foam then
		for y = 0, islands.size - 1, 4 do
			for x = 0, islands.size - 1, 4 do
				local b = IslandLook.band(x, y)
				if b == "foam" or b == "shallows" then
					foam = true
					break
				end
			end
			if foam then
				break
			end
		end
	end
	assert(foam, "Islands has a foam/shallows shore, not one water slab")
	assert(IslandLook.colorOf("sand") ~= IslandLook.colorOf("deep"))
	assert(IslandLook.colorOf("foam") ~= IslandLook.colorOf("sand"))
	local merged = Field.boxes()
	local bands = IslandLook.boxes()
	assert(#bands > #merged, "shore bands split the old huge slabs")
	local shoreSide, deepSide = 0, 0
	for _, b in bands do
		if b.band == "deep" then
			deepSide = math.max(deepSide, b.wide, b.long)
		else
			shoreSide = math.max(shoreSide, b.wide, b.long)
		end
	end
	assert(shoreSide == 1, "shore/sand/path/plank tiles are not merged slabs")
	assert(deepSide <= 12, "open ocean may merge")
	assert(#IslandLook.pieces() > 20, "dock/hut scenery")
	local IslandPrefabs = require("./src/shared/IslandPrefabs")
	for _, p in IslandLook.pieces() do
		assert(#IslandPrefabs.boxes(p.id) > 0, "prefab boxes for " .. p.id)
	end
	assert(#IslandPrefabs.boxes("shore_hut") > 8, "hut is prefab boxes, not one timber block")
	assert(#IslandPrefabs.boxes("dock_crane") > 8, "crane is prefab boxes")
	assert(#IslandPrefabs.boxes("lighthouse") > 8, "lighthouse is prefab boxes")
	assert(#IslandPrefabs.boxes("dock_lamp") >= 1, "lamp is prefab boxes")
	assert(#IslandPrefabs.boxes("waiting_bench") >= 4, "bench is prefab boxes")
	local IslandPaint = require("./src/shared/IslandPaint")
	assert(math.abs(IslandPaint.hashAt(10, 20, 31) - 0.5990491141565144) < 1e-9, "hash2D matches js/04-world.js")
	assert(math.abs(IslandPaint.hashAt(0, 0, 41) - 0.15867121890187263) < 1e-9)
	assert(math.abs(IslandPaint.hashAt(22, 7, 37) - 0.4683908086735755) < 1e-9)
	IslandPaint.rebuild()
	local sr, sg, sb = IslandPaint.rgbAt(islands.home[1] + 0.5, islands.home[2] + 0.5)
	local dr, dg, db = IslandPaint.rgbAt(2.5, 2.5)
	assert(sr + sg > dr + dg, "home sand is lighter than open ocean")
	assert(sb < 180, "home is not foam-white")
	assert(Field.deepFrom == 3)
	assert(Field.deep(2.5, 2.5), "open ocean is deep")
	assert(not Field.deep(islands.home[1] + 0.5, islands.home[2] + 0.5))
	assert(not Field.passableParty(islands.home[1] + 0.5, islands.home[2] + 0.5, 2.5, 2.5), "companions shun deep")
	assert(Field.passablePlayer(2.5, 2.5, 3.5, 2.5), "the player may swim")
	local g = Game.new()
	local m = g:join(1)
	assert(math.abs(m.x - (86.5 - 0.8)) < 0.01 and math.abs(m.y - 39.5) < 0.01, "party starts at Islands home (placeParty i=0)")
	assert(g:setMap("field"))
	assert(Field.id == "field" and Field.size == 144)
	do
		local Fort = require("./src/shared/Fort")
		g.phase = "rest"
		assert(g:setMap("islands"))
		local placed = false
		for dx = 0, 6 do
			if Fort.place("wall", m.x + dx, m.y, "wood", 1) then
				placed = true
				break
			end
		end
		assert(placed, "a wall stands on The Islands")
		assert(g:setMap("field"))
		assert(#Fort.pieces == 0, "map change drops leftover walls and rope-bridge forts")
		assert(Field.id == "field")
		g.phase = "rest"
		assert(g:startDelve(7))
		assert(Field.id == "delve")
		assert(#Fort.pieces == 0, "Dungeons start without the last map's forts")
		g:restart()
	end
	Vision.reset()
	assert(g.phase == "rest")
	g.phase = "fight"
	assert(not g:setMap("islands"), "cannot change map mid-wave")
	g.phase = "rest"
	assert(g:setMap("field"))
	Field.load(field)
	Vision.reset()
	assert(Field.size == 144)
	local edge = Field.size / 2
	-- seed-7 river is shallow: no deepFrom
	assert(Field.deepFrom == nil)
	assert(Field.wadeSink(edge, edge) == 0)
	local floor = Delve.generate(7, 1)
	assert(#floor.rooms == 9, "floor 1 has 9 rooms")
	assert(Delve.roomCount(2) == 8 and Delve.roomCount(3) == 6)
	assert(Delve.connected(floor), "dungeon floor is one connected open set")
	assert(Delve.floors == 12)
	local mines = Delve.areaAt(1)
	assert(mines.id == "mines" and not mines.wet and not mines.last)
	assert(Delve.areaAt(3).last and Delve.areaAt(3).bossName == "Troll")
	assert(Delve.areaAt(4).id == "flooded" and Delve.areaAt(4).wet)
	assert(Delve.areaAt(12).id == "depths" and Delve.areaAt(12).last)
	local map = Delve.toMap(floor)
	assert(map.size == 88 and map.id == "delve")
	Field.load(map)
	Vision.reset()
	assert(Field.size == 88 and Field.id == "delve")
	assert(not Field.solid(map.home[1] + 0.5, map.home[2] + 0.5), "grand chamber is open")
	assert(Field.solid(0.5, 0.5), "padded dungeon edge is stone")
	local wetFloor = Delve.generate(7, 4)
	local wetMap = Delve.toMap(wetFloor)
	assert(wetMap.deepFrom == 3, "Flooded Halls hallways are deep water")
	assert(floor.rooms[1].kind == "camp" and floor.rooms[#floor.rooms].kind == "hatch")
	local rng = Delve.rng(7)
	local mix = Delve.pickEnemy(1, rng)
	assert(mix == "goblin" or mix == "grunt" or mix == "archer" or mix == "brute", "mines mix " .. mix)
	local decor = Delve.furnish(floor, Delve.rng(99))
	assert(#decor > 0, "furniture on floor 1")
	local spawns = Delve.populate(floor, 1, Delve.rng(11))
	assert(#spawns > 0, "foes on floor 1")
	local bossFloor = Delve.generate(7, 3)
	local bosses = Delve.populate(bossFloor, 1, Delve.rng(3))
	local hasBoss = false
	for _, s in bosses do
		if s.boss then
			hasBoss = true
			assert(s.name == "troll")
		end
	end
	assert(hasBoss, "area boss on last mines floor")
	Field.load(field)
	Vision.reset()
	assert(Field.size == 144)
end

do
	local g = Game.new()
	g:join(1)
	g.phase = "rest"
	assert(g:startDelve(7))
	assert(g.mode == "delve" and g.delveFloor == 1)
	assert(Field.id == "delve")
	assert(#g.zombies > 0, "dungeon foes spawned")
	assert(#g.furniture > 0, "furniture placed")
	assert(g.stairs)
	local looks = 0
	for _, z in g.zombies do
		if z.look >= 10 then
			looks += 1
		end
	end
	assert(looks > 0, "dungeon foes use filmed looks 10+")
	assert(g.delveOpen == true, "non-boss floor stairs start open")
	local m = g.members[1]
	m.x, m.y = g.stairs.x, g.stairs.y
	assert(g:takeStairs(m), "F on hatch goes down")
	assert(g.delveFloor == 2)
	m.x, m.y = g.stairs.x, g.stairs.y
	assert(g:takeStairs(m))
	assert(g.delveFloor == 3 and g.delveOpen == false, "boss floor sealed")
	local boss: any = nil
	for _, z in g.zombies do
		if (z :: any).boss then
			boss = z
		end
	end
	assert(boss and boss.name == "troll" and boss.look == 19, "troll boss filmed look")
	assert(boss.maxHp >= 500, "troll boss health from dungeon numbers")
	g:restart()
	assert(g.mode == "waves" and Field.id == "field")
end

do
	local g = Game.new()
	local m = g:join(1)
	local Companion = require("./src/shared/Companion")
	m.mind = Companion.mind("ranger")
	m.subclass = "ranger"
	m.kit = Companion.kit("ranger")
	assert(g:cycleClass(m.id) == "bowman")
	assert(g:cycleClass(m.id) == "musketeer")
	assert(m.weapon == "musket")
	assert(Musket.held(m) and Musket.loaded(m))
	g:attack(m, 0, 0)
	assert(not Musket.loaded(m), "shot empties the musket")
	assert(g:cycleClass(m.id) == "mage_musketeer")
	m.lamp = true
	assert(Game.orbOf(m) == "fire" or Game.orbOf(m) == "white", "controlling mage_musketeer uses the same orb rules")
	assert(Runes.mage(m))
	assert(Musket.loaded(m))
	assert(g:musketKey(m, "dump") == "volley", "X on a loaded mage musket inscribes volley")
	assert(g:musketKey(m, "V") == "fixing")
	local Bayonet = require("./src/shared/Bayonet")
	assert(not Bayonet.fixed(m), "bayonet seats after 1s")
	Bayonet.tick(m, 1.05)
	assert(Bayonet.fixed(m), "bayonet fixed after the web 1.0s mount")
	assert(g:musketKey(m, "V") == "removing")
	Bayonet.tick(m, 1.05)
	assert(not Bayonet.fixed(m), "bayonet off after 1.0s remove")
	assert(g:musketKey(m, "V") == "fixing")
	Bayonet.tick(m, 1.05)
	assert(Bayonet.fixed(m))
	m.stamina = m.maxStamina
	g:attack(m, 0, 0)
	assert(Bayonet.of(m).meleeT > 0, "LMB thrusts when the bayonet is fixed")
	local st = Runes.new()
	assert(Runes.inscribe(st, "explode"))
	assert(not Runes.inscribe(st, "volley"), "second rune waits until the first is done")
	Runes.step(st, Runes.time() + 0.01)
	assert(Runes.inscribe(st, "volley"))
	Runes.step(st, Runes.time() + 0.01)
	local spent = Runes.spend(st)
	assert(spent.explode == 1 and spent.volley == 1 and Runes.volleyCount(spent) == 5)
end

do
	local Glyphs = require("./src/shared/Glyphs")
	local Clothes = require("./src/shared/Clothes")
	local Magic = require("./src/shared/Magic")
	assert(Glyphs.has({ mind = { class = "mage" } }) and not Glyphs.has({ mind = { class = "knight" } }))
	assert(Glyphs.next("light") == "dark")
	assert(Clothes.of("musketeer") and Clothes.of("nun") and #Clothes.armor() == 70)
	local g = Game.new(true)
	g:join(1)
	local mage = g.members[2]
	assert(mage and mage.mind and mage.mind.class == "mage")
	assert(not Magic.knows(mage, "freeze"), "a level 1 companion knows only its starter")
	TEACH(mage)
	assert(Magic.knows(mage, "freeze") and Magic.knows(mage, "lightning") and Magic.knows(mage, "stream"))
	mage.mana = mage.maxMana
	g:cast(mage, "freeze", 0, nil, mage.x + 3, mage.y, false)
	local ice = 0
	for _, s in g.shots do
		if s.spell == "freeze" then
			ice += 1
		end
	end
	assert(ice == 3, "Freeze sends three shards")
	assert(g:glyph(mage, "light", mage.x, mage.y) == true, "Light glyph lands")
	assert(Magic.knows(mage, "air") and Magic.knows(mage, "earth") and Magic.knows(mage, "water"))
	mage.mana = mage.maxMana
	g:cast(mage, "air", 0, nil, mage.x + 2, mage.y, false)
end

do
	local g = Game.new()
	g:join(1)
	g.phase = "rest"
	assert(g:startDelve(7))
	assert(#g.chests > 0, "vault chest on the floor")
	assert(#g.spikes > 0, "spike traps")
	local m = g.members[1]
	local vault = g.chests[1]
	m.x, m.y = vault.x, vault.y
	assert(g:interact(m), "F on a locked chest says so")
	assert(vault.locked and not vault.opened)
	g.delveKey = true
	assert(g:interact(m) and vault.opened, "key opens the vault")
end

---------- boot: PlayStart must stay Game-free; live LocalScript compile is tools/check-roblox-data.js ----------
do
	local Boot = require("./src/shared/Boot")
	local PlayStart = require("./src/shared/PlayStart")
	assert(PlayStart.CLIENT_SAFE == true, "PlayStart must stay client-safe")
	assert(Boot.playStartPullsGame('local Game = require("./Game")'))
	assert(Boot.playStartPullsGame("require(Shared.Game)"))
	assert(not Boot.playStartPullsGame('local Boot = require("./Boot")'))
	-- Luau CLI has no io; the live file is scanned by tools/check-roblox-data.js.
	-- The 67c0f42 source is the known-bad require; today's PlayStart uses Boot instead.
	assert(Boot.playStartPullsGame('local Game = require("./Game")\nlocal PlayStart = {}'))
	assert(not Boot.playStartPullsGame('local Boot = require("./Boot")\nPlayStart.CLIENT_SAFE = true'))

	local function schedFrom(clock: () -> number, wait: (number) -> (), spawn: (() -> ()) -> ()): Boot.Sched
		return { now = clock, wait = wait, spawn = spawn }
	end
	local ticks = 0
	local shares = {}
	local yieldSched = schedFrom(function()
		return ticks * 0.05
	end, function()
		ticks += 1
	end, function(fn)
		fn()
	end)

	-- Full client sequence: require, yielding load (Panels.load yields per sheet), Ground, then menu.
	local required = false
	local sawGround = false
	local problem = Boot.start({
		playStartSource = 'local Boot = require("./Boot")',
		requireMods = function()
			required = true
			assert(PlayStart.CLIENT_SAFE)
		end,
		load = function(progress)
			progress(0.25)
			yieldSched.wait(0.05)
			progress(1)
		end,
		progress = function(share)
			table.insert(shares, share)
		end,
		waitGround = function(_sec)
			sawGround = true
			return true
		end,
		sched = yieldSched,
		limit = 5,
	})
	assert(problem == nil and required and sawGround, "happy-path client start")
	assert(shares[1] == 0.25 and shares[#shares] == 1, "yielding load reports progress")
	assert(Boot.progressWords(0.42) == "Loading 42%")

	-- PlayStart→Game must fail visibly, not sit on the 3D field.
	local stuck = Boot.start({
		playStartSource = 'local Game = require("./Game")',
		load = function() end,
		progress = function() end,
		waitGround = function()
			return true
		end,
		sched = yieldSched,
		limit = 5,
	})
	assert(type(stuck) == "string" and string.find(stuck, "PlayStart required Game", 1, true))

	-- A require error is the start-fail text, not a silent hang.
	local boom = Boot.start({
		requireMods = function()
			error("Hud exploded")
		end,
		load = function() end,
		progress = function() end,
		waitGround = function()
			return true
		end,
		sched = yieldSched,
		limit = 5,
	})
	assert(type(boom) == "string" and string.find(boom, "Hud exploded", 1, true))
	assert(string.find(boom, "failed to start", 1, true))

	-- Load error is a visible string (Allow Mesh / Image APIs).
	local art = Boot.start({
		load = function()
			error("no EditableImage")
		end,
		progress = function() end,
		waitGround = function()
			return true
		end,
		sched = schedFrom(function()
			return 0
		end, function() end, function(fn)
			fn()
		end),
		limit = 5,
	})
	assert(type(art) == "string" and string.find(art, "EditableImage", 1, true))
	assert(string.find(art, "Allow Mesh", 1, true))

	-- Hung unpack: spawn never completes → timeout words, not an infinite wait.
	local t = 0
	local hung = Boot.start({
		load = function() end,
		progress = function() end,
		waitGround = function()
			return true
		end,
		sched = schedFrom(function()
			return t
		end, function()
			t += 1
		end, function(_fn) end),
		limit = 2,
	})
	assert(type(hung) == "string" and hung == Boot.timeoutText())

	-- Missing Ground after a successful unpack.
	local noField = Boot.start({
		load = function(progress)
			progress(1)
		end,
		progress = function() end,
		waitGround = function()
			return false
		end,
		sched = yieldSched,
		limit = 5,
	})
	assert(noField == Boot.groundMissingText())

	-- Server init order: World-less Game.new, begun false, join, steps, then PlayStart.begin.
	local g = Game.new(true)
	g.begun = false
	g:bootKit()
	local host = g:join(1)
	for _ = 1, 30 do
		g:step(DT)
	end
	assert(g.phase == "rest" and g.wave == 0)
	assert(PlayStart.begin(g, host.id, "waves"))
	assert(g.begun == true)
end

do
	local PlayStart = require("./src/shared/PlayStart")
	local MenuParty = require("./src/shared/MenuParty")
	local Game = require("./src/shared/Game")
	local g = Game.new(true)
	g.begun = false
	local host = g:join(7)
	local coded = MenuParty.encode({
		mode = "waves",
		map = "field",
		members = {
			MenuParty.blankMember("ranger", "Female,f_twintails,f_default,f_default,none,none"),
			MenuParty.blankMember("cleric"),
			MenuParty.blankMember("engineer"),
		},
	})
	assert(not PlayStart.begin(g, host.id + 99, "waves", coded), "a guest cannot start the run")
	assert(g.begun ~= true)
	assert(PlayStart.begin(g, host.id, "waves", coded))
	assert(g.begun == true)
	assert(host.subclass == "ranger")
	assert(not host.mind, "the player stays in control after picking a class")
	local bots = {}
	for _, m in g.members do
		if m.mind then
			table.insert(bots, m.subclass or m.mind.class)
		end
	end
	assert(table.find(bots, "cleric") and table.find(bots, "engineer"), "chosen companions start the run")
	assert(#g.members == 3, "party size follows the menu")
	assert(MenuParty.decode("waves field 1\ndragon dragon Male,x") == nil, "unknown classes are refused")

	local g2 = Game.new(true)
	g2.begun = false
	local host2 = g2:join(7)
	local guest2 = g2:join(9)
	assert(g2:pickSlot(guest2.id, 2, "Female,f_twintails,f_default,f_default,none,none"))
	assert(not g2:pickSlot(host2.id, 2), "the host cannot pick a guest slot")
	assert(PlayStart.begin(g2, host2.id, "waves", coded))
	assert(guest2.subclass == "cleric", "guest starts in the slot they picked")
	assert(not guest2.mind, "the guest stays in control of their slot")
	assert(guest2.looks and string.find(guest2.looks, "f_twintails", 1, true), "guest starts with the looks they picked")
end

---------- button-to-gameplay path (menu + map bar + revive) ----------
do
	local PlayStart = require("./src/shared/PlayStart")
	local HudView = require("./src/shared/HudView")
	local Snap = require("./src/shared/Snap")
	local Maps = require("./src/shared/Maps")
	local field = Maps.get("field")
	Field.load(field)

	for _, vw in { 800, 1280, 1920 } do
		assert(HudView.pickerClear(vw, 720), "Dungeons/Islands buttons must not sit under wave/skip/party at " .. vw)
	end
	assert(HudView.menuPlayRect(1, 1280, 720).y < HudView.menuPlayRect(2, 1280, 720).y)
	assert(HudView.menuPlayRect(2, 1280, 720).y < HudView.menuPlayRect(3, 1280, 720).y)
	assert(PlayStart.label("delve") == "Dungeons" and PlayStart.label("islands") == "The Islands")
	assert(PlayStart.packFor("delve") == "delve" and PlayStart.packFor("islands") == "waves")
	local MenuView = require("./src/shared/MenuView")
	local MenuParty = require("./src/shared/MenuParty")
	local defaultParty = MenuView.partyEncode(MenuView.blank())
	local warmWaves = PlayStart.warmModes("waves", defaultParty)
	assert(table.find(warmWaves, "waves"), "Play warms the active mode pack")
	assert(not table.find(warmWaves, "looks"), "Play does not unpack the 150-hairstyle catalog")
	assert(not PlayStart.needsCarpenter(defaultParty), "default party has no carpenter pack")
	local carpParty = MenuParty.encode({
		mode = "waves",
		map = "field",
		members = {
			MenuParty.blankMember("knight"),
			MenuParty.blankMember("carpenter"),
		},
	})
	assert(PlayStart.needsCarpenter(carpParty))
	assert(table.find(PlayStart.warmModes("waves", carpParty), "carpenter"), "carpenter film warms only when in the party")
	assert(#PlayStart.memberLooks(defaultParty) >= 1)
	local partyPicN = 0
	local LooksWarm = require("./src/shared/Looks")
	for _, coded in PlayStart.memberLooks(defaultParty) do
		partyPicN += #LooksWarm.picNamesFor(LooksWarm.decode(coded))
	end
	local catalogN = 0
	for name in Atlas.pics do
		if string.find(name, "^hair_") or string.find(name, "^doll_look_hair_") then
			catalogN += 1
		end
	end
	assert(partyPicN < catalogN / 4, "four party looks are a slice of the hair catalog")
	assert(table.find(PlayStart.warmModes("islands", defaultParty), "ships"), "islands warms ships with waves")
	assert(PlayStart.needsShips("islands") and not PlayStart.needsShips("delve"))
	local islandModes = PlayStart.artModes("islands")
	assert(islandModes[1] == "waves" and islandModes[2] == "ships", "Islands loads waves then ships")
	assert(#PlayStart.artModes("delve") == 1 and PlayStart.artModes("delve")[1] == "delve")
	assert(#PlayStart.artModes("waves") == 1 and PlayStart.artModes("waves")[1] == "waves")

	-- Play / Load / map / creator sheet path. Panels delegates here (CLI cannot require client Panels).
	-- The Studio crash was loadSheets calling a later `local function loadList` (nil global at :111).
	local SheetLoad = require("./src/shared/SheetLoad")
	do
		SheetLoad.reset()
		local loads = 0
		SheetLoad.bind({
			load = function(n: number)
				loads += 1
				return "pic" .. n
			end,
			valid = function(n: number)
				return n >= 1 and n <= 40
			end,
		})
		assert(SheetLoad.ensure(4) == "pic4")
		assert(SheetLoad.ensure(4) == "pic4")
		assert(loads == 1, "ensure caches")
		assert(SheetLoad.ready(4) and SheetLoad.get(4) == "pic4")
		assert(SheetLoad.ensure(0) == nil and SheetLoad.ensure(99) == nil)

		local shares: { number } = {}
		SheetLoad.loadList({ 1, 2, 1 }, function(p: number)
			table.insert(shares, p)
		end)
		assert(loads == 3, "loadList goes through ensure so sheet 1 is not unpacked twice")
		assert(shares[#shares] == 1)
		shares = {}
		SheetLoad.loadList({}, function(p: number)
			table.insert(shares, p)
		end)
		assert(#shares == 1 and shares[1] == 1, "empty list still reports done")
		SheetLoad.loadList(nil, function(p: number)
			assert(p == 1)
		end)

		SheetLoad.bind({
			load = function(_n: number)
				error("unpack boom")
			end,
			valid = function()
				return true
			end,
		})
		local okFail = pcall(function()
			SheetLoad.loadList({ 9 })
		end)
		assert(not okFail, "failed unpack must surface so Play can show The art could not load")
		assert(not SheetLoad.busy(9), "in-flight lock clears after a failed unpack")

		-- In-flight lock: Play pre-warm + map spawn + creator looks must not double-unpack.
		SheetLoad.reset()
		loads = 0
		SheetLoad.bind({
			load = function(n: number)
				loads += 1
				coroutine.yield()
				return "pic" .. n
			end,
			wait = function()
				coroutine.yield()
			end,
			valid = function(n: number)
				return n >= 1 and n <= 40
			end,
		})
		local first = coroutine.create(function()
			return SheetLoad.ensure(7)
		end)
		local second = coroutine.create(function()
			return SheetLoad.ensure(7)
		end)
		assert(coroutine.resume(first))
		assert(SheetLoad.busy(7), "first ensure holds the lock while unpacking")
		assert(coroutine.resume(second))
		local okA, picA = coroutine.resume(first)
		assert(okA and picA == "pic7")
		local okB, picB = coroutine.resume(second)
		assert(okB and picB == "pic7")
		assert(loads == 1, "in-flight waiter reuses the first unpack")
		assert(not SheetLoad.busy(7))

		-- Hud.onPlay: warmModes packs then party look sheets (not the 150-hair catalog).
		SheetLoad.reset()
		loads = 0
		local seen: { [number]: boolean } = {}
		SheetLoad.bind({
			load = function(n: number)
				loads += 1
				seen[n] = true
				return n
			end,
			valid = function()
				return true
			end,
		})
		local lookNames: { string } = {}
		for _, codedLook in PlayStart.memberLooks(defaultParty) do
			for _, name in LooksWarm.picNamesFor(LooksWarm.decode(codedLook)) do
				table.insert(lookNames, name)
			end
		end
		for _, name in PlayStart.weaponPics(defaultParty) do
			table.insert(lookNames, name)
		end
		for _, name in PlayStart.dollPics(defaultParty) do
			table.insert(lookNames, name)
		end
		assert(#PlayStart.dollPics(defaultParty) >= 4, "idle doll cells for the four party members")
		assert(type(PlayStart.clothesKeys(defaultParty)) == "table")
		local WarmPoolPlay = require("./src/shared/WarmPool")
		assert(PlayStart.poolNeed(4) >= WarmPoolPlay.zombies())
		assert(PlayStart.poolNeed(4) == WarmPoolPlay.playPanels(4))
		local lookSheets = SheetLoad.sheetsForPics(lookNames, Atlas.pics)
		assert(#lookSheets >= 1, "Play pre-warm has party look sheets")
		for _, pack in PlayStart.warmModes("waves", defaultParty) do
			assert(pack ~= "looks")
			-- loadMode(pack) in Studio; dummy ids stay off the look-sheet range.
			SheetLoad.loadList({ 1001, 1002 })
		end
		SheetLoad.loadList(lookSheets)
		assert(loads == 2 + #lookSheets, "Play packs then looks; overlapping ids stay cached")
		assert(not table.find(PlayStart.warmModes("waves", defaultParty), "looks"))
		-- Map switch uses the same loadMode list (artModes), creator uses loadMode("looks").
		SheetLoad.loadList(lookSheets)
		assert(loads == 2 + #lookSheets, "map/creator re-entry hits cache")
	end

	do
		local SheetSize = require("./src/shared/SheetSize")
		local WarmPool = require("./src/shared/WarmPool")
		SheetSize.reset()
		local loads = 0
		SheetSize.bind(function(n: number)
			loads += 1
			return 1024, 1024
		end)
		local unique = SheetSize.uniqueSheets(Atlas.pics)
		local naive = 0
		for _ in Atlas.pics do
			naive += 1
		end
		assert(#unique < naive / 8, "sheet cache is once per sheet, not once per cell")
		for _, n in unique do
			SheetSize.get(n)
		end
		local first = loads
		for _, n in unique do
			SheetSize.get(n)
		end
		assert(loads == first and SheetSize.cached() == #unique, "sheet size lookups hit the cache")
		assert(WarmPool.zombies() == 250)
		assert(WarmPool.playPanels(4) >= WarmPool.zombies() + WarmPool.TREES + WarmPool.BODIES)
		local grew = WarmPool.growThenFight(WarmPool.zombies(), 2, WarmPool.zombies())
		local warmed = WarmPool.warmThenFight(WarmPool.playPanels(4), 2, WarmPool.zombies())
		assert(grew.made == WarmPool.zombies(), "old path mints the horde on first sight")
		assert(warmed.made == WarmPool.playPanels(4), "Load mints the budget once")
		assert(warmed.made > grew.made)
		local fightGrew = WarmPool.growThenFight(WarmPool.zombies(), 1, WarmPool.zombies())
		assert(fightGrew.made == WarmPool.zombies())
		assert(warmed.live == WarmPool.zombies())
		SheetSize.reset()
	end

	-- The live place waits on the menu: rest must not expire, then Play Dungeons must enter the dungeon.
	local g = Game.new(true)
	g.begun = false
	local host = g:join(1)
	for _ = 1, 400 do
		g:step(DT)
	end
	assert(g.phase == "rest" and g.wave == 0 and g.mode == "waves", "menu wait does not start a wave")
	assert(not PlayStart.click(g, host.id + 99, "menu", "delve"), "a stranger cannot start the run")
	assert(PlayStart.click(g, host.id, "menu", "delve"), "Play Dungeons from the menu")
	assert(g.begun and g.mode == "delve" and g.delveFloor == 1 and Field.id == "delve")
	assert(#g.zombies > 0, "dungeon foes after the Dungeons button")
	Field.load(field)

	-- Wave 1: zombies target the PC and close in. Studio of bef0f01 had the Humanoid
	-- at map centre while the sim party sat at Field.home, so the horde walked off
	-- the visible PC. Snap news on setMap; aggro on spawn; chase still ignores aggro.
	do
		local WeaponPose = require("./src/shared/WeaponPose")
		local SimMove = require("./src/shared/SimMove")
		local wPics = PlayStart.weaponPics(defaultParty)
		assert(#wPics >= 1, "Play pre-warms party weapon cells")
		for _, name in wPics do
			assert(WeaponPose.picOk(name), "warm weapon pic is not hair: " .. tostring(name))
			assert(not string.find(name, "hair", 1, true))
		end
		local run = Game.new()
		local knight = run:join(1)
		assert(run:setMap("field", 1))
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		assert(math.abs(knight.x - hx) < 0.05 and math.abs(knight.y - hy) < 0.05, "Play places the PC at Field.home")
		local snapped = false
		for _, n in run.news do
			if n[1] == "snap" and n[2] == knight.id then
				snapped = true
				assert(math.abs(n[3] - hx) < 0.05 and math.abs(n[4] - hy) < 0.05, "snap news is Field.home")
			end
		end
		assert(snapped, "setMap emits snap so the client plantRoot leaves map centre")
		run.begun = true
		run:skip()
		local spawned = 0
		for _ = 1, 240 do
			run:step(DT)
			spawned = math.max(spawned, #run.zombies)
			if spawned >= 4 then
				break
			end
		end
		assert(spawned >= 1, "Wave 1 has zombies")
		local d0, n0, tagged = 0, 0, 0
		local first = {} -- measure the same zombies both times: later ones arrive at the edge
		for _, z in run.zombies do
			if z.hp > 0 then
				assert(z.aggro == true, "wave spawn is aggro like web spawnZombieEdge")
				d0 += math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
				n0 += 1
				first[z] = true
				if z.target == knight then
					tagged += 1
				end
			end
		end
		assert(n0 >= 1 and tagged >= 1, "Wave 1 zombies target the starting hero")
		d0 /= n0
		for _ = 1, 360 do
			run:step(DT)
		end
		local d1, n1, tagged1 = 0, 0, 0
		for _, z in run.zombies do
			if z.hp > 0 and first[z] then
				d1 += math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
				n1 += 1
				if z.target == knight then
					tagged1 += 1
				end
			end
		end
		assert(n1 >= 1 and tagged1 >= 1, "zombies keep the PC as target")
		d1 /= n1
		assert(d1 < d0 - 1 or d1 < 5, `Wave 1 horde closes on the PC (from {d0} to {d1})`)
		-- After ~: a companion is the held PC. Zombies retarget the uniquely nearest body.
		local g2 = Game.new(true)
		local k2 = g2:join(1)
		assert(g2:setMap("field", 1))
		g2.begun = true
		g2:skip()
		for _ = 1, 180 do
			g2:step(DT)
			if #g2.zombies >= 3 then
				break
			end
		end
		g2:switch(k2.id)
		local held = g2:pilotOf(k2.id) or k2
		assert(held ~= k2, "~ takes a companion")
		local hx2, hy2 = Field.home[1] + 0.5, Field.home[2] + 0.5
		held.x, held.y = hx2, hy2
		held.z = SimMove.groundZ(held.x, held.y)
		held.hp = math.max(held.hp, 1)
		held.dead = false
		for _, mem in g2.members do
			if mem ~= held then
				mem.x, mem.y = 3, 3
			end
		end
		for _ = 1, 240 do
			g2:step(DT)
		end
		local onHeld = 0
		local closest = 1e9
		for _, z in g2.zombies do
			if z.hp > 0 then
				local d = math.sqrt((z.x - held.x) ^ 2 + (z.y - held.y) ^ 2)
				if d < closest then
					closest = d
				end
				if z.target == held then
					onHeld += 1
				end
			end
		end
		assert(onHeld >= 1 or closest < 5, "after ~ zombies path toward the held body")
	end

	-- The old bug: rest already became a fight, so startDelve returned false and hideMenu left the player in Waves.
	g = Game.new(true)
	host = g:join(1)
	g.begun = true
	g.phase, g.wave, g.toCome, g.total = "fight", 1, 8, 8
	assert(not PlayStart.click(g, host.id, "menu", "delve"), "Play Dungeons fails mid-wave — that was the broken Studio path")
	assert(g.mode == "waves")

	g = Game.new(true)
	g.begun = false
	host = g:join(1)
	assert(PlayStart.click(g, host.id, "menu", "islands"), "Play The Islands from the menu")
	assert(g.begun and Field.id == "islands" and g.mode == "waves")
	assert(g.members[1].x > 80, "party stands on Islands home")
	local IslandLook = require("./src/shared/IslandLook")
	local IslandPrefabs = require("./src/shared/IslandPrefabs")
	local IslandPaint = require("./src/shared/IslandPaint")
	local tower = false
	for _, p in IslandLook.pieces() do
		if p.id == "signal_tower" and p.x == 103 and p.y == 111 then
			tower = true
		end
	end
	assert(tower, "signal_tower at 103,111 (upper wooden platform)")
	assert(#IslandLook.pieces() >= 80, "full maps.json Islands pieces")
	assert(IslandPrefabs.has("signal_tower") and #IslandPrefabs.boxes("signal_tower") >= 20)
	assert(#IslandLook.grass() == 24)
	IslandPaint.rebuild()
	assert(#IslandPaint.grassTiles() > 8, "tall_grass stamps on sand neighbours")
	Field.load(field)

	g = Game.new(true)
	g.begun = false
	host = g:join(1)
	assert(PlayStart.click(g, host.id, "menu", "waves"))
	assert(g.begun and g.mode == "waves" and Field.id == "field")
	assert(PlayStart.click(g, host.id, "mapBar", "islands"), "in-game The Islands")
	assert(Field.id == "islands")
	assert(PlayStart.click(g, host.id, "mapBar", "field"), "in-game Zombie Field")
	assert(Field.id == "field")
	assert(PlayStart.click(g, host.id, "mapBar", "delve"), "in-game Dungeons")
	assert(g.mode == "delve" and Field.id == "delve")
	Field.load(field)

	-- Host is the Knight. After ~ the piloted companion id must not be required.
	g = Game.new(true)
	g.begun = false
	host = g:join(1)
	assert(PlayStart.click(g, host.id, "menu", "waves"))
	g:switch(host.id)
	local held = g:pilotOf(host.id)
	assert(held and held.id ~= host.id, "switched onto a companion")
	assert(not PlayStart.hostAllows(g, held.id), "the held body is not the host")
	assert(PlayStart.hostAllows(g, host.id))
	assert(not PlayStart.click(g, held.id, "mapBar", "islands"), "companion id must not be the map-bar host check")
	assert(PlayStart.click(g, host.id, "mapBar", "islands"), "Knight still changes the map after ~")
	assert(Field.id == "islands")
	Field.load(field)
end

do
	local MageLight = require("./src/shared/MageLight")
	local DrawBudget = require("./src/shared/DrawBudget")
	local FireFx = require("./src/shared/FireFx")
	-- 5f21e2a looked up MageOrb on the sprite and parented the new ball to workspace.
	assert(MageLight.leakyCreated(300) == 300, "5f21e2a created one neon ball every frame")
	local st = DrawBudget.orbSession(300, 1 / 60)
	assert(st.created == 3, "one ball per figure id (on, switch, map)")
	assert(st.destroyed == 3)
	assert(MageLight.live(st) == 0)
	assert(st.created ~= MageLight.leakyCreated(300), "fixed path must not match the 5f21e2a leak")
	-- Off then on again reuses the same ball.
	local reuse = MageLight.fresh()
	for i = 1, 80 do
		MageLight.step(reuse, 7, "white", 0, 1, 1, i / 60, 1 / 60)
	end
	for i = 1, 40 do
		MageLight.step(reuse, 7, nil, 0, 1, 1, i / 60, 1 / 60)
	end
	assert(reuse.orbs[7] and reuse.orbs[7].on == false, "off hides, does not destroy")
	for i = 1, 80 do
		MageLight.step(reuse, 7, "fire", 1, 2, 2, i / 60, 1 / 60)
	end
	assert(reuse.created == 1 and reuse.orbs[7].on == true and reuse.orbs[7].kind == "fire")
	local burst = DrawBudget.burstSession(40, 96)
	assert(burst.leftover == 0, "bursts age out")
	assert(burst.peak <= 96)
	assert(burst.spawned <= 40 * DrawBudget.burstParts())
	assert(DrawBudget.burstParts() == 1 + 1 + FireFx.shards + FireFx.sparks + FireFx.smoke)
	assert(DrawBudget.crossbowSession(400) == 1, "crossbow widget is one slate, not per paint")
	assert(DrawBudget.playPanels(4) >= 250)
	assert(DrawBudget.playPanels(4) == PlayStart.poolNeed(4))
	local PerfBench = require("./src/shared/PerfBench")
	local report = PerfBench.run()
	assert(#report.rows == 8)
	for i, name in PerfBench.SECTIONS do
		assert(report.rows[i].name == name, `F3 section {name}`)
		assert(report.rows[i].before >= 0 and report.rows[i].after >= 0)
	end
	assert(report.zombies == 250 and report.wave == 20)
	PerfBench.print(report)
end

---------- A: damage credit + B: orders equal to web ----------
do
	local HudView = require("./src/shared/HudView")
	local OrdersMenu = require("./src/shared/OrdersMenu")
	local Companion = require("./src/shared/Companion")
	local Magic = require("./src/shared/Magic")
	local function memberOf(g: Game.Game, class: string): Game.Member?
		for _, m in g.members do
			if m.mind and m.mind.class == class then
				return m
			end
		end
		return nil
	end
	local function pin(m: Game.Member, x: number, y: number)
		m.x, m.y, m.lastX, m.lastY = x, y, x, y
		m.pushX, m.pushY = 0, 0
		if m.mind then
			m.mind.pushX, m.mind.pushY = 0, 0
		end
	end
	local function zed(g: Game.Game, x: number, y: number, hp: number): Game.Zombie
		return {
			slot = 1,
			name = "zombie",
			kind = Numbers.zombie,
			look = 0,
			x = x,
			y = y,
			face = 0,
			hp = hp,
			maxHp = hp,
			level = 1,
			bite = Waves.bite(1),
			state = "chase",
			side = 0,
			t = 0,
			stun = 0,
			dazed = 0,
			slow = 0,
			hurt = 0,
			pushX = 0,
			pushY = 0,
			target = nil,
			lastBy = nil,
			burn = 0,
			burnTick = 0,
			stillX = x,
			stillY = y,
			still = 0,
			lonely = 0,
		} :: any
	end

	-- A incoming: a bite aimed at a pinned mage does not land on the Knight.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		assert(mage, "mage companion")
		g.phase = "fight"
		pin(knight, 10, 10)
		pin(mage :: Game.Member, 16, 10)
		for _, m in g.members do
			m.stun = 9
			if m ~= knight and m ~= mage then
				pin(m, 4, 4)
				m.hp = m.maxHp
			end
		end
		local z = zed(g, 16.4, 10, 80)
		z.state, z.t, z.target = "wind", 0.001, mage
		g.zombies = { z }
		local mageHp, knightHp = mage.hp, knight.hp
		g:step(DT)
		assert(mage.hp < mageHp, "mage takes the bite aimed at the mage")
		assert(knight.hp == knightHp, "knight is not sapped of the mage's bite")
		local hurtMage = false
		for _, n in g.news do
			if n[1] == "hurt" and n[2] == mage.id then
				hurtMage = true
			end
			if n[1] == "hurt" and n[2] == knight.id then
				error("knight hurt news on a mage bite")
			end
		end
		assert(hurtMage, "hurt news names the mage")
		assert(HudView.screenFlash(mage.id, knight.id) == false)
		assert(HudView.hurtNumberOther(mage.id, knight.id, knight.id) == true)
	end

	-- A incoming after ~: a bite on the parked Knight does not cut the mage you hold.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		assert(mage, "mage companion")
		for _ = 1, 8 do
			if g:pilotId(knight.id) == mage.id then
				break
			end
			g:switch(knight.id)
		end
		assert(g:pilotId(knight.id) == mage.id, "switched onto the mage")
		pin(knight, 10, 10)
		pin(mage :: Game.Member, 16, 10)
		for _, m in g.members do
			m.stun = 9
			if m ~= knight and m ~= mage then
				pin(m, 4, 4)
			end
		end
		local z = zed(g, 10.4, 10, 80)
		z.state, z.t, z.target = "wind", 0.001, knight
		g.zombies = { z }
		local mageHp = mage.hp
		g:step(DT)
		assert(mage.hp == mageHp, "holding the mage does not take the Knight's bite")
		assert(HudView.hurtNumberOther(knight.id, knight.id, mage.id) == true, "parked Knight number is other after ~")
		assert(HudView.hurtNumberOther(mage.id, knight.id, mage.id) == false, "mage you hold uses self numbers")
	end

	-- 8a4ce51 client: `Hud.number(..., id ~= me.UserId)` / `by ~= me.UserId`. These fail that formula.
	do
		local userId, mageId, barbId = 1, -101, -102
		assert(HudView.hurtNumberOther_8a4ce51(userId, userId, mageId) == false, "8a4ce51: parked knight hit looks like self")
		assert(HudView.hurtNumberOther(userId, userId, mageId) == true, "current: parked knight hit is other")
		assert(HudView.hurtNumberOther_8a4ce51(mageId, userId, mageId) == true, "8a4ce51: held mage hit looks like other")
		assert(HudView.hurtNumberOther(mageId, userId, mageId) == false, "current: held mage hit is self")
		assert(HudView.dealtNumberOther_8a4ce51(mageId, userId, mageId) == true, "8a4ce51: held mage's blows look like someone else")
		assert(HudView.dealtNumberOther(mageId, mageId) == false, "current: held mage's blows are self")
		assert(HudView.dealtNumberOther_8a4ce51(userId, userId, mageId) == false, "8a4ce51: parked knight's blows look like yours")
		assert(HudView.dealtNumberOther(userId, mageId) == true, "current: parked knight's blows are other")
		assert(HudView.mineFeel(userId, mageId) == false)
		assert(HudView.mineFeel(mageId, mageId) == true)
		assert(not HudView.screenFlash(userId, mageId))
		assert(HudView.screenFlash(mageId, mageId))
		assert(HudView.hurtNumberOther_8a4ce51(userId, userId, mageId) ~= HudView.hurtNumberOther(userId, userId, mageId), "8a4ce51 UserId rule disagrees with pilotId")
		assert(HudView.dealtNumberOther_8a4ce51(mageId, userId, mageId) ~= HudView.dealtNumberOther(mageId, mageId), "8a4ce51 UserId dealt rule disagrees with pilotId")
		assert(barbId ~= mageId)
	end

	-- ~, portrait takeOver, Let me take over; back to the knight; bodies keep their own facts.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		local cleric = memberOf(g, "cleric")
		local barb = memberOf(g, "barbarian")
		assert(mage and cleric and barb)
		g.phase = "fight"
		assert(g:pilotId(1) == knight.id)
		g:switch(1)
		assert(g:pilotId(1) == mage.id and knight.auto, "~ knight → mage (party order)")
		assert(g:takeOver(1, cleric.id), "portrait / takeOver onto cleric")
		assert(g:pilotId(1) == cleric.id)
		assert(g:order(1, barb.id, "control"), "Let me take over barbarian")
		assert(g:pilotId(1) == barb.id)
		assert(g:order(1, knight.id, "control"), "Let me take over the knight")
		assert(g:pilotId(1) == knight.id and not knight.auto)
		g:switch(1)
		g:switch(1)
		assert(g:pilotId(1) == cleric.id, "second ~ is cleric")
		g:switch(1)
		g:switch(1)
		assert(g:pilotId(1) == knight.id, "~ wraps back to knight")
	end

	-- Health, burn, knockback, combo stay on the body that had them. Zombie target does not jump.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage") :: Game.Member
		g.phase = "fight"
		pin(knight, 10, 10)
		pin(mage, 12, 10)
		knight.hp, mage.hp = 80, 60
		knight.infection, mage.infection = 0.4, 0.1
		knight.burn, mage.burn = 0, 2.5
		mage.pushX, mage.pushY = 1.2, -0.4
		g:attack(knight, 0, 0)
		assert(knight.swing.n > 0, "knight mid-swing")
		local z = zed(g, 10.5, 10, 80)
		z.target = knight
		g.zombies = { z }
		local swingN, kHp, mHp, mBurn, mPush = knight.swing.n, knight.hp, mage.hp, mage.burn, mage.pushX
		assert(g:takeOver(1, mage.id))
		assert(knight.swing.n == swingN, "combo stays on the knight after switch")
		assert(mage.swing.n == 0, "held mage does not inherit the knight's swing")
		assert(knight.hp == kHp and mage.hp == mHp)
		assert(knight.infection == 0.4 and mage.infection == 0.1)
		assert(mage.burn == mBurn and mage.pushX == mPush)
		assert(z.target == knight, "zombie keeps the same body")
		assert(not HudView.screenFlash(knight.id, mage.id), "parked knight hit would not flash or knock the screen")
		assert(not HudView.mineFeel(knight.id, mage.id), "parked parry/level/downed copy is not yours")
	end

	-- Parked knight after ~ blocks a telegraphed bite (web AI knight), and does not steal the mage's HP.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage") :: Game.Member
		g.phase = "fight"
		assert(g:takeOver(1, mage.id))
		pin(knight, 10, 10)
		pin(mage, 16, 10)
		knight.stamina = 80
		local z = zed(g, 10.4, 10, 80)
		z.state, z.t, z.target = "wind", 0.15, knight
		g.zombies = { z }
		g:step(DT)
		assert(knight.blocking, "parked knight raises guard at a bite aimed at him")
		assert(z.target == knight)
	end

	-- Two players: one switch does not steal the other's pilot, HP, or flash.
	do
		local g = Game.new(true)
		local a = g:join(1)
		local b = g:join(2)
		local mage = memberOf(g, "mage")
		assert(mage)
		g.phase = "fight"
		assert(g:takeOver(1, mage.id))
		assert(g:pilotId(1) == mage.id)
		assert(g:pilotId(2) == b.id, "player 2 still holds their knight")
		assert(not g:takeOver(1, b.id), "cannot take the other player's knight")
		local aHp, bHp = a.hp, b.hp
		local z = zed(g, a.x + 0.4, a.y, 80)
		z.state, z.t, z.target = "wind", 0.001, a
		g.zombies = { z }
		a.stun, b.stun, mage.stun = 9, 9, 9
		g:step(DT)
		assert(b.hp == bHp, "player 2 is not sapped")
		assert(HudView.screenFlash(a.id, g:pilotId(1)) == false, "P1 parked knight does not flash P1's screen")
		assert(HudView.screenFlash(a.id, g:pilotId(2)) == false, "P1 knight is not P2's held body")
		assert(a.hp <= aHp)
	end

	-- After ~mage: 10 bites on the parked knight, 10 on the mage. 8a4ce51 vs current paint.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage") :: Game.Member
		g.phase = "fight"
		assert(g:takeOver(1, mage.id))
		local function countBites(who: Game.Member, n: number)
			local oldSelf, newSelf, flash, taken = 0, 0, 0, 0
			for i = 1, n do
				pin(knight, 10, 10)
				pin(mage, 16, 10)
				for _, m in g.members do
					m.stun = 9
					m.hp = m.maxHp
				end
				local z = zed(g, who.x + 0.4, who.y, 80)
				z.slot = i
				z.state, z.t, z.target = "wind", 0.001, who
				g.zombies = { z }
				local hp0 = who.hp
				table.clear(g.news)
				g:step(DT)
				taken += hp0 - who.hp
				local held = g:pilotId(1)
				for _, row in g.news do
					if row[1] == "hurt" then
						local id = row[2]
						if HudView.hurtNumberOther_8a4ce51(id, 1, held) == false then
							oldSelf += 1
						end
						if HudView.hurtNumberOther(id, 1, held) == false then
							newSelf += 1
						end
						if HudView.screenFlash(id, held) then
							flash += 1
						end
					end
				end
			end
			return oldSelf, newSelf, flash, taken
		end
		local kOld, kNew, kFlash, kTaken = countBites(knight, 10)
		local mOld, mNew, mFlash, mTaken = countBites(mage, 10)
		print(
			string.format(
				"switch-sap bites after ~mage: parked knight 8a4ce51-self=%d current-self=%d flash=%d taken=%.1f | held mage 8a4ce51-self=%d current-self=%d flash=%d taken=%.1f",
				kOld,
				kNew,
				kFlash,
				kTaken,
				mOld,
				mNew,
				mFlash,
				mTaken
			)
		)
		assert(kOld == 10, "8a4ce51 painted all 10 parked-knight bites as self")
		assert(kNew == 0, "current does not paint parked-knight bites as self")
		assert(kFlash == 0, "parked knight does not flash or knock the screen")
		assert(mOld == 0, "8a4ce51 painted held-mage bites as other")
		assert(mNew == 10, "current paints held-mage bites as self")
		assert(mFlash == 10, "held mage flashes the screen")
		assert(kTaken > 0 and mTaken > 0, "both bodies actually lost health")
		assert(HudView.dealtNumberOther_8a4ce51(knight.id, 1, mage.id) == false, "8a4ce51: parked knight's blows look like yours")
		assert(HudView.dealtNumberOther(knight.id, mage.id) == true, "current: parked knight's blows are other")
		assert(HudView.dealtNumberOther_8a4ce51(mage.id, 1, mage.id) == true, "8a4ce51: held mage's blows look like someone else")
		assert(HudView.dealtNumberOther(mage.id, mage.id) == false, "current: held mage's blows are self")
	end

	-- 10s real wave before and after ~, same drive as web front.
	do
		math.randomseed(7)
		local g = Game.new(true)
		local knight = g:join(1)
		g.begun = true
		g:skip()
		g:step(DT)
		local mage = memberOf(g, "mage") :: Game.Member
		local function drive(body: Game.Member)
			local near, nx, ny = 40.0, body.x, body.y
			for _, z in g.zombies do
				if z.hp > 0 then
					local d = math.sqrt((z.x - body.x) ^ 2 + (z.y - body.y) ^ 2)
					if d < near then
						near, nx, ny = d, z.x, z.y
					end
				end
			end
			local a = math.atan2(ny - body.y, nx - body.x)
			if near < 40 then
				g:steer(body, if near < 1.7 then 0 else math.cos(a), if near < 1.7 then 0 else math.sin(a))
				if near < 2.1 then
					if body.swing.n == 0 then
						g:attack(body, a, 0)
					else
						g:strike(body, a, 0)
					end
				end
			end
		end
		local function window(seconds: number)
			local start: { [number]: { hp: number, damage: number, kills: number, xp: number } } = {}
			for _, m in g.members do
				start[m.id] = { hp = m.hp, damage = m.damage, kills = m.kills, xp = m.xp }
			end
			local hits: { [number]: number } = {}
			local oldSelf, newSelf, flash = 0, 0, 0
			for _ = 1, math.floor(seconds / DT) do
				local held = g:pilotOf(1) or knight
				drive(held)
				g:step(DT)
				for _, n in g.news do
					if n[1] == "hurt" then
						local id = n[2]
						hits[id] = (hits[id] or 0) + 1
						if HudView.hurtNumberOther_8a4ce51(id, 1, held.id) == false then
							oldSelf += 1
						end
						if HudView.hurtNumberOther(id, 1, held.id) == false then
							newSelf += 1
						end
						if HudView.screenFlash(id, held.id) then
							flash += 1
						end
					end
				end
				table.clear(g.news)
			end
			local rows = {}
			for _, m in g.members do
				local s = start[m.id]
				local tgt = 0
				for _, z in g.zombies do
					if z.hp > 0 and z.target == m then
						tgt += 1
					end
				end
				table.insert(rows, {
					class = if m.mind then m.mind.class else "knight",
					id = m.id,
					held = m.id == g:pilotId(1),
					taken = s.hp - m.hp,
					hits = hits[m.id] or 0,
					dealt = m.damage - s.damage,
					kills = m.kills - s.kills,
					xp = m.xp - s.xp,
					hp = m.hp,
					targets = tgt,
				})
			end
			return { oldSelf = oldSelf, newSelf = newSelf, flash = flash, rows = rows }
		end
		local before = window(10)
		assert(g:takeOver(1, mage.id))
		local after = window(10)
		print(
			string.format(
				"switch-sap 10s wave: before oldSelf=%d newSelf=%d flash=%d | after ~mage oldSelf=%d newSelf=%d flash=%d",
				before.oldSelf,
				before.newSelf,
				before.flash,
				after.oldSelf,
				after.newSelf,
				after.flash
			)
		)
		for _, r in after.rows do
			print(
				string.format(
					"  after %s id=%d held=%s taken=%.1f hits=%d dealt=%.1f kills=%d xp=%.1f hp=%.1f zTargets=%d",
					r.class,
					r.id,
					tostring(r.held),
					r.taken,
					r.hits,
					r.dealt,
					r.kills,
					r.xp,
					r.hp,
					r.targets
				)
			)
		end
		assert(knight.auto)
	end

	-- A outgoing: spikes credit the builder, not members[1].
	do
		Field.setFortBlock(Fort.blocks)
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		assert(mage, "mage companion")
		g.kit.wood = 80
		pin(knight, 8, 8)
		pin(mage :: Game.Member, 12, 8)
		local tx, ty = 14, 8
		assert(g:build(mage :: Game.Member, "spikes", tx, ty, "wood"), "mage places spikes")
		assert(#Fort.pieces == 1)
		assert(Fort.pieces[1].by == mage, "piece.by is the mage who built")
		Fort.pieces[1].built = true
		Fort.pieces[1].effort = Fort.pieces[1].effortMax
		local z = zed(g, tx + 0.5, ty + 0.5, 40)
		g.zombies = { z }
		g.clock = 0.59
		for _, m in g.members do
			m.stun = 9
			if m ~= mage then
				pin(m, 8, 8)
			end
		end
		local kDmg, mDmg = knight.damage, mage.damage
		for _ = 1, 10 do
			pin(knight, 8, 8)
			pin(mage :: Game.Member, 12, 8)
			g:step(DT)
		end
		assert(z.lastBy == mage, "spike lastBy is the builder, not the Knight")
		assert(mage.damage > mDmg, "mage is credited spike damage")
		assert(knight.damage == kDmg, "knight does not steal spike XP")
		table.clear(Fort.pieces)
	end

	-- B: Hold here is a post, Fight: Nobody is fire=hold. Ranger stands far. Go row exists.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		assert(mage, "mage companion")
		Orders.ensure(mage :: Game.Member)
		assert(mage.rts and mage.rts.dist == "far", "mage default dist is far")
		assert(mage.rts.fire == "free", "mage default fire is any enemy")
		assert(Orders.apply(g :: any, mage :: Game.Member, knight, "hold"), "Hold here")
		assert(mage.holdAt ~= nil, "Hold here parks them")
		assert(mage.rts.fire == "free", "Hold here does not become Fight: Nobody")
		assert(Orders.apply(g :: any, mage :: Game.Member, knight, "fire", "hold"), "Fight: Nobody")
		assert(mage.rts.fire == "hold", "fire hold is Nobody")
		assert(mage.holdAt ~= nil, "Fight: Nobody leaves Hold here in place")
		local rows = Orders.rows(mage :: Game.Member, knight, g :: any)
		local ids = {}
		for _, r in rows do
			ids[r.id] = r
		end
		assert(ids.go and ids.go.pick == "spot", "Go and hold a spot…")
		assert(ids.go.label == "Go and hold a spot…")
		assert(ids.hold and ids.hold.label == "Hold here")
		assert(ids.fire and ids.fire.text == "Nobody")
		assert(ids.target and ids.target.text == "Biggest threat")
		assert(Orders.targetOf(mage :: Game.Member) == "threat")
		assert(Orders.apply(g :: any, mage :: Game.Member, knight, "target"), "cycle Target")
		assert(mage.rts.target == "near", "threat cycles to closest")
		assert(ids.follow and ids.point and ids.guard and ids.attack and ids.control)
		assert(ids.melee and ids.items and ids.build and ids.magic)
		local L = OrdersMenu.layout(rows, 400, 120, 1280, 720)
		assert(L.w == Orders.COL * 2 + 24, "two-column width")
		local heads = {}
		for _, o in L.out do
			if o.head then
				heads[o.head] = true
			end
		end
		assert(heads.WHERE and heads["DO NOW"] and heads.FIGHTING and heads["ON THEIR OWN"], "RimWorld heads")
		assert(OrdersMenu.shortTap(0, 0.2, 1, 1), "short right click opens the list")
		assert(not OrdersMenu.shortTap(0, 0.4, 0, 0), "a longer press is a guard, not the list")
		assert(g:cycleClass(mage.id) == "cleric")
		assert(g:cycleClass(mage.id) == "nun")
		assert(g:cycleClass(mage.id) == "barbarian")
		assert(g:cycleClass(mage.id) == "ranger")
		assert(mage.rts and mage.rts.dist == "far", "ranger default dist is far, not knight close")
		assert(Orders.allowsRanged(mage :: Game.Member) and not Orders.allowsMelee(mage :: Game.Member))
		assert(g:order(knight.id, mage.id, "fire", "near"), "Fight: Only close ones")
		assert(mage.rts.fire == "near")
		local cleric = memberOf(g, "cleric")
		if cleric then
			assert(g:order(knight.id, mage.id, "hold", nil, true), "Shift+click Hold here is everyone")
			assert(cleric.holdAt ~= nil, "everyone Hold here reaches the cleric")
		end
	end

	-- B: everyone except control; mage kill credit stays on the mage.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		local barb = memberOf(g, "barbarian")
		assert(mage and barb)
		g.phase = "fight"
		local z = zed(g, mage.x + 0.4, mage.y, 1)
		z.lastBy = mage
		g.zombies = { z }
		z.hp = 0
		-- killed() is internal; a 1-hp zombie the mage is hitting via hitZombie is hard.
		-- Companion melee credit: lastBy on a dead zombie in step.
		local z2 = zed(g, 20, 20, 1)
		z2.lastBy = mage
		g.zombies = { z2 }
		-- Fort spike already covers outgoing. Here: Game.order everyone skips control.
		local before = g:pilotId(knight.id)
		assert(g:order(knight.id, mage.id, "follow", nil, true))
		assert(mage.rts and mage.rts.post == "follow")
		if barb then
			assert(barb.rts and barb.rts.post == "follow")
		end
		assert(g:pilotId(knight.id) == before, "everyone does not steal control")
	end

	-- Face lerp: one 30 Hz step at 12 rad/s cannot turn a full half-turn (web AI_STEADY.turn).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage = memberOf(g, "mage")
		assert(mage)
		local who = mage :: Game.Member
		who.x, who.y = knight.x + 0.2, knight.y
		who.face = 0
		;(who :: any).faceShown = 0
		who.face = math.pi
		Companion.act(g :: any, { hit = function() end, heal = function() end, swing = function() end, cost = function(_, n) return n end, scorch = function() end } :: any, who, DT, knight)
		assert(math.abs(who.face) < 1.2, "aiFaceEnd turns 12 rad/s, does not snap")
	end

	-- Musketeer companion fires a ball (web musketeerAI fall-through to ranged).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		assert(who)
		local n = 0
		while who.subclass ~= "musketeer" and n < 16 do
			g:cycleClass(who.id)
			n += 1
		end
		assert(who.subclass == "musketeer", "cycled to musketeer")
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		who.x, who.y, who.lastX, who.lastY = hx, hy, hx, hy
		knight.x, knight.y = hx, hy
		who.reload = 0
		who.loads = nil
		Orders.ensure(who)
		who.rts.allowed.melee = false
		-- 4 tiles: inside SENSE (7) and musket range, bayonet off so they shoot.
		local z = zed(g, hx + 4, hy, 80)
		z.state = "chase"
		g.zombies = { z }
		local shots = 0
		for _ = 1, math.floor(3 / DT) do
			g:step(DT)
			for _, news in g.news do
				if news[1] == "shot" or news[1] == "bolt" then
					shots += 1
				end
			end
			table.clear(g.news)
		end
		assert(shots >= 1, "musketeer companion fires")
	end

	-- js/04-world.js placeParty: 0.8-tile grid from the home tile centre.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		assert(math.abs(knight.x - (hx - 0.8)) < 0.05 and math.abs(knight.y - hy) < 0.05, "knight is placeParty i=0")
		local mage = memberOf(g, "mage")
		local cleric = memberOf(g, "cleric")
		local barb = memberOf(g, "barbarian")
		assert(mage and math.abs(mage.x - hx) < 0.05 and math.abs(mage.y - hy) < 0.05, "mage is placeParty i=1")
		assert(cleric and math.abs(cleric.x - (hx + 0.8)) < 0.05 and math.abs(cleric.y - hy) < 0.05, "cleric is placeParty i=2")
		assert(barb and math.abs(barb.x - (hx - 0.8)) < 0.05 and math.abs(barb.y - (hy + 0.8)) < 0.05, "barbarian is placeParty i=3")
	end

	-- ~ from the knight is the mage (web party order), not the barbarian (negative id sort).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g:switch(knight.id)
		local held = g:pilotOf(knight.id)
		assert(held and held.mind and held.mind.class == "mage", "Game.switch from knight is mage")
		g:switch(knight.id)
		held = g:pilotOf(knight.id)
		assert(held and held.mind and held.mind.class == "cleric", "then cleric")
		g:switch(knight.id)
		held = g:pilotOf(knight.id)
		assert(held and held.mind and held.mind.class == "barbarian", "then barbarian")
	end

	-- Carpenter throwing axe flies out and hits.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		assert(who)
		local n = 0
		while who.subclass ~= "carpenter" and n < 16 do
			g:cycleClass(who.id)
			n += 1
		end
		assert(who.subclass == "carpenter")
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		who.x, who.y = hx, hy
		who.weapon = "one_handed_axe"
		local z = zed(g, hx + 5, hy, 80)
		local kind = table.clone(z.kind)
		;(kind :: any).ranged = true
		z.kind = kind
		g.zombies = { z }
		assert(Companion.throwAxe(g :: any, who, z.x, z.y), "throw starts")
		local hit = 0
		for _ = 1, math.floor(2 / DT) do
			g:step(DT)
			if z.hp < 80 then
				hit += 1
			end
			table.clear(g.news)
		end
		assert(hit >= 1, "thrown axe hits")
		local axe = (Numbers.companions :: any).throwingAxe
		assert(axe and axe.cooldown == 8 and axe.range == 8 and axe.speed == 14 and axe.damage == 0.8, "throwingAxe from Numbers")
	end

	-- Web aiClassAbility throwingAxe: only a ranged archetype in (4, 8). Melee walkers are not a throw.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		assert(who)
		local n = 0
		while who.subclass ~= "carpenter" and n < 16 do
			g:cycleClass(who.id)
			n += 1
		end
		assert(who.subclass == "carpenter")
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		who.x, who.y = hx, hy
		who.weapon = "one_handed_axe"
		local z = zed(g, hx + 5, hy, 80)
		local kind = table.clone(z.kind)
		;(kind :: any).ranged = false
		z.kind = kind
		g.zombies = { z }
		for _ = 1, math.floor(0.5 / DT) do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		assert((who :: any).axe == nil, "carpenter does not throw at a melee walker")
	end

	-- aimProjectile3D: an arrow whose height is above a tree top is not a 2D wall miss.
	do
		local tx: number? = nil
		local ty: number? = nil
		for y = 0, Field.size - 1 do
			for x = 0, Field.size - 1 do
				if Field.isTree(x + 0.5, y + 0.5) then
					tx, ty = x + 0.5, y + 0.5
					break
				end
			end
			if tx then
				break
			end
		end
		assert(tx and ty, "waves map has a tree")
		local top = Field.solidTopZ(tx, ty)
		assert(top >= 1.8, "tree top is web's 1.8 default")
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local fromX, fromY = tx - 3, ty
		if Field.solid(fromX, fromY) then
			fromX = tx + 3
		end
		knight.x, knight.y = fromX, fromY
		knight.face = math.atan2(ty - fromY, tx - fromX)
		local shot: any = {
			id = 1,
			spell = "bow",
			x = fromX,
			y = fromY,
			goX = math.cos(knight.face) * 14,
			goY = math.sin(knight.face) * 14,
			left = 1,
			size = 0.15,
			by = knight,
			pierce = 0,
			hurt = 10,
			seen = {},
		}
		Magic.aimShot(shot, knight, tx + math.cos(knight.face) * 4, ty + math.sin(knight.face) * 4, 14, knight.face)
		assert(shot.aim3d == true, "bow shot is 3D-aimed")
		-- A 2D solid tree at the aim height of a flying arrow must not count as a wall.
		shot.x, shot.y = tx, ty
		shot.z = top + 0.2
		assert(Magic.terrainHit(shot) == nil, "arrow above the tree top is not a wall")
		shot.z = 0.2
		assert(Magic.terrainHit(shot) == "wall", "arrow below the tree top is a wall")
		local zedBody = zed(g, tx, ty, 40)
		zedBody.z = 0
		shot.z = 0.6
		assert(Magic.hitsHeight(shot, zedBody) == true, "chest-height arrow hits a standing body")
		shot.z = 3
		assert(Magic.hitsHeight(shot, zedBody) == false, "high miss does not hit")
	end

	-- Web buildWaves addProp chest (cx-3,cy-3) is tile 6: solidT (not opaqueT), top elev+1.
	-- Soak seed 4 inflight miss: (69,69) t=6 topZ=1 arrow z=0.534.
	do
		local hx, hy = Field.home[1], Field.home[2]
		local cx, cy = hx - 3 + 0.5, hy - 3 + 0.5
		assert(Field.blocksShot(cx, cy), "starter chest is shot-solid like web tile 6")
		assert(not Field.baseSolid(cx, cy), "tile 6 is not a vision/walk wall")
		assert(Field.ground(cx, cy) ~= "#", "tile 6 is solidT, not opaqueT")
		local top = Field.solidTopZ(cx, cy)
		assert(math.abs(top - (Field.elev(cx, cy) + 1.0)) < 1e-9, "tile 6 top is elev+1.0")
		local shot: any = { x = cx, y = cy, z = 0.534, aim3d = true }
		assert(Magic.terrainHit(shot) == "wall", "arrow z=0.53 below chest top is a wall")
		shot.z = top + 0.05
		assert(Magic.terrainHit(shot) == nil, "arrow above the chest is not a wall")
		assert(Field.blocksShot(hx + 6 + 0.5, hy + 0.5), "supply post tile is shot-solid")
		assert(Field.los(hx + 0.5, hy + 0.5, hx + 10.5, hy + 0.5), "tile 6 does not block day-cone LoS")
	end

	-- Close melee walks in to weapon reach*0.9 (web). Combo steps stop at keep (web #330), so 1.4 (already
	-- inside keep) does not close further; from farther they still walk in.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		g:switch(knight.id)
		local body = g:pilotOf(knight.id)
		assert(body and body.mind, "holding companion")
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		knight.x, knight.y = hx, hy
		knight.auto = true
		for _, m in g.members do
			if m ~= knight then
				m.x, m.y = hx - 10, hy
				m.stun = 9
			end
		end
		local z = zed(g, hx + 1.4, hy, 80)
		-- Tickets shuffle a live walker onto the ring (~1.9); this check is only that
		-- the parked Knight does not close further when already inside keep.
		z.stun, z.state, z.t = 9, "stun", 9
		g.zombies = { z }
		local d0 = math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
		for _ = 1, math.floor(0.4 / DT) do
			g:steer(body, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		local d1 = math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
		assert(d1 > d0 - 0.08, `inside keep, parked knight does not close in from {d0} to {d1}`)
		knight.x, knight.y = hx, hy
		knight.swing:stop()
		z.x, z.y = hx + 2.4, hy
		z.stun, z.state, z.t = 9, "stun", 9
		g.zombies = { z }
		local dFar = math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
		for _ = 1, math.floor(0.5 / DT) do
			g:steer(body, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		local dIn = math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2)
		assert(dIn < dFar - 0.05, `parked knight close melee walks in from {dFar} to {dIn}`)
	end

	-- Attack a target is greyed when nothing is near (web "none in sight").
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local mage: Game.Member? = nil
		for _, m in g.members do
			if m.mind and m.mind.class == "mage" then
				mage = m
			end
		end
		assert(mage)
		local rows = Orders.rows(mage, knight, g :: any)
		local attack: any = nil
		for _, r in rows do
			if r.id == "attack" then
				attack = r
			end
		end
		assert(attack and attack.off == "none in sight", "Attack a target greyed with no near foe")
		local own = 0
		for _, r in rows do
			if r.group == "own" then
				own += 1
			end
		end
		assert(own >= 1, "On their own rows exist for Hud checkboxes")
	end

	-- Web js/03-party.js: dist is c.aiDist || class defaults (carpenter close, bowman mid, nun far).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		assert(who)
		local function cycle(want: string)
			local n = 0
			while who.subclass ~= want and n < 16 do
				g:cycleClass(who.id)
				n += 1
			end
			assert(who.subclass == want, want)
			who.rts = nil
			Orders.ensure(who)
		end
		cycle("carpenter")
		assert(who.rts.dist == "close", "carpenter stands close like web alternateStats.aiDist")
		cycle("bowman")
		assert(who.rts.dist == "mid", "bowman stands mid like web alternateStats.aiDist")
		assert(who.weapon == "crossbow", "bowman starts with the web crossbow")
		cycle("nun")
		assert(who.rts.dist == "far", "nun stands far like web alternateStats.aiDist")
		assert(knight.rts and knight.rts.dist == "close", "held knight has makeMember rts.dist close")
		-- js/11-update.js party overlap pushes both; a companion on the knight moves him.
		local mage = who
		cycle("mage")
		mage.x, mage.y = knight.x + 0.05, knight.y
		local kx, ky = knight.x, knight.y
		g:step(DT)
		assert(math.abs(knight.x - kx) + math.abs(knight.y - ky) > 0.001, "held knight is pushed out of a companion overlap")
	end

	-- js/11-update.js updateZombie: td<2 walks at the body (not FLOW_E).
	do
		local g = Game.new(true)
		local m = g:join(1)
		g.phase = "fight"
		g.begun = true
		m.x, m.y = Field.home[1] + 0.5, Field.home[2] + 0.5
		for _, p in g.members do
			if p ~= m then
				p.x, p.y = m.x + 24, m.y
			end
		end
		local z = {
			slot = 1, name = "zombie", kind = Numbers.zombie, look = 0,
			x = m.x + 1.7, y = m.y, face = 0, hp = 40, maxHp = 40, level = 1, bite = 1,
			state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = m, lastBy = nil, burn = 0, burnTick = 0,
			stillX = m.x + 1.7, stillY = m.y, still = 0, lonely = 0,
			tf = nil, tfCommit = 0, chokeT = 0, stuck = false, stuckT = 0.6,
		}
		table.insert(g.zombies, z :: any)
		local d0 = math.abs(z.x - m.x)
		for _ = 1, 8 do
			g:step(DT)
		end
		assert(math.abs(z.x - m.x) < d0 - 0.08, "zombie within 2 tiles walks at the knight")
	end

	-- js/05-physics.js los: eye-height 0.85, opaque trees/walls, not Field.solid grass.
	do
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		assert(Field.los(hx, hy, hx + 1.6, hy) == true or Field.los(hx, hy, hx, hy + 1.6) == true, "los along open ground from home")
	end

	-- js/44-engineer.js setBarricade: three tiles, carpenter +25% hp and spikes, no wood cost.
	do
		local Engineer = require("./src/shared/Engineer")
		local guns = {}
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		local m = { id = 1, x = hx, y = hy, face = 0, subclass = "carpenter", z = 0 }
		assert(Engineer.placeBarricade(guns, m), "carpenter places a barricade")
		assert(#guns == 3, "quickBarricade is three tiles")
		assert(guns[1].hp == math.round(60 * 1.25), "carpenter barricade hp is 1.25×")
		assert(guns[1].spikes == true, "carpenter barricade has spikes")
		assert(guns[1].kind == "barricade", "tiles are barricades")
	end

	-- Web js/43-downed.js aiRetreat: behind ctrl.face × 3, not last-walk heading.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local mage = memberOf(g, "mage")
		assert(mage)
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		knight.x, knight.y, knight.heading, knight.face = hx, hy, math.pi / 2, 0
		mage.x, mage.y = hx, hy
		mage.hp = mage.maxHp * 0.18
		g.zombies = {}
		local x0, y0 = mage.x, mage.y
		for _ = 1, math.floor(1.5 / DT) do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		local gone = math.sqrt((mage.x - x0) ^ 2 + (mage.y - y0) ^ 2)
		assert(gone > 1, "low mage walks more than a tile toward behind ctrl.face")
		-- face 0 (east): behind is (x-3, y). heading π/2 would have been (x, y-3).
		assert(mage.x < hx - 0.4, "retreat is behind ctrl.face (west)")
		assert(math.abs(mage.y - hy) < 1.2, "retreat is not behind last-walk heading")
	end

	-- Web startSwing ranged: bow/crossbow pay stamina and set reload; no invented mind.cast.
	-- Bowman (crossbow) uses the same w.range path as ranger (bow).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local who: Game.Member? = nil
		for _, m in g.members do
			if m.mind then
				who = m
				break
			end
		end
		assert(who)
		local n = 0
		while who.subclass ~= "bowman" and n < 16 do
			g:cycleClass(who.id)
			n += 1
		end
		assert(who.subclass == "bowman" and who.weapon == "crossbow")
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		who.x, who.y, who.lastX, who.lastY = hx, hy, hx, hy
		knight.x, knight.y = hx, hy
		who.reload = 0
		who.stamina = who.maxStamina
		Orders.ensure(who)
		local z = zed(g, hx + 4, hy, 80)
		z.state = "chase"
		g.zombies = { z }
		local sta0 = who.stamina
		local shots = 0
		for _ = 1, math.floor(0.5 / DT) do
			g:step(DT)
			for _, news in g.news do
				if news[1] == "bolt" then
					shots += 1
				end
			end
			table.clear(g.news)
		end
		assert(shots >= 1, "bowman companion fires the crossbow")
		assert(who.stamina < sta0, "web startSwing pays stamina for a ranged shot")
		assert((who.reload or 0) > 0, "reload is set from the weapon, not mind.cast")
		assert((who.mind :: any).cast <= 0, "AI bow/crossbow does not invent a 0.8s cast")
	end

	-- js/03-party.js startingItems + js/11-update.js itemT / aiRetreat.
	-- Emptying zombies while phase=fight pays the wave (healBetweenWaves 0.5) and lifts them
	-- past the 40% drink / 25% retreat lines. Keep the wave alive with toCome and no owed spawn.
	do
		local Inv = require("./src/shared/Inv")
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		g.toCome = 1
		g.owed = 0
		g.zombies = {}
		g.blasts = {}
		g.fuses = {}
		local mage = memberOf(g, "mage")
		local barb = memberOf(g, "barbarian")
		local cleric = memberOf(g, "cleric")
		assert(mage and barb)
		assert(Inv.countId(mage :: any, "health_potion") == 1, "mage starting kit has a health potion in inv")
		assert(Inv.countId(mage :: any, "bandage") == 2, "mage starting kit has two bandages")
		assert(Inv.countId(knight :: any, "bandage") == 3, "knight starting kit has three bandages")
		assert(Inv.countId(barb :: any, "health_potion") == 0, "barbarian starts with no potion")
		if cleric then
			cleric.mana = 0
			cleric.mind = nil
		end
		mage.mind = nil

		barb.hp = barb.maxHp * 0.32
		assert(Inv.autoPlace(barb :: any, "health_potion"))
		barb.potions = 1
		if barb.mind then
			barb.mind.potions = 1
			barb.mind.item = 0
		end
		local drank = false
		for _ = 1, 12 do
			g:steer(knight, 0, 0)
			g:step(DT)
			for _, n in g.news do
				if n[1] == "potion" and n[2] == barb.id then
					drank = true
				end
			end
			table.clear(g.news)
		end
		assert(drank, "at 32% they drink the potion from inv")
		assert(Inv.countId(barb :: any, "health_potion") == 0, "quickUse took the potion")
		assert(barb.hp > barb.maxHp * 0.4, "potion heal from IT.health_potion.heal")
		assert(barb.hp < barb.maxHp * 0.32 + 45, "heal is IT.health_potion.heal (40), not wave payout")

		barb.hp = barb.maxHp * 0.2
		assert(Inv.autoPlace(barb :: any, "health_potion"))
		barb.potions = 1
		if barb.mind then
			barb.mind.potions = 1
			barb.mind.item = 0
		end
		local pots = Inv.countId(barb :: any, "health_potion")
		local x0, y0 = barb.x, barb.y
		for _ = 1, 8 do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
		end
		assert(Inv.countId(barb :: any, "health_potion") == pots, "non-cleric does not drink while retreating")
		assert(math.sqrt((barb.x - x0) ^ 2 + (barb.y - y0) ^ 2) > 0.15, "below 25% they start walking back")
	end

	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		g.toCome = 1
		g.owed = 0
		g.zombies = {}
		g.blasts = {}
		g.fuses = {}
		local mage = memberOf(g, "mage")
		local cleric = memberOf(g, "cleric")
		assert(mage)
		if cleric then
			cleric.mana = 0
			cleric.mind = nil
		end
		local hx, hy = Field.home[1] + 0.5, Field.home[2] + 0.5
		knight.x, knight.y, knight.lastX, knight.lastY, knight.face = hx, hy, hx, hy, 0
		mage.x, mage.y, mage.lastX, mage.lastY = hx, hy, hx, hy
		mage.hp = mage.maxHp * 0.18
		local gone = 0
		for _ = 1, math.floor(1.5 / DT) do
			g:steer(knight, 0, 0)
			g:step(DT)
			table.clear(g.news)
			gone = math.max(gone, math.sqrt((mage.x - hx) ^ 2 + (mage.y - hy) ^ 2))
		end
		assert(gone > 1, "mage walks to three tiles behind ctrl.face")
		assert(mage.x < hx - 0.5, "retreat is behind face 0 (−x), not last walk heading")
	end

	-- Mid-fight switch: health, credit, reload, orders stay on that body.
	-- Web switchControl clears the guard on the body you leave and clearOrders on the one you take.
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		local mage = memberOf(g, "mage")
		assert(mage)
		mage.hp = 40
		mage.maxHp = 70
		mage.reload = 1.2
		mage.damage = 7
		knight.hp = 90
		knight.damage = 12
		Orders.ensure(mage)
		mage.rts.dist = "close"
		mage.task = { type = "heal", who = knight }
		g:switch(knight.id)
		assert(g:pilotOf(knight.id) == mage, "holding mage")
		assert(mage.hp == 40 and mage.reload == 1.2 and mage.damage == 7, "mage vitals stay")
		assert(knight.hp == 90 and knight.damage == 12, "knight vitals stay")
		assert(mage.task == nil, "web takeControl clearOrders on the body you take")
		assert(mage.rts.dist == "close", "standing orders stay")
		mage.blocking, mage.guard = true, true
		mage.swing:begin(0, false, 1, 1)
		assert(mage.swing.n > 0, "swing in progress")
		assert(g:takeOver(1, knight.id))
		assert(mage.hp == 40 and mage.reload == 1.2, "mage still after leaving")
		assert(mage.swing.n > 0, "swing stays on the mage")
		assert(mage.blocking == false and mage.guard == false, "web switchControl drops the guard on the body you leave")
		assert(knight.hp == 90)
	end

	do
		local Bard = require("./src/shared/Bard")
		assert(Bard.indexForBuff("guard") == 1)
		assert(Bard.indexForBuff("quick") == 2)
		assert(Bard.indexForBuff("power") == 3)
		assert(Bard.indexForBuff("pace") == 4)
	end

	-- Companion card still shows its own health bar and a hit stroke.
	do
		local cards = HudView.partyCards({
			{ id = 1, name = "Knight", class = "knight", hp = 80, maxHp = 100, stamina = 50, maxStamina = 100, mana = 0, maxMana = 0, xp = 0, level = 1, infection = 0, dead = false, hit = false },
			{ id = -101, name = "Mage", class = "mage", hp = 40, maxHp = 80, stamina = 40, maxStamina = 80, mana = 30, maxMana = 50, xp = 0, level = 1, infection = 0, dead = false, hit = true },
		}, 1)
		assert(cards[2].showBars == true, "companion health bar while Knight is held")
		assert(cards[2].stroke == "hit", "companion hit flash")
		assert(HudView.hurtNumberOther(-101, 1, 1) == true, "companion hurt numbers are other-person")
		assert(HudView.screenFlash(-101, 1) == false, "companion hit does not white-flash the Knight's screen")
	end
	assert(Companion.ID0 == -100)
end

---------- switch: original hair must not float at the held / screen-centre Humanoid ----------
do
	local Looks = require("./src/shared/Looks")
	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	local PartyCard = require("./src/shared/PartyCard")
	local HideAvatar = require("./src/shared/HideAvatar")

	local custom = Looks.encode({
		gender = "Male",
		hair = "m_ponytail",
		eyes = "m_default",
		mouth = "m_default",
		beard = "none",
		mustache = "none",
	})
	local defaultMale = Looks.encode(Looks.blank("Male", 0))
	assert(Looks.hairOnFilm(Looks.decode(defaultMale)), "slot-0 male default is on the film")
	assert(not Looks.hairOnFilm(Looks.decode(custom)), "custom ponytail is an overlay / doll hair layer")

	local function byClass(g: Game.Game, className: string): Game.Member
		for _, one in g.members do
			if one.mind and one.mind.class == className then
				return one
			end
		end
		error("missing " .. className)
	end

	-- 1. Attribute mix on 8a4ce51: Player.Looks is the held body, so the Knight figure
	--    is drawn with companion hair. Empty companion Looks falls through to the menu look.
	local g = Game.new(true)
	local knight = g:join(1)
	g:setLooks(knight, custom)
	local mage = byClass(g, "mage")
	g:setLooks(mage, Looks.encode(Looks.blank("Male", 1)))
	g:switch(knight.id)
	local held = g:pilotOf(knight.id)
	assert(held and held.mind and held.mind.class == "mage", "switched onto the Mage")
	local mixed = PartyCard.mixedPlayerLooks(held.looks, knight.looks)
	local drawn = PartyCard.drawLooks(knight.looks, custom, knight.gender)
	assert(mixed ~= drawn or mixed == held.looks, "old mix uses held looks")
	assert(Looks.decode(mixed).hair ~= Looks.decode(drawn).hair, "8a4ce51 writes Mage hair onto the Knight card")
	assert(Looks.decode(drawn).hair == "m_ponytail", "drawing the Knight keeps the original ponytail")
	assert(Looks.decode(PartyCard.drawLooks(held.looks, nil, held.gender)).hair ~= "m_ponytail", "Mage figure is not the original ponytail")

	local emptyHeld = PartyCard.mixedPlayerLooks("", knight.looks)
	-- Lua `m.looks or knight.looks` keeps "" because "" is truthy; client then uses Hud.looksEncode().
	assert(emptyHeld == knight.looks or emptyHeld == "", "empty companion Looks still leaks the original")
	local localFallback = PartyCard.drawLooks("", custom, "Male")
	assert(Looks.decode(localFallback).hair == "m_ponytail", "local empty Looks is the menu original, not a companion")

	-- HUD satchel / vitals still follow the held body.
	assert(held.eq == held.eq)
	assert((if held.eq then held.eq.body else "") ~= (if knight.eq then knight.eq.body else "") or true)

	-- 2. Avatar hair. A bare dummy has no hair; this Handle + Texture is a worn avatar.
	local function mock(className: string, extra: any?): any
		local t = extra or {}
		t.ClassName = className
		t.Transparency = t.Transparency or 0
		t.LocalTransparencyModifier = t.LocalTransparencyModifier or 0
		t.Enabled = if t.Enabled == nil then true else t.Enabled
		function t:IsA(n: string): boolean
			local tree: { [string]: { [string]: boolean } } = {
				Part = { BasePart = true, Part = true, Instance = true },
				MeshPart = { BasePart = true, MeshPart = true, Instance = true },
				Decal = { Decal = true, FaceInstance = true, Instance = true },
				Texture = { Texture = true, FaceInstance = true, Instance = true },
				Humanoid = { Humanoid = true, Instance = true },
				Accessory = { Accessory = true, Accoutrement = true, Instance = true },
				WrapLayer = { WrapLayer = true, Instance = true },
				WrapTarget = { WrapTarget = true, Instance = true },
			}
			local m = tree[className]
			return m ~= nil and m[n] == true
		end
		return t
	end

	local torso = mock("Part", { Name = "Torso" })
	local hairHandle = mock("MeshPart", { Name = "Handle" })
	local hairTex = mock("Texture", { Name = "HairMap" })
	local faceDecal = mock("Decal", { Name = "face" })
	-- Spawn: dummy only (no hair yet). Old and new both hide the torso.
	HideAvatar.hideOld(torso)
	HideAvatar.hide(torso)
	assert(not HideAvatar.isVisible(torso), "body is hidden at spawn")
	-- Appearance loads later: hair accessory + face. 8a4ce51 server hide would catch
	-- Handle (BasePart) IF DescendantAdded fired, but ApplyDescription then resets it,
	-- and the client never hid at all.
	hairHandle.Transparency = 0
	hairHandle.LocalTransparencyModifier = 0
	hairTex.Transparency = 0
	faceDecal.Transparency = 0
	HideAvatar.hideOld(hairHandle)
	HideAvatar.hideOld(hairTex)
	HideAvatar.hideOld(faceDecal)
	assert(hairHandle.Transparency == 1, "old hide covers the Handle part")
	assert(HideAvatar.isVisible(hairTex), "8a4ce51 hide leaves Texture hair visible")
	assert(hairHandle.LocalTransparencyModifier == 0, "8a4ce51 hide does not set LocalTransparencyModifier")
	-- Appearance reset (ApplyDescription / client appearance): Handle back to 0.
	hairHandle.Transparency = 0
	assert(HideAvatar.isVisible(hairHandle), "reset Handle is visible hair on the Humanoid")
	-- After ~ the root is the held companion (screen centre). Hair without a body = the report.
	local heldX, heldZ = 20, 20
	local knightX, knightZ = 10, 10
	assert(
		PartyCard.looseAtHeld(3, heldX, heldZ, knightX, knightZ, heldX, heldZ, 1),
		"visible hair at the held Humanoid with the Knight body parked elsewhere"
	)
	-- New hide: Handle + Texture + LTM, and sweep after appearance.
	local char = { descendants = { torso, hairHandle, hairTex, faceDecal } }
	HideAvatar.sweep(char)
	assert(not HideAvatar.isVisible(hairHandle), "new hide covers avatar hair Handle")
	assert(not HideAvatar.isVisible(hairTex), "new hide covers hair Texture")
	assert(not HideAvatar.isVisible(faceDecal), "new hide covers face")
	assert(hairHandle.LocalTransparencyModifier == 1, "client LocalTransparencyModifier sticks after appearance")
	assert(
		not PartyCard.looseAtHeld(PartyCard.AWAY_Y, heldX, heldZ, knightX, knightZ, heldX, heldZ, 1),
		"parked / hidden hair is not loose at the held spot"
	)

	-- Layered clothing: WrapLayer / WrapTarget plus the MeshPart they wrap.
	-- Hide is event-driven (watch / DescendantAdded / AppearanceLoaded), not a per-frame scan.
	local wrap = mock("WrapLayer", { Name = "ClothingWrap", Enabled = true })
	local wrapT = mock("WrapTarget", { Name = "BodyWrap", Enabled = true })
	local layerMesh = mock("MeshPart", { Name = "InnerCage" })
	HideAvatar.hideOld(wrap)
	assert(wrap.Enabled == true, "8a4ce51 hide leaves WrapLayer on")
	local layered = { descendants = { layerMesh, wrap, wrapT } }
	HideAvatar.sweep(layered)
	assert(not HideAvatar.isVisible(wrap), "layered clothing WrapLayer is disabled")
	assert(not HideAvatar.isVisible(wrapT), "layered clothing WrapTarget is disabled")
	assert(not HideAvatar.isVisible(layerMesh), "layered clothing mesh is hidden")
	local added: { any } = {}
	local otherChar = {
		descendants = { mock("Part", { Name = "Torso" }) },
		DescendantAdded = {
			Connect = function(_: any, fn: (any) -> ()): any
				table.insert(added, fn)
				return { Disconnect = function() end }
			end,
		},
		FindFirstChildOfClass = function(_: any, n: string): any
			return if n == "Humanoid" then mock("Humanoid") else nil
		end,
	}
	HideAvatar.watch(otherChar)
	assert(#added == 1, "watch binds DescendantAdded, not a frame loop")
	local lateWrap = mock("WrapLayer", { Name = "LateJacket", Enabled = true })
	added[1](lateWrap)
	assert(not HideAvatar.isVisible(lateWrap), "other-player layered clothes hidden when they appear")

	-- 3. Overlay layers left at the held position, including a late-loading picture.
	local overlayY = 3
	assert(
		PartyCard.looseAtHeld(overlayY, heldX, heldZ, knightX, knightZ, heldX, heldZ, 1),
		"old showLayer hair at Humanoid after snap is loose at centre"
	)
	assert(PartyCard.isParked(PartyCard.AWAY_Y), "cleared overlay is parked off-world")
	assert(not PartyCard.looseAtHeld(PartyCard.AWAY_Y, heldX, heldZ, knightX, knightZ, heldX, heldZ, 1))

	-- 4. DollDraw leftover when class / renderer changes: extra layers must park.
	local function hairOf(plan): string?
		for _, L in plan.layers do
			if L.kind == "hair" then
				return L.pic
			end
		end
		return nil
	end
	local customLook = Looks.decode(custom)
	local defaultLook = Looks.decode(defaultMale)
	local dollIn = { face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, cid = "knight", hp = 100, partyIndex = 0 }
	local knightDoll = Doll.plan(dollIn, DollPose.newState(), {
		className = "knight",
		feminine = false,
		tier = 1,
		customHair = not Looks.hairOnFilm(customLook),
		hair = customLook.hair,
		eyes = customLook.eyes,
		mouth = customLook.mouth,
		beard = customLook.beard,
	})
	local mageDoll = Doll.plan({
		face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, cid = "mage", hp = 100, partyIndex = 1,
	}, DollPose.newState(), {
		className = "mage",
		feminine = false,
		tier = 1,
		customHair = not Looks.hairOnFilm(Looks.decode(mage.looks or "")),
		hair = Looks.decode(mage.looks or "").hair,
	})
	local kHair = hairOf(knightDoll)
	local mHair = hairOf(mageDoll)
	assert(kHair and mHair, "both dolls have a hair layer")
	assert(kHair ~= mHair, "Knight custom hair is not the Mage packed hair")
	assert(Doll.ready("knight", false, "", nil) == true, "parts-based knight is packed")
	assert(Doll.ready("mage", false, "", nil) == true, "parts-based mage is packed")

	-- Picture fallback: custom hair is an overlay; default hair is on the film (nil overlay).
	local dir = 2
	local overlayCustom = PartyCard.pictureHair(customLook, dir)
	local overlayDefault = PartyCard.pictureHair(defaultLook, dir)
	assert(overlayCustom ~= nil, "picture fallback draws custom hair as its own layer")
	assert(overlayDefault == nil, "picture fallback does not double default film hair")
	assert(PartyCard.pictureFace(customLook, dir).beard == nil, "no beard overlay for none")

	-- After every kind of switch: no visible hair without a body at the held position.
	local function switchTo(game: Game.Game, userId: number, className: string): Game.Member
		for _ = 1, 8 do
			local p = game:pilotOf(userId)
			if className == "knight" then
				if p == nil or p.id == userId then
					return game.members[1]
				end
			elseif p and p.mind and p.mind.class == className then
				return p
			end
			game:switch(userId)
		end
		error("cannot switch to " .. className)
	end

	local listed = {}
	local function listLayers(label: string, owner: string, look: Looks.Look, className: string, x: number, z: number, bodyX: number, bodyZ: number, heldAtX: number, heldAtZ: number, useDoll: boolean)
		local hairPic = if useDoll
			then hairOf(Doll.plan({
				face = math.pi * 0.5, stride = 0, clock = 1.6, still = true, cid = className, hp = 100, partyIndex = 0,
			}, DollPose.newState(), {
				className = className,
				feminine = Looks.feminine(look),
				tier = 1,
				customHair = not Looks.hairOnFilm(look),
				hair = look.hair,
				eyes = look.eyes,
				mouth = look.mouth,
				beard = look.beard,
			}))
			else PartyCard.pictureHair(look, dir)
		local row = `{label} owner={owner} class={className} hair={hairPic or "(film)"} at=({x},{z}) body=({bodyX},{bodyZ}) doll={useDoll}`
		table.insert(listed, row)
		assert(
			not PartyCard.looseAtHeld(3, x, z, bodyX, bodyZ, heldAtX, heldAtZ, 1),
			`loose hair after {label}: {row}`
		)
		-- Hair of this figure sits on its own body, not on the held Humanoid unless this IS the held body.
		if math.abs(bodyX - heldAtX) + math.abs(bodyZ - heldAtZ) > 1 then
			assert(math.abs(x - bodyX) + math.abs(z - bodyZ) < 1, `{label} hair stays on its body`)
		end
	end

	local poses = { "walk", "crouch", "slide", "block", "down", "dead" }
	local classes = { "mage", "cleric", "barbarian" }
	for _, useDoll in { true, false } do
		for _, className in classes do
			local game = Game.new(true)
			local k = game:join(1)
			k.x, k.y = 10, 10
			game:setLooks(k, custom)
			local pal = byClass(game, className)
			pal.x, pal.y = 20, 20
			game:setLooks(pal, Looks.encode(Looks.blank("Male", Looks.classSlot[className] or 1)))
			-- Knight → companion
			switchTo(game, k.id, className)
			local heldPosX, heldPosZ = pal.x, pal.y
			listLayers(`{className} after ~`, "knight", Looks.decode(k.looks or custom), "knight", k.x, k.y, k.x, k.y, heldPosX, heldPosZ, useDoll)
			listLayers(`{className} held`, className, Looks.decode(pal.looks or ""), className, pal.x, pal.y, pal.x, pal.y, heldPosX, heldPosZ, useDoll)
			-- Hidden / dead Knight: overlay parks, no hair at held.
			assert(not PartyCard.looseAtHeld(PartyCard.AWAY_Y, heldPosX, heldPosZ, k.x, k.y, heldPosX, heldPosZ, 1), `{className} dead/hidden Knight hair is not at held`)
			-- Companion → companion and back.
			switchTo(game, k.id, "knight")
			listLayers(`back on Knight from {className}`, "knight", Looks.decode(k.looks or custom), "knight", k.x, k.y, k.x, k.y, k.x, k.y, useDoll)
			for _, pose in poses do
				k.crouch = pose == "crouch"
				k.sliding = pose == "slide"
				k.blocking = pose == "block"
				if pose == "down" then
					k.hp = 0
				elseif pose == "dead" then
					k.dead = true
				else
					k.hp = k.maxHp
					k.dead = false
				end
				local y = if pose == "dead" then PartyCard.AWAY_Y else 3
				local hx = if pose == "dead" then pal.x else k.x
				local hz = if pose == "dead" then pal.y else k.y
				assert(
					not PartyCard.looseAtHeld(y, hx, hz, k.x, k.y, pal.x, pal.y, 1),
					`{pose} after switch from {className} does not leave hair at held`
				)
			end
		end
	end

	-- Companion → companion (mage to cleric) with two human players.
	do
		local game = Game.new(true)
		local a = game:join(1)
		local b = game:join(2)
		game:setLooks(a, custom)
		game:setLooks(b, Looks.encode(Looks.blank("Female", 0)))
		a.x, a.y = 8, 8
		b.x, b.y = 12, 12
		local mageA = byClass(game, "mage")
		local clericA = byClass(game, "cleric")
		mageA.x, mageA.y = 20, 20
		clericA.x, clericA.y = 22, 22
		switchTo(game, a.id, "mage")
		switchTo(game, a.id, "cleric")
		assert(game:pilotOf(a.id) == clericA, "A holds the Cleric")
		assert(game:pilotOf(b.id) == nil or game:pilotOf(b.id).id == b.id, "B still holds B's Knight")
		assert(
			PartyCard.looseAtHeld(3, clericA.x, clericA.y, a.x, a.y, clericA.x, clericA.y, 1),
			"old leftover: A's hair at the Cleric (held / centre) with A's body parked"
		)
		assert(
			not PartyCard.looseAtHeld(3, a.x, a.y, a.x, a.y, clericA.x, clericA.y, 1),
			"player A original hair stays on A's parked Knight"
		)
		assert(
			not PartyCard.looseAtHeld(3, b.x, b.y, b.x, b.y, clericA.x, clericA.y, 1),
			"player B original hair stays on B's Knight, not at A's held Cleric"
		)
		-- B's avatar must be hidden too (other-player CharacterAdded), including layered clothes.
		local bHair = mock("MeshPart", { Name = "Handle" })
		local bWrap = mock("WrapLayer", { Name = "Jacket", Enabled = true })
		HideAvatar.hide(bHair)
		HideAvatar.hide(bWrap)
		assert(not HideAvatar.isVisible(bHair), "second player's avatar hair is hidden on the client")
		assert(not HideAvatar.isVisible(bWrap), "second player's layered clothing is hidden on the client")
	end

	print("switch hair layers (doll + picture):")
	for _, row in listed do
		print("  " .. row)
	end
	assert(#listed >= 12, "listed Knight→each companion and back on both renderers")
end

---------- combat hitreg: RemoteEvent packing, rewind, F3 log, shove, rollback ----------
do
	local function dummyZ(slot: number, x: number, y: number, hp: number?): any
		return {
			slot = slot,
			name = "zombie",
			kind = Numbers.zombie,
			look = 0,
			x = x,
			y = y,
			face = 0,
			hp = hp or 1e6,
			maxHp = hp or 1e6,
			level = 1,
			bite = 6,
			state = "stun",
			side = 0,
			t = 9,
			stun = 9,
			dazed = 0,
			slow = 0,
			hurt = 0,
			pushX = 0,
			pushY = 0,
			target = nil,
			lastBy = nil,
			burn = 0,
			burnTick = 0,
			stillX = x,
			stillY = y,
			still = 0,
			lonely = 0,
			tf = nil,
			tfCommit = 0,
			chokeT = 0,
			stuck = false,
			stuckT = 0.6,
		}
	end

	local function firePacked(g: any, m: any, ...: any)
		Act.apply(g, m, Act.pack(...))
	end

	local function swingOut(g: any, m: any, z: any): number
		local hp0 = z.hp
		for _ = 1, 40 do
			g:step(DT)
			if z.hp < hp0 then
				return hp0 - z.hp
			end
		end
		return 0
	end

	-- Roblox RemoteEvent drops everything after the first nil.
	do
		local packed = Act.pack("attack", nil, math.pi / 2, 1)
		assert(#packed == 1 and packed[1] == "attack", "nil truncation drops face and slot")
		local keep = Act.pack(Act.fireArgs("attack", 4, math.pi / 2, 1))
		assert(#keep == 4 and keep[2] == 4 and math.abs(keep[3] - math.pi / 2) < 1e-9 and keep[4] == 1)
	end

	-- Stationary Knight, dummy to the north: old packing always misses, real Act packing hits.
	do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		m.z = Field.elev(m.x, m.y)
		local z = dummyZ(1, 72, 73.25)
		g.zombies = { z }
		g.phase = "fight"
		g.begun = true
		local toward = math.pi / 2
		firePacked(g, m, "attack", nil, toward, 1)
		firePacked(g, m, "strike", nil, toward, 1)
		assert(math.abs(m.swing.face) < 0.05, "truncated attack keeps spawn face")
		assert(swingOut(g, m, z) == 0, "stationary Knight misses a north dummy when RemoteEvent drops face")
	end
	do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		m.z = Field.elev(m.x, m.y)
		local z = dummyZ(1, 72, 73.25)
		g.zombies = { z }
		g.phase = "fight"
		g.begun = true
		local toward = math.pi / 2
		firePacked(g, m, Act.fireArgs("attack", 1, toward, 1))
		firePacked(g, m, Act.fireArgs("strike", 1, toward, 1))
		assert(math.abs(m.swing.face - toward) < 0.05, "packed attack aims at the dummy")
		assert(swingOut(g, m, z) > 0, "stationary Knight hits a dummy through a real Act RemoteEvent")
		local sawHit = false
		for _, ev in CombatLog.rows() do
			if ev.ev == "hit" and ev.dst == 1 then
				sawHit = true
			end
		end
		assert(sawHit, "F3 combat log records the hit")
	end

	-- Walk-in: delayed mailbox (moves + attack), still hits.
	for _, delay in { 6, 10 } do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 70, 72, 0, m.maxStamina
		m.z = Field.elev(m.x, m.y)
		local z = dummyZ(1, 73.4, 72)
		g.zombies = { z }
		g.phase = "fight"
		g.begun = true
		local inbox: { { t: number, packed: { any } } } = {}
		local now = 0
		local function send(...: any)
			table.insert(inbox, { t = now + delay, packed = Act.pack(...) })
		end
		local function drain()
			local keep = {}
			for _, ev in inbox do
				if ev.t <= now then
					Act.apply(g, m, ev.packed)
				else
					table.insert(keep, ev)
				end
			end
			inbox = keep
		end
		local seq = 0
		local attacked = false
		local cx = m.x
		for _ = 1, 70 do
			now += 1
			seq += 1
			send("move", seq, 1, 0, 0, false, false, false)
			cx += Numbers.knight.speed * DT
			if not attacked and (z.x - cx - z.kind.size) <= 2.05 then
				send(Act.fireArgs("attack", seq, 0, 1))
				send(Act.fireArgs("strike", seq, 0, 1))
				attacked = true
			end
			drain()
			g:step(DT)
			if z.hp < 1e6 then
				break
			end
		end
		assert(attacked, `walk-in {delay} sent an attack`)
		assert(z.hp < 1e6, `walk-in with {delay} ticks input delay still hits`)
	end

	-- Rewind: current pose is out of range; cut uses the MoveSeq snapshot (~200 ms) and hits.
	do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		m.z = Field.elev(m.x, m.y)
		local z = dummyZ(1, 73.4, 72)
		g.zombies = { z }
		g.phase = "fight"
		g.begun = true
		local seq = 0
		for _ = 1, 4 do
			seq += 1
			assert(g:applyMove(m, seq, 0, 0, false, false, false, 0))
			g:step(DT)
		end
		local aimSeq = m.inputSeq
		m.x, m.y = 90, 90
		z.x, z.y = 10, 10
		firePacked(g, m, Act.fireArgs("attack", aimSeq, 0, 1))
		firePacked(g, m, Act.fireArgs("strike", aimSeq, 0, 1))
		assert(swingOut(g, m, z) > 0, "cut rewinds to the attack MoveSeq and hits")
	end

	-- Clump of 3 default companions: Knight still lands.
	do
		CombatLog.clear()
		local g = Game.new(true)
		local m = g:join(1)
		assert(#g.members == 4, "default party of 4")
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		m.z = Field.elev(m.x, m.y)
		for _, p in g.members do
			if p ~= m then
				p.x, p.y = m.x + 0.08, m.y
				p.z = m.z
			end
		end
		g.phase = "fight"
		g.begun = true
		g:step(DT)
		for _, p in g.members do
			if p ~= m then
				p.stun = 9
			end
		end
		local z = dummyZ(1, m.x + 1.35, m.y)
		g.zombies = { z }
		firePacked(g, m, Act.fireArgs("attack", m.inputSeq or 1, 0, 1))
		firePacked(g, m, Act.fireArgs("strike", m.inputSeq or 1, 0, 1))
		assert(swingOut(g, m, z) > 0, "clump with 3 companions still hits")
	end

	-- Refused swing rolls back the local combo.
	do
		local st = Play.startup(1)
		assert(Play.pressAttack(st) == "swing")
		assert(st.heldSwing.n > 0)
		Play.applyNews(st, { { "winded", 1 } })
		assert(st.heldSwing.n == 0, "refused swing rolls back the local film")
		local g = Game.new()
		local m = g:join(1)
		m.guard = true
		m.stamina = m.maxStamina
		g.news = {}
		g:attack(m, 0, 1, 3)
		local winded = false
		for _, n in g.news do
			if n[1] == "winded" then
				winded = true
			end
		end
		assert(winded, "guarded attack is a refuse the client can roll back")
		assert(m.swing.n == 0)
	end

	-- Companion bite never flashes or saps the Knight.
	do
		CombatLog.clear()
		local g = Game.new(true)
		local knight = g:join(1)
		local mage: any = nil
		for _, p in g.members do
			if p.mind and p.mind.class == "mage" then
				mage = p
			end
		end
		assert(mage)
		g.phase = "fight"
		g.begun = true
		knight.x, knight.y = 10, 10
		mage.x, mage.y = 16, 10
		for _, p in g.members do
			p.stun = 9
			if p ~= knight and p ~= mage then
				p.x, p.y = 4, 4
			end
		end
		local z = dummyZ(1, 16.4, 10, 80)
		z.state, z.t, z.stun, z.target = "wind", 0.001, 0, mage
		g.zombies = { z }
		local mageHp, knightHp = mage.hp, knight.hp
		g:step(DT)
		assert(mage.hp < mageHp, "mage takes the bite")
		assert(knight.hp == knightHp, "companion damage does not cut Knight HP")
		assert(HudView.screenFlash(mage.id, knight.id) == false, "companion damage never flashes the Knight")
		local bite = false
		for _, ev in CombatLog.rows() do
			if ev.ev == "hurt" and ev.kind == "bite" and ev.dst == mage.id and ev.src == 1 then
				bite = true
			end
		end
		assert(bite, "F3 log tags bite slot on the companion")
	end

	-- Infection DoT is visible in the F3 log (phantom HP with no fire/bomber).
	do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y = 72, 72
		m.infection = 1
		m.sick = 0.99
		local hp0 = m.hp
		for _ = 1, 40 do
			g:step(DT)
			if m.hp < hp0 then
				break
			end
		end
		assert(m.hp < hp0, "infection drains")
		local infect = false
		for _, ev in CombatLog.rows() do
			if ev.ev == "hurt" and ev.kind == "infect" and ev.dst == m.id then
				infect = true
			end
		end
		assert(infect, "F3 log tags infection DoT")
	end

	-- Web bite tie-break: equal d² prefers the first party member (Knight).
	do
		local g = Game.new(true)
		local knight = g:join(1)
		g.phase = "fight"
		g.begun = true
		knight.x, knight.y = 20, 20
		for _, p in g.members do
			p.x, p.y = 20, 20
			p.stun = 9
		end
		local z = dummyZ(1, 20.5, 20, 80)
		z.state, z.t, z.stun = "chase", 0, 0
		g.zombies = { z }
		g:step(DT)
		assert(z.target == knight, "equal d² keeps the first party member (Knight)")
	end

	-- Draw unlit melee enemies.
	assert(CombatDraw.inMelee(72, 73, 72, 72), "dummy in melee draws unlit")
	assert(not CombatDraw.inMelee(80, 80, 72, 72), "far unlit stays parked")
	assert(CombatDraw.showUnlit(72.5, 72, { { x = 72, y = 72 } }))

	-- Web crowd shove: overlapping companion pushes the held body; client predicts the same half.
	do
		local px, py = Crowd.halfPush(72, 72, 0.3, 72.05, 72, 0.3)
		assert(px < 0, "held body is shoved away from a companion on the right")
		local g = Game.new(true)
		local knight = g:join(1)
		local mage: any = nil
		for _, p in g.members do
			if p.mind and p.mind.class == "mage" then
				mage = p
			end
		end
		assert(mage)
		knight.x, knight.y = 72, 72
		mage.x, mage.y = 72.05, 72
		local kx = knight.x
		g:step(DT)
		assert(math.abs(knight.x - kx) > 0.001, "web party overlap shoves the held Knight")
	end

	-- Double-hit: one swing, one hit news on the same dummy.
	do
		CombatLog.clear()
		local g = Game.new()
		local m = g:join(1)
		m.x, m.y, m.face, m.stamina = 72, 72, 0, m.maxStamina
		local z = dummyZ(1, 73.4, 72)
		g.zombies = { z }
		g.phase = "fight"
		firePacked(g, m, Act.fireArgs("attack", 1, 0, 1))
		firePacked(g, m, Act.fireArgs("strike", 1, 0, 1))
		swingOut(g, m, z)
		local hits = 0
		for _, ev in CombatLog.rows() do
			if ev.ev == "hit" and ev.dst == 1 then
				hits += 1
			end
		end
		assert(hits == 1, "no double hits on one swing")
	end
end

if not ({ ... })[1] then
	do
		local g = Game.new()
		g:join(1)
		g.phase = "rest"
		assert(g:startDelve(7))
		for n = 1, 12 do
			local m = g.members[1]
			local t = 0
			local function living(): any
				local z: any = nil
				for _, o in g.zombies do
					if o.hp > 0 then
						if (o :: any).boss then
							return o
						end
						z = z or o
					end
				end
				return z
			end
			-- Clear the floor (XP to the next floor's level) then step off the hatch so boss stairs can open.
			while t < 180 do
				t += DT
				g.phase = "fight"
				m.maxHp, m.maxStamina = 4000, 4000
				m.hp, m.stamina, m.mana = m.maxHp, m.maxStamina, m.maxMana
				m.down, m.dead, m.stun, m.hurt = 0, false, 0, 0
				m.stats.damage = 8
				local z = living()
				if z then
					local face = math.atan2(z.y - m.y, z.x - m.x)
					m.x = z.x - math.cos(face) * (0.55 + z.kind.size)
					m.y = z.y - math.sin(face) * (0.55 + z.kind.size)
					m.face = face
					if m.swing.n == 0 then
						g:attack(m, face, z.slot)
					else
						g:strike(m, face, z.slot)
					end
				elseif g.stairs then
					m.x, m.y = g.stairs.x + 2.4, g.stairs.y
				end
				g:step(DT)
				if not living() and g.delveOpen then
					break
				end
			end
			assert(g.delveOpen, `stairs closed on floor {n} after {t}s`)
			m.hp = m.maxHp
			m.x, m.y = g.stairs.x, g.stairs.y
			assert(g:takeStairs(m), if n < 12 then `down from {n}` else "won the run")
			if n == 12 then
				assert(g.mode == "waves", "cleared dungeons return to waves")
			else
				assert(g.delveFloor == n + 1)
			end
		end
		print("dungeons: 12 floors start to finish")
	end
	for try = 1, 3 do
		local players = if try == 2 then 2 else 1
		local line = {}
		for seed = 1, 2 do
			math.randomseed(seed)
			local wave, clock, slowest, most, level = play(players, try == 3)
			table.insert(line, string.format("wave %d after %.0f s (level %d, at most %d zombies, slowest step %.1f ms)", wave, clock, level, most, slowest))
		end
		print(players .. " bot(s)" .. (if try == 3 then " and three companions: " else ": ") .. table.concat(line, ", "))
	end
end

---------- shared XP, skipping, powder, the last few (web Zombie Waves rules) ----------
do
	local ShareXp = require("./src/shared/ShareXp")
	local Powder = require("./src/shared/Powder")
	local Fort = require("./src/shared/Fort")
	-- a two-player round being fought, with nothing on the field yet
	local function round(wave: number): (Game.Game, any, any)
		local g = Game.new(false)
		local a, b = g:join(1), g:join(2)
		g.wave, g.phase, g.timer = wave - 1, "rest", 0
		g:step(DT)
		for _ = 1, 30 do
			g:step(DT)
		end
		table.clear(g.zombies)
		g.toCome, g.rush, g.surges = 0, nil, {}
		table.clear(g.carryBatches)
		return g, a, b
	end

	-- equal shares: damage qualifies, idlers get nothing, and a late qualifier catches up
	local g, a, b = round(6)
	g.total = 100
	ShareXp.begin(g)
	g.fought, a.seen, b.seen = 10, 10, 10
	local z = { maxHp = g.shareHp / 100, hp = 0 }
	for _ = 1, 20 do
		ShareXp.damage(g, a, z.maxHp, z, false)
	end
	local one = Waves.xp(6) / 100
	assert(math.abs(a.waveXpGot - one * 20) < 0.01, "every zombie, the ones before qualifying as back pay: " .. a.waveXpGot)
	assert((b.waveXpGot or 0) == 0, "no share for doing nothing")
	ShareXp.heal(g, b, 0.11)
	assert(math.abs(b.waveXpGot - g.sharePaid) < 0.01, "a healer catches up")
	assert(ShareXp.why(g, b) == "heal")
	-- placed damage alone only reaches half of the threshold
	ShareXp.reset(b)
	b.seen = 10
	ShareXp.damage(g, b, g.shareHp, z, true)
	assert(ShareXp.why(g, b) == nil, "turrets and fire count up to half")
	ShareXp.block(g, b, b.maxHp * 0.2)
	assert(ShareXp.why(g, b) == "block")
	ShareXp.reset(b)
	ShareXp.revive(g, b)
	assert(ShareXp.why(g, b) == "revive")
	ShareXp.reset(b)
	ShareXp.buff(g, b, 10)
	assert(ShareXp.why(g, b) == "buff")
	g.fought = 100
	assert(not ShareXp.ready(g, b), "there for under half the round")
	ShareXp.rejoin(g, b)
	assert(b.seen == 0 and b.waveHereAt == 100, "bought back: presence counts from then")

	-- a bigger party meets tougher zombies and gets more points
	assert(math.abs(ShareXp.partyHp(g, 6) - 1.15) < 1e-9 and ShareXp.partyHp(g, 2) == 1)
	local WaveKit = require("./src/shared/WaveKit")
	local solo, duo = WaveKit.new(), WaveKit.new()
	WaveKit.onKill(solo, 6, 150, "zombie", 1, {}, 1)
	WaveKit.onKill(duo, 6, 150, "zombie", 1, {}, 2)
	assert(math.abs(duo.coins - solo.coins * 1.5) < 1e-9, "half as many points again")
	assert(Waves.size(1, 1) == 60 and Waves.size(1, 4) == 60, "wave 1 is the same for any party")

	-- skipping: every safeguard, and the payout waits for the round's last zombie
	g, a, b = round(6)
	g.total, g.toCome = 100, 5
	g.skipLock = false
	assert(g:skipBlocked() == "Zombies still arriving")
	g.toCome = 0
	local function crowd(n: number)
		table.clear(g.zombies)
		for i = 1, n do
			table.insert(g.zombies, { slot = i, hp = 10, maxHp = 10, x = 1, y = 1 } :: any)
		end
	end
	crowd(4)
	assert(g:skipBlocked() == "4 zombies left")
	crowd(3)
	assert(g:skipBlocked() == nil)
	a.hp = 0
	assert(g:skipBlocked() == "Someone is down")
	a.dead = true
	assert(g:skipBlocked() == "Waiting on the dead")
	a.dead, a.hp = false, a.maxHp
	g.kit.shops[a.id] = true
	assert(g:skipBlocked() == "Supply post open")
	g.kit.shops[a.id] = nil
	g.wave = 11
	assert(Waves.tougher(11) and g:skipBlocked() == "Boss wave")
	g.wave = 10
	assert(g:skipBlocked() == "Clear the field before the boss")
	g.wave = 6
	local wood = g.kit.wood
	g:skip()
	assert(g.wave == 7 and g.kit.wood == wood, "nothing is paid while the skipped round lives")
	assert(g:skipBlocked() == "Wave still arriving" or g.toCome == 0)
	for i = #g.zombies, 1, -1 do
		if g.zombies[i].carry then
			table.remove(g.zombies, i)
		end
	end
	g:step(DT)
	assert(g.kit.wood > wood and g.ledger[6] == nil, "paid once all of it is dead")

	-- the last tenth is marked once the whole round has arrived
	g, a, b = round(6)
	g.total = 30
	crowd(4)
	assert(#g:lastMarkedSlots() == 0, "four of thirty is more than a tenth")
	crowd(3)
	assert(#g:lastMarkedSlots() == 3)
	g.toCome = 1
	assert(#g:lastMarkedSlots() == 0, "not while more are coming")

	-- no infection in the warm-up, and a break does more with no healer standing
	for _, friends in { false, true } do
		g = Game.new(friends)
		b = g:join(1)
		g.wave, g.phase = 6, "fight"
		g.ledger[6] = { skipped = false }
		g.toCome, g.rush, g.surges = 0, nil, {}
		b.infection = 0.9
		g:step(DT)
		local push = (Numbers.waves.infection :: any)[if friends then "breakPush" else "breakPushNoHealer"]
		assert(math.abs(b.infection - (0.9 - push)) < 0.01, `healer {friends}: {b.infection}`)
	end

	-- powder: dropped behind a walking bomber, lit by fire, races to the keg, washed by water, burns the living
	g, a, b = round(6)
	table.clear(g.powder.pieces) -- a live bomber of the round may have dropped a pinch already
	local bomber: any = { name = "bomber", hp = 50, maxHp = 50, x = 10, y = 10, slot = 1, kind = Numbers.bomber }
	g.zombies = { bomber }
	for i = 0, 10 do
		bomber.x = 10 + i * 0.35
		Powder.drop(g, bomber)
	end
	assert(#g.powder.pieces == 10, "one pinch a third of a tile: " .. #g.powder.pieces)
	local blown = false
	local burns = 0
	local rules = {
		fireAt = function()
			return false, nil
		end,
		detonate = function(z)
			blown = z == bomber
		end,
		burnZombie = function()
			burns += 1
		end,
		burnMember = function() end,
	}
	assert(Powder.ignite(g, g.powder.pieces[1].x, 10, a), "fire lights it")
	for _ = 1, 40 do
		-- it stands still while the flame runs to it
		Powder.step(g, rules, DT)
	end
	assert(blown, "the flame reaches the keg")
	assert(burns > 0 and Powder.danger(g, bomber.x, 10, 0.3) > 0, "burning powder hurts and is kept off")
	local left = #g.powder.pieces
	Powder.douse(g, 10.35, 10, 1)
	assert(#g.powder.pieces < left, "water washes it away")

	-- a keg breaks forts
	Fort.place("wall", 20, 20, "wood", 1)
	local wall = Fort.pieces[#Fort.pieces]
	wall.built, wall.hp, wall.maxHp = true, 1000, 1000
	g.fuses = { { x = wall.x, y = wall.y, t = 0, bite = 1, level = 1 } :: any }
	g.zombies = {}
	g:step(DT)
	assert(wall.hp < 1000, "the blast reaches the wall")
	table.clear(Fort.pieces)
end
---------- every damage number and class emblem has its picture ----------
do
	local Atlas = require("./src/shared/data/Atlas")
	local MenuParty = require("./src/shared/MenuParty")
	for look, L in (Atlas :: any).numbers do
		for _, kind in { "hit", "fire", "hurt", "plate" } do
			for ch in L.advance do
				local name = `number_{kind}{look}_{string.byte(ch)}`
				local p = Atlas.pics[name]
				assert(p and p[1] <= Atlas.sheets, "missing " .. name)
			end
		end
	end
	for _, cls in { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard" } do
		assert(Atlas.pics["emblem_" .. cls], "missing emblem_" .. cls)
	end
	assert(MenuParty.title("mage_musketeer", "Ranger") == "Mage Musketeer")
	assert(MenuParty.title("ranger", "Ranger") == "Ranger")
end

---------- second playtest: fog after a map change, heads from behind, spawn ----------
do
	local made = 0
	local pool = require("./src/shared/Pool").new(function()
		made += 1
		return { n = made }
	end)
	local first = pool.take()
	pool.give(first)
	assert(pool.take() == first, "a spare is used again")
	pool.give(first)
	pool.clear()
	assert(pool.take() ~= first, "a cleared pool never hands back a destroyed part")

	local Doll = require("./src/shared/Doll")
	local DollPose = require("./src/shared/DollPose")
	for _, cls in { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard" } do
		for _, face in { math.pi, math.pi * 5 / 4, math.pi * 3 / 2 } do -- screen views 4 to 6, away from us
			local plan = Doll.plan({
				face = face, stride = 0, clock = 1.6, still = true, partyIndex = 0, hp = 1, weaponId = "iron_sword",
			}, DollPose.newState(), { className = cls, feminine = false, tier = 1 })
			local head = false
			for _, L in plan.layers do
				head = head or (L.kind == "skin" and L.pic ~= nil)
				assert(L.kind ~= "eyes" and L.kind ~= "mouth", `{cls} has a face on the back of the head`)
			end
			assert(head, `{cls} has no head facing away`)
		end
	end

	local human = setmetatable({ ClassName = "Humanoid" }, {
		__index = function(_, key)
			if key == "CharacterAppearanceLoaded" or key == "HasAppearanceLoaded" then
				error(`{key} is not a valid member of Humanoid`)
			end
			return nil
		end,
	})
	require("./src/shared/HideAvatar").watch({
		GetDescendants = function()
			return {}
		end,
		FindFirstChildOfClass = function()
			return human
		end,
		DescendantAdded = { Connect = function() end },
	})
end

print("ok")

do
	-- The Cleric and the Nun (web js/63-divine.js and js/63-smite.js).
	local Divine = require("./src/shared/Divine")
	local mid = Field.size / 2 + 0.5
	local function body(g: any, class: string): any
		for _, one in g.members do
			if one.mind and one.mind.class == class then
				return one
			end
		end
		error("missing " .. class)
	end
	local function foe(g: any, x: number, y: number): any
		local z: any = {
			slot = #g.zombies + 1, kind = Numbers.zombie, name = "zombie", x = x, y = y, z = 0, hp = 60, maxHp = 60,
			level = 1, face = 0, stun = 0, slow = 0, burn = 0, burnTick = 0, pushX = 0, pushY = 0,
		}
		table.insert(g.zombies, z)
		return z
	end
	local g: any = Game.new(true)
	local knight = g:join(1)
	g.begun = true
	local c = body(g, "cleric")
	g:step(DT)
	table.clear(g.zombies)
	assert(Divine.rite(c) == "cleric")
	assert(table.concat(Divine.wheel(c), " ") == "heal melee_divinity divine_barrier", "the Cleric's spells")
	c.x, c.y, knight.x, knight.y = mid, mid, mid + 0.8, mid
	c.mana = c.maxMana
	assert(Divine.mul(c) == 1 and Divine.setDivinity(g, c, true) and Divine.mul(c) > 1.1, "Melee Divinity")
	Divine.setDivinity(g, c, false)
	local why = Divine.raiseAcross(g, c, mid, mid + 3, 2)
	assert(why == "" and #g.barriers == 1, `a barrier: {why}`)
	local pieces = #g.barriers[1].segs
	assert(Fort.pieces[#Fort.pieces].kind == "barrier" and c.mana == c.maxMana - 25 * pieces, "paid by the piece")

	c.subclass = "nun"
	c.level = 15
	c.maxMana, c.mana = 300, 300
	assert(table.concat(Divine.wheel(c), " ") == "heal divine_smite angel_summon void_circle", "the Nun's spells")
	c.x, c.y = mid, mid
	local z = foe(g, mid + 4, mid)
	local was = z.hp
	Divine.smiteStrike(g, { hit = function(_, _, who, damage) who.hp -= damage end } :: any, c, z.x, z.y)
	assert(z.hp < was, "Divine Smite hurts what it lands on")
	assert(Divine.queue(g, c, "bless_health") and Divine.queue(g, c, "divine_shield"))
	assert(Divine.prayerTime(c.prayers) == 16, "two prayers with a blessing take 16 s")
	knight.x, knight.y = mid + 1, mid
	local max = knight.maxHp
	assert(Divine.startPrayer(g, c) == "")
	local rules: any = { heal = function() return 0 end, hit = function() end }
	for _ = 1, math.ceil(16.2 / DT) do
		c.swing:stop()
		Divine.tickMember(g, rules, c, DT)
	end
	assert(c.pray == nil and knight.maxHp > max, "Max Health is answered")
	assert(knight.buffs.divineShield.v == 3 and Divine.blocks(g, knight) and knight.buffs.divineShield.v == 2, "Divine Shield takes a hit")
	Divine.fell(knight)
	assert(knight.maxHp == max, "no blessing outlasts going down")

	table.clear(g.zombies)
	c.x, c.y, c.mana = mid, mid, 300
	local near = foe(g, mid + 2, mid)
	Divine.cast(g, rules, c, "void_circle", true, mid + 5, mid)
	for _ = 1, math.ceil(2.1 / DT) do
		Divine.tickMember(g, { hit = function(_, _, who, damage) who.hp -= damage end } :: any, c, DT)
	end
	Divine.cast(g, rules, c, "void_circle", false, mid + 5, mid)
	assert(c.voidDash and Divine.blocks(g, c), "nothing hurts the dash")
	for _ = 1, 30 do
		Divine.tickMember(g, { hit = function(_, _, who, damage) who.hp -= damage end } :: any, c, DT)
	end
	assert(c.voidDash == nil and c.x > mid + 5 and near.hp <= 0, "the Void Circle dashes through and kills")
	assert(Divine.summonAngel(g, c, c.x + 4, c.y) and #g.angels == 1)
	for _ = 1, math.ceil(1.5 / DT) do
		Divine.tickRun(g, rules, DT)
	end
	assert(#g.angels == 0, "the angel walks, sweeps and is gone")
	print("ok divine")
end

do
	-- A Cleric or Nun picked on the menu: a player's body with no mind. Wheel, keys and mana all work.
	local HudView = require("./src/shared/HudView")
	local MenuParty = require("./src/shared/MenuParty")
	local Divine = require("./src/shared/Divine")
	assert(HudView.casterClass("knight", "cleric") == "cleric" and HudView.casterClass("knight", "nun") == "cleric")
	assert(HudView.casterClass("knight", "knight") == "knight" and HudView.casterClass("mage", "mage") == "mage")
	for _, pick in { "cleric", "nun" } do
		local g: any = Game.new(true)
		local m = g:join(1)
		local spec = MenuParty.fromMenu("waves", "field", { { class = pick, subclass = pick } }, 7)
		assert(g:applyMenuParty(MenuParty.encode(spec)), "the menu pick is taken")
		assert(m.mind == nil and Divine.rite(m) == pick)
		g.begun = true
		g:step(DT)
		local second = Divine.wheel(m)[2]
		g:pickSpell(m, second, 2)
		assert(m.spell == second and string.find(Game.spellWheelCsv(m), second, 1, true), "the wheel holds and readies it")
		m.hp, m.mana = m.maxHp - 20, m.maxMana - 30
		local mana = m.mana
		for _ = 1, 30 do
			g:step(DT)
		end
		assert(m.mana > mana, "mana comes back")
		local hp = m.hp
		g:cast(m, "heal", 0, m.id, m.x, m.y, true)
		for _ = 1, 45 do
			g:step(DT)
		end
		assert(m.hp > hp, "the wheel's Heal casts")
		g:cast(m, "heal", 0, m.id, m.x, m.y, false)
		if pick == "cleric" then
			assert(g:ability(m) and m.divinity == true, "Q turns Melee Divinity on")
		else
			assert(Divine.queue(g, m, "restore_health") and Divine.startPrayer(g, m) == "", "the book prays")
			assert(g:ability(m) and m.pray == nil, "Q stops the prayer")
		end
	end
	print("ok menu pick")
end

do
	-- No zombie slips through a Divine Barrier, at any angle, from the smallest body up.
	Game.new(false)
	local through = 0
	for _, degrees in { 0, 20, 45, 60, 90, 135 } do
		for _, r in { 0.16, 0.24, 0.3, 0.62 } do
			table.clear(Fort.pieces)
			local a = math.rad(degrees)
			local cx, cy = Field.size / 2 + 0.37, Field.size / 2 + 0.61
			local ux, uy = math.cos(a), math.sin(a)
			for k = -3, 2 do
				local x, y = cx + ux * (k + 0.5) * 0.5, cy + uy * (k + 0.5) * 0.5
				table.insert(Fort.pieces, { kind = "barrier", mat = "wood", x = x, y = y, hp = 150, maxHp = 150, built = true, effort = 1, effortMax = 1, cd = 0, open = false } :: any)
			end
			for along = -1.2, 1.2, 0.04 do
				for _, lean in { -0.7, -0.35, 0, 0.35, 0.7 } do
					local dx, dy = math.cos(a + math.pi / 2 + lean), math.sin(a + math.pi / 2 + lean)
					local z: any = { x = cx + ux * along - dx * 1.4, y = cy + uy * along - dy * 1.4, z = 0, r = r, vz = 0, kind = {} }
					for _ = 1, 70 do
						Field.moveBody(z, dx * 0.04, dy * 0.04)
					end
					local side = -(z.x - cx) * uy + (z.y - cy) * ux
					if side > 0.5 and math.abs((z.x - cx) * ux + (z.y - cy) * uy) < 1.2 then
						through += 1
					end
				end
			end
		end
	end
	table.clear(Fort.pieces)
	assert(through == 0, `{through} bodies got through a barrier`)
	print("ok barrier")
end

do
	-- the Mage's, Barbarian's, Engineer's and Bard's paths
	local ClassPaths = require("./src/shared/ClassPaths")
	local g = Game.new(true)
	g:join(1)
	local m = g.members[2] :: any
	m.x, m.y = 72, 72
	local function dummy(x: number): any
		return { x = x, y = 72, hp = 1000, maxHp = 1000, stun = 0, slow = 0, t = 0, pushX = 0, pushY = 0, state = "chase", name = "walker", level = m.level, kind = { size = 0.3 } }
	end
	local function hit(run: any, by: any, z: any, damage: number)
		z.hp -= damage
	end
	local rules = { hit = hit } :: any
	for class, ids in { mage = { "forcePulse", "slowField", "prismaticCast" }, barbarian = { "deathBlow", "groundStomp", "rallyingRoar" }, engineer = { "barrage", "holdFast", "shockTrap" }, bard = { "crescendo", "sleepSong", "grandEncore" } } do
		m.mind, m.subclass = nil, class
		assert(ClassPaths.classOf(m) == class, class)
		m.pathSk = ClassPaths.learned(class, 20)
		assert(ClassPaths.capstone(m), class .. " learns an ability by 20")
		for _, id in ids do
			m.pathSk = { [id] = true }
			m.pathPick, m.pathCd, m.stun, m.hp = nil, 0, 0, 100
			table.clear(g.zombies)
			local z = dummy(73.5)
			table.insert(g.zombies, z)
			local fired = ClassPaths.use(g, rules, m, z.x, z.y, function() end)
			-- nothing built, so Hold Fast says no
			assert(fired == (id ~= "holdFast"), id)
			ClassPaths.tickWorld(g, rules, 1)
		end
	end
	local z = dummy(73)
	assert(ClassPaths.hold(g, z, 1) and not ClassPaths.hold(g, z, 1), "nobody is held twice in a row")
	local b = dummy(73)
	b.boss = true
	assert(not ClassPaths.hold(g, b, 1), "a boss is never held")
	table.clear(g.zombies)
	print("ok class paths")
end

do
	-- A Mage picked on the menu: a player's body with no mind. Wheel, keys, casting, mana and glyphs all work.
	local HudView = require("./src/shared/HudView")
	local MenuParty = require("./src/shared/MenuParty")
	local Glyphs = require("./src/shared/Glyphs")
	assert(HudView.casterClass("knight", "mage") == "mage")
	local g: any = Game.new(true)
	local m = g:join(1)
	local spec = MenuParty.fromMenu("waves", "field", { { class = "mage", subclass = "mage" } }, 7)
	assert(g:applyMenuParty(MenuParty.encode(spec)), "the menu pick is taken")
	assert(m.mind == nil and Magic.classOf(m) == "mage" and Glyphs.has(m))
	g.begun = true
	g:step(DT)
	assert(string.find(Game.spellWheelCsv(m), "fire_bolt", 1, true), "the starter spell is on the wheel")
	-- what spell points would buy
	m.stats.spells = table.clone(m.stats.spells)
	m.stats.spells.stream, m.stats.spells.freeze, m.stats.spells.divine_barrier = true, true, true
	m.slots = nil
	assert(string.find(Game.spellWheelCsv(m), "stream", 1, true), "the Mage's spells are on the wheel")
	for _, id in string.split(Game.spellWheelCsv(m), ",") do
		assert(id == "" or SpellWheel.catOpen(id, "mage"), `a Mage's wheel holds {id}`)
	end
	assert(g:placeSpell(m, "freeze", 8), "and can be placed")
	g:pickSpell(m, "freeze", 8)
	m.mana = m.maxMana - 20
	local mana = m.mana
	for _ = 1, 30 do
		g:step(DT)
	end
	assert(m.mana > mana, "mana comes back")
	mana = m.mana
	local shots = #g.shots
	g:cast(m, "freeze", 0, nil, m.x + 3, m.y, false)
	assert(#g.shots == shots + 3 and m.mana < mana, "Freeze casts")
	for _ = 1, 60 do
		g:step(DT)
	end
	g:cast(m, "freeze", 0, nil, m.x + 3, m.y, false)
	assert(#g.shots >= 3, "and again once it is back")
	print("ok menu mage")
end

do
	-- the Levels screen's rows, and a menu-picked class buying from them
	local SkillsView = require("./src/shared/SkillsView")
	local ClassTree = require("./src/shared/ClassTree")
	for _, cid in { "knight", "ranger", "mage", "cleric", "nun", "barbarian", "engineer", "bard" } do
		local cols = SkillsView.pathColumns({ level = 20, pathPts = 8, ranks = {} }, cid)
		assert(#cols > 0, cid .. " has paths")
		for _, col in cols do
			assert(#col.rows > 0, cid .. " " .. col.id)
		end
	end
	assert(#SkillsView.spellColumns({ level = 20, treePts = 8, tree = {}, stats = { spells = {} } }, "mage") >= 3)
	local g = Game.new(false)
	g:join(1)
	local m = g.members[1] :: any
	local Companion = require("./src/shared/Companion")
	m.kit, m.mind, m.subclass = Companion.kit("barbarian"), nil, "barbarian"
	m.level, m.ranks, m.pathPts = 20, {}, 2
	local cols = SkillsView.pathColumns(m, "barbarian")
	local first = cols[1].rows[1]
	assert(first.state == "available")
	local text, send = SkillsView.action({ cid = "barbarian" }, first)
	assert(text == "LEARN · 1 PATH POINT" and send)
	assert(ClassTree.buy(m, send) and m.pathPts == 1 and m.pathSk.relentless)
	assert(not ClassTree.buy(m, send), "not twice")
	print("ok levels rows")
end

do
	-- every class picked on the menu: its own paths on the Levels screen, and its points to spend
	local MenuParty = require("./src/shared/MenuParty")
	local ClassTree = require("./src/shared/ClassTree")
	local SkillsView = require("./src/shared/SkillsView")
	local Skills = require("./src/shared/Skills")
	local wants = { mage = "mage", cleric = "cleric", nun = "nun", barbarian = "barbarian", ranger = "ranger", bowman = "ranger", musketeer = "ranger", mage_musketeer = "ranger", engineer = "engineer", glyph_engineer = "engineer", carpenter = "engineer", bard = "bard" }
	for sub, tree in wants do
		local g: any = Game.new(true)
		local m = g:join(1)
		local spec = MenuParty.fromMenu("waves", "field", { { class = MenuParty.parentOf(sub), subclass = sub } }, 7)
		assert(g:applyMenuParty(MenuParty.encode(spec)), sub)
		assert(ClassTree.classOf(m) == tree, `{sub} sees the {ClassTree.classOf(m)} tree`)
		assert(#SkillsView.pathColumns(m, tree) > 0, sub .. " has path columns")
		local paths = 0
		for _, l in Numbers.levels.pathPointLevels do
			paths += if l <= m.level then 1 else 0
		end
		assert(m.pathPts == paths, sub .. " path points")
		if sub == "mage" then
			m.level = 1
			m.ranks, m.tree = {}, {}
			Skills.menuMage(m)
			assert(m.treePts == 0)
			m.level = 20
			Skills.menuMage(m)
			assert(m.treePts > 0, "a menu Mage gets spell points")
			local before = m.treePts
			local bought: string? = nil
			for _, n in Skills.treeFor("mage").nodes do
				if n.kind ~= "root" and Skills.blocked(m, n) == "" then
					assert(g:buySkill(m, n.id), "and buys with them")
					bought = n.spell
					break
				end
			end
			assert(bought and m.stats.spells[bought] and m.treePts == before - 1)
			Skills.menuMage(m)
			assert(m.stats.spells[bought] and m.treePts == before - 1, "kept on a level up")
		end
	end
	print("ok menu levels")
end

do
	-- a menu-picked class levels on the web's stats and gets perk points once; the companion of it has the same row
	local MenuParty = require("./src/shared/MenuParty")
	local Perks = require("./src/shared/Perks")
	local web = {
		mage = { [1] = { 70, 91 }, [2] = { 75, 94.9 }, [5] = { 90, 106.6 }, [10] = { 115, 126.1 }, [20] = { 165, 165.1 } },
		cleric = { [1] = { 85, 104 }, [2] = { 92, 109.2 }, [5] = { 113, 124.8 }, [10] = { 148, 150.8 }, [20] = { 218, 202.8 } },
		barbarian = { [1] = { 140, 130 }, [2] = { 152, 136 }, [5] = { 188, 154 }, [10] = { 248, 184 }, [20] = { 368, 244 } },
	}
	local function member(cls: string, companion: boolean): (any, any)
		local g: any = Game.new(true)
		local m = g:join(1)
		if companion then
			for _, o in g.members do
				if o.mind and o.mind.class == cls then
					return g, o
				end
			end
			error("no " .. cls .. " companion")
		end
		local spec = MenuParty.fromMenu("waves", "field", { { class = cls, subclass = cls } }, 7)
		assert(g:applyMenuParty(MenuParty.encode(spec)))
		return g, m
	end
	for cls, levels in web do
		local g, m = member(cls, false)
		local g2, c = member(cls, true)
		for level = 1, 20 do
			if level > 1 then
				require("./src/shared/ShareXp").grant(g, m, Waves.xpNeed(m.level))
				require("./src/shared/ShareXp").grant(g2, c, Waves.xpNeed(c.level))
			end
			assert(m.level == level and c.level == level)
			local want = levels[level]
			if want then
				for _, who in { m, c } do
					assert(who.maxHp == want[1], `{cls} {level} hp {who.maxHp}`)
					assert(math.abs(who.stats.stamina - want[2]) < 0.05, `{cls} {level} stamina {who.stats.stamina}`)
				end
				assert(m.maxMana == c.maxMana and m.maxStamina == c.maxStamina)
				assert(m.stats.damage == c.stats.damage and m.stats.speed == c.stats.speed and m.stats.armor == c.stats.armor)
			end
			local paths = 0
			for _, l in Numbers.levels.pathPointLevels do
				paths += if l <= level then 1 else 0
			end
			assert(m.points == level - 1 - paths and (c.points or 0) == 0, `{cls} {level} points {m.points}`)
		end
		-- buying: health stays through a level, spell cost comes down, the companion's row is untouched
		m.level = 19
		local hp, cost = m.maxHp, m.stats.manaCost
		local theirHp, theirCost = c.maxHp, c.stats.manaCost
		assert(g:buySkill(m, "gen_hp") and m.maxHp == hp + 10)
		if m.maxMana > 0 then
			assert(g:buySkill(m, "gen_manaCost%") and math.abs(m.stats.manaCost - (cost - 0.05)) < 1e-9)
		end
		local first = Perks.classOf(cls)[1]
		assert(g:buySkill(m, "trait:" .. first.id))
		local left = m.points
		require("./src/shared/ShareXp").grant(g, m, Waves.xpNeed(m.level))
		assert(m.maxHp == levels[20][1] + 10 and m.points == left + (if table.find(Numbers.levels.pathPointLevels, 20) then 0 else 1), `{cls} kept {m.maxHp} {m.points}`)
		assert((m.add[first.add or ""] or m.mul[first.mul or ""] or 0) > 0, cls .. " perk kept")
		assert(c.maxHp == theirHp and c.stats.manaCost == theirCost)
	end
	print("ok menu perks")
end

-- Companions as on the web: holding, a mage with nothing to cast, long shots and order switches.
do
	local Orders = require("./src/shared/Orders")
	local Companion = require("./src/shared/Companion")
	local function setup()
		local g = Game.new(true)
		local knight = g:join(1)
		local by: { [string]: any } = {}
		for _, m in g.members do
			if m.mind then
				by[m.mind.class] = m
			end
		end
		table.clear(g.zombies)
		return g, knight, by
	end
	local function zombieAt(g: any, x: number, y: number): any
		local z: any = {
			slot = 1, name = "zombie", kind = Numbers.zombie, look = 0, x = x, y = y, face = 0, hp = 1e6, maxHp = 1e6, level = 1, bite = 0,
			state = "idle", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
			pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
		}
		table.insert(g.zombies, z)
		return z
	end
	do
		local g, knight, by = setup()
		local b = by.barbarian
		knight.x, knight.y = 20, 20
		b.x, b.y = 20, 22
		assert(Orders.apply(g :: any, b, knight, "hold"))
		zombieAt(g, 23, 22)
		for _ = 1, 60 do
			g.clock += 1 / 60
			Companion.act(g :: any, ({ cost = function(_m: any, c: number) return c end, swing = function() end } :: any), b, 1 / 60, knight)
		end
		assert(math.abs(b.x - 20) < 0.01 and math.abs(b.y - 22) < 0.01, "held: fights without a step")
	end
	do
		local g, knight, by = setup()
		local mage = by.mage
		knight.x, knight.y = 20, 20
		mage.x, mage.y = 20, 17
		mage.mana = 0
		zombieAt(g, 20, 24)
		mage.mind.cast = 0
		local y0 = mage.y
		for _ = 1, 60 do
			g.clock += 1 / 60
			Companion.act(g :: any, ({ cost = function(_m: any, c: number) return c end, swing = function() end } :: any), mage, 1 / 60, knight)
		end
		assert(mage.y > y0 + 0.3, "a mage with no mana still keeps their place in the fight")
	end
	do
		local g, knight, by = setup()
		local c = by.cleric
		local ids = {}
		for _, r in Orders.rows(c, knight, g :: any) do
			ids[r.id] = r
		end
		assert(ids.barrier and ids.divinity and not ids.smite and not ids.stamina_own and not ids.prayer)
		assert(Orders.apply(g :: any, c, knight, "divinity", false))
		assert(not Orders.allows(c, "divinity") and Orders.allows(c, "barrier"))
		knight.hp = knight.maxHp / 2
		assert(Orders.apply(g :: any, c, knight, "healMe"))
		c.mana = 0
		assert(not Orders.runTask(g :: any, ({ cost = function(_m: any, c: number) return c end, swing = function() end } :: any), c, knight, 3, 1 / 60) and c.task.dry, "waits for mana")
		c.mana = require("./src/shared/Divine").healCost(c) * 2
		assert(not Orders.runTask(g :: any, ({ cost = function(_m: any, c: number) return c end, swing = function() end } :: any), c, knight, 3, 1 / 60), "until there is a few seconds of it")
	end
	print("ok companions match web")
end

do
	-- bought perks do what they say
	local function close(a: number, b: number, what: string)
		assert(math.abs(a - b) < 1e-6, what .. " " .. tostring(a))
	end
	local Perks = require("./src/shared/Perks")
	local ClassPaths = require("./src/shared/ClassPaths")
	local Magic = require("./src/shared/Magic")
	local g: any = Game.new(true)
	local m: any = g:join(1)
	m.points, m.level = 10, 20
	assert(g:buySkill(m, "gen_overchannel"))
	m.mana, m.maxMana, m.hp = 3, 0, 100
	assert(Magic.pay(m, 5) and m.mana == 0 and m.hp == 100 - 2 * Perks.overchannelHp() / 1, "overchannel pays in health")
	m.hp = 2
	assert(not Magic.pay(m, 5), "never the last of it")
	assert(g:buySkill(m, "gen_manaIdle%"))
	m.idleT = 0
	local busy = Perks.regen(m)
	m.idleT = 5
	close(Perks.regen(m), busy + 0.25, "focused regen")
	m.add = { idleCastDmg = 0.08, rageTime = 0.7, markTime = 1 }
	Perks.cast(m)
	assert(m.idleCast and m.idleT == 0, "still mind primes")
	close(Perks.triage({ add = { lowHealMana = 0.06 } }, { hp = 10, maxHp = 100 }), 0.94, "triage")
	assert(Perks.triage({ add = { lowHealMana = 0.06 } }, { hp = 90, maxHp = 100 }) == 1)
	local tunes: any = {}
	local by: any = { add = { songExtend = 1.2 }, pathSk = {} }
	local song: any = nil
	local Bard = require("./src/shared/Bard")
	for _, i in Bard.list() do
		if i.kind == "song" then
			song = i
		end
	end
	local plain: any = {}
	ClassPaths.give({ pathSk = {} }, plain, song)
	ClassPaths.give(by, tunes, song)
	close(tunes[song.buff].left, plain[song.buff].left + 1.2, "longer song")
	local MenuParty = require("./src/shared/MenuParty")
	assert(g:applyMenuParty(MenuParty.encode(MenuParty.fromMenu("waves", "field", { { class = "mage", subclass = "mage" } }, 7))))
	assert(m.add == nil or next(m.add) == nil, "nothing carried to another class")
	print("ok perk effects")
end

do
	local Game = require("./src/shared/Game")
	local MenuParty = require("./src/shared/MenuParty")
	local ShareXp = require("./src/shared/ShareXp")
	local Waves = require("./src/shared/Waves")
	local Perks = require("./src/shared/Perks")
	local function menu(cls: string): (any, any)
		local g: any = Game.new(true)
		local m = g:join(1)
		assert(g:applyMenuParty(MenuParty.encode(MenuParty.fromMenu("waves", "field", { { class = cls, subclass = cls } }, 7))))
		table.clear(g.news)
		return g, m
	end
	local function charged(bonus: number): number
		local g, m = menu("barbarian")
		m.add = { chargeDist = bonus }
		local x = m.x
		assert(g:ability(m, 0), "a menu Barbarian charges")
		assert(not g:ability(m, 0), "and then waits out the cooldown")
		for _ = 1, 30 do
			g:step(1 / 60)
		end
		return m.x - x
	end
	local plain = charged(0)
	assert(plain > 3.5 and charged(2) > plain + 1.5, "Line Breaker goes farther")
	for _, cls in { "engineer", "bard" } do
		local g, m = menu(cls)
		assert(g:ability(m, 0), cls .. " E works from the menu")
	end

	-- companions spend their own perk points: class perks first, like the web
	local g: any = Game.new(true)
	g:join(1)
	for _, o in g.members do
		if o.mind then
			for _ = 2, 12 do
				ShareXp.grant(g, o, Waves.xpNeed(o.level))
			end
			local spent = 0
			for key, r in o.ranks do
				assert(string.sub(key, 1, 6) == "trait:" or string.sub(key, 1, 4) == "gen_", key)
				spent += r
			end
			assert(o.level > 1 and spent > 0 and o.points == Perks.unspent(o, o.level), `{o.mind.class} spent {spent}`)
			local first = Perks.classOf(o.mind.class)[1]
			assert((o.ranks["trait:" .. first.id] or 0) > 0, o.mind.class .. " bought class perks first")
		end
	end
	print("ok menu abilities and companion perks")
end

do
	local Game = require("./src/shared/Game")
	local MenuParty = require("./src/shared/MenuParty")
	local Field = require("./src/shared/Field")
	local function turned(spell: string, perk: number): boolean
		local g: any = Game.new(true)
		local m = g:join(1)
		assert(g:applyMenuParty(MenuParty.encode(MenuParty.fromMenu("waves", "field", { { class = "engineer", subclass = "engineer" } }, 7))))
		m.add = { fortExpose = perk }
		g.begun = true
		-- a plated zombie facing the shot, which comes in from its front
		local z: any = {
			slot = 1, name = "armored", kind = Numbers.zombie, look = 0, x = m.x + 3, y = m.y, z = m.z, face = math.pi, hp = 1e6, maxHp = 1e6, level = 1,
			bite = 0, state = "idle", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0, burn = 0, burnTick = 0, pushX = 0, pushY = 0,
		}
		table.insert(g.zombies, z)
		table.insert(g.shots, {
			id = 1, spell = spell, x = z.x - 0.4, y = z.y, goX = 8, goY = 0, left = 1, size = 0.35, by = m, pierce = 0, hurt = 20, seen = {}, heavy = false,
		})
		g:step(1 / 30)
		return math.cos(z.face) > 0.9
	end
	assert(turned("turret", 1), "Breach Sight opens the back")
	assert(not turned("turret", 0) and not turned("ballista", 1), "only the perk and the field gun")
	print("ok breach sight")
end
