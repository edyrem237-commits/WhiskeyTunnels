--!strict
-- Player object is the Knight's drawing card. HUD / satchel / pred read the held body.
-- Looks, clothes and pose used to draw a figure must belong to that figure, never the pilot.
local Looks = require("./Looks")

local PartyCard = {}

PartyCard.AWAY_Y = -1000

-- Attributes copied onto the Player for DRAWING the Knight (not the held companion).
PartyCard.drawNames = {
	"Looks",
	"Gender",
	"EqBody",
	"Block",
	"Crouch",
	"Sliding",
	"Face",
	"Torch",
	"Orb",
	"OrbKind",
	"Weapon",
}

function PartyCard.drawLooks(bodyLooks: string?, menuLooks: string?, gender: string?): string
	if type(bodyLooks) == "string" and bodyLooks ~= "" then
		return bodyLooks
	end
	if type(menuLooks) == "string" and menuLooks ~= "" then
		return menuLooks
	end
	return Looks.encode(Looks.blank(gender or "Male"))
end

-- 8a4ce51 publish: held looks written onto the Knight's Player object.
function PartyCard.mixedPlayerLooks(heldLooks: string?, knightLooks: string?): string
	if type(heldLooks) == "string" and heldLooks ~= "" then
		return heldLooks
	end
	return knightLooks or ""
end

function PartyCard.isParked(y: number): boolean
	return y < -500
end

-- Visible hair (or any overlay) at the held Humanoid while this figure's body is not there.
function PartyCard.looseAtHeld(
	layerY: number,
	layerX: number,
	layerZ: number,
	bodyX: number,
	bodyZ: number,
	heldX: number,
	heldZ: number,
	reach: number?
): boolean
	if PartyCard.isParked(layerY) then
		return false
	end
	local r = reach or 1
	local dHeld = math.abs(layerX - heldX) + math.abs(layerZ - heldZ)
	local bodyAtHeld = math.abs(bodyX - heldX) + math.abs(bodyZ - heldZ) < r
	return dHeld < r and not bodyAtHeld
end

function PartyCard.pictureHair(look: Looks.Look, dir: number): string?
	if Looks.hairOnFilm(look) then
		return nil
	end
	return Looks.pic("hair", look.hair, dir)
end

function PartyCard.pictureFace(look: Looks.Look, dir: number): { eyes: string?, mouth: string?, beard: string? }
	return {
		eyes = Looks.pic("eyes", look.eyes or "", dir),
		mouth = Looks.pic("mouth", look.mouth or "", dir),
		beard = Looks.pic("beard", look.beard or "none", dir),
	}
end

return PartyCard
