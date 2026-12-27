--!strict
-- Day, night, weather and fog radii from the web game (js/01-config.js, data/defaults.json vision).
local Numbers = require("./data/Numbers")

local DAY = 300
local NIGHT = 300
local WEATHER_SECONDS = 90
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
	local span = DAY + NIGHT
	local inDay = clock % span
	local night = inDay >= DAY
	local weather = WEATHERS[(math.floor(clock / WEATHER_SECONDS) % #WEATHERS) + 1]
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
		cycle = inDay / span,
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

return Look
