--!strict
local Field = require("./src/shared/Field")
local middle = Field.size / 2
local targets = { { x = middle, y = middle } }
local run = Field.flowBegin(targets, 1e9)
local t0 = os.clock()
Field.flowStep(run, Field.FLOW_STEPS)
print(string.format("one %d-step slice: %.3f ms", Field.FLOW_STEPS, (os.clock() - t0) * 1000))