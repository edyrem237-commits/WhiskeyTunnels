--!strict
--!native
--!optimize 2
-- Unpacks a sprite sheet written by tools/roblox-pixels.js: base64 of raw DEFLATE of red, green, blue, alpha bytes.
local Pixels = {}

export type Sheet = { width: number, height: number, parts: number, palette: { number }? }

local LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local value = buffer.create(256)
do
	for i = 1, 64 do
		buffer.writeu8(value, string.byte(LETTERS, i), i - 1)
	end
end

function Pixels.decode64(text: string): buffer
	local pad = if string.sub(text, -2) == "==" then 2 elseif string.sub(text, -1) == "=" then 1 else 0
	local size = #text // 4 * 3 - pad
	local out = buffer.create(size)
	local src = buffer.fromstring(text)
	local at = 0
	for i = 0, buffer.len(src) - 1, 4 do
		local c, d = buffer.readu8(src, i + 2), buffer.readu8(src, i + 3)
		local bits = buffer.readu8(value, buffer.readu8(src, i)) * 262144
			+ buffer.readu8(value, buffer.readu8(src, i + 1)) * 4096
			+ buffer.readu8(value, c) * 64
			+ buffer.readu8(value, d)
		if at < size then
			buffer.writeu8(out, at, bits // 65536)
			at += 1
		end
		if c ~= 61 and at < size then
			buffer.writeu8(out, at, bits // 256 % 256)
			at += 1
		end
		if d ~= 61 and at < size then
			buffer.writeu8(out, at, bits % 256)
			at += 1
		end
	end
	return out
end

-- Length and distance bases for DEFLATE (RFC 1951).
local LEN_BASE: { number } = {
	3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
}
local LEN_EXTRA: { number } = { 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0 }
local DIST_BASE: { number } = {
	1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
	8193, 12289, 16385, 24577,
}
local DIST_EXTRA: { number } =
	{ 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13 }
local CLEN_ORDER: { number } = { 16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15 }

local function reverseBits(code: number, n: number): number
	local r = 0
	for _ = 1, n do
		r = r * 2 + code % 2
		code = code // 2
	end
	return r
end

-- Canonical Huffman lookup: entry = symbol * 16 + bitLength. Index is the bit-reversed peek.
local function buildTable(lengths: { number }, nsym: number): ({ number }, number)
	local count = table.create(16, 0)
	local maxBits = 0
	for i = 1, nsym do
		local l = lengths[i]
		if l > 0 then
			count[l] += 1
			if l > maxBits then
				maxBits = l
			end
		end
	end
	if maxBits == 0 then
		return { 0 }, 0
	end
	local nextCode = table.create(16, 0)
	local code = 0
	for bits = 1, maxBits do
		nextCode[bits] = code
		code = (code + count[bits]) * 2
	end
	local size = bit32.lshift(1, maxBits)
	local tbl = table.create(size, 0)
	for sym = 0, nsym - 1 do
		local len = lengths[sym + 1]
		if len > 0 then
			local c = nextCode[len]
			nextCode[len] = c + 1
			local rev = reverseBits(c, len)
			local step = bit32.lshift(1, len)
			local entry = sym * 16 + len
			for i = rev, size - 1, step do
				tbl[i + 1] = entry
			end
		end
	end
	return tbl, maxBits
end

local FIXED_LIT: { number }
local FIXED_LIT_BITS: number
local FIXED_DIST: { number }
local FIXED_DIST_BITS: number
do
	local lit = table.create(288, 8)
	for i = 145, 256 do
		lit[i] = 9
	end
	for i = 257, 280 do
		lit[i] = 7
	end
	for i = 281, 288 do
		lit[i] = 8
	end
	FIXED_LIT, FIXED_LIT_BITS = buildTable(lit, 288)
	local dist = table.create(32, 5)
	FIXED_DIST, FIXED_DIST_BITS = buildTable(dist, 32)
end

function Pixels.inflate(src: buffer, destLen: number): buffer
	local srcLen = buffer.len(src)
	local srcAt = 0
	local acc = 0
	local accBits = 0
	local dest = buffer.create(destLen)
	local outAt = 0

	local function fill(n: number)
		while accBits < n and srcAt < srcLen do
			acc += buffer.readu8(src, srcAt) * bit32.lshift(1, accBits)
			srcAt += 1
			accBits += 8
		end
	end
	local function bits(n: number): number
		if n == 0 then
			return 0
		end
		fill(n)
		if accBits < n then
			error("deflate: truncated")
		end
		local v = bit32.band(acc, bit32.lshift(1, n) - 1)
		acc = bit32.rshift(acc, n)
		accBits -= n
		return v
	end
	local function decode(tbl: { number }, maxBits: number): number
		if maxBits == 0 then
			error("deflate: empty Huffman tree")
		end
		-- missing bits at the end of the stream count as 0, which the lookup table already covers
		fill(maxBits)
		local look = bit32.band(acc, bit32.lshift(1, maxBits) - 1)
		local entry = tbl[look + 1]
		local len = entry % 16
		if len == 0 or len > accBits then
			error("deflate: bad Huffman code")
		end
		acc = bit32.rshift(acc, len)
		accBits -= len
		return entry // 16
	end

	local function inflateCodes(lit: { number }, litBits: number, dist: { number }, distBits: number)
		while true do
			local sym = decode(lit, litBits)
			if sym < 256 then
				if outAt >= destLen then
					error("deflate: wrote past the picture")
				end
				buffer.writeu8(dest, outAt, sym)
				outAt += 1
			elseif sym == 256 then
				return
			else
				local li = sym - 256
				if li > 29 then
					error("deflate: bad length symbol")
				end
				local length = LEN_BASE[li] + bits(LEN_EXTRA[li])
				local di = decode(dist, distBits)
				if di > 29 then
					error("deflate: bad distance symbol")
				end
				local distance = DIST_BASE[di + 1] + bits(DIST_EXTRA[di + 1])
				if distance <= 0 or distance > outAt then
					error("deflate: bad distance")
				end
				if outAt + length > destLen then
					error("deflate: wrote past the picture")
				end
				-- overlapping copies still work: each chunk of `distance` bytes is a repeat of the last
				local from = outAt - distance
				local left = length
				while left > 0 do
					local n = math.min(distance, left)
					buffer.copy(dest, outAt, dest, from, n)
					outAt += n
					left -= n
					from = outAt - distance
				end
			end
		end
	end

	while true do
		local last = bits(1)
		local kind = bits(2)
		if kind == 0 then
			-- ignore leftover bits of the current byte
			local leftover = accBits % 8
			if leftover > 0 then
				bits(leftover)
			end
			local function byte(): number
				if accBits >= 8 then
					return bits(8)
				end
				if srcAt >= srcLen then
					error("deflate: truncated stored block")
				end
				local b = buffer.readu8(src, srcAt)
				srcAt += 1
				return b
			end
			local len = byte() + byte() * 256
			local nlen = byte() + byte() * 256
			if bit32.band(len, 0xffff) ~= bit32.band(bit32.bnot(nlen), 0xffff) then
				error("deflate: stored LEN/NLEN mismatch")
			end
			if outAt + len > destLen then
				error("deflate: wrote past the picture")
			end
			-- leftover bits were dropped, so remaining bytes come from src (or a full unused byte in acc)
			if accBits >= 8 then
				for _ = 1, len do
					buffer.writeu8(dest, outAt, byte())
					outAt += 1
				end
			else
				if srcAt + len > srcLen then
					error("deflate: truncated stored block")
				end
				for i = 0, len - 1 do
					buffer.writeu8(dest, outAt + i, buffer.readu8(src, srcAt + i))
				end
				srcAt += len
				outAt += len
			end
		elseif kind == 1 then
			inflateCodes(FIXED_LIT, FIXED_LIT_BITS, FIXED_DIST, FIXED_DIST_BITS)
		elseif kind == 2 then
			local nlit = bits(5) + 257
			local ndist = bits(5) + 1
			local nclen = bits(4) + 4
			local clen = table.create(19, 0)
			for i = 1, nclen do
				clen[CLEN_ORDER[i] + 1] = bits(3)
			end
			local clTab, clBits = buildTable(clen, 19)
			local all = table.create(nlit + ndist, 0)
			local n = 0
			while n < nlit + ndist do
				local sym = decode(clTab, clBits)
				if sym < 16 then
					n += 1
					all[n] = sym
				elseif sym == 16 then
					if n == 0 then
						error("deflate: repeat with no previous length")
					end
					local prev = all[n]
					local copies = 3 + bits(2)
					for _ = 1, copies do
						n += 1
						all[n] = prev
					end
				elseif sym == 17 then
					local copies = 3 + bits(3)
					for _ = 1, copies do
						n += 1
						all[n] = 0
					end
				else
					local copies = 11 + bits(7)
					for _ = 1, copies do
						n += 1
						all[n] = 0
					end
				end
			end
			local litLen = table.create(nlit, 0)
			for i = 1, nlit do
				litLen[i] = all[i]
			end
			local distLen = table.create(ndist, 0)
			for i = 1, ndist do
				distLen[i] = all[nlit + i]
			end
			local lit, litBits = buildTable(litLen, nlit)
			local dist, distBits = buildTable(distLen, ndist)
			inflateCodes(lit, litBits, dist, distBits)
		else
			error("deflate: bad block type")
		end
		if last == 1 then
			break
		end
	end
	if outAt ~= destLen then
		error(`deflate: got {outAt} bytes, want {destLen}`)
	end
	return dest
end

function Pixels.unpack(sheet: Sheet, getPart: (number) -> string): buffer
	local chunks = table.create(sheet.parts)
	for k = 1, sheet.parts do
		chunks[k] = getPart(k)
	end
	local packed = Pixels.decode64(table.concat(chunks))
	if sheet.palette and #sheet.palette > 0 then
		-- old run-length sheets, kept so a leftover file still loads
		local colors = table.create(256, 0)
		local p = sheet.palette
		for i = 0, #p // 4 - 1 do
			colors[i + 1] = p[i * 4 + 1] + p[i * 4 + 2] * 256 + p[i * 4 + 3] * 65536 + p[i * 4 + 4] * 16777216
		end
		local destLen = sheet.width * sheet.height * 4
		local out = buffer.create(destLen)
		local at, half, color = 0, false, 0
		for i = 0, buffer.len(packed) - 1 do
			local b = buffer.readu8(packed, i)
			if half then
				for _ = 1, b do
					if at < destLen then
						buffer.writeu32(out, at, color)
						at += 4
					end
				end
			else
				color = colors[b + 1]
			end
			half = not half
		end
		return out
	end
	return Pixels.inflate(packed, sheet.width * sheet.height * 4)
end

return Pixels
