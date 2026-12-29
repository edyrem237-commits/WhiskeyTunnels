--!strict
-- Layer list for a party doll. Pictures are packed by tools/roblox-doll.js as doll_*.
-- Transforms match js/24-characters.js drawBody: bodyScale, legs, lift, lean, then nested head.
-- Placement numbers are the 2D meaning of Panels.showDoll (origin + angle + sx/sy).
local Affine = require("./Affine")
local Atlas = require("./data/Atlas")
local Clothes = require("./Clothes")
local DollPose = require("./DollPose")
local Gear = require("./Gear")
local Looks = require("./Looks")
local Move = require("./Move")
local Pose = require("./Pose")
local WeaponPose = require("./WeaponPose")

local Doll = {}

-- Painter order (first = furthest). Matches drawWeapon back, drawBody, drawWeapon front.
Doll.kinds = {
	"weapon-back",
	"leg-1",
	"leg1",
	"tail",
	"coat",
	"mantle",
	"skin",
	"eyes",
	"mouth",
	"hair",
	"beard",
	"rear-tail",
	"hand",
	"weapon",
}

export type Layer = {
	kind: string,
	pic: string,
	px: number,
	py: number,
	angle: number,
	sx: number,
	sy: number,
	z: number,
	-- Cell origin override (overlay pics whose Atlas origin is feet, not the head pivot).
	ox: number?,
	oy: number?,
}

export type Plan = {
	layers: { Layer },
	bodyView: number,
	headView: number,
	motion: DollPose.Motion,
	lift: number,
	blink: boolean,
	count: number,
	missing: { string },
}

local function picName(who: string, gender: string, tier: number, view: number, kind: string): string
	return `doll_{who}_{gender}_{tier}_{view}_{kind}`
end

function Doll.who(className: string?, subclass: string?): string
	local id = subclass or className or "knight"
	if id == "" then
		id = className or "knight"
	end
	local wear = Clothes.wear(id)
	if wear == "knight" or wear == "" then
		return "knight"
	end
	return wear
end

function Doll.genderTag(feminine: boolean): string
	return if feminine then "f" else "m"
end

function Doll.has(className: string?, feminine: boolean, tier: number, view: number, subclass: string?): boolean
	local who = Doll.who(className, subclass)
	local g = Doll.genderTag(feminine)
	local t = math.clamp(math.floor(tier), 1, 5)
	local v = view // 1 % 8
	return Atlas.pics[picName(who, g, t, v, "coat")] ~= nil or Atlas.pics[picName(who, g, t, v, "leg1")] ~= nil
end

function Doll.ready(className: string?, feminine: boolean, bodyId: string?, subclass: string?): boolean
	local tier = Clothes.visualTier(bodyId)
	return Doll.has(className, feminine, tier, 2, subclass)
end

-- No silent T1 / view-2 fallback: a missing cell is reported, not replaced with a wrong picture.
local function pickExact(who: string, gender: string, tier: number, view: number, kind: string): string?
	local t = math.clamp(math.floor(tier), 1, 5)
	local n = picName(who, gender, t, view, kind)
	if Atlas.pics[n] then
		return n
	end
	return nil
end

local PIVOT: { [string]: { number } } = {
	["leg-1"] = { 64, 148 },
	leg1 = { 64, 148 },
	coat = { 64, 135 },
	mantle = { 64, 85 },
	skin = { 64, 84 },
	hair = { 64, 84 },
	eyes = { 64, 84 },
	mouth = { 64, 84 },
	beard = { 64, 84 },
	tail = { 64, 32 },
	["rear-tail"] = { 64, 32 },
	hand = { 64, 96 },
	weapon = { 80, 76 }, -- Weapons2D PIC_X, PIC_Y
	["weapon-back"] = { 80, 76 },
}

local function pivotOf(kind: string): (number, number)
	local p = PIVOT[kind]
	if p then
		return p[1], p[2]
	end
	return 64, 192
end

local function jsRound(x: number): number
	if x >= 0 then
		return math.floor(x + 0.5)
	end
	return math.ceil(x - 0.5)
end

local function lookName(look: number): string
	local q = jsRound(look * 3) / 3
	if q == 0 then
		return "0"
	end
	return (string.gsub(string.gsub(string.format("%.4f", q), "0+$", ""), "%.$", ""))
end

function Doll.plan(o: DollPose.PoseIn, state: DollPose.ViewState, opts: {
	className: string?,
	subclass: string?,
	feminine: boolean?,
	tier: number?,
	bodyScale: number?,
	headScale: number?,
	customHair: boolean?,
	eyes: string?,
	mouth: string?,
	beard: string?,
	hair: string?,
}): Plan
	local who = Doll.who(opts.className, opts.subclass)
	local gender = Doll.genderTag(opts.feminine == true)
	local tier = opts.tier or 1
	local bodyScale = opts.bodyScale or 1
	local headMul = opts.headScale or 1.15
	local time = o.clock
	local bodyView = DollPose.prepare(o.face, state, time, { ai = false, party = true, atk = o.atk ~= nil })
	local motion = DollPose.motion(o, state)
	local target = o.gaze or o.face
	local delta = math.atan2(math.sin(target - o.face), math.cos(target - o.face))
	local headAng = o.face + DollPose.clamp(delta, -DollPose.step, DollPose.step)
	local headView = DollPose.steadyView(headAng, state, "head", { time = time })
	state.head = headView
	local back = DollPose.backView(headView)
	local lift = if (o.hp or 1) <= 0 then 0 else DollPose.liftPx(time, o.partyIndex or 0, o.winded)
	local crouch = o.crouch or 0
	local sxv = DollPose.viewCos(bodyView)
	local w = DollPose.bodyW(bodyView)
	local blink = DollPose.blinkClosed(time, o.partyIndex or 0)
	local layers: { Layer } = {}
	local missing: { string } = {}
	local z = 0

	local function addM(kind: string, view: number, m: Affine.M, pic: string?, ox0: number?, oy0: number?)
		local name = pic or pickExact(who, gender, tier, view, kind)
		if not name then
			table.insert(missing, `{kind} v{view}`)
			return
		end
		local pivX, pivY = pivotOf(kind)
		if ox0 ~= nil then
			pivX = ox0
		end
		if oy0 ~= nil then
			pivY = oy0
		end
		local px, py, angle, sx, sy = Affine.place(m, pivX, pivY)
		z += 1
		table.insert(layers, {
			kind = kind,
			pic = name,
			px = px,
			py = py,
			angle = angle,
			sx = sx,
			sy = sy,
			z = z * 0.012,
		})
	end

	-- Canvas order in drawBody (js/24-characters.js): down-roll, bodyScale around feet, legs, lift, lean, head.
	local M = Affine.id()
	local roll = o.roll or 0
	if (o.hp or 1) <= 0 and roll == 0 then
		roll = Move.downRoll
	end
	if roll ~= 0 then
		M = Affine.mul(M, Affine.rotateFrom(64, 170, roll))
	end
	M = Affine.mul(M, Affine.scaleFrom(64, 192, bodyScale, bodyScale))

	local item = if o.weaponId then Gear.item(o.weaponId) else nil
	local shape = if item then item.shape else nil
	local twoHanded = if item then item.twoHanded == true else false
	local reach = if item then item.reach else 1.35
	local pose = WeaponPose.current(o, shape, twoHanded)
	local grip = WeaponPose.artGrip(o, pose, motion, lift, shape, reach, o.radius, 30)
	local weaponBack = WeaponPose.behind(o.face, pose.a)
	local weaponPic = WeaponPose.weaponPic(shape, o.bowDraw)
	local M_weapon = Affine.mul(Affine.t(grip.x, grip.y), Affine.r(grip.ang))
	local function addWeapon(kind: string)
		if Atlas.pics[weaponPic] then
			addM(kind, bodyView, M_weapon, weaponPic, 80, 76)
		else
			-- Rest-pose character-space still, if the identity weapon was not packed.
			local rest = pickExact(who, gender, tier, bodyView, "weapon")
			if rest then
				addM("weapon", bodyView, Affine.mul(M, Affine.rotateFrom(64, 135, pose.a)), rest)
			else
				table.insert(missing, `{kind} {weaponPic}`)
			end
		end
	end

	if weaponBack then
		addWeapon("weapon-back")
	end

	for _, sign in { -1, 1 } do
		local swing = motion.step * sign
		local legX = 64 + sign * w * (0.26 + crouch * 0.1 + (o.guardT or 0) * 0.2) + swing * (7 + math.abs(sxv) * 5)
		local legY = -math.max(0, swing * 12)
		local kind = if sign < 0 then "leg-1" else "leg1"
		local M_leg = Affine.mul(M, Affine.mul(Affine.rotateFrom(legX, 148 + legY, swing * 0.2), Affine.t(legX - 64, legY)))
		addM(kind, bodyView, M_leg)
	end

	local M_torso = Affine.mul(M, Affine.t(0, lift + crouch * DollPose.crouchDrop))
	local M_lean = Affine.mul(M_torso, Affine.rotateFrom(64, 135, motion.lean))

	local profile = headView == 0 or headView == 4
	local profileW = if profile then 0.8 else 1
	local headScale = headMul / bodyScale
	-- rotateFrom(64,84,head) then scale around (64,86) — web headTransform.
	local M_head = Affine.mul(
		M_lean,
		Affine.mul(Affine.rotateFrom(64, 84, motion.head), Affine.scaleFrom(64, 86, headScale * profileW, headScale))
	)
	local M_tail = Affine.mul(M_head, Affine.rotateFrom(64, 32, motion.follow))

	if not back then
		addM("tail", headView, M_tail)
	end
	addM("coat", bodyView, M_lean)
	if true then
		local M_mantle = Affine.mul(M_lean, Affine.rotateFrom(64, 85, motion.follow))
		addM("mantle", bodyView, M_mantle)
	end
	addM("skin", headView, M_head)

	-- Eyes / mouth follow the new head, not the old film idle lift. Blink squashes in head space (web scale 0.15 at y=54).
	local gazeAmt = -math.sin(delta)
	local lookTag = lookName(gazeAmt)
	local eyesPic = Atlas.pics[`doll_face_eyes_{gender}_{headView}_{lookTag}`] and `doll_face_eyes_{gender}_{headView}_{lookTag}`
		or (Atlas.pics[`doll_face_eyes_{gender}_{headView}_0`] and `doll_face_eyes_{gender}_{headView}_0`)
		or pickExact(who, gender, tier, headView, "eyes")
		or Looks.pic("eyes", opts.eyes or "", headView)
	local M_eyes = if blink then Affine.mul(M_head, Affine.scaleFrom(64, 54, 1, 0.15)) else M_head
	if eyesPic then
		local p = Atlas.pics[eyesPic]
		if p and string.sub(eyesPic, 1, 10) == "doll_face_" then
			addM("eyes", headView, M_eyes, eyesPic)
		elseif p then
			-- Film overlay: Atlas origin is the drawEnt feet; shift it to the head pivot in the cell.
			local k = p[8] or 1
			addM("eyes", headView, M_eyes, eyesPic, 64, 84)
			layers[#layers].ox = p[6]
			layers[#layers].oy = p[7] + (84 - 192) * k
		end
	elseif not back then
		table.insert(missing, `eyes v{headView}`)
	end

	local mouthPic = Atlas.pics[`doll_face_mouth_{gender}_{headView}`] and `doll_face_mouth_{gender}_{headView}`
		or pickExact(who, gender, tier, headView, "mouth")
		or Looks.pic("mouth", opts.mouth or "", headView)
	if mouthPic and not back then
		addM("mouth", headView, M_head, mouthPic)
	end

	if opts.customHair ~= true then
		addM("hair", headView, M_head)
	else
		local hairPic = Looks.pic("hair", opts.hair or "", headView)
		if hairPic then
			addM("hair", headView, M_head, hairPic)
		end
	end
	if opts.beard and opts.beard ~= "" and opts.beard ~= "none" then
		local beardPic = Looks.pic("beard", opts.beard, headView)
		if beardPic then
			addM("beard", headView, M_head, beardPic)
		end
	end

	if back then
		addM("rear-tail", headView, M_tail)
	end

	-- Hands sit on the grip (js/24-characters.js drawHand at localPt grip).
	local M_hand = Affine.mul(Affine.t(grip.x, grip.y), Affine.s(if opts.feminine then 1 else 1.13, if opts.feminine then 1 else 1.13))
	addM("hand", bodyView, M_hand)

	if not weaponBack then
		addWeapon("weapon")
	end

	return {
		layers = layers,
		bodyView = bodyView,
		headView = headView,
		motion = motion,
		lift = lift,
		blink = blink,
		count = #layers,
		missing = missing,
	}
end

function Doll.instanceBudget(partyN: number): number
	return partyN * (#Doll.kinds + 1)
end

function Doll.pic(who: string, gender: string, tier: number, view: number, kind: string): string?
	return pickExact(who, gender, tier, view, kind)
end

function Doll.packedCount(): number
	local n = 0
	for name in Atlas.pics do
		if string.sub(name, 1, 5) == "doll_" then
			n += 1
		end
	end
	return n
end

function Doll.baseArt(className: string?, feminine: boolean): string
	return Looks.bodyPrefix(className or "knight", feminine, nil)
end

function Doll.fallbackName(s: Pose.Party): string
	return Pose.party(s)
end

-- Dump one plan as TSV for the Node compositor (same numbers Panels.showDoll uses).
function Doll.dump(plan: Plan): string
	local lines = { `count\t{plan.count}\tbody\t{plan.bodyView}\thead\t{plan.headView}\tblink\t{if plan.blink then 1 else 0}` }
	for _, m in plan.missing do
		table.insert(lines, `missing\t{m}`)
	end
	for _, layer in plan.layers do
		table.insert(
			lines,
			`layer\t{layer.kind}\t{layer.pic}\t{layer.px}\t{layer.py}\t{layer.angle}\t{layer.sx}\t{layer.sy}\t{layer.z}\t{layer.ox or ""}\t{layer.oy or ""}`
		)
	end
	return table.concat(lines, "\n")
end

return Doll
