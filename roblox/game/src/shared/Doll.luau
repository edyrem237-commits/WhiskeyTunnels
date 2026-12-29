--!strict
-- Layer list for a party doll. Pictures are packed by tools/roblox-doll.js as doll_*.
-- Transforms match js/24-characters.js drawBody: legs, then torso lift/lean, then head.
local Atlas = require("./data/Atlas")
local Clothes = require("./Clothes")
local DollPose = require("./DollPose")
local Looks = require("./Looks")
local Pose = require("./Pose")

local Doll = {}

-- Painter order (first = furthest). Matches drawBody, then rest-pose weapon on top unless the view is from behind.
Doll.kinds = { "leg-1", "leg1", "tail", "coat", "mantle", "skin", "hair", "rear-tail", "hand", "weapon" }

export type Layer = {
	kind: string,
	pic: string,
	-- Art-space pivot the panel origin sits on (character 128x192, feet at 64,192).
	px: number,
	py: number,
	angle: number, -- radians, rotateFrom around (px, py)
	sx: number,
	sy: number,
	z: number, -- extra nudge toward the camera, larger in front
}

export type Plan = {
	layers: { Layer },
	bodyView: number,
	headView: number,
	motion: DollPose.Motion,
	lift: number,
	blink: boolean,
	count: number,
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
	-- Any gameplay view packed means the set was filmed.
	return Doll.has(className, feminine, tier, 2, subclass)
end

local function pick(who: string, gender: string, tier: number, view: number, kind: string): string?
	local t = math.clamp(math.floor(tier), 1, 5)
	local names = {
		picName(who, gender, t, view, kind),
		picName(who, gender, 1, view, kind),
		picName(who, gender, t, 2, kind),
		picName(who, gender, 1, 2, kind),
	}
	for _, n in names do
		if Atlas.pics[n] then
			return n
		end
	end
	return nil
end

-- Art-pixel layers. World placement is DollDraw / the film tool.
function Doll.plan(o: DollPose.PoseIn, state: DollPose.ViewState, opts: {
	className: string?,
	subclass: string?,
	feminine: boolean?,
	tier: number?,
	bodyScale: number?,
	headScale: number?,
	customHair: boolean?,
}): Plan
	local who = Doll.who(opts.className, opts.subclass)
	local gender = Doll.genderTag(opts.feminine == true)
	local tier = opts.tier or 1
	local bodyScale = opts.bodyScale or 1
	local headMul = opts.headScale or 1.15
	local time = o.clock
	local bodyView = DollPose.prepare(o.face, state, time, { ai = false, party = true, atk = o.atk ~= nil })
	local motion = DollPose.motion(o, state)
	local target = o.face -- companions have no mouse; gaze = face
	local delta = math.atan2(math.sin(target - o.face), math.cos(target - o.face))
	local a = o.face + DollPose.clamp(delta, -DollPose.step, DollPose.step)
	local headView = DollPose.steadyView(a, state, "head", { time = time })
	state.head = headView
	local back = DollPose.backView(headView)
	local lift = DollPose.liftPx(time, o.partyIndex or 0, o.winded)
	local crouch = o.crouch or 0
	local sx = DollPose.viewCos(bodyView)
	local w = DollPose.bodyW(bodyView)
	local blink = DollPose.blinkClosed(time, o.partyIndex or 0)
	local layers: { Layer } = {}
	local z = 0
	local function add(kind: string, view: number, px: number, py: number, angle: number, sx0: number, sy0: number)
		local pic = pick(who, gender, tier, view, kind)
		if not pic then
			return
		end
		z += 1
		table.insert(layers, {
			kind = kind,
			pic = pic,
			px = px,
			py = py,
			angle = angle,
			sx = sx0,
			sy = sy0,
			z = z * 0.012,
		})
	end

	local torsoY = lift + crouch * DollPose.crouchDrop
	local lean = motion.lean
	-- Closest weapon method: rest-pose blade, rotate around the torso pivot (no reach stretch, no smear).
	local weaponA = lean
	if o.atk then
		local age = o.atk.t
		local u = DollPose.clamp(age / math.max(0.01, o.atk.wind + o.atk.strike + o.atk.rec), 0, 1)
		weaponA += (u - 0.5) * 1.6
	end
	local function addWeapon()
		add("weapon", bodyView, 64, 135 + torsoY, weaponA, bodyScale, bodyScale)
	end

	-- From behind, the blade sits under the coat (web drawWeapon pass 'back').
	if back then
		addWeapon()
	end

	-- Legs: before torso lift. rotateFrom(legX, 148+legY, swing*0.2), translate(legX-64, legY).
	for _, sign in { -1, 1 } do
		local swing = motion.step * sign
		local legX = 64 + sign * w * (0.26 + crouch * 0.1 + (o.guardT or 0) * 0.2) + swing * (7 + math.abs(sx) * 5)
		local legY = -math.max(0, swing * 12)
		local kind = if sign < 0 then "leg-1" else "leg1"
		add(kind, bodyView, legX, 148 + legY, swing * 0.2, 1, 1)
	end

	-- Torso pivot after lift + crouch drop, then lean around (64, 135).
	add("coat", bodyView, 64, 135 + torsoY, lean, bodyScale, bodyScale)
	if not back then
		add("tail", headView, 64, 32 + torsoY, motion.follow, headMul, headMul)
	end
	add("mantle", bodyView, 64, 85 + torsoY, motion.follow, bodyScale, bodyScale)

	local profile = headView == 0 or headView == 4
	local profileW = if profile then 0.8 else 1
	local headScale = headMul / bodyScale
	add("skin", headView, 64, 84 + torsoY, motion.head, headScale * profileW * bodyScale, headScale * bodyScale)
	if opts.customHair ~= true then
		add("hair", headView, 64, 84 + torsoY, motion.head, headScale * profileW * bodyScale, headScale * bodyScale)
	end
	if back then
		add("rear-tail", headView, 64, 32 + torsoY, motion.follow, headMul, headMul)
	end
	add("hand", bodyView, 64, 96 + torsoY, lean, 1, 1)
	if not back then
		addWeapon()
	end

	return {
		layers = layers,
		bodyView = bodyView,
		headView = headView,
		motion = motion,
		lift = lift,
		blink = blink,
		count = #layers,
	}
end

-- How many Image/Part instances a party of `n` needs (pooled, never per frame).
function Doll.instanceBudget(partyN: number): number
	-- kinds + film fallback panel that stays hidden
	return partyN * (#Doll.kinds + 1)
end

function Doll.pic(who: string, gender: string, tier: number, view: number, kind: string): string?
	return pick(who, gender, tier, view, kind)
end

-- Packed cells for tests / size.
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

-- Keep Pose.party as the fallback name when no doll cell exists.
function Doll.fallbackName(s: Pose.Party): string
	return Pose.party(s)
end

return Doll
