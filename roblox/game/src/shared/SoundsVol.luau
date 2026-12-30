--!strict
-- Web SET.vol / WT_SND.user (js/17-menu.js, js/16-audio.js, js/sound.js).
-- Slider names and defaults match web: all 1. Mix in sounds.json is not applied here,
-- so 100% on every row stays as loud as the current Roblox match.
local SoundsVol = {}

SoundsVol.BUSES = { "master", "sfx", "ui", "ambience", "music" }
SoundsVol.STEP = 0.05

export type Vol = { master: number, sfx: number, ui: number, ambience: number, music: number }

local function clamp01(v: number): number
	return math.clamp(v, 0, 1)
end

function SoundsVol.defaults(): Vol
	return { master = 1, sfx = 1, ui = 1, ambience = 1, music = 1 }
end

local user: Vol = SoundsVol.defaults()

function SoundsVol.get(): Vol
	return {
		master = user.master,
		sfx = user.sfx,
		ui = user.ui,
		ambience = user.ambience,
		music = user.music,
	}
end

function SoundsVol.set(bus: string, v: number)
	if user[bus] ~= nil then
		(user :: any)[bus] = clamp01(v)
	end
end

function SoundsVol.setAll(v: Vol)
	user.master = clamp01(v.master)
	user.sfx = clamp01(v.sfx)
	user.ui = clamp01(v.ui)
	user.ambience = clamp01(v.ambience)
	user.music = clamp01(v.music)
end

function SoundsVol.bump(bus: string, dir: number): number
	local cur = (user :: any)[bus]
	if type(cur) ~= "number" then
		return 1
	end
	local nextV = clamp01(cur + dir * SoundsVol.STEP)
	;(user :: any)[bus] = nextV
	return nextV
end

function SoundsVol.reset()
	user = SoundsVol.defaults()
end

-- Applied volume for a sound on `bus`: user.master × user[bus].
function SoundsVol.gain(bus: string): number
	local b = (user :: any)[bus]
	if type(b) ~= "number" then
		b = 1
	end
	return clamp01(user.master) * clamp01(b)
end

function SoundsVol.encode(): string
	local v = SoundsVol.get()
	return `{v.master},{v.sfx},{v.ui},{v.ambience},{v.music}`
end

function SoundsVol.decode(s: string?): Vol
	local out = SoundsVol.defaults()
	if type(s) ~= "string" or s == "" then
		return out
	end
	local p = string.split(s, ",")
	for i, bus in SoundsVol.BUSES do
		local n = tonumber(p[i])
		if n then
			(out :: any)[bus] = clamp01(n)
		end
	end
	return out
end

function SoundsVol.validEncode(s: string): boolean
	if type(s) ~= "string" then
		return false
	end
	local p = string.split(s, ",")
	if #p ~= 5 then
		return false
	end
	for _, x in p do
		local n = tonumber(x)
		if not n or n < 0 or n > 1 then
			return false
		end
	end
	return true
end

return SoundsVol
