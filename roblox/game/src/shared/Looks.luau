--!strict
-- Appearance: gender, hair, face, beard as layered atlas pics (js/49-looks.js, js/19-*.js, js/24-clothes.js feminine()).
local Atlas = require("./data/Atlas")
local Pose = require("./Pose")
local MenuStats = require("./MenuStats")

local Looks = {}

Looks.hairDefault = { Male = "m_spiky", Female = "f_twintails" }
-- js/19-hair.js HAIR_DEFAULTS, indexed by party slot (not by class).
Looks.hairBySlot = {
	Male = { "m_spiky", "m_swept", "m_slick", "m_curtain", "m_ponytail" },
	Female = { "f_twintails", "f_long", "f_ponytail", "f_bob", "f_braid" },
}
-- Default party is knight, mage, cleric, barbarian (MenuCopy.defaultParty). Extra classes cycle the same lists.
Looks.classSlot = {
	knight = 0,
	mage = 1,
	cleric = 2,
	barbarian = 3,
	ranger = 4,
	engineer = 0,
	bard = 1,
	carpenter = 2,
}
Looks.mouthDefault = { Male = "m_default", Female = "f_default" }
Looks.eyesDefault = { Male = "m_default", Female = "f_default" }

export type Look = {
	gender: string,
	hair: string,
	hairColor: string?,
	eyes: string?,
	eyeColor: string?,
	mouth: string?,
	beard: string?,
	mustache: string?,
	brows: string?,
	blemish: string?,
	faceAcc: string?,
}

function Looks.defaultHair(gender: string?, index: number?): string
	local g = gender or "Male"
	local list = Looks.hairBySlot[g] or Looks.hairBySlot.Male
	local i = math.max(0, math.floor(index or 0))
	return list[(i % #list) + 1]
end

function Looks.blank(gender: string?, index: number?): Look
	local g = gender or "Male"
	return {
		gender = g,
		hair = Looks.defaultHair(g, index),
		eyes = Looks.eyesDefault[g],
		mouth = Looks.mouthDefault[g],
		beard = "none",
		mustache = "none",
		brows = "default",
		blemish = "none",
		faceAcc = "none",
	}
end

function Looks.feminine(o: Look): boolean
	return o.gender == "Female" or (o.gender ~= "Male" and string.sub(o.hair or "", 1, 2) == "f_")
end

local function listed(prefix: string): { string }
	local ids, had = {}, {}
	for name in Atlas.pics do
		-- Only the south cell: `hair_f_bob_2` is a facing, not a second style.
		-- Head-space looks are often packed as even dirs (`_2`) without `_0`.
		local id = string.match(name, `^{prefix}(.+)_0$`) or string.match(name, `^{prefix}(.+)_2$`)
		if id and not had[id] then
			had[id] = true
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	return ids
end

local function listedKind(kind: string): { string }
	local ids = listed("doll_look_" .. kind .. "_")
	if #ids == 0 then
		ids = listed(kind .. "_")
	end
	return ids
end

function Looks.hairs(): { string }
	local ids = listedKind("hair")
	if #ids == 0 then
		return { "m_spiky", "f_twintails" }
	end
	return ids
end

function Looks.beards(): { string }
	local ids = listedKind("beard")
	if not table.find(ids, "none") then
		table.insert(ids, 1, "none")
	end
	return ids
end

function Looks.eyes(): { string }
	local ids = listedKind("eyes")
	for _, id in { "m_default", "f_default" } do
		if not table.find(ids, id) then
			table.insert(ids, 1, id)
		end
	end
	return ids
end

function Looks.mouths(): { string }
	local ids = listedKind("mouth")
	for _, id in { "m_default", "f_default" } do
		if not table.find(ids, id) then
			table.insert(ids, 1, id)
		end
	end
	return ids
end

-- Web LOOK_TABS. Packed look tiles exist for hair/eyes/mouth/beard; these lists still drive the menu.
function Looks.brows(): { string }
	return (MenuStats :: any).brows or { "default" }
end

function Looks.mustaches(): { string }
	return (MenuStats :: any).mustache or { "none" }
end

function Looks.marks(): { string }
	return (MenuStats :: any).marks or { "none" }
end

function Looks.extras(): { string }
	return (MenuStats :: any).extras or { "none" }
end

function Looks.bodyPrefix(className: string?, feminine: boolean, _body: string?): string
	local p = Pose.prefix(className)
	if feminine then
		local f = "f" .. p
		if Pose.has(f .. "idle_0") or Pose.has(f .. "idle_2") then
			return f
		end
	end
	return p
end

-- Idle films bake gender default hair (m_spiky / f_twintails). Doll cells bake the
-- party-slot default for that class. Overlay only when the player picked another style.
function Looks.hairOnFilm(look: Look, className: string?): boolean
	if look.hair == nil or look.hair == "" then
		return true
	end
	if className and className ~= "" then
		local slot = Looks.classSlot[className]
		if slot == nil then
			slot = 0
		end
		return look.hair == Looks.defaultHair(look.gender, slot)
	end
	local def = Looks.hairDefault[look.gender] or "m_spiky"
	return look.hair == def
end

-- js/19-face.js eyeColorOf: knight #6099c0, female #c96f8f, other male #68a796.
function Looks.eyeColorTag(look: Look, className: string?): string
	local c = look.eyeColor
	if type(c) == "string" and c ~= "" and c ~= "default" then
		return c
	end
	if className == "knight" then
		return "knight"
	end
	if Looks.feminine(look) then
		return "fem"
	end
	return "male"
end

function Looks.idlePic(art: string, dir: number): string
	local d = dir // 1 % 8
	local names = {
		`{art}idle_{d}`,
		`{art}idle_{d - d % 2}`,
		`{art}idle_0`,
		"idle_0",
	}
	for _, name in names do
		if Atlas.pics[name] then
			return name
		end
	end
	return "idle_0"
end

-- Pixels the current body pose lifts or drops the head vs idle. Hair overlays were filmed on idle.
function Looks.poseLiftPx(poseName: string, idleName: string): number
	local pose = Atlas.pics[poseName]
	local idle = Atlas.pics[idleName]
	if not pose or not idle then
		return 0
	end
	return (pose[7] - idle[7]) :: number
end

-- World Y the hair/face layers move when the body pose is not idle (crouch, slide, land).
function Looks.poseLiftStuds(poseName: string, idleName: string, tile: number): number
	local pose = Atlas.pics[poseName]
	local px = Looks.poseLiftPx(poseName, idleName)
	local spp = tile * math.sqrt(2) / 88
	local k = if pose then (pose[8] :: number) else 2
	return px * spp / k
end

-- Head-space overlays packed by tools/roblox-doll.js (origin 64,84), then idle-film cells.
function Looks.lookPic(kind: string, id: string, dir: number): string?
	if id == "" or id == "none" then
		return nil
	end
	local d = dir // 1 % 8
	for _, name in { `doll_look_{kind}_{id}_{d}`, `doll_look_{kind}_{id}_{d - d % 2}` } do
		if Atlas.pics[name] then
			return name
		end
	end
	return Looks.pic(kind, id, dir)
end

function Looks.pic(kind: string, id: string, dir: number): string?
	if id == "" or id == "none" then
		return nil
	end
	local d = dir // 1 % 8
	local names = {
		`{kind}_{id}_{d}`,
		`{kind}_{id}_{d - d % 2}`,
		`{kind}_{id}_0`,
	}
	if kind == "armor" then
		table.insert(names, `armor_{d}`)
		table.insert(names, `armor_{d - d % 2}`)
	end
	for _, name in names do
		if Pose.has(name) then
			return name
		end
	end
	return nil
end

function Looks.encode(o: Look): string
	return table.concat({
		o.gender,
		o.hair or "",
		o.eyes or "",
		o.mouth or "",
		o.beard or "none",
		o.mustache or "none",
		o.brows or "default",
		o.blemish or "none",
		o.faceAcc or "none",
	}, ",")
end

function Looks.decode(s: string?): Look
	if type(s) ~= "string" or s == "" then
		return Looks.blank("Male")
	end
	local p = string.split(s, ",")
	local g = p[1] or "Male"
	local look = Looks.blank(g)
	look.hair = if p[2] and p[2] ~= "" then p[2] else look.hair
	look.eyes = if p[3] and p[3] ~= "" then p[3] else look.eyes
	look.mouth = if p[4] and p[4] ~= "" then p[4] else look.mouth
	look.beard = p[5] or "none"
	look.mustache = p[6] or "none"
	look.brows = p[7] or "default"
	look.blemish = p[8] or "none"
	look.faceAcc = p[9] or "none"
	return look
end

function Looks.cycle(list: { string }, cur: string?, dir: number): string
	if #list == 0 then
		return cur or ""
	end
	local at = 1
	for i, id in list do
		if id == cur then
			at = i
			break
		end
	end
	return list[(at - 1 + dir) % #list + 1]
end

return Looks
