--!strict
-- Counts and colours for js/26-fx.js fireboltBurst, so CLI tests can check them without Roblox instances.
local FireFx = {
	shards = 9,
	sparks = 14,
	smoke = 4,
	scorchLife = 2,
	ringLife = 0.3,
	scorchR = 0.4,
	flame = {
		{ 255, 253, 240 },
		{ 255, 224, 122 },
		{ 255, 138, 61 },
		{ 225, 75, 75 },
	},
	smokeRgb = { 51, 44, 39 },
}

return FireFx
