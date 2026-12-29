--!strict
-- Bard instruments (js/63-bard.js, bard in data/defaults.json). E cycles; hold LMB to play.
local INSTRUMENTS = {
	{ id = "lute", name = "Lute", kind = "song", buff = "guard", amount = 0.15, walk = 0.5, color = "#d9a860" },
	{ id = "snare", name = "Snare drum", kind = "rhythm", buff = "quick", amount = 0.15, walk = 1, color = "#c96a5a" },
	{ id = "protoguitar", name = "Protoguitar", kind = "song", buff = "power", amount = 0.15, walk = 0.5, color = "#d96a4a" },
	{ id = "fife", name = "Fife", kind = "rhythm", buff = "pace", amount = 0.2, walk = 1, color = "#8fc98a" },
	{ id = "protosax", name = "Protosax", kind = "song", buff = "thrift", amount = 0.2, walk = 0.5, color = "#6fb3d9" },
	{ id = "trumpet", name = "Trumpet", kind = "song", buff = "reach", amount = 0.2, walk = 0.5, color = "#f0d060" },
}

local RANGE = 8
local SONG_SECONDS = 3
local SONG_LASTS = 30
local BREAK_SHARE = 0.1
local XP_SHARE = 0.3

export type Inst = {
	id: string,
	name: string,
	kind: string,
	buff: string,
	amount: number,
	walk: number,
	color: string,
}

export type Tune = { buff: string, amount: number, left: number, kind: string }

local Bard = {}
Bard.range = RANGE
Bard.songSeconds = SONG_SECONDS
Bard.songLasts = SONG_LASTS
Bard.breakShare = BREAK_SHARE
Bard.xpShare = XP_SHARE

function Bard.list(): { Inst }
	return INSTRUMENTS
end

function Bard.at(index: number): Inst
	local i = ((index - 1) % #INSTRUMENTS) + 1
	return INSTRUMENTS[i]
end

function Bard.nextIndex(index: number): number
	return index % #INSTRUMENTS + 1
end

-- js/63-bard.js instrumentFor(buff)
function Bard.indexForBuff(buff: string): number
	for i, inst in INSTRUMENTS do
		if inst.buff == buff then
			return i
		end
	end
	return 1
end

function Bard.kindOf(index: number): string
	return Bard.at(index).kind
end

function Bard.of(m: { mind: { class: string }? }): boolean
	return m.mind ~= nil and m.mind.class == "bard"
end

-- One song or rhythm on a listener. Songs last songLasts after the play; rhythms last while played.
function Bard.apply(tunes: { [string]: Tune }, inst: Inst, playing: boolean)
	local left = if inst.kind == "song" then SONG_LASTS else 0.15
	local old = tunes[inst.buff]
	if old and old.amount >= inst.amount and old.left > 0.05 and not playing then
		return
	end
	tunes[inst.buff] = { buff = inst.buff, amount = inst.amount, left = left, kind = inst.kind }
end

function Bard.amount(tunes: { [string]: Tune }?, buff: string): number
	if not tunes then
		return 0
	end
	local t = tunes[buff]
	if t and t.left > 0 then
		return t.amount
	end
	return 0
end

function Bard.tick(tunes: { [string]: Tune }, dt: number)
	for id, t in tunes do
		t.left -= dt
		if t.left <= 0 then
			tunes[id] = nil
		end
	end
end

return Bard
