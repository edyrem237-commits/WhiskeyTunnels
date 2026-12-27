--!strict
-- Zombie Waves build pieces, same order as js/01-config.js PIECES plus the bard piano.
local Numbers = require("./data/Numbers")

export type Kind = string

local BuildKinds = {}

BuildKinds.list = { "wall", "gate", "barricade", "spikes", "platform", "steps", "ballista", "brazier", "piano" }

BuildKinds.names = {
	wall = "Wall",
	gate = "Gate",
	barricade = "Barricade",
	spikes = "Spikes",
	platform = "Platform",
	steps = "Steps",
	ballista = "Ballista",
	brazier = "Brazier",
	piano = "Piano",
}

function BuildKinds.at(index: number): string
	local i = ((index - 1) % #BuildKinds.list) + 1
	return BuildKinds.list[i]
end

function BuildKinds.pic(kind: string, mat: string, open: boolean?): string
	local name = `fort_{kind}_{mat}`
	if open and kind == "gate" then
		name ..= "_open"
	end
	return name
end

function BuildKinds.cost(kind: string, mat: string): (number, number)
	local d = (Numbers.build :: any)[kind]
	if not d then
		return 0, 0
	end
	if mat == "iron" then
		return 0, d.iron or 0
	end
	return d.wood or 0, 0
end

function BuildKinds.collides(kind: string): boolean
	local d = (Numbers.build :: any)[kind]
	return d ~= nil and d.stands ~= false
end

return BuildKinds
