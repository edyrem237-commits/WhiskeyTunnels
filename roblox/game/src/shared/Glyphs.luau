--!strict
-- Mage glyphs (js/51-glyphcast.js). Q picks Light, Dark or Crossed Eight; click a tile to land it
-- or hold to leave a floor trap (3 at most). Drawing accuracy is 1 on Roblox (no stroke page).
local Numbers = require("./data/Numbers")
local Common = require("./Common")

local GL = (Numbers :: any).glyphs or {
	minAccuracy = 0.45,
	powerMin = 0.6,
	powerMax = 1.7,
	light = { mana = 8, damage = 16, radius = 3, stun = 0.6, undeadMultiplier = 2 },
	dark = { mana = 8, damage = 14, drain = 0.5, drainHits = 3, radius = 2.8 },
	cross_eight = { mana = 12, damage = 24, radius = 3.2, stun = 0.9, undeadMultiplier = 1.5 },
	trap = { max = 3, armTime = 0.5, trigger = 0.9 },
}

export type Trap = { el: string, x: number, y: number, by: Common.Member, arm: number, power: number }

local KINDS = { "light", "dark", "cross_eight" }

local Glyphs = {}

function Glyphs.kinds(): { string }
	return KINDS
end

function Glyphs.has(m: { mind: any?, subclass: string? }): boolean
	local cls = if m.mind then m.mind.class else m.subclass
	return cls == "mage"
end

function Glyphs.spec(el: string): any
	return (GL :: any)[el]
end

function Glyphs.next(el: string?): string
	local now = el or KINDS[#KINDS]
	for i, id in KINDS do
		if id == now then
			return KINDS[i % #KINDS + 1]
		end
	end
	return KINDS[1]
end

function Glyphs.pay(m: Common.Member, el: string): boolean
	local s = Glyphs.spec(el)
	if not s then
		return false
	end
	local mana = s.mana or 8
	if m.mana < mana then
		return false
	end
	m.mana -= mana
	return true
end

function Glyphs.power(): number
	return (GL.powerMax or 1.7)
end

function Glyphs.undead(z: Common.Zombie): boolean
	return z.kind.undead == true or z.name == "zombie" or string.find(z.name, "skeleton", 1, true) ~= nil or z.name == "undead"
end

return Glyphs
