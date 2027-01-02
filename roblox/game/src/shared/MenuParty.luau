--!strict
-- Party the boot menu sends with Play. Client, server, and tests share the same
-- allowed list so a chosen class cannot "work" on the menu and fail in the run.
local Looks = require("./Looks")

local MenuParty = {}

MenuParty.CLIENT_SAFE = true

MenuParty.MODES = { waves = true, islands = true, delve = true }
MenuParty.MAPS = { field = true, islands = true }
-- Web PARTY_MAX (js/02-core.js). Independent of Config.maxPlayers (human seats on a Roblox server).
MenuParty.MAX = 7

-- Open Waves / Dungeons roster, plus the Knight the player starts as.
MenuParty.CLASSES = {
	knight = true,
	mage = true,
	cleric = true,
	barbarian = true,
	ranger = true,
	engineer = true,
	bard = true,
}

-- Subclass id -> parent kit. A class with no subclass maps to itself.
MenuParty.PARENT = {
	knight = "knight",
	mage = "mage",
	cleric = "cleric",
	nun = "cleric",
	barbarian = "barbarian",
	ranger = "ranger",
	bowman = "ranger",
	musketeer = "ranger",
	mage_musketeer = "ranger",
	engineer = "engineer",
	glyph_engineer = "engineer",
	carpenter = "engineer",
	bard = "bard",
}

export type Member = { class: string, subclass: string, looks: string }
export type Spec = { mode: string, map: string, members: { Member }, seed: number? }

-- A subclass goes by its own name; a plain class keeps the kit's.
local TITLES: { [string]: string } = {
	nun = "Nun",
	bowman = "Bowman",
	musketeer = "Musketeer",
	mage_musketeer = "Mage Musketeer",
	glyph_engineer = "Glyph Engineer",
	carpenter = "Carpenter",
}

function MenuParty.title(subclass: string?, otherwise: string): string
	return TITLES[subclass or ""] or otherwise
end

function MenuParty.parentOf(id: string): string
	return MenuParty.PARENT[id] or id
end

function MenuParty.allowed(id: string): boolean
	return MenuParty.PARENT[id] ~= nil or MenuParty.CLASSES[id] == true
end

function MenuParty.looksOf(coded: string?): string
	return Looks.encode(Looks.decode(coded))
end

function MenuParty.blankMember(classId: string, looks: string?): Member
	local parent = MenuParty.parentOf(classId)
	return {
		class = if MenuParty.CLASSES[parent] then parent else "knight",
		subclass = if MenuParty.allowed(classId) then classId else parent,
		looks = MenuParty.looksOf(looks),
	}
end

function MenuParty.fromMenu(
	mode: string,
	mapId: string,
	party: { { class: string, subclass: string?, looks: string? } },
	seed: number?
): Spec
	local members: { Member } = {}
	for i, slot in party do
		if i > MenuParty.MAX then
			break
		end
		local id = slot.subclass or slot.class
		table.insert(members, MenuParty.blankMember(id, slot.looks))
	end
	if #members == 0 then
		table.insert(members, MenuParty.blankMember("knight"))
	end
	local map = if mapId == "islands" then "islands" else "field"
	local play = mode
	if mode == "waves" and map == "islands" then
		play = "islands"
	elseif mode ~= "delve" then
		play = "waves"
	end
	local land = if type(seed) == "number" then math.clamp(math.floor(seed), 1, 2147483646) else 7
	return { mode = play, map = map, members = members, seed = land }
end

function MenuParty.encode(spec: Spec): string
	local seed = spec.seed or 7
	local lines = { `{spec.mode} {spec.map} {#spec.members} {seed}` }
	for _, m in spec.members do
		table.insert(lines, `{m.class} {m.subclass} {m.looks}`)
	end
	return table.concat(lines, "\n")
end

function MenuParty.decode(raw: string?): Spec?
	if type(raw) ~= "string" or raw == "" then
		return nil
	end
	local lines = string.split(raw, "\n")
	local head = lines[1]
	if not head then
		return nil
	end
	local mode, map, countS, seedS = string.match(head, "^(%S+)%s+(%S+)%s+(%d+)%s*(%d*)$")
	if not mode or not MenuParty.MODES[mode] or not map or not MenuParty.MAPS[map] then
		return nil
	end
	local n = math.clamp(tonumber(countS) or 0, 1, MenuParty.MAX)
	local seed = math.clamp(tonumber(seedS) or 7, 1, 2147483646)
	local members: { Member } = {}
	for i = 2, math.min(#lines, n + 1) do
		local classId, sub, looks = string.match(lines[i], "^(%S+)%s+(%S+)%s+(.*)$")
		if not classId or not MenuParty.allowed(classId) or not sub or not MenuParty.allowed(sub) then
			return nil
		end
		local parent = MenuParty.parentOf(sub)
		if not MenuParty.CLASSES[parent] then
			return nil
		end
		if MenuParty.parentOf(classId) ~= parent and classId ~= parent then
			return nil
		end
		table.insert(members, {
			class = parent,
			subclass = sub,
			looks = MenuParty.looksOf(looks),
		})
	end
	if #members == 0 then
		return nil
	end
	return { mode = mode, map = map, members = members, seed = seed }
end

return MenuParty
