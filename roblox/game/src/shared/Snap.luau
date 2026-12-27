--!strict
-- How far the Roblox figure may lead the sim before the server tugs it. The sim stays authoritative;
-- small error is left to the client so walking does not hitch or lag the camera.
--
-- Walk is ~3.2 tiles/s. One sim step is 0.107 tiles. A keep of 0.28 tiles is only ~2 frames of
-- disagreement, so a walking Humanoid sat in lerp every tick (k=0.42) and the camera hitch-stepped
-- at 30 Hz. Keep covers ~0.2 s of walking; lerp eases with a time constant instead of a huge cut.
local Snap = {
	keep = 0.62, -- tiles: client prediction, no correction
	hard = 2.2, -- tiles: snap at once
	tau = 0.28, -- seconds to close ~63% of a medium error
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

-- Share of the gap to close this sim step. 0 means leave the Humanoid alone.
function Snap.k(errTiles: number, dt: number): (number, string)
	local mode = Snap.mode(errTiles)
	if mode == "keep" then
		return 0, mode
	end
	if mode == "hard" then
		return 1, mode
	end
	return 1 - math.exp(-dt / Snap.tau), mode
end

return Snap
