--!strict
--!native
--!optimize 2
-- Zombie positions as bytes. Roblox drops a fast message over 1,000 bytes, so a horde is sent as several of these.
-- Header: total zombies, first zombie in this packet (two bytes each). Then per zombie: x, y (two bytes each), facing (one).
local HEADER, EACH, PER_PACKET = 4, 5, 180
local FINE = 800 -- steps in a tile

local Packet = { header = HEADER, each = EACH, perPacket = PER_PACKET }

type Crowd = { count: number, x: { number }, y: { number }, face: { number } }

function Packet.write(crowd: Crowd, first: number): buffer
	local n = math.min(PER_PACKET, crowd.count - first + 1)
	local b = buffer.create(HEADER + n * EACH)
	buffer.writeu16(b, 0, crowd.count)
	buffer.writeu16(b, 2, first)
	for k = 0, n - 1 do
		local i, at = first + k, HEADER + k * EACH
		buffer.writeu16(b, at, math.floor(crowd.x[i] * FINE + 0.5))
		buffer.writeu16(b, at + 2, math.floor(crowd.y[i] * FINE + 0.5))
		buffer.writeu8(b, at + 4, math.floor(crowd.face[i] / (2 * math.pi) * 256 + 0.5) % 256)
	end
	return b
end

-- Calls each(i, x, y, facing) for every zombie in the packet and returns the horde's total.
function Packet.read(b: buffer, each: (number, number, number, number) -> ()): number
	local first = buffer.readu16(b, 2)
	for k = 0, (buffer.len(b) - HEADER) // EACH - 1 do
		local at = HEADER + k * EACH
		each(
			first + k,
			buffer.readu16(b, at) / FINE,
			buffer.readu16(b, at + 2) / FINE,
			buffer.readu8(b, at + 4) / 256 * 2 * math.pi
		)
	end
	return buffer.readu16(b, 0)
end

return Packet
