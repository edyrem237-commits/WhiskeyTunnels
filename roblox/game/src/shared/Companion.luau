--!strict
--!native
--!optimize 2
-- How the Mage, the Cleric and the Barbarian fight by themselves (updateMemberMove in js/11-update.js, js/53-companionai.js,
-- js/53-clericai.js, aiRevive in js/43-downed.js and the Shoulder Charge of js/44-abilities.js in the web game).
local Perks = require("./Perks")
local Common = require("./Common")
local Field = require("./Field")
local Ranger = require("./Ranger")
local Magic = require("./Magic")
local Divine = require("./Divine")
local Orders = require("./Orders")
local Numbers = require("./data/Numbers")
local Classes = require("./data/Classes")
local Bow = require("./Bow")
local Crossbow = require("./Crossbow")
local Bard = require("./Bard")
local ClassPaths = require("./ClassPaths")
local Paths = require("./Paths")
local Engineer = require("./Engineer")
local Gear = require("./Gear")
local Melee = require("./Melee")
local Musket = require("./Musket")
local Bayonet = require("./Bayonet")
local Fort = require("./Fort")
local Runes = require("./Runes")
local Powder = require("./Powder")
local Vision = require("./Vision")
local Waves = require("./Waves")
local Inv = require("./Inv")

local C, W = Numbers.companions, Numbers.waves
local Blast, Steady, Healer, Charge, Rage = C.blast, C.steady, C.cleric, C.charge, C.rage
local Spells = C.spells
local apart, turn, standing = Common.apart, Common.turn, Common.standing
local TAU = 2 * math.pi

-- From tools/roblox-game.js (web nearestFoe default, vision.sense, DOWN.low, AI_STEADY.turn, RUNES, ABIL.throwingAxe, AI_STRIDE).
local SIGHT = ((C :: any).sight or 9) :: number
local SENSE = (((Numbers :: any).vision and (Numbers :: any).vision.sense) or 7) :: number
local LOW = (((Numbers :: any).down and (Numbers :: any).down.low) or 0.25) :: number
local TRAIL = 0.35 -- seconds a way to a player stays good (Roblox path cache, not a web combat number)
local FACE_TURN = Steady.turn
local RuneAi = (C :: any).runes or { aiClose = 3, aiFull = 5.5, max = 3 }
local RUNE_AI_CLOSE = RuneAi.aiClose :: number
local RUNE_AI_FULL = RuneAi.aiFull :: number
local RUNE_AI_MAX = (RuneAi.max or 3) :: number
local Stride = (C :: any).stride or { ease = 9, dodge = 20 }
local HELP_RANGE = ((Numbers.build :: any).helpRange or 14) :: number
local AXE = (C :: any).throwingAxe :: { cooldown: number, range: number, speed: number, damage: number }

-- What the blow being dealt is, for the path skills (run.element, run.worked).
local function tag(run: any, key: string, value: any)
	run[key] = value
end

type Member = Common.Member
type Mind = Common.Mind
type Kit = Common.Kit
type Zombie = Common.Zombie
type Run = Common.Run
type Rules = Common.Rules
type Spot = { x: number, y: number }

local Companion = {}
Companion.order = { "mage", "cleric", "barbarian" }
Companion.roster = { "mage", "cleric", "barbarian", "ranger", "engineer", "bard" }
function Companion.kit(class: string): Kit?
	local extra = (Classes :: any).kits
	return (C.kits :: any)[class] or (if extra then extra[class] else nil)
end
function Companion.nextClass(class: string): string
	local at = 1
	for i, name in Companion.roster do
		if name == class then
			at = i
			break
		end
	end
	return Companion.roster[at % #Companion.roster + 1]
end
-- Studio playtest players use UserId -1, -2, … so companion ids sit below that range and never share a figure.
Companion.ID0 = -100
function Companion.idFor(slot: number): number
	return Companion.ID0 - slot
end
function Companion.isId(id: number): boolean
	return id <= Companion.ID0 and id > Companion.ID0 - 16
end

function Companion.mind(class: string): Mind
	return {
		class = class, think = 0, cast = 0, item = 0, potions = 0,
		foe = nil, foeAt = -9, guessFor = nil, dodge = nil, patient = nil, lifting = nil,
		prayer = 0, cooldowns = {}, stream = nil, dash = nil, rage = 0, rageLeft = 0,
		forward = 0, sideways = 0, covered = 0, pushX = 0, pushY = 0,
	}
end

---------- moving ----------
function Companion.shift(m: Member, dx: number, dy: number)
	Field.moveBody(m, dx, dy)
end
local function walk(m: Member, angle: number, far: number)
	Companion.shift(m, math.cos(angle) * far, math.sin(angle) * far)
end

-- The body a player is holding (`~`), else that player. Web companions form up on `ctrl`.
local function heldBy(run: Run, player: Member): Member
	local pilots = run.pilots
	if pilots then
		local want = pilots[player.id] or player.id
		for _, p in run.members do
			if p.id == want and standing(p) then
				return p
			end
		end
	end
	return player
end

-- Whoever they go with: the companions share out the players, then follow the body that player is holding.
local function leaderOf(run: Run, m: Member): Member
	local players: { Member } = {}
	for _, p in run.members do
		-- Parked Knights temporarily borrow a mind inside KnightAuto.act; they are still the player.
		if not p.dead and (not p.mind or p.auto) then
			table.insert(players, p)
		end
	end
	if #players == 0 then
		return m
	end
	local slot = 1
	if m.mind then
		for i, class in Companion.order do
			if m.mind.class == class then
				slot = i
				break
			end
		end
	end
	local mine = heldBy(run, players[(slot - 1) % #players + 1])
	if standing(mine) then
		return mine
	end
	for _, p in players do
		local held = heldBy(run, p)
		if standing(held) then
			return held
		end
	end
	return mine
end
function Companion.leader(run: Run, m: Member): Member
	return leaderOf(run, m)
end

-- One step along the way to someone, round trees and ledges.
local function trail(run: Run, m: Member, to: Member, far: number)
	local t = run.trails[to]
	if not t or run.clock - t.at > TRAIL then
		t = { flow = Field.flow({ to }, 60), at = run.clock }
		run.trails[to] = t
	end
	local x, y = Field.follow(t.flow, m.x, m.y)
	if x and y then
		m.face = math.atan2(y - m.y, x - m.x)
		walk(m, m.face, far)
	end
end
local function approach(run: Run, m: Member, to: Member, far: number)
	if Field.clear(m.x, m.y, to.x, to.y) then
		m.face = math.atan2(to.y - m.y, to.x - m.x)
		walk(m, m.face, far)
	else
		trail(run, m, to, far)
	end
end

---------- a step of the combo ----------
-- It goes at the nearest zombie in front, a little farther than usual if need be, and stops at striking distance.
local function swing(run: Run, rules: Rules, m: Member, mind: Mind)
	local A = m.swing.combo
	local best: Zombie?, near = nil, math.huge
	for _, z in run.zombies do
		local d = apart(z, m)
		if d < near and d - z.kind.size <= A.assist then
			if math.abs(turn(m.face, math.atan2(z.y - m.y, z.x - m.x))) < 0.9 and Field.clear(m.x, m.y, z.x, z.y) then
				best, near = z, d
			end
		end
	end
	local before = m.swing.n
	rules.swing(run, m, if best then math.atan2(best.y - m.y, best.x - m.x) else m.face, false)
	local step = m.swing:step()
	if before > 0 or not step then
		return
	end
	mind.covered, mind.forward, mind.sideways = 0, step.forward, step.side
	m.aimed = 0
	if best then
		m.aimed = best.slot
		mind.forward, mind.sideways = Melee.planLunge(m, step, A, near, best.kind.size)
	end
end
local function glide(run: Run, m: Member, mind: Mind)
	local part = m.swing:glide() - mind.covered
	if m.swing.n == 0 or part <= 0 then
		return
	end
	mind.covered += part
	local c, s = math.cos(m.swing.face), math.sin(m.swing.face)
	local ahead = mind.forward * part
	-- stop at a zombie in the way instead of passing through
	for _, z in run.zombies do
		local along = (z.x - m.x) * c + (z.y - m.y) * s
		local room = z.kind.size + m.size + 0.08
		if along > 0 and along < 3 and math.abs((z.y - m.y) * c - (z.x - m.x) * s) < room then
			ahead = math.min(ahead, math.max(0, along - room))
		end
	end
	local aside = mind.sideways * part
	Companion.shift(m, c * ahead - s * aside, s * ahead + c * aside)
end

---------- the Barbarian ----------
function Companion.rage(m: Member): number
	return ClassPaths.rage(m)
end
function Companion.enrage(run: Run, m: Member)
	local r = (m.mind or m) :: any
	if ClassPaths.classOf(m) == "barbarian" then
		local had = Companion.rage(m)
		r.rage, r.rageLeft = math.min(Rage.max, had + 1), Rage.time + Perks.trait(m, "rageTime")
		if had < Rage.max and r.rage == Rage.max then
			table.insert(run.news, { "rage", m.id })
		end
	end
end

-- A lane through three or more.
local function lane(run: Run, m: Member): number?
	local near: { Zombie } = {}
	for _, z in run.zombies do
		if apart(z, m) <= Charge.dist + z.kind.size and Field.clear(m.x, m.y, z.x, z.y) then
			table.insert(near, z)
		end
	end
	local best: number?, most = nil, 2
	for i = 1, math.min(12, #near) do
		local a = math.atan2(near[i].y - m.y, near[i].x - m.x)
		local c, s, n = math.cos(a), math.sin(a), 0
		for _, z in near do
			local dx, dy = z.x - m.x, z.y - m.y
			n += if dx * c + dy * s > 0 and math.abs(dy * c - dx * s) < 0.6 then 1 else 0
		end
		if n > most then
			best, most = a, n
		end
	end
	return best
end
local function heavy(z: Zombie): boolean
	local k = z.kind :: any
	return k.sturdy == true or k.boss == true or k.ai == "heavy" or z.name == "brute" or z.name == "troll" or z.name == "bear"
end
-- js/44-abilities.js useClassAbility shoulderCharge: Line Breaker goes farther in the same time.
function Companion.beginCharge(run: Run, m: Member, mind: Mind, a: number)
	mind.dash = {
		x = math.cos(a), y = math.sin(a), left = Charge.time, hit = {},
		far = Charge.dist + Perks.trait(m, "chargeDist"),
	}
	mind.cooldowns.charge = Charge.cooldown
	m.swing:stop()
	m.blocking = false
	table.insert(run.news, { "charge", m.id, a })
end

-- js/44-abilities.js updateDash.
function Companion.charge(run: Run, rules: Rules, m: Member, mind: Mind, dt: number)
	local dash = mind.dash
	if dash then
		dash.left -= dt
		local far = (dash.far or Charge.dist) / Charge.time * dt
		Companion.shift(m, dash.x * far, dash.y * far)
		for _, z in table.clone(run.zombies) do
			if not dash.hit[z] and apart(z, m) <= m.size + 0.35 + z.kind.size then
				dash.hit[z] = true
				-- to whichever side of the charge it stands
				local big = heavy(z)
				local side = if dash.x * (z.y - m.y) - dash.y * (z.x - m.x) >= 0 then 1 else -1
				local kx = if big then dash.x else dash.x * 0.5 - dash.y * side
				local ky = if big then dash.y else dash.y * 0.5 + dash.x * side
				-- Bowl Over keeps lesser foes down longer
				local stun = Charge.stun + (if big then 0 else Paths.add(m, "bowlOver", "stun"))
				z.stun = math.max(z.stun, stun)
				z.state, z.t = "stun", stun
				local zr = z :: any
				zr.r = z.kind.size
				Field.moveBody(z, kx * Charge.knock * 0.6, ky * Charge.knock * 0.6)
				-- a player's charge hits with the weapon they carry
				local base = (m.kit :: Kit).charge
				if not m.mind then
					local it = Gear.item(Gear.weaponOf(m))
					base = (if it then it.damage else 23) * Melee.statsOf(m).meleeDamage * Charge.damage
				end
				local damage = base * (1 + m.stats.damage + Companion.rage(m) * Rage.damage)
				rules.hit(run, m, z, damage, 3, { x = z.x - kx, y = z.y - ky }, "blow")
				-- only a heavy stops it
				if big then
					mind.dash = nil
					return
				end
			end
		end
		if dash.left <= 0 then
			mind.dash = nil
		end
	end
end

-- js/44-abilities.js updateAxe / throwingAxe: flies out, then homes, hitting both ways.
function Companion.throwAxe(run: Run, m: Member, aimX: number, aimY: number): boolean
	if Gear.shape(m) ~= "axe" then
		return false
	end
	local any = m :: any
	if any.axe then
		return false
	end
	local a = math.atan2(aimY - m.y, aimX - m.x)
	local it = Gear.item(Gear.weaponOf(m))
	local dmg = (if it then it.damage else 23) * Melee.statsOf(m).meleeDamage * AXE.damage * (1 + (m.stats and m.stats.damage or 0))
	any.axe = {
		x = m.x,
		y = m.y,
		a = a,
		gone = 0,
		back = false,
		hit = {} :: { [number]: boolean },
		hurt = dmg,
		hand = any.hand,
	}
	if any.hand == "weapon" then
		any.hand = "secondary"
	end
	table.insert(run.news, { "axe", m.id, a })
	return true
end

local function tickAxe(run: Run, rules: Rules, m: Member, dt: number)
	local axe = (m :: any).axe
	if not axe then
		return
	end
	local step = AXE.speed * dt
	if not axe.back then
		axe.x += math.cos(axe.a) * step
		axe.y += math.sin(axe.a) * step
		axe.gone += step
		if axe.gone >= AXE.range or Field.solid(axe.x, axe.y) then
			axe.back = true
			axe.hit = {}
		end
	else
		local dx, dy = m.x - axe.x, m.y - axe.y
		local d = math.sqrt(dx * dx + dy * dy)
		if d <= step + 0.3 then
			if axe.hand then
				(m :: any).hand = axe.hand
			end
			;(m :: any).axe = nil
			return
		end
		axe.x += (dx / d) * step
		axe.y += (dy / d) * step
	end
	for _, z in run.zombies do
		if z.hp > 0 and not axe.hit[z.slot] then
			local d = math.sqrt((z.x - axe.x) ^ 2 + (z.y - axe.y) ^ 2)
			if d < z.kind.size + 0.35 then
				axe.hit[z.slot] = true
				tag(run, "worked", true)
				rules.hit(run, m, z, axe.hurt, 2, m, "blow")
				tag(run, "worked", nil)
			end
		end
	end
end
-- js/44-abilities.js aiClassAbility shoulderCharge (chargeLane).
local function startCharge(run: Run, m: Member, mind: Mind): boolean
	if mind.class ~= "barbarian" or m.stun > 0 or (mind.cooldowns.charge or 0) > 0 then
		return false
	end
	if Orders.holding(m) or not Orders.allows(m, "shoulderCharge") then
		return false
	end
	local a = lane(run, m)
	if not a then
		return false
	end
	m.face = a
	Companion.beginCharge(run, m, mind, a)
	return true
end

---------- keeping out of trouble ----------
-- How dangerous a spot is from kegs about to go up, 0 to 1.
local function danger(run: Run, x: number, y: number, size: number): number
	local reach = W.bomber.blastRadius * Blast.margin
	local worst = 0
	for _, f in run.fuses do
		local d = math.sqrt((f.x - x) ^ 2 + (f.y - y) ^ 2) - size
		if d < reach then
			worst = math.max(worst, (1 - d / reach) * (0.55 + 0.45 * (1 - math.max(0, f.t) / W.bomber.deathFuse)))
		end
	end
	for _, z in run.zombies do
		if z.name == "bomber" then
			local d = math.sqrt((z.x - x) ^ 2 + (z.y - y) ^ 2) - size - z.kind.size
			if d < reach then
				worst = math.max(worst, (1 - d / reach) * (if z.state == "wind" then 0.95 else 0.65))
			end
		end
	end
	return math.max(worst, Powder.danger(run, x, y, size))
end
local function dodge(run: Run, m: Member, mind: Mind, leader: Member, far: number): boolean
	local here = danger(run, m.x, m.y, m.size)
	local going = mind.dodge
	if going and run.clock >= going.till then
		going = nil
	end
	if here < (if going then Blast.stop else Blast.start) then
		return false
	end
	-- see a sidestep through before choosing another way
	if going and danger(run, m.x + math.cos(going.angle) * 0.5, m.y + math.sin(going.angle) * 0.5, m.size) <= here then
		m.face = going.angle
		m.dodgedAt = run.clock
		walk(m, going.angle, far)
		return true
	end
	local outX, outY, found = 0, 0, false
	local reach = W.bomber.blastRadius * Blast.sidestep
	for k = 0, 7 do
		local dx, dy = math.cos(k / 8 * TAU) * reach, math.sin(k / 8 * TAU) * reach
		if danger(run, m.x + dx, m.y + dy, m.size) <= here * 0.92 then
			outX += dx
			outY += dy
			found = true
		end
	end
	if not found then
		outX, outY = m.x - leader.x, m.y - leader.y
	end
	local a = math.atan2(outY, outX)
	mind.dodge = { angle = a, till = run.clock + Blast.commit }
	m.face = a
	m.dodgedAt = run.clock
	walk(m, a, far)
	return true
end

local function low(m: Member): boolean
	return m.hp > 0 and m.hp < m.maxHp * LOW
end
-- Goes to lift whoever is down when nobody better is free. Healers leave it to the others.
local function lift(run: Run, m: Member, mind: Mind, far: number): boolean
	mind.lifting = nil
	m.helping = false
	if low(m) then
		return false
	end
	local healer = mind.class == "cleric"
	for _, down in run.members do
		if down.down <= 0 then
			continue
		end
		local mine = apart(down, m)
		local free = mine <= 14
		for _, r in run.members do
			if free and r ~= m and r.mind and standing(r) and not low(r) then
				local fighter = r.mind.class ~= "cleric"
				if healer and fighter and apart(down, r) <= 14 then
					free = false
				elseif (healer or fighter) and apart(down, r) < mine then
					free = false
				end
			end
		end
		if free then
			-- js/43-downed.js: ents with hp>0 within 1.8. A corpse must not block the lift.
			for _, z in run.zombies do
				if z.hp > 0 and apart(z, m) < 1.8 then
					return false
				end
			end
			if mine > Numbers.down.reach * 0.7 then
				approach(run, m, down, far)
			else
				mind.lifting = down
				m.helping = true
			end
			return true
		end
	end
	return false
end

---------- whom to fight ----------
-- Web nearestFoe uses the sense field around the party, not line of sight. A zombie
-- chewing the knight behind a tree is still the companion's fight.
local function marked(_run: Run, z: Zombie): boolean
	return (z.markT or 0) > 0
end
local function noticed(run: Run, z: Zombie): boolean
	if marked(run, z) then
		return true
	end
	for _, p in run.members do
		-- Web computeVis sense needs losZ to the tile (js/05-physics.js). Euclidean-only
		-- let companions walk at zombies behind trees and soak bites the held body takes on web.
		if standing(p) and apart(z, p) <= SENSE and Field.clear(p.x, p.y, z.x, z.y) then
			return true
		end
	end
	return false
end
-- The lower, the more important to fight now. Web foePriority (js/53-companionai.js).
local WEIGHT: { [string]: number } = { bomber = 0.38, runner = 0.55, armored = 0.88 }
local function score(run: Run, m: Member, leader: Member, z: Zombie): number
	local far = apart(z, leader)
	local near = far
	for _, p in run.members do
		if p ~= m and standing(p) then
			near = math.min(near, apart(z, p))
		end
	end
	local base = if marked(run, z) then math.min(apart(z, m), 0.12) else apart(z, m)
	local v = base * (WEIGHT[z.name] or 1) * (if near < 2.8 then 0.72 else 1)
	if far > 11 and near > 7 then
		v += 6
	end
	return if Common.plated(z, m) then v + 4.5 else v
end
-- js/53-companionai.js TARGET_PICK. Null / threat leaves it to foePriority (score).
local TARGET_PICK: { [string]: { score: (Member, Zombie) -> number, better: number } } = {
	near = { score = function(m: Member, e: Zombie) return apart(e, m) end, better = Steady.better },
	strong = { score = function(_m: Member, e: Zombie) return 1 / e.hp end, better = 0.9 },
	weak = { score = function(_m: Member, e: Zombie) return e.hp end, better = 0.9 },
}

local function fitsFoe(run: Run, m: Member, ctrl: Member, z: Zombie): boolean
	if z.hp <= 0 then
		return false
	end
	if not Orders.mayFight(m, z, ctrl) then
		return false
	end
	if math.abs(z.x - m.x) >= 20 or math.abs(z.y - m.y) >= 20 then
		return false
	end
	return noticed(run, z)
end

local function shooterRange(m: Member): boolean
	local it = Gear.item(Gear.weaponOf(m))
	return it ~= nil and type((it :: any).range) == "number" and (it :: any).range > 0
end

-- js/53-companionai.js pickedFoe: shooters prefer a shot they can see.
local function pickedFoe(run: Run, m: Member, mind: Mind, ctrl: Member, maxD: number, pick: { score: (Member, Zombie) -> number, better: number }): Zombie?
	local ranged = shooterRange(m)
	local function clear(z: Zombie): boolean
		return not ranged or Field.los(m.x, m.y, z.x, z.y)
	end
	local best: Zombie?, bd, open = nil, math.huge, false
	for _, z in run.zombies do
		if apart(z, m) >= maxD or not fitsFoe(run, m, ctrl, z) then
			continue
		end
		local sees = clear(z)
		local v = pick.score(m, z)
		if sees == open then
			if v < bd then
				best, bd = z, v
			end
		elseif sees then
			best, bd, open = z, v, true
		end
	end
	local old = mind.foe
	local stays = old ~= nil and old.hp > 0 and fitsFoe(run, m, ctrl, old) and apart(old, m) < maxD * 1.1 and (not open or clear(old))
	local kept = if stays then pick.score(m, old :: Zombie) else math.huge
	if best ~= old and old and old.hp > 0 and kept < math.huge then
		if bd > kept * pick.better or run.clock < mind.foeAt + Steady.hold then
			return old
		end
	end
	if best ~= old then
		mind.foe, mind.foeAt = best, run.clock
	end
	return best
end

local function pick(run: Run, m: Member, mind: Mind, leader: Member, ctrl: Member): Zombie?
	local forced = Orders.focusFoe(m)
	if forced and forced.hp > 0 then
		return forced
	end
	-- a shooter looks as far as the weapon reaches (web nearestFoe)
	local held = Gear.item(Gear.weaponOf(m))
	local shot = if held then (held :: any).range else nil
	local reach = if mind.class == "bard" then 14 else math.max(if type(shot) == "number" then shot else 0, SIGHT)
	local rule = TARGET_PICK[Orders.targetOf(m)]
	if rule then
		return pickedFoe(run, m, mind, ctrl, reach, rule)
	end
	local best: Zombie?, least, kept = nil, reach, math.huge
	for _, z in run.zombies do
		-- web nearestFoe: skip hp<=0 / warded
		if not fitsFoe(run, m, ctrl, z) then
			continue
		end
		local v = score(run, m, leader, z)
		if v < least or z == mind.foe then
			if z == mind.foe then
				kept = v
			end
			if v < least then
				best, least = z, v
			end
		end
	end
	local old = mind.foe
	-- stay with the one they face unless another is clearly more pressing
	if best ~= old and old and old.hp > 0 and kept < reach * 1.1 then
		if least > kept * Steady.better or run.clock < mind.foeAt + Steady.hold then
			return old
		end
	end
	if best ~= old then
		mind.foe, mind.foeAt = best, run.clock
	end
	return best
end

---------- the Cleric ----------
local function crowded(run: Run, at: Spot, reach: number): number
	local n = 0
	for _, z in run.zombies do
		n += if apart(z, at) < reach then 1 else 0
	end
	return n
end
-- How badly someone needs healing.
local function burden(p: Member): number
	local v = 1 - p.hp / p.maxHp
	if p.infection >= W.infection.sickAt then
		return v + 0.42
	end
	return if p.infection >= Healer.infectWatch then v + p.infection * 0.55 else v
end
local function urgent(p: Member): boolean
	return p.hp < p.maxHp * Healer.urgent or (p.infection >= Healer.infectUrgent and p.hp < p.maxHp)
end
local function patientOf(run: Run, m: Member, mind: Mind): Member?
	local worst: Member?, most, stays = nil, -1, false
	local old = mind.patient
	for _, p in run.members do
		local hurt = p.hp < p.maxHp or p.infection >= Healer.infectWatch
		if standing(p) and hurt and (p == m or apart(p, m) <= Healer.reach) then
			if burden(p) > most then
				worst, most = p, burden(p)
			end
			stays = stays or p == old
		end
	end
	-- without flicking between two
	if old and worst and stays and (old.hp < old.maxHp * Healer.keep or old.infection >= Healer.infectWatch) then
		if most - burden(old) < Healer.swap and (urgent(old) or not urgent(worst)) then
			return old
		end
	end
	mind.patient = worst
	return worst
end
-- What a Nun companion would pray for now, as much as their mana allows (web aiPrayerList).
local function prayerList(run: Run, m: Member): { string }
	local near: { Member } = {}
	for _, p in run.members do
		if standing(p) and apart(p, m) < 6 then
			table.insert(near, p)
		end
	end
	local out: { string } = {}
	local hurt, tired, dry = false, false, false
	for _, p in near do
		hurt = hurt or p.hp < p.maxHp * 0.75
		tired = tired or p.stamina < p.maxStamina * Healer.tired
		dry = dry or (p ~= m and p.maxMana > 0 and p.mana < p.maxMana * Healer.tired)
	end
	if hurt then
		table.insert(out, "restore_health")
	end
	if tired then
		table.insert(out, "restore_stamina")
	end
	if dry then
		table.insert(out, "restore_mana")
	end
	-- blessings don't last, so they wait until a fight is on its way
	local soon = (run :: any).phase == "rest" and (run :: any).timer < 20
	for _, z in run.zombies do
		soon = soon or (z.hp > 0 and apart(z, m) < 20)
	end
	if #out == 0 and soon and m.mana > m.maxMana * 0.8 then
		for _, row in { { "divine_shield", "divineShield" }, { "bless_health", "maxHealth" }, { "bless_mana", "maxMana" } } do
			for _, p in near do
				if (row[2] ~= "maxMana" or p.maxMana > 0) and not ((p :: any).buffs and (p :: any).buffs[row[2]]) then
					table.insert(out, row[1])
					break
				end
			end
		end
	end
	local known: { string } = {}
	for _, id in out do
		if Divine.knows(m, id) and #known < Divine.max then
			table.insert(known, id)
		end
	end
	while #known > 0 and Divine.prayerMana(m, known) > m.mana do
		table.remove(known)
	end
	return known
end

-- A Nun companion prays once it is quiet and you stand near, and stays unless you walk off. True while they pray.
local function praying(run: Run, m: Member, leader: Member, dt: number): boolean
	local a = m :: any
	if a.pray then
		local down = false
		for _, p in run.members do
			down = down or p.down > 0
		end
		if not down and apart(leader, m) < 9 then
			return true
		end
		Divine.stopPrayer(run :: any, m)
		a.prayT = 3
		return false
	end
	if Divine.rite(m) ~= "nun" or not Orders.allows(m, "prayers") then
		return false
	end
	a.prayT = (a.prayT or 0) - dt
	if a.prayT > 0 then
		return false
	end
	a.prayT = 1
	if apart(leader, m) > 6 then
		return false
	end
	for _, z in run.zombies do
		if z.hp > 0 and (apart(z, m) < 11 or apart(z, leader) < 9) then
			return false
		end
	end
	local list = prayerList(run, m)
	if #list == 0 then
		return false
	end
	a.prayers = list
	return Divine.startPrayer(run :: any, m) == ""
end

-- A Cleric lights Melee Divinity for a fight hand to hand, and raises a barrier in the way of a crowd.
local function clericArts(run: Run, m: Member, foe: Zombie?, dt: number)
	local a = m :: any
	local crisis = false
	for _, p in run.members do
		if p ~= m and standing(p) then
			crisis = crisis or p.hp < p.maxHp * Healer.critical or p.infection >= Healer.infectUrgent
		end
	end
	local want = foe ~= nil and apart(foe, m) < 2.5 and Orders.allows(m, "melee") and Orders.allows(m, "divinity") and not crisis
	if m.divinity then
		if not want or m.mana < Healer.manaReserve * 0.3 then
			Divine.setDivinity(run :: any, m, false)
		end
	elseif want and m.mana > m.maxMana * 0.45 then
		Divine.setDivinity(run :: any, m, true)
	end
	a.barrierT = (a.barrierT or 0) - dt
	if a.barrierT > 0 or not Orders.allows(m, "barrier") or not Divine.knows(m, "divine_barrier") then
		return
	end
	a.barrierT = 0.5
	local price = Divine.spells.divine_barrier.mana * m.stats.manaCost
	if Divine.barrierBlocked(run :: any, m) ~= "" or m.mana < Healer.manaReserve + price then
		return
	end
	local n, cx, cy = 0, 0, 0
	for _, z in run.zombies do
		if z.hp > 0 and apart(z, m) < 8 then
			n += 1
			cx += z.x
			cy += z.y
		end
	end
	if n < 4 then
		return
	end
	cx, cy = cx / n, cy / n
	local d = apart(m, { x = cx, y = cy })
	if d < 3 then
		return
	end
	local at = math.min(d * 0.5, Divine.spells.divine_barrier.range)
	local pieces = math.min((m.mana - Healer.manaReserve) // price, Divine.spells.divine_barrier.segments)
	Divine.raiseAcross(run :: any, m, m.x + (cx - m.x) / d * at, m.y + (cy - m.y) / d * at, pieces)
end

-- A Nun companion's attack, if one is worth it (web aiOffense). True while they stand to it.
local function offense(run: Run, m: Member, dt: number): boolean
	local a = m :: any
	if a.voidDash or a.cast then
		return true
	end
	a.castT = (a.castT or 0) - dt
	if a.castT > 0 or a.pray or not Orders.allows(m, "offense") then
		return false
	end
	a.castT = 0.5
	local function ready(id: string): boolean
		return Divine.knows(m, id) and Divine.blocked(m, id) == ""
	end
	local foes: { Zombie } = {}
	local close = false
	for _, z in run.zombies do
		if z.hp > 0 and apart(z, m) < 10 and Field.clear(m.x, m.y, z.x, z.y) then
			table.insert(foes, z)
			close = close or apart(z, m) < 1.5
		end
	end
	if #foes == 0 then
		return false
	end
	if ready("void_circle") and not close then
		for _, z in foes do
			if Divine.voidWorth(run :: any, m, math.atan2(z.y - m.y, z.x - m.x)) then
				Divine.charge(m, "void_circle", z)
				return true
			end
		end
	end
	local near = foes[1]
	for _, z in foes do
		near = if apart(z, m) < apart(near, m) then z else near
	end
	if ready("angel_summon") and apart(near, m) < Divine.spells.angel_summon.distance + 1 then
		Divine.summonAngel(run :: any, m, near.x, near.y)
	end
	if ready("divine_smite") and m.mana >= Healer.manaReserve + Divine.spells.divine_smite.mana * m.stats.manaCost then
		local best, most = foes[1], -1
		for _, z in foes do
			local crowd = 0
			for _, o in foes do
				crowd += if apart(o, z) <= Divine.spells.divine_smite.radius then 1 else 0
			end
			if crowd > most then
				best, most = z, crowd
			end
		end
		Divine.charge(m, "divine_smite", best)
		return true
	end
	return false
end

-- Casts when it can, and moves when danger or someone hurt calls for it. True when it moved, so the usual fighting is
-- left out. `held` keeps them where falling back put them.
type Turn = { run: Run, rules: Rules, m: Member, mind: Mind, leader: Member, far: number, dt: number }
local function tend(t: Turn, foe: Zombie?, held: boolean): boolean
	local run, rules, m, mind, far = t.run, t.rules, t.m, t.mind, t.far
	local free = not held and not m.blocking
	local moved = free and dodge(run, m, mind, t.leader, far)
	if free and not moved and foe then
		local piled = crowded(run, m, Healer.pileOn) >= 2
		local close = apart(foe, m) < Healer.danger
		local distId = if m.rts then (m.rts :: any).dist else "mid"
		-- web aiClericKite: close only kites a nun or someone not ordered close
		local kite = piled or (close and ((m.subclass or "") == "nun" or distId ~= "close"))
		if kite then
			-- back off, and hit out when that leads nowhere
			local a = math.atan2(m.y - foe.y, m.x - foe.x)
			local x, y = m.x, m.y
			m.face = a + math.pi
			walk(m, a, far)
			moved = apart(m, { x = x, y = y }) > far * 0.2
			if not moved and piled and m.swing.n == 0 and m.stamina > rules.cost(m, (m.kit :: Kit).swingCost) then
				swing(run, rules, m, mind)
			end
		end
	end
	-- the worst hurt in reach is mended a little every frame, until they are well again
	local p = patientOf(run, m, mind)
	if p and p.hp < p.maxHp and Orders.allowsHeal(m) and Divine.knows(m, "heal") then
		local a = m :: any
		a.aiHealing = p.hp < p.maxHp * (if a.aiHealing then Healer.keep else Healer.patch) or urgent(p)
		if a.aiHealing then
			if Divine.healTick(run :: any, rules, m, p, t.dt) then
				if p ~= m and m.swing.n == 0 then
					m.face = math.atan2(p.y - m.y, p.x - m.x)
				end
			elseif p ~= m and free and urgent(p) and m.mana > 1 and not (foe and apart(foe, m) < Healer.danger) then
				approach(run, m, p, far)
				return true
			end
		end
	end
	if Divine.rite(m) == "cleric" then
		clericArts(run, m, foe, t.dt)
	elseif Divine.rite(m) == "nun" and free then
		if praying(run, m, t.leader, t.dt) or offense(run, m, t.dt) then
			return true
		end
	end
	return moved
end

---------- a turn ----------
-- Where they stand when nothing is close: the Barbarian in front, the Cleric behind, the Mage at the back.
local function follow(run: Run, m: Member, leader: Member, ahead: number, far: number)
	local place = 0
	for _, p in run.members do
		if p == m then
			break
		end
		place += if p.mind and standing(p) then 1 else 0
	end
	local aside = (if place % 2 == 0 then 1 else -1) * (0.7 + place // 2 * 0.55)
	-- web formation uses ctrl.face
	local c, s = math.cos(leader.face), math.sin(leader.face)
	local x, y = leader.x + c * ahead - s * aside, leader.y + s * ahead + c * aside
	if apart(m, leader) > 7 then
		trail(run, m, leader, far)
	elseif apart(m, { x = x, y = y }) > 0.55 then
		if Field.clear(m.x, m.y, x, y) then
			m.face = math.atan2(y - m.y, x - m.x)
			walk(m, m.face, far)
		else
			trail(run, m, leader, far)
		end
	end
end

-- Guards against blows aimed at them, guessing the side right a little more often than not.
local function guard(run: Run, m: Member, mind: Mind)
	m.blocking = false
	local winding = 0
	for _, z in run.zombies do
		winding += if z.state == "wind" and z.target == m then 1 else 0
	end
	for _, z in run.zombies do
		-- a zombie's blow is quick to read and there are many: guard only as it lands, never against three at once
		if z.state == "wind" and z.target == m and apart(z, m) < z.kind.reach + 1 and m.stamina > 15 and z.t < 0.2 and winding < 3 then
			if mind.guessFor ~= z then
				mind.guessFor = z
				m.side = if math.random() < 0.55 then z.side else math.random(0, 3)
			end
			m.blocking = true
			m.parry = if z.t < 0.2 then 0.1 else 0
		end
	end
end

-- js/11-update.js: itemT cooldown 3s on a drink / 1s on a miss; potion then bandage from inv
-- (js/03-party.js quickUse). Non-clerics never reach this while aiRetreat is true.
local function useItem(run: Run, m: Member, mind: Mind)
	if not Orders.allowsItems(m) then
		return
	end
	if mind.item > 0 or m.hp >= m.maxHp * 0.4 then
		return
	end
	local bag = m :: any
	if Inv.quickUse(bag, "health_potion") then
		mind.item = 3
		mind.potions = m.potions
		table.insert(run.news, { "potion", m.id })
	elseif Inv.quickUse(bag, "bandage") then
		mind.item = 3
		table.insert(run.news, { "bandage", m.id })
	else
		mind.item = 1
	end
end

-- A companion who fights only with spells gets away from enemies that come close, and casts on the way (web
-- aiCasterFlee). With nowhere better to go they stand and cast; they stay within `tether` of you.
local FLEE = { near = 3.5, step = 1.2, dirs = 12, tether = 7, gain = 0.25 }
local function casterFlee(run: Run, m: Member, mind: Mind, ctrl: Member, far: number): boolean
	local rts = (m :: any).rts
	if mind.class ~= "mage" or Orders.allowsMelee(m) or not Orders.allowsMagic(m) or Orders.holding(m) or Orders.focusFoe(m) or (rts and rts.dist == "close") then
		return false
	end
	local near, close = {}, false
	for _, z in run.zombies do
		local d = apart(z, m)
		if z.hp > 0 and d < FLEE.near + FLEE.step then
			table.insert(near, z)
			close = close or d < FLEE.near
		end
	end
	if not close then
		return false
	end
	local function room(x: number, y: number): number
		local d = FLEE.near
		for _, z in near do
			d = math.min(d, math.sqrt((z.x - x) ^ 2 + (z.y - y) ^ 2))
		end
		return d - math.max(0, math.sqrt((ctrl.x - x) ^ 2 + (ctrl.y - y) ^ 2) - FLEE.tether)
	end
	local best, score = nil :: number?, room(m.x, m.y) + FLEE.gain
	for i = 0, FLEE.dirs - 1 do
		local a = i / FLEE.dirs * math.pi * 2
		local x, y = m.x + math.cos(a) * FLEE.step, m.y + math.sin(a) * FLEE.step
		if not Field.solid(math.floor(x), math.floor(y)) and room(x, y) > score then
			best, score = a, room(x, y)
		end
	end
	if not best then
		return false
	end
	walk(m, best, far)
	return true
end

local MAGE = { "fire_bolt", "firebolt", "lightning", "fireball" }
-- A boss or a crowd is worth a special spell (web updateMemberMove).
local function worthSpecial(run: Run, m: Member, foe: Zombie): boolean
	local close, round = 0, 0
	for _, z in run.zombies do
		if z.hp > 0 then
			if (z :: any).boss and apart(z, m) <= 12 then
				return true
			end
			close += if apart(z, m) <= 10 + z.kind.size then 1 else 0
			round += if apart(z, foe) <= 6 + z.kind.size then 1 else 0
		end
	end
	return close >= 5 or round >= 5
end

local function castMage(run: Run, m: Member, mind: Mind, foe: Zombie)
	if not Orders.allowsMagic(m) then
		return
	end
	local d = apart(foe, m)
	if mind.stream or not Field.clear(m.x, m.y, foe.x, foe.y) then
		return
	end
	local special = worthSpecial(run, m, foe)
	local able: { string } = {}
	local specials: { string } = {}
	for _, id in MAGE do
		local s = Magic.spec(id)
		if not Magic.ready(m, id, 0) or (Magic.isSpecial(id) and not special) then
			continue
		end
		-- a flame needs the mana for its whole burst, and only goes so far
		if s.maxBurst and (d >= s.range * 0.85 or m.mana < s.manaPerSecond * s.maxBurst * m.stats.manaCost) then
			continue
		end
		if id == "lightning" and d > s.range then
			continue
		end
		table.insert(able, id)
		if Magic.isSpecial(id) then
			table.insert(specials, id)
		end
	end
	local pick = if #specials > 0 then specials else able
	if #pick > 0 then
		Magic.cast(run, m, pick[math.random(#pick)], foe)
		mind.cast = 1.6 / (1 + ((m :: any).closeSpeed or 0))
	end
end

-- What goes on whatever they decide: pushes, charges, the ground a swing covers, spells coming back.
-- `controlled` is a player holding them with ~: they walk the Humanoid, so the AI must not add a second step.
function Companion.tick(run: Run, rules: Rules, m: Member, dt: number, controlled: boolean?)
	local mind = m.mind :: Mind
	mind.think -= dt
	mind.cast -= dt
	mind.item -= dt
	mind.rageLeft -= dt
	Magic.recharge(m, mind.cooldowns, dt)
	m.mana = math.min(m.maxMana, m.mana + C.magic.regen * Perks.regen(m) * dt)
	Magic.stream(run, rules, m, dt)
	tickAxe(run, rules, m, dt)
	Companion.charge(run, rules, m, mind, dt)
	if controlled then
		return
	end
	Companion.shift(m, mind.pushX * dt, mind.pushY * dt)
	mind.pushX *= 0.02 ^ dt
	mind.pushY *= 0.02 ^ dt
	glide(run, m, mind)
end

local function stride(run: Run, m: Member, x0: number, y0: number, dt: number)
	if dt <= 0 then
		return
	end
	local dx, dy = m.x - x0, m.y - y0
	if math.abs(m.pushX or 0) + math.abs(m.pushY or 0) > 0.02 or math.sqrt(dx * dx + dy * dy) > 1 then
		m.paceX, m.paceY = 0, 0
		return
	end
	local dodging = m.dodgedAt == run.clock
	if not dodging and (dx ~= 0 or dy ~= 0) then
		local there = danger(run, m.x, m.y, m.size)
		if there > Blast.stop and there > danger(run, x0, y0, m.size) then
			dx, dy = 0, 0
		end
	end
	local P = m.paceX ~= nil
	if not P then
		m.paceX, m.paceY = 0, 0
	end
	local k = 1 - math.exp(-(if dodging then Stride.dodge else Stride.ease) * dt)
	m.paceX = (m.paceX or 0) + (dx / dt - (m.paceX or 0)) * k
	m.paceY = (m.paceY or 0) + (dy / dt - (m.paceY or 0)) * k
	if dx == 0 and dy == 0 and math.sqrt((m.paceX or 0) ^ 2 + (m.paceY or 0) ^ 2) < 0.25 then
		m.paceX, m.paceY = 0, 0
	end
	m.x, m.y = x0, y0
	if (m.paceX or 0) ~= 0 or (m.paceY or 0) ~= 0 then
		Companion.shift(m, (m.paceX or 0) * dt, (m.paceY or 0) * dt)
	end
end

-- js/27-runes.js aiInscribe / aiRune. True while they still want another circle.
local function inscribe(run: Run, m: Member, foe: Zombie?, d: number): boolean
	if not Runes.canInscribe(m) or not Orders.allows(m, "runes") then
		return false
	end
	local st = Runes.of(m)
	if not st then
		return false
	end
	local have = #st.list
	local want = if not foe then RUNE_AI_MAX elseif d > RUNE_AI_FULL then 2 elseif d > RUNE_AI_CLOSE then 1 else 0
	if have >= want then
		return false
	end
	if st.act == "" then
		local n = 0
		if foe then
			for _, z in run.zombies do
				if z.hp > 0 and apart(z, foe) < 2.5 then
					n += 1
				end
			end
		end
		local crowd = not foe or n >= 3
		local pickId = if crowd then (if have % 3 == 0 then "explode" elseif have % 3 == 1 then "volley" else "pierce") else "explode"
		Runes.inscribe(st, pickId)
	end
	return true
end

-- Web AI muskets use m.reloads as a timer (js/07-combat.js), not the R/G minigame.
local function shootMusket(run: Run, m: Member, mind: Mind, foe: Zombie)
	if not Musket.loaded(m) or (m.reload or 0) > 0 then
		return
	end
	local a = math.atan2(foe.y - m.y, foe.x - m.x)
	m.face = a
	local spent = { explode = 0, pierce = 0, volley = 0 }
	if m.runes and Runes.mage(m) then
		spent = Runes.spend(m.runes)
	end
	local n = math.max(1, Runes.volleyCount(spent))
	local pierce = Musket.pierce(m) + Runes.pierceExtra(spent) + Waves.latePierce(run.mode, run.wave)
	local speed = Musket.speed()
	local range = Musket.range()
	local hurt = Musket.damage(m)
	if spent.volley > 0 then
		hurt *= 0.4
	end
	local c, s = math.cos(a), math.sin(a)
	for _ = 1, n do
		run.shotId += 1
		local sway = (math.random() * 2 - 1) * Musket.spread(false)
		local ca, sa = math.cos(a + sway), math.sin(a + sway)
		local shot: any = {
			id = run.shotId,
			spell = "musket",
			-- js/07-combat.js bullets spawn on the shooter, not a 0.4 muzzle.
			x = m.x,
			y = m.y,
			goX = ca * speed,
			goY = sa * speed,
			left = range / math.max(1, speed),
			size = 0.15,
			by = m,
			pierce = pierce,
			hurt = hurt,
			seen = {},
		}
		local boom = Runes.explodeRadius(spent)
		if boom > 0 then
			shot.explode = boom
		end
		Magic.aimShot(shot, m, m.x + ca * range, m.y + sa * range, speed, a + sway)
		table.insert(run.shots, shot)
	end
	m.reload = Musket.autoReload(m)
	m.firedAt = run.clock
	-- One news per pellet so volley counts like web firedAt.
	for _ = 1, n do
		table.insert(run.news, { "shot", run.shotId, "musket", m.x, m.y, c * speed, s * speed, m.id })
	end
end

-- js/07-combat.js attackSpeedOf: 1 + haste + rage + the snare. Dual Wield is a player toggle.
local function attackSpeedOf(m: Member): number
	return math.max(0.05, 1 + m.stats.haste + Companion.rage(m) * Rage.attackSpeed + Bard.amount(m.tunes, "quick"))
end

-- Web startSwing ranged (bow / crossbow): pay stamina, spawn a projectile, set reload. AI has no draw
-- (bowMetrics is null) and no extra mind.cast. Reload is w.reload / attackSpeedOf, crossbow also the knight spike.
local function shootMissile(run: Run, rules: Rules, m: Member, foe: Zombie): boolean
	local it = Gear.item(Gear.weaponOf(m))
	if not it then
		return false
	end
	local shape = it.shape
	if shape ~= "bow" and shape ~= "crossbow" then
		return false
	end
	if m.swing.n > 0 or (m.reload or 0) > 0 then
		return false
	end
	local staCost = rules.cost(m, it.staminaCost or 0)
	if staCost > 0 and m.stamina < staCost then
		return false
	end
	if staCost > 0 then
		m.stamina -= staCost
		m.rest = math.max(m.rest, 0.7) -- web useSta: staT = 0.7 pauses regen
	end
	m.face = math.atan2(foe.y - m.y, foe.x - m.x)
	local speed = (it :: any).projectileSpeed or (if shape == "crossbow" then Crossbow.speed() else Bow.shotSpeed(m))
	local range = (it :: any).range or (if shape == "crossbow" then Crossbow.range() else Bow.shotRange(m))
	local haste = attackSpeedOf(m)
	local reload = (it :: any).reload or (if shape == "crossbow" then 2.6 else 1)
	if shape == "crossbow" then
		reload = Crossbow.reloadSeconds(Gear.weaponOf(m), m.level)
	end
	run.shotId += 1
	local c, s = math.cos(m.face), math.sin(m.face)
	local pierce = if shape == "crossbow" then math.max(0, Crossbow.maxTargets(Gear.weaponOf(m)) - 1) + Waves.latePierce(run.mode, run.wave) else math.max(0, Bow.maxTargets(m) - 1)
	local shot: Common.Shot = {
		id = run.shotId,
		spell = if shape == "crossbow" then "crossbow" else "bow",
		-- js/07-combat.js arrows spawn on the shooter; Magic.fireShot keeps 0.4 for spells.
		x = m.x,
		y = m.y,
		goX = c * speed,
		goY = s * speed,
		left = range / math.max(1, speed),
		size = 0.15, -- web projectile r
		by = m,
		pierce = pierce,
		hurt = it.damage * (1 + (m.stats and m.stats.damage or 0)),
		seen = {},
		heavy = shape == "crossbow",
	}
	-- Web AI startSwing: aimProjectile3D along facing to w.range, not the cursor.
	Magic.aimShot(shot, m, m.x + c * range, m.y + s * range, speed, m.face)
	table.insert(run.shots, shot)
	Ranger.loosed(run, m, shot)
	m.reload = reload / haste
	m.firedAt = run.clock
	table.insert(run.news, { "bolt", m.id, m.face })
	return true
end

local function missileHeld(m: Member): boolean
	local sh = Gear.shape(m)
	return sh == "bow" or sh == "crossbow"
end

-- js/11-update.js: weapon.range or m.c.spells — climb and hold the platform with ctrl.
local function shooterOrCaster(m: Member): boolean
	local it = Gear.item(Gear.weaponOf(m))
	if it and type((it :: any).range) == "number" then
		return true
	end
	local spells = m.stats and m.stats.spells
	if type(spells) == "table" then
		for _ in spells do
			return true
		end
	end
	return false
end

-- js/43-downed.js aiRetreat: behind ctrl.face × 3, swap to a ranged second weapon, shoot from there.
local function fallback(run: Run, rules: Rules, m: Member, mind: Mind, ctrl: Member, far: number): boolean
	local any = m :: any
	if not low(m) then
		if any.fellBack then
			any.hand = any.fellBack
			any.fellBack = nil
		end
		return false
	end
	local it = Gear.item(Gear.weaponOf(m))
	local ranged = it ~= nil and type((it :: any).range) == "number"
	local otherId = if m.eq then m.eq.secondary else nil
	local other = if otherId then Gear.item(otherId) else nil
	if not ranged and other and type((other :: any).range) == "number" and not any.fellBack then
		any.fellBack = any.hand or "weapon"
		any.hand = "secondary"
		m.weapon = otherId
	end
	local tx = ctrl.x - math.cos(ctrl.face) * 3
	local ty = ctrl.y - math.sin(ctrl.face) * 3
	if apart(m, { x = tx, y = ty }) > 0.6 then
		if Field.clear(m.x, m.y, tx, ty) then
			walk(m, math.atan2(ty - m.y, tx - m.x), far)
		else
			trail(run, m, ctrl, far)
		end
	end
	local foe: Zombie? = nil
	local bd = 9.0
	for _, z in run.zombies do
		if z.hp > 0 then
			local d = apart(z, m)
			if d < bd then
				foe, bd = z, d
			end
		end
	end
	if foe then
		local wit = Gear.item(Gear.weaponOf(m))
		if wit and type((wit :: any).range) == "number" and Field.clear(m.x, m.y, foe.x, foe.y) then
			m.face = math.atan2(foe.y - m.y, foe.x - m.x)
			local s = if Musket.held(m) then Bayonet.of(m) else nil
			if s and s.fixed then
				local reach = (wit.reach or 1.65) + Bayonet.T.reachBonus
				if apart(foe, m) > reach then
					Bayonet.toggle(m)
				end
			elseif m.swing.n == 0 then
				if Musket.held(m) then
					shootMusket(run, m, mind, foe)
				else
					shootMissile(run, rules, m, foe)
				end
			end
		end
	end
	return true
end

-- js/06-build.js aiBuild: sticky job, score nearest plan over repair, walk, workOn.
local function fortNeeds(f: any): string?
	if not f.built then
		return "build"
	end
	if f.hp < f.maxHp * 0.92 then
		return "repair"
	end
	return nil
end
local function fortJob(run: Run, m: Member, leader: Member, far: number, dt: number): boolean
	if not Orders.allowsBuild(m) then
		return false
	end
	if #Fort.pieces == 0 then
		return false
	end
	local any = m :: any
	local J = any.job
	if J and J.f then
		local f = J.f
		if not table.find(Fort.pieces, f) or not fortNeeds(f) or apart({ x = f.x, y = f.y }, leader) > HELP_RANGE + 3 then
			J, any.job = nil, nil
		end
	end
	if not J then
		if run.clock < (any.jobT or 0) then
			return false
		end
		any.jobT = run.clock + 0.4 + math.random() * 0.3
		local best: any, bv = nil, math.huge
		for _, f in Fort.pieces do
			local job = fortNeeds(f)
			if not job then
				continue
			end
			if apart({ x = f.x, y = f.y }, leader) > HELP_RANGE then
				continue
			end
			local others = 0
			for _, p in run.members do
				if p ~= m and standing(p) then
					local pj = (p :: any).job
					if pj and pj.f == f then
						others += 1
					end
				end
			end
			local v = apart({ x = f.x, y = f.y }, m) + (if job == "repair" then 4 else 0) + 3 * others
			if v < bv then
				bv, best = v, f
			end
		end
		if not best then
			return false
		end
		J = { f = best }
		any.job = J
	end
	local best = J.f
	local bd = apart({ x = best.x, y = best.y }, m)
	m.face = math.atan2(best.y - m.y, best.x - m.x)
	if bd > 2.1 then
		if Field.clear(m.x, m.y, best.x, best.y) then
			walk(m, m.face, far)
		else
			trail(run, m, leader, far)
		end
		return true
	end
	Fort.work(m, dt)
	return true
end

-- js/63-bard.js aiBard: finish a song before switching; lute/guard if hurt, protoguitar/power otherwise,
-- snare when several hear, fife while the leader sprints, blade when a foe is on them.
local BARD_FIGHT = 2.5
local BARD_RUN = 3
local function playBard(run: Run, m: Member, foe: Zombie?, leader: Member, far: number, dt: number): boolean
	if not Orders.allowsMusic(m) then
		return false
	end
	local any = m :: any
	if (any.bladeT or 0) > 0 then
		any.bladeT -= dt
		return false
	end
	if m.swing.n > 0 then
		return false
	end
	if not foe then
		if m.playing and Bard.kindOf(m.instrument or 1) ~= "rhythm" then
			m.playing = false
		end
		if (leader.lastSp or 0) > (if m.playing then 0 else BARD_RUN) then
			m.instrument = Bard.indexForBuff("pace")
			m.playing = true
		end
		return false
	end
	local near = apart(foe, m)
	local others = 0
	local hurt = false
	local songOld = false
	for _, p in run.members do
		if standing(p) and apart(p, m) <= Bard.range then
			if p ~= m then
				others += 1
			end
			if p.hp < p.maxHp * 0.5 then
				hurt = true
			end
			-- worth a song when any hearer's has run low
			local fresh = false
			local tunes = p.tunes
			if tunes then
				for _, t in tunes do
					fresh = fresh or (t.kind == "song" and t.left > 4)
				end
			end
			songOld = songOld or not fresh
		end
	end
	local song = Bard.indexForBuff(if hurt then "guard" else "power")
	local rhythm = Bard.indexForBuff("quick")
	local want: number? = nil
	if m.playing and Bard.kindOf(m.instrument or 1) == "song" then
		want = m.instrument
	elseif near > 2.5 and songOld then
		want = song
	elseif others >= 2 then
		want = rhythm
	end
	if not want then
		return false
	end
	if near < 1.8 then
		any.bladeT = BARD_FIGHT
		m.playing = false
		return false
	end
	if m.playing and m.instrument ~= want then
		m.playing = false
	end
	if not m.playing then
		m.instrument = want
		m.playing = true
	end
	m.face = math.atan2(foe.y - m.y, foe.x - m.x)
	if apart(m, leader) > Bard.range * 0.6 then
		walk(m, math.atan2(leader.y - m.y, leader.x - m.x), far)
		return true
	end
	if near < 3.5 then
		walk(m, m.face, -far)
		return true
	end
	return true
end

-- js/44-engineer.js fightNear + faceGroup.
local function fightNear(run: Run, m: Member, r: number): { Zombie }
	local list: { Zombie } = {}
	for _, z in run.zombies do
		if z.hp > 0 and apart(z, m) < r and Field.clear(m.x, m.y, z.x, z.y) then
			table.insert(list, z)
		end
	end
	return list
end
local function faceGroup(m: Member, list: { Zombie })
	if #list == 0 then
		return
	end
	local x, y = 0, 0
	for _, z in list do
		x += z.x
		y += z.y
	end
	m.face = math.atan2(y / #list - m.y, x / #list - m.x)
end
-- js/44-abilities.js updateClassAbility / aiClassAbility.
local function classAbility(run: Run, _rules: Rules, m: Member, mind: Mind, _ctrl: Member): boolean
	local fire = if m.rts then (m.rts :: any).fire else "free"
	if fire == "hold" then
		return false
	end
	if fire == "near" then
		local any = false
		for _, z in run.zombies do
			if z.hp > 0 and apart(z, m) <= 9 then
				any = true
				break
			end
		end
		if not any then
			return false
		end
	end
	local guns = (run :: any).guns
	local cls = if m.subclass and m.subclass ~= "" then m.subclass else mind.class
	-- web aiFold: glyph turret idle with nobody around
	if cls == "glyph_engineer" and type(guns) == "table" then
		local g = Engineer.near(guns, m, m.id)
		if g and g.glyph and (g.idle or 0) > 4 and #fightNear(run, m, 10) == 0 then
			Engineer.pickup(guns, g, mind.cooldowns)
		end
	end
	for _, id in Orders.classAbilities(m) do
		if not Orders.allows(m, id) then
			continue
		end
		if id == "shoulderCharge" then
			if startCharge(run, m, mind) then
				return true
			end
		elseif id == "markTarget" and Ranger.usesRain(m) then
			for _, z in run.zombies do
				if z.hp > 0 and Vision.lit(z.x, z.y) and apart(z, m) < 9 and Ranger.arrowRain(run, m, z.x, z.y) then
					break
				end
			end
		elseif id == "markTarget" then
			if (mind.cooldowns.markTarget or 0) > 0 then
				continue
			end
			-- js/44-abilities.js markPick for AI: vis[] and aggro, dist < 10, toughest maxhp.
			local best: Zombie? = nil
			local bh = 0
			for _, z in run.zombies do
				if z.hp > 0 and Vision.lit(z.x, z.y) and apart(z, m) < 10 then
					if z.maxHp > bh then
						best, bh = z, z.maxHp
					end
				end
			end
			if best then
				for _, o in run.zombies do
					o.markT = 0
				end
				best.markT = 8
				m.markOn, m.markLeft = best, 8
				mind.cooldowns.markTarget = 12
				table.insert(run.news, { "mark", m.id, best.slot })
			end
		elseif id == "throwingAxe" then
			if (m :: any).axe or (mind.cooldowns.throwingAxe or 0) > 0 then
				continue
			end
			if Gear.shape(m) ~= "axe" then
				continue
			end
			-- js/44-abilities.js aiClassAbility: first aggro ranged foe in (4, 8) with los. Wave
			-- zombies spawn aggro. No melee fallback — that was extra throws web never makes.
			local pickZ: Zombie? = nil
			for _, z in run.zombies do
				if z.hp > 0 and (z.kind :: any).ranged then
					local d = apart(z, m)
					if d > 4 and d < 8 and Field.clear(m.x, m.y, z.x, z.y) then
						pickZ = z
						break
					end
				end
			end
			if pickZ then
				m.face = math.atan2(pickZ.y - m.y, pickZ.x - m.x)
				if Companion.throwAxe(run, m, pickZ.x, pickZ.y) then
					mind.cooldowns.throwingAxe = AXE.cooldown
				end
			end
		elseif id == "swivelGun" or id == "glyphTurret" then
			if type(guns) ~= "table" or (mind.cooldowns[id] or 0) > 0 then
				continue
			end
			if Engineer.owned(guns, m.id) > 0 then
				continue
			end
			local auto = id == "glyphTurret"
			local spec = Engineer.spec(auto)
			local near = fightNear(run, m, spec.range - 1)
			local ok = #near >= 3
			if not ok then
				for _, z in near do
					if heavy(z) then
						ok = true
						break
					end
				end
			end
			if not ok then
				continue
			end
			faceGroup(m, near)
			local g = Engineer.place(guns, m, auto)
			if g then
				mind.cooldowns[id] = spec.cooldown
				table.insert(run.news, { "turret", g.x, g.y, m.id, if auto then 1 else 0 })
			end
		elseif id == "quickBarricade" then
			if type(guns) ~= "table" or (mind.cooldowns.quickBarricade or 0) > 0 then
				continue
			end
			local near = fightNear(run, m, 6)
			local melee: { Zombie } = {}
			local tooClose = false
			for _, z in near do
				if not (z.kind :: any).ranged then
					table.insert(melee, z)
					if apart(z, m) < 2 then
						tooClose = true
					end
				end
			end
			if #melee < 3 or tooClose then
				continue
			end
			local ally = false
			for _, p in run.members do
				if p ~= m and standing(p) and apart(p, m) < 7 then
					local d = if p.rts then (p.rts :: any).dist else "mid"
					if d ~= "close" then
						ally = true
						break
					end
				end
			end
			if not ally then
				continue
			end
			faceGroup(m, melee)
			if Engineer.placeBarricade(guns, m) then
				mind.cooldowns.quickBarricade = Engineer.barricade.cooldown
				table.insert(run.news, { "turret", m.x, m.y, m.id, 0 })
			end
		end
	end
	return false
end

local function actMove(run: Run, rules: Rules, m: Member, dt: number, ctrl: Member)
	local mind, kit = m.mind :: Mind, m.kit :: Kit
	local leader = leaderOf(run, m)
	Orders.ensure(m)
	local pace = m.stats.speed
		* (1 + Companion.rage(m) * Rage.speed)
		* (if m.slow > 0 then 0.5 else 1)
		* (if Field.water(m.x, m.y) then Numbers.water else 1)
		* (if m.blocking then 0.5 else 1)
		* (if m.swing:rooted() then 0 elseif m.swing.n > 0 then 0.5 else 1)
	local far = pace * dt
	mind.lifting = nil
	m.helping = false
	if dodge(run, m, mind, leader, far) then
		return
	end
	-- web order: a task you gave beats lifting, and someone told to hold a spot stays on it
	if Orders.runTask(run, rules, m, ctrl, pace, dt) then
		return
	end
	if Orders.holding(m) and m.holdAt then
		local h = m.holdAt
		if apart(m, h) > (if m.held then 1 else 0.3) then
			m.held = false
			m.blocking = false
			Orders.walkTo(run, m, h, pace, dt, 0.25)
			return
		end
		m.held = true
		-- fight from the spot without a step
		far = 0
	elseif lift(run, m, mind, far) then
		return
	end
	local healer = mind.class == "cleric"
	-- js/11-update.js: aiRetreat, then return unless clerical (items and fights wait). Web
	-- backs off behind ctrl.face, not last-walk heading.
	local back = fallback(run, rules, m, mind, ctrl, far)
	if back and not healer then
		-- web updateClassAbility still runs while they fall back (js/44-abilities.js).
		classAbility(run, rules, m, mind, ctrl)
		return
	end
	guard(run, m, mind)
	useItem(run, m, mind)
	-- web updateClassAbility is a separate pass after items, and does not skip the drink.
	if classAbility(run, rules, m, mind, ctrl) then
		return
	end
	local foe = pick(run, m, mind, leader, ctrl)
	if healer then
		local t: Turn = { run = run, rules = rules, m = m, mind = mind, leader = leader, far = far, dt = dt }
		if tend(t, foe, back) or back then
			return
		end
	elseif foe and mind.class == "mage" then
		-- they cast and move in the same turn; with no spell ready they still keep their place
		if mind.cast <= 0 then
			castMage(run, m, mind, foe)
		end
		if not m.blocking and not Fort.perched(m) and casterFlee(run, m, mind, ctrl, far) then
			return
		end
	-- Web places a swivel/glyph turret in aiClassAbility then keeps fighting (js/11-update.js
	-- has no walk-to-gun). Camping the piece left them ~6.5 tiles from the horde.
	elseif mind.class == "ranger" and Musket.held(m) then
		local s = Bayonet.of(m)
		if not foe then
			s.close = false
			if s.fixed and not s.action then
				Bayonet.toggle(m)
			end
			if inscribe(run, m, nil, 0) then
				return
			end
		else
			local d = apart(foe, m)
			local a = math.atan2(foe.y - m.y, foe.x - m.x)
			local distId = if m.rts then (m.rts :: any).dist else "mid"
			local charge = Bayonet.chargeRange(distId == "far", Fort.perched(m) or Orders.holding(m))
			local inRange = d <= charge + (if s.close then Bayonet.T.chargeSlack else 0)
			local led = d <= Bayonet.T.closeIn + Bayonet.T.chargeSlack or apart(foe, ctrl) <= Bayonet.T.leash
			s.close = Orders.allowsMelee(m) and inRange and led and Field.clear(m.x, m.y, foe.x, foe.y)
			if s.action then
				if s.action == "fixing" then
					if s.close and d > Bayonet.T.closeIn * 0.6 then
						walk(m, a, far * 0.6)
					end
				elseif d < Bayonet.T.closeIn then
					walk(m, a, -far * 0.8)
				end
				return
			end
			if s.fixed then
				local shotSoon = Orders.allowsRanged(m) and (m.reload or 0) <= Bayonet.T.removeTime
				if not s.close or shotSoon then
					if m.swing.n == 0 then
						Bayonet.toggle(m)
					end
					return
				end
				local reach = Bayonet.reach(m)
				if d > reach * 0.85 + foe.kind.size * 0.5 then
					walk(m, a, far)
				elseif m.swing.n == 0 and Bayonet.canThrust(m) and m.stamina >= Bayonet.T.staCost then
					m.face = a
					m.stamina -= Bayonet.T.staCost
					Bayonet.beginThrust(m)
					table.insert(run.news, { "xbSay", m.id, "Thrust" })
				end
				return
			end
			-- A Mage Musketeer takes the time for its runes while nobody is close (web aiInscribe).
			if Orders.allowsRanged(m) and inscribe(run, m, foe, d) then
				return
			end
			if s.close and ((m.reload or 0) >= Bayonet.T.minBout or not Musket.loaded(m)) then
				Bayonet.toggle(m)
				return
			end
			-- Loaded and up close: fire where it stands, then the blade.
			-- Web startSwing on an unfixed musket shoots (js/07-combat.js), it does not thrust.
			if s.close and Musket.loaded(m) and (m.reload or 0) <= 0 then
				if m.swing.n == 0 then
					shootMusket(run, m, mind, foe)
				end
				return
			end
			-- Not charging: shoot (web musketeerAI returns false → ranged).
			if Orders.allowsRanged(m) and Musket.loaded(m) and (m.reload or 0) <= 0 and mind.cast <= 0 then
				if d > 2 and d < Musket.range() and Field.clear(m.x, m.y, foe.x, foe.y) then
					shootMusket(run, m, mind, foe)
					return
				end
			end
		end
	elseif foe and missileHeld(m) and Orders.allowsRanged(m) then
		-- js/11-update.js: any w.range (bow or crossbow), not ranger-only. keepMin, startSwing, return.
		local d = apart(foe, m)
		local a = math.atan2(foe.y - m.y, foe.x - m.x)
		local bandR = Orders.band(m)
		local keepMin = math.max(2.5, bandR.min)
		local it = Gear.item(Gear.weaponOf(m))
		local range = if it and (it :: any).range then (it :: any).range elseif Bow.held(m) then Bow.shotRange(m) else Crossbow.range()
		local high = Fort.perched(m)
		if not high and d < keepMin then
			walk(m, a, -far)
		elseif not high and d > math.min(range * 0.9, bandR.max + 2) then
			walk(m, a, far)
		end
		if (m.reload or 0) <= 0 and Field.clear(m.x, m.y, foe.x, foe.y) then
			shootMissile(run, rules, m, foe)
		end
		return
	elseif mind.class == "bard" then
		if playBard(run, m, foe, leader, far, dt) then
			return
		end
	end
	local band = Orders.band(m)
	local form = Orders.postSpot(m, ctrl, if m.id % 2 == 0 then 1 else -1)
	-- behind a guard they draw back to their place
	if not foe or m.blocking then
		if fortJob(run, m, leader, far, dt) then
			return
		end
		-- js/11-update.js: shooters/casters climb with ctrl and stay; else stepFlow for |Δz|>formZ.
		local P = (Numbers :: any).perch
		local formZ = if P then P.formZ else 0.55
		if Fort.perched(ctrl) and shooterOrCaster(m) then
			if not Fort.perched(m) then
				trail(run, m, ctrl, far)
			end
			return
		elseif #Fort.pieces > 0 then
			local tx = if form then form.x else ctrl.x
			local ty = if form then form.y else ctrl.y
			if math.abs(Field.floorZ(tx, ty) - (m.z or 0)) > formZ and math.abs((ctrl.z or 0) - (m.z or 0)) > formZ then
				trail(run, m, ctrl, far)
				return
			end
		end
		if form then
			-- a wall in the way, or left far behind: find the way round instead of standing there
			if apart(m, ctrl) > 7 then
				trail(run, m, ctrl, far)
			elseif apart(m, form) > 0.55 then
				if Field.clear(m.x, m.y, form.x, form.y) then
					m.face = math.atan2(form.y - m.y, form.x - m.x)
					walk(m, m.face, far)
				else
					trail(run, m, ctrl, far)
				end
			end
		else
			-- web formation uses ctrl, not a per-companion leader share-out
			follow(run, m, ctrl, -band.formOffset, far)
		end
		return
	end
	local d, a = apart(foe, m), math.atan2(foe.y - m.y, foe.x - m.x)
	if m.swing.n == 0 then
		m.face = a
	end
	-- js/11-update.js: close (or a focus target) melee walks in to weapon reach*0.9, not the ordered band.
	local distId = if m.rts then (m.rts :: any).dist else kit.distance
	local it = Gear.item(Gear.weaponOf(m))
	local ranged = it ~= nil and type((it :: any).range) == "number"
	local high = Fort.perched(m)
	local closeMelee = (distId == "close" or Orders.focusFoe(m) ~= nil)
		and kit.melee
		and Orders.allowsMelee(m)
		and not ranged
	if closeMelee then
		if d > kit.reach * 0.9 then
			walk(m, a, far)
		end
	elseif band.min <= d and d <= band.max then
		-- in the ordered band
	elseif not high and d < band.min then
		walk(m, a, -far)
	elseif not high and d > band.max then
		walk(m, a, far)
	end
	if kit.melee and not m.playing and Orders.allowsMelee(m) and d < kit.reach + foe.kind.size and mind.think <= 0 and m.swing.n == 0 then
		if m.stamina > rules.cost(m, kit.swingCost + 5) and not Common.plated(foe, m) then
			swing(run, rules, m, mind)
			mind.think = 0.5 + math.random() * 0.5
		end
	end
end

function Companion.act(run: Run, rules: Rules, m: Member, dt: number, ctrl: Member)
	-- js/53-companionai.js aiFaceBegin / aiFaceEnd: AI snaps m.face, then the drawn facing
	-- turns toward that want at 12 rad/s. Blows and shots still use the snapped face this frame.
	local any = m :: any
	local shown = any.faceShown
	local from = if type(shown) == "number" then shown else m.face
	if type(shown) == "number" and m.face == shown and type(any.faceWant) == "number" then
		m.face = any.faceWant
	end
	local x0, y0 = m.x, m.y
	actMove(run, rules, m, dt, ctrl)
	Ranger.ai(run, rules, m, Field.clear)
	local pathAi = (rules :: any).pathAi
	if pathAi and m.pathSk then
		pathAi(run, m)
	end
	stride(run, m, x0, y0, dt)
	any.faceWant = m.face
	if m.swing.n == 0 then
		local d = Common.turn(from, m.face)
		local step = FACE_TURN * dt
		if math.abs(d) > step then
			m.face = from + (if d > 0 then 1 else -1) * step
		end
	end
	any.faceShown = m.face
end

return Companion
