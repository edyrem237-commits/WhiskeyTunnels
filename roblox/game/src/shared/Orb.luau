--!strict
-- Mage ball of light: js/03-party.js orbUser / fireFocused / orbOf. CLI-safe.
local Orb = {}

-- Spell id -> element, from js/01-config.js MAGIC_CATEGORIES (same list Skills uses).
local ELEMENT: { [string]: string } = {}
local CATS: { { id: string, spells: { string } } } = {
	{ id = "fire", spells = { "fire_bolt", "firebolt", "fireball", "firewall" } },
	{ id = "clerical", spells = { "simple_heal", "fatigue_sapping", "healing_prayer", "big_heal", "smite" } },
	{ id = "water", spells = { "water" } },
	{ id = "air", spells = { "air" } },
	{ id = "earth", spells = { "earth" } },
}
for _, cat in CATS do
	for _, id in cat.spells do
		ELEMENT[id] = cat.id
	end
end

function Orb.elementOf(id: string): string?
	return ELEMENT[id]
end

-- Web: party member whose class is mage, or subclass mage_musketeer (player or companion).
function Orb.user(m: any): boolean
	if not m then
		return false
	end
	local cls = if m.mind then m.mind.class else nil
	if cls == "mage" then
		return true
	end
	if m.subclass == "mage_musketeer" then
		return true
	end
	-- A mage with no mind (tests / parked body that still has kit.class).
	if m.kit and m.kit.name == "Wandering Mage" then
		return true
	end
	return false
end

-- Web fireFocused: fire is the element this member has more spells of than any other.
function Orb.fireFocused(m: any): boolean
	local n: { [string]: number } = {}
	local function add(id: any)
		if type(id) ~= "string" or id == "" then
			return
		end
		local el = ELEMENT[id]
		if el then
			n[el] = (n[el] or 0) + 1
		end
	end
	if m.slots then
		for _, id in m.slots do
			add(id)
		end
	end
	local book = if m.stats then m.stats.spells else nil
	if book then
		for id, on in book do
			if on then
				add(id)
			end
		end
	end
	local fire = n.fire or 0
	if fire == 0 then
		return false
	end
	for el, c in n do
		if el ~= "fire" and c >= fire then
			return false
		end
	end
	return true
end

-- 'fire' or 'white' while a ball of light follows m, else nil. Needs lamp on.
function Orb.of(m: any): string?
	if not m or m.lamp ~= true or not Orb.user(m) then
		return nil
	end
	return if Orb.fireFocused(m) then "fire" else "white"
end

-- Trail target in tiles (js/13-anim.js drawOrb).
function Orb.target(face: number, x: number, y: number): (number, number)
	return x - math.cos(face) * 0.35 - 0.45, y - math.sin(face) * 0.35 + 0.45
end

-- Screen bob in web pixels (× ZS later). Pulse is the radius wobble.
function Orb.bob(time: number, x: number, fire: boolean): (number, number)
	local bob = math.sin(time * 2.6 + x) * 3
	local pulse = math.sin(time * (if fire then 13 else 3)) * (if fire then 0.6 else 0.3)
	return bob, pulse
end

-- White light casts no warm tint (js/12-light.js eachLight heat=0).
function Orb.heat(kind: string?): number
	if kind == "fire" then
		return 0.8
	end
	return 0
end

function Orb.rgb(kind: string): { number }
	if kind == "fire" then
		return { 255, 138, 61 }
	end
	return { 207, 224, 255 }
end

function Orb.lightRgb(kind: string): { number }
	if kind == "fire" then
		return { 255, 150, 50 }
	end
	return { 220, 235, 255 }
end

return Orb
