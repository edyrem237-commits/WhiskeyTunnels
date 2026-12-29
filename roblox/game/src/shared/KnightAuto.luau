--!strict
-- When you switch to a companion, your Knight keeps fighting like a frontliner
-- (js/11-update.js with AI_CLASS_DEFAULTS.knight: close, melee).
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

local CLOSE = { min = 0, max = 1.5, formOffset = -1.35 }

local function score(run: Run, m: Member, leader: Member, z: Common.Zombie): number
	local far = apart(z, leader)
	local near = far
	for _, p in run.members do
		if p ~= m and standing(p) then
			near = math.min(near, apart(z, p))
		end
	end
	local marked = false
	for _, p in run.members do
		if p.markOn == z and (p.markLeft or 0) > 0 then
			marked = true
			break
		end
	end
	local base = if marked then math.min(apart(z, m), 0.12) else apart(z, m)
	local v = base * (if near < 2.8 then 0.72 else 1)
	if far > 11 and near > 7 then
		v += 6
	end
	return v
end

local function pick(run: Run, m: Member, leader: Member): Common.Zombie?
	local best: Common.Zombie?, least = nil, 9
	for _, z in run.zombies do
		if z.hp <= 0 then
			continue
		end
		local v = score(run, m, leader, z)
		if v < least then
			best, least = z, v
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
	local foe = pick(run, m, leader)
	if foe and m.swing.n == 0 and m.stun <= 0 then
		local d, a = apart(foe, m), math.atan2(foe.y - m.y, foe.x - m.x)
		m.face = a
		local w = Gear.item(Gear.weaponOf(m))
		local reach = (if w and w.reach then w.reach else 1.35) + foe.kind.size
		if d < CLOSE.min then
			Companion.shift(m, -math.cos(a) * far, -math.sin(a) * far)
		elseif d > CLOSE.max or d > reach * 0.9 then
			Companion.shift(m, math.cos(a) * far, math.sin(a) * far)
		elseif m.stamina > rules.cost(m, Numbers.knight.swingCost + 5) then
			rules.swing(run, m, a, false)
		end
		return
	end
	-- Formation: close rank, slightly ahead of the body you hold (web formOffset -1.35).
	local c, s = math.cos(leader.face), math.sin(leader.face)
	local tx = leader.x - c * CLOSE.formOffset
	local ty = leader.y - s * CLOSE.formOffset
	if apart(m, { x = tx, y = ty }) > 0.55 then
		if Field.clear(m.x, m.y, tx, ty) then
			local a = math.atan2(ty - m.y, tx - m.x)
			m.face = a
			Companion.shift(m, math.cos(a) * far, math.sin(a) * far)
		elseif apart(m, leader) > 1.2 and Field.clear(m.x, m.y, leader.x, leader.y) then
			local a = math.atan2(leader.y - m.y, leader.x - m.x)
			m.face = a
			Companion.shift(m, math.cos(a) * far, math.sin(a) * far)
		end
	end
end

return KnightAuto
