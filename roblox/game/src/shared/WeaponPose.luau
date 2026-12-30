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

function WeaponPose.canonLen(shape: string?, twoHanded: boolean?, slim: boolean?): number
	local sh = shape or "sword"
	if sh == "axe" and twoHanded ~= true then
		return 100
	end
	local n = CANON[sh] or 112
	-- Web js/25-weapons2d.js: knight swords draw tip+16 (slim).
	if slim == true and sh == "sword" then
		return n + 16
	end
	return n
end

export type Pose = { a: number, z: number, ext: number, stowed: boolean?, handZ: number? }

local function ease(t: number): number
	if t < 0.5 then
		return 2 * t * t
	end
	local u = -2 * t + 2
	return 1 - (u * u) / 2
end

-- js/10-input.js: angDiff(a, b) = a − b on the short arc (atan2 of a − b, not b − a).
local function angDiff(a: number, b: number): number
	return math.atan2(math.sin(a - b), math.cos(a - b))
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
	from: Pose?,
}): Pose
	if opts.fig and opts.keys then
		return WeaponPose.comboPose(opts.keys, opts.t, opts.wind, opts.strike, opts.rec, opts.from)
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

local MUSKET_Z = 18 -- js/07-combat.js MUSKET_Z (game px)

function WeaponPose.musketPose(o: DollPose.PoseIn): Pose
	local aim = DollPose.clamp(o.aimBlend or 0, 0, 1)
	local a = 0.42 * (1 - aim)
	local z = -15 * (1 - aim)
	local handZ = MUSKET_Z - 6 * (1 - aim)
	local ext = 1
	if o.bayonetAction then
		local p = 0.5
		local tilt = math.sin(math.pi * (if o.bayonetAction == "fixing" then p else 1 - p))
		a = 0.42 * (1 - tilt) - 0.12 * tilt
		z = -15 + 33 * tilt
		handZ = MUSKET_Z - 6 + 8 * tilt
	elseif o.bayonetFixed then
		a, z, handZ = 0.1, -3, MUSKET_Z - 2
	end
	if (o.bayonetMeleeT or 0) > 0 then
		local dur = o.bayonetMeleeDur or 0.45
		local t = DollPose.clamp(1 - (o.bayonetMeleeT or 0) / dur, 0, 1)
		local lunge = if t < 0.25 then t / 0.25 elseif t < 0.55 then 1 else math.max(0, 1 - (t - 0.55) / 0.45)
		ext = 1 + 0.9 * lunge
		a, z, handZ = 0, 0, MUSKET_Z
	end
	if not o.bayonetAction and not o.bayonetFixed and not ((o.bayonetMeleeT or 0) > 0) then
		local recoil = DollPose.clamp(1 - (o.clock - (o.firedAt or -1)) / 0.2, 0, 1)
		if recoil > 0 then
			ext -= recoil * 0.36
			z += recoil * 7
		else
			local reloadT = o.reloadLeft or 0
			if o.reloads and o.weaponId and type(o.reloads[o.weaponId]) == "number" then
				reloadT = o.reloads[o.weaponId]
			end
			-- Web: o.reloads?.[weaponId(o)] > 0 && !aim
			if reloadT > 0 and aim < 0.01 then
				z = 18 + 4 * math.sin(o.clock * 5)
				a = 0.28
			end
		end
	end
	local lp = o.loadPose
	if lp and lp.w > 0.01 then
		a += (lp.a - a) * lp.w
		z += (lp.z - z) * lp.w
		handZ += (lp.handZ - handZ) * lp.w
	end
	return { a = a, z = z, ext = ext, handZ = handZ }
end

function WeaponPose.current(o: DollPose.PoseIn, shape: string?, twoHanded: boolean?): Pose
	if shape == "musket" then
		return WeaponPose.musketPose(o)
	end
	if o.bowDrawing then
		return { a = 0, z = 0, ext = 1.3 }
	end
	if shape == "crossbow" and not o.atk then
		return { a = 0.05, z = 2, ext = 1.15 }
	end
	local attack = o.atk
	if not attack then
		return WeaponPose.rest()
	end
	local style = WeaponPose.styleFor(shape, twoHanded)
	local n = attack.n or 1
	local step = style.steps[n] or style.steps[1]
	local K = attack.knightRip
	local keys = attack.keys
	if keys == nil and K and type(K.pose) == "table" then
		keys = K.pose
	end
	if keys == nil and step then
		keys = step.pose
	end
	return WeaponPose.poseAt({
		fig = attack.fig ~= false,
		dir = attack.dir or (if K then K.dir elseif step then step.dir else nil),
		t = attack.t,
		wind = attack.wind,
		strike = attack.strike,
		rec = attack.rec,
		keys = keys,
		from = attack.from,
	})
end

-- Screen-pixel grip offset (js/24-characters.js offset) with default view grips [0,0].
-- `handZ` nil is web `Dolls.offset(o, side, null)`: view grips only.
function WeaponPose.offset(motion: DollPose.Motion, lift: number, crouch: number, handZ: number?, side: number): (number, number)
	if handZ == nil then
		return 0, 0
	end
	local bodyScale = GAME_SCALE -- design.body = 1
	local armHeight = (handZ :: number) - 57 * bodyScale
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
		-- js/07-guard.js guardRig / guardPoint. Mix world hand into the stance, then the same art projection as rest.
		local k = ease(DollPose.clamp(o.guardT or 0, 0, 1))
		local P = WeaponAnims.guard.stance
		local faceG = face - P.twist * k
		local dxG, dyG = WeaponPose.offset(motion, lift, o.crouch or 0, height * P.hand[3], s)
		local axG, ayG = WeaponPose.offset(motion, lift, o.crouch or 0, nil, s)
		local sway = (dxG - axG) / (2 * HW)
		local toX = math.cos(faceG) * P.hand[1] - math.sin(faceG) * P.hand[2] + sway
		local toY = math.sin(faceG) * P.hand[1] + math.cos(faceG) * P.hand[2] - sway
		local toZ = (height * P.hand[3] - (dyG - ayG)) / WU_Z
		local wx = hx + (toX - hx) * k
		local wy = hy + (toY - hy) * k
		local wz = hz + (toZ - hz) * k
		gx = 64 + ((wx - wy) * HW) / GAME_SCALE
		gy = 192 + ((wx + wy) * HH - wz * WU_Z) / GAME_SCALE
		hx, hy, hz = wx, wy, wz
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

-- js/13-anim.js bowStringPoint: along the bow, pulled back with the draw.
function WeaponPose.bowStringPoint(o: DollPose.PoseIn): number
	local frac = if o.bowDrawing then WeaponPose.bowDrawFrac(o.bowDraw) else 0
	return -0.02 - 0.38 * frac
end

-- Web localPt(rig, f, 0, 0): modelScale * f along fwd = (f / L) of grip→tip.
function WeaponPose.along(grip: ArtGrip, f: number): (number, number)
	local frac = if grip.L > 1e-6 then f / grip.L else 0
	return grip.x + (grip.tx - grip.x) * frac, grip.y + (grip.ty - grip.y) * frac
end

-- Web drawBlade primary glove: localPt(bow ? 0.09 : 0).
function WeaponPose.primaryHand(grip: ArtGrip, shape: string?): (number, number)
	return WeaponPose.along(grip, if shape == "bow" then 0.09 else 0)
end

-- Support glove on a two-handed weapon (localPt along fwd * grip2). Bow uses the string.
function WeaponPose.supportHand(grip: ArtGrip, shape: string?, o: DollPose.PoseIn?): (number, number)
	local f = if shape == "bow" and o then WeaponPose.bowStringPoint(o) else WeaponPose.grip2(shape, grip.L)
	return WeaponPose.along(grip, f)
end

-- js/07-melee.js: style.smear * fade during strike through rec+0.16.
function WeaponPose.smearFade(o: DollPose.PoseIn, shape: string?, twoHanded: boolean?): number?
	local attack = o.atk
	if not attack or attack.fig == false then
		return nil
	end
	local t = attack.t
	local wind = attack.wind
	local strike = attack.strike
	if t <= wind or t > wind + strike + 0.16 then
		return nil
	end
	local fade = if t > wind + strike then 1 - (t - wind - strike) / 0.16 else 1
	local K = attack.knightRip
	if K and type(K.smear) == "number" then
		return K.smear * fade
	end
	if type(attack.smear) == "number" then
		return attack.smear * fade
	end
	local style = WeaponPose.styleFor(shape, twoHanded)
	local smear = if type(style) == "table" and type(style.smear) == "number" then style.smear else 1
	return smear * fade
end

-- js/54-scale.js powerLook: Dungeons stay 1; Waves/campaign use scaling.powerTiers.from.
function WeaponPose.powerLook(level: number, mode: string?): number
	if mode ~= "waves" and mode ~= "story" then
		return 1
	end
	local PT = (Numbers :: any).tiers
	local from = if PT and PT.from then PT.from else { 1, 8, 15 }
	local lv = math.max(1, level)
	local tier = 1
	for i = #from, 1, -1 do
		if lv >= from[i] then
			tier = i
			break
		end
	end
	local start = from[tier] or 1
	local last = if from[tier + 1] then from[tier + 1] - 1 else ((Numbers.levels :: any).max or 20)
	return tier + math.min(0.99, (lv - start) / math.max(1, last - start + 1))
end

-- js/64-power.js cutReach: how far past the tip the cut is drawn, in blade lengths.
function WeaponPose.cutReach(look: number): number
	if look >= 3 then
		return 1.1 + 0.3 * (look - 3)
	end
	return 0.5 + 0.35 * (look - 2)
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

-- Packed bow cells use floor(frac * 16) where frac is draw seconds / BOW_DRAW.fullDraw (0.55).
-- Atlas only keeps filmed frames 0/4/8/12/16 (web Math.round(st.draw*16)/16, then those five).
local BOW_DRAW_STEPS = { 0, 4, 8, 12, 16 }

function WeaponPose.bowDrawFrac(bowDraw: number?): number
	return DollPose.clamp((bowDraw or 0) / 0.55, 0, 1)
end

function WeaponPose.bowDrawStep(bowDraw: number?): number
	local d = math.floor(WeaponPose.bowDrawFrac(bowDraw) * 16 + 0.5)
	local best, dist = 0, 99
	for _, s in BOW_DRAW_STEPS do
		local e = math.abs(s - d)
		if e < dist then
			best, dist = s, e
		end
	end
	return best
end

function WeaponPose.weaponPic(shape: string?, bowDraw: number?, itemId: string?): string
	if type(itemId) == "string" and itemId ~= "" then
		local byId = `doll_weapon_{itemId}`
		if shape == "bow" then
			return `doll_weapon_{itemId}_{WeaponPose.bowDrawStep(bowDraw)}`
		end
		return byId
	end
	local sh = shape or "sword"
	if sh == "bow" then
		return `doll_weapon_bow_{WeaponPose.bowDrawStep(bowDraw)}`
	end
	return `doll_weapon_{sh}`
end

-- Packed 2D weapon sprites are ~200px. `doll_weapon_sword_0` was a 730×255 crop of
-- foe sheet 35 (Studio: hair/foe mosaic in the sword slot). Hair names never bind.
function WeaponPose.picOk(name: string?): boolean
	if type(name) ~= "string" or name == "" then
		return false
	end
	if string.find(name, "hair", 1, true) then
		return false
	end
	local p = Atlas.pics[name]
	if not p then
		return false
	end
	if p[4] > 400 or p[5] > 400 then
		return false
	end
	return true
end

function WeaponPose.resolvePic(shape: string?, bowDraw: number?, itemId: string?): string
	local wanted = WeaponPose.weaponPic(shape, bowDraw, itemId)
	if WeaponPose.picOk(wanted) then
		return wanted
	end
	local byShape = WeaponPose.weaponPic(shape, bowDraw)
	if WeaponPose.picOk(byShape) then
		return byShape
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
