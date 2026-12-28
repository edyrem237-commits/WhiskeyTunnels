--!strict
-- Ease the drawn figure toward the predicted (or previewed) pose. The server
-- does not pull the Humanoid. Hard is teleports, character switch, and knockback
-- the predictor did not apply. Small reconciliation errors ease; a single frame
-- of predicted motion is followed so 60/144 Hz drawing stays smooth.
local Snap = {
	keep = 0.62, -- tiles: small correction, ease
	hard = 2.2, -- tiles: snap the draw pose at once
	tau = 0.28, -- seconds to close ~63% of a medium error
	tauSmall = 0.08, -- faster ease for keep-range corrections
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
	if mode == "hard" then
		return 1, mode
	end
	if mode == "keep" then
		if errTiles < 1e-6 then
			return 0, mode
		end
		return 1 - math.exp(-dt / Snap.tauSmall), mode
	end
	return 1 - math.exp(-dt / Snap.tau), mode
end

-- One frame of intended motion is followed; bigger gaps (replay) ease.
function Snap.followSlack(dt: number, pace: number?): number
	return math.max(0.02, (pace or 4) * dt) + 0.03
end

-- Ease only the drawn character toward the predicted pose. `hard` is switch / teleport.
function Snap.draw(drawX: number, drawY: number, predX: number, predY: number, dt: number, hard: boolean?, pace: number?): (number, number, string, number)
	local dx, dy = predX - drawX, predY - drawY
	local err = math.sqrt(dx * dx + dy * dy)
	if hard == true then
		return predX, predY, "hard", err
	end
	if err <= Snap.followSlack(dt, pace) then
		return predX, predY, "keep", err
	end
	local k, mode = Snap.k(err, dt)
	return drawX + dx * k, drawY + dy * k, mode, err
end

return Snap
