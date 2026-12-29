--!strict
-- Client start: unpack pictures, then the menu. The LocalScript and the tests run the same steps.
-- PlayStart must not require Game — that compiled the whole sim on the client in 67c0f42 and
-- left Studio on the 3D field with no HUD, sprites, or loading text.

local Boot = {}

Boot.LOAD_SECONDS = 90
Boot.GROUND_SECONDS = 15

function Boot.packFor(id: string): string
	if id == "delve" then
		return "delve"
	end
	return "waves"
end

function Boot.needsShips(id: string): boolean
	return id == "islands"
end

-- Sheet packs a map needs. Islands is waves (zombies, props) PLUS ships, never ships instead of waves.
function Boot.artModes(id: string): { string }
	local pack = Boot.packFor(id)
	if Boot.needsShips(id) then
		return { pack, "ships" }
	end
	return { pack }
end

function Boot.label(id: string): string
	if id == "delve" then
		return "Dungeons"
	end
	if id == "islands" then
		return "The Islands"
	end
	if id == "field" then
		return "Zombie Field"
	end
	return "Zombie Waves"
end

function Boot.failText(problem: string): string
	return "The art could not load. In a published game, turn on Allow Mesh / Image APIs in Experience Settings, Security. ("
		.. problem
		.. ")"
end

function Boot.timeoutText(): string
	return "Loading timed out. The pictures did not finish unpacking."
end

function Boot.groundMissingText(): string
	return "The field did not appear."
end

function Boot.startFailText(problem: string): string
	return "The game failed to start.\n" .. problem
end

export type Sched = {
	now: () -> number,
	wait: (number) -> (),
	spawn: (() -> ()) -> (),
}

-- Run `load` (which may yield) until it returns, throws, or exceeds `limit` seconds.
-- Returns nil on success, "timeout", or the error string. Never hangs past the limit.
function Boot.runLoad(load: ((number) -> ()) -> (), progress: (number) -> (), sched: Sched, limit: number?): string?
	local budget = if type(limit) == "number" then limit else Boot.LOAD_SECONDS
	local done = false
	local problem: string? = nil
	sched.spawn(function()
		local ok, err = pcall(load, progress)
		if not ok then
			problem = tostring(err)
		end
		done = true
	end)
	local t0 = sched.now()
	while not done do
		if sched.now() - t0 > budget then
			return "timeout"
		end
		sched.wait(0.05)
	end
	return problem
end

function Boot.progressWords(share: number): string
	return `Loading {math.floor(math.clamp(share, 0, 1) * 100)}%`
end

export type StartOpts = {
	playStartSource: string?,
	requireMods: (() -> ())?,
	load: ((number) -> ()) -> (),
	progress: (number) -> (),
	waitGround: (number) -> boolean,
	sched: Sched,
	limit: number?,
}

-- The LocalScript sequence after Shared exists: optional require, unpack pictures, wait for Ground.
-- Returns nil on success, or the words to put on screen. Never hangs past the load limit.
function Boot.start(opts: StartOpts): string?
	if opts.playStartSource and Boot.playStartPullsGame(opts.playStartSource) then
		return Boot.startFailText("PlayStart required Game")
	end
	if opts.requireMods then
		local ok, err = pcall(opts.requireMods)
		if not ok then
			return Boot.startFailText(tostring(err))
		end
	end
	local problem = Boot.runLoad(opts.load, opts.progress, opts.sched, opts.limit)
	if problem == "timeout" then
		return Boot.timeoutText()
	end
	if problem then
		return Boot.failText(problem)
	end
	if not opts.waitGround(Boot.GROUND_SECONDS) then
		return Boot.groundMissingText()
	end
	return nil
end

-- True when PlayStart's source pulls in Game. That require is what stuck 67c0f42 on terrain.
function Boot.playStartPullsGame(source: string): boolean
	if string.find(source, "require%s*%(%s*[\"']%.%/Game[\"']%s*%)") then
		return true
	end
	if string.find(source, "require%s*%(%s*[\"']%.%.%/Game[\"']%s*%)") then
		return true
	end
	if string.find(source, "require%s*%(%s*Shared%.Game%s*%)") then
		return true
	end
	return false
end

return Boot
