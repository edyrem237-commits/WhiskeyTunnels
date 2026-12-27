--!strict
-- Crouch, slide and a jump out of a slide: the same numbers as updateMemberMove in js/11-update.js.
local Numbers = require("./data/Numbers")

local Stance = {}

export type Body = {
	wantCrouch: boolean,
	crouch: boolean,
	sliding: boolean,
	slideT: number,
	slideSp: number,
	slideCd: number,
	slideGrace: number,
	hopSp: number,
	sprinting: boolean,
}

function Stance.new(): Body
	return {
		wantCrouch = false,
		crouch = false,
		sliding = false,
		slideT = 0,
		slideSp = 0,
		slideCd = 0,
		slideGrace = 0,
		hopSp = 0,
		sprinting = false,
	}
end

function Stance.crouchData(): any
	return (Numbers :: any).crouch
end

function Stance.slideData(): any
	return (Numbers :: any).slide
end

function Stance.crouchSpeed(walkSp: number, extra: number?): number
	local c = Stance.crouchData()
	local mul = if c then c.speed else 0.5
	return walkSp * mul * (1 + (extra or 0))
end

function Stance.sprintSpeed(walkSp: number): number
	return walkSp * Numbers.knight.sprint
end

function Stance.slideCost(): number
	local c = Stance.crouchData()
	return c.slideCost
end

function Stance.slideCostPerSec(): number
	local c = Stance.crouchData()
	return c.slideCostPerSec
end

function Stance.bhopCost(): number
	return (Numbers.jump :: any).bhopCost
end

export type TickIn = {
	dt: number,
	walkSp: number,
	wantCrouch: boolean,
	canSprint: boolean,
	speed: number,
	grounded: boolean,
	inWater: boolean,
	blocking: boolean,
	stamina: number,
	downhill: boolean?,
	crouchExtra: number?,
}

export type TickOut = {
	pace: number,
	startedSlide: boolean,
	keepSlideDir: boolean,
}

-- js/11-update.js startingSlide / sliding / crouch / sprint, one step.
function Stance.tick(b: Body, o: TickIn): TickOut
	local crouch = Stance.crouchData()
	local slide = Stance.slideData()
	local dt = o.dt
	local walkSp = o.walkSp
	local crouchSp = Stance.crouchSpeed(walkSp, o.crouchExtra)
	local sprintSp = Stance.sprintSpeed(walkSp)
	local maxSp = if slide then walkSp * slide.maxMult else walkSp * 5

	b.wantCrouch = o.wantCrouch
	b.slideCd = math.max(0, b.slideCd - dt)
	b.slideGrace = math.max(0, b.slideGrace - dt)

	local startingSlide = false
	if
		slide
			and crouch
			and not b.sliding
			and not o.inWater
			and b.slideCd <= 0
			and o.grounded
			and o.wantCrouch
			and o.canSprint
			and o.speed > walkSp * slide.startMult
			and o.stamina >= crouch.slideCost
	then
		startingSlide = true
	end
	local sliding = startingSlide or (b.sliding and o.grounded and not o.inWater and o.wantCrouch and not o.blocking)
	local started = false
	if startingSlide then
		b.sliding = true
		b.slideT = 0
		b.slideSp = sprintSp
		b.slideCd = crouch.slideCooldown
		b.slideGrace = slide.jumpGrace
		started = true
	end

	b.crouch = o.grounded and o.wantCrouch and not sliding
	b.sprinting = o.canSprint and not b.crouch and not sliding

	local pace = walkSp
	if b.crouch then
		pace = crouchSp
	elseif b.sprinting then
		pace = sprintSp
	end

	if sliding and slide then
		b.sliding = true
		if not startingSlide then
			b.slideT += dt
		end
		if crouch then
			b.slideCd = crouch.slideCooldown
		end
		b.slideGrace = slide.jumpGrace
		local curSp = o.speed
		local nextSp: number
		if startingSlide then
			nextSp = math.min(maxSp, math.max(curSp, b.slideSp * slide.minMult))
		elseif b.slideT <= slide.peakWindow or o.downhill == true then
			local targetSlide = math.min(maxSp, math.max(curSp, b.slideSp * slide.maxMultSpeed))
			local acc = if o.downhill == true then slide.downhillAccel else slide.accel
			nextSp = if curSp < targetSlide then math.min(targetSlide, curSp + acc * dt) else curSp * math.exp(-slide.friction * dt)
		else
			nextSp = crouchSp + math.max(0, curSp - crouchSp) * math.exp(-slide.decayFriction * dt)
			if nextSp < crouchSp * 1.25 then
				b.sliding = false
				sliding = false
			end
		end
		if b.sliding then
			pace = nextSp
		end
	else
		b.sliding = false
		if o.grounded then
			b.slideT = 0
		end
	end

	if not o.grounded then
		b.sliding = false
		b.crouch = false
	end

	return { pace = pace, startedSlide = started, keepSlideDir = b.sliding }
end

export type JumpIn = {
	grounded: boolean,
	coyote: boolean?,
	speed: number,
	walkSp: number,
	stamina: number,
}

export type JumpOut = {
	ok: boolean,
	fromSlide: boolean,
	cost: number,
	hopSp: number,
	launch: number,
}

-- Space: a slide jump keeps sprint speed plus a quarter of the extra (MOVE.slideJumpKeep).
function Stance.jump(b: Body, o: JumpIn): JumpOut
	local fromSlide = b.sliding or b.slideGrace > 0
	local cost = if fromSlide then Stance.bhopCost() else Numbers.jump.cost
	if not (o.grounded or o.coyote == true) or o.stamina < cost then
		return { ok = false, fromSlide = fromSlide, cost = cost, hopSp = 0, launch = 0 }
	end
	local slide = Stance.slideData()
	local hopSp = 0
	local launch = o.speed
	if fromSlide then
		hopSp = b.slideSp + math.max(0, o.speed - b.slideSp) * (if slide then slide.jumpKeep else 0)
		local maxSp = o.walkSp * (if slide then slide.maxMult else 5)
		launch = math.min(maxSp, math.max(o.speed, b.slideSp))
	end
	b.crouch = false
	b.sliding = false
	b.slideT = 0
	b.slideGrace = 0
	b.hopSp = hopSp
	return { ok = true, fromSlide = fromSlide, cost = cost, hopSp = hopSp, launch = launch }
end

function Stance.airLimit(b: Body, speed: number, moveSp: number, dt: number, steering: boolean): number
	local slide = Stance.slideData()
	local limit = speed
	if b.hopSp > 0 and limit > b.hopSp then
		local bleed = if slide then slide.jumpBleed else 10
		limit = b.hopSp + (limit - b.hopSp) * math.exp(-bleed * dt)
	end
	if steering then
		limit = math.max(limit, moveSp)
	end
	return limit
end

-- Web hang time: 2 * MOVE.jumpV / MOVE.gravity, with jumpV^2 = 2 * gravity * jump.up.
function Stance.hangTime(): number
	local j = Numbers.jump :: any
	return 2 * math.sqrt(2 * j.up / j.gravity)
end

function Stance.resetMotion(b: Body)
	b.sliding = false
	b.slideT = 0
	b.slideSp = 0
	b.slideGrace = 0
	b.hopSp = 0
	b.crouch = b.wantCrouch
	b.sprinting = false
end

-- XY radius is unchanged while crouched (js/03-party.js r). Head height for leaves / low cover.
function Stance.headHeight(crouching: boolean, sliding: boolean): number
	-- js/16-audio.js AUD.headStand / headCrouch
	return if crouching or sliding then 1.25 else 2.1
end

function Stance.stepVolume(crouching: boolean, sprinting: boolean): number
	-- js/16-audio.js AUD.crouchStep / runStep
	if crouching then
		return 0.45
	end
	if sprinting then
		return 1.3
	end
	return 1
end

return Stance
