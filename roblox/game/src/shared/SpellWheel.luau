--!strict
-- Eight-slot spell wheel layout (js/09-spellwheel.js). Shared so tests can cover it.
local Numbers = require("./data/Numbers")

local N = (Numbers :: any).spellSlots or 8
-- Web tiles are 108×46. Radius 176 leaves a gap between neighbours so the boxes do not overlap.
local WHEEL_RX, WHEEL_RY = 176, 176
local TILE_W, TILE_H = 108, 46

local SpellWheel = {}

function SpellWheel.slotCount(): number
	return N
end

function SpellWheel.tileSize(): (number, number)
	return TILE_W, TILE_H
end

function SpellWheel.radius(): (number, number)
	return WHEEL_RX, WHEEL_RY
end

function SpellWheel.parse(csv: string?): { string? }
	if type(csv) ~= "string" or csv == "" then
		local out = table.create(N)
		for i = 1, N do
			out[i] = nil
		end
		return out
	end
	local parts = string.split(csv, ",")
	local n = math.max(N, #parts)
	local out = table.create(n)
	for i = 1, n do
		local s = parts[i]
		out[i] = if s and s ~= "" then s else nil
	end
	return out
end

function SpellWheel.encode(slots: { string? }): string
	local n = math.max(N, #slots)
	local parts: { string } = {}
	for i = 1, n do
		local id = slots[i]
		table.insert(parts, if id and id ~= "" then id else "")
	end
	while #parts > N and parts[#parts] == "" do
		table.remove(parts)
	end
	return table.concat(parts, ",")
end

function SpellWheel.angle(i: number, count: number): number
	return -math.pi / 2 + ((i - 1) / count) * math.pi * 2
end

-- Slot index 0..count-1, or -1 for centre / none.
function SpellWheel.hover(mx: number, my: number, cx: number, cy: number, count: number): number
	if count < 1 then
		return -1
	end
	local dx = (mx - cx) / (WHEEL_RX / WHEEL_RY)
	local dy = my - cy
	if math.sqrt(dx * dx + dy * dy) < 46 then
		return -1
	end
	local a = math.atan2(dy, dx)
	local t = ((a + math.pi / 2) / (math.pi * 2)) * count
	return ((math.round(t) % count) + count) % count
end

-- Next filled place after `from` (1-based). Same spell comes back if it is the only one.
function SpellWheel.cycle(slots: { string? }, from: number): (string?, number)
	local n = math.max(SpellWheel.slotCount(), #slots)
	local start = if from >= 1 then from else 0
	for i = 1, n do
		local idx = (start + i - 1) % n + 1
		local id = slots[idx]
		if id and id ~= "" then
			return id, idx
		end
	end
	return nil, start
end

function SpellWheel.layout(cx: number, cy: number, count: number): { { x: number, y: number } }
	local k = if count > 8 then count / 8 else 1
	local rx, ry = WHEEL_RX * k, WHEEL_RY * k
	local out = table.create(count)
	for i = 1, count do
		local a = SpellWheel.angle(i, count)
		out[i] = { x = cx + math.cos(a) * rx, y = cy + math.sin(a) * ry }
	end
	return out
end

return SpellWheel