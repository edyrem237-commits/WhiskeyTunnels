--!strict
-- Spare things to use again. Whoever destroys what they came from must `clear` too:
-- Roblox locks a destroyed part's Parent, and reusing one errors.
local Pool = {}

function Pool.new<T>(make: () -> T)
	local spare: { T } = {}
	return {
		take = function(): T
			return table.remove(spare) or make()
		end,
		give = function(thing: T)
			table.insert(spare, thing)
		end,
		clear = function()
			table.clear(spare)
		end,
	}
end

return Pool
