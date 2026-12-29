--!strict
-- Class outfits from js/24-clothes.js. Web rendering is not palette-only: classClothes()
-- draws unique shapes per class using each outfit's cloth/mantle/trim/boots/glove.
-- Filmed party sprites are the Tier 1 drawing. Higher tiers change stats and satchel
-- colour; unique straps/pauldrons still need a film pass. Campaign Venor/Beatrice stay
-- excluded. The Waves supply post does not sell clothing.
local Classes = require("./data/Classes")
local Numbers = require("./data/Numbers")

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

return Clothes
