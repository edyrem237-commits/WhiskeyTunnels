--!strict
-- Rough server tick cost with many zombies (luau --codegen bench-zombie-step.luau)
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Numbers = require("./src/shared/data/Numbers")

local DT = 1 / Config.simRate
local g = Game.new(true)
local m = g:join(1)
g.wave = 30
g.phase = "fight"
g.flow = Field.flow({ m }, 1e9)
local p = Field.spawns[1]
for i = 1, 300 do
	g.zombies[i] = {
		slot = i, name = "zombie", kind = Numbers.zombie, look = 0,
		x = p[1] + 0.5 + (i % 20) * 0.1, y = p[2] + 0.5 + (i // 20) * 0.1,
		face = 0, hp = 100, maxHp = 100, level = 1, bite = 1,
		state = "chase", side = 0, t = 0, stun = 0, dazed = 0, slow = 0, hurt = 0,
		pushX = 0, pushY = 0, target = nil, lastBy = nil, burn = 0, burnTick = 0,
		stillX = 0, stillY = 0, still = 0, lonely = 0,
	}
	g.slots = 300
end

local function time(n: number)
	local t0 = os.clock()
	for _ = 1, n do
		g:step(DT)
	end
	return (os.clock() - t0) / n * 1000
end

print(string.format("stepZombies slice (300 zombies, wave 30): %.3f ms per tick", time(40)))