--!strict
-- Attack tickets (web js/41-tickets.js, numbers sword.tickets). A melee enemy needs a free ticket
-- on a party member before it may close in. The rest walk to a ring and circle until one comes free.
-- Ranged attacks, blows at buildings, and bombers need none. Bosses are never kept waiting.
local Common = require("./Common")
local Numbers = require("./data/Numbers")

type Member = Common.Member
type Zombie = Common.Zombie

-- data/defaults.json sword.tickets via tools/roblox-game.js (web 593edb72 / #343).
local FALLBACK = {
	foes = 3,
	zombies = 6,
	zombiesMax = 12,
	zombiesMaxWave = 20,
	heavyCost = 2,
	heavyTypes = { "zombie_armored" },
	gap = 0.15,
	approach = 2.5,
	zombieLurch = 1.6,
	rushPace = 2,
	rushSeconds = 0.6,
	behindTiles = 1,
	rest = 1.5,
	zombieRestTiles = 0.4,
	patience = 0.5,
	zombiePatience = 0.05,
	ring = 1.9,
	zombieRing = 1.7,
	pace = 0.5,
	zombiePace = 0.45,
}
local RULES = (Numbers :: any).tickets or FALLBACK

type Desk = { used: number, held: number, gone: number, rush: number, next: Zombie?, score: number, at: number }

local desks: { [Member]: Desk } = {}

local function deskOf(m: Member): Desk
	local d = desks[m]
	if not d then
		d = { used = 0, held = 0, gone = 0, rush = 0, next = nil, score = 0, at = 0 }
		desks[m] = d
	end
	return d
end

local function clamp(x: number, a: number, b: number): number
	return math.max(a, math.min(b, x))
end

local Tickets = {}
Tickets.NEAR = RULES.approach

function Tickets.reset()
	table.clear(desks)
end

-- Wave horde (Melee.horde): web e.zombie / type.startsWith('zombie').
function Tickets.horde(z: Zombie): boolean
	local n = z.name
	return n == "zombie" or n == "runner" or n == "bomber" or n == "armored"
end

local function freeOf(z: Zombie): boolean
	return (z :: any).boss == true
end

local function costOf(z: Zombie): number
	local any = z :: any
	if any.sturdy or any.elite then
		return RULES.heavyCost
	end
	local heavies = RULES.heavyTypes
	if type(heavies) == "table" then
		for _, t in heavies do
			if t == z.name or t == "zombie_" .. z.name then
				return RULES.heavyCost
			end
		end
	elseif z.name == "armored" then
		return RULES.heavyCost
	end
	return 1
end

function Tickets.limit(z: Zombie, wave: number): number
	if not Tickets.horde(z) then
		return RULES.foes
	end
	local k = clamp((wave - 1) / math.max(1, RULES.zombiesMaxWave - 1), 0, 1)
	return math.floor(RULES.zombies + (RULES.zombiesMax - RULES.zombies) * k + 0.5)
end

local function back(z: Zombie, clock: number)
	local any = z :: any
	any.tkt = nil
	any.tktSwung = false
	any.tktCut = false
	any.tktRest = clock + RULES.rest
end

local function take(z: Zombie, tgt: Member, clock: number)
	local any = z :: any
	any.tkt = tgt
	any.tktSwung = false
	any.tktCut = false
	any.tktEnd = clock + RULES.approach
	any.tktWait = 0
	local d = deskOf(tgt)
	d.used += costOf(z)
	d.held += 1
end

-- May this enemy go in on tgt? Asking puts it in line.
function Tickets.forEnemy(z: Zombie, tgt: Member, d: number, dt: number, clock: number): boolean
	local any = z :: any
	if any.tkt == tgt then
		return true
	end
	if freeOf(z) then
		take(z, tgt, clock)
		return true
	end
	any.tkt = nil
	any.tktWait = (any.tktWait or 0) + dt
	local behind = (z.x - tgt.x) * math.cos(tgt.face or 0) + (z.y - tgt.y) * math.sin(tgt.face or 0) < 0
	local rest = if clock < (any.tktRest or 0) then (if Tickets.horde(z) then RULES.zombieRestTiles else 100) else 0
	local score = d
		+ (if behind then RULES.behindTiles else 0)
		- any.tktWait * (if Tickets.horde(z) then RULES.zombiePatience else RULES.patience)
		+ rest
	local dk = deskOf(tgt)
	if not dk.next or score < dk.score then
		dk.next = z
		dk.score = score
	end
	return false
end

local function inParty(party: { Member }, m: Member): boolean
	for _, p in party do
		if p == m then
			return true
		end
	end
	return false
end

-- Once a frame, before the enemies move.
function Tickets.tick(clock: number, wave: number, party: { Member }, ents: { Zombie })
	for _, m in party do
		local d = deskOf(m)
		d.used = 0
		d.gone = d.held
		d.held = 0
	end
	for _, z in ents do
		local any = z :: any
		local m = any.tkt :: Member?
		if not m then
			continue
		end
		local d = deskOf(m)
		local swinging = z.state == "wind" or z.state == "charge"
		d.gone -= 1
		if swinging then
			any.tktSwung = true
		end
		if
			z.hp <= 0
			or (not swinging and (z.state == "recover" or z.state == "stun" or any.tktSwung or clock > (any.tktEnd or 0)))
			or not inParty(party, m)
		then
			if z.hp <= 0 or any.tktCut or (any.tktSwung and z.state ~= "recover") then
				d.rush += 1
			end
			back(z, clock)
		else
			d.used += costOf(z)
			d.held += 1
		end
	end
	for _, m in party do
		local d = deskOf(m)
		local e = d.next
		d.next = nil
		if d.gone > 0 then
			d.rush += d.gone
		end
		d.rush = math.min(d.rush, 3)
		if not e or e.hp <= 0 or (clock < d.at and d.rush == 0) then
			continue
		end
		if d.used > 0 and d.used + costOf(e) > Tickets.limit(e, wave) then
			continue
		end
		take(e, m, clock)
		if d.rush > 0 then
			d.rush -= 1
			;(e :: any).tktRush = clock + RULES.rushSeconds
		end
		d.at = clock + RULES.gap
	end
end

function Tickets.pace(z: Zombie, clock: number): number
	local any = z :: any
	if not any.tkt then
		return 1
	end
	if clock < (any.tktRush or 0) then
		return RULES.rushPace
	end
	if Tickets.horde(z) then
		return RULES.zombieLurch
	end
	return 1
end

-- Web ticketHold ring: (zombieRing or ring) + body radius. Waiters stand here, not on the target.
function Tickets.ringOf(z: Zombie): number
	local r = z.kind.size or 0.27
	return (if Tickets.horde(z) then RULES.zombieRing else RULES.ring) + r
end

-- Waiting: keep ring tiles off the target and drift round it. sp is this frame's full step.
-- Returns the moveBody delta (web ticketHold). Circle side is tktSide, not z.side (swing dir).
-- off>0 walks in at full step until the ring; on the ring they shuffle at zombiePace and spread.
function Tickets.hold(z: Zombie, tgt: Member, d: number, a: number, sp: number, dt: number): (number, number)
	local any = z :: any
	local ring = Tickets.ringOf(z)
	if not any.tktSide then
		any.tktSide = if math.random() < 0.5 then -1 else 1
	end
	any.tktTurn = (any.tktTurn or (1 + math.random())) - dt
	if any.tktTurn <= 0 then
		any.tktTurn = 1 + math.random() * 2
		if math.random() < 0.5 then
			any.tktSide = -any.tktSide
		end
	end
	local off = clamp((d - ring) / 0.4, -1, 1)
	local x, y = math.cos(a), math.sin(a)
	local k = sp * (if Tickets.horde(z) then RULES.zombiePace else RULES.pace)
	local inward = if off > 0 then off * sp else off * k
	local round = any.tktSide * k * (1 - math.abs(off) * 0.6)
	z.face = a
	return x * inward - y * round, y * inward + x * round
end

Tickets.RULES = RULES

function Tickets.of(m: Member): { used: number, held: number, rush: number }
	local d = deskOf(m)
	return { used = d.used, held = d.held, rush = d.rush }
end

return Tickets
