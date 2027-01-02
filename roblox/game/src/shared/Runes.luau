--!strict
-- Mage Musketeer runes on a loaded musket (js/27-runes.js). Inscribing takes RUNES.time (5 s);
-- a shot spends up to three, in any mix.
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

local MAX = 3
local TIME = 5
local KINDS = { "explode", "pierce", "volley" }
local VOLLEY = { balls = 5, more = 2, through = 2 }
local PIERCE = { through = 3 }
local EXPLODE = { radius = 2, more = 0.5 }

export type State = { list: { string }, act: string, t: number, dur: number, queued: string }

local Runes = {}

function Runes.kinds(): { string }
	return KINDS
end

function Runes.time(): number
	return TIME
end

function Runes.mage(m: { subclass: string? }): boolean
	return m.subclass == "mage_musketeer"
end

function Runes.new(list: { string }?): State
	return { list = list or {}, act = "", t = 0, dur = 0, queued = "" }
end

function Runes.of(m: { runes: State?, subclass: string? }): State?
	if not Runes.mage(m) then
		return nil
	end
	return m.runes
end

function Runes.count(list: { string }, id: string): number
	local n = 0
	for _, r in list do
		if r == id then
			n += 1
		end
	end
	return n
end

function Runes.inscribe(st: State, id: string): boolean
	if st.act ~= "" or #st.list >= MAX then
		return false
	end
	local ok = false
	for _, k in KINDS do
		if k == id then
			ok = true
			break
		end
	end
	if not ok then
		return false
	end
	st.act, st.t, st.dur, st.queued = id, TIME, TIME, ""
	return true
end

function Runes.step(st: State, dt: number)
	if st.act == "" then
		return
	end
	st.t -= dt
	if st.t > 0 then
		return
	end
	table.insert(st.list, st.act)
	local next = st.queued
	st.act, st.queued, st.t, st.dur = "", "", 0, 0
	if next ~= "" and #st.list < MAX then
		Runes.inscribe(st, next)
	end
end

function Runes.spend(st: State): { explode: number, pierce: number, volley: number }
	local out = { explode = 0, pierce = 0, volley = 0 }
	for _, r in st.list do
		if r == "explode" then
			out.explode += 1
		elseif r == "pierce" then
			out.pierce += 1
		elseif r == "volley" then
			out.volley += 1
		end
	end
	table.clear(st.list)
	st.act, st.queued = "", ""
	return out
end

function Runes.volleyCount(spent: { volley: number }): number
	if spent.volley <= 0 then
		return 1
	end
	return VOLLEY.balls + VOLLEY.more * (spent.volley - 1)
end

function Runes.pierceExtra(spent: { pierce: number, volley: number? }): number
	return spent.pierce * PIERCE.through + (if (spent.volley or 0) > 0 then VOLLEY.through else 0)
end

function Runes.explodeRadius(spent: { explode: number }): number
	return if spent.explode > 0 then EXPLODE.radius + EXPLODE.more * (spent.explode - 1) else 0
end

function Runes.canInscribe(m: { weapon: string?, mind: any?, loads: any?, subclass: string? }): boolean
	if not Runes.mage(m) or Gear.shape(m) ~= "musket" then
		return false
	end
	local loads = m.loads
	if loads and loads[Gear.weaponOf(m)] then
		return false
	end
	return true
end

return Runes
