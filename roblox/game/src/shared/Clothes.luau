--!strict
-- Class outfits from js/24-clothes.js. Web rendering is not palette-only: classClothes()
-- draws unique shapes per class using each outfit's cloth/mantle/trim/boots/glove.
-- Filmed party sprites are the Tier 1 drawing. Higher visual tiers compose that
-- film with a packed difference layer (OutfitDiff) filmed from web classClothes.
-- No steel plate overlay on class outfits. Campaign Venor/Beatrice stay excluded.
-- The Waves supply post does not sell clothing.
local Classes = require("./data/Classes")
local Numbers = require("./data/Numbers")
local Dye = require("./Dye")

-- Palettes the generator may not have copied (nun shares cleric; musketeer shares ranger).
local EXTRA: { [string]: any } = {
	nun = {
		cloth = "#464d63",
		mantle = "#2a3044",
		trim = "#f2efe6",
		boots = "#323647",
		glove = "#444b60",
		hem = 173,
	},
	bowman = {
		cloth = "#784844",
		mantle = "#46312e",
		trim = "#d8bc7c",
		boots = "#58443d",
		glove = "#6e5246",
		hem = 155,
	},
	musketeer = {
		cloth = "#445466",
		mantle = "#2c3545",
		trim = "#d8b66c",
		boots = "#3d312c",
		glove = "#5c4334",
		hem = 162,
	},
	mage_musketeer = {
		cloth = "#584a82",
		mantle = "#2c254d",
		trim = "#8fe2f2",
		boots = "#363054",
		glove = "#4b4470",
		hem = 162,
	},
	glyph_engineer = {
		cloth = "#5d587a",
		mantle = "#353147",
		trim = "#8cd4f0",
		boots = "#3d3847",
		glove = "#564d66",
		hem = 153,
	},
	darkpriest = {
		cloth = "#713b51",
		mantle = "#362538",
		trim = "#ca9899",
		boots = "#362434",
		glove = "#613747",
		hem = 174,
	},
}

-- Starting kit ids from js/24-clothes.js outfits[].kit (14 ladders).
local KITS: { [string]: string } = {
	knight = "knight_gear",
	bowman = "bowman_brigandine",
	mage = "mage_robes",
	cleric = "cleric_robes",
	nun = "nun_habit",
	darkpriest = "dark_priest_robes",
	barbarian = "barb_hide_tunic",
	ranger = "ranger_travel_tunic",
	musketeer = "musketeer_coat",
	mage_musketeer = "runegun_coat",
	engineer = "eng_work_coat",
	glyph_engineer = "glyph_eng_coat",
	carpenter = "carp_apron",
	bard = "bard_tunic",
}

local PARENT: { [string]: string } = {
	bowman = "knight",
	nun = "cleric",
	musketeer = "ranger",
	mage_musketeer = "ranger",
	carpenter = "engineer",
	glyph_engineer = "engineer",
}

local ZERO = { armor = 0, stamina = 0, staminaRegen = 0, manaRegen = 0, manaCost = 0, speed = 0 }

-- js/24-clothes.js OUTFIT_TIERS. T2–T5 compose T1 + difference layers; no partial pose films.
local TIERS: { [string]: { { cloth: { number }, metal: { number }, trim: { number } } } } = {
	knight = {
		{ cloth = { 155, 64, 58 }, metal = { 161, 169, 175 }, trim = { 219, 187, 122 } },
		{ cloth = { 140, 59, 54 }, metal = { 146, 156, 166 }, trim = { 216, 194, 138 } },
		{ cloth = { 110, 58, 66 }, metal = { 180, 188, 196 }, trim = { 224, 196, 122 } },
		{ cloth = { 69, 81, 104 }, metal = { 201, 209, 218 }, trim = { 236, 200, 106 } },
		{ cloth = { 66, 94, 120 }, metal = { 215, 230, 240 }, trim = { 244, 223, 154 } },
	},
	ranger = {
		{ cloth = { 239, 204, 145 }, metal = { 120, 98, 74 }, trim = { 224, 188, 119 } },
		{ cloth = { 201, 165, 107 }, metal = { 136, 114, 90 }, trim = { 216, 181, 110 } },
		{ cloth = { 157, 133, 86 }, metal = { 156, 163, 168 }, trim = { 214, 188, 120 } },
		{ cloth = { 77, 107, 94 }, metal = { 142, 163, 158 }, trim = { 230, 196, 108 } },
		{ cloth = { 78, 117, 115 }, metal = { 207, 229, 232 }, trim = { 184, 224, 230 } },
	},
	mage = {
		{ cloth = { 79, 121, 168 }, metal = { 141, 174, 196 }, trim = { 181, 209, 213 } },
		{ cloth = { 61, 106, 158 }, metal = { 163, 192, 212 }, trim = { 196, 220, 227 } },
		{ cloth = { 53, 83, 138 }, metal = { 198, 213, 230 }, trim = { 216, 228, 240 } },
		{ cloth = { 45, 64, 120 }, metal = { 226, 197, 110 }, trim = { 237, 208, 120 } },
		{ cloth = { 59, 100, 156 }, metal = { 200, 236, 246 }, trim = { 216, 241, 248 } },
	},
	cleric = {
		{ cloth = { 229, 209, 164 }, metal = { 201, 166, 90 }, trim = { 244, 223, 172 } },
		{ cloth = { 222, 198, 145 }, metal = { 201, 166, 90 }, trim = { 240, 215, 151 } },
		{ cloth = { 214, 186, 125 }, metal = { 180, 188, 194 }, trim = { 247, 229, 173 } },
		{ cloth = { 232, 210, 156 }, metal = { 240, 207, 112 }, trim = { 250, 228, 140 } },
		{ cloth = { 240, 227, 191 }, metal = { 215, 230, 240 }, trim = { 255, 241, 184 } },
	},
	darkpriest = {
		{ cloth = { 113, 59, 81 }, metal = { 106, 91, 110 }, trim = { 202, 152, 153 } },
		{ cloth = { 97, 48, 70 }, metal = { 122, 108, 128 }, trim = { 184, 139, 148 } },
		{ cloth = { 82, 37, 58 }, metal = { 157, 161, 173 }, trim = { 201, 180, 188 } },
		{ cloth = { 110, 35, 57 }, metal = { 184, 79, 86 }, trim = { 224, 164, 164 } },
		{ cloth = { 66, 34, 56 }, metal = { 203, 216, 232 }, trim = { 232, 210, 226 } },
	},
	barbarian = {
		{ cloth = { 166, 107, 61 }, metal = { 140, 122, 107 }, trim = { 213, 160, 105 } },
		{ cloth = { 145, 87, 48 }, metal = { 141, 139, 138 }, trim = { 216, 178, 130 } },
		{ cloth = { 125, 69, 40 }, metal = { 164, 171, 176 }, trim = { 201, 179, 146 } },
		{ cloth = { 107, 61, 43 }, metal = { 191, 198, 204 }, trim = { 224, 184, 104 } },
		{ cloth = { 95, 70, 61 }, metal = { 215, 230, 240 }, trim = { 220, 232, 240 } },
	},
	engineer = {
		{ cloth = { 95, 111, 120 }, metal = { 143, 153, 161 }, trim = { 201, 143, 79 } },
		{ cloth = { 85, 100, 110 }, metal = { 149, 160, 168 }, trim = { 209, 152, 84 } },
		{ cloth = { 76, 92, 105 }, metal = { 174, 182, 190 }, trim = { 219, 168, 92 } },
		{ cloth = { 88, 92, 102 }, metal = { 201, 166, 90 }, trim = { 237, 192, 98 } },
		{ cloth = { 90, 115, 130 }, metal = { 212, 228, 238 }, trim = { 240, 220, 152 } },
	},
	carpenter = {
		{ cloth = { 150, 116, 68 }, metal = { 140, 131, 120 }, trim = { 197, 161, 108 } },
		{ cloth = { 133, 101, 57 }, metal = { 150, 152, 155 }, trim = { 207, 168, 107 } },
		{ cloth = { 112, 86, 54 }, metal = { 174, 182, 190 }, trim = { 214, 182, 122 } },
		{ cloth = { 95, 82, 58 }, metal = { 194, 200, 206 }, trim = { 230, 191, 102 } },
		{ cloth = { 104, 107, 86 }, metal = { 212, 228, 238 }, trim = { 232, 224, 184 } },
	},
	bard = {
		{ cloth = { 138, 95, 163 }, metal = { 212, 180, 112 }, trim = { 224, 192, 136 } },
		{ cloth = { 118, 75, 145 }, metal = { 219, 188, 116 }, trim = { 229, 198, 134 } },
		{ cloth = { 97, 58, 125 }, metal = { 230, 197, 110 }, trim = { 237, 208, 128 } },
		{ cloth = { 84, 52, 120 }, metal = { 242, 212, 116 }, trim = { 244, 217, 124 } },
		{ cloth = { 91, 84, 152 }, metal = { 220, 232, 250 }, trim = { 232, 240, 255 } },
	},
	bowman = {
		{ cloth = { 120, 72, 68 }, metal = { 140, 148, 156 }, trim = { 216, 188, 124 } },
		{ cloth = { 104, 68, 70 }, metal = { 151, 160, 168 }, trim = { 223, 195, 130 } },
		{ cloth = { 85, 68, 78 }, metal = { 176, 184, 192 }, trim = { 230, 200, 124 } },
		{ cloth = { 67, 76, 96 }, metal = { 196, 205, 214 }, trim = { 240, 202, 106 } },
		{ cloth = { 78, 108, 132 }, metal = { 215, 230, 240 }, trim = { 244, 228, 162 } },
	},
	nun = {
		{ cloth = { 70, 77, 99 }, metal = { 200, 205, 214 }, trim = { 242, 239, 230 } },
		{ cloth = { 61, 70, 94 }, metal = { 208, 213, 222 }, trim = { 245, 242, 233 } },
		{ cloth = { 51, 63, 90 }, metal = { 212, 224, 236 }, trim = { 247, 244, 236 } },
		{ cloth = { 45, 53, 82 }, metal = { 232, 200, 106 }, trim = { 242, 212, 120 } },
		{ cloth = { 59, 82, 120 }, metal = { 220, 232, 246 }, trim = { 255, 244, 200 } },
	},
	musketeer = {
		{ cloth = { 68, 84, 102 }, metal = { 140, 148, 156 }, trim = { 216, 182, 108 } },
		{ cloth = { 60, 75, 98 }, metal = { 154, 162, 171 }, trim = { 223, 192, 114 } },
		{ cloth = { 110, 46, 54 }, metal = { 180, 188, 196 }, trim = { 230, 198, 116 } },
		{ cloth = { 45, 57, 80 }, metal = { 203, 210, 218 }, trim = { 242, 207, 108 } },
		{ cloth = { 64, 94, 122 }, metal = { 215, 230, 240 }, trim = { 246, 228, 158 } },
	},
	mage_musketeer = {
		{ cloth = { 88, 74, 130 }, metal = { 139, 170, 196 }, trim = { 143, 226, 242 } },
		{ cloth = { 75, 62, 120 }, metal = { 156, 188, 214 }, trim = { 156, 232, 245 } },
		{ cloth = { 63, 50, 110 }, metal = { 184, 212, 232 }, trim = { 180, 240, 250 } },
		{ cloth = { 56, 41, 94 }, metal = { 226, 197, 110 }, trim = { 240, 212, 124 } },
		{ cloth = { 69, 84, 140 }, metal = { 212, 239, 255 }, trim = { 212, 246, 255 } },
	},
	glyph_engineer = {
		{ cloth = { 93, 88, 122 }, metal = { 147, 155, 168 }, trim = { 140, 212, 240 } },
		{ cloth = { 80, 74, 112 }, metal = { 163, 172, 184 }, trim = { 156, 220, 245 } },
		{ cloth = { 67, 61, 102 }, metal = { 181, 194, 209 }, trim = { 178, 232, 250 } },
		{ cloth = { 72, 58, 94 }, metal = { 212, 180, 100 }, trim = { 240, 204, 108 } },
		{ cloth = { 76, 95, 138 }, metal = { 212, 232, 248 }, trim = { 216, 244, 255 } },
	},
}

local Clothes = {}

function Clothes.of(className: string): any
	local all = (Classes :: any).clothes
	if all and all[className] then
		return all[className]
	end
	return EXTRA[className]
end

function Clothes.keys(): { string }
	return {
		"knight",
		"bowman",
		"mage",
		"cleric",
		"nun",
		"darkpriest",
		"barbarian",
		"ranger",
		"musketeer",
		"mage_musketeer",
		"engineer",
		"glyph_engineer",
		"carpenter",
		"bard",
	}
end

function Clothes.ladders(): { string }
	return Clothes.keys()
end

function Clothes.armor(): { { id: string, name: string, class: string, armor: number, color: string } }
	local out = {}
	local items = (Numbers.loot.items :: any) or {}
	for id, it in items do
		if type(it) == "table" and it.type == "armor" and type(it.armorClass) == "string" then
			table.insert(out, { id = id, name = it.name, class = it.armorClass, armor = it.armor or 0, color = it.color or "" })
		end
	end
	return out
end

-- Film prefix: subclasses that share a parent drawing (js/24-clothes.js Pose / outfit tables).
function Clothes.wear(className: string): string
	if className == "carpenter" then
		return "carpenter"
	end
	return PARENT[className] or className
end

function Clothes.kitOf(className: string?): string?
	local id = className or "knight"
	return KITS[id] or KITS[Clothes.wear(id)]
end

function Clothes.item(id: string?): any?
	if type(id) ~= "string" or id == "" then
		return nil
	end
	return (Numbers.loot.items :: any)[id]
end

-- Visual tier 1..5 from item tiers 1, 3, 5, 7, 9 (js/24-clothes.js outfitTierOf).
function Clothes.visualTier(id: string?): number
	local it = Clothes.item(id)
	if it and type(it.tier) == "number" and it.tier > 0 then
		return math.clamp(math.ceil(it.tier / 2), 1, 5)
	end
	return 1
end

function Clothes.outfitOf(className: string?, body: string?): string
	local it = Clothes.item(body)
	if it and type(it.armorClass) == "string" and (KITS[it.armorClass] or Clothes.of(it.armorClass)) then
		return it.armorClass
	end
	local id = className or "knight"
	if KITS[id] then
		return id
	end
	return Clothes.wear(id)
end

function Clothes.bodyBonus(m: { eq: { body: string? }? }?): typeof(ZERO)
	local id = if m and m.eq then m.eq.body else nil
	local it = Clothes.item(id)
	if not it or it.type ~= "armor" then
		return ZERO
	end
	return {
		armor = it.armor or 0,
		stamina = it.stamina or 0,
		staminaRegen = it.staminaRegen or 0,
		manaRegen = it.manaRegen or 0,
		manaCost = it.manaCost or 0,
		speed = it.speed or 0,
	}
end

-- Plate overlay only for old kits without armorClass. Clothing with armorClass is classClothes on the film.
-- Web js/24-characters.js: generic metal chestplate only when !IT[body].armorClass (and not the class kit).
function Clothes.showsArmorOverlay(className: string?, body: string?): boolean
	if type(body) ~= "string" or body == "" then
		return false
	end
	local it = Clothes.item(body)
	if it and it.armorClass then
		return false
	end
	return body ~= Clothes.kitOf(className)
end

-- Robe / habit / coat classes never wear the knight armor_<dir> plate, at any tier.
local CLOTH: { [string]: boolean } = {
	mage = true,
	cleric = true,
	nun = true,
	bard = true,
	darkpriest = true,
	ranger = true,
	musketeer = true,
	mage_musketeer = true,
	engineer = true,
	glyph_engineer = true,
	carpenter = true,
}

function Clothes.clothOutfit(className: string?, body: string?): boolean
	local wears = Clothes.outfitOf(className, body)
	return CLOTH[wears] == true
end

function Clothes.usesPlateLayer(className: string?, body: string?): boolean
	if Clothes.clothOutfit(className, body) then
		return false
	end
	return Clothes.showsArmorOverlay(className, body)
end

function Clothes.palette(className: string?, body: string?): Dye.Palette?
	local wears = Clothes.outfitOf(className, body)
	local pal = Dye.of(wears, Clothes.visualTier(body))
	if pal then
		return pal
	end
	local list = TIERS[wears]
	if not list then
		return nil
	end
	local t = Clothes.visualTier(body)
	return list[t] or list[1]
end

function Clothes.filmPalette(className: string?): Dye.Palette?
	local film = Clothes.wear(className or "knight")
	return Dye.of(film, 1) or Clothes.palette(film, Clothes.kitOf(film))
end

-- Nil when the T1 film already matches the worn palette (same outfit, visual tier 1).
function Clothes.dyeKey(className: string?, body: string?): string?
	local film = Clothes.wear(className or "knight")
	local wears = Clothes.outfitOf(className, body)
	local t = Clothes.visualTier(body)
	local src = Dye.of(film, 1)
	local dst = Dye.of(wears, t)
	if src == nil or dst == nil or Dye.samePalette(src, dst) then
		return nil
	end
	return `{film}|{wears}|{t}`
end

function Clothes.parseDyeKey(key: string): (string, string, number)
	local film, wears, ts = string.match(key, "^([^|]+)|([^|]+)|(%d+)$")
	return film or "knight", wears or "knight", tonumber(ts) or 1
end

-- Kept so old tests compile; films no longer use a tier infix.
function Clothes.tierTag(_body: string?): string?
	return nil
end

-- Do not stamp armor_<dir> on T3–T9. That plate is a still idle knight film; web never draws it on classClothes.
function Clothes.showsTierOverlay(_className: string?, _body: string?): boolean
	return false
end

function Clothes.overlayRgb(className: string?, body: string?): { number }?
	if not Clothes.usesPlateLayer(className, body) then
		return nil
	end
	local pal = Clothes.palette(className, body)
	return if pal then pal.metal else nil
end

return Clothes
