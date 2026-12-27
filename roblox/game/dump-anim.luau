--!strict
-- Prints atlas cells as hex RGB for tools/roblox-anim-gif.js (not Studio).
local Atlas = require("./src/shared/data/Atlas")
local Pixels = require("./src/shared/Pixels")

local sheets: { [number]: Pixels.Sheet } = {}
local pixels: { [number]: buffer } = {}

local function sheetOf(n: number): (Pixels.Sheet, buffer)
	if not sheets[n] then
		local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
		local px = Pixels.unpack(sheet, function(part: number)
			return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
		end)
		sheets[n] = sheet
		pixels[n] = px
	end
	return sheets[n], pixels[n]
end

local function crop(name: string): (number, number, string)
	local p = Atlas.pics[name]
	assert(p, name)
	local sheet, px = sheetOf(p[1])
	local x0, y0, w, h = p[2], p[3], p[4], p[5]
	local parts = table.create(w * h)
	local i = 1
	for y = y0, y0 + h - 1 do
		for x = x0, x0 + w - 1 do
			local src = (y * sheet.width + x) * 4
			local r, g, b, a = buffer.readu8(px, src), buffer.readu8(px, src + 1), buffer.readu8(px, src + 2), buffer.readu8(px, src + 3)
			if a < 40 then
				r, g, b = 40, 36, 32
			end
			parts[i] = string.char(r, g, b)
			i += 1
		end
	end
	return w, h, table.concat(parts)
end

local function toHex(raw: string): string
	local out = table.create(#raw)
	for i = 1, #raw do
		out[i] = string.format("%02x", string.byte(raw, i))
	end
	return table.concat(out)
end

local sets = {
	{ "knight-walk", { "walk0_2", "walk1_2", "walk2_2", "walk3_2", "walk4_2", "walk5_2" } },
	{ "knight-cut", { "cut00_2", "cut01_2", "cut02_2", "cut03_2", "cut04_2" } },
	{ "cleric-cut", { "cleric_cut00_2", "cleric_cut01_2", "cleric_cut02_2", "cleric_cut03_2", "cleric_cut04_2" } },
	{ "barbarian-cut", { "barbarian_cut00_2", "barbarian_cut01_2", "barbarian_cut02_2", "barbarian_cut03_2", "barbarian_cut04_2" } },
	{ "zombie-walk", { "foe0_00_0", "foe0_00_w1", "foe0_00_1", "foe0_00_w3", "foe0_00_2", "foe0_00_w5", "foe0_00_3", "foe0_00_w7" } },
}

for _, set in sets do
	local folder, names = set[1], set[2]
	for i, name in names do
		local w, h, raw = crop(name)
		print(`FRAME {folder} {i} {name} {w} {h}`)
		print(toHex(raw))
	end
end
print("ok")
