--!strict
--!native
--!optimize 2
-- Zombies as bytes. Roblox drops a fast message over 1,000 bytes, so a horde is sent as several.
-- Per zombie: slot, x, y (two bytes each), facing, a packed look/state/side byte, hp as 0..255 of max, and air height (ship drop).
local EACH, MOST = 10, 99
local FINE = 400 -- steps in a tile

local Packet = { most = MOST, each = EACH }

export type Seen = { slot: number, x: number, y: number, face: number, look: number, state: number, side: number, hp: number, air: number? }

function Packet.write(list: { Seen }, first: number): buffer
	local n = math.min(MOST, #list - first + 1)
	local b = buffer.create(n * EACH)
	for k = 0, n - 1 do
		local z, at = list[first + k], k * EACH
		buffer.writeu16(b, at, z.slot)
		buffer.writeu16(b, at + 2, z.x * FINE // 1)
		buffer.writeu16(b, at + 4, z.y * FINE // 1)
		buffer.writeu8(b, at + 6, (z.face / (2 * math.pi) * 256 + 0.5) // 1 % 256)
		buffer.writeu8(b, at + 7, z.look * 16 + z.side * 4 + z.state)
		buffer.writeu8(b, at + 8, math.clamp(math.floor((z.hp or 1) * 255 + 0.5), 0, 255))
		buffer.writeu8(b, at + 9, math.clamp(math.floor((z.air or 0) * 12 + 0.5), 0, 255))
	end
	return b
end

type Each = (slot: number, x: number, y: number, face: number, look: number, state: number, side: number, hp: number, air: number) -> ()
function Packet.read(b: buffer, each: Each)
	local stride = if buffer.len(b) % 10 == 0 and buffer.len(b) > 0 then 10 else 9
	for at = 0, buffer.len(b) - stride, stride do
		local kind = buffer.readu8(b, at + 7)
		each(
			buffer.readu16(b, at),
			buffer.readu16(b, at + 2) / FINE,
			buffer.readu16(b, at + 4) / FINE,
			buffer.readu8(b, at + 6) / 256 * 2 * math.pi,
			kind // 16,
			kind % 4,
			kind // 4 % 4,
			buffer.readu8(b, at + 8) / 255,
			if stride >= 10 then buffer.readu8(b, at + 9) / 12 else 0
		)
	end
end

return Packet
