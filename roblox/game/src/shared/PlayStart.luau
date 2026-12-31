--!strict
-- One click path for the boot menu and the rest-phase map bar. Client, server, and tests
-- call the same functions so a button cannot "work" in isolation and fail in the place.
-- Host checks use the Knight's user id, never the body currently piloted with ~.
--
-- Do not require Game here. The client loads this module during boot. Requiring Game compiled
-- the whole --!native sim on the LocalScript (67c0f42) and Studio sat on the 3D field with no
-- HUD, sprites, or loading text.

local Boot = require("./Boot")
local Doll = require("./Doll")
local DollPose = require("./DollPose")
local Gear = require("./Gear")
local Looks = require("./Looks")
local MenuParty = require("./MenuParty")
local OutfitDiff = require("./OutfitDiff")
local WeaponPose = require("./WeaponPose")
local WarmPool = require("./WarmPool")

local PlayStart = {}

-- Luau CLI has no io; tests and tools/check-roblox-data.js enforce this.
PlayStart.CLIENT_SAFE = true
PlayStart.MENU = { "waves", "islands", "delve" }
PlayStart.MAP_BAR = { "field", "islands", "delve" }

PlayStart.packFor = Boot.packFor
PlayStart.needsShips = Boot.needsShips
PlayStart.artModes = Boot.artModes
PlayStart.label = Boot.label

-- Carpenter film is its own pack. Only the active party's carpenter needs it at Play.
function PlayStart.needsCarpenter(party: string?): boolean
	local spec = if type(party) == "string" then MenuParty.decode(party) else nil
	if not spec then
		return false
	end
	for _, m in spec.members do
		if m.subclass == "carpenter" or m.class == "carpenter" then
			return true
		end
	end
	return false
end

function PlayStart.memberLooks(party: string?): { string }
	local spec = if type(party) == "string" then MenuParty.decode(party) else nil
	if not spec then
		return {}
	end
	local out: { string } = {}
	for _, m in spec.members do
		table.insert(out, m.looks)
	end
	return out
end

-- 2D weapon atlas cells for the active party (Play pre-warm). Never hair.
function PlayStart.weaponPics(party: string?): { string }
	local spec = if type(party) == "string" then MenuParty.decode(party) else nil
	if not spec then
		return {}
	end
	local out: { string } = {}
	local seen: { [string]: boolean } = {}
	for _, m in spec.members do
		local id = Gear.defaultWeapon({ mind = { class = m.subclass or m.class } })
		local item = Gear.item(id)
		local shape = if item then item.shape else "sword"
		local pic = WeaponPose.resolvePic(shape, 0, id)
		if WeaponPose.picOk(pic) and not seen[pic] then
			seen[pic] = true
			table.insert(out, pic)
		end
	end
	return out
end

-- T2+ dye keys for the active party. T1 film that already matches is nil (no job).
function PlayStart.clothesKeys(party: string?): { string }
	local spec = if type(party) == "string" then MenuParty.decode(party) else nil
	if not spec then
		return {}
	end
	local out: { string } = {}
	local seen: { [string]: boolean } = {}
	for _, m in spec.members do
		local look = Looks.decode(m.looks)
		local key = OutfitDiff.clothesKey(m.class, nil, Looks.feminine(look))
		if key and not seen[key] then
			seen[key] = true
			table.insert(out, key)
		end
	end
	return out
end

-- Idle doll cells for the active party so the first in-match plan does not unpack.
function PlayStart.dollPics(party: string?): { string }
	local spec = if type(party) == "string" then MenuParty.decode(party) else nil
	if not spec then
		return {}
	end
	local out: { string } = {}
	local seen: { [string]: boolean } = {}
	for i, m in spec.members do
		local look = Looks.decode(m.looks)
		local plan = Doll.plan({
			face = math.pi * 0.5,
			stride = 0,
			clock = 1.6,
			still = true,
			cid = m.class,
			hp = 1,
			partyIndex = i - 1,
		}, DollPose.newState(), {
			className = m.class,
			subclass = m.subclass,
			feminine = Looks.feminine(look),
			tier = 1,
			customHair = not Looks.hairOnFilm(look, m.class),
			hair = look.hair,
			eyes = look.eyes,
			mouth = look.mouth,
			beard = look.beard,
		})
		for _, layer in plan.layers do
			local pic = layer.pic
			if type(pic) == "string" and pic ~= "" and not seen[pic] then
				seen[pic] = true
				table.insert(out, pic)
			end
		end
	end
	return out
end

function PlayStart.poolNeed(partyN: number?): number
	return WarmPool.playPanels(partyN or 4)
end

-- Sheet packs to finish behind the loading overlay before Wave 1. Never includes
-- the full 150-hairstyle `looks` catalog (that unpacks when Character Creator opens).
function PlayStart.warmModes(mode: string, party: string?): { string }
	local list = table.clone(Boot.artModes(mode))
	if PlayStart.needsCarpenter(party) then
		table.insert(list, "carpenter")
	end
	return list
end

export type Run = {
	hostIdOf: (any, any?) -> number?,
	beginPlay: (any, string, number?) -> boolean,
	startDelve: (any, number?) -> boolean,
	setMap: (any, string, number?) -> boolean,
	memberFor: (any, number) -> any,
	reviveParty: (any, any) -> boolean,
	applyMenuParty: ((any, string) -> boolean)?,
}

PlayStart.encodeParty = MenuParty.encode
PlayStart.decodeParty = MenuParty.decode
PlayStart.fromMenu = MenuParty.fromMenu

-- The player who joined first (the Knight), not whoever ~ is holding.
function PlayStart.hostAllows(g: Run, userId: number): boolean
	return g:hostIdOf() == userId
end

-- Boot menu: Waves, The Islands, or Dungeons. Waits until this call before the rest timer starts.
-- `party` is MenuParty.encode of the host's chosen classes; guests cannot start.
function PlayStart.begin(g: Run, userId: number, id: string, party: string?): boolean
	if not PlayStart.hostAllows(g, userId) then
		return false
	end
	local seed: number? = nil
	if type(party) == "string" and party ~= "" then
		local spec = MenuParty.decode(party)
		if not spec then
			return false
		end
		id = spec.mode
		seed = spec.seed
		if g.applyMenuParty and not g:applyMenuParty(party) then
			return false
		end
	end
	return g:beginPlay(id, seed)
end

-- In-game rest picker. Same host rule as begin, so ~ does not silently eat the click.
function PlayStart.pickMap(g: Run, userId: number, id: string): boolean
	if not PlayStart.hostAllows(g, userId) then
		return false
	end
	if id == "delve" then
		return g:startDelve()
	end
	return g:setMap(id)
end

-- The widget the HUD fires: menu / mapBar / revive. Tests press the same names the buttons use.
function PlayStart.click(g: Run, userId: number, where: string, id: string?): boolean
	if where == "menu" then
		return PlayStart.begin(g, userId, id or "waves")
	end
	if where == "mapBar" then
		return PlayStart.pickMap(g, userId, id or "field")
	end
	if where == "revive" then
		local m = g:memberFor(userId)
		if not m then
			return false
		end
		return g:reviveParty(m)
	end
	return false
end

return PlayStart
