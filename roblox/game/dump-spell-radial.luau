--!strict
-- Layout dump for tools/roblox-spell-radial-preview.py (js/09-spellwheel.js numbers).
local SpellWheel = require("./src/shared/SpellWheel")

local function esc(s: string): string
	return (string.gsub(s, '[\\"]', { ["\\"] = "\\\\", ['"'] = '\\"' }))
end

local function dump(v: any): string
	local t = type(v)
	if t == "nil" then
		return "null"
	elseif t == "boolean" then
		return if v then "true" else "false"
	elseif t == "number" then
		return tostring(v)
	elseif t == "string" then
		return '"' .. esc(v) .. '"'
	elseif t == "table" then
		local isArr = v[1] ~= nil
		if isArr then
			local parts = {}
			for i = 1, #v do
				table.insert(parts, dump(v[i]))
			end
			return "[" .. table.concat(parts, ",") .. "]"
		end
		local parts = {}
		for k, val in v do
			table.insert(parts, '"' .. esc(tostring(k)) .. '":' .. dump(val))
		end
		return "{" .. table.concat(parts, ",") .. "}"
	end
	return "null"
end

local slots: { string? } = { "fire_bolt", "firebolt", "firewall", "fireball", "water", "air", "earth" }
local spots = SpellWheel.layout(640, 400, 8)
local tiles = {}
for i, s in spots do
	local id = slots[i]
	table.insert(tiles, {
		i = i,
		x = s.x,
		y = s.y,
		id = id or "",
		name = if id then SpellWheel.title(id) else "Empty",
		sub = if id then SpellWheel.sub(id) else "CHOOSE A SPELL",
		color = if id then SpellWheel.colorOf(id) else "",
		unlocked = id ~= nil,
	})
end
local known: { [string]: boolean } = {}
for _, id in { "fire_bolt", "firebolt", "firewall", "fireball", "water", "stream", "freeze", "air", "lightning", "earth" } do
	known[id] = true
end
local rows = SpellWheel.listRows("mage", known)
local L = SpellWheel.listLayout(1280, 800, slots, rows)
local heads = {}
for _, h in L.heads do
	table.insert(heads, { name = h.name, open = h.open, color = h.color, x = h.x, y = h.y })
end
local cells = {}
for _, c in L.cells do
	table.insert(cells, {
		slot = c.slot,
		id = c.id,
		x = c.x,
		y = c.y,
		w = c.w,
		h = c.h,
		name = if c.item then c.item.name elseif c.id ~= "" then SpellWheel.title(c.id) else "Empty",
		sub = if c.item then c.item.sub elseif c.id ~= "" then SpellWheel.sub(c.id) else "CHOOSE A SPELL",
		color = if c.item then c.item.color elseif c.id ~= "" then SpellWheel.colorOf(c.id) else "",
		unlocked = if c.item then c.item.unlocked else c.id ~= "",
	})
end

print(dump({
	vw = 1280,
	vh = 800,
	cx = 640,
	cy = 400,
	rx = 158,
	ry = 158,
	tw = 108,
	th = 46,
	hubW = 116,
	hubH = 40,
	hover = 0,
	tiles = tiles,
	list = {
		x = L.x,
		y = L.y,
		w = L.w,
		h = L.h,
		hubX = L.hubX,
		hubY = L.hubY,
		heads = heads,
		cells = cells,
		count = SpellWheel.filledCount(slots),
		n = 8,
	},
}))
