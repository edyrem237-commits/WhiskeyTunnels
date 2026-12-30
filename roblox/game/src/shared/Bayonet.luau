--!strict
-- Musket bayonet: fix / remove (1.0s), thrust, companion charge (js/07-combat.js, js/11-update.js).
local Gear = require("./Gear")
local Musket = require("./Musket")

local T = {
	fixTime = 1.0,
	removeTime = 1.0,
	meleeTime = 0.45,
	meleeCd = 0.7,
	damage = 0.16,
	reachBonus = 0.6,
	staCost = 8,
	aimRaise = 0.16, -- js/07-combat.js BAYONET.aimRaise: ready → aimed pose blend
	closeIn = 3.0,
	chargeIn = 6.0,
	chargeSlack = 1.5,
	leash = 9,
	minBout = 2.6,
}

export type State = {
	fixed: boolean,
	action: string?, -- "fixing" | "removing"
	timer: number,
	meleeT: number,
	meleeDur: number,
	cd: number,
	close: boolean,
	hit: { [any]: boolean },
}

local Bayonet = {}
Bayonet.T = T

function Bayonet.new(): State
	return { fixed = false, action = nil, timer = 0, meleeT = 0, meleeDur = 0, cd = 0, close = false, hit = {} }
end

function Bayonet.of(m: any): State
	if type(m.bayonet) ~= "table" then
		m.bayonet = Bayonet.new()
	end
	return m.bayonet
end

function Bayonet.held(m: any): boolean
	return Musket.held(m)
end

function Bayonet.fixed(m: any): boolean
	return Bayonet.held(m) and Bayonet.of(m).fixed == true and Bayonet.of(m).action == nil
end

function Bayonet.busy(m: any): boolean
	local s = Bayonet.of(m)
	return s.action ~= nil or s.meleeT > 0
end

function Bayonet.progress(m: any): number
	local s = Bayonet.of(m)
	if not s.action then
		return if s.fixed then 1 else 0
	end
	local dur = if s.action == "fixing" then T.fixTime else T.removeTime
	local done = math.clamp(1 - s.timer / math.max(1e-6, dur), 0, 1)
	return if s.action == "fixing" then done else 1 - done
end

function Bayonet.toggle(m: any): string
	if not Bayonet.held(m) or m.stun > 0 then
		return "no"
	end
	local s = Bayonet.of(m)
	if s.action then
		return s.action
	end
	if s.fixed then
		s.action = "removing"
		s.timer = T.removeTime
		return "removing"
	end
	s.action = "fixing"
	s.timer = T.fixTime
	m.aimTime = nil
	return "fixing"
end

function Bayonet.reach(m: any): number
	local it = Gear.item(Gear.weaponOf(m))
	local base = if it and it.reach then it.reach else 1.65
	return base + T.reachBonus
end

function Bayonet.damage(m: any): number
	return Musket.damage(m) * T.damage
end

function Bayonet.canThrust(m: any): boolean
	if not Bayonet.fixed(m) or m.stun > 0 then
		return false
	end
	local s = Bayonet.of(m)
	return s.meleeT <= 0 and s.cd <= 0
end

function Bayonet.beginThrust(m: any): boolean
	if not Bayonet.canThrust(m) then
		return false
	end
	local s = Bayonet.of(m)
	s.meleeT = T.meleeTime
	s.meleeDur = T.meleeTime
	s.cd = T.meleeCd
	s.hit = {}
	m.x += math.cos(m.face) * 0.12
	m.y += math.sin(m.face) * 0.12
	return true
end

function Bayonet.striking(m: any): boolean
	local s = Bayonet.of(m)
	if s.meleeT <= 0 then
		return false
	end
	local elapsed = s.meleeDur - s.meleeT
	return elapsed >= 0.1 and elapsed < 0.22
end

function Bayonet.tick(m: any, dt: number)
	local s = Bayonet.of(m)
	s.cd = math.max(0, s.cd - dt)
	if s.meleeT > 0 then
		s.meleeT = math.max(0, s.meleeT - dt)
	end
	if not Bayonet.held(m) then
		s.action = nil
		s.timer = 0
		return
	end
	if s.action then
		s.timer -= dt
		if s.timer <= 1e-9 then
			s.fixed = s.action == "fixing"
			s.action = nil
			s.timer = 0
		end
	end
end

function Bayonet.chargeRange(bandFar: boolean, perched: boolean): number
	if perched then
		return 1.65 + T.reachBonus
	end
	return if bandFar then T.closeIn else T.chargeIn
end

return Bayonet
