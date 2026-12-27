--!strict
-- Class outfits from js/24-clothes.js. Web rendering is not palette-only: classClothes()
-- draws unique shapes per class (knight plate, mage fastening, cleric stole, barbarian
-- sash, bard sash, engineer/carpenter apron) using each outfit's cloth/mantle/trim/boots/glove.
-- Those shapes are already on the filmed party sprites (drawEnt). Carpenter is the only
-- subclass with its own outfit table; nun/musketeer/bowman/glyph_engineer share the parent
-- class drawing. Campaign 3-tier Venor/Beatrice outfits stay excluded. The Waves supply
-- post does not sell clothing (repairs/bandages/potions/wood/iron). Armor kits are loot
-- items (eq.body overlay on the web).
local Classes = require("./data/Classes")

-- Palettes the generator may not have copied (nun shares cleric; musketeer shares ranger).
local EXTRA: { [string]: any } = {
	nun = {
		cloth = "#e5d1a4",
		mantle = "#b29b61",
		trim = "#f4dfac",
		boots = "#594a38",
		glove = "#ac8955",
		hem = 169,
	},
	bowman = {
		cloth = "#9b403a",
		mantle = "#6d3031",
		trim = "#dbbb7a",
		boots = "#68747d",
		glove = "#73808a",
		hem = 155,
	},
	musketeer = {
		cloth = "#efcc91",
		mantle = "#375957",
		trim = "#e0bc77",
		boots = "#85462c",
		glove = "#a8552d",
		hem = 155,
	},
	mage_musketeer = {
		cloth = "#efcc91",
		mantle = "#254269",
		trim = "#b5d1d5",
		boots = "#85462c",
		glove = "#a8552d",
		hem = 155,
	},
	glyph_engineer = {
		cloth = "#5f6f78",
		mantle = "#3f3a36",
		trim = "#c98f4f",
		boots = "#4b3a30",
		glove = "#7d5a3c",
		hem = 150,
	},
}

-- Armor kits from data/defaults.json items (type armor). Worn as the body slot on the web.
local ARMOR = {
	{ id = "knight_gear", name = "Knight gear", class = "knight", armor = 0.25, color = "#8fa3b8" },
	{ id = "mage_robes", name = "Mage robes", class = "mage", armor = 0.05, color = "#4f86c6" },
	{ id = "cleric_robes", name = "Cleric robes", class = "cleric", armor = 0.08, color = "#e8d9b0" },
	{ id = "dark_priest_robes", name = "Dark priest robes", class = "darkpriest", armor = 0.08, color = "#7a2f2f" },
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
	return { "knight", "mage", "cleric", "nun", "barbarian", "ranger", "bowman", "musketeer", "mage_musketeer", "engineer", "glyph_engineer", "carpenter", "bard" }
end

function Clothes.ladders(): { string }
	return Clothes.keys()
end

function Clothes.armor(): { { id: string, name: string, class: string, armor: number, color: string } }
	return ARMOR
end

function Clothes.wear(className: string): string
	if className == "nun" then
		return "cleric"
	elseif className == "bowman" then
		return "knight"
	elseif className == "musketeer" or className == "mage_musketeer" then
		return "ranger"
	elseif className == "glyph_engineer" then
		return "engineer"
	end
	return className
end

-- Web outfits[class].kit: already drawn on the filmed body. Extra armor overlays only
-- when eq.body is a different kit (js/24-characters.js `o.eq.body !== outfit?.kit`).
function Clothes.kitOf(className: string?): string?
	local wear = Clothes.wear(className or "knight")
	for _, a in ARMOR do
		if a.class == wear then
			return a.id
		end
	end
	return nil
end

function Clothes.showsArmorOverlay(className: string?, body: string?): boolean
	if type(body) ~= "string" or body == "" then
		return false
	end
	return body ~= Clothes.kitOf(className)
end

return Clothes
