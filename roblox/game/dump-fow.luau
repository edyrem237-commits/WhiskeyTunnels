--!strict
-- Prints three vision maps for labeled previews (not Studio). Run from roblox/game:
--   luau --codegen dump-fow.luau
local Field = require("./src/shared/Field")
local Vision = require("./src/shared/Vision")

local cx, cy = Field.size / 2 + 0.5, Field.size / 2 + 0.5
local HALF = 20

local function dump(tag: string, nightF: number, light: number)
	Vision.reset()
	Vision.compute({ { x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = light } }, nightF)
	print("CASE", tag)
	print("RANGE", Vision.range({ x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = light }, nightF).near, Vision.range({ x = cx, y = cy, face = 0, ctrl = true, hp = 1, light = light }, nightF).ahead)
	print("ORIGIN", cx, cy, "FACE", 0)
	for y = cy // 1 + HALF, cy // 1 - HALF, -1 do
		local row = {}
		for x = cx // 1 - HALF, cx // 1 + HALF do
			table.insert(row, if Vision.lit(x + 0.5, y + 0.5) then "#" else ".")
		end
		print(table.concat(row))
	end
	print("END")
end

dump("day", 0, 0)
dump("night", 1, 0)
dump("torch", 1, Vision.TORCH)
