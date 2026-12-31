--!strict
-- Last ~20 combat events for F3. Each hurt/hit names kind + source.

local CombatLog = {}

export type Event = {
	ev: string,
	kind: string,
	src: number?,
	dst: number?,
	dmg: number?,
	seq: number?,
	miss: number?,
}

local RING = 20
local rows: { Event } = {}

function CombatLog.clear()
	table.clear(rows)
end

function CombatLog.push(ev: Event)
	table.insert(rows, ev)
	while #rows > RING do
		table.remove(rows, 1)
	end
end

function CombatLog.rows(): { Event }
	return rows
end

local function who(id: number?): string
	if type(id) ~= "number" then
		return "?"
	end
	if id < 0 then
		return `c{id}`
	end
	if id == 0 then
		return "-"
	end
	return tostring(id)
end

function CombatLog.line(ev: Event): string
	local kind = ev.kind
	if ev.ev == "hurt" then
		if kind == "bite" then
			return `hurt bite {who(ev.dst)} from z{who(ev.src)}`
		end
		if ev.src and ev.src ~= 0 then
			return `hurt {kind} {who(ev.dst)} src {who(ev.src)}`
		end
		return `hurt {kind} {who(ev.dst)}`
	end
	if ev.ev == "hit" then
		local seq = if ev.seq then ` seq={ev.seq // 1}` else ""
		return `hit {kind} {who(ev.src)} on z{who(ev.dst)}{seq}`
	end
	if ev.ev == "miss" then
		local miss = ev.miss or 0
		local seq = if ev.seq then ` seq={ev.seq // 1}` else ""
		return `miss {kind} {who(ev.src)}{seq} reach+{string.format("%.2f", miss)}`
	end
	if ev.ev == "refuse" then
		return `refuse {who(ev.dst)} {kind}`
	end
	return `{ev.ev} {kind}`
end

function CombatLog.format(): string
	if #rows == 0 then
		return "combat  (empty)"
	end
	local lines = { "combat" }
	for _, ev in rows do
		table.insert(lines, CombatLog.line(ev))
	end
	return table.concat(lines, "\n")
end

return CombatLog
