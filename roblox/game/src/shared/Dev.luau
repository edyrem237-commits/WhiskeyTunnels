--!strict
-- F4 / DEV kit (web js/52-devlab.js). Server-authoritative. Does not write saves.
-- Off: gameplay is unchanged. On: god mode refills the party each step, and All spells
-- unlocks every web spell on the body you hold, including class/level locks.
local Common = require("./Common")
local Magic = require("./Magic")

type Member = Common.Member

local Dev = {}

local function blankMind(): Common.Mind
	return {
		class = "mage",
		think = 0,
		cast = 0,
		item = 0,
		potions = 0,
		foe = nil,
		foeAt = 0,
		guessFor = nil,
		dodge = nil,
		patient = nil,
		lifting = nil,
		prayer = 0,
		cooldowns = {},
		stream = nil,
		dash = nil,
		rage = 0,
		rageLeft = 0,
		forward = 0,
		sideways = 0,
		covered = 0,
		pushX = 0,
		pushY = 0,
	}
end

-- A caster that is not a companion: knights can hold spells without becoming AI.
function Dev.ensureCaster(m: Member): Common.Mind
	if m.mind then
		return m.mind
	end
	local had = (m :: any).castMind :: Common.Mind?
	if had then
		return had
	end
	local mind = blankMind()
	local mm = m :: any
	mm.castMind = mind
	return mind
end

function Dev.caster(m: Member): Common.Mind?
	return m.mind or ((m :: any).castMind :: Common.Mind?)
end

-- The web game has no dev kit for players, so here it opens only in Studio or for the
-- game's owner: the creating account, or rank 255 in the creating group.
function Dev.allowed(studio: boolean, userId: number, creatorId: number, groupRank: number?): boolean
	if studio then
		return true
	end
	if groupRank ~= nil then
		return groupRank == 255
	end
	return creatorId > 0 and userId == creatorId
end

function Dev.spellIds(): { string }
	return Magic.ids()
end

-- Learn every spell the web lab's All spells button would. Does not change balance numbers.
function Dev.unlockAll(m: Member): number
	local mm = m :: any
	mm.devSpells = true
	m.stats.spells = m.stats.spells or {}
	local n = 0
	for _, id in Magic.ids() do
		m.stats.spells[id] = true
		n += 1
	end
	Dev.ensureCaster(m)
	if m.maxMana < 80 then
		m.maxMana = 80
	end
	m.mana = m.maxMana
	m.slots = nil
	return n
end

function Dev.tick(members: { Member })
	for _, m in members do
		if not m.dead and m.down <= 0 then
			m.hp = m.maxHp
			m.stamina = m.maxStamina
			m.mana = m.maxMana
			m.burn = 0
			m.stun = 0
			m.infection = 0
			m.slow = 0
		end
	end
end

function Dev.godNews(on: boolean): { any }
	return { "god", if on then 1 else 0 }
end

function Dev.note(): string
	return "God mode keeps the party full. All spells unlocks every web spell on the body you hold. F4 hides. Does not write saves."
end

return Dev
