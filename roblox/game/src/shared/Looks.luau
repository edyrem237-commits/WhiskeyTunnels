--!strict
-- Appearance: gender, hair, face, beard as layered atlas pics (js/49-looks.js, js/19-*.js, js/24-clothes.js feminine()).
local Atlas = require("./data/Atlas")
local Pose = require("./Pose")
local MenuStats = require("./MenuStats")

local Looks = {}

Looks.HAIR = {
	["m_spiky"] = { label = "Spiky", group = "male" },
	["m_swept"] = { label = "Messy / side-swept", group = "male" },
	["m_slick"] = { label = "Slicked back", group = "male" },
	["m_curtain"] = { label = "Curtain bangs", group = "male" },
	["m_ponytail"] = { label = "Short ponytail / wolf", group = "male" },
	["f_twintails"] = { label = "Twin-tails", group = "female" },
	["f_teto"] = { label = "Teto drills", group = "female" },
	["f_miku"] = { label = "Miku twin-tails", group = "female" },
	["f_long"] = { label = "Long straight", group = "female" },
	["f_ponytail"] = { label = "High ponytail", group = "female" },
	["f_bob"] = { label = "Bob + ahoge", group = "female" },
	["f_braid"] = { label = "Side braid / side-tail", group = "female" },
	["f_petal"] = { label = "Petal fringe and long fall", group = "female" },
	["f_cloud"] = { label = "Cloud buns", group = "female" },
	["f_ribbon"] = { label = "Long ribbon tail", group = "female" },
	["f_pearl"] = { label = "Pearl bob", group = "female" },
	["f_plume"] = { label = "Plume half-up", group = "female" },
	["f_orchid"] = { label = "Orchid braid", group = "female" },
	["f_twin_fan"] = { label = "Twin fans", group = "female" },
	["f_wing"] = { label = "Winged crop", group = "female" },
	["f_silk"] = { label = "Silk curtain", group = "female" },
	["f_comet"] = { label = "Comet side tail", group = "female" },
	["f_lantern"] = { label = "Lantern bob", group = "female" },
	["f_woven"] = { label = "Woven crown", group = "female" },
	["f_long_v"] = { label = "Long V fringe", group = "female" },
	["f_clipped_tail"] = { label = "Clipped twin tails", group = "female" },
	["f_soft_crop"] = { label = "Soft temple crop", group = "female" },
	["f_traveler"] = { label = "Low traveler tail", group = "female" },
	["f_heavy_braid"] = { label = "Heavy side braid", group = "female" },
	["f_page"] = { label = "Page cut", group = "female" },
	["f_lark"] = { label = "Lark half-up", group = "female" },
	["f_split_waves"] = { label = "Split fringe waves", group = "female" },
	["f_study_bell_lob"] = { label = "Bell-shaped lob", group = "female" },
	["f_study_brush_bob"] = { label = "Brushed-back bob", group = "female" },
	["f_study_scallop_bob"] = { label = "Scalloped chin bob", group = "female" },
	["f_study_crescent_lob"] = { label = "Crescent lob", group = "female" },
	["f_study_zigzag_crop"] = { label = "Zigzag pixie", group = "female" },
	["f_study_diagonal_pixie"] = { label = "Diagonal pixie", group = "female" },
	["f_study_split_pixie"] = { label = "Split temple pixie", group = "female" },
	["f_study_brushed_crop"] = { label = "Brushed temple crop", group = "female" },
	["f_study_uneven_bob"] = { label = "Uneven jaw bob", group = "female" },
	["f_study_side_wave_bob"] = { label = "Side-wave bob", group = "female" },
	["f_study_straight_veil"] = { label = "Straight veil bob", group = "female" },
	["f_study_stepped_lob"] = { label = "Stepped shoulder lob", group = "female" },
	["f_study_split_lob"] = { label = "Split shoulder lob", group = "female" },
	["f_study_wind_lob"] = { label = "Wind-swept lob", group = "female" },
	["f_study_curved_mullet"] = { label = "Curved shag", group = "female" },
	["f_study_jagged_shag"] = { label = "Jagged shoulder shag", group = "female" },
	["f_study_choppy_fall"] = { label = "Choppy layered fall", group = "female" },
	["f_study_side_fall"] = { label = "Side-parted long fall", group = "female" },
	["f_study_long_scallop"] = { label = "Long scalloped layers", group = "female" },
	["f_study_long_diagonal"] = { label = "Diagonal cascade", group = "female" },
	["f_study_raised_mane"] = { label = "Raised crown and mane", group = "female" },
	["f_study_blunt_mane"] = { label = "Blunt fringe and mane", group = "female" },
	["f_study_long_feather"] = { label = "Feathered long layers", group = "female" },
	["f_study_twin_braids"] = { label = "Split twin braids", group = "female" },
	["f_study_school_braids"] = { label = "Blunt twin braids", group = "female" },
	["f_study_scallop_braids"] = { label = "Scalloped twin braids", group = "female" },
	["f_study_crown_braid"] = { label = "Raised crown braid", group = "female" },
	["f_study_loose_braid"] = { label = "Loose fringe braid", group = "female" },
	["f_study_zigzag_braid"] = { label = "Zigzag fringe braid", group = "female" },
	["f_study_cropped_twins"] = { label = "Cropped fringe twin ties", group = "female" },
	["f_study_uneven_twins"] = { label = "Uneven fringe twin ties", group = "female" },
	["f_study_loose_twins"] = { label = "Loose long twin tails", group = "female" },
	["f_study_scallop_twins"] = { label = "Scalloped long twin tails", group = "female" },
	["f_study_curtain_twins"] = { label = "Curtain twin ties", group = "female" },
	["f_study_cropped_buns"] = { label = "Cropped fringe mini buns", group = "female" },
	["f_study_scallop_buns"] = { label = "Scalloped mini buns", group = "female" },
	["f_study_offset_buns"] = { label = "Offset fringe high buns", group = "female" },
	["f_study_jagged_buns"] = { label = "Jagged fringe mini buns", group = "female" },
	["f_study_quiet_knot"] = { label = "Low knot and curtains", group = "female" },
	["f_study_high_knot"] = { label = "High knot and straight fringe", group = "female" },
	["f_study_raised_tail"] = { label = "Raised high ponytail", group = "female" },
	["f_study_jagged_tail"] = { label = "Jagged high ponytail", group = "female" },
	["f_study_scallop_low"] = { label = "Scalloped low ponytail", group = "female" },
	["f_study_offset_low"] = { label = "Side-parted low ponytail", group = "female" },
	["f_study_split_side"] = { label = "Split fringe side ponytail", group = "female" },
	["f_study_diagonal_tail"] = { label = "Diagonal fringe and side tie", group = "female" },
	["f_study_offset_half"] = { label = "Side-parted half-up", group = "female" },
	["f_study_veil_half"] = { label = "Veil fringe half-up", group = "female" },
	["f_study_split_fan"] = { label = "Split fringe fan tail", group = "female" },
	["f_study_zigzag_fan"] = { label = "Zigzag fringe fan tail", group = "female" },
	["m_crest"] = { label = "Raised crest", group = "male" },
	["m_loose_side"] = { label = "Loose side sweep", group = "male" },
	["m_short_tie"] = { label = "Short tied back", group = "male" },
	["m_raven"] = { label = "Raven layers", group = "male" },
	["m_scholar"] = { label = "Scholar part", group = "male" },
	["m_trail"] = { label = "Trail ponytail", group = "male" },
	["m_nape"] = { label = "Feathered nape", group = "male" },
	["m_braided_nape"] = { label = "Braided nape", group = "male" },
	["m_cap_crop"] = { label = "Textured crop", group = "male" },
	["m_heavy_part"] = { label = "Heavy center part", group = "male" },
	["m_quiff"] = { label = "Angular quiff", group = "male" },
	["m_short_blunt"] = { label = "Short blunt fringe", group = "male" },
	["m_long_sweep"] = { label = "Long diagonal sweep", group = "male" },
	["m_top_knot"] = { label = "High topknot", group = "male" },
	["m_low_knot"] = { label = "Low knot", group = "male" },
	["m_split_crop"] = { label = "Split crop", group = "male" },
	["m_brush_up"] = { label = "Brush up", group = "male" },
	["m_taper"] = { label = "Tapered fringe", group = "male" },
	["m_half_tie"] = { label = "Swept half-tie", group = "male" },
	["m_staggered"] = { label = "Staggered fringe", group = "male" },
	["m_study_broken_crop"] = { label = "Broken fringe crop", group = "male" },
	["m_study_scallop_crop"] = { label = "Scalloped crop", group = "male" },
	["m_study_offset_crop"] = { label = "Offset fringe crop", group = "male" },
	["m_study_diagonal_crop"] = { label = "Diagonal fringe crop", group = "male" },
	["m_study_blunt_flat"] = { label = "Flat crown crop", group = "male" },
	["m_study_raised_flat"] = { label = "Short brushed crest", group = "male" },
	["m_study_center_crop"] = { label = "Narrow center part", group = "male" },
	["m_study_tall_zigzag"] = { label = "Tall zigzag crest", group = "male" },
	["m_study_tall_jagged"] = { label = "Tall jagged crown", group = "male" },
	["m_study_wide_raised"] = { label = "Wide brushed crown", group = "male" },
	["m_study_loose_pomp"] = { label = "Loose pompadour", group = "male" },
	["m_study_temple_sweep"] = { label = "Sculpted temple sweep", group = "male" },
	["m_study_broken_sweep"] = { label = "Broken temple sweep", group = "male" },
	["m_study_deep_diagonal"] = { label = "Deep diagonal fringe", group = "male" },
	["m_study_split_wings"] = { label = "Split fringe wings", group = "male" },
	["m_study_raised_feather"] = { label = "Brushed-back feathers", group = "male" },
	["m_study_scallop_feather"] = { label = "Scalloped feather cut", group = "male" },
	["m_study_zigzag_feather"] = { label = "Zigzag feather cut", group = "male" },
	["m_study_taper_lob"] = { label = "Tapered shoulder cut", group = "male" },
	["m_study_offset_lob"] = { label = "Offset shoulder cut", group = "male" },
	["m_study_veil_lob"] = { label = "Veil fringe shoulder cut", group = "male" },
	["m_study_split_lob"] = { label = "Middle-parted shoulder cut", group = "male" },
	["m_study_blunt_shag"] = { label = "Blunt fringe shag", group = "male" },
	["m_study_zigzag_shag"] = { label = "Zigzag fringe shag", group = "male" },
	["m_study_swept_shag"] = { label = "Swept-back shag", group = "male" },
	["m_study_jagged_mane"] = { label = "Jagged shoulder mane", group = "male" },
	["m_study_diagonal_mane"] = { label = "Diagonal shoulder mane", group = "male" },
	["m_study_center_mane"] = { label = "Middle-parted mane", group = "male" },
	["m_study_brushed_mane"] = { label = "Brushed-back mane", group = "male" },
	["m_study_short_bob"] = { label = "Short helmet bob", group = "male" },
	["m_study_scallop_bob"] = { label = "Scalloped chin cut", group = "male" },
	["m_study_offset_bob"] = { label = "Offset chin cut", group = "male" },
	["m_study_brushed_low"] = { label = "Brushed-back low tie", group = "male" },
	["m_study_split_low"] = { label = "Center-parted low tie", group = "male" },
	["m_study_zigzag_low"] = { label = "Zigzag low tie", group = "male" },
	["m_study_scallop_half"] = { label = "Scalloped half tie", group = "male" },
	["m_study_offset_half"] = { label = "Offset half tie", group = "male" },
	["m_study_diagonal_half"] = { label = "Long diagonal half tie", group = "male" },
	["m_study_cropped_fan"] = { label = "Cropped fan tail", group = "male" },
	["m_study_raised_fan"] = { label = "Brushed-back fan tail", group = "male" },
	["m_study_side_tie"] = { label = "Offset fringe side tie", group = "male" },
	["m_study_diagonal_high"] = { label = "Diagonal fringe high tie", group = "male" },
	["m_study_zigzag_high"] = { label = "Zigzag fringe high tie", group = "male" },
	["m_study_scallop_knot"] = { label = "Scalloped high knot", group = "male" },
	["m_study_split_knot"] = { label = "Center-parted low knot", group = "male" },
	["m_study_brushed_knot"] = { label = "Brush-up top knot", group = "male" },
	["m_study_stepped_braid"] = { label = "Stepped fringe nape braid", group = "male" },
	["m_study_scallop_braid"] = { label = "Scalloped nape braid", group = "male" },
	["m_study_curtain_braid"] = { label = "Curtained nape braid", group = "male" },
	["m_study_paired_plaits"] = { label = "Brushed crown twin plaits", group = "male" },
} :: { [string]: { label: string, group: string } }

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
-- js/19-hair.js HAIR_DEFAULT_COLORS, indexed by party slot.
Looks.hairDefaultColors = { "dark_brown", "blonde", "black", "auburn", "silver", "ginger" }
-- Class-film hair is the 0dd38c60 picture (outline, shade, highlight). Default colour does not tint.
Looks.hairBaked = "dark_brown"
-- Creator clothes-color cycle (web villager `o.color`; class outfits keep their filmed palette).
Looks.clothColors = { "default", "ivory", "wine", "forest", "navy", "soot" }
Looks.clothHex = {
	default = "",
	ivory = "#e8dcc8",
	wine = "#6b2430",
	forest = "#2d5a3d",
	navy = "#243656",
	soot = "#2a2a2c",
}

export type Look = {
	gender: string,
	hair: string,
	hairColor: string?,
	clothColor: string?,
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
		hairColor = Looks.defaultHairColor(index),
		clothColor = "default",
		eyes = Looks.eyesDefault[g],
		mouth = Looks.mouthDefault[g],
		beard = "none",
		mustache = "none",
		brows = "default",
		blemish = "none",
		faceAcc = "none",
	}
end

function Looks.defaultHairColor(index: number?): string
	local i = math.max(0, math.floor(index or 0))
	return Looks.hairDefaultColors[(i % #Looks.hairDefaultColors) + 1]
end

function Looks.hairHex(id: string?): string
	local colors = (MenuStats :: any).hairColors or {}
	if type(id) == "string" and string.sub(id, 1, 1) == "#" and #id == 7 then
		return string.lower(id)
	end
	if type(id) == "string" and type(colors[id]) == "string" then
		return colors[id]
	end
	return colors.dark_brown or "#3b2718"
end

function Looks.hairColorOf(look: Look, index: number?): string
	local id = look.hairColor
	if type(id) == "string" and id ~= "" then
		return id
	end
	return Looks.defaultHairColor(index)
end

function Looks.hairColorIds(): { string }
	-- js/19-hair.js HAIR_COLOR_IDS insertion order.
	return {
		"black",
		"dark_brown",
		"brown",
		"auburn",
		"ginger",
		"blonde",
		"ash_blonde",
		"silver",
		"white",
		"dark_blue",
		"rose_pink",
		"coral",
		"ruby",
		"red_orange",
		"peach",
		"lilac",
		"violet",
		"plum",
		"periwinkle",
		"cobalt",
		"sky_blue",
		"turquoise",
		"teal",
		"emerald",
		"seafoam",
		"lime",
		"lemon",
		"copper",
		"steel_blue",
		"slate",
	}
end

local function hexRgb(hex: string): (number, number, number)
	local h = hex
	if string.sub(h, 1, 1) == "#" then
		h = string.sub(h, 2)
	end
	local n = tonumber(h, 16) or 0
	return ((n // 65536) % 256) / 255, ((n // 256) % 256) / 255, (n % 256) / 255
end

-- Packed hair/beard cells are a light-neutral albedo (tools/roblox-hair-tint.js --lift).
-- ImageColor3 is Color3 0–1, so the tint IS the hair hex, never a multiplier above 1.
-- Table, not Color3, so CLI tests (no Roblox APIs) can check the numbers.
export type Tint = { R: number, G: number, B: number }

function Looks.colorMul(bakedHex: string, targetHex: string): Tint
	local br, bg, bb = hexRgb(bakedHex)
	local tr, tg, tb = hexRgb(targetHex)
	return {
		R = math.clamp(tr / math.max(br, 1 / 255), 0, 1),
		G = math.clamp(tg / math.max(bg, 1 / 255), 0, 1),
		B = math.clamp(tb / math.max(bb, 1 / 255), 0, 1),
	}
end

local function hexTint(hex: string): Tint
	local r, g, b = hexRgb(hex)
	return {
		R = math.clamp(r, 0, 1),
		G = math.clamp(g, 0, 1),
		B = math.clamp(b, 0, 1),
	}
end

function Looks.hairMul(look: Look, className: string?, index: number?): Tint
	-- Filmed class hair is the 0dd38c60 picture. ImageColor3 1,1,1 leaves it alone.
	-- Chosen colours get a hex tint later (layered fill/shade); never a lift that flattens the outline.
	local id = Looks.hairColorOf(look, index)
	if id == "dark_brown" or id == "" or id == "default" then
		return { R = 1, G = 1, B = 1 }
	end
	return hexTint(Looks.hairHex(id))
end

-- White fill mask × the web hair hex (always 0–1). Shade/highlight/outline stay untinted.
function Looks.hairFillMul(look: Look, index: number?): Tint
	return hexTint(Looks.hairHex(Looks.hairColorOf(look, index)))
end

function Looks.hairColorIsDefault(look: Look, index: number?): boolean
	local id = Looks.hairColorOf(look, index)
	return id == "dark_brown" or id == "" or id == "default"
end

-- Packed by tools/roblox-hair-from-web.js from drawHairParts.
-- part nil = composite; "fill" / "shade" / "hi" / "outline"; rear_* for the back layer.
function Looks.hairPartPic(id: string, dir: number, part: string?): string?
	if id == "" or id == "none" then
		return nil
	end
	local d = dir // 1 % 8
	local tail = if part and part ~= "" then `_{part}` else ""
	for _, view in { d, d - d % 2 } do
		local name = `hair_{id}_{view}{tail}`
		if Atlas.pics[name] then
			return name
		end
	end
	if part == nil or part == "" then
		return Looks.pic("hair", id, dir)
	end
	return nil
end

function Looks.clothMul(className: string?, clothColor: string?): Tint?
	local id = clothColor or "default"
	if id == "" or id == "default" then
		return nil
	end
	local hex = Looks.clothHex[id]
	if type(hex) ~= "string" or hex == "" then
		if string.sub(id, 1, 1) == "#" then
			hex = id
		else
			return nil
		end
	end
	-- Coat cells stay filmed (mixed metal+cloth). Color3 is 0–1, so a lighter pick
	-- such as ivory cannot brighten the filmed red; channels above 1 clamp.
	local Clothes = require("./Clothes") :: any
	local pal = Clothes.of(className or "knight")
	local baked = if pal and type(pal.cloth) == "string" then pal.cloth else "#9b403a"
	return Looks.colorMul(baked, hex)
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

function Looks.hairs(gender: string?): { string }
	local group = if gender == "Female" then "female" elseif gender == "Male" then "male" else "all"
	local ids = {}
	for id, spec in Looks.HAIR do
		if group == "all" or spec.group == group then
			table.insert(ids, id)
		end
	end
	table.sort(ids, function(a, b)
		-- Web Object.keys: the five defaults first, then the rest alphabetically.
		local da = table.find(Looks.hairBySlot.Male, a) or table.find(Looks.hairBySlot.Female, a)
		local db = table.find(Looks.hairBySlot.Male, b) or table.find(Looks.hairBySlot.Female, b)
		if da and not db then
			return true
		end
		if db and not da then
			return false
		end
		if da and db then
			return da < db
		end
		return a < b
	end)
	if #ids == 0 then
		return { "m_spiky", "f_twintails" }
	end
	return ids
end

function Looks.hairLabel(id: string): string
	local spec = Looks.HAIR[id]
	if spec then
		return spec.label
	end
	return Looks.lookLabel(id)
end

function Looks.lookLabel(id: string): string
	if id == "" or id == "none" then
		return "None"
	end
	local s = string.gsub(id, "^[mft]_", "")
	s = string.gsub(s, "_", " ")
	return (string.gsub(s, "^%l", string.upper))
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
-- Face parts never fall back to view 0 on N/NW/NE (web face() `if (i > 4) return`).
function Looks.faceKind(kind: string): boolean
	return kind == "eyes" or kind == "mouth" or kind == "brows" or kind == "beard"
end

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
	if d > 4 and Looks.faceKind(kind) then
		return nil
	end
	return Looks.pic(kind, id, dir)
end

function Looks.pic(kind: string, id: string, dir: number): string?
	if id == "" or id == "none" then
		return nil
	end
	local d = dir // 1 % 8
	-- Unshifted idle-film overlays (`hair_{id}`) first when packed. After the
	-- squeeze those cells are gone; fall through to trimmed `doll_look_*`.
	local names = {
		`{kind}_{id}_{d}`,
		`{kind}_{id}_{d - d % 2}`,
	}
	if not Looks.faceKind(kind) or d <= 4 then
		table.insert(names, `{kind}_{id}_0`)
	end
	table.insert(names, `doll_look_{kind}_{id}_{d}`)
	table.insert(names, `doll_look_{kind}_{id}_{d - d % 2}`)
	if kind == "armor" then
		table.insert(names, `armor_{d}`)
		table.insert(names, `armor_{d - d % 2}`)
	end
	for _, name in names do
		if Pose.has(name) or Atlas.pics[name] then
			return name
		end
	end
	return nil
end

local HAIR_PARTS = { "", "_fill", "_shade", "_hi", "_outline", "_rear", "_rear_fill", "_rear_shade", "_rear_hi", "_rear_outline" }

-- Atlas cells one party member needs. Play pre-warms these sheets, not the 150-style catalog.
function Looks.picNamesFor(look: Look): { string }
	local names: { string } = {}
	local seen: { [string]: boolean } = {}
	local function take(name: string)
		if name ~= "" and not seen[name] and Atlas.pics[name] then
			seen[name] = true
			table.insert(names, name)
		end
	end
	local function allViews(kind: string, id: string)
		if id == "" or id == "none" or id == "m_default" or id == "f_default" then
			return
		end
		for d = 0, 7 do
			take(`doll_look_{kind}_{id}_{d}`)
			take(`{kind}_{id}_{d}`)
			if kind == "hair" then
				for _, part in HAIR_PARTS do
					take(`hair_{id}_{d}{part}`)
				end
			end
		end
	end
	allViews("hair", look.hair or "")
	allViews("eyes", look.eyes or "")
	allViews("mouth", look.mouth or "")
	allViews("beard", look.beard or "")
	return names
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
		o.hairColor or "",
		o.clothColor or "",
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
	if p[10] and p[10] ~= "" then
		look.hairColor = p[10]
	end
	if p[11] and p[11] ~= "" then
		look.clothColor = p[11]
	end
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
