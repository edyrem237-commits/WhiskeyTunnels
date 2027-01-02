--!strict
-- Galvanian Knight path skills (web js/44-knight.js). Numbers: defaults.json knightSkills.
local Common = require("./Common")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

type Member = Common.Member

local KnightSkills = {}

local KNIGHT_TREE_MIG = 2
-- Web js/07-combat.js Dual Wield constants (not in defaults.json).
local DUAL_WIELD_SPEED = 0.35
local DUAL_WIELD_DAMAGE = 0.75
-- Web updateWheelStrike face += dt * 4.2
local WHEEL_SPIN = 4.2

local function KS(): any
	return (Numbers :: any).knightSkills or {}
end

function KnightSkills.mig(): number
	return KNIGHT_TREE_MIG
end

function KnightSkills.dualSpeed(): number
	return DUAL_WIELD_SPEED
end

function KnightSkills.dualDamageMul(): number
	return DUAL_WIELD_DAMAGE
end

function KnightSkills.skillData(m: any): any?
	if not m or Gear.classOf(m) ~= "knight" then
		return nil
	end
	if not m.knightSk then
		m.knightSk = { lastStand = 1, lastStandT = 0 }
	end
	return m.knightSk
end

function KnightSkills.has(m: any, id: string): boolean
	local k = KnightSkills.skillData(m)
	if not k then
		return false
	end
	if id == "lastStand" then
		return k.lastStandSkill == 1 or (k.lastStand or 0) > 0
	end
	return k[id] ~= nil and k[id] ~= 0 and k[id] ~= false
end

function KnightSkills.unlock(m: any, key: string?)
	if not key or Gear.classOf(m) ~= "knight" then
		return
	end
	local id = string.split(key, ".")
	local last = id[#id]
	local k = KnightSkills.skillData(m)
	if not k then
		return
	end
	k[last] = 1
	if last == "lastStand" then
		k.lastStand = 1
		k.lastStandSkill = 1
	end
end

function KnightSkills.hasRiposte(m: any): boolean
	return KnightSkills.has(m, "riposte")
end

function KnightSkills.hasExecution(m: any): boolean
	return KnightSkills.has(m, "execution")
end

function KnightSkills.dualWielding(m: any): boolean
	return m ~= nil and m.dualWieldOn == true and m.abilities ~= nil and m.abilities.dualWield == true
end

function KnightSkills.attackSpeedBonus(m: any): number
	return if KnightSkills.dualWielding(m) then DUAL_WIELD_SPEED else 0
end

function KnightSkills.damageMul(m: any): number
	return if KnightSkills.dualWielding(m) then DUAL_WIELD_DAMAGE else 1
end

-- Refund old skill-tree node purchases once. Web migrateKnightSkillTree.
function KnightSkills.migrate(m: any): number
	if not m or Gear.classOf(m) ~= "knight" or (m.knightTreeMig or 0) >= KNIGHT_TREE_MIG then
		return 0
	end
	local refund = 0
	local ranks = m.ranks or {}
	local drop: { string } = {}
	for rk, n in ranks do
		if string.sub(rk, 1, 5) == "node:" then
			refund += n or 0
			table.insert(drop, rk)
		end
	end
	for _, rk in drop do
		ranks[rk] = nil
	end
	if refund > 0 then
		m.pathPts = (m.pathPts or 0) + refund
	end
	m.knightTreeMig = KNIGHT_TREE_MIG
	return refund
end

local function angDiff(a: number, b: number): number
	return math.abs(math.atan2(math.sin(a - b), math.cos(a - b)))
end

-- Ally `def` is in cover from knight `ward` against attacker at `ax, ay`.
function KnightSkills.coversAlly(ward: any, def: any, ax: number, ay: number): boolean
	if not KnightSkills.has(ward, "cover") or not ward.blocking or (ward.hp or 0) <= 0 or def == ward then
		return false
	end
	local C = KS().cover or {}
	local dx, dy = def.x - ward.x, def.y - ward.y
	if math.sqrt(dx * dx + dy * dy) > (C.range or 2.5) then
		return false
	end
	local toAlly = math.atan2(dy, dx)
	local toThreat = math.atan2(ay - ward.y, ax - ward.x)
	local facing = ward.face or 0
	if angDiff(toThreat, facing) > (C.arc or 1.35) then
		return false
	end
	if angDiff(toAlly, facing) > 0.95 then
		return false
	end
	return angDiff(toThreat, facing) < 1.1
end

function KnightSkills.coverMul(def: any, party: { any }, ax: number, ay: number): number
	if Gear.classOf(def) == "none" then
		return 1
	end
	if (def.hp or 0) <= 0 then
		return 1
	end
	local best = 1
	for _, w in party do
		if KnightSkills.coversAlly(w, def, ax, ay) then
			local mul = (KS().cover and KS().cover.allyDamageMul) or 0.45
			best = math.min(best, mul)
		end
	end
	return best
end

-- Killing blow → leave 1 HP. Returns the damage to apply (web knightTryLastStand).
function KnightSkills.tryLastStand(m: any, dmg: number): number
	if (m.hp or 0) <= 0 or dmg < (m.hp or 0) then
		return dmg
	end
	if not KnightSkills.has(m, "lastStand") then
		return dmg
	end
	local k = KnightSkills.skillData(m)
	if not k or not (k.lastStand > 0) then
		return dmg
	end
	k.lastStand = 0
	k.lastStandT = (KS().lastStand and KS().lastStand.rechargeSeconds) or 180
	return math.max(0, m.hp - 1)
end

function KnightSkills.rechargeLastStand(party: { any })
	for _, m in party do
		if not KnightSkills.has(m, "lastStand") then
			continue
		end
		local k = KnightSkills.skillData(m)
		if k then
			k.lastStand = 1
			k.lastStandT = 0
		end
	end
end

function KnightSkills.tick(m: any, dt: number)
	local k = KnightSkills.skillData(m)
	if not k or not (k.lastStandT > 0) or (k.lastStand or 0) > 0 then
		return
	end
	k.lastStandT = math.max(0, k.lastStandT - dt)
	if k.lastStandT <= 0 and KnightSkills.has(m, "lastStand") then
		k.lastStand = 1
	end
end

-- Enemy shot blocked with parry timing. Returns reflected row or nil.
function KnightSkills.reflectProjectile(def: any, p: { kind: string?, team: string?, vx: number, vy: number, dmg: number, r: number?, life: number? }): any?
	if not KnightSkills.has(def, "arrowParry") then
		return nil
	end
	if not ((def.parry or 0) > 0) then
		return nil
	end
	if p.team ~= "enemy" then
		return nil
	end
	local kind = p.kind or ""
	if kind ~= "arrow" and kind ~= "bolt" and kind ~= "ebolt" then
		return nil
	end
	local A = KS().arrowParry or {}
	local spd = A.reflectSpeed or 36
	local ang = math.atan2(p.vy, p.vx) + math.pi
	local dmg = math.max(1, math.round(p.dmg * (A.reflectDamageMul or 0.85)))
	return {
		x = def.x,
		y = def.y,
		vx = math.cos(ang) * spd,
		vy = math.sin(ang) * spd,
		r = p.r or 0.2,
		dmg = dmg,
		team = "party",
		kind = p.kind,
		life = p.life or 2,
	}
end

function KnightSkills.flurryCfg(): any
	local F = KS().swordFlurry or {}
	local hits = if F.hits ~= nil then F.hits else 15
	local duration = if F.duration ~= nil then F.duration else 2
	return {
		hits = hits,
		duration = duration,
		interval = duration / math.max(1, hits),
		damageMul = if F.damageMul ~= nil then F.damageMul else 0.35,
		cooldown = if F.cooldown ~= nil then F.cooldown else 17,
		parryExtend = if F.parryExtendSeconds ~= nil then F.parryExtendSeconds else 0.65,
		parryHits = if F.parryBonusHits ~= nil then F.parryBonusHits else 4,
	}
end

function KnightSkills.flurryParryExtend(m: any)
	if not m.flurry or not KnightSkills.has(m, "swordFlurry") then
		return
	end
	local F = KnightSkills.flurryCfg()
	m.flurry.left = (m.flurry.left or 0) + (F.parryHits or 4)
	if m.flurry.timeLeft ~= nil then
		m.flurry.timeLeft += F.parryExtend or 0.65
	end
end

function KnightSkills.parryShock(def: any, foes: { any }, stagger: (any, number) -> ())
	if not KnightSkills.has(def, "parryShock") then
		return
	end
	local P = KS().parryShock or {}
	local r = P.radius or 2.8
	local stun = P.stun or 0.45
	for _, e in foes do
		if (e.hp or 0) <= 0 then
			continue
		end
		local dx, dy = e.x - def.x, e.y - def.y
		local er = if e.kind then (e.kind.size or 0.3) else (e.r or 0.3)
		if math.sqrt(dx * dx + dy * dy) > r + er then
			continue
		end
		stagger(e, stun)
	end
end

function KnightSkills.finisherArc(m: any, finisher: boolean, reach: number, dmg: number): { arc: number, reach: number, dmg: number }?
	if not finisher or not KnightSkills.has(m, "sweepingEnder") then
		return nil
	end
	local S = KS().sweepingEnder or {}
	return {
		arc = math.pi * 2,
		reach = reach * (S.reachMul or 1.12),
		dmg = dmg * (S.damageMul or 0.88),
	}
end

function KnightSkills.wheelCfg(): any
	return KS().wheelStrike or {}
end

function KnightSkills.startWheel(m: any): (boolean, string?)
	if not KnightSkills.has(m, "wheelStrike") or (m.hp or 0) <= 0 or (m.stun or 0) > 0 then
		return false, nil
	end
	local W = KnightSkills.wheelCfg()
	local need = (W.staPerSecond or 24) * (W.tick or 0.2) * 0.5
	if (m.stamina or 0) < need then
		return false, "Not enough stamina"
	end
	local it = Gear.item(Gear.weaponOf(m))
	if not it or it.shape ~= "sword" then
		return false, "Sword required"
	end
	m.blocking = false
	m.parry = 0
	m.flurry = nil
	m.wheelSpin = { t = 0 }
	return true, nil
end

function KnightSkills.wheelDamage(m: any, vigor: number, statsDamage: number, rage: number): number
	local W = KnightSkills.wheelCfg()
	local it = Gear.item(Gear.weaponOf(m))
	local dmg = if it and it.damage then it.damage else 28
	local melee = (Numbers.knight :: any).meleeDamage or 0.7
	local swordBonus = (m.stats and m.stats.swordDamage) or 0
	return dmg * melee * vigor * (1 + statsDamage + rage + swordBonus) * (W.damageMul or 0.55)
end

function KnightSkills.wheelReach(m: any): number
	local W = KnightSkills.wheelCfg()
	local it = Gear.item(Gear.weaponOf(m))
	local reach = if it and it.reach then it.reach else 1.62
	return reach * (W.reach or 2.25)
end

function KnightSkills.tickWheel(m: any, dt: number): boolean
	if not m.wheelSpin then
		return false
	end
	local it = Gear.item(Gear.weaponOf(m))
	if (m.stun or 0) > 0 or not it or it.shape ~= "sword" or not KnightSkills.has(m, "wheelStrike") then
		m.wheelSpin = nil
		return false
	end
	local W = KnightSkills.wheelCfg()
	local cost = (W.staPerSecond or 24) * dt
	if (m.stamina or 0) < cost * 0.5 then
		m.wheelSpin = nil
		return false
	end
	m.stamina = math.max(0, m.stamina - cost)
	m.wheelSpin.t += dt
	m.face = (m.face or 0) + dt * WHEEL_SPIN
	if m.swing and m.swing.n == 0 and m.wheelSpin.t >= (W.tick or 0.2) then
		m.wheelSpin.t = 0
		return true
	end
	return false
end

function KnightSkills.startFlurry(m: any): (boolean, string?)
	if not m.abilities or not m.abilities.swordFlurry then
		return false, nil
	end
	if m.flurry then
		return false, nil
	end
	m.abilityCd = m.abilityCd or {}
	local cd = m.abilityCd.swordFlurry or 0
	if cd > 0 then
		return false, "Sword Flurry: " .. tostring(math.ceil(cd)) .. "s"
	end
	local it = Gear.item(Gear.weaponOf(m))
	if not it or it.shape ~= "sword" then
		return false, "Sword required"
	end
	m.blocking = false
	m.parry = 0
	local F = KnightSkills.flurryCfg()
	local hits = F.hits + ((m.add and m.add.flurryHits) or (m.stats and m.stats.flurryHits) or 0)
	m.abilityCd.swordFlurry = math.max(3, F.cooldown - ((m.add and m.add.flurryCd) or (m.stats and m.stats.flurryCd) or 0))
	m.flurry = { left = hits - 1, timer = F.interval, interval = F.interval, timeLeft = F.duration }
	return true, nil
end

function KnightSkills.tickFlurry(m: any, dt: number): boolean
	if m.abilityCd and (m.abilityCd.swordFlurry or 0) > 0 then
		m.abilityCd.swordFlurry = math.max(0, m.abilityCd.swordFlurry - dt)
	end
	if not m.flurry then
		return false
	end
	local it = Gear.item(Gear.weaponOf(m))
	if (m.stun or 0) > 0 or not it or it.shape ~= "sword" then
		m.flurry = nil
		return false
	end
	if m.flurry.timeLeft ~= nil then
		m.flurry.timeLeft -= dt
		if m.flurry.timeLeft <= 0 then
			m.flurry = nil
			return false
		end
	end
	m.flurry.timer -= dt
	if m.flurry.timer <= 0 then
		m.flurry.timer = m.flurry.interval
		m.flurry.left = (m.flurry.left or 1) - 1
		if (m.flurry.left or 0) < 0 then
			m.flurry = nil
			return false
		end
		return true
	end
	return false
end

function KnightSkills.flurryDamage(m: any, vigor: number, statsDamage: number, rage: number): number
	local F = KnightSkills.flurryCfg()
	local it = Gear.item(Gear.weaponOf(m))
	local dmg = if it and it.damage then it.damage else 28
	local melee = (Numbers.knight :: any).meleeDamage or 0.7
	local swordBonus = (m.stats and m.stats.swordDamage) or 0
	return dmg * melee * vigor * (1 + statsDamage + rage + swordBonus) * (F.damageMul or 0.35)
end

function KnightSkills.unlockedAbilities(m: any): { string }
	local list: { string } = {}
	if m.abilities then
		for _, id in { "swordFlurry", "dualWield", "wheelStrike" } do
			if m.abilities[id] then
				table.insert(list, id)
			end
		end
	end
	return list
end

function KnightSkills.activeAbility(m: any): string?
	local list = KnightSkills.unlockedAbilities(m)
	if m.activeAbility then
		for _, id in list do
			if id == m.activeAbility then
				return id
			end
		end
	end
	return list[1]
end

function KnightSkills.equipAbility(m: any, id: string): boolean
	local ok = false
	for _, a in KnightSkills.unlockedAbilities(m) do
		if a == id then
			ok = true
			break
		end
	end
	if not ok then
		return false
	end
	if id ~= "dualWield" then
		m.dualWieldOn = false
	end
	m.activeAbility = id
	return true
end

function KnightSkills.toggleDualWield(m: any): boolean
	m.dualWieldOn = not m.dualWieldOn
	m.dualHand = if m.hand == "secondary" then "secondary" else "weapon"
	m.blocking = false
	m.parry = 0
	return true
end

function KnightSkills.triggerAbility(m: any): (boolean, string?)
	if not m or (m.hp or 0) <= 0 or (m.stun or 0) > 0 then
		return false, nil
	end
	local ability = KnightSkills.activeAbility(m)
	if not ability then
		return false, "No ability unlocked"
	end
	if ability == "dualWield" then
		KnightSkills.toggleDualWield(m)
		return true, if m.dualWieldOn then "Dual Wield ON" else "Dual Wield OFF"
	end
	if ability == "wheelStrike" then
		local ok, why = KnightSkills.startWheel(m)
		return ok, if ok then "Wheel strike!" else why
	end
	if ability == "swordFlurry" then
		local ok, why = KnightSkills.startFlurry(m)
		return ok, if ok then "Sword Flurry!" else why
	end
	return false, nil
end

return KnightSkills
