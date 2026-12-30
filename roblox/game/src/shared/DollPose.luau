--!strict
-- Web js/24-characters.js movementPose, spriteFacing, lift and crouch, every rendered frame.
-- Discrete atlas cells (walkFrames=6, idleFrames=4) are not used here.
local Move = require("./Move")

local DollPose = {}

local STEP = math.pi / 4
local CROUCH_DROP = 33 -- art px the torso drops at a full crouch
local GAMEPLAY_VIEWS = { 1, 2, 3, 5, 6, 7 }

DollPose.step = STEP
DollPose.crouchDrop = CROUCH_DROP
DollPose.gameplayViews = GAMEPLAY_VIEWS
DollPose.cachedW = 192
DollPose.cachedH = 256
DollPose.artW = 128
DollPose.artH = 192
DollPose.cacheOx = 32
DollPose.cacheOy = 48
DollPose.feetX = 64
DollPose.feetY = 192

export type Motion = {
	step: number,
	lean: number,
	head: number,
	follow: number,
}

export type ViewState = {
	body: number?,
	head: number?,
	turn: number,
	turnAt: number,
	bodyFlip: number?,
	headFlip: number?,
}

function DollPose.clamp(x: number, a: number, b: number): number
	if x < a then
		return a
	elseif x > b then
		return b
	end
	return x
end

-- Eight authoring slots; hysteresis of 0.6 of an octant.
function DollPose.facing(angle: number, last: number?): number
	local n = angle / STEP + 1
	if last ~= nil then
		local d = math.atan2(math.sin((n - last) * STEP), math.cos((n - last) * STEP))
		if math.abs(d) < STEP * 0.6 then
			return last
		end
	end
	return ((math.round(n) % 8) + 8) % 8
end

-- Built-in heads skip pure east/west (views 0 and 4). Hysteresis 0.2 of a slot.
function DollPose.spriteFacing(angle: number, last: number?, inspectAll: boolean?): number
	if inspectAll then
		return DollPose.facing(angle, last)
	end
	local slot = (((angle / STEP + 1) % 8) + 8) % 8
	local function dist(view: number): number
		local d = math.abs(slot - view)
		return math.min(d, 8 - d)
	end
	local best = GAMEPLAY_VIEWS[1]
	for _, view in GAMEPLAY_VIEWS do
		if dist(view) < dist(best) then
			best = view
		end
	end
	if last ~= nil then
		local ok = false
		for _, view in GAMEPLAY_VIEWS do
			if view == last then
				ok = true
				break
			end
		end
		if ok and dist(last) <= dist(best) + 0.2 then
			return last
		end
	end
	return best
end

function DollPose.steadyView(
	angle: number,
	state: ViewState,
	key: string,
	opts: { ai: boolean?, party: boolean?, atk: boolean?, time: number?, inspectAll: boolean? }?
): number
	local last = if key == "head" then state.head else state.body
	local next = DollPose.spriteFacing(angle, last, opts ~= nil and opts.inspectAll == true)
	local ai = opts ~= nil and opts.ai == true
	local party = opts ~= nil and opts.party == true
	local atk = opts ~= nil and opts.atk == true
	if not ai or not party or atk or last == nil then
		return next
	end
	local lastN = last :: number
	local function mirrored(v: number): boolean
		return v >= 3 and v <= 5
	end
	if mirrored(next) == mirrored(lastN) then
		return next
	end
	local off = math.abs(math.atan2(math.sin(angle - (lastN - 1) * STEP), math.cos(angle - (lastN - 1) * STEP)))
	local flipAt = if key == "head" then state.headFlip else state.bodyFlip
	local now = if opts and opts.time then opts.time else 0
	if off < STEP * 0.85 or now - (flipAt or -9) < 0.5 then
		return lastN
	end
	if key == "head" then
		state.headFlip = now
	else
		state.bodyFlip = now
	end
	return next
end

function DollPose.prepare(face: number, state: ViewState, time: number, opts: { ai: boolean?, party: boolean?, atk: boolean? }?): number
	local next = DollPose.steadyView(face, state, "body", opts)
	if state.body ~= nil and next ~= state.body then
		local difference = ((next - (state.body :: number) + 12) % 8) - 4
		state.turn = DollPose.clamp(difference, -1, 1)
		state.turnAt = time
	end
	state.body = next
	return next
end

export type PoseIn = {
	face: number,
	stride: number,
	clock: number,
	partyIndex: number?,
	hp: number?,
	sprint: boolean?,
	sliding: boolean?,
	vz: number?,
	crouch: number?, -- 0..1
	blocking: boolean?,
	guardT: number?,
	leftStep: boolean?,
	bobWalk: boolean?,
	cid: string?,
	still: boolean?,
	winded: boolean?,
	hurt: boolean?, -- web mood 'hurt' (hurtT > 0): closed lids + flashing
	atk: {
		t: number,
		wind: number,
		strike: number,
		rec: number,
		fig: boolean?,
		n: number?, -- combo step, 1-based like Swing.n
		dir: string?,
		move: { foot: number }?,
	}?,
	firedAt: number?,
	bowDrawing: boolean?,
	bowDraw: number?,
	bayonetMeleeT: number?,
	bayonetMeleeDur: number?,
	recoilT: number?,
	musket: boolean?,
	gaze: number?, -- screen aim; companions omit this and look along face
	roll: number?, -- downed tilt, web Move.downRoll around (64, 170)
	weaponId: string?,
	secondaryId: string?,
	radius: number?,
	-- Web characterCanvas(..., armed=false): no blade, both gloves at the hips.
	menuPose: boolean?,
}

-- js/24-characters.js movementPose. `clock` is web `time`.
function DollPose.motion(o: PoseIn, state: ViewState): Motion
	if (o.hp or 1) <= 0 then
		return { step = 0, lean = 0, head = 0, follow = 0 }
	end
	if o.still then
		return { step = 0, lean = 0, head = 0, follow = math.sin(o.clock * 3) * 0.019 }
	end
	local airborne = o.sliding == true or math.abs(o.vz or 0) > 0.1
	local phase = DollPose.clamp((o.stride or 0) / Move.stepDistance, 0, 1)
	local gait = if o.bobWalk and not airborne then (if o.leftStep then -1 else 1) * math.sin(math.pi * phase) else 0
	local bearing = math.cos(o.face + STEP)
	local lead = if bearing < -0.05 then -1 else 1
	local cid = o.cid or "knight"
	local weight = if cid == "knight" or cid == "barbarian" then 0.8 else 1
	local attack = o.atk
	local effort = 0
	if attack then
		if attack.fig then
			-- swingEffort is a fig-specific curve; the 0.34 lean scale below is what the body uses.
			local age = attack.t
			if age < attack.wind then
				effort = -0.65 * DollPose.clamp(age / math.max(0.01, attack.wind), 0, 1)
			elseif age < attack.wind + attack.strike then
				effort = -0.65 + 1.65 * DollPose.clamp((age - attack.wind) / math.max(0.01, attack.strike), 0, 1)
			else
				effort = 1 - DollPose.clamp((age - attack.wind - attack.strike) / math.max(0.01, attack.rec), 0, 1)
			end
		else
			local age = attack.t
			if age < attack.wind then
				effort = -0.65 * DollPose.clamp(age / math.max(0.01, attack.wind), 0, 1)
			elseif age < attack.wind + attack.strike then
				effort = -0.65 + 1.65 * DollPose.clamp((age - attack.wind) / math.max(0.01, attack.strike), 0, 1)
			else
				effort = 1 - DollPose.clamp((age - attack.wind - attack.strike) / math.max(0.01, attack.rec), 0, 1)
			end
		end
	end
	local thrust = 0
	if (o.bayonetMeleeT or 0) > 0 then
		thrust = math.sin(math.pi * DollPose.clamp((o.bayonetMeleeT or 0) / (o.bayonetMeleeDur or 0.45), 0, 1))
	end
	local shotAge = o.clock - (o.firedAt or -100)
	local rangedKick = if shotAge >= 0 then math.max(0, 1 - shotAge / 0.23) ^ 2 else 0
	local kick = if o.musket then rangedKick else rangedKick * 0.36
	local draw = if o.bowDrawing then DollPose.clamp((o.bowDraw or 0) / 0.55, 0, 1) else 0 -- BOW_DRAW.fullDraw
	local stride = 0
	if attack and attack.move and attack.t < attack.wind + attack.strike then
		stride = attack.move.foot * math.sin((math.pi * attack.t) / (attack.wind + attack.strike))
	end
	local walk = if stride ~= 0 then stride else gait * weight * (if o.sprint then 1.22 else 1)
	local crouch = o.crouch or 0
	local lean = weight
		* lead
		* (
			0.065 * gait
			+ (if o.sprint then 0.11 else 0)
			+ effort * (if attack and attack.fig then 0.34 else 0.19)
			+ thrust * 0.21
			- kick * 0.2
			- draw * 0.06
			- (if o.blocking then 0.06 else 0)
			+ (if o.sliding then 0.24 else 0)
			+ crouch * 0.14
		)
	local turn = state.turn * math.exp(-math.max(0, o.clock - state.turnAt) * 10)
	local follow = if walk ~= 0
		then math.sin(phase * math.pi - 0.65) * math.sign(gait) * 0.105
		else math.sin(o.clock * 3) * 0.019
	return {
		step = walk,
		lean = lean,
		head = -lean * 0.39 - turn * 0.11,
		follow = follow - turn * 0.17 - lean * 0.45,
	}
end

function DollPose.liftPx(clock: number, partyIndex: number, winded: boolean?): number
	local t = clock + math.max(0, partyIndex) * 0.76
	return math.sin(t * (if winded then 10 else 3)) * 2
end

function DollPose.blinkClosed(clock: number, partyIndex: number): boolean
	-- Web: t % 3.9 < 0.12. t=0 is in that window, which closes a frozen menu preview
	-- for the whole time it sits at clock 0. Skip the exact zero instant; live clocks blink.
	local t = clock + math.max(0, partyIndex) * 0.76
	if t <= 0 then
		return false
	end
	return t % 3.9 < 0.12
end

-- Body width in art px for this view (js/24-characters.js w).
function DollPose.bodyW(bodyView: number): number
	local sx = math.cos(bodyView * STEP)
	return 66 - 17 * math.abs(sx)
end

function DollPose.viewCos(view: number): number
	return math.cos(view * STEP)
end

function DollPose.backView(headView: number): boolean
	return headView > 4
end

function DollPose.newState(): ViewState
	return { turn = 0, turnAt = 0 }
end

return DollPose
