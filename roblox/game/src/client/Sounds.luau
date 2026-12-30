--!strict
-- The web game's sounds. Roblox only plays what was uploaded to it, so upload the files and insert them anywhere in the
-- place: each becomes a Sound with its file's name, and is found here by that name. A few that come with Roblox stand in
-- for the ones that are missing.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Bank = require(Shared.data.Sounds)
local SoundsVol = require(Shared.SoundsVol)
local Look = require(Shared.Look)

local HEARD = 14 * Config.tile -- studs until a sound has faded away
local STAND_IN: { [string]: string } = {
	swing_sword = "rbxasset://sounds/swordslash.wav",
	swing_axe = "rbxasset://sounds/swordlunge.wav",
	swing_mace = "rbxasset://sounds/swordlunge.wav",
	hit_flesh = "rbxasset://sounds/action_footsteps_plastic.mp3",
	block = "rbxasset://sounds/unsheath.wav",
	parry = "rbxasset://sounds/unsheath.wav",
	guard_break = "rbxasset://sounds/unsheath.wav",
	hurt = "rbxasset://sounds/hit.wav",
	winded = "rbxasset://sounds/action_jump.mp3",
	jump = "rbxasset://sounds/action_jump.mp3",
	step_grass = "rbxasset://sounds/action_footsteps_plastic.mp3",
	step_snow = "rbxasset://sounds/action_footsteps_plastic.mp3",
	step_stone = "rbxasset://sounds/action_footsteps_plastic.mp3",
	step_wood = "rbxasset://sounds/action_footsteps_plastic.mp3",
	step_water = "rbxasset://sounds/impact_water.mp3",
	splash_in = "rbxasset://sounds/impact_water.mp3",
	zombie_groan = "rbxasset://sounds/action_falling.mp3",
	zombie_attack = "rbxasset://sounds/swordlunge.wav",
	zombie_death = "rbxasset://sounds/action_falling.mp3",
	enemy_windup = "rbxasset://sounds/switch.wav",
	cast_fire = "rbxasset://sounds/electronicpingshort.wav",
	fireball_boom = "rbxasset://sounds/impact_water.mp3",
	flame_ignite = "rbxasset://sounds/electronicpingshort.wav",
	flame_roar = "rbxasset://sounds/impact_water.mp3",
	clerical = "rbxasset://sounds/electronicpingshort.wav",
	level_up = "rbxasset://sounds/electronicpingshort.wav",
	member_fall = "rbxasset://sounds/action_falling.mp3",
	wave_start = "rbxasset://sounds/button.wav",
	wave_clear = "rbxasset://sounds/electronicpingshort.wav",
	heal_item = "rbxasset://sounds/electronicpingshort.wav",
	ui_click = "rbxasset://sounds/switch.wav",
	container_open = "rbxasset://sounds/unsheath.wav",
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
	coin = "rbxasset://sounds/electronicpingshort.wav",
	splash_out = "rbxasset://sounds/impact_water.mp3",
	crossbow_shot = "rbxasset://sounds/swordlunge.wav",
	crossbow_reload = "rbxasset://sounds/unsheath.wav",
	weather_rain = "rbxasset://sounds/impact_water.mp3",
	weather_wind = "rbxasset://sounds/action_falling.mp3",
	thunder = "rbxasset://sounds/impact_water.mp3",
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
for name, id in STAND_IN do
	if not ready[name] then
		local sound = Instance.new("Sound")
		sound.Name = name
		sound.SoundId = id
		sound.Parent = SoundService
		ready[name] = { sounds = { sound }, last = -9, number = 0 }
	end
end

local ear = Vector3.zero
local Sounds = {}
-- Web WT_SND.noMuffle: the silent menu fight must not duck the menu music.
Sounds.noMuffle = false
local music: Sound? = nil
local musicFade: RBXScriptConnection? = nil

-- Where the player listens from.
function Sounds.listen(at: Vector3)
	ear = at
end
-- `at` is where it happens; without it the sound is as loud everywhere.
function Sounds.play(name: string, at: Vector3?, volume: number?)
	local entry, bank = ready[name], Bank[name]
	local now = os.clock()
	local gap = if bank then bank.gap else 0.12
	local vol = if bank then bank.volume else 0.7
	local vary = if bank then bank.vary else 0.08
	if not entry or #entry.sounds == 0 or now - entry.last < gap then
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
	local bus = if bank and type((bank :: any).bus) == "string" then (bank :: any).bus else "sfx"
	sound.Volume = vol * near * (volume or 1) * SoundsVol.gain(bus)
	sound.PlaybackSpeed = 1 + (math.random() * 2 - 1) * vary
	SoundService:PlayLocalSound(sound)
end

function Sounds.stopMusic()
	if musicFade then
		musicFade:Disconnect()
		musicFade = nil
	end
	if music then
		music:Stop()
		music:Destroy()
		music = nil
	end
end

-- Web music_menu: loop, Music bus, 5s first fade-in once the file is playing.
function Sounds.playMusic(name: string): boolean
	local entry, bank = ready[name], Bank[name]
	if not entry or #entry.sounds == 0 then
		return false
	end
	if music and music.Name == name and music.IsPlaying then
		music.Volume = (if bank then bank.volume else 1) * SoundsVol.gain("music")
		return true
	end
	Sounds.stopMusic()
	local src = entry.sounds[1]
	local s = src:Clone()
	s.Name = name
	s.Looped = true
	s.Volume = 0
	s.Parent = SoundService
	music = s
	s:Play()
	local target = (if bank then bank.volume else 1) * SoundsVol.gain("music")
	local t0 = os.clock()
	musicFade = game:GetService("RunService").Heartbeat:Connect(function()
		if music ~= s then
			return
		end
		local u = math.clamp((os.clock() - t0) / 5, 0, 1)
		s.Volume = target * u
		if u >= 1 and musicFade then
			musicFade:Disconnect()
			musicFade = nil
		end
	end)
	return true
end

local beds: { [string]: Sound } = {}

local function bedOf(name: string): Sound?
	if beds[name] then
		return beds[name]
	end
	local entry = ready[name]
	if not entry or #entry.sounds == 0 then
		return nil
	end
	local src = entry.sounds[1]
	local sound = Instance.new("Sound")
	sound.Name = name .. "_loop"
	sound.SoundId = src.SoundId
	sound.Looped = true
	sound.Parent = SoundService
	beds[name] = sound
	return sound
end

-- Web setLoop: one fading bed per id. Volume 0 stops.
function Sounds.loop(name: string, volume: number)
	local sound = bedOf(name)
	if not sound then
		return
	end
	local bank = Bank[name]
	local bus = if bank and type((bank :: any).bus) == "string" then (bank :: any).bus else "ambience"
	local vol = math.max(0, volume) * SoundsVol.gain(bus)
	sound.Volume = vol
	if vol <= 0.001 then
		if sound.IsPlaying then
			sound:Stop()
		end
		return
	end
	if not sound.IsPlaying then
		sound:Play()
	end
end

-- Web js/16-audio.js updateWeatherAudio.
function Sounds.weather(kind: string)
	local rain, wind = Look.weatherGain(kind)
	Sounds.loop("weather_rain", rain)
	Sounds.loop("weather_wind", wind)
end

return Sounds
