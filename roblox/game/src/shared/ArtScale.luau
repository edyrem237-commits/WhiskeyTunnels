--!strict
-- World sizes for filmed sprites vs paper dolls, and which atlas sheets may
-- paint the floor. Studio showed outfit mosaics on grass because Atlas.grounds
-- pointed at packed sprite sheets, and party dolls 2–3× zombies because the
-- 128×192 doll canvas was mapped with film STUDS_PER_PIXEL (no Dolls.scale).
local Config = require("./Config")
local DollPose = require("./DollPose")
local Atlas = require("./data/Atlas")

local ArtScale = {}

-- Web tile is 88 px corner to corner; Config.tile studs on the diamond.
ArtScale.SPP = Config.tile * math.sqrt(2) / 88
ArtScale.ART_H = DollPose.artH
-- js/12-actors.js baseH: party 30*ZS, zombie 24*ZS.
ArtScale.PARTY_H = 30
ArtScale.ZOMBIE_H = 24

function ArtScale.artH(p: { number }): number
	return p[5] / (p[8] or 1)
end

function ArtScale.packedStuds(p: { number }): number
	return ArtScale.artH(p) * ArtScale.SPP
end

function ArtScale.zombiePic(): { number }?
	return Atlas.pics["foe0_00_idle0"] or Atlas.pics["foe0_00_0"]
end

function ArtScale.zombieArtHeight(): number
	local p = ArtScale.zombiePic()
	if not p then
		return 86.5
	end
	return ArtScale.artH(p)
end

-- Film zombies are the live size reference. A 192-px doll canvas must shrink
-- so party reads ~30/24 of a zombie (web baseH), not 192/zombieArt (~2–3×).
function ArtScale.dollWorld(): number
	return (ArtScale.zombieArtHeight() * ArtScale.PARTY_H / ArtScale.ZOMBIE_H) / ArtScale.ART_H
end

function ArtScale.dollStuds(p: { number }): number
	return ArtScale.packedStuds(p) * ArtScale.dollWorld()
end

-- Ground Texture must be a dedicated 256×256 sheet with no sprite cells.
-- squeezeAtlas once copied a ~1000×800 outfit sheet onto grass=13.
function ArtScale.groundSheetOk(width: number, height: number, hasPics: boolean): boolean
	return width == 256 and height == 256 and not hasPics
end

function ArtScale.sheetHasPics(n: number): boolean
	for _, p in Atlas.pics do
		if p[1] == n then
			return true
		end
	end
	return false
end

function ArtScale.treeName(name: string): boolean
	return string.find(name, "^tree") ~= nil
end

-- Web js/24-characters.js DIRSYM / js/14-hud.js cursor box. Not debug gizmos.
ArtScale.DIR_SYM = { "<", ">", "^", "v" }

function ArtScale.dirSym(side: number): string
	local i = (math.floor(side) % 4) + 1
	return ArtScale.DIR_SYM[i]
end

return ArtScale
