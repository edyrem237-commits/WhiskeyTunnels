--!strict
-- When you switch to a companion, your Knight keeps fighting like a frontliner (js/11-update.js, knight defaults).
local Common = require("./Common")
local Companion = require("./Companion")
local Field = require("./Field")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

local apart = Common.apart
local standing = Common.standing

type Member = Common.Member
type Run = Common.Run
type Rules = Common.Rules

local KnightAuto = {}

local function nearest(run: Run, m: Member, reach: number): Common.Zombie?
	local best: Common.Zombie?, near = nil, reach
	for _, z in run.zombies do
		local d = apart(z, m)
		if d < near and Field.clear(m.x, m.y, z.x, z.y) then
			best, near = z, d
		end
	end
	return best
end

function KnightAuto.act(run: Run, rules: Rules, m: Member, leader: Member, dt: number)
	if not m.auto or m.kit or not standing(m) or m.down > 0 then
		return
	end
	local pace = Numbers.knight.speed * (if m.slow > 0 then 0.5 else 1) * (if Field.water(m.x, m.y) then Numbers.water else 1)
	local far = pace * dt
	local foe = nearest(run, m, 9)
	if foe and m.swing.n == 0 and m.stun <= 0 then
		local d, a = apart(foe, m), math.atan2(foe.y - m.y, foe.x - m.x)
		m.face = a
		local w = Gear.item(Gear.weaponOf(m))
		local reach = (if w and w.reach then w.reach else 1.35) + foe.kind.size
		if d > reach * 0.9 then
			Companion.shift(m, math.cos(a) * far, math.sin(a) * far)
		elseif m.stamina > rules.cost(m, Numbers.knight.swingCost + 5) then
			rules.swing(run, m, a, false)
		end
		return
	end
	if apart(m, leader) > 1.2 then
		if Field.clear(m.x, m.y, leader.x, leader.y) then
			local a = math.atan2(leader.y - m.y, leader.x - m.x)
			m.face = a
			Companion.shift(m, math.cos(a) * far, math.sin(a) * far)
		end
	end
end

return KnightAuto