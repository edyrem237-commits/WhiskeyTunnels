--!strict
-- Prints Doll.plan layers as TSV. Driven by tools/roblox-doll.js (real Luau, not a JS replay).
-- Usage: luau compose-doll.luau   (reads src/shared/data/DollJobs.luau)
local Doll = require("./src/shared/Doll")
local DollPose = require("./src/shared/DollPose")

local jobs = (require :: any)("./src/shared/data/DollJobs")
if type(jobs) ~= "table" then
	error("DollJobs.luau did not return a table")
end

for i, job in jobs do
	local state = DollPose.newState()
	if job.state then
		state.body = job.state.body
		state.head = job.state.head
		state.turn = job.state.turn or 0
		state.turnAt = job.state.turnAt or 0
	end
	local plan = Doll.plan(job.o, state, job.opts)
	print(`JOB\t{job.name or i}`)
	print(Doll.dump(plan))
	print("END")
end
