--!strict
-- Web js/13-anim.js poseAt / restPose / weaponRigidPose and js/07-melee.js comboPose.
-- Numbers from data/defaults.json (WeaponAnims) and the web constants, not invented.
local Atlas = require("./data/Atlas")
local DollPose = require("./DollPose")
local Numbers = require("./data/Numbers")
local WeaponAnims = require("./data/WeaponAnims")

local WeaponPose = {}

local HW = 44
local HH = 22
local ZS = HW / 32
local WU_Z = HW
local GRIP_Z = 0.55
local WEAPON_SCALE = 0.68 -- Dolls.weaponScale with design.body = 1
local GAME_SCALE = (40 * ZS) / 172 -- js/24-characters.js scale
local REST = WeaponAnims.restRad
local CANON = WeaponAnims.canon or {
	sword = 112,
	dagger = 70,
	axe = 126,
	mace = 108,
	book = 130,
	bow = 104,
	crossbow = 104,
	musket = 137,
	staff = 128,
}
local PIC_X = WeaponAnims.picX or 80
local PIC_Y = WeaponAnims.picY or 76

WeaponPose.hw = HW
WeaponPose.hh = HH
WeaponPose.zs = ZS
WeaponPose.gripZ = GRIP_Z
WeaponPose.gameScale = GAME_SCALE
WeaponPose.weaponScale = WEAPON_SCALE
WeaponPose.picX = PIC_X
WeaponPose.picY = PIC_Y
WeaponPose.artH = 30 * ZS -- gameplay drawWeapon / Dolls.body height (js characterCanvas)

function WeaponPose.canonLen(shape: string?, twoHanded: boolean?): number
	local sh = shape or "sword"
	if sh == "axe" and twoHanded ~= true then
		return 100
	end
	return CANON[sh] or 112
end

export type Pose = { a: number, z: number, ext: number, stowed: boolean?, handZ: number? }

local function ease(t: number): number
	if t < 0.5 then
		return 2 * t * t
	end
	local u = -2 * t + 2
	return 1 - (u * u) / 2
end

local function angDiff(a: number, b: number): number
	return math.atan2(math.sin(b - a), math.cos(b - a))
end

local function lerpP(p: Pose, q: Pose, k: number): Pose
	return { a = p.a + (q.a - p.a) * k, z = p.z + (q.z - p.z) * k, ext = p.ext + (q.ext - p.ext) * k }
end

local function degPose(d: { a: number, z: number, ext: number }): Pose
	return { a = d.a * math.pi / 180, z = d.z, ext = d.ext }
end

function WeaponPose.rest(): Pose
	return { a = REST.a, z = REST.z, ext = REST.ext }
end

function WeaponPose.block(): Pose
	return degPose(WeaponAnims.blockDeg)
end

function WeaponPose.styleFor(shape: string?, twoHanded: boolean?): any
	local sh = shape or "fist"
	local th = twoHanded == true
	for _, S in WeaponAnims.styles do
		local fits = false
		for _, listed in S.shapes do
			if listed == sh then
				fits = true
				break
			end
		end
		if fits and (S.twoHanded == nil or S.twoHanded == th) then
			return S
		end
	end
	return WeaponAnims.styles.fists
end

-- Hermite comboPose (js/07-melee.js). keys are [t, aDeg, z, ext].
function WeaponPose.comboPose(keys: { { number } }, t: number, wind: number, strike: number, rec: number, from: Pose?): Pose
	local rest = WeaponPose.rest()
	local src = from or rest
	local n = #keys - 1
	local ending = wind + strike
	local first = keys[1][2] * math.pi / 180
	local startA = first + angDiff(src.a, first)
	local startZ, startExt = src.z, src.ext
	local function at(i: number): (number, number, number)
		if i < 0 then
			return startA, startZ, startExt
		end
		local k = keys[i + 1]
		return k[2] * math.pi / 180, k[3], k[4]
	end
	local function when(i: number): number
		if i < 0 then
			return 0
		end
		return wind + keys[i + 1][1] * strike
	end
	local function component(i: number, c: number): number
		local a, z, e = at(i)
		if c == 0 then
			return a
		elseif c == 1 then
			return z
		end
		return e
	end
	local function speed(i: number, c: number): number
		if i < 0 then
			return 0
		end
		local before = (component(i, c) - component(i - 1, c)) / math.max(1e-3, when(i) - when(i - 1))
		if i == n then
			return before * 0.6
		end
		local after = (component(i + 1, c) - component(i, c)) / math.max(1e-3, when(i + 1) - when(i))
		if before * after <= 0 then
			return 0
		end
		return (2 * before * after) / (before + after)
	end
	local va, vz, ve
	if t >= ending then
		local s = t - ending
		local coast = 0.05 * (1 - math.exp(-s / 0.05))
		local an, zn, en = at(n)
		local restA = an + angDiff(rest.a, an)
		local k = ease(DollPose.clamp((s / rec - 0.4) / 0.6, 0, 1))
		va = (an + speed(n, 0) * coast) + (restA - (an + speed(n, 0) * coast)) * k
		vz = (zn + speed(n, 1) * coast) + (rest.z - (zn + speed(n, 1) * coast)) * k
		ve = (en + speed(n, 2) * coast) + (rest.ext - (en + speed(n, 2) * coast)) * k
	else
		local i = -1
		while i < n - 1 and when(i + 1) <= t do
			i += 1
		end
		local h = math.max(1e-3, when(i + 1) - when(i))
		local u = DollPose.clamp((t - when(i)) / h, 0, 1)
		local u2 = u * u
		local u3 = u2 * u
		local function hermite(c: number): number
			local x0 = component(i, c)
			local x1 = component(i + 1, c)
			return (2 * u3 - 3 * u2 + 1) * x0
				+ (u3 - 2 * u2 + u) * h * speed(i, c)
				+ (3 * u2 - 2 * u3) * x1
				+ (u3 - u2) * h * speed(i + 1, c)
		end
		va, vz, ve = hermite(0), hermite(1), hermite(2)
	end
	return { a = va, z = vz, ext = ve }
end

function WeaponPose.poseAt(opts: {
	fig: boolean?,
	dir: string?,
	t: number,
	wind: number,
	strike: number,
	rec: number,
	keys: { { number } }?,
}): Pose
	if opts.fig and opts.keys then
		return WeaponPose.comboPose(opts.keys, opts.t, opts.wind, opts.strike, opts.rec)
	end
	local P = WeaponAnims.poses[opts.dir or "right"] or WeaponAnims.poses.right
	local rest = WeaponPose.rest()
	local t = opts.t
	if t < opts.wind then
		return lerpP(rest, degPose(P.start), ease(t / math.max(1e-4, opts.wind)))
	end
	if t < opts.wind + opts.strike then
		return lerpP(degPose(P.start), degPose(P.finish), ease((t - opts.wind) / math.max(1e-4, opts.strike)))
	end
	return lerpP(degPose(P.finish), rest, ease(math.min(1, (t - opts.wind - opts.strike) / math.max(1e-4, opts.rec))))
end

function WeaponPose.current(o: DollPose.PoseIn, shape: string?, twoHanded: boolean?): Pose
	if shape == "musket" then
		-- js/13-anim.js musketPose carry (aimBlend 0): a=0.42, z=-15, ext=1
		return { a = 0.42, z = -15, ext = 1 }
	end
	if o.bowDrawing then
		return { a = 0, z = 0, ext = 1.3 }
	end
	if shape == "crossbow" and not o.atk then
		return { a = 0.05, z = 2, ext = 1.15 }
	end
	local attack = o.atk
	if not attack then
		if o.blocking then
			-- party block uses rest + guardRig, not blockPose (blockPose is enemies)
			return WeaponPose.rest()
		end
		return WeaponPose.rest()
	end
	local style = WeaponPose.styleFor(shape, twoHanded)
	local n = attack.n or 1
	local step = style.steps[n] or style.steps[1]
	return WeaponPose.poseAt({
		fig = true,
		dir = step.dir,
		t = attack.t,
		wind = attack.wind,
		strike = attack.strike,
		rec = attack.rec,
		keys = step.pose,
	})
end

-- Screen-pixel grip offset (js/24-characters.js offset) with default view grips [0,0].
function WeaponPose.offset(motion: DollPose.Motion, lift: number, crouch: number, handZ: number, side: number): (number, number)
	local bodyScale = GAME_SCALE -- design.body = 1
	local armHeight = handZ - 57 * bodyScale
	local sway = math.sin(motion.lean) * armHeight
	return sway, (lift + crouch * DollPose.crouchDrop) * bodyScale + armHeight * (1 - math.cos(motion.lean))
end

export type ArtGrip = { x: number, y: number, tx: number, ty: number, ang: number, pitch: number, L: number, span: number, flip: number }

-- Character-art grip and blade angle (weaponRigidPose projected into 128×192, feet at 64,192).
function WeaponPose.artGrip(
	o: DollPose.PoseIn,
	pose: Pose,
	motion: DollPose.Motion,
	lift: number,
	shape: string?,
	reach: number?,
	radius: number?,
	h: number?,
	side: number?,
	faceOverride: number?
): ArtGrip
	local height = h or WeaponPose.artH
	local handZ = pose.handZ or (height * GRIP_Z)
	local s = if side == nil then 1 else side
	local dx, dy = WeaponPose.offset(motion, lift, o.crouch or 0, handZ, s)
	local face = if faceOverride ~= nil then faceOverride else o.face
	local ang = face + pose.a
	local L = math.max(0.35, (reach or 1.35) * 0.9)
	local grip = (if shape == "musket" then 0 elseif shape == "crossbow" then 0.35 else 0.9) * s
	local armSlide = ((pose.ext or 0.85) - 0.85) * 0.42
	local r = radius or Numbers.knight.size
	local hx = dx / (2 * HW) + math.cos(face + grip) * r * 0.7 + math.cos(ang) * armSlide
	local hy = -dx / (2 * HW) + math.sin(face + grip) * r * 0.7 + math.sin(ang) * armSlide
	local hz = (handZ - dy) / WU_Z
	-- toScreen(0,0) → feet (64,192). sx = (x-y)*HW, sy = (x+y)*HH - z*WU_Z
	local gx = 64 + (hx - hy) * HW
	local gy = 192 + (hx + hy) * HH - hz * WU_Z
	-- Convert game-scale screen pixels into 1:1 art pixels (body draws at GAME_SCALE).
	gx = 64 + (gx - 64) / GAME_SCALE
	gy = 192 + (gy - 192) / GAME_SCALE
	local pitch = DollPose.clamp(math.atan2(((pose.z or 0) * ZS) / WU_Z, 0.85), -1.25, 1.25)
	if o.blocking and (o.guardT or 0) > 0 then
		local k = ease(DollPose.clamp(o.guardT or 0, 0, 1))
		local P = WeaponAnims.guard.stance
		local faceG = face - P.twist * k
		local toX = math.cos(faceG) * P.hand[1] - math.sin(faceG) * P.hand[2]
		local toY = math.sin(faceG) * P.hand[1] + math.cos(faceG) * P.hand[2]
		local toZ = (height * P.hand[3]) / WU_Z
		local wx = hx + (toX - hx) * k
		local wy = hy + (toY - hy) * k
		local wz = hz + (toZ - hz) * k
		gx = 64 + ((wx - wy) * HW) / GAME_SCALE
		gy = 192 + ((wx + wy) * HH - wz * WU_Z) / GAME_SCALE
		ang = ang + angDiff(faceG + P.a * math.pi / 180, ang) * k
		pitch = pitch + ((P.tilt * math.pi / 180) - pitch) * k
	end
	-- Screen angle of the blade (fwd projected).
	local cp, sp, ca, sa = math.cos(pitch), math.sin(pitch), math.cos(ang), math.sin(ang)
	local length = L * WEAPON_SCALE
	local tipx = hx + length * ca * cp
	local tipy = hy + length * sa * cp
	local tipz = hz + length * sp
	local tx = 64 + ((tipx - tipy) * HW) / GAME_SCALE
	local ty = 192 + ((tipx + tipy) * HH - tipz * WU_Z) / GAME_SCALE
	local span = math.sqrt((tx - gx) * (tx - gx) + (ty - gy) * (ty - gy))
	-- Weapons2D.render: size = max(screen hypot, nominal * 0.55) so a pitched blade never collapses.
	local nominal = L * WEAPON_SCALE * 62
	local spanScreen = span * GAME_SCALE
	local size = math.max(spanScreen, nominal * 0.55)
	span = size / GAME_SCALE
	-- Same Y-flip as Weapons2D when the tip is left of the grip in screen space.
	local flip = if (tx - gx) * GAME_SCALE < -0.5 then -1 else 1
	return { x = gx, y = gy, tx = tx, ty = ty, ang = math.atan2(ty - gy, tx - gx), pitch = pitch, L = L, span = span, flip = flip }
end

-- js/25-weapons2d.js grip2: second-hand distance in rig lengths.
function WeaponPose.grip2(shape: string?, L: number): number
	if shape == "musket" then
		return L * 0.38
	end
	if shape == "crossbow" then
		return L * 0.42
	end
	if shape == "axe" then
		return L * 0.3
	end
	if shape == "staff" then
		return -L * 0.28
	end
	return math.min(0.14, L * 0.14)
end

-- Support glove on a two-handed weapon (localPt along fwd * grip2).
function WeaponPose.supportHand(grip: ArtGrip, shape: string?): (number, number)
	local f = WeaponPose.grip2(shape, grip.L)
	local frac = if grip.L > 1e-6 then f / grip.L else 0
	return grip.x + (grip.tx - grip.x) * frac, grip.y + (grip.ty - grip.y) * frac
end

-- One-handed off glove (js/13-anim.js drawWeapon free-hand loop, side -1).
function WeaponPose.freeHand(o: DollPose.PoseIn, motion: DollPose.Motion, lift: number, h: number?, side: number?): (number, number)
	local height = h or WeaponPose.artH
	local s = side or -1
	local handZ = height * 0.52
	local dx, dy = WeaponPose.offset(motion, lift, o.crouch or 0, handZ, s)
	local swing = motion.step * s
	dx += swing * 3
	dy -= math.abs(swing)
	local ang = o.face + s * 1.35
	local sx = dx + math.cos(ang + math.pi / 4) * 13
	local sy = dy - height * 0.52 + math.sin(ang + math.pi / 4) * 6
	return 64 + sx / GAME_SCALE, 192 + sy / GAME_SCALE
end

function WeaponPose.behind(face: number, poseA: number): boolean
	local ang = face + poseA
	return math.cos(ang) + math.sin(ang) < -0.05
end

function WeaponPose.weaponPic(shape: string?, bowDraw: number?, itemId: string?): string
	if type(itemId) == "string" and itemId ~= "" then
		local byId = `doll_weapon_{itemId}`
		if shape == "bow" then
			local d = math.floor(DollPose.clamp(bowDraw or 0, 0, 1) * 16 + 0.5)
			return `doll_weapon_{itemId}_{d}`
		end
		return byId
	end
	local sh = shape or "sword"
	if sh == "bow" then
		local d = math.floor(DollPose.clamp(bowDraw or 0, 0, 1) * 16 + 0.5)
		return `doll_weapon_bow_{d}`
	end
	return `doll_weapon_{sh}`
end

function WeaponPose.resolvePic(shape: string?, bowDraw: number?, itemId: string?): string
	local wanted = WeaponPose.weaponPic(shape, bowDraw, itemId)
	if Atlas.pics[wanted] then
		return wanted
	end
	if Atlas.pics[wanted .. "_0"] then
		return wanted .. "_0"
	end
	local byShape = WeaponPose.weaponPic(shape, bowDraw)
	if Atlas.pics[byShape] then
		return byShape
	end
	if Atlas.pics[byShape .. "_0"] then
		return byShape .. "_0"
	end
	return wanted
end

-- Web drawWeapon stowed loop: pose {a:0,z:42,ext:0.85}, face -0.785 (main) or 2.356 (secondary), handZ = h*0.25.
function WeaponPose.stowedFace(side: number): number
	return if side > 0 then -0.785 else 2.356
end

function WeaponPose.stowedPose(h: number?): Pose
	local height = h or WeaponPose.artH
	return { a = 0, z = 42, ext = 0.85, stowed = true, handZ = height * 0.25 }
end

return WeaponPose
