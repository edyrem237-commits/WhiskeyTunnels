--!nonstrict
-- The Cleric's and the Nun's magic (js/63-divine.js and js/63-smite.js in the web game): Heal, Melee Divinity, Divine
-- Barrier, the Nun's prayers, Divine Smite, Angel Summon and Void Circle. Numbers are `divine` in data/Numbers, written
-- by `patch-numbers`. Only for the server; `rules` is Game's hit and heal.
local Perks = require("./Perks")
local Field = require("./Field")
local Fort = require("./Fort")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

local D: any = (Numbers :: any).divine
local SP: { [string]: any } = D.spells
local PRAY: any = D.prayer
local HOLD: { [string]: boolean } = { divine_smite = true, void_circle = true }

local Paths = require("./Paths")
local Divine = {}
Divine.spells = SP
Divine.max = PRAY.max

-- A barrier piece is a fort the party walks through and the horde chews.
;((Numbers :: any).build :: any).barrier = { thickness = 0.5, blocksParty = false, stands = true, top = 1 }

local function say(run, m, text: string)
	table.insert(run.news, { "holy", m.id, text })
end

local function up(m): boolean
	return m.hp > 0 and not m.dead and (m.down or 0) <= 0
end

local function apart(a, b): number
	return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end

-- "cleric", "nun" or nil.
function Divine.rite(m): string?
	if Gear.classOf(m) ~= "cleric" then
		return nil
	end
	if m.subclass == "nun" then
		return "nun"
	elseif m.subclass == "darkpriest" then
		return nil
	end
	return "cleric"
end

-- Web riteOpen and spellKnown: a rite's own spells from their level; `heal` is both rites'.
function Divine.knows(m, id: string): boolean
	local s = SP[id]
	if not s then
		return false
	end
	if m.devSpells == true then
		return true
	end
	local rite = Divine.rite(m)
	return rite ~= nil and (s.rite == nil or s.rite == rite) and (m.level or 1) >= (s.level or 1)
end

-- The wheel's spells, in tier order. Prayers live in the book.
function Divine.wheel(m): { string }
	local out = {}
	for _, id in { "heal", "melee_divinity", "divine_barrier", "divine_smite", "angel_summon", "void_circle" } do
		if Divine.knows(m, id) then
			table.insert(out, id)
		end
	end
	return out
end

-- The mace or tome in hand (web focusDamage and focusHeal).
local function tiers(m): number
	local it = Gear.item(Gear.weaponOf(m))
	return math.max(0, ((it and (it :: any).tier) or 1) - 1)
end
local function damageMul(m): number
	return if Divine.rite(m) == "nun" then 1 + 0.1 * tiers(m) else 1
end
local function healMul(m): number
	return (1 + 0.05 * tiers(m)) * (if Divine.rite(m) == "nun" then D.clericalPower else 1)
end

local function cost(m, mana: number): number
	return mana * (m.stats.manaCost or 1)
end
local function pay(m, mana: number): boolean
	mana = cost(m, mana)
	return Perks.pay(m, mana)
end

local function cds(m)
	m.divCd = m.divCd or {}
	return m.divCd
end
function Divine.cooldown(m, id: string): number
	return cds(m)[id] or 0
end

---------- Heal ----------
function Divine.healReach(m): number
	return SP.heal.maxRange + (if m then Paths.add(m, "longerReach", "range") else 0)
end
function Divine.healRate(m): number
	return (SP.heal.healPerSecond + SP.heal.healGrowth * ((m.level or 1) - 1) + Paths.add(m, "strongerHeal", "heal")) * healMul(m)
end

-- dt seconds of Heal from m to p. False when it can't be.
-- Mana a second of Heal costs this caster (web healCost).
function Divine.healCost(m): number
	return cost(m, SP.heal.manaPerSecond - Paths.add(m, "lighterHeal", "mana"))
end
function Divine.healTick(run, rules, m, p, dt: number): boolean
	if not p or not up(p) or not up(m) or not Divine.knows(m, "heal") or apart(m, p) > Divine.healReach(m) then
		return false
	end
	if m.mana <= 0 or (p.hp >= p.maxHp and (p.infection or 0) <= 0) then
		return false
	end
	local want = cost(m, (SP.heal.manaPerSecond - Paths.add(m, "lighterHeal", "mana")) * dt) * Perks.triage(m, p)
	Perks.cast(m)
	local part = math.min(1, m.mana / math.max(1e-6, want))
	m.mana = math.max(0, m.mana - want * part)
	m.healing = { to = p, at = run.clock }
	m.healSum = (m.healSum or 0) + Divine.healRate(m) * dt * part
	if m.healSum >= 1 then
		local n = math.floor(m.healSum)
		m.healSum -= n
		rules.heal(run, m, p, n)
	end
	return true
end

---------- Melee Divinity ----------
function Divine.mul(m): number
	return if m.divinity and m.hp > 0 then 1 + SP.melee_divinity.damage + Paths.add(m, "sharperDivinity", "bonus") else 1
end
function Divine.setDivinity(run, m, on: boolean): boolean
	if (m.divinity == true) == on then
		return false
	end
	if on and (not Divine.knows(m, "melee_divinity") or not up(m)) then
		return false
	end
	if on and m.mana < cost(m, SP.melee_divinity.manaPerSecond) then
		say(run, m, "Not enough mana")
		return false
	end
	m.divinity = on
	say(run, m, SP.melee_divinity.name .. (if on then " on" else " off"))
	return true
end

---------- Divine Barrier ----------
local function barrierOf(run, m)
	for _, b in run.barriers do
		if b.by == m then
			return b
		end
	end
	return nil
end

local function barrierBlocked(run, m): string
	local S = SP.divine_barrier
	if barrierOf(run, m) then
		return "One barrier at a time"
	end
	local cd = Divine.cooldown(m, "divine_barrier")
	if cd > 0 then
		return `{S.name}: {math.ceil(cd)}s`
	end
	return if m.mana >= cost(m, S.mana) then "" else "Not enough mana"
end
Divine.barrierBlocked = barrierBlocked

local function barrierRoom(run, m, a, b): string
	local x, y = (a.x + b.x) / 2, (a.y + b.y) / 2
	local half = SP.divine_barrier.thickness / 2
	for _, p in { a, b, { x = x, y = y } } do
		if p.x < 0 or p.y < 0 or p.x >= Field.size or p.y >= Field.size or Field.solid(p.x, p.y) or Field.water(p.x, p.y) then
			return "No room there"
		end
		if math.abs(Field.elev(p.x, p.y) - Field.elev(a.x, a.y)) > 0.3 then
			return "No room there"
		end
	end
	if not Field.clear(m.x, m.y, x, y) then
		return "Out of sight"
	end
	for _, e in run.zombies do
		if e.hp > 0 then
			local dx, dy = b.x - a.x, b.y - a.y
			local t = math.clamp(((e.x - a.x) * dx + (e.y - a.y) * dy) / math.max(1e-6, dx * dx + dy * dy), 0, 1)
			if math.sqrt((e.x - a.x - dx * t) ^ 2 + (e.y - a.y - dy * t) ^ 2) < e.kind.size + half then
				return "An enemy is in the way"
			end
		end
	end
	return ""
end

local function raise(run, m, a, b): string
	local S = SP.divine_barrier
	local B = barrierOf(run, m)
	if B and (not B.open or #B.segs >= S.segments) then
		return "That is all of it"
	end
	local why = if not B then barrierBlocked(run, m) else ""
	if why == "" then
		why = barrierRoom(run, m, a, b)
	end
	if why ~= "" then
		return why
	end
	-- every piece is paid for
	if not pay(m, S.mana) then
		return "Not enough mana"
	end
	if not B then
		B = { by = m, segs = {}, left = S.duration + Paths.add(m, "lastingBarrier", "seconds"), open = true, at = a }
		table.insert(run.barriers, B)
		m.acted = true
	end
	local f = {
		kind = "barrier",
		mat = "wood",
		x = (a.x + b.x) / 2,
		y = (a.y + b.y) / 2,
		hp = S.health * (1 + Paths.add(m, "thickerBarrier", "health")),
		maxHp = S.health * (1 + Paths.add(m, "thickerBarrier", "health")),
		built = true,
		effort = 1,
		effortMax = 1,
		cd = 0,
		open = false,
		by = m,
		aim = math.atan2(b.y - a.y, b.x - a.x),
	}
	table.insert(Fort.pieces, f)
	table.insert(B.segs, f)
	B.at = b
	run.flow, run.flowRun = nil, nil
	table.insert(run.news, { "barrier", m.id, f.x, f.y })
	return ""
end

-- n pieces in a row, or as many as there is mana for, centred on (x, y), across the way m looks at it.
function Divine.raiseAcross(run, m, x: number, y: number, n: number): string
	local S = SP.divine_barrier
	n = math.max(1, math.min(n, math.floor(m.mana / cost(m, S.mana))))
	local a = math.atan2(y - m.y, x - m.x) + math.pi / 2
	local function at(k)
		return { x = x + math.cos(a) * (k - n / 2) * S.segment, y = y + math.sin(a) * (k - n / 2) * S.segment }
	end
	local why = ""
	for k = 0, n - 1 do
		why = raise(run, m, at(k), at(k + 1))
		if why ~= "" then
			break
		end
	end
	local B = barrierOf(run, m)
	if B then
		B.open = false
		return ""
	end
	return why
end

local function inRange(m, x: number, y: number, range: number)
	local d = math.sqrt((x - m.x) ^ 2 + (y - m.y) ^ 2)
	if d <= range then
		return x, y
	end
	return m.x + (x - m.x) / d * range, m.y + (y - m.y) / d * range
end

-- The barrier of someone painting: pieces follow the cursor, half a tile at a time. A plain click puts one across.
local function paint(run, m, held: boolean, x: number, y: number)
	local S = SP.divine_barrier
	local B = barrierOf(run, m)
	local P = m.barrierPen
	if not held then
		m.barrierPen = nil
		if B then
			B.open = false
		end
		if P and not B and not P.said then
			local why = Divine.raiseAcross(run, m, P.x, P.y, 1)
			if why ~= "" then
				say(run, m, why)
			end
		end
		return
	end
	local ax, ay = inRange(m, x, y, S.range)
	if not P then
		local why = barrierBlocked(run, m)
		m.barrierPen = { x = ax, y = ay, said = why ~= "" }
		if why ~= "" then
			say(run, m, why)
		end
		return
	end
	if P.said or (B and not B.open) then
		return
	end
	for _ = 1, S.segments do
		local cur = barrierOf(run, m)
		local from = if cur then cur.at else P
		local far = math.sqrt((ax - from.x) ^ 2 + (ay - from.y) ^ 2)
		if far < S.segment then
			return
		end
		local to = { x = from.x + (ax - from.x) / far * S.segment, y = from.y + (ay - from.y) / far * S.segment }
		local why = raise(run, m, from, to)
		if why == "Not enough mana" then
			P.said = true
			say(run, m, why)
		end
		if why ~= "" then
			return
		end
	end
end

local function endBarrier(run, i: number)
	local B = run.barriers[i]
	table.remove(run.barriers, i)
	for _, f in B.segs do
		Fort.remove(f)
	end
	run.flow, run.flowRun = nil, nil
	cds(B.by).divine_barrier = SP.divine_barrier.cooldown - Paths.add(B.by, "readyBarrier", "cooldown")
end

---------- prayers ----------
local function isPrayer(id: string): boolean
	return SP[id] ~= nil and SP[id].prayer == true
end
Divine.isPrayer = isPrayer

-- Put a prayer on a ribbon, or take it off again.
function Divine.queue(run, m, id: string): boolean
	m.prayers = m.prayers or {}
	local L = m.prayers
	if m.pray or not isPrayer(id) or not Divine.knows(m, id) then
		return false
	end
	local at = table.find(L, id)
	if at then
		table.remove(L, at)
	elseif #L < PRAY.max then
		table.insert(L, id)
	else
		say(run, m, `{PRAY.max} prayers at most`)
		return false
	end
	return true
end

function Divine.prayerTime(list, m): number
	if #list == 0 then
		return 0
	end
	local base = PRAY.restoreBase
	for _, id in list do
		if SP[id].buff then
			base = PRAY.buffBase
		end
	end
	if m then
		base -= if base == PRAY.buffBase then Paths.add(m, "quickGrace", "base") else Paths.add(m, "quickRestoration", "base") + Paths.add(m, "swiftRestoration", "base")
	end
	return math.min(PRAY.cap, base * 2 ^ (#list - 1))
end
function Divine.prayerMana(m, list): number
	local sum = 0
	for _, id in list do
		sum += cost(m, SP[id].mana)
	end
	return sum
end

function Divine.shieldHits(m): number
	local hits = 1
	for _, row in PRAY.shieldHits do
		if (m.level or 1) >= row[1] then
			hits = row[2]
		end
	end
	return hits + Paths.add(m, "strongerShield", "hits")
end

-- Begin what is on the ribbons. "" when they do, else why not.
function Divine.startPrayer(run, m): string
	local list = {}
	for _, id in m.prayers or {} do
		if Divine.knows(m, id) then
			table.insert(list, id)
		end
	end
	if m.pray then
		return "Already praying"
	end
	if not up(m) or (m.stun or 0) > 0 then
		return "Not now"
	end
	if #list == 0 then
		return "Choose prayers first"
	end
	if m.mana < Divine.prayerMana(m, list) then
		return "Not enough mana"
	end
	local r = 0
	for _, id in list do
		r = math.max(r, SP[id].radius)
	end
	m.swing:stop()
	m.blocking, m.sliding, m.sprinting = false, false, false
	m.pray = { list = list, t = 0, dur = Divine.prayerTime(list, m), x = m.x, y = m.y, r = r }
	return ""
end

function Divine.stopPrayer(run, m, why: string?): boolean
	if not m.pray then
		return false
	end
	m.pray = nil
	if why and why ~= "" then
		say(run, m, why)
	end
	return true
end

-- Max health, stamina and mana grow by a blessing's share of what they are without it.
local function grow(m, key: string, field: string, stored: string, share: number)
	local had = m[stored] or 0
	local plain = m[field] - had
	local part = m[key] / math.max(1, m[field])
	local add = math.floor(plain * share + 0.5)
	m[stored] = add
	m[field] = plain + add
	if key == "hp" then
		m.hp = if m.hp > 0 then math.max(1, part * m.maxHp) else m.hp
	else
		m[key] = math.min(m[key], m[field])
	end
end
local STATS = {
	maxHealth = { "hp", "maxHp", "prayHp" },
	maxStamina = { "stamina", "maxStamina", "prayStamina" },
	maxMana = { "mana", "maxMana", "prayMana" },
}

local function blessed(m, k: string)
	return m.buffs and m.buffs[k]
end

local function answer(run, rules, m, p, id: string)
	local s = SP[id]
	local more = Paths.add(m, "fullerRestoration", "share")
	if s.restores == "health" then
		if p.hp < p.maxHp or (p.infection or 0) > 0 then
			rules.heal(run, m, p, math.floor(p.maxHp * (s.share + more) + 0.5))
		end
	elseif s.restores == "mana" then
		-- never their own, or they could pray mana back for ever
		if p ~= m and p.maxMana > 0 then
			p.mana = math.min(p.maxMana, p.mana + p.maxMana * (s.share + more))
		end
	elseif s.restores == "stamina" then
		p.stamina = math.min(p.maxStamina, p.stamina + p.maxStamina * (s.share + more))
	else
		-- praying again starts the time over; the same blessing twice is still one
		p.buffs = p.buffs or {}
		p.buffs[s.buff] = {
			v = if s.buff == "divineShield" then Divine.shieldHits(m) else 1 + s.bonus,
			t = s.duration + Paths.add(m, "lastingGrace", "seconds"),
		}
		local st = STATS[s.buff]
		if st then
			grow(p, st[1], st[2], st[3], s.bonus)
		end
	end
	m.acted = true
end

local function finish(run, rules, m)
	local P = m.pray
	m.pray = nil
	if not pay(m, Divine.prayerMana(m, P.list) / (m.stats.manaCost or 1)) then
		say(run, m, "Not enough mana")
		return
	end
	for _, p in run.members do
		if up(p) and apart(p, P) <= P.r then
			for _, id in P.list do
				answer(run, rules, m, p, id)
			end
		end
	end
	m.prayers = {}
	table.insert(run.news, { "prayed", P.x, P.y, P.r, m.id })
end

function Divine.staminaGain(m): number
	local b = blessed(m, "staminaGain")
	return if b then b.v else 1
end

local function tickBlessings(m, dt: number)
	if not m.buffs then
		return
	end
	for k, b in m.buffs do
		b.t -= dt
		if b.t <= 0 then
			m.buffs[k] = nil
			local st = STATS[k]
			if st then
				grow(m, st[1], st[2], st[3], 0)
			end
		end
	end
end

-- Someone went down: no blessing, prayer or charge outlasts that.
function Divine.fell(m)
	m.pray, m.cast, m.voidDash, m.divinity = nil, nil, nil, false
	if m.buffs then
		for k in m.buffs do
			local st = STATS[k]
			if st then
				grow(m, st[1], st[2], st[3], 0)
			end
		end
		m.buffs = {}
	end
end

-- A level or a fresh body rebuilds the maximums from scratch.
function Divine.regrow(m)
	m.prayHp, m.prayStamina, m.prayMana = nil, nil, nil
	for k in m.buffs or {} do
		local st = STATS[k]
		local s
		for _, spec in SP do
			if spec.buff == k then
				s = spec
			end
		end
		if st and s then
			grow(m, st[1], st[2], st[3], s.bonus)
		end
	end
end

-- An enemy's hit on p: true when it never lands (the dash, or a Divine Shield). Any other ends a prayer or a wind-up.
function Divine.blocks(run, p): boolean
	if p.voidDash then
		return true
	end
	local b = blessed(p, "divineShield")
	if b then
		b.v -= 1
		if b.v <= 0 then
			p.buffs.divineShield = nil
		end
		table.insert(run.news, { "shielded", p.id })
		return true
	end
	Divine.stopPrayer(run, p, "Prayer broken")
	if p.cast and p.cast.id == "void_circle" then
		p.cast = nil
		say(run, p, "Interrupted")
	end
	return false
end

---------- Divine Smite, Angel Summon, Void Circle ----------
local function blockedBy(m, id: string): string
	if m.pray then
		return "Praying"
	end
	local cd = Divine.cooldown(m, id)
	if cd > 0 then
		return `{SP[id].name}: {math.ceil(cd)}s`
	end
	return if m.mana >= cost(m, SP[id].mana) then "" else "Not enough mana"
end
Divine.blocked = blockedBy

-- Pay and start the cooldown, at the moment the spell takes effect.
local function offensePay(m, id: string): boolean
	local s = SP[id]
	if not pay(m, s.mana) then
		return false
	end
	if s.cooldown then
		cds(m)[id] = s.cooldown
	end
	m.acted = true
	return true
end

function Divine.smiteStrike(run, rules, m, x: number, y: number)
	local s = SP.divine_smite
	local cx, cy = inRange(m, x, y, s.range)
	if not offensePay(m, "divine_smite") then
		return
	end
	local at = { x = cx, y = cy }
	for _, e in table.clone(run.zombies) do
		if e.hp > 0 and apart(e, at) <= s.radius + e.kind.size and Field.clear(cx, cy, e.x, e.y) then
			rules.hit(run, m, e, s.damage * damageMul(m), 1.5, at, "blow")
		end
	end
	table.insert(run.news, { "smite", cx, cy, s.radius, m.level })
end

function Divine.summonAngel(run, m, x: number, y: number): boolean
	local s = SP.angel_summon
	local a = math.atan2(y - m.y, x - m.x)
	if not offensePay(m, "angel_summon") then
		return false
	end
	m.face = a
	table.insert(run.angels, { x = m.x, y = m.y, dx = math.cos(a), dy = math.sin(a), left = s.distance, by = m })
	table.insert(run.news, { "angel", m.x, m.y, math.cos(a), math.sin(a) })
	return true
end

local function sweep(run, rules, A)
	local s = SP.angel_summon
	for _, e in table.clone(run.zombies) do
		local dx, dy = e.x - A.x, e.y - A.y
		local far = math.sqrt(dx * dx + dy * dy)
		-- everything in front of it and beside it, once
		if e.hp > 0 and far <= s.reach + e.kind.size and dx * A.dx + dy * A.dy >= -0.3 and Field.clear(A.x, A.y, e.x, e.y) then
			rules.hit(run, A.by, e, s.damage * damageMul(A.by), s.push, { x = e.x - A.dx, y = e.y - A.dy }, "blow")
		end
	end
	table.insert(run.news, { "sweep", A.x, A.y, A.dx, A.dy })
end

local function step(body, dx: number, dy: number): boolean
	local x, y = body.x, body.y
	Field.moveBody(body, dx, dy)
	return (body.x - x) ^ 2 + (body.y - y) ^ 2 > (dx * dx + dy * dy) * 0.25
end

-- A companion's rule: the whole way is open, and it is worth it.
function Divine.voidWorth(run, m, a: number): boolean
	local s = SP.void_circle
	local x, y = m.x, m.y
	local hit, seen = 0, {}
	for i = 1, math.floor(s.distance / 0.25) do
		x, y = m.x + math.cos(a) * i * 0.25, m.y + math.sin(a) * i * 0.25
		if x < 1 or y < 1 or x >= Field.size - 1 or y >= Field.size - 1 or Field.solid(x, y) then
			return false
		end
		for _, e in run.zombies do
			if not seen[e] and e.hp > 0 and (e.x - x) ^ 2 + (e.y - y) ^ 2 <= (s.width + e.kind.size) ^ 2 then
				seen[e] = true
				hit += if e.boss then 3 else 1
			end
		end
	end
	return hit >= 3
end

function Divine.startDash(run, m, x: number, y: number)
	local s = SP.void_circle
	local a = math.atan2(y - m.y, x - m.x)
	if not offensePay(m, "void_circle") then
		return
	end
	m.face = a
	m.swing:stop()
	m.blocking, m.sliding, m.sprinting = false, false, false
	m.voidDash = { left = s.distance, dx = math.cos(a), dy = math.sin(a), hit = {} }
	table.insert(run.news, { "voidDash", m.id, m.x, m.y, math.cos(a), math.sin(a) })
end

-- Bosses take the number; anything else that walks into it is gone. A keg goes with it, unlit.
local function touch(run, rules, m, e)
	local from = { x = m.x, y = m.y, heavy = true }
	if e.boss then
		rules.hit(run, m, e, SP.void_circle.bossDamage, 1, from, "blow")
		return
	end
	e.kegBlown = true
	rules.hit(run, m, e, e.maxHp * 50, 2, from, "blow")
end

local function tickDash(run, rules, m, dt: number)
	local s = SP.void_circle
	local dash = m.voidDash
	local go = math.min(dash.left, s.speed * dt)
	while go > 1e-6 do
		local by = math.min(0.1, go)
		if not step(m, dash.dx * by, dash.dy * by) then
			dash.left = 0
			break
		end
		go -= by
		dash.left -= by
		for _, e in table.clone(run.zombies) do
			if e.hp > 0 and not dash.hit[e] and apart(e, m) <= s.width + e.kind.size then
				dash.hit[e] = true
				touch(run, rules, m, e)
			end
		end
	end
	if dash.left <= 1e-6 then
		m.voidDash = nil
	end
end

local function tickCharge(run, rules, m, dt: number)
	local C = m.cast
	-- a swing, a guard, a stun or going down ends it
	if m.swing.n > 0 or m.blocking or (m.stun or 0) > 0 or not up(m) then
		m.cast = nil
		say(run, m, "Interrupted")
		return
	end
	local s = SP[C.id]
	if C.ai then
		if not C.foe or C.foe.hp <= 0 then
			m.cast = nil
			return
		end
		C.x, C.y = C.foe.x, C.foe.y
	end
	C.t += dt
	m.face = math.atan2(C.y - m.y, C.x - m.x)
	if C.id == "divine_smite" and C.t >= s.charge then
		m.cast = nil
		Divine.smiteStrike(run, rules, m, C.x, C.y)
	elseif C.ai and C.id == "void_circle" and C.t >= s.charge then
		m.cast = nil
		if Divine.voidWorth(run, m, m.face) then
			Divine.startDash(run, m, C.x, C.y)
		end
	end
end

function Divine.charge(m, id: string, foe)
	m.cast = { id = id, t = 0, x = foe.x, y = foe.y, foe = foe, ai = true }
end

---------- the button ----------
-- What the player does with the spell in hand: `held` is the button, (x, y) where they point, `who` whom they are over.
function Divine.cast(run, rules, m, id: string, held: boolean, x: number, y: number, who)
	if not Divine.knows(m, id) or not up(m) then
		return
	end
	if id == "heal" then
		m.healOn = if held then who else nil
	elseif id == "melee_divinity" then
		if held and not m.castLatch then
			m.castLatch = true
			Divine.setDivinity(run, m, not m.divinity)
		elseif not held then
			m.castLatch = false
		end
	elseif id == "divine_barrier" then
		paint(run, m, held, x, y)
	elseif id == "angel_summon" or HOLD[id] then
		local C = m.cast
		if not held then
			m.castLatch = false
			if C then
				m.cast = nil
				-- let go: a Void Circle that is wound up goes, anything else is called off
				if C.id == "void_circle" and C.t >= SP.void_circle.charge then
					Divine.startDash(run, m, x, y)
				end
			end
			return
		end
		if C then
			C.x, C.y = x, y
			return
		end
		if m.castLatch or m.voidDash then
			return
		end
		m.castLatch = true -- one cast a press
		local why = blockedBy(m, id)
		if why ~= "" then
			say(run, m, why)
			return
		end
		if id == "angel_summon" then
			Divine.summonAngel(run, m, x, y)
		else
			m.cast = { id = id, t = 0, x = x, y = y }
		end
	end
end

-- Another spell in hand, or a menu over the game.
function Divine.cancel(run, m)
	m.healOn, m.cast, m.castLatch = nil, nil, false
	if m.barrierPen then
		m.barrierPen = nil
		local B = barrierOf(run, m)
		if B then
			B.open = false
		end
	end
end

-- The Q key: a Cleric's Melee Divinity. A Nun stops a prayer (their book is on their screen).
function Divine.key(run, m): boolean
	local rite = Divine.rite(m)
	if rite == "nun" then
		return Divine.stopPrayer(run, m, "Prayer stopped")
	elseif rite == "cleric" then
		return Divine.setDivinity(run, m, not m.divinity)
	end
	return false
end

---------- every frame ----------
function Divine.tickMember(run, rules, m, dt: number)
	tickBlessings(m, dt)
	if not Divine.rite(m) and not m.divCd then
		return
	end
	local c = cds(m)
	local rate = 1 + math.clamp(m.stats.spellQuick or 0, 0, D.maxRechargeBonus)
	for id, left in c do
		c[id] = if left > dt * rate then left - dt * rate else nil
	end
	if not up(m) then
		return
	end
	-- A companion's mana comes back in Companion.tick; a player who picked this class on the menu has no mind.
	local regen = Numbers.companions.magic.regen * Perks.regen(m)
	if not m.mind then
		m.mana = math.min(m.maxMana, m.mana + regen * dt)
	end
	if m.healOn and not Divine.healTick(run, rules, m, m.healOn, dt) and (not up(m.healOn) or m.mana <= 0) then
		m.healOn = nil
	end
	if m.divinity then
		local drain = cost(m, SP.melee_divinity.manaPerSecond - Paths.add(m, "steadyDivinity", "drain"))
		-- mana still comes back while it burns, but never faster than it goes
		local over = math.max(0, regen - drain * SP.melee_divinity.regenShare)
		m.mana = math.max(0, m.mana - (drain + over) * dt)
		if m.mana <= 0 then
			Divine.setDivinity(run, m, false)
		end
	end
	local P = m.pray
	if P then
		-- a step too far from where they knelt, a swing or a guard ends it
		if apart(m, P) > PRAY.slack or m.swing.n > 0 or m.blocking or (m.stun or 0) > 0 then
			Divine.stopPrayer(run, m, "Prayer stopped")
		else
			P.t += dt
			if P.t >= P.dur then
				finish(run, rules, m)
			end
		end
	end
	if m.voidDash then
		tickDash(run, rules, m, dt)
	elseif m.cast then
		tickCharge(run, rules, m, dt)
	end
end

-- Once a frame, whoever raised them and wherever they are.
function Divine.tickRun(run, rules, dt: number)
	for i = #run.barriers, 1, -1 do
		local B = run.barriers[i]
		B.left -= dt
		local standing = false
		for _, f in B.segs do
			standing = standing or table.find(Fort.pieces, f) ~= nil
		end
		if B.left <= 0 or not standing then
			endBarrier(run, i)
		end
	end
	local s = SP.angel_summon
	for i = #run.angels, 1, -1 do
		local A = run.angels[i]
		if A.left > 0 then
			local by = math.min(A.left, s.speed * dt)
			local x, y = A.x + A.dx * by, A.y + A.dy * by
			-- a wall ends its walk, and it sweeps from where it stands
			if Field.solid(x, y) then
				A.left = 0
			else
				A.x, A.y = x, y
				A.left -= by
			end
			if A.left <= 0 then
				sweep(run, rules, A)
				table.remove(run.angels, i)
			end
		else
			sweep(run, rules, A)
			table.remove(run.angels, i)
		end
	end
end

return Divine
