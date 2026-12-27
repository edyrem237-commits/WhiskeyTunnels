--!strict
-- The sounds, by what they are for. These are the few that come with Roblox; the game's own need uploading first, and then
-- their asset numbers go here.
local SoundService = game:GetService("SoundService")

local FILES = {
	swing = { "rbxasset://sounds/swordslash.wav", 0.35 },
	heavy = { "rbxasset://sounds/swordlunge.wav", 0.4 },
	guard = { "rbxasset://sounds/unsheath.wav", 0.5 },
}

local made: { [string]: Sound } = {}
return function(name: string, speed: number?)
	local file = FILES[name]
	if not file then
		return
	end
	local sound = made[name]
	if not sound then
		sound = Instance.new("Sound")
		sound.Name = name
		sound.SoundId = file[1] :: string
		sound.Volume = file[2] :: number
		sound.Parent = SoundService
		made[name] = sound
	end
	sound.PlaybackSpeed = speed or 1
	SoundService:PlayLocalSound(sound)
end
