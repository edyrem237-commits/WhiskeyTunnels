--!strict
-- How far the Roblox figure may lead the sim before the server tugs it. The sim stays authoritative;
-- small error is left to the client so walking does not hitch or lag the camera.
local Snap = {
	keep = 0.28, -- tiles: client prediction, no correction
	hard = 1.35, -- tiles: snap at once
	lerp = 0.42, -- share of the gap closed each sim step when in between
}

function Snap.mode(errTiles: number): string
	if errTiles > Snap.hard then
		return "hard"
	end
	if errTiles > Snap.keep then
		return "lerp"
	end
	return "keep"
end

return Snap
