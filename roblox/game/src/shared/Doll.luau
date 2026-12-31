--!strict
-- Layer list for a party doll. Pictures are packed by tools/roblox-doll.js as doll_*.
-- Transforms match js/24-characters.js drawBody: bodyScale, legs, lift, lean, then nested head.
-- Placement numbers are the 2D meaning of Panels.showDoll (origin + angle + sx/sy).
local Affine = require("./Affine")
local Atlas = require("./data/Atlas")
local Clothes = require("./Clothes")
local DollPose = require("./DollPose")
local FallPose = require("./FallPose")
local Gear = require("./Gear")
local Looks = require("./Looks")
local Move = require("./Move")
local Pose = require("./Pose")
local WeaponPose = require("./WeaponPose")

local Doll = {}

-- Painter order (first = furthest). Matches drawWeapon back, drawBody, drawWeapon front.
Doll.kinds = {
	"weapon-back",
	"weapon-stow",
	"leg-1",
	"leg1",
	"tail",
	"coat",
	"mantle",
	"skin",
	"eyes",
	"brows",
	"mouth",
	"beard",
	"rear-tail",
	"hair",
	"weapon",
	"hand",
	"hand-2",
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
	alpha: number?,
	tint: { number }?,
}

export type SmearPt = { ex: number, ey: number, ix: number, iy: number }

export type Plan = {
	layers: { Layer },
	bodyView: number,
	headView: number,
	motion: DollPose.Motion,
	lift: number,
	blink: boolean,
	count: number,
	missing: { string },
	gripX: number?,
	gripY: number?,
	tipX: number?,
	tipY: number?,
	hand1X: number?,
	hand1Y: number?,
	hand2X: number?,
	hand2Y: number?,
	span: number?,
	ang: number?,
	smearFade: number?,
	smear: { SmearPt }?,
	powerLook: number?,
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
	brows = { 64, 84 },
	mouth = { 64, 84 },
	beard = { 64, 84 },
	tail = { 64, 32 },
	["rear-tail"] = { 64, 32 },
	hand = { 64, 96 },
	["hand-2"] = { 64, 96 },
	weapon = { 80, 76 }, -- Weapons2D PIC_X, PIC_Y
	["weapon-back"] = { 80, 76 },
}

local function pivotOf(kind: string): (number, number)
	-- Layered hair uses hair_fill / hair_outline / rear-tail_shade, etc.
	-- Those share the parent part's pivot; unknown kinds fall back to feet.
	local base = string.match(kind, "^(.-)_fill$")
		or string.match(kind, "^(.-)_shade$")
		or string.match(kind, "^(.-)_hi$")
		or string.match(kind, "^(.-)_outline$")
		or kind
	local p = PIVOT[base] or PIVOT[kind]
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
	eyeColor: string?,
	mouth: string?,
	beard: string?,
	hair: string?,
	hairColor: string?,
	bodyView: number?,
	headView: number?,
}): Plan
	local who = Doll.who(opts.className, opts.subclass)
	local gender = Doll.genderTag(opts.feminine == true)
	local tier = opts.tier or 1
	local bodyScale = opts.bodyScale or 1
	-- Web built-in heads: 1.15 around (64,86). Packed cells are 1:1 art; this scale is applied here.
	-- MenuDoll and Panels.showDoll both size by packed px / atlas k (p[8], usually 2).
	local headMul = opts.headScale or 1.15
	local time = o.clock
	-- Web js/12-actors.js: swingBody twist is added to the drawn face, crouch is max'd, then the body is posed.
	local weaponId0 = o.weaponId
	if type(weaponId0) ~= "string" or weaponId0 == "" then
		weaponId0 = Gear.defaultWeapon({ mind = { class = opts.subclass or opts.className or who } })
	end
	local item0 = Gear.item(weaponId0)
	local shape0 = if item0 then item0.shape else nil
	local two0 = Gear.twoHanded(item0)
	if o.atk and o.atk.fig and o.atk.crouch == nil then
		if o.atk.knightRip and type(o.atk.knightRip.crouch) == "number" then
			o.atk.crouch = o.atk.knightRip.crouch
		else
			local st = WeaponPose.styleFor(shape0, two0)
			local step = st.steps[o.atk.n or 1] or st.steps[1]
			if step and type(step.crouch) == "number" then
				o.atk.crouch = step.crouch
			end
		end
	end
	local prePose = WeaponPose.current(o, shape0, two0)
	local bodyDraw = DollPose.drawBody(o, prePose.a)
	local faceDraw = o.face + bodyDraw.twist
	local crouch = math.max(o.crouch or 0, bodyDraw.crouch)
	-- Body uses the twisted facing (web mutates o.face). Attack steel uses swingFace; guard subtracts twist.
	local bodyO = table.clone(o)
	bodyO.face = faceDraw
	bodyO.crouch = crouch
	local weaponO = table.clone(o)
	weaponO.crouch = crouch
	if o.atk and o.atk.fig then
		weaponO.face = DollPose.swingFace(o)
	else
		weaponO.face = faceDraw
	end
	local bodyView = DollPose.prepare(bodyO.face, state, time, { ai = false, party = true, atk = o.atk ~= nil })
	if opts.bodyView ~= nil then
		bodyView = opts.bodyView
		state.body = bodyView
	end
	local motion = DollPose.motion(bodyO, state)
	local target = o.gaze or o.face
	-- Web mutates o.face by twist first, then the same delta is from gaze to that drawn face.
	local delta = math.atan2(math.sin(target - faceDraw), math.cos(target - faceDraw))
	local headAng = faceDraw + DollPose.clamp(delta, -DollPose.step, DollPose.step)
	local headView = DollPose.steadyView(headAng, state, "head", { time = time })
	if opts.headView ~= nil then
		headView = opts.headView
	end
	-- Web `back = j > 4` (head index only). Gaze toward the mouse can pull a
	-- front head onto a N/NW/NE body (giant eyes) or leave a back head on a
	-- SE/S/SW coat (rear-tail over the face). Keep head and body on the same
	-- hemisphere; painter order then matches drawBody.
	if opts.headView == nil then
		if DollPose.backView(bodyView) and not DollPose.backView(headView) then
			local keep = if state.head and DollPose.backView(state.head) then state.head else nil
			headView = DollPose.nearestBack(headAng, keep)
		elseif not DollPose.backView(bodyView) and DollPose.backView(headView) then
			local keep = if state.head and not DollPose.backView(state.head) then state.head else nil
			headView = DollPose.nearestFront(headAng, keep)
		end
	end
	state.head = headView
	local back = DollPose.backView(headView)
	-- Web mood() uses hp/maxhp. init.client passes 0..1; compare jobs used to pass 0..100.
	local hpFrac = o.hp or 1
	if hpFrac > 1 then
		hpFrac = hpFrac / 100
	end
	local mood = DollPose.mood(o)
	local lift = if hpFrac <= 0 then 0 else DollPose.liftPx(time, o.partyIndex or 0, o.winded)
	local fall: FallPose.Pose? = nil
	if hpFrac <= 0 then
		local knocked = FallPose.knocked(o.fallT or 2)
		fall = if (o.help or 0) > 0 then FallPose.lifted(knocked, o.help or 0) else knocked
		if (o.roll or 0) == 0 then
			bodyO.roll = fall.roll
		end
		crouch = math.max(crouch, fall.crouch)
		bodyO.crouch = crouch
		lift = fall.hop
		if fall.mood then
			mood = fall.mood
		end
	end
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
		-- showDoll / stampPlan need the packed cell origin (atlas ox,oy), not the 128×192 art pivot.
		local at = Atlas.pics[name]
		local cellOx = if at then at[6] else pivX
		local cellOy = if at then at[7] else pivY
		z += 1
		table.insert(layers, {
			kind = kind,
			pic = name,
			px = px,
			py = py,
			angle = angle,
			sx = sx,
			sy = sy,
			-- 0.012 lost to perspective AABB of tall rear-hair (mage f_long tail).
			z = z * 0.08,
			ox = cellOx,
			oy = cellOy,
		})
	end

	-- Canvas order in drawBody (js/24-characters.js): down-roll, bodyScale around feet, legs, lift, lean, head.
	local M = Affine.id()
	local roll = bodyO.roll or o.roll or 0
	if hpFrac <= 0 and roll == 0 then
		roll = if fall then fall.roll else Move.downRoll
	end
	if roll ~= 0 then
		M = Affine.mul(M, Affine.rotateFrom(64, 170, roll))
	end
	M = Affine.mul(M, Affine.scaleFrom(64, 192, bodyScale, bodyScale))

	local weaponId = weaponId0
	local item = item0
	local shape = shape0
	local twoHanded = two0
	local reach = if item then item.reach else 1.35
	local pose = prePose
	local grip = WeaponPose.artGrip(weaponO, pose, motion, lift, shape, reach, o.radius, WeaponPose.artH)
	local weaponBack = WeaponPose.behind(weaponO.face, pose.a)
	local weaponPic = WeaponPose.resolvePic(shape, o.bowDraw, weaponId)
	local menuPose = o.menuPose == true
	local showWeapon = hpFrac > 0 and item ~= nil and not menuPose
	local secondaryId = o.secondaryId
	if (type(secondaryId) ~= "string" or secondaryId == "") and shape == "book" then
		-- Web makeMember: a book with no secondary is given a dagger.
		secondaryId = "dagger"
	end
	if secondaryId == weaponId then
		secondaryId = nil
	end
	local secItem = if type(secondaryId) == "string" then Gear.item(secondaryId) else nil
	-- Web `dagger` is in defaults.json; the Roblox Numbers export may omit that sidearm.
	if secItem == nil and secondaryId == "dagger" then
		secItem = { shape = "dagger", reach = 0.9, twoHanded = false }
	end
	local showStow = hpFrac > 0 and secItem ~= nil and twoHanded ~= true
	local bodyBack = math.cos(weaponO.face) + math.sin(weaponO.face) < 0
	-- Picture space has the grip at (PIC_X, PIC_Y). Map that point onto the art grip.
	local slim = item ~= nil and item.weaponClass == "knight" and shape == "sword"
	local wScale = if grip.span > 1e-3 then grip.span / WeaponPose.canonLen(shape, twoHanded, slim) else 1
	local wFlip = grip.flip or 1
	local M_weapon = Affine.mul(
		Affine.t(grip.x, grip.y),
		Affine.mul(
			Affine.r(grip.ang),
			Affine.mul(Affine.s(wScale, wScale * wFlip), Affine.t(-WeaponPose.picX, -WeaponPose.picY))
		)
	)
	local function addWeaponM(kind: string, pic: string, m: Affine.M)
		if WeaponPose.picOk(pic) then
			addM(kind, bodyView, m, pic, 80, 76)
		else
			table.insert(missing, `{kind} {pic}`)
		end
	end

	local function addWeapon(kind: string)
		if WeaponPose.picOk(weaponPic) then
			addWeaponM(kind, weaponPic, M_weapon)
		else
			table.insert(missing, `{kind} {weaponPic}`)
		end
	end

	local function addStow()
		if not showStow or not secItem then
			return
		end
		local secShape = secItem.shape
		local secReach = secItem.reach
		local stowed = WeaponPose.stowedPose(WeaponPose.artH)
		local stowFace = WeaponPose.stowedFace(-1)
		local sgrip = WeaponPose.artGrip(weaponO, stowed, motion, lift, secShape, secReach, o.radius, WeaponPose.artH, -1, stowFace)
		local sp = WeaponPose.resolvePic(secShape, 0, secondaryId)
		local sScale = if sgrip.span > 1e-3 then sgrip.span / WeaponPose.canonLen(secShape, false) else 1
		local M_stow = Affine.mul(
			Affine.t(sgrip.x, sgrip.y),
			Affine.mul(
				Affine.r(sgrip.ang),
				Affine.mul(Affine.s(sScale, sScale * (sgrip.flip or 1)), Affine.t(-WeaponPose.picX, -WeaponPose.picY))
			)
		)
		addWeaponM("weapon-stow", sp, M_stow)
	end

	if showWeapon and weaponBack then
		addWeapon("weapon-back")
	end
	if showStow and bodyBack then
		addStow()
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

	local hairId = opts.hair or ""
	local hairColor = opts.hairColor or ""
	local useHairLayers = opts.customHair == true
		and hairColor ~= ""
		and hairColor ~= "dark_brown"
		and hairColor ~= "default"
		and Looks.hairPartPic(hairId, headView, "fill") ~= nil

	local function addHairLayers(kind: string, m: Affine.M, prefix: string)
		local fill = Looks.hairPartPic(hairId, headView, prefix .. "fill")
		if fill then
			addM(kind .. "_fill", headView, m, fill)
		end
		local shade = Looks.hairPartPic(hairId, headView, prefix .. "shade")
		if shade then
			addM(kind .. "_shade", headView, m, shade)
		end
		local hi = Looks.hairPartPic(hairId, headView, prefix .. "hi")
		if hi then
			addM(kind .. "_hi", headView, m, hi)
		end
		local outline = Looks.hairPartPic(hairId, headView, prefix .. "outline")
		if outline then
			addM(kind .. "_outline", headView, m, outline)
		end
	end

	local function addStyleBehind(kind: string)
		if useHairLayers and Looks.hairPartPic(hairId, headView, "rear_fill") then
			addHairLayers(kind, M_tail, "rear_")
		else
			local rear = Looks.hairPartPic(hairId, headView, "rear")
			if rear then
				addM(kind, headView, M_tail, rear)
			end
		end
	end

	-- Class tail is the filmed long back-hair (mage f_long). A chosen style
	-- draws its own behind cells here (under the coat), same as web.
	if not back then
		if opts.customHair == true then
			addStyleBehind("tail")
		else
			local tail = pickExact(who, gender, tier, headView, "tail")
			if tail then
				addM("tail", headView, M_tail, tail)
			end
		end
	end
	addM("coat", bodyView, M_lean)
	if true then
		local M_mantle = Affine.mul(M_lean, Affine.rotateFrom(64, 85, motion.follow))
		addM("mantle", bodyView, M_mantle)
	end
	do
		-- Packed N/NE skins reuse the S/SE face cell. Drawing that on a back view
		-- is a front face (and its eye sockets) on the back of the hair.
		local skinPic = pickExact(who, gender, tier, headView, "skin")
		local skipSkin = false
		if skinPic and back then
			local a = Atlas.pics[skinPic]
			for _, fv in { 1, 2, 3 } do
				local front = pickExact(who, gender, tier, fv, "skin")
				local b = if front then Atlas.pics[front] else nil
				if a and b and a[1] == b[1] and a[2] == b[2] and a[3] == b[3] then
					skipSkin = true
					break
				end
			end
		end
		if not skipSkin then
			addM("skin", headView, M_head, skinPic)
		end
	end

	-- Eyes / brows / mouth follow the new head, not the old film idle lift.
	-- Blink is web's squash at y=54 (closed lids), not missing eyes.
	local gazeAmt = -math.sin(delta)
	local lookTag = lookName(gazeAmt)
	local colorTag = opts.eyeColor
		or Looks.eyeColorTag({
			gender = if gender == "f" then "Female" else "Male",
			hair = opts.hair or "",
			eyeColor = opts.eyeColor,
		}, opts.className or who)
	local function faceEyes(look: string, color: string): string?
		local n = `doll_face_eyes_{gender}_{headView}_{look}_{color}`
		if Atlas.pics[n] then
			return n
		end
		n = `doll_face_eyes_{gender}_{headView}_{look}`
		if Atlas.pics[n] then
			return n
		end
		return nil
	end
	local eyesPic = faceEyes(lookTag, colorTag)
		or faceEyes("0", colorTag)
		or faceEyes(lookTag, "male")
		or (Atlas.pics[`doll_face_eyes_{gender}_{headView}_0`] and `doll_face_eyes_{gender}_{headView}_0`)
		or pickExact(who, gender, tier, headView, "eyes")
	if opts.eyes and opts.eyes ~= "" and opts.eyes ~= "m_default" and opts.eyes ~= "f_default" then
		local chosen = Looks.lookPic("eyes", opts.eyes, headView)
		if chosen then
			eyesPic = chosen
		end
	end
	-- Web face(): closed 0.15 (blink/hurt/death), tired 0.54, aim 0.72 at y=54.
	local hurtClosed = mood == "hurt" or mood == "death" or hpFrac <= 0
	local eyeSquash = if blink or hurtClosed
		then 0.15
		elseif mood == "low health" or mood == "winded" then 0.54
		elseif mood == "aim" then 0.72
		else 1
	local M_eyes = if eyeSquash < 1 then Affine.mul(M_head, Affine.scaleFrom(64, 54, 1, eyeSquash)) else M_head
	if eyesPic and not back then
		addM("eyes", headView, M_eyes, eyesPic)
	elseif not back then
		table.insert(missing, `eyes v{headView} look {lookTag}`)
	end

	local browsPic = Atlas.pics[`doll_face_brows_{gender}_{headView}`] and `doll_face_brows_{gender}_{headView}`
		or pickExact(who, gender, tier, headView, "brows")
	if browsPic and not back then
		-- js/24-characters.js face(): fierce (aim/attack/sprint) translate +4; tired +3.
		local fierce = mood == "aim" or mood == "attack" or mood == "sprint"
		local tired = mood == "low health" or mood == "winded" or mood == "hurt"
		local browDrop = if fierce then 4 elseif tired then 3 else 0
		local M_brows = if browDrop ~= 0 then Affine.mul(M_head, Affine.t(0, browDrop)) else M_head
		addM("brows", headView, M_brows, browsPic)
	end

	-- Web face(): open cavity for attack/hurt/sprint/winded/talk; scale is applied on top.
	local mouthTag: string? = if mood == "hurt" or mood == "low health"
		then "hurt"
		elseif mood == "attack" or mood == "winded" or mood == "sprint" or mood == "talk"
		then "open"
		else nil
	local function mouthCell(base: string): string?
		if mouthTag and Atlas.pics[`{base}_{mouthTag}`] then
			return `{base}_{mouthTag}`
		end
		if Atlas.pics[base] then
			return base
		end
		return nil
	end
	local mouthPic = mouthCell(`doll_face_mouth_{gender}_{headView}`)
		or pickExact(who, gender, tier, headView, "mouth")
	if opts.mouth and opts.mouth ~= "" and opts.mouth ~= "m_default" and opts.mouth ~= "f_default" then
		local lookOpen = if mouthTag then mouthCell(`doll_look_mouth_{opts.mouth}_{headView}`) else nil
		mouthPic = lookOpen or Looks.lookPic("mouth", opts.mouth, headView) or mouthPic
	end
	if mouthPic and not back then
		local mouthSy = DollPose.mouthScale(mood)
		local M_mouth = if mouthSy ~= 1 then Affine.mul(M_head, Affine.scaleFrom(64, 70, 1, mouthSy)) else M_head
		addM("mouth", headView, M_mouth, mouthPic)
	elseif not back then
		table.insert(missing, `mouth v{headView}`)
	end

	if opts.beard and opts.beard ~= "" and opts.beard ~= "none" then
		local beardPic = Looks.lookPic("beard", opts.beard, headView)
			or Atlas.pics[`doll_face_beard_{opts.beard}_{headView}`]
		if beardPic then
			addM("beard", headView, M_head, beardPic)
		end
	end

	if opts.customHair == true then
		if back then
			addStyleBehind("rear-tail")
		end
	elseif back then
		-- Male default hair has no behind puff: the cached cell is empty, not a missing part.
		local rear = pickExact(who, gender, tier, headView, "rear-tail")
		if rear then
			addM("rear-tail", headView, M_tail, rear)
		end
	end

	-- Packed class hair is the party-slot default (0dd38c60 picture). Chosen
	-- styles use drawHairParts cells: composite at dark_brown, fill+shade+hi+outline
	-- for other colours. Pose math is unchanged; only which pictures are stamped.
	if opts.customHair ~= true then
		addM("hair", headView, M_head)
	elseif useHairLayers then
		addHairLayers("hair", M_head, "")
	else
		local hairPic = Looks.hairPartPic(hairId, headView, nil) or Looks.pic("hair", hairId, headView)
		if hairPic then
			addM("hair", headView, M_head, hairPic)
		else
			addM("hair", headView, M_head)
			if not pickExact(who, gender, tier, headView, "hair") then
				table.insert(missing, `hair {hairId ~= "" and hairId or "?"} v{headView}`)
			end
		end
	end

	-- Back views with a chosen style that has no packed back cell used to leave
	-- only the skin layer: a giant bald polygon (Studio head-06s). Fall back to
	-- the class hair / rear-tail so the silhouette still has hair.
	if back then
		local hasHair = false
		for _, L in layers do
			if string.find(L.kind, "hair", 1, true) or string.find(L.kind, "rear-tail", 1, true) or L.kind == "tail" then
				hasHair = true
				break
			end
		end
		if not hasHair then
			addM("hair", headView, M_head)
			local rear = pickExact(who, gender, tier, headView, "rear-tail")
			if rear then
				addM("rear-tail", headView, M_tail, rear)
			end
		end
	end

	-- Web drawBladeSmear / drawPowerSmear (js/07-melee.js, js/64-power.js).
	local smearFade = if showWeapon then WeaponPose.smearFade(o, shape, twoHanded) else nil
	local smearPts: { SmearPt }? = nil
	local powerLook = o.powerLook
		or WeaponPose.powerLook(o.level or 1, o.mode)
	if smearFade and smearFade > 0.02 and o.atk then
		local attack = o.atk
		local fromT = math.min(attack.t, attack.wind + attack.strike)
		local pts: { SmearPt } = {}
		local sampleO = table.clone(weaponO)
		local sampleAtk = table.clone(attack)
		sampleO.atk = sampleAtk
		local powered = powerLook >= 2
		local nSamp = if powered then (if powerLook >= 3 then 34 else 30) else 18
		local step = if powered then 0.009 * 0.75 else 0.009
		for i = nSamp, 0, -1 do
			sampleAtk.t = math.max(attack.wind, fromT - i * step)
			local sp = WeaponPose.current(sampleO, shape, twoHanded)
			local sg = WeaponPose.artGrip(sampleO, sp, motion, lift, shape, reach, o.radius, WeaponPose.artH)
			if powered then
				-- tip + hand, so stampPlan / live bands can run past the tip (cutReach).
				table.insert(pts, { ex = sg.tx, ey = sg.ty, ix = sg.x, iy = sg.y })
			else
				local depth = 0.04 + 0.55 * (1 - i / nSamp)
				table.insert(pts, {
					ex = sg.tx,
					ey = sg.ty,
					ix = sg.tx + (sg.x - sg.tx) * depth,
					iy = sg.ty + (sg.y - sg.ty) * depth,
				})
			end
		end
		smearPts = pts
		local function at(p: SmearPt, k: number): (number, number)
			return p.ex + (p.ix - p.ex) * k, p.ey + (p.iy - p.ey) * k
		end
		local function addStrip(ax: number, ay: number, bx: number, by: number, thick: number, alpha: number, tint: { number })
			local dx, dy = bx - ax, by - ay
			local len = math.sqrt(dx * dx + dy * dy)
			if len <= 1 or thick <= 0.4 then
				return
			end
			z += 1
			table.insert(layers, {
				kind = "smear",
				pic = "",
				px = (ax + bx) * 0.5,
				py = (ay + by) * 0.5,
				angle = math.atan2(dy, dx),
				sx = len,
				sy = thick,
				z = z * 0.08,
				alpha = alpha,
				tint = tint,
			})
		end
		if powered then
			-- js/64-power.js drawPowerSmear: bands from past the tip back along the blade.
			local look = powerLook
			local top = look >= 3
			local out = WeaponPose.cutReach(look)
			local n = #pts - 1
			local bands = if top
				then {
					{ out + 0.45, out + 1.25, { 47 / 255, 109 / 255, 156 / 255 }, 0.5 },
					{ out, 1.2, { 140 / 255, 200 / 255, 238 / 255 }, 0.6 },
					{ out, 0.72, { 223 / 255, 242 / 255, 255 / 255 }, 0.85 },
					{ out, 0.34, { 1, 1, 1 }, 1 },
				}
				else {
					{ out, out + 0.7, { 125 / 255, 180 / 255, 216 / 255 }, 0.5 },
					{ out, 0.6, { 211 / 255, 233 / 255, 246 / 255 }, 0.8 },
					{ out, 0.24, { 1, 1, 1 }, 1 },
				}
			for _, band in bands do
				local fromB, depthB, tint, a0 = band[1], band[2], band[3], band[4]
				for i = 2, #pts do
					local u0 = 1 - (i - 2) / n
					local u1 = 1 - (i - 1) / n
					local ox0, oy0 = at(pts[i - 1], -fromB * u0)
					local ox1, oy1 = at(pts[i], -fromB * u1)
					local ix0, iy0 = at(pts[i - 1], (depthB - fromB) * u0)
					local ix1, iy1 = at(pts[i], (depthB - fromB) * u1)
					local thick = (math.sqrt((ox0 - ix0) ^ 2 + (oy0 - iy0) ^ 2) + math.sqrt((ox1 - ix1) ^ 2 + (oy1 - iy1) ^ 2))
						* 0.5
					addStrip(ox0, oy0, ox1, oy1, math.max(2, thick), a0 * smearFade, tint)
				end
			end
			local glowR = if top then 58 else 30 + 14 * (look - 2)
			local gx, gy = at(pts[#pts], -out)
			z += 1
			table.insert(layers, {
				kind = "smear",
				pic = "",
				px = gx,
				py = gy,
				angle = 0,
				sx = glowR * 2,
				sy = glowR * 2,
				z = z * 0.08,
				alpha = (if top then 0.55 else 0.4) * smearFade,
				tint = { 169 / 255, 220 / 255, 1 }, -- GLOW_STEEL #a9dcff
			})
		else
			for i = 4, #pts, 3 do
				local a, b = pts[i - 3], pts[i]
				local mx = (a.ex + b.ex + a.ix + b.ix) * 0.25
				local my = (a.ey + b.ey + a.iy + b.iy) * 0.25
				local dx, dy = b.ex - a.ex, b.ey - a.ey
				local len = math.sqrt(dx * dx + dy * dy)
				local thick = (math.sqrt((a.ex - a.ix) ^ 2 + (a.ey - a.iy) ^ 2) + math.sqrt((b.ex - b.ix) ^ 2 + (b.ey - b.iy) ^ 2))
					* 0.5
				if len > 1 and thick > 0.5 then
					z += 1
					table.insert(layers, {
						kind = "smear",
						pic = "",
						px = mx,
						py = my,
						angle = math.atan2(dy, dx),
						sx = len,
						sy = thick,
						z = z * 0.08,
						alpha = 0.42 * smearFade,
						tint = { 0.85, 0.867, 0.878 }, -- #d9dde0
					})
				end
			end
			for i = 4, #pts, 3 do
				local a, b = pts[i - 3], pts[i]
				local dx, dy = b.ex - a.ex, b.ey - a.ey
				local len = math.sqrt(dx * dx + dy * dy)
				if len > 1 then
					z += 1
					table.insert(layers, {
						kind = "smear",
						pic = "",
						px = (a.ex + b.ex) * 0.5,
						py = (a.ey + b.ey) * 0.5,
						angle = math.atan2(dy, dx),
						sx = len,
						sy = 1.2,
						z = z * 0.08,
						alpha = 0.85 * smearFade,
						tint = { 1, 1, 1 },
					})
				end
			end
		end
	end

	-- Web drawBlade: weapon, then Dolls.hand on the grip (bow 0.09), then the other glove.
	if showStow and not bodyBack then
		addStow()
	end
	if showWeapon and not weaponBack then
		addWeapon("weapon")
	end
	local handPic = pickExact(who, gender, tier, bodyView, "hand")
	local function addHand(kind: string, hx: number, hy: number, side: number)
		local M_hand = if side < 0
			then Affine.mul(Affine.t(hx, hy), Affine.mul(Affine.s(-1, 1), Affine.t(-64, -96)))
			else Affine.t(hx - 64, hy - 96)
		addM(kind, bodyView, M_hand, handPic)
	end
	local hand1X: number? = nil
	local hand1Y: number? = nil
	local hand2X: number? = nil
	local hand2Y: number? = nil
	if hpFrac > 0 then
		if menuPose then
			-- Web menu / creator: characterCanvas armed=false, fists on hips.
			addHand("hand", 80, 142, 1)
			addHand("hand-2", 48, 142, -1)
			hand1X, hand1Y = 80, 142
			hand2X, hand2Y = 48, 142
		else
			local hx, hy = WeaponPose.primaryHand(grip, shape)
			local skipMail = o.atk and o.atk.hiltGrip and o.atk.t >= o.atk.wind * 0.2
			if not skipMail then
				addHand("hand", hx, hy, 1)
			end
			hand1X, hand1Y = hx, hy
			if skipMail then
				-- Web drawKnightHiltGrip: bare skin on the hilt, no mailed gauntlets.
			elseif twoHanded then
				local sx, sy = WeaponPose.supportHand(grip, shape, o)
				addHand("hand-2", sx, sy, -1)
				hand2X, hand2Y = sx, sy
			elseif o.atk and o.atk.knightRip and (o.atk.t - o.atk.wind) / math.max(1e-4, o.atk.strike) < 0.92 then
				-- Web drawBlade: second glove on the hilt at knightRip.grip2 until late in the thrust.
				local g2 = o.atk.knightRip.grip2 or 0.12
				local sx, sy = WeaponPose.along(grip, g2)
				addHand("hand-2", sx, sy, -1)
				hand2X, hand2Y = sx, sy
			else
				local fx, fy = WeaponPose.freeHand(weaponO, motion, lift, WeaponPose.artH, -1)
				addHand("hand-2", fx, fy, -1)
				hand2X, hand2Y = fx, fy
			end
		end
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
		gripX = grip.x,
		gripY = grip.y,
		tipX = grip.tx,
		tipY = grip.ty,
		hand1X = hand1X,
		hand1Y = hand1Y,
		hand2X = hand2X,
		hand2Y = hand2Y,
		span = grip.span,
		ang = grip.ang,
		smearFade = smearFade,
		smear = smearPts,
		powerLook = powerLook,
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
	if plan.gripX ~= nil then
		table.insert(
			lines,
			`grip\t{plan.gripX}\t{plan.gripY}\t{plan.tipX}\t{plan.tipY}\t{plan.hand2X or ""}\t{plan.hand2Y or ""}\t{plan.span or ""}\t{plan.ang or ""}\t{plan.hand1X or ""}\t{plan.hand1Y or ""}`
		)
	end
	if plan.powerLook then
		table.insert(lines, `powerLook\t{plan.powerLook}`)
	end
	if plan.smear and plan.smearFade then
		local bits = { `smear\t{plan.smearFade}` }
		for _, p in plan.smear do
			table.insert(bits, `{p.ex}\t{p.ey}\t{p.ix}\t{p.iy}`)
		end
		table.insert(lines, table.concat(bits, "\t"))
	end
	for _, m in plan.missing do
		table.insert(lines, `missing\t{m}`)
	end
	for _, layer in plan.layers do
		local tint = ""
		if layer.tint then
			tint = `{layer.tint[1]},{layer.tint[2]},{layer.tint[3]}`
		end
		table.insert(
			lines,
			`layer\t{layer.kind}\t{layer.pic}\t{layer.px}\t{layer.py}\t{layer.angle}\t{layer.sx}\t{layer.sy}\t{layer.z}\t{layer.ox or ""}\t{layer.oy or ""}\t{layer.alpha or ""}\t{tint}`
		)
	end
	return table.concat(lines, "\n")
end

return Doll
