--!strict
-- Recolor a T1 body film to a worn outfit's OUTFIT_TIERS palette. Only masked
-- clothing pixels move; skin, hair, eyes and weapons stay. js/02-core.js shade().
local OutfitTiers = require("./data/OutfitTiers")

local Dye = {}

Dye.CHANNELS = { "cloth", "mantle", "trim", "metal", "boots", "glove", "cuff", "accent" }

export type Palette = { [string]: any }

function Dye.tiers(): any
	return OutfitTiers
end

function Dye.of(outfit: string, visualTier: number): Palette?
	local list = (OutfitTiers :: any)[outfit]
	if type(list) ~= "table" then
		return nil
	end
	local t = math.clamp(math.floor(visualTier), 1, #list)
	return list[t]
end

-- Web shadeRaw: each channel * f, truncated toward 0, capped at 255.
function Dye.shade(c: { number }, f: number): (number, number, number)
	local r = math.min(255, (c[1] * f) // 1)
	local g = math.min(255, (c[2] * f) // 1)
	local b = math.min(255, (c[3] * f) // 1)
	return r, g, b
end

local function qIndex(r: number, g: number, b: number): number
	return (r // 8) * 1024 + (g // 8) * 32 + (b // 8)
end

-- 32768 entries, each dest packed RGB, or -1 if empty.
function Dye.buildLut(src: Palette, dst: Palette): { number }
	local lut = table.create(32768, -1)
	for _, ch in Dye.CHANNELS do
		local s = src[ch]
		local d = dst[ch]
		if type(s) == "table" and type(d) == "table" then
			local f = 0.3
			while f <= 1.26 do
				local sr, sg, sb = Dye.shade(s, f)
				local dr, dg, db = Dye.shade(d, f)
				lut[qIndex(sr, sg, sb) + 1] = dr * 65536 + dg * 256 + db
				f += 0.01
			end
			lut[qIndex(s[1], s[2], s[3]) + 1] = d[1] * 65536 + d[2] * 256 + d[3]
		end
	end
	return lut
end

function Dye.samePalette(a: Palette?, b: Palette?): boolean
	if a == nil or b == nil then
		return a == b
	end
	for _, ch in Dye.CHANNELS do
		local x, y = a[ch], b[ch]
		if type(x) == "table" and type(y) == "table" then
			if x[1] ~= y[1] or x[2] ~= y[2] or x[3] ~= y[3] then
				return false
			end
		elseif x ~= y then
			return false
		end
	end
	return true
end

-- rgba is sheet-sized RGBA. mask is 1 byte/pixel, 1 = clothing. Writes into dest (cell RGBA).
function Dye.recolorCell(
	rgba: buffer,
	mask: buffer,
	sheetW: number,
	x0: number,
	y0: number,
	cw: number,
	ch: number,
	lut: { number },
	dest: buffer
)
	for row = 0, ch - 1 do
		local sy = y0 + row
		for col = 0, cw - 1 do
			local sx = x0 + col
			local si = (sy * sheetW + sx) * 4
			local di = (row * cw + col) * 4
			local r = buffer.readu8(rgba, si)
			local g = buffer.readu8(rgba, si + 1)
			local b = buffer.readu8(rgba, si + 2)
			local a = buffer.readu8(rgba, si + 3)
			if a > 40 and buffer.readu8(mask, sy * sheetW + sx) ~= 0 then
				local packed = lut[qIndex(r, g, b) + 1]
				if packed >= 0 then
					r = packed // 65536
					g = packed // 256 % 256
					b = packed % 256
				end
			end
			buffer.writeu8(dest, di, r)
			buffer.writeu8(dest, di + 1, g)
			buffer.writeu8(dest, di + 2, b)
			buffer.writeu8(dest, di + 3, a)
		end
	end
end

-- Whole-buffer helper for tests (src and dest are w*h RGBA, mask w*h bytes).
function Dye.recolor(src: buffer, mask: buffer, w: number, h: number, lut: { number }): buffer
	local dest = buffer.create(w * h * 4)
	Dye.recolorCell(src, mask, w, 0, 0, w, h, lut, dest)
	return dest
end

-- Packed 1-bit mask → 1 byte/pixel.
function Dye.unpackBits(packed: buffer, w: number, h: number): buffer
	local n = w * h
	local out = buffer.create(n)
	for i = 0, n - 1 do
		local byte = buffer.readu8(packed, i // 8)
		buffer.writeu8(out, i, if bit32.band(byte, bit32.lshift(1, i % 8)) ~= 0 then 1 else 0)
	end
	return out
end

function Dye.packBits(bytes: buffer, w: number, h: number): buffer
	local n = w * h
	local out = buffer.create((n + 7) // 8)
	for i = 0, n - 1 do
		if buffer.readu8(bytes, i) ~= 0 then
			local at = i // 8
			buffer.writeu8(out, at, bit32.bor(buffer.readu8(out, at), bit32.lshift(1, i % 8)))
		end
	end
	return out
end

return Dye
