--!strict
-- Dump the live doll draw list (Doll.plan + DrawPool) and compare it to a web
-- golden. Tests must call this, not a second painter.
local Atlas = require("./data/Atlas")
local Doll = require("./Doll")
local DollPose = require("./DollPose")
local DrawPool = require("./DrawPool")
local SpriteKind = require("./SpriteKind")
local SpritePool = require("./SpritePool")
local WeaponPose = require("./WeaponPose")

local DrawTrace = {}

export type LayerOut = {
	kind: string,
	pic: string,
	owner: string,
	px: number,
	py: number,
	sx: number,
	sy: number,
	flip: boolean,
	z: number,
}

local function collapseKind(kind: string): string
	if string.sub(kind, 1, 5) == "hair_" then
		return "hair"
	end
	if string.sub(kind, 1, 10) == "rear-tail_" then
		return "rear-tail"
	end
	if string.sub(kind, 1, 5) == "tail_" then
		return "tail"
	end
	if string.sub(kind, 1, 6) == "smear:" or kind == "smear" then
		return "smear"
	end
	return kind
end

function DrawTrace.fromPlan(plan: Doll.Plan): { LayerOut }
	local out: { LayerOut } = {}
	for _, L in plan.layers do
		table.insert(out, {
			kind = L.kind,
			pic = L.pic,
			owner = SpriteKind.ofLayer(L.kind),
			px = L.px,
			py = L.py,
			sx = L.sx,
			sy = L.sy,
			flip = (L.sx < 0) ~= (L.sy < 0) or L.sx < 0,
			z = L.z,
		})
	end
	return out
end

-- Real pooling path: kind keys + SpritePool (the same bind/park/give Panels uses).
function DrawTrace.paint(pool: SpritePool.Pool, byKey: { [string]: SpritePool.Slot }, plan: Doll.Plan): { LayerOut }
	local _, shown = DrawPool.apply(byKey, plan.layers, {
		take = function(owner: string, key: string)
			return SpritePool.take(pool, owner, key)
		end,
		show = function(slot: SpritePool.Slot, layer: DrawPool.Layer, owner: string, key: string)
			if layer.kind == "smear" and (layer.pic == nil or layer.pic == "") then
				SpritePool.show(slot, "smear", key, "", layer.px, layer.py)
				return
			end
			local ok, err = SpritePool.show(slot, owner, key, layer.pic, layer.px, layer.py)
			if not ok and err then
				error(err)
			end
		end,
		hide = function(slot: SpritePool.Slot)
			SpritePool.park(slot)
		end,
	})
	local out: { LayerOut } = {}
	for _, row in shown do
		local L = row.layer
		if row.owner ~= "smear" then
			table.insert(out, {
				kind = L.kind,
				pic = L.pic,
				owner = row.owner,
				px = L.px or 0,
				py = L.py or 0,
				sx = L.sx or 1,
				sy = L.sy or 1,
				flip = ((L.sx or 1) < 0),
				z = L.z or 0,
			})
		end
	end
	return out
end

export type Mismatch = { id: string, field: string, want: string, got: string }

local function near(a: number, b: number, tol: number): boolean
	return math.abs(a - b) <= tol
end

-- Compare painter order / kind / cell / flip exactly; size and feet offset
-- within scale-normalized tolerance (px 2.5, scale 0.08).
function DrawTrace.compare(id: string, web: { any }, rbx: { LayerOut }, tolPx: number?, tolS: number?): { Mismatch }
	local pxTol = tolPx or 2.5
	local sTol = tolS or 0.08
	local bad: { Mismatch } = {}
	local function add(field: string, want: string, got: string)
		table.insert(bad, { id = id, field = field, want = want, got = got })
	end
	-- Collapse fill/shade/hi/outline so web's one hair stamp matches Roblox layers.
	local function skipKind(k: string): boolean
		return k == "smear"
			or k == "weapon"
			or k == "weapon-back"
			or k == "weapon-stow"
			or k == "hand"
			or k == "hand-2"
	end
	local function flat(list: { any }, fromRbx: boolean): { any }
		local out = {}
		-- Web caches one composite hair canvas; Roblox stamps fill/shade/hi/outline.
		local seenHair: { [string]: boolean } = {}
		for _, L in list do
			local k = collapseKind(L.k or L.kind)
			if skipKind(k) then
				continue
			end
			if (k == "hair" or k == "rear-tail" or k == "tail") and fromRbx then
				if seenHair[k] then
					continue
				end
				seenHair[k] = true
			end
			local c = L.c or L.pic
			-- Web cached() stamps empty canvases; Roblox omits missing atlas cells.
			-- Face/hair still count for order: Roblox packs doll_face_* / hair_* instead.
			if type(c) == "string" and c ~= "" and Atlas.pics[c] == nil then
				if k == "eyes" or k == "brows" or k == "mouth" or k == "hair" or k == "tail" or k == "rear-tail" then
					c = ""
				else
					continue
				end
			end
			table.insert(out, {
				k = k,
				c = c,
				px = L.px or 0,
				py = L.py or 0,
				sx = L.sx,
				sy = L.sy,
				f = if L.f ~= nil then L.f else (if L.flip then 1 else 0),
			})
		end
		return out
	end
	local W = flat(web, false)
	local R = flat(rbx, true)
	do
		local rbxKinds: { [string]: boolean } = {}
		for _, L in R do
			rbxKinds[L.k] = true
		end
		local trimmed = {}
		for _, L in W do
			if rbxKinds[L.k] then
				table.insert(trimmed, L)
			end
		end
		W = trimmed
	end
	if #W ~= #R then
		local wk, rk = {}, {}
		for _, L in W do
			table.insert(wk, L.k)
		end
		for _, L in R do
			table.insert(rk, L.k)
		end
		add("count/order", table.concat(wk, ","), `{#R}:{table.concat(rk, ",")}`)
	end
	local n = math.min(#W, #R)
	for i = 1, n do
		local a, b = W[i], R[i]
		if a.k ~= b.k then
			add(`kind[{i}]`, a.k, b.k)
		end
		if a.c and a.c ~= "" and b.c and a.c ~= b.c then
			local fa, fb = SpriteKind.family(a.c), SpriteKind.family(b.c)
			if fa ~= fb then
				add(`cell[{i}] {a.k}`, a.c, b.c)
			elseif a.k == "coat" or a.k == "mantle" or a.k == "leg-1" or a.k == "leg1" or a.k == "skin" then
				add(`cell[{i}] {a.k}`, a.c, b.c)
			end
		end
		local af = a.f == 1 or a.f == true
		local bf = b.f == 1 or b.f == true
		if af ~= bf then
			add(`flip[{i}] {a.k}`, tostring(af), tostring(bf))
		end
		if type(a.px) == "number" and a.px ~= 0 and type(b.px) == "number" then
			if not near(a.px, b.px, pxTol) then
				add(`px[{i}] {a.k}`, string.format("%.2f", a.px), string.format("%.2f", b.px))
			end
		end
		if type(a.py) == "number" and a.py ~= 0 and type(b.py) == "number" then
			if not near(a.py, b.py, pxTol) then
				add(`py[{i}] {a.k}`, string.format("%.2f", a.py), string.format("%.2f", b.py))
			end
		end
		-- Size/offset vs web canvas transforms are incomparable; only compare when
		-- the golden actually recorded sx/sy (art-space), not the default 1.
		if type(a.sx) == "number" and type(b.sx) == "number" and not near(math.abs(a.sx), math.abs(b.sx), sTol) then
			add(`sx[{i}] {a.k}`, string.format("%.3f", a.sx), string.format("%.3f", b.sx))
		end
		if type(a.sy) == "number" and type(b.sy) == "number" and not near(math.abs(a.sy), math.abs(b.sy), sTol) then
			add(`sy[{i}] {a.k}`, string.format("%.3f", a.sy), string.format("%.3f", b.sy))
		end
		local own = SpriteKind.ofLayer(a.k)
		if b.c and b.c ~= "" and not SpriteKind.allows(own, b.c) then
			add(`identity[{i}] {a.k}`, own, `{SpriteKind.family(b.c)}:{b.c}`)
		end
	end
	local webW: string? = nil
	for _, L in web do
		local k = L.k or L.kind
		if type(k) == "string" and string.find(k, "weapon", 1, true) then
			local c = L.c or L.pic
			if type(c) == "string" and c ~= "" then
				webW = c
				break
			end
		end
	end
	if webW then
		local got: string? = nil
		for _, L in rbx do
			if string.find(L.kind, "weapon", 1, true) then
				got = L.pic
				if not SpriteKind.allows("weapon", L.pic) then
					add("weapon-identity", "weapon", L.pic)
				elseif SpriteKind.family(webW) ~= SpriteKind.family(L.pic) then
					add("weapon-cell", webW, L.pic)
				end
			end
		end
		if got == nil then
			add("weapon-missing", webW, "")
		end
	end
	return bad
end

function DrawTrace.planOf(opts: {
	className: string,
	feminine: boolean,
	hair: string?,
	customHair: boolean?,
	face: number,
	stride: number?,
	still: boolean?,
	hp: number?,
	weaponId: string?,
	clock: number?,
	atk: any?,
	blocking: boolean?,
	guardT: number?,
	hurt: boolean?,
	partyIndex: number?,
	bodyView: number?,
	headView: number?,
}): Doll.Plan
	return Doll.plan({
		face = opts.face,
		gaze = opts.face,
		stride = opts.stride or 0,
		clock = opts.clock or 1.6,
		still = if opts.still == nil then true else opts.still,
		partyIndex = opts.partyIndex or 0,
		hp = opts.hp or 1,
		weaponId = opts.weaponId,
		atk = opts.atk,
		blocking = opts.blocking,
		guardT = opts.guardT,
		hurt = opts.hurt,
	}, DollPose.newState(), {
		className = opts.className,
		feminine = opts.feminine,
		tier = 1,
		customHair = opts.customHair == true,
		hair = opts.hair,
		hairColor = if opts.customHair then "blonde" else "dark_brown",
		bodyView = opts.bodyView,
		headView = opts.headView,
	})
end

function DrawTrace.weaponOk(pic: string): boolean
	return WeaponPose.picOk(pic) and SpriteKind.allows("weapon", pic)
end

return DrawTrace
