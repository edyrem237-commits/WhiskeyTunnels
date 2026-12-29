--!strict
--!native
--!optimize 2
-- Zombies as bytes. Roblox drops a fast message over 1,000 bytes, so a horde is sent as several.
-- Per zombie: slot, x, y (two bytes each), facing, packed look/state/drop, hp as 0..255 of max,
-- and either air (ship drop) or side+pose n. Look is 0..31 so dungeon looks 10–22 fit (the old
-- look*16 packing wrapped troll look 19 to bomber).
local EACH, MOST = 10, 99
local FINE = 400 -- steps in a tile

local Packet = { most = MOST, each = EACH }

export type Seen = {
	slot: number,
	x: number,
	y: number,
	face: number,
	look: number,
	state: number,
	side: number,
	hp: number,
	air: number?,
	n: number?,
}

function Packet.write(list: { Seen }, first: number): buffer
	local n = math.min(MOST, #list - first + 1)
	local b = buffer.create(n * EACH)
	for k = 0, n - 1 do
		local z, at = list[first + k], k * EACH
		buffer.writeu16(b, at, z.slot)
		buffer.writeu16(b, at + 2, z.x * FINE // 1)
		buffer.writeu16(b, at + 4, z.y * FINE // 1)
		buffer.writeu8(b, at + 6, (z.face / (2 * math.pi) * 256 + 0.5) // 1 % 256)
		local look = math.clamp(z.look, 0, 31)
		local state = math.clamp(z.state, 0, 3)
		local drop = if (z.air or 0) > 0.12 then 1 else 0
		buffer.writeu8(b, at + 7, look + state * 32 + drop * 128)
		buffer.writeu8(b, at + 8, math.clamp(math.floor((z.hp or 1) * 255 + 0.5), 0, 255))
		if drop == 1 then
			buffer.writeu8(b, at + 9, math.clamp(math.floor((z.air or 0) * 12 + 0.5), 0, 255))
		else
			local side = math.clamp(z.side, 0, 3)
			local pose = math.clamp(z.n or 0, 0, 63)
			buffer.writeu8(b, at + 9, side + pose * 4)
		end
	end
	return b
end

type Each = (slot: number, x: number, y: number, face: number, look: number, state: number, side: number, hp: number, air: number, n: number) -> ()
function Packet.read(b: buffer, each: Each)
	local stride = if buffer.len(b) % 10 == 0 and buffer.len(b) > 0 then 10 else 9
	for at = 0, buffer.len(b) - stride, stride do
		local kind = buffer.readu8(b, at + 7)
		local look = kind % 32
		local state = kind // 32 % 4
		local drop = kind // 128
		local packed = if stride >= 10 then buffer.readu8(b, at + 9) else 0
		local air = 0
		local side = 0
		local n = 0
		if drop > 0 then
			air = packed / 12
		else
			side = packed % 4
			n = packed // 4
		end
		each(
			buffer.readu16(b, at),
			buffer.readu16(b, at + 2) / FINE,
			buffer.readu16(b, at + 4) / FINE,
			buffer.readu8(b, at + 6) / 256 * 2 * math.pi,
			look,
			state,
			side,
			buffer.readu8(b, at + 8) / 255,
			air,
			n
		)
	end
end

return Packet
