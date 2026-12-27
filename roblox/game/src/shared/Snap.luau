--!strict
-- How far the predicted figure may lead the sim before the server tugs it. The sim stays
-- authoritative. The client no longer walks with Humanoid WalkSpeed (that fought this tug every
-- frame). Keep is for knockback / crowd the predictor does not apply; it is not extra camera ease.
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
