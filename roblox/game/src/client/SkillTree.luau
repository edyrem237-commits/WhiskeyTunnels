--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Skills = require(Shared.Skills)
local Hud = require(script.Parent.Hud)

local SkillTree = {}
local open = false

function SkillTree.toggle(class: string, level: number, points: number, onBuy: (id: number) -> ())
	local tree = Skills.treeFor(class)
	if not tree then
		Hud.say("", "No skill tree for this class", 1.2)
		return
	end
	open = not open
	if not open then
		Hud.ordersClose()
		return
	end
	local rows: { { id: string, label: string } } = {}
	local fake = { level = level, points = points, ranks = {}, stats = { spells = {} } }
	for _, node in tree.nodes do
		if node.entry and node.entry ~= "" and node.name and node.name ~= "" then
			if Skills.nodeUnlocked(fake :: any, tree, node) and Skills.unspent(fake :: any) > 0 then
				table.insert(rows, { id = tostring(node.id), label = `{node.name} (Lv {node.level})` })
			end
		end
	end
	if #rows == 0 then
		Hud.say("", "No skills ready to buy", 1.2)
		open = false
		return
	end
	table.insert(rows, { id = "close", label = "Close" })
	Hud.ordersOpen("Skill tree", rows, function(id)
		if id == "close" then
			open = false
			return
		end
		onBuy(tonumber(id) :: number)
	end)
end

function SkillTree.close()
	open = false
	Hud.ordersClose()
end

return SkillTree