--!strict
-- Measures Field.flowStep cost vs one-shot Field.flow (run: luau --codegen bench-flow.luau)
local Field = require("./src/shared/Field")

local middle = Field.size / 2
local targets = { { x = middle, y = middle } }
local reach = 1e9

local function time(iters: number, fn: () -> ())
	local t0 = os.clock()
	for _ = 1, iters do
		fn()
	end
	return (os.clock() - t0) / iters * 1000
end

local onceMs = time(20, function()
	Field.flow(targets, reach)
end)

local stepMs = time(200, function()
	local run = Field.flowBegin(targets, reach)
	while true do
		local f = Field.flowStep(run, Field.FLOW_STEPS)
		if f then
			break
		end
	end
end)

print(string.format("flow once: %.3f ms avg", onceMs))
print(string.format("flow stepped (%d/tick): %.3f ms avg per completed field", Field.FLOW_STEPS, stepMs))