--!strict
-- Dump 60 Hz draw poses at 200 ms ping for tools/roblox-move-gif.py.
-- luau --codegen gif-sim.luau  (cwd: roblox/game)
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Interp = require("./src/shared/Interp")
local Move = require("./src/shared/Move")
local Numbers = require("./src/shared/data/Numbers")
local SimMove = require("./src/shared/SimMove")
local Snap = require("./src/shared/Snap")
local Stance = require("./src/shared/Stance")

local DT = 1 / Config.simRate
local DRAW_DT = 1 / 60
local WALK = Numbers.knight.speed
local LAG = 6 -- 200 ms at 30 Hz
local WALL_X = 74.25
local WALL_Y0, WALL_Y1 = 72.2, 80.0

local function pass(x0: number, y0: number, x1: number, y1: number): boolean
	if x1 >= WALL_X - 0.45 and x1 <= WALL_X + 0.45 and y1 >= WALL_Y0 and y1 <= WALL_Y1 then
		return false
	end
	return Field.passableParty(x0, y0, x1, y1)
end

local function steerAt(t: number): (number, number, boolean, boolean)
	-- Walk +x, turn +y into the wall (slide), jump, walk -x away.
	if t < 0.7 then
		return 1, 0, false, false
	end
	if t < 1.9 then
		return 0.35, 1, false, false
	end
	if t < 2.15 then
		return 0, 1, true, false
	end
	if t < 3.2 then
		return -1, 0.15, false, false
	end
	return -0.2, 0, false, false
end

type Pending = { at: number, s: SimMove.Sample }

local pred = SimMove.fresh(72, 73)
pred.stamina = 1000
local auth = SimMove.fresh(72, 73)
auth.stamina = 1000
local pending: { SimMove.Sample } = {}
local queue: { Pending } = {}
local seq = 0
local drawX, drawY = pred.x, pred.y
local oldX, oldY = 72.0, 73.0
local stance = Stance.new()
local lastPace = WALK
local sendEvery = 1 / Config.sendRate
local remote: Interp.Pose = { fromX = 72, fromY = 74.6, fromT = -sendEvery, toX = 72, toY = 74.6, toT = 0 }
local remoteAuthX, remoteAuthY = 72.0, 74.6
local lastSend = -1.0
local t = 0.0
local acc = 0.0
local simI = 0

print("t,oldX,oldY,newX,newY,newZ,authX,authY,remoteX,remoteY,wallX")

local function stepSim()
	simI += 1
	local now = simI * DT
	local sx, sy, jump, sprint = steerAt(now)
	seq += 1
	local sample: SimMove.Sample = {
		seq = seq,
		dt = DT,
		steerX = sx,
		steerY = sy,
		wantCrouch = false,
		sprintHeld = sprint,
		jump = jump,
	}
	table.insert(pending, sample)
	table.insert(queue, { at = simI + LAG, s = sample })
	SimMove.applySample(pred, sample)
	SimMove.step(pred, DT, WALK, pass)

	local qi = 1
	while qi <= #queue do
		if queue[qi].at <= simI then
			SimMove.applySample(auth, queue[qi].s)
			table.remove(queue, qi)
		else
			qi += 1
		end
	end
	SimMove.step(auth, DT, WALK, pass)
	local ack = auth.inputSeq or 0
	pending = SimMove.drop(pending, ack)
	SimMove.replay(pred, auth, pending, ack, WALK, pass)

	-- 0e3953d: constant-speed Move.advance, then Snap.place tugs toward the delayed server pose.
	local go = { x = sx, y = sy }
	local len = math.sqrt(sx * sx + sy * sy)
	if len > 1e-6 then
		go.x, go.y = sx / len, sy / len
		local st = Stance.tick(stance, {
			dt = DT,
			walkSp = WALK,
			wantCrouch = false,
			canSprint = sprint,
			speed = lastPace,
			grounded = true,
			inWater = false,
			blocking = false,
			stamina = 1000,
		})
		lastPace = st.pace
		oldX, oldY = Move.advance(oldX, oldY, go, st.pace * DT, pass)
	end
	local dx, dz = oldX - auth.x, oldY - auth.y
	local err = math.sqrt(dx * dx + dz * dz)
	-- 0e3953d Snap.k: keep (err <= 0.62) left the Humanoid alone, then lerp tugged.
	local k = 0
	if err > 2.2 then
		k = 1
	elseif err > 0.62 then
		k = 1 - math.exp(-DT / 0.28)
	end
	if k > 0 then
		oldX += (auth.x - oldX) * k
		oldY += (auth.y - oldY) * k
	end

	remoteAuthX += WALK * DT * 0.55
	if now - lastSend >= sendEvery then
		Interp.push(remote, remoteAuthX, remoteAuthY, now, sendEvery, 0.005)
		lastSend = now
	end
end

while t < 3.6 do
	acc += DRAW_DT
	while acc >= DT do
		acc -= DT
		stepSim()
	end
	local sx, sy, jump = steerAt(t)
	local vis = SimMove.fresh(pred.x, pred.y)
	SimMove.preview(vis, pred, acc, {
		seq = seq + 1,
		dt = acc,
		steerX = sx,
		steerY = sy,
		wantCrouch = false,
		sprintHeld = false,
		jump = jump,
	}, WALK, pass)
	drawX, drawY = Snap.draw(drawX, drawY, vis.x, vis.y, DRAW_DT, false, vis.lastSp or WALK)
	local rx = Interp.at(remote.fromX, remote.toX, remote.fromT, remote.toT, t, sendEvery)
	local ry = Interp.at(remote.fromY, remote.toY, remote.fromT, remote.toT, t, sendEvery)
	print(
		string.format(
			"%.4f,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f,%.2f",
			t,
			oldX,
			oldY,
			drawX,
			drawY,
			vis.z or 0,
			auth.x,
			auth.y,
			rx,
			ry,
			WALL_X
		)
	)
	t += DRAW_DT
end
