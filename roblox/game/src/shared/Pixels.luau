--!strict
--!native
--!optimize 2
-- Unpacks a sprite sheet written by tools/roblox-pixels.js: base64 of raw DEFLATE
-- or bzip2 (codec "bz") of red, green, blue, alpha bytes. Both are lossless.
-- Decode: deflate is several times faster in Luau (see tools/bench-decode.js); prefer it.
local Pixels = {}

export type Sheet = { width: number, height: number, parts: number, palette: { number }?, codec: string? }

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

-- bzip2 (micro-bunzip). Encoder is Python bz2 in tools/bzip2.js.
function Pixels.bunzip(src: buffer, destLen: number): buffer
	local srcLen = buffer.len(src)
	local srcAt = 0
	local bit = 0
	local MASK = { 0, 1, 3, 7, 15, 31, 63, 127, 255 }
	local function bits(n: number): number
		local result = 0
		while n > 0 do
			local left = 8 - bit
			if n >= left then
				result = bit32.lshift(result, left) + bit32.band(MASK[left + 1], buffer.readu8(src, srcAt))
				srcAt += 1
				bit = 0
				n -= left
			else
				local b = buffer.readu8(src, srcAt)
				result = bit32.lshift(result, n)
					+ bit32.rshift(bit32.band(b, bit32.lshift(MASK[n + 1], 8 - n - bit)), 8 - n - bit)
				bit += n
				n = 0
			end
		end
		return result
	end
	if bits(24) ~= 0x425a68 then
		error("bzip2: no BZh magic")
	end
	local blockSize = bits(8) - 48
	if blockSize < 1 or blockSize > 9 then
		error("bzip2: bad block size")
	end
	local dest = buffer.create(destLen)
	local destAt = 0
	local MAX_SYMBOLS = 258
	local MAX_BITS = 20
	while true do
		local m1, m2, m3 = bits(8), bits(8), bits(8)
		local m4, m5, m6 = bits(8), bits(8), bits(8)
		if m1 == 0x17 and m2 == 0x72 and m3 == 0x45 and m4 == 0x38 and m5 == 0x50 and m6 == 0x90 then
			break
		end
		if not (m1 == 0x31 and m2 == 0x41 and m3 == 0x59 and m4 == 0x26 and m5 == 0x53 and m6 == 0x59) then
			error("bzip2: bad block magic")
		end
		bits(32)
		if bits(1) == 1 then
			error("bzip2: randomised blocks are not used")
		end
		local bufsize = 100000 * blockSize
		local origPtr = bits(24)
		if origPtr > bufsize then
			error("bzip2: origPtr")
		end
		local t0 = bits(16)
		local symToByte = buffer.create(256)
		local symTotal = 0
		for i = 0, 15 do
			if bit32.band(t0, bit32.lshift(1, 15 - i)) ~= 0 then
				local k = bits(16)
				for j = 0, 15 do
					if bit32.band(k, bit32.lshift(1, 15 - j)) ~= 0 then
						buffer.writeu8(symToByte, symTotal, 16 * i + j)
						symTotal += 1
					end
				end
			end
		end
		local groupCount = bits(3)
		if groupCount < 2 or groupCount > 6 then
			error("bzip2: groupCount")
		end
		local nSelectors = bits(15)
		if nSelectors == 0 then
			error("bzip2: nSelectors")
		end
		local mtfGroup = table.create(groupCount)
		for i = 1, groupCount do
			mtfGroup[i] = i - 1
		end
		local selectors = buffer.create(nSelectors)
		for i = 0, nSelectors - 1 do
			local j = 0
			while bits(1) == 1 do
				j += 1
				if j >= groupCount then
					error("bzip2: selector MTF")
				end
			end
			local uc = mtfGroup[j + 1]
			table.remove(mtfGroup, j + 1)
			table.insert(mtfGroup, 1, uc)
			buffer.writeu8(selectors, i, uc)
		end
		local nSym = symTotal + 2
		local groups = table.create(groupCount)
		for g = 1, groupCount do
			local length = table.create(nSym, 0)
			local t = bits(5)
			for i = 1, nSym do
				while true do
					if t < 1 or t > MAX_BITS then
						error("bzip2: huffman length")
					end
					if bits(1) == 0 then
						break
					end
					t += if bits(1) == 1 then -1 else 1
				end
				length[i] = t
			end
			local minLen, maxLen = length[1], length[1]
			for i = 2, nSym do
				local l = length[i]
				if l > maxLen then
					maxLen = l
				elseif l < minLen then
					minLen = l
				end
			end
			local permute = table.create(MAX_SYMBOLS, 0)
			local limit = table.create(MAX_BITS + 2, 0)
			local base = table.create(MAX_BITS + 2, 0)
			local temp = table.create(MAX_BITS + 2, 0)
			local pp = 0
			for i = minLen, maxLen do
				for s = 1, nSym do
					if length[s] == i then
						pp += 1
						permute[pp] = s - 1
					end
				end
			end
			for i = 1, nSym do
				temp[length[i] + 1] += 1
			end
			pp = 0
			local acc = 0
			for i = minLen, maxLen - 1 do
				pp += temp[i + 1]
				limit[i + 1] = pp - 1
				pp = pp * 2
				acc += temp[i + 1]
				base[i + 2] = pp - acc
			end
			limit[maxLen + 1] = pp + temp[maxLen + 1] - 1
			base[minLen + 1] = 0
			groups[g] = { permute = permute, limit = limit, base = base, minLen = minLen, maxLen = maxLen }
		end
		local byteCount = table.create(256, 0)
		local mtfSymbol = buffer.create(256)
		for i = 0, 255 do
			buffer.writeu8(mtfSymbol, i, i)
		end
		local runPos, count, t, groupLeft, selector = 0, 0, 0, 0, 0
		local buf = buffer.create(bufsize * 4)
		local huf = groups[1]
		while true do
			groupLeft -= 1
			if groupLeft < 0 then
				groupLeft = 49
				selector += 1
				if selector > nSelectors then
					error("bzip2: selector overrun")
				end
				huf = groups[buffer.readu8(selectors, selector - 1) + 1]
			end
			local i = huf.minLen
			local j = bits(i)
			while j > huf.limit[i + 1] do
				i += 1
				if i > huf.maxLen then
					error("bzip2: huffman overrun")
				end
				j = j * 2 + bits(1)
			end
			j -= huf.base[i + 1]
			if j < 0 or j >= MAX_SYMBOLS then
				error("bzip2: symbol")
			end
			local nextSym = huf.permute[j + 1]
			if nextSym == 0 or nextSym == 1 then
				if runPos == 0 then
					runPos = 1
					t = 0
				end
				t += if nextSym == 0 then runPos else 2 * runPos
				runPos = runPos * 2
				continue
			end
			if runPos ~= 0 then
				runPos = 0
				if count + t >= bufsize then
					error("bzip2: run overflow")
				end
				local uc = buffer.readu8(symToByte, buffer.readu8(mtfSymbol, 0))
				byteCount[uc + 1] += t
				while t > 0 do
					buffer.writeu32(buf, count * 4, uc)
					count += 1
					t -= 1
				end
			end
			if nextSym > symTotal then
				break
			end
			if count >= bufsize then
				error("bzip2: block overflow")
			end
			i = nextSym - 1
			local ucMtf = buffer.readu8(mtfSymbol, i)
			for k = i, 1, -1 do
				buffer.writeu8(mtfSymbol, k, buffer.readu8(mtfSymbol, k - 1))
			end
			buffer.writeu8(mtfSymbol, 0, ucMtf)
			local uc = buffer.readu8(symToByte, ucMtf)
			byteCount[uc + 1] += 1
			buffer.writeu32(buf, count * 4, uc)
			count += 1
		end
		if origPtr < 0 or origPtr >= count then
			error("bzip2: origPtr range")
		end
		local acc = 0
		for i = 0, 255 do
			local n = byteCount[i + 1]
			byteCount[i + 1] = acc
			acc += n
		end
		for i = 0, count - 1 do
			local uc = buffer.readu32(buf, i * 4) % 256
			local at = byteCount[uc + 1]
			buffer.writeu32(buf, at * 4, bit32.bor(buffer.readu32(buf, at * 4), bit32.lshift(i, 8)))
			byteCount[uc + 1] += 1
		end
		local packed = if count > 0 then buffer.readu32(buf, origPtr * 4) else 0
		local current = packed % 256
		local pos = packed // 256
		local run = -1
		local left = count
		while left > 0 do
			left -= 1
			local previous = current
			packed = buffer.readu32(buf, pos * 4)
			current = packed % 256
			pos = packed // 256
			local copies: number
			local outbyte: number
			if run == 3 then
				run += 1
				copies = current
				outbyte = previous
				current = -1
			else
				run += 1
				copies = 1
				outbyte = current
			end
			while copies > 0 do
				if destAt >= destLen then
					error("bzip2: wrote past the picture")
				end
				buffer.writeu8(dest, destAt, outbyte)
				destAt += 1
				copies -= 1
			end
			if current ~= previous then
				run = 0
			end
		end
	end
	if destAt ~= destLen then
		error(`bzip2: got {destAt} bytes, want {destLen}`)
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
	local destLen = sheet.width * sheet.height * 4
	if sheet.codec == "bz" then
		return Pixels.bunzip(packed, destLen)
	end
	return Pixels.inflate(packed, destLen)
end

return Pixels
