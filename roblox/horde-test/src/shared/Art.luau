--!strict
-- Unpacks the sprite sheet of ArtData into pixels, and picks a figure's cell on it.
local Data = require("./ArtData")

local Art = {
	width = Data.width,
	height = Data.height,
	cellWidth = Data.cellWidth,
	cellHeight = Data.cellHeight,
	feetX = Data.feetX,
	feetY = Data.feetY,
}

local LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

local function decode64(text: string): buffer
	local value = table.create(256, 0)
	for i = 1, 64 do
		value[string.byte(LETTERS, i)] = i - 1
	end
	local pad = if string.sub(text, -2) == "==" then 2 elseif string.sub(text, -1) == "=" then 1 else 0
	local size = #text // 4 * 3 - pad
	local out = buffer.create(size)
	local at = 0
	for i = 1, #text, 4 do
		local a, b, c, d = string.byte(text, i, i + 3)
		local bits = (value[a] or 0) * 262144 + (value[b] or 0) * 4096 + (value[c] or 0) * 64 + (value[d] or 0)
		if at < size then
			buffer.writeu8(out, at, bits // 65536)
		end
		if at + 1 < size then
			buffer.writeu8(out, at + 1, bits // 256 % 256)
		end
		if at + 2 < size then
			buffer.writeu8(out, at + 2, bits % 256)
		end
		at += 3
	end
	return out
end

-- The whole sheet, four bytes a pixel.
function Art.pixels(): buffer
	local runs = decode64(Data.runs)
	local out = buffer.create(Data.width * Data.height * 4)
	local at = 0
	for i = 0, buffer.len(runs) - 2, 2 do
		local p = buffer.readu8(runs, i) * 4
		local r, g, b, a = Data.palette[p + 1], Data.palette[p + 2], Data.palette[p + 3], Data.palette[p + 4]
		for _ = 1, buffer.readu8(runs, i + 1) do
			buffer.writeu8(out, at, r)
			buffer.writeu8(out, at + 1, g)
			buffer.writeu8(out, at + 2, b)
			buffer.writeu8(out, at + 3, a)
			at += 4
		end
	end
	return out
end

-- Screen right is +x -y of the field, and away from the viewer is -x -y.
function Art.zombie(look: number, face: number, stride: number): (number, number)
	local c, s = math.cos(face), math.sin(face)
	return stride % 4 + (if c < s then 4 else 0), look % 2 * 2 + (if c + s < -0.1 then 1 else 0)
end

function Art.knight(face: number): (number, number)
	return if math.cos(face) < math.sin(face) then 4 else 0, 4
end

return Art
