--!strict
-- How many world sprites Load must mint so a late-wave fight never Instance.new.
-- CLI-safe; the client fills Panels / Fog / Effects from these numbers.
local Doll = require("./Doll")
local Waves = require("./Waves")
local Numbers = require("./data/Numbers")

local WarmPool = {}

-- Extra smear strips on a swing (DollDraw keys smear:1..n). Budget a few spare.
WarmPool.SMEAR = 8
-- Corpse panels kept after a kill (Death.duration ~1s; a splash can drop many).
WarmPool.BODIES = 48
-- Spell films + stream blobs + shots + fires. Effects.MOST is 240 live pictures.
WarmPool.FILMS = 80
WarmPool.BLOBS = 160
-- Trees in the isometric window (ROUND 17, DOWN 11, |dx-dy|<21).
WarmPool.TREES = 180
-- Fog strips after greedy merge. Window is hundreds of tiles; strips are tens.
WarmPool.FOG = 96
-- Hurt-zombie HP bars. Full health has none; only a slice of the horde is wounded.
WarmPool.HP_BARS = 48
-- Built walls / engineer guns on screen at once.
WarmPool.FORTS = 32
-- Dust / burst / wade-ring Parts (Effects.burst cap 96, rings 24).
WarmPool.DUST = 96
WarmPool.RINGS = 24

function WarmPool.zombies(): number
	return (Numbers.waves.maxAlive :: number) or Waves.alive(20)
end

function WarmPool.dolls(partyN: number): number
	return Doll.instanceBudget(partyN) + WarmPool.SMEAR
end

function WarmPool.effects(): number
	return WarmPool.FILMS + WarmPool.BLOBS
end

-- World sprite Parts minted during Load (not Fog/HP-bar/GUI).
function WarmPool.playPanels(partyN: number): number
	return WarmPool.zombies()
		+ WarmPool.BODIES
		+ WarmPool.dolls(partyN)
		+ WarmPool.effects()
		+ WarmPool.TREES
		+ WarmPool.FORTS
end

export type Mock = {
	made: number,
	spare: { number },
	live: number,
	writes: number,
	moved: number,
}

function WarmPool.mock(): Mock
	return { made = 0, spare = {}, live = 0, writes = 0, moved = 0 }
end

function WarmPool.take(m: Mock): number
	local id = table.remove(m.spare)
	if id then
		m.live += 1
		return id
	end
	m.made += 1
	m.live += 1
	return m.made
end

function WarmPool.give(m: Mock, id: number)
	m.live -= 1
	table.insert(m.spare, id)
end

function WarmPool.fill(m: Mock, n: number)
	local got = table.create(n)
	for i = 1, n do
		got[i] = WarmPool.take(m)
	end
	for i = n, 1, -1 do
		WarmPool.give(m, got[i])
	end
end

-- Old path: mint on first use of each of `need` sprites, then reuse.
function WarmPool.growThenFight(need: number, frames: number, live: number): Mock
	local m = WarmPool.mock()
	local held = table.create(live)
	for i = 1, need do
		held[i] = WarmPool.take(m)
	end
	for _ = 1, frames do
		for i = 1, live do
			m.writes += 1
			m.moved += 1
			held[i] = held[i]
		end
	end
	return m
end

-- New path: fill during Load, then the same fight must not mint.
function WarmPool.warmThenFight(need: number, frames: number, live: number): Mock
	local m = WarmPool.mock()
	WarmPool.fill(m, need)
	local held = table.create(live)
	for i = 1, live do
		held[i] = WarmPool.take(m)
	end
	for _ = 1, frames do
		for i = 1, live do
			m.writes += 1
			m.moved += 1
		end
	end
	return m
end

return WarmPool
