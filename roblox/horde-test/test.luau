--!strict
-- The parts that need no Roblox. Run in this folder with the Luau command line: luau test.luau
local Art = require("./src/shared/Art")
local Packet = require("./src/shared/Packet")
local Sim = require("./src/shared/Sim")

local crowd = Sim.new()
crowd:reset(500, { x = 40, y = 40 })
local began = os.clock()
for _ = 1, 600 do
	crowd:step(1 / 30, { { x = 40, y = 40 } })
end
local ms = (os.clock() - began) / 600 * 1000
local far, close = 0, 0
for i = 1, 500 do
	assert(crowd.x[i] == crowd.x[i] and crowd.y[i] == crowd.y[i], "a zombie has no place")
	far = math.max(far, math.sqrt((crowd.x[i] - 40) ^ 2 + (crowd.y[i] - 40) ^ 2))
	for j = i + 1, 500 do
		if (crowd.x[i] - crowd.x[j]) ^ 2 + (crowd.y[i] - crowd.y[j]) ^ 2 < 0.15 ^ 2 then
			close += 1
		end
	end
end
assert(far < 12, "the horde did not gather round the player")
assert(close < 25, "zombies stand inside each other: " .. close)

local heard = 0
for first = 1, crowd.count, Packet.perPacket do
	local packet = Packet.write(crowd, first)
	assert(buffer.len(packet) < 1000, "packet too big for Roblox")
	local total = Packet.read(packet, function(i, x, y, face)
		heard += 1
		assert(math.abs(x - crowd.x[i]) < 0.001 and math.abs(y - crowd.y[i]) < 0.001, "wrong place")
		assert(math.cos(face - crowd.face[i]) > 0.999, "wrong facing")
	end)
	assert(total == 500)
end
assert(heard == 500, "zombies lost on the way")

local pixels = Art.pixels()
local solid = 0
for i = 3, buffer.len(pixels) - 1, 4 do
	solid += if buffer.readu8(pixels, i) == 255 then 1 else 0
end
local share = solid / (Art.width * Art.height)
assert(share > 0.1 and share < 0.7, "the sheet looks empty or full")
-- the last pixel run must end exactly at the end of the sheet
assert(buffer.len(pixels) == Art.width * Art.height * 4)
print(string.format("ok: 500 zombies %.2f ms a step, spread %.1f tiles, %d overlaps, sheet %.0f%% drawn", ms, far, close, share * 100))
