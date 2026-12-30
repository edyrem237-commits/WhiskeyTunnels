--!strict
-- Unpack atlas sheets with an in-flight lock. Panels binds the Roblox loader;
-- tests bind a stub so Play / Load / map / creator cannot skip the lock.
--
-- Lua locals are not hoisted: a function that calls `loadList` *before*
-- `local function loadList` looks up a nil global at runtime. Play hit that
-- at Panels.luau:111 (`attempt to call a nil value`) after boot had already
-- succeeded, because boot uses loadMode (defined after loadList) while Play
-- used loadSheets (defined before it).
local SheetLoad = {}

export type Opts = {
	load: (number) -> any,
	wait: (() -> ())?,
	valid: ((number) -> boolean)?,
}

local loadFn: ((number) -> any)? = nil
local waitFn: (() -> ())? = nil
local validFn: ((number) -> boolean)? = nil
local cache: { [number]: any } = {}
local inflight: { [number]: boolean } = {}

function SheetLoad.bind(opts: Opts)
	loadFn = opts.load
	waitFn = opts.wait
	validFn = opts.valid
end

function SheetLoad.reset()
	table.clear(cache)
	table.clear(inflight)
end

function SheetLoad.ready(n: number): boolean
	return cache[n] ~= nil
end

function SheetLoad.get(n: number): any?
	return cache[n]
end

function SheetLoad.cached(): { [number]: any }
	return cache
end

function SheetLoad.busy(n: number): boolean
	return inflight[n] == true
end

local function pause()
	if waitFn then
		waitFn()
	end
end

local function inRange(n: number): boolean
	if type(n) ~= "number" or n ~= n then
		return false
	end
	if validFn then
		return validFn(n)
	end
	return n >= 1
end

function SheetLoad.ensure(n: number): any?
	if not inRange(n) then
		return nil
	end
	if cache[n] ~= nil then
		return cache[n]
	end
	-- Rapid Play / map / creator clicks must not unpack the same sheet twice.
	while inflight[n] do
		pause()
		if cache[n] ~= nil then
			return cache[n]
		end
	end
	if cache[n] ~= nil then
		return cache[n]
	end
	local load = loadFn
	if not load then
		error("SheetLoad.bind required")
	end
	inflight[n] = true
	local ok, result = pcall(load, n)
	inflight[n] = false
	if ok and result ~= nil then
		cache[n] = result
	end
	return cache[n]
end

function SheetLoad.loadList(list: { number }?, progress: ((number) -> ())?)
	local rows: { number } = if type(list) == "table" then list else {}
	local total = math.max(1, #rows)
	for i, n in rows do
		if type(n) == "number" then
			local pic = SheetLoad.ensure(n)
			if inRange(n) and pic == nil then
				error(`sheet {n} failed to unpack`)
			end
		end
		if progress then
			progress(i / total)
		end
		pause()
	end
	if progress then
		progress(1)
	end
end

function SheetLoad.sheetsForPics(names: { string }?, pics: { [string]: { number } }): { number }
	local used: { [number]: boolean } = {}
	if type(names) == "table" then
		for _, name in names do
			local p = pics[name]
			if p and type(p[1]) == "number" then
				used[p[1]] = true
			end
		end
	end
	local list = {}
	for n in used do
		table.insert(list, n)
	end
	table.sort(list)
	return list
end

return SheetLoad
