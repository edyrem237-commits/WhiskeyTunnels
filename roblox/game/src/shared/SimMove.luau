--!strict
-- One player locomotion step matching js/11-update.js: Stance.drive accel/friction,
-- jump vz + gravity, then XY with walls. Game.walkSteer and the client predictor both call this.
-- Field.height is half-steps; web m.z is blocks (1 block = 2 half-steps).
local Field = require("./Field")
local Move = require("./Move")
local Stance = require("./Stance")
local Numbers = require("./data/Numbers")

local SimMove = {}

export type Sample = {
	seq: number,
	dt: number,
	steerX: number,
	steerY: number,
	face: number?,
	wantCrouch: boolean,
	sprintHeld: boolean,
	jump: boolean,
	blocking: boolean?,
}

-- Enough of a body for drive / jump / fall. Game.Member is a superset.
export type Mover = {
	x: number,
	y: number,
	z: number?,
	vz: number?,
	vx: number?,
	vy: number?,
	steerX: number?,
	steerY: number?,
	heading: number,
	face: number,
	wantCrouch: boolean,
	crouch: boolean,
	sliding: boolean,
	slideT: number,
	slideSp: number,
	slideCd: number,
	slideGrace: number,
	hopSp: number,
	sprinting: boolean,
	sprintHeld: boolean?,
	jumpBufT: number?,
	coyoteT: number?,
	lastSp: number?,
	airT: number?,
	blocking: boolean,
	aiming: boolean?,
	stamina: number,
	slow: number?,
	burst: number?,
	stun: number?,
	inputSeq: number?,
	[string]: any,
}

function SimMove.groundZ(x: number, y: number): number
	return Field.height(x, y) * 0.5
end

function SimMove.onGround(m: Mover): boolean
	local gZ = SimMove.groundZ(m.x, m.y)
	return (m.z or 0) <= gZ + 0.002 and (m.vz or 0) <= 0
end

-- Studs above the map zero plane for a web-block z (Humanoid Y uses this plus hip lift).
function SimMove.studsY(z: number, step: number): number
	return z * 2 * step
end

function SimMove.applySample(m: Mover, s: Sample)
	m.steerX, m.steerY = s.steerX, s.steerY
	m.wantCrouch = s.wantCrouch
	m.sprintHeld = s.sprintHeld
	if s.sprintHeld then
		m.sprinting = true
	end
	if s.face ~= nil and s.face == s.face then
		m.face = s.face
	end
	if s.blocking ~= nil then
		m.blocking = s.blocking == true
	end
	if s.jump then
		m.jumpBufT = Stance.MOVE.jumpBuf
	end
	m.inputSeq = s.seq
end

function SimMove.drop(pending: { Sample }, ack: number): { Sample }
	local keep: { Sample } = {}
	for _, s in pending do
		if s.seq > ack then
			table.insert(keep, s)
		end
	end
	return keep
end

local function takeJump(m: Mover, grounded: boolean, walkSp: number): (boolean, number)
	if (m.jumpBufT or 0) <= 0 then
		return false, 0
	end
	local coyote = not grounded and (m.coyoteT or 0) > 0
	if not grounded and not coyote then
		return false, 0
	end
	local speed = math.sqrt((m.vx or 0) ^ 2 + (m.vy or 0) ^ 2)
	if speed < 0.05 then
		speed = m.lastSp or 0
	end
	local out = Stance.jump(m, {
		grounded = grounded,
		coyote = coyote,
		speed = if speed > 0.05 then speed else (if m.sliding then m.slideSp else walkSp),
		walkSp = walkSp,
		stamina = m.stamina,
	})
	if out.ok then
		m.vz = Stance.MOVE.jumpV
		local gZ = SimMove.groundZ(m.x, m.y)
		m.z = math.max(m.z or 0, gZ) + 0.002
		m.airT = Stance.hangTime()
		m.coyoteT, m.jumpBufT = 0, 0
		if out.fromSlide then
			local vx, vy = m.vx or 0, m.vy or 0
			local cur = math.sqrt(vx * vx + vy * vy)
			local jx, jy: number, number
			if cur > 0.15 then
				jx, jy = vx / cur, vy / cur
			elseif (m.steerX or 0) ~= 0 or (m.steerY or 0) ~= 0 then
				local sl = math.sqrt((m.steerX or 0) ^ 2 + (m.steerY or 0) ^ 2)
				jx, jy = (m.steerX or 0) / sl, (m.steerY or 0) / sl
			else
				jx, jy = math.cos(m.face), math.sin(m.face)
			end
			m.vx, m.vy = jx * out.launch, jy * out.launch
			m.lastSp = out.launch
		end
		return true, out.cost
	end
	m.jumpBufT = 0
	return false, 0
end

-- Web vertical integrate after the jump buffer is spent (js/11-update.js).
function SimMove.fall(m: Mover, dt: number)
	local gZ = SimMove.groundZ(m.x, m.y)
	local grounded = (m.z or 0) <= gZ + 0.002 and (m.vz or 0) <= 0
	if not grounded or (m.vz or 0) > 0 then
		m.vz = (m.vz or 0) - Stance.MOVE.gravity * dt
		m.z = (m.z or 0) + (m.vz or 0) * dt
		gZ = SimMove.groundZ(m.x, m.y)
		if (m.z or 0) <= gZ then
			m.z = gZ
			m.vz = 0
		end
	else
		m.z = gZ
		m.vz = 0
	end
	if SimMove.onGround(m) then
		m.airT = 0
	end
end

function SimMove.pace(m: Mover, walkSp: number, grounded: boolean): number
	local sx, sy = m.steerX or 0, m.steerY or 0
	local swinging = m.swing ~= nil and m.swing.n > 0
	local rooted = m.swing ~= nil and m.swing.rooted ~= nil and m.swing:rooted()
	local pace = Move.tilesPerSecond({
		speed = walkSp,
		up = true,
		stunned = (m.stun or 0) > 0,
		rooted = rooted == true,
		swinging = swinging == true,
		blocking = m.blocking,
		sprinting = m.sprinting,
		crouching = m.crouch == true,
		sliding = m.sliding == true,
		slow = (m.slow or 0) > 0,
		fury = (m.burst or 0) > 0,
		water = Field.water(m.x, m.y),
	})
	if m.sliding then
		pace = m.lastSp or m.slideSp
	end
	if m.aiming == true then
		pace *= 0.5
	end
	if grounded and m.hopSp > 0 then
		m.hopSp = 0
	end
	if sx == 0 and sy == 0 and not m.sliding and grounded then
		-- drive still applies friction; pace is the target, not a skip
	end
	return pace
end

-- Drive, spend the jump buffer, fall, walk XY. Stance.tick / stamina stay with the caller (Game.stepCrouch).
function SimMove.locomote(m: Mover, dt: number, walkSp: number, pass: (number, number, number, number) -> boolean): (boolean, number)
	if (m.stun or 0) > 0 then
		SimMove.fall(m, dt)
		return false, 0
	end
	local grounded = SimMove.onGround(m)
	local sx, sy = m.steerX or 0, m.steerY or 0
	local dir: Move.Dir? = if sx ~= 0 or sy ~= 0 then { x = sx, y = sy } else nil
	if (m.sliding or not grounded) and not dir then
		dir = { x = math.cos(m.heading), y = math.sin(m.heading) }
	end
	local pace = SimMove.pace(m, walkSp, grounded)
	local vx, vy = Stance.drive({
		dt = dt,
		dir = dir,
		pace = pace,
		walkSp = walkSp,
		grounded = grounded,
		sliding = m.sliding == true,
		hopSp = m.hopSp,
		vx = m.vx or 0,
		vy = m.vy or 0,
		heading = m.heading,
	})
	m.vx, m.vy = vx, vy
	local jumped, cost = takeJump(m, grounded, walkSp)
	vx, vy = m.vx or 0, m.vy or 0
	local spd = math.sqrt(vx * vx + vy * vy)
	m.lastSp = spd
	SimMove.fall(m, dt)
	if spd > 0.01 then
		-- js/11-update.js: the player walks with moveBody (radius + blocked), not a point passable.
		-- `pass` stays on the API so tests still inject Field.passableParty; XY uses Field.moveBody
		-- on client and server so prediction stays in sync.
		Field.moveBody(m, vx * dt, vy * dt)
		if sx ~= 0 or sy ~= 0 then
			m.face = math.atan2(sy, sx)
		end
	end
	return jumped, cost
end

-- One prediction / server body step: timers, Stance.tick, then locomote. Does not pay stamina.
function SimMove.step(m: Mover, dt: number, walkSp: number, pass: (number, number, number, number) -> boolean)
	local grounded = SimMove.onGround(m)
	m.coyoteT = if grounded then Stance.MOVE.coyote else math.max(0, (m.coyoteT or 0) - dt)
	m.jumpBufT = math.max(0, (m.jumpBufT or 0) - dt)
	local sx, sy = m.steerX or 0, m.steerY or 0
	local steered = sx ~= 0 or sy ~= 0
	local canSprint = (m.sprintHeld == true or m.sprinting) and steered and not m.blocking and m.stamina > 0
	if m.swing ~= nil and m.swing.n > 0 then
		canSprint = false
	end
	local aheadX = m.x + (if steered then sx else math.cos(m.face)) * 0.65
	local aheadY = m.y + (if steered then sy else math.sin(m.face)) * 0.65
	if steered then
		local sl = math.sqrt(sx * sx + sy * sy)
		if sl > 1e-6 then
			aheadX = m.x + sx / sl * 0.65
			aheadY = m.y + sy / sl * 0.65
		end
	end
	local downhill = Field.height(aheadX, aheadY) < Field.height(m.x, m.y) - 0.1
	local speed = m.lastSp or 0
	if m.sliding then
		speed = math.max(speed, m.slideSp)
	end
	local extra = 0
	if m.stats and type(m.stats.crouchSpeed) == "number" then
		extra = m.stats.crouchSpeed
	end
	local out = Stance.tick(m, {
		dt = dt,
		walkSp = walkSp,
		wantCrouch = m.wantCrouch,
		canSprint = canSprint,
		speed = speed,
		grounded = grounded,
		inWater = Field.water(m.x, m.y),
		blocking = m.blocking,
		stamina = m.stamina,
		downhill = downhill,
		crouchExtra = extra,
		aiming = m.aiming == true,
	})
	if m.sliding then
		m.lastSp = out.pace
	end
	SimMove.locomote(m, dt, walkSp, pass)
end

function SimMove.copyPose(from: Mover, to: Mover)
	to.x, to.y = from.x, from.y
	to.z, to.vz = from.z or 0, from.vz or 0
	to.vx, to.vy = from.vx or 0, from.vy or 0
	to.steerX, to.steerY = from.steerX or 0, from.steerY or 0
	to.heading, to.face = from.heading, from.face
	to.wantCrouch, to.crouch = from.wantCrouch, from.crouch
	to.sliding, to.slideT, to.slideSp = from.sliding, from.slideT, from.slideSp
	to.slideCd, to.slideGrace, to.hopSp = from.slideCd, from.slideGrace, from.hopSp
	to.sprinting, to.sprintHeld = from.sprinting, from.sprintHeld
	to.jumpBufT, to.coyoteT = from.jumpBufT or 0, from.coyoteT or 0
	to.lastSp, to.airT = from.lastSp or 0, from.airT or 0
	to.blocking = from.blocking
	to.stamina = from.stamina
	to.inputSeq = from.inputSeq
	to.stun = from.stun
	to.slow = from.slow
	to.burst = from.burst
	to.stats = from.stats
	to.size = from.size or to.size
end

function SimMove.fresh(x: number, y: number): Mover
	local z = SimMove.groundZ(x, y)
	return {
		x = x,
		y = y,
		z = z,
		vz = 0,
		vx = 0,
		vy = 0,
		steerX = 0,
		steerY = 0,
		heading = 0,
		face = 0,
		wantCrouch = false,
		crouch = false,
		sliding = false,
		slideT = 0,
		slideSp = 0,
		slideCd = 0,
		slideGrace = 0,
		hopSp = 0,
		sprinting = false,
		sprintHeld = false,
		jumpBufT = 0,
		coyoteT = Stance.MOVE.coyote,
		lastSp = 0,
		airT = 0,
		blocking = false,
		size = Numbers.knight.size,
		stamina = 1000,
		stun = 0,
		slow = 0,
		burst = 0,
		inputSeq = 0,
		stats = { crouchSpeed = 0 },
	}
end

-- Draw pose for the leftover time until the next 30 Hz sample. Does not mutate `from`.
function SimMove.preview(into: Mover, from: Mover, leftover: number, sample: Sample?, walkSp: number, pass: (number, number, number, number) -> boolean)
	SimMove.copyPose(from, into)
	if leftover <= 1e-5 then
		return
	end
	if sample then
		SimMove.applySample(into, sample)
	end
	SimMove.step(into, leftover, walkSp, pass)
end

-- Restore `to` from `from`, then replay samples with seq > ack.
function SimMove.replay(to: Mover, from: Mover, pending: { Sample }, ack: number, walkSp: number, pass: (number, number, number, number) -> boolean)
	SimMove.copyPose(from, to)
	for _, s in pending do
		if s.seq > ack then
			SimMove.applySample(to, s)
			SimMove.step(to, s.dt, walkSp, pass)
		end
	end
end

function SimMove.jumpV(): number
	return Stance.MOVE.jumpV
end

function SimMove.gravity(): number
	return Stance.MOVE.gravity
end

-- Numbers.jump.up is v^2 / (2g); keep a named check so tests never invent a height.
function SimMove.apexBlocks(): number
	local MOVE = Stance.MOVE
	return MOVE.jumpV * MOVE.jumpV / (2 * MOVE.gravity)
end

function SimMove.knightWalk(): number
	return Numbers.knight.speed
end

return SimMove
