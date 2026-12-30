--!strict
-- Crop idle portraits for the menu proof renderer. luau --codegen menu-dolls.luau
local Atlas = require("./src/shared/data/Atlas")
local Pixels = require("./src/shared/Pixels")

local sheets: { [number]: Pixels.Sheet } = {}
local pixels: { [number]: buffer } = {}

local function sheetOf(n: number): (Pixels.Sheet, buffer)
	if not sheets[n] then
		local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
		local px = Pixels.unpack(sheet, function(part: number)
			return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
		end)
		sheets[n] = sheet
		pixels[n] = px
	end
	return sheets[n], pixels[n]
end

local Doll = require("./src/shared/Doll")
local DollPose = require("./src/shared/DollPose")
local Looks = require("./src/shared/Looks")

local dumped: { [string]: boolean } = {}

local function dumpCell(name: string)
	if dumped[name] then
		return
	end
	local p = Atlas.pics[name]
	if not p then
		return
	end
	dumped[name] = true
	local sheet, px = sheetOf(p[1])
	local x0, y0, w, h = p[2], p[3], p[4], p[5]
	local ox, oy, k = p[6] or w / 2, p[7] or h, p[8] or 1
	print(`CELL {name} {w} {h} {ox} {oy} {k}`)
	local chunks = table.create(w * h)
	local i = 1
	for y = y0, y0 + h - 1 do
		for x = x0, x0 + w - 1 do
			local src = (y * sheet.width + x) * 4
			chunks[i] = string.format(
				"%02x%02x%02x%02x",
				buffer.readu8(px, src),
				buffer.readu8(px, src + 1),
				buffer.readu8(px, src + 2),
				buffer.readu8(px, src + 3)
			)
			i += 1
		end
	end
	print(table.concat(chunks))
end

local names = {
	"idle_0",
	"mage_idle_0",
	"cleric_idle_0",
	"barbarian_idle_0",
	"ranger_idle_0",
	"engineer_idle_0",
	"bard_idle_0",
	"fidle_0",
	"fmage_idle_0",
	"fcleric_idle_0",
	"fbarbarian_idle_0",
	"franger_idle_0",
	"fengineer_idle_0",
	"fbard_idle_0",
}

for _, name in names do
	if Atlas.pics[name] then
		dumpCell(name)
		-- Keep DOLL alias so older proof code can paste idle crops.
		local p = Atlas.pics[name]
		print(`DOLL {name} {p[4]} {p[5]}`)
		print("CELLREF " .. name)
	end
end

-- South cells (faceDir 2) for the creator grid. Cap hair so the dump stays small.
local function dumpLookKind(kind: string, ids: { string }, cap: number)
	local n = 0
	for _, id in ids do
		local pic = Looks.lookPic(kind, id, 2) or Looks.pic(kind, id, 2)
		if pic then
			dumpCell(pic)
			n += 1
			if n >= cap then
				break
			end
		end
	end
end
dumpLookKind("hair", Looks.hairs(), 80)
dumpLookKind("eyes", Looks.eyes(), 32)
dumpLookKind("mouth", Looks.mouths(), 32)
dumpLookKind("beard", Looks.beards(), 16)
local FoePose = require("./src/shared/FoePose")
for look = 0, 4 do
	for _, state in { 0, 1, 2 } do
		local name = FoePose.pic({
			look = look,
			face = math.pi * 0.5,
			state = state,
			n = 1,
			walked = 0.4,
			falling = false,
			clock = 1.6,
			still = 0,
		})
		dumpCell(name)
	end
end

-- MenuDoll.drawOne: Doll.plan with open eyes, menu pose, packed px / k.
local CLOCK = 1.6
local jobs = {
	{ name = "plan_villager", class = "knight", subclass = "knight", gender = "Male", index = 0, stride = 0 },
	{ name = "plan_knight", class = "knight", subclass = "knight", gender = "Male", index = 0, stride = 0 },
	{ name = "plan_mage", class = "mage", subclass = "mage", gender = "Female", index = 1, stride = 0 },
	{ name = "plan_cleric", class = "cleric", subclass = "cleric", gender = "Male", index = 2, stride = 0 },
	{ name = "plan_barbarian", class = "barbarian", subclass = "barbarian", gender = "Male", index = 3, stride = 0 },
	{ name = "plan_ranger", class = "ranger", subclass = "ranger", gender = "Male", index = 4, stride = 0 },
	{ name = "plan_engineer", class = "engineer", subclass = "engineer", gender = "Male", index = 0, stride = 0 },
	{ name = "plan_bard", class = "bard", subclass = "bard", gender = "Male", index = 1, stride = 0 },
	{ name = "plan_musketeer", class = "ranger", subclass = "musketeer", gender = "Female", index = 1, stride = 0.55 },
	{ name = "plan_glyph_engineer", class = "engineer", subclass = "glyph_engineer", gender = "Female", index = 3, stride = 0.55 },
	{ name = "plan_attract_1", class = "knight", subclass = "knight", gender = "Male", index = 0, stride = 0.55 },
	{ name = "plan_attract_2", class = "ranger", subclass = "musketeer", gender = "Female", index = 1, stride = 0.55 },
	{ name = "plan_attract_3", class = "cleric", subclass = "cleric", gender = "Male", index = 2, stride = 0.55 },
	{ name = "plan_attract_4", class = "engineer", subclass = "glyph_engineer", gender = "Female", index = 3, stride = 0.55 },
}

for _, job in jobs do
	local look = Looks.blank(job.gender, job.index)
	local view = DollPose.newState()
	local menu = job.stride <= 0.02
	local plan = Doll.plan({
		-- Same Doll.plan as in-match showDoll. Menu only changes face/pose/scale.
		face = if menu then math.pi / 4 else math.pi * 0.5,
		stride = job.stride,
		clock = CLOCK,
		partyIndex = job.index,
		still = job.stride <= 0.02,
		menuPose = menu,
		weaponId = if menu then "none" else nil,
	}, view, {
		className = job.class,
		subclass = job.subclass,
		feminine = Looks.feminine(look),
		tier = 1,
		customHair = not Looks.hairOnFilm(look, job.class),
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, job.index),
		eyes = look.eyes,
		mouth = look.mouth,
		beard = look.beard,
	})
	print(`PLAN {job.name}`)
	print(Doll.dump(plan))
	print("END")
	for _, L in plan.layers do
		dumpCell(L.pic)
	end
end

-- In-match idle knight (DollDraw.body face π/2, hairOnFilm). Compare to 0dd38c60.
do
	local look = Looks.blank("Male", 0)
	local plan = Doll.plan({
		face = math.pi * 0.5,
		stride = 0,
		clock = CLOCK,
		partyIndex = 0,
		still = true,
	}, DollPose.newState(), {
		className = "knight",
		subclass = "knight",
		feminine = false,
		tier = 1,
		customHair = not Looks.hairOnFilm(look, "knight"),
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, 0),
		eyes = look.eyes,
		mouth = look.mouth,
		beard = look.beard,
	})
	print("PLAN plan_match_knight")
	print(Doll.dump(plan))
	print("END")
	for _, L in plan.layers do
		dumpCell(L.pic)
	end
end

-- Creator look-grid: one bust plan per visible hair (web display names, live Doll.plan).
-- Proof 12-style close-up needs these ids first so dump_dolls always has them.
local hairs = {
	"m_spiky",
	"m_swept",
	"m_slick",
	"m_curtain",
	"m_ponytail",
	"m_crest",
	"m_quiff",
	"m_brush_up",
	"m_heavy_part",
	"m_top_knot",
	"m_raven",
	"m_nape",
}
for _, id in Looks.hairs("Male") do
	if not table.find(hairs, id) then
		table.insert(hairs, id)
	end
end
for i, hairId in hairs do
	if i > 36 then
		break
	end
	local look = Looks.blank("Male", 0)
	look.hair = hairId
	local plan = Doll.plan({
		-- Web look tiles use drawSlotLook face π/4, the same 3/4 view as the portrait.
		face = math.pi / 4,
		stride = 0,
		clock = CLOCK,
		partyIndex = 0,
		still = true,
		menuPose = true,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "knight",
		subclass = "knight",
		feminine = false,
		tier = 1,
		customHair = not Looks.hairOnFilm(look, "knight"),
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, 0),
		eyes = look.eyes,
		mouth = look.mouth,
		beard = look.beard,
	})
	print(`PLAN plan_hair_{hairId}`)
	print(Doll.dump(plan))
	print("END")
	for _, L in plan.layers do
		dumpCell(L.pic)
	end
end

-- Trial styles × colours so proofs can stamp fill/shade/hi/outline.
local trial = { "m_spiky", "m_ponytail", "m_slick", "f_long", "f_bob", "f_braid" }
local trialColors = { "dark_brown", "blonde", "silver" }
for _, hairId in trial do
	for _, color in trialColors do
		local look = Looks.blank(if string.sub(hairId, 1, 2) == "f_" then "Female" else "Male", 0)
		look.hair = hairId
		look.hairColor = color
		local plan = Doll.plan({
			face = math.pi / 4,
			stride = 0,
			clock = CLOCK,
			partyIndex = 0,
			still = true,
			menuPose = true,
			weaponId = "none",
		}, DollPose.newState(), {
			className = "mage",
			subclass = "mage",
			feminine = Looks.feminine(look),
			tier = 1,
			customHair = true,
			hair = hairId,
			hairColor = color,
		})
		print(`PLAN plan_trial_{hairId}_{color}`)
		print(Doll.dump(plan))
		print("END")
		for _, L in plan.layers do
			dumpCell(L.pic)
		end
	end
end
-- 3 styles × 6 colours for the colour-grid proof (same Doll.plan as the match).
local colorGrid = { "m_spiky", "m_swept", "m_ponytail" }
local sixColors = { "dark_brown", "blonde", "black", "auburn", "silver", "ginger" }
for _, hairId in colorGrid do
	for _, color in sixColors do
		if color ~= "dark_brown" and color ~= "blonde" and color ~= "silver" or hairId == "m_swept" then
			local look = Looks.blank("Male", 0)
			look.hair = hairId
			look.hairColor = color
			local plan = Doll.plan({
				face = math.pi / 4,
				stride = 0,
				clock = CLOCK,
				partyIndex = 0,
				still = true,
				menuPose = true,
				weaponId = "none",
			}, DollPose.newState(), {
				className = "mage",
				subclass = "mage",
				feminine = false,
				tier = 1,
				customHair = true,
				hair = hairId,
				hairColor = color,
			})
			print(`PLAN plan_trial_{hairId}_{color}`)
			print(Doll.dump(plan))
			print("END")
			for _, L in plan.layers do
				dumpCell(L.pic)
			end
		end
	end
end
-- Extra female + male styles from behind so leftover class hair is visible.
local behindExtra = { "f_twintails", "f_ponytail", "f_pixie", "f_wavy", "m_crest", "m_top_knot", "m_nape" }
for _, hairId in behindExtra do
	local look = Looks.blank(if string.sub(hairId, 1, 2) == "f_" then "Female" else "Male", 0)
	look.hair = hairId
	look.hairColor = "dark_brown"
	local plan = Doll.plan({
		face = math.pi,
		stride = 0,
		clock = CLOCK,
		partyIndex = 0,
		still = true,
		menuPose = true,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "mage",
		subclass = "mage",
		feminine = Looks.feminine(look),
		tier = 1,
		customHair = true,
		hair = hairId,
		hairColor = "dark_brown",
	})
	print(`PLAN plan_trial_face_{hairId}_n`)
	print(Doll.dump(plan))
	print("END")
	for _, L in plan.layers do
		dumpCell(L.pic)
	end
end
-- Same 6 styles × 3 facings (south / 3-quarter / north) at dark_brown.
local trialFaces = {
	{ tag = "s", face = math.pi * 0.5 },
	{ tag = "se", face = math.pi / 4 },
	{ tag = "n", face = math.pi },
}
for _, hairId in trial do
	for _, facing in trialFaces do
		local look = Looks.blank(if string.sub(hairId, 1, 2) == "f_" then "Female" else "Male", 0)
		look.hair = hairId
		look.hairColor = "dark_brown"
		local plan = Doll.plan({
			face = facing.face,
			stride = 0,
			clock = CLOCK,
			partyIndex = 0,
			still = true,
			menuPose = true,
			weaponId = "none",
		}, DollPose.newState(), {
			className = "mage",
			subclass = "mage",
			feminine = Looks.feminine(look),
			tier = 1,
			customHair = true,
			hair = hairId,
			hairColor = "dark_brown",
		})
		print(`PLAN plan_trial_face_{hairId}_{facing.tag}`)
		print(Doll.dump(plan))
		print("END")
		for _, L in plan.layers do
			dumpCell(L.pic)
		end
	end
end
print("ok")
