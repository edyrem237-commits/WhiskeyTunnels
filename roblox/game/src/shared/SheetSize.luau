--!strict
-- Atlas cell UV needs each sheet's width/height. The metadata module is tiny
-- (`SheetN.luau` is just width/height/parts); the cost in Studio was calling
-- WaitForChild once per picture (~19k) instead of once per sheet (335).
local SheetSize = {}

local loadFn: ((number) -> (number, number))? = nil
local cache: { [number]: { w: number, h: number } } = {}

function SheetSize.bind(load: (number) -> (number, number))
	loadFn = load
end

function SheetSize.reset()
	table.clear(cache)
end

function SheetSize.ready(n: number): boolean
	return cache[n] ~= nil
end

function SheetSize.cached(): number
	local n = 0
	for _ in cache do
		n += 1
	end
	return n
end

function SheetSize.get(n: number): (number, number)
	local s = cache[n]
	if s then
		return s.w, s.h
	end
	local load = loadFn
	assert(load, "SheetSize.bind required")
	local w, h = load(n)
	cache[n] = { w = w, h = h }
	return w, h
end

-- Naive: one lookup per picture. After: unique sheets only. Same UVs.
function SheetSize.uniqueSheets(pics: { [string]: { number } }): { number }
	local used: { [number]: boolean } = {}
	for _, p in pics do
		local n = p[1]
		if type(n) == "number" then
			used[n] = true
		end
	end
	local list = {}
	for n in used do
		table.insert(list, n)
	end
	table.sort(list)
	return list
end

return SheetSize
