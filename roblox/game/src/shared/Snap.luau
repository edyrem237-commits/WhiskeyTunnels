--!strict
-- How far the predicted pose may lead the last processed input before the *drawn*
-- figure eases. The server does not pull the Humanoid. Hard is teleports, character
-- switch, and knockback the predictor did not apply.
local Snap = {
	keep = 0.62, -- tiles: leave the draw pose, prediction is close enough
	hard = 2.2, -- tiles: snap the draw pose at once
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

-- Share of the visual gap to close this frame. 0 means leave the draw pose.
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

-- Ease only the drawn character toward the predicted pose. `hard` is switch / teleport.
function Snap.draw(drawX: number, drawY: number, predX: number, predY: number, dt: number, hard: boolean?): (number, number, string, number)
	local dx, dy = predX - drawX, predY - drawY
	local err = math.sqrt(dx * dx + dy * dy)
	if hard == true then
		return predX, predY, "hard", err
	end
	local k, mode = Snap.k(err, dt)
	if mode == "keep" then
		-- Small corrections still follow the predictor so the camera stays on the figure.
		return predX, predY, mode, err
	end
	return drawX + dx * k, drawY + dy * k, mode, err
end

return Snap
