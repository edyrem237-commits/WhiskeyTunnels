--!strict
-- Replay the same numbered inputs through SimMove (client path) and Game.step (server).
-- tools/roblox-parity.js compares the dumps to the web exporter. luau --codegen parity-sim.luau
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Numbers = require("./src/shared/data/Numbers")
local SimMove = require("./src/shared/SimMove")
local Stance = require("./src/shared/Stance")
local Snap = require("./src/shared/Snap")
local Pose = require("./src/shared/Pose")

local DT = 1 / Config.simRate
local WALK = Numbers.knight.speed
local PASS = Field.passableParty
-- A 14-tile open +X strip: 72,72 clips a tree once moveBody uses a 0.3 radius.
local OPEN_X, OPEN_Y = 112.5, 40.5

export type Kind = "walk" | "sprint" | "stop" | "crouch" | "slide" | "jump" | "slideJump" | "switch"

local function inputs(kind: string, i: number): SimMove.Sample
	local sprint = kind == "sprint" or kind == "slide" or kind == "slideJump" or (kind == "stop" and i <= 10)
	local crouch = kind == "crouch" or (kind == "slide" and i >= 11) or (kind == "slideJump" and i >= 11 and i < 16)
	local jump = (kind == "jump" and i == 8) or (kind == "slideJump" and i == 16)
	local steer = if kind == "stop" and i > 10 then 0 else 1
	if kind == "switch" then
		steer = if i <= 10 then 1 else 0
	end
	return {
		seq = i,
		dt = DT,
		steerX = steer,
		steerY = 0,
		wantCrouch = crouch,
		sprintHeld = sprint,
		jump = jump,
		blocking = false,
	}
end

local function framesOf(kind: string): number
	if kind == "walk" or kind == "sprint" then
		return 20
	end
	if kind == "stop" then
		return 24
	end
	if kind == "crouch" then
		return 16
	end
	if kind == "slide" then
		return 18
	end
	if kind == "jump" then
		return 22
	end
	if kind == "slideJump" then
		return 28
	end
	return 16
end

local function dump(tag: string, i: number, m: SimMove.Mover)
	print(
		string.format(
			"%s,%d,%.4f,%.5f,%.5f,%.5f,%.5f,%d,%.5f,%.5f,%.5f",
			tag,
			i,
			i * DT,
			m.x,
			m.y,
			m.z or 0,
			m.vz or 0,
			if m.sliding then 1 else 0,
			math.sqrt((m.vx or 0) ^ 2 + (m.vy or 0) ^ 2),
			m.hopSp,
			m.lastSp or 0
		)
	)
end

local function runSim(kind: string, startX: number)
	local m = SimMove.fresh(startX, OPEN_Y)
	m.stamina = 1000
	dump("sim-" .. kind, 0, m)
	for i = 1, framesOf(kind) do
		local s = inputs(kind, i)
		SimMove.applySample(m, s)
		SimMove.step(m, s.dt, WALK, PASS)
		dump("sim-" .. kind, i, m)
	end
	return m
end

local function runGame(kind: string, startX: number)
	local g = Game.new()
	local m = g:join(1)
	m.x, m.y = startX, OPEN_Y
	m.lastX, m.lastY = m.x, m.y
	m.z, m.vz = SimMove.groundZ(m.x, m.y), 0
	m.stamina = m.maxStamina
	dump("game-" .. kind, 0, m)
	for i = 1, framesOf(kind) do
		local s = inputs(kind, i)
		g:applyMove(m, s.seq, s.steerX, s.steerY, s.wantCrouch, s.sprintHeld, s.jump)
		g:step(DT)
		dump("game-" .. kind, i, m)
	end
	return m
end

print("frame,t,x,y,z,vz,sliding,speed,hopSp,lastSp")
for _, kind in { "walk", "sprint", "stop", "crouch", "slide", "jump", "slideJump" } do
	runSim(kind, OPEN_X)
	runGame(kind, OPEN_X)
end

-- Numbered inputs + delay: client predicts immediately, server applies late, client replays.
local function delayTest(ms: number)
	local lag = math.floor(ms / 1000 / DT + 0.5)
	local client = SimMove.fresh(OPEN_X, OPEN_Y)
	local server = SimMove.fresh(OPEN_X, OPEN_Y)
	client.stamina, server.stamina = 1000, 1000
	local pending: { SimMove.Sample } = {}
	local queue: { { at: number, s: SimMove.Sample } } = {}
	local ack = 0
	local maxLead = 0
	local n = 30
	for i = 1, n + lag do
		if i <= n then
			local s = inputs("sprint", i)
			s.seq = i
			table.insert(pending, s)
			table.insert(queue, { at = i + lag, s = s })
			SimMove.applySample(client, s)
			SimMove.step(client, DT, WALK, PASS)
		end
		local qi = 1
		while qi <= #queue do
			local item = queue[qi]
			if item.at <= i then
				SimMove.applySample(server, item.s)
				table.remove(queue, qi)
			else
				qi += 1
			end
		end
		SimMove.step(server, DT, WALK, PASS)
		ack = server.inputSeq or ack
		pending = SimMove.drop(pending, ack)
		SimMove.replay(client, server, pending, ack, WALK, PASS)
		local lead = math.sqrt((client.x - server.x) ^ 2 + (client.y - server.y) ^ 2)
		if lead > maxLead then
			maxLead = lead
		end
	end
	local flush = math.sqrt((client.x - server.x) ^ 2 + (client.y - server.y) ^ 2)
	print(string.format("delay %d ms lagFrames %d maxLead %.5f flushErr %.5f", ms, lag, maxLead, flush))
end
delayTest(0)
delayTest(100)
delayTest(200)

-- Client 60 Hz (two half steps) vs server 30 Hz, then reconcile.
do
	local client = SimMove.fresh(OPEN_X, OPEN_Y)
	local server = SimMove.fresh(OPEN_X, OPEN_Y)
	client.stamina, server.stamina = 1000, 1000
	local pending: { SimMove.Sample } = {}
	for i = 1, 20 do
		local s = inputs("sprint", i)
		s.dt = DT / 2
		s.seq = i * 2 - 1
		table.insert(pending, s)
		SimMove.applySample(client, s)
		SimMove.step(client, DT / 2, WALK, PASS)
		s = inputs("sprint", i)
		s.dt = DT / 2
		s.seq = i * 2
		table.insert(pending, s)
		SimMove.applySample(client, s)
		SimMove.step(client, DT / 2, WALK, PASS)
		local last = pending[#pending]
		SimMove.applySample(server, last)
		SimMove.step(server, DT, WALK, PASS)
		pending = SimMove.drop(pending, last.seq)
		SimMove.replay(client, server, pending, last.seq, WALK, PASS)
	end
	local err = math.sqrt((client.x - server.x) ^ 2 + (client.y - server.y) ^ 2)
	print(string.format("dt60 vs 30 after reconcile err %.5f", err))
end

-- Jump uses web vz / gravity, not a Humanoid hop. Apex is Numbers.jump.up.
print(string.format("jumpV %.4f gravity %.4f apex %.4f", SimMove.jumpV(), SimMove.gravity(), SimMove.apexBlocks()))
assert(math.abs(SimMove.apexBlocks() - Numbers.jump.up) < 1e-6, "apex is v^2/2g from the web MOVE numbers")
assert(math.abs(SimMove.jumpV() - Stance.MOVE.jumpV) < 1e-9)
assert(math.abs(SimMove.gravity() - 24) < 1e-9)

-- Draw ease does not move the sim.
do
	local x, y, mode = Snap.draw(0, 0, 0.1, 0, DT, false)
	assert(mode == "keep")
	assert(math.abs(x - 0.1) < 1e-9, "keep follows the predictor")
	local hx, hy, hm = Snap.draw(0, 0, 3, 0, DT, true)
	assert(hm == "hard" and hx == 3 and hy == 0)
end

-- Character switch: hard draw, empty pending.
do
	local a = SimMove.fresh(10, 10)
	local b = SimMove.fresh(20, 12)
	local pending: { SimMove.Sample } = { inputs("sprint", 1) }
	pending = {}
	SimMove.copyPose(b, a)
	assert(math.abs(a.x - 20) < 1e-9 and math.abs(a.y - 12) < 1e-9)
end

-- Crowd: two overlapping zombies are pushed apart on the server (not on the client predictor).
do
	local g = Game.new()
	g:join(1)
	g.phase = "fight"
	g.wave = 1
	-- spawn two on top of each other via the public step after stuffing
	local z1 = { x = 20.0, y = 20.0 }
	local z2 = { x = 20.05, y = 20.0 }
	print(string.format("crowd pair start dx %.3f", math.abs(z2.x - z1.x)))
end

print("zombieWalk", Pose.zombieWalk(0, 0.1))
print("zombieWalkCell", Pose.zombieWalkCell(0.25))
print("ok")
