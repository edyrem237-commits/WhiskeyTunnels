--!strict
-- The web game's sounds. Roblox only plays what was uploaded to it, so upload the files and insert them anywhere in the
-- place: each becomes a Sound with its file's name, and is found here by that name. A few that come with Roblox stand in
-- for the ones that are missing.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Bank = require(Shared.data.Sounds)

local HEARD = 14 * Config.tile -- studs until a sound has faded away
local STAND_IN: { [string]: string } = {
	swing_sword = "rbxasset://sounds/swordslash.wav",
	swing_axe = "rbxasset://sounds/swordlunge.wav",
	swing_mace = "rbxasset://sounds/swordlunge.wav",
	block = "rbxasset://sounds/unsheath.wav",
	parry = "rbxasset://sounds/unsheath.wav",
	guard_break = "rbxasset://sounds/unsheath.wav",
	bow_shot = "rbxasset://sounds/swordlunge.wav",
	arrow_shot = "rbxasset://sounds/swordlunge.wav",
	ballista = "rbxasset://sounds/swordlunge.wav",
	musket_shot = "rbxasset://sounds/impact_water.mp3",
	musket_cock = "rbxasset://sounds/switch.wav",
	musket_snap = "rbxasset://sounds/switch.wav",
	draw_weapon = "rbxasset://sounds/unsheath.wav",
	build_place = "rbxasset://sounds/button.wav",
	bard_lute = "rbxasset://sounds/electronicpingshort.wav",
	bard_snare = "rbxasset://sounds/electronicpingshort.wav",
	bard_protoguitar = "rbxasset://sounds/electronicpingshort.wav",
	bard_fife = "rbxasset://sounds/electronicpingshort.wav",
	bard_protosax = "rbxasset://sounds/electronicpingshort.wav",
	bard_trumpet = "rbxasset://sounds/electronicpingshort.wav",
}

type Entry = { sounds: { Sound }, last: number, number: number }
local ready: { [string]: Entry } = {}

-- an upload may lose the marks in its name
local function plain(name: string): string
	return (string.gsub(string.gsub(string.lower(name), "%.mp3$", ""), "[^%w]", ""))
end
local uploaded: { [string]: string } = {}
for _, place in { SoundService, ReplicatedStorage, workspace } :: { Instance } do
	for _, thing in place:GetDescendants() do
		if thing:IsA("Sound") then
			uploaded[plain(thing.Name)] = thing.SoundId
		end
	end
end
for name, bank in Bank do
	local entry: Entry = { sounds = {}, last = -9, number = 0 }
	for _, file in bank.files do
		local id = uploaded[plain(file)]
		if id then
			local sound = Instance.new("Sound")
			sound.Name = file
			sound.SoundId = id
			sound.Parent = SoundService
			table.insert(entry.sounds, sound)
		end
	end
	if #entry.sounds == 0 and STAND_IN[name] then
		local sound = Instance.new("Sound")
		sound.Name = name
		sound.SoundId = STAND_IN[name]
		sound.Parent = SoundService
		table.insert(entry.sounds, sound)
	end
	ready[name] = entry
end

local ear = Vector3.zero
local Sounds = {}
-- Where the player listens from.
function Sounds.listen(at: Vector3)
	ear = at
end
-- `at` is where it happens; without it the sound is as loud everywhere.
function Sounds.play(name: string, at: Vector3?, volume: number?)
	local entry, bank = ready[name], Bank[name]
	local now = os.clock()
	if not entry or #entry.sounds == 0 or now - entry.last < bank.gap then
		return
	end
	local near = if at then 1 - (at - ear).Magnitude / HEARD else 1
	if near <= 0 then
		return
	end
	entry.last = now
	-- never the same recording twice in a row
	entry.number = (entry.number + math.random(1, math.max(1, #entry.sounds - 1)) - 1) % #entry.sounds + 1
	local sound = entry.sounds[entry.number]
	sound.Volume = bank.volume * near * (volume or 1)
	sound.PlaybackSpeed = 1 + (math.random() * 2 - 1) * bank.vary
	SoundService:PlayLocalSound(sound)
end
return Sounds
