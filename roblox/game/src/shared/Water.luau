--!strict
-- Wade, sink and deep water from data/defaults.json `water`. Numbers.water stays the speed
-- multiplier (0.35) so existing callers keep working.
local Numbers = require("./data/Numbers")

local Water = {
	speed = (Numbers :: any).water :: number,
	sink = 0.58,
	deepSink = 1.3,
	wadeTiles = 2,
	deepStaminaShare = 0.18,
	drownSeconds = 1.5,
	driftSpeed = 2.2,
}

function Water.mul(wet: boolean): number
	return if wet then Water.speed else 1
end

return Water
