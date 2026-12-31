--!strict
-- Unlit enemies inside melee of a party member still draw (Studio fog culling).

local CombatDraw = {}

-- First-step reach 2.10 plus a little body, in tiles.
CombatDraw.MELEE = 2.5

function CombatDraw.inMelee(zx: number, zy: number, px: number, py: number): boolean
	local dx, dy = zx - px, zy - py
	return dx * dx + dy * dy <= CombatDraw.MELEE * CombatDraw.MELEE
end

function CombatDraw.showUnlit(zx: number, zy: number, people: { { x: number, y: number } }): boolean
	for _, p in people do
		if CombatDraw.inMelee(zx, zy, p.x, p.y) then
			return true
		end
	end
	return false
end

return CombatDraw
