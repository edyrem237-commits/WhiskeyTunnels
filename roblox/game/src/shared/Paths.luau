--!strict
-- What the path skills in data/defaults.json `pathSkills` change (web js/44-paths.js). So far the Cleric's and the
-- Nun's; their trees are data/skills.json, and companions learn them as they level.
local Numbers = require("./data/Numbers")
local Data = require("./data/Skills")

local S = (Numbers :: any).pathSkills

local Paths = {}

-- What a member of this tree has bought by this level: a path point at each path level, spent on the furthest skill
-- open (web js/21-story.js autoSpendPoints).
function Paths.learned(class: string, level: number): { [string]: boolean }
	local tree = (Data :: any)[class].tree
	local order: { [any]: number } = {}
	local byId: { [any]: any } = {}
	for i, n in tree.nodes do
		order[n], byId[n.id] = i, n
	end
	local byLevel = table.clone(tree.nodes)
	table.sort(byLevel, function(a: any, b: any)
		local x, y = a.level or 1, b.level or 1
		if x ~= y then
			return x > y
		end
		return order[a] < order[b]
	end)
	local owned: { [any]: boolean } = {}
	local out: { [string]: boolean } = {}
	for l = 1, level do
		if not table.find((Numbers.levels :: any).pathPointLevels, l) then
			continue
		end
		for _, n in byLevel do
			local key = n.key and string.match(n.key, "%.(%w+)$")
			if not key or n.free or owned[n.id] or l < (n.level or 1) or (S[key] and S[key].archived) then
				continue
			end
			local open = true
			for _, e in tree.links do
				if e.to == n.id and not byId[e.from].free and not owned[e.from] then
					open = false
				end
			end
			if open then
				owned[n.id] = true
				out[key] = true
				break
			end
		end
	end
	return out
end

function Paths.has(m: any, id: string): boolean
	return m.pathSk ~= nil and m.pathSk[id] == true
end

-- `field` of a learned skill, else nothing.
function Paths.add(m: any, id: string, field: string): number
	return if Paths.has(m, id) then S[id][field] else 0
end

return Paths
