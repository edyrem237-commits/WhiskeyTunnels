--!strict
-- Day, night, weather and fog radii from the web game (js/01-config.js, data/defaults.json vision).
local Numbers = require("./data/Numbers")

local DAY = 300
local NIGHT = 300
-- Web js/11-update.js: weather.timer = 75 + rnd()*60. Clock-hash stands in for the world seed.
local WEATHERS = { "sunny", "rainy", "thunder", "windy" }

local Look = {}

export type Sky = {
	night: boolean,
	weather: string,
	cycle: number, -- 0 day-start to 1 night-end
	rain: boolean,
	fogStart: number, -- tiles
	fogEnd: number,
}

function Look.sky(clock: number, torch: boolean?): Sky
	local daySpan = DAY + NIGHT
	local inDay = clock % daySpan
	local night = inDay >= DAY
	local t, n = 0, 0
	while true do
		local weatherSpan = 75 + (n * 17 % 60)
		if t + weatherSpan > clock then
			break
		end
		t += weatherSpan
		n += 1
	end
	local weather = WEATHERS[(n % #WEATHERS) + 1]
	local v = (Numbers :: any).vision
	local near = if v then (if night then v.nightNear else v.near) else (if night then 2 else 4)
	local ahead = if v then (if night then v.nightAhead else v.ahead) else (if night then 4.5 else 14)
	if torch and v then
		ahead = math.max(ahead, v.torchAhead or ahead)
		near = math.max(near, v.near or near)
	end
	return {
		night = night,
		weather = weather,
		cycle = inDay / daySpan,
		rain = weather == "rainy" or weather == "thunder",
		fogStart = near,
		fogEnd = ahead + 2,
	}
end

function Look.fogColor(night: boolean): { number }
	if night then
		return { 18, 20, 28 }
	end
	return { 148, 158, 148 }
end

-- Same iso camera distance as init.client (800px view, 88px web tile, FOV 20).
function Look.cameraDistance(tile: number): number
	local lens = 20
	return 800 * tile * math.sqrt(2) / 88 / 2 / math.tan(math.rad(lens / 2))
end

-- Lighting fog in studs. Web fogStart/fogEnd are tile vision around the player, not camera distance.
-- Using those radii * tile as Lighting.FogStart/FogEnd (64 studs) while the iso camera sits ~146 studs
-- away paints the whole view FogColor — the 8924af1 gray-green screen.
function Look.haze(cameraDist: number, night: boolean): (number, number)
	local start = cameraDist * 1.25
	local finish = cameraDist * (if night then 1.85 else 2.4)
	return start, finish
end

-- js/02-core.js nightFactor: 20s dusk each side of the 300s day / 300s night.
function Look.nightFactor(clock: number): number
	local span = DAY + NIGHT
	local t = clock % span
	if t < 0 then
		t += span
	end
	local dusk = 20
	if t < DAY - dusk then
		return 0
	end
	if t < DAY + dusk then
		return (t - (DAY - dusk)) / (2 * dusk)
	end
	if t < span - dusk then
		return 1
	end
	return (span - t) / dusk
end

-- Web js/16-audio.js updateWeatherAudio peaks. Rain loop is #342 (18s padded CC0); Roblox uses a stand-in until upload.
function Look.weatherGain(kind: string): (number, number)
	if kind == "thunder" then
		return 0.17, 0.045
	elseif kind == "rainy" then
		return 0.12, 0.015
	elseif kind == "windy" then
		return 0, 0.085
	end
	return 0, 0
end

function Look.rainLoopSeconds(): number
	return 18
end

return Look
