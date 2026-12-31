--!strict
-- Atlas / layer identity: which picture families a pooled part may show.
-- Panels, DollDraw, and CLI tests share this so a recycled tree cannot keep a
-- zombie cell, and a weapon slot cannot keep a hair cell.
local SpriteKind = {}

export type Owner =
	"tree"
	| "plant"
	| "zombie"
	| "doll"
	| "hair"
	| "face"
	| "weapon"
	| "smear"
	| "prop"
	| "pickup"
	| "projectile"
	| "effect"
	| "fort"
	| "ship"
	| "ground"
	| "letter"
	| "hud"
	| "film"
	| "none"
	| "unknown"

function SpriteKind.ofLayer(kind: string): string
	if string.find(kind, "weapon", 1, true) then
		return "weapon"
	end
	if kind == "smear" or string.sub(kind, 1, 6) == "smear:" then
		return "smear"
	end
	if kind == "eyes" or kind == "brows" or kind == "mouth" then
		return "face"
	end
	if
		kind == "hair"
		or kind == "tail"
		or kind == "rear-tail"
		or kind == "beard"
		or string.find(kind, "hair", 1, true)
		or string.find(kind, "tail", 1, true)
	then
		return "hair"
	end
	return "doll"
end

function SpriteKind.family(name: string): string
	if type(name) ~= "string" or name == "" then
		return "none"
	end
	if string.find(name, "^tree") then
		return "tree"
	end
	if string.find(name, "^plant") then
		return "plant"
	end
	if string.find(name, "^foe") then
		return "zombie"
	end
	if string.find(name, "^doll_weapon") or string.find(name, "^weapon") then
		return "weapon"
	end
	if string.find(name, "^hair_") then
		return "hair"
	end
	if string.find(name, "^doll_face_") then
		if string.find(name, "beard", 1, true) then
			return "hair"
		end
		return "face"
	end
	if string.find(name, "^doll_look_") then
		if string.find(name, "hair", 1, true) or string.find(name, "beard", 1, true) then
			return "hair"
		end
		return "face"
	end
	if string.find(name, "^doll_") then
		if
			string.find(name, "_hair", 1, true)
			or string.find(name, "_rear", 1, true)
			or string.find(name, "_tail", 1, true)
			or string.find(name, "_beard", 1, true)
		then
			return "hair"
		end
		if string.find(name, "_eyes", 1, true) or string.find(name, "_brows", 1, true) or string.find(name, "_mouth", 1, true) then
			return "face"
		end
		if string.find(name, "_weapon", 1, true) then
			return "weapon"
		end
		return "doll"
	end
	if string.find(name, "^prop_") or string.find(name, "^dprop_") then
		return "prop"
	end
	if string.find(name, "^slot_") then
		return "pickup"
	end
	if string.find(name, "^fort_") then
		return "fort"
	end
	if string.find(name, "^ship_") then
		return "ship"
	end
	if string.find(name, "^letter") then
		return "letter"
	end
	if
		string.find(name, "^engineer_")
		or string.find(name, "^carpenter_")
		or string.find(name, "^knight_")
		or string.find(name, "^mage")
		or string.find(name, "^cleric_")
		or string.find(name, "^barbarian_")
		or string.find(name, "^ranger_")
		or string.find(name, "^bard_")
	then
		return "film"
	end
	if string.find(name, "^ground") or name == "grass" or name == "snow" or name == "road" or name == "water" then
		return "ground"
	end
	if
		string.find(name, "^fire")
		or string.find(name, "^stream")
		or string.find(name, "^cast_")
		or string.find(name, "_hit", 1, true)
		or string.find(name, "^spark")
		or string.find(name, "^bolt")
	then
		return "effect"
	end
	-- Class idle/walk films (idle_0, mageidle_2). Never a tree, prop, or fort.
	if string.find(name, "idle", 1, true) or string.find(name, "walk", 1, true) then
		return "film"
	end
	return "unknown"
end

local ALIAS: { [string]: { [string]: boolean } } = {
	doll = { doll = true, face = true, film = true },
	pickup = { pickup = true, weapon = true, hud = true },
	projectile = { effect = true, weapon = true },
	effect = { effect = true },
	hud = { hud = true, pickup = true, letter = true },
	smear = { none = true, smear = true },
}

function SpriteKind.allows(owner: string, pic: string): boolean
	if owner == "" then
		return true
	end
	if owner == "smear" then
		return pic == "" or pic == nil
	end
	local fam = SpriteKind.family(pic)
	if fam == owner then
		return true
	end
	local extra = ALIAS[owner]
	if extra and extra[fam] then
		return true
	end
	return false
end

function SpriteKind.swap(owner: string, pic: string): string?
	if SpriteKind.allows(owner, pic) then
		return nil
	end
	return `{owner} part showing {SpriteKind.family(pic)} cell {pic}`
end

return SpriteKind
