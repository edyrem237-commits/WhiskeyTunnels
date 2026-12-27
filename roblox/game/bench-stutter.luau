--!strict
-- Frame-cost slices: solo rest, a crowded wave, and mode transitions.
-- luau --codegen bench-stutter.luau
-- This is not a Studio play test. Numbers are CPU of Game.step / PlayStart on this machine.
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Maps = require("./src/shared/Maps")
local Numbers = require("./src/shared/data/Numbers")
local PlayStart = require("./src/shared/PlayStart")
local Snap = require("./src/shared/Snap")

local DT = 1 / Config.simRate

local function time(n: number, fn: () -> ()): number
	local t0 = os.clock()
	for _ = 1, n do
		fn()
	end
	return (os.clock() - t0) / n * 1000
end

local function crowd(n: number): Game.Game
	local g = Game.new(true)
	local m = g:join(1)
	g.begun = true
	g.wave = 20
	g.phase = "fight"
	g.flow = Field.flow({ m }, 1e9)
	local p = Field.spawns[1]
	for i = 1, n do
		g.zombies[i] = {
			slot = i,
			name = "zombie",
			kind = Numbers.zombie,
			look = 0,
			x = p[1] + 0.5 + (i % 20) * 0.1,
			y = p[2] + 0.5 + (i // 20) * 0.1,
			face = 0,
			hp = 100,
			maxHp = 100,
			level = 1,
			bite = 1,
			state = "chase",
			side = 0,
			t = 0,
			stun = 0,
			dazed = 0,
			slow = 0,
			hurt = 0,
			pushX = 0,
			pushY = 0,
			target = nil,
			lastBy = nil,
			burn = 0,
			burnTick = 0,
			stillX = 0,
			stillY = 0,
			still = 0,
			lonely = 0,
		}
		g.slots = n
	end
	return g
end

print("stutter bench (luau --codegen, not Studio)")

local rest = Game.new(true)
rest:join(1)
rest.begun = true
rest.phase = "rest"
print(string.format("solo rest step:     %.3f ms", time(80, function()
	rest:step(DT)
end)))

local wait = Game.new(true)
wait:join(1)
wait.begun = false
print(string.format("menu wait step:     %.3f ms", time(80, function()
	wait:step(DT)
end)))

local forty = crowd(40)
print(string.format("crowded 40 step:    %.3f ms", time(40, function()
	forty:step(DT)
end)))

local horde = crowd(300)
print(string.format("crowded 300 step:   %.3f ms", time(20, function()
	horde:step(DT)
end)))

local start = Game.new(true)
start.begun = false
local host = start:join(1)
print(string.format("Play Dungeons:      %.3f ms", time(1, function()
	PlayStart.click(start, host.id, "menu", "delve")
end)))
Field.load(Maps.get("field"))

local islands = Game.new(true)
islands.begun = false
host = islands:join(1)
PlayStart.click(islands, host.id, "menu", "waves")
print(string.format("mapBar Islands:     %.3f ms", time(1, function()
	PlayStart.click(islands, host.id, "mapBar", "islands")
end)))
Field.load(Maps.get("field"))

local walk = Numbers.knight.speed * DT
print(string.format("SNAP walk 1 step:   %s (%.3f tiles)", Snap.mode(walk), walk))
print(string.format("SNAP walk 8 steps:  %s (Humanoid leftover)", Snap.mode(walk * 8)))
print(string.format("SNAP kinematic 0.05:%s", Snap.mode(0.05)))
print("ok")
