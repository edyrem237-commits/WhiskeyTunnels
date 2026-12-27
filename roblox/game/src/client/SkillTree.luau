--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Skills = require(Shared.Skills)
local Hud = require(script.Parent.Hud)

local SkillTree = {}
local open = false

function SkillTree.toggle(class: string, level: number, points: number, onBuy: (id: string) -> (), member: any?)
	open = not open
	if not open then
		Hud.ordersClose()
		return
	end
	local fake = member
		or {
			level = level,
			treePts = points,
			tree = {},
			treeStats = {},
			stats = { spells = {}, speed = 0, armor = 0, damage = 0, haste = 0, windup = 0, blockCost = 0, manaRegen = 1, manaCost = 1, staminaRegen = 0, parryStun = 0, execute = 0, hpOnKill = 0, staOnKill = 0 },
			mind = if class ~= "knight" then { class = class } else nil,
			hp = 1,
			maxHp = 1,
			stamina = 1,
			maxStamina = 1,
			mana = 0,
			maxMana = 0,
		}
	local rows = Skills.readyRows(fake :: any)
	if #rows == 0 then
		Hud.say("", if points <= 0 then "No tree points" else "No skills ready to buy", 1.2)
		open = false
		return
	end
	table.insert(rows, { id = "close", label = "Close" })
	Hud.ordersOpen(`Skill tree · {points} pts`, rows, function(id)
		if id == "close" then
			open = false
			return
		end
		onBuy(id)
	end)
end

function SkillTree.close()
	open = false
	Hud.ordersClose()
end

return SkillTree
