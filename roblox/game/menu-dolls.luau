--!strict
-- Crop idle portraits for the menu proof renderer. luau --codegen menu-dolls.luau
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

local names = {
	"idle_0",
	"mage_idle_0",
	"cleric_idle_0",
	"barbarian_idle_0",
	"ranger_idle_0",
	"engineer_idle_0",
	"bard_idle_0",
	"fidle_0",
	"fmage_idle_0",
	"fcleric_idle_0",
	"fbarbarian_idle_0",
	"franger_idle_0",
	"fengineer_idle_0",
	"fbard_idle_0",
}

for _, name in names do
	local p = Atlas.pics[name]
	if p then
		local sheet, px = sheetOf(p[1])
		local x0, y0, w, h = p[2], p[3], p[4], p[5]
		print(`DOLL {name} {w} {h}`)
		local chunks = table.create(w * h)
		local i = 1
		for y = y0, y0 + h - 1 do
			for x = x0, x0 + w - 1 do
				local src = (y * sheet.width + x) * 4
				-- RGBA as 8 hex chars, little-endian u32 is ABGR in memory on this pack: write bytes in order
				chunks[i] = string.format(
					"%02x%02x%02x%02x",
					buffer.readu8(px, src),
					buffer.readu8(px, src + 1),
					buffer.readu8(px, src + 2),
					buffer.readu8(px, src + 3)
				)
				i += 1
			end
		end
		print(table.concat(chunks))
	end
end
print("ok")
