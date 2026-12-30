--!strict
-- Prints Doll.plan layers as TSV. Driven by tools/roblox-doll.js (real Luau, not a JS replay).
-- Usage: luau compose-doll.luau   (reads src/shared/data/DollJobs.luau)
local Doll = require("./src/shared/Doll")
local DollPose = require("./src/shared/DollPose")

local jobs = (require :: any)("./DollJobs")
if type(jobs) ~= "table" then
	error("DollJobs.luau did not return a table")
end

-- Keep one ViewState per GIF clip so walk→attack / turn-while-walk carry web's last view
-- (js/24-characters.js states WeakMap). Isolated stills still start fresh.
local clipState: { [string]: DollPose.ViewState } = {}
for i, job in jobs do
	local name = job.name or tostring(i)
	local clip = string.match(name, "^(.-)_%d+$") or name
	local state = clipState[clip]
	if not state then
		state = DollPose.newState()
		if job.state then
			state.body = job.state.body
			state.head = job.state.head
			state.turn = job.state.turn or 0
			state.turnAt = job.state.turnAt or 0
		end
		clipState[clip] = state
	end
	local plan = Doll.plan(job.o, state, job.opts)
	print(`JOB\t{name}`)
	print(Doll.dump(plan))
	print("END")
end
