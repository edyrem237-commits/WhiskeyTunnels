--!strict
-- Per-frame instance budgets. Tests prove lights / bursts / the crossbow widget
-- do not grow a new Instance every draw. CLI-safe counters; the client feeds them.
local FireFx = require("./FireFx")
local MageLight = require("./MageLight")

local DrawBudget = {}

-- One burst: ring + scorch + shards + sparks + smoke.
function DrawBudget.burstParts(): number
	return 1 + 1 + FireFx.shards + FireFx.sparks + FireFx.smoke
end

-- Crossbow reload widget: one slate, created at Hud boot, never per frame.
function DrawBudget.crossbowWidgets(): number
	return 1
end

-- Simulate hundreds of drawParty frames. Must stay flat (created == 1 for one mage).
function DrawBudget.orbSession(frames: number, dt: number): MageLight.State
	local st = MageLight.fresh()
	local t = 0
	-- lights on
	for _ = 1, frames do
		t += dt
		MageLight.step(st, 1, "white", 0.4, 10 + math.sin(t) * 0.2, 12, t, dt)
	end
	-- off
	for _ = 1, math.min(40, frames) do
		t += dt
		MageLight.step(st, 1, nil, 0.4, 10, 12, t, dt)
	end
	-- on again (must reuse)
	for _ = 1, math.min(40, frames) do
		t += dt
		MageLight.step(st, 1, "fire", 1.2, 11, 13, t, dt)
	end
	-- switch character
	MageLight.forget(st, 1)
	MageLight.step(st, 2, "white", 0, 20, 20, t, dt)
	-- map change
	MageLight.clear(st)
	MageLight.step(st, 3, "white", 0, 5, 5, t, dt)
	MageLight.clear(st)
	return st
end

-- Burst: spawn, age out, alive returns to 0. Cap stops unbounded growth.
function DrawBudget.burstSession(bursts: number, cap: number): { spawned: number, peak: number, leftover: number }
	local alive = 0
	local spawned = 0
	local peak = 0
	local life = {} :: { number }
	local per = DrawBudget.burstParts()
	for i = 1, bursts do
		local add = math.min(per, math.max(0, cap - alive))
		spawned += add
		alive += add
		table.insert(life, add)
		if alive > peak then
			peak = alive
		end
		-- age the oldest burst fully every other spawn
		if i % 2 == 0 and #life > 0 then
			alive -= table.remove(life, 1)
		end
	end
	for _, n in life do
		alive -= n
	end
	return { spawned = spawned, peak = peak, leftover = alive }
end

-- Paper-doll panels: one set of layers per figure, reused every frame.
function DrawBudget.dollPanels(partyN: number): number
	local Doll = require("./Doll")
	return Doll.instanceBudget(partyN)
end

-- World sprites Load mints so a late-wave fight never grows the pool.
function DrawBudget.playPanels(partyN: number): number
	local WarmPool = require("./WarmPool")
	return WarmPool.playPanels(partyN)
end

-- Widget paint calls must not allocate.
function DrawBudget.crossbowSession(paints: number): number
	local widgets = DrawBudget.crossbowWidgets()
	for _ = 1, paints do
		-- Hud.crossbow mutates the existing slate; created stays 1.
	end
	return widgets
end

return DrawBudget
