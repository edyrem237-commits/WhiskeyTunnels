--!strict
-- Web js/11-update.js spatial-hash party overlap: both halves, half the gap each.
-- The client predicts only the held body's half (companions stay interpolated).

local Crowd = {}

function Crowd.halfPush(ax: number, ay: number, ar: number, bx: number, by: number, br: number): (number, number)
	local dx, dy = ax - bx, ay - by
	local d2 = dx * dx + dy * dy
	local room = ar + br
	if d2 <= 0 or d2 >= room * room then
		return 0, 0
	end
	local d = math.sqrt(d2)
	local p = (room - d) / 2 / d
	return dx * p, dy * p
end

function Crowd.partyPush(hx: number, hy: number, hr: number, others: { { x: number, y: number, size: number } }): (number, number)
	local ox, oy = 0, 0
	for _, o in others do
		local px, py = Crowd.halfPush(hx, hy, hr, o.x, o.y, o.size)
		ox += px
		oy += py
	end
	return ox, oy
end

return Crowd
