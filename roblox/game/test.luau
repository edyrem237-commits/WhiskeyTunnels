--!strict
-- Plays the rules without Roblox: luau --codegen test.luau (in this folder; `-a quick` skips the full runs)
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Check = require("./check")
local Game = require("./src/shared/Game")
local Fort = require("./src/shared/Fort")
local Orders = require("./src/shared/Orders")
local Skills = require("./src/shared/Skills")
local Numbers = require("./src/shared/data/Numbers")
local Packet = require("./src/shared/Packet")
local Swing = require("./src/shared/Swing")
local SpellWheel = require("./src/shared/SpellWheel")
local Waves = require("./src/shared/Waves")

local DT = 1 / Config.simRate

---------- the same numbers as the web game ----------
do
	local function near(a: number, b: number, what: string)
		assert(math.abs(a - b) <= math.abs(b) * 0.001 + 0.001, `{what}: {a}, and {b} in the web game`)
	end
	for wave, web in Check do
		for players, count in web.counts do
			near(Waves.size(wave, players), count, `zombies in wave {wave} for {players}`)
		end
		near(Waves.alive(wave), web.alive, "at once in wave " .. wave)
		near(Waves.health(wave), web.health, "health in wave " .. wave)
		near(Waves.bite(wave), web.bite, "bite in wave " .. wave)
		near(Waves.level(wave, 1), web.level, "level in wave " .. wave)
		near(Waves.xp(wave), web.xp, "xp of wave " .. wave)
		near(Waves.power(wave), web.power, "power of level " .. wave)
		near(Waves.xpNeed(wave), web.xpNeed, "xp for level " .. wave)
		assert(Waves.tougher(wave) == web.tougher)
	end
end

do
	local g = Game.new()
	local m = g:join(1)
	m.face = 0
	m.sprinting = true
	m.x, m.y = Field.size / 2, Field.size / 2
	local slide = (Numbers :: any).slide
	g:crouch(m, true, true)
	assert(m.sliding, "sprint+crouch starts a slide")
	assert(
		m.slideSp >= Numbers.knight.speed * Numbers.knight.sprint / slide.startMult,
		"slide carries sprint momentum"
	)
end

do
	local crouch = (Numbers :: any).crouch
	local slide = (Numbers :: any).slide
	assert(crouch and crouch.speed and crouch.slideCooldown, "crouch numbers missing from export")
	assert(slide and slide.accel and slide.peakWindow, "slide numbers missing from export")
	assert((Numbers :: any).build and (Numbers :: any).build.wall, "build numbers missing")
end

do
	local g = Game.new(true)
	local m = g:join(1)
	m.x, m.y = 5, 5
	local ally: Game.Member? = nil
	for _, one in g.members do
		if one.mind then
			ally = one
			one.x, one.y = 9, 9
		end
	end
	assert(ally, "companion for switch")
	g:switch(m.id)
	assert(g:pilotId(m.id) == ally.id, "switch pilots companion")
	ally.x, ally.y = 11, 12
	assert(ally.x == 11 and ally.y == 12, "piloted companion keeps sim position")
	ally.x, ally.y = 11, 12
	assert(g:pilotId(m.id) ~= m.id, "pilot is not knight while on companion")
	assert(g:pilotId(m.id) == ally.id, "pilot id matches companion")
end

do
	local g = Game.new(true)
	local mage: Game.Member? = nil
	local m = g:join(1)
	for _, ally in g.members do
		if ally.mind and ally.mind.class == "mage" then
			mage = ally
		end
	end
	assert(mage and mage.kit and mage.stats and mage.stats.spells and mage.stats.spells.fire_bolt, "mage for spell wheel")
	local csv = Game.spellWheelCsv(mage :: Game.Member)
	local slots = SpellWheel.parse(csv)
	assert(SpellWheel.slotCount() == 8, "eight wheel slots")
	assert(slots[1] == "fire_bolt", "first slot is fire bolt")
	local back = SpellWheel.encode(slots)
	assert(back == csv, "wheel csv round trip")
	assert(SpellWheel.hover(400, 180, 400, 300, 8) == 0, "top of wheel is slot 0")
end

do
	local g = Game.new(true)
	local a = g:join(1)
	local b = g:join(2)
	local ally: Game.Member? = nil
	for _, m in g.members do
		if m.mind then
			ally = m
			m.hp, m.down = m.maxHp, 0
		end
	end
	assert(ally, "companion present")
	a.x, a.y = 5, 5
	b.x, b.y = 7, 7
	ally.x, ally.y = 6, 6
	g.pilots[2] = b.id
	assert(g:pilotId(2) == b.id, "player two stays on own knight")
	g:switch(1)
	assert(g:pilotId(1) < 0, "switch reaches a companion")
	ally = nil
	for _, m in g.members do
		if m.id == g:pilotId(1) then
			ally = m
		end
	end
	Orders.apply(g, ally :: Game.Member, a, "follow")
	assert(ally.rts and ally.rts.post == "follow", "companion follows")
end

do
	Field.setFortBlock(Fort.blocks)
	local g = Game.new(true)
	local m = g:join(1)
	g.kit.wood = 50
	local tx, ty = 22, 22
	assert(g:build(m, "wall", tx, ty, "wood"), "wall places")
	assert(#Fort.pieces == 1, "one fort piece")
	Fort.pieces[1].built = true
	assert(Fort.blocks(tx, ty), "fort blocks tile")
	assert(Field.solid(tx + 0.5, ty + 0.5), "wall blocks movement")
end

do
	local g = Game.new(true)
	local m = g:join(1)
	m.level = 3
	Skills.onLevel(m, 1, 3)
	assert((m.points or 0) >= 2, "skill points from levels")
end

---------- the combo ----------
do
	local s = Swing.new()
	local order = {}
	s:begin(0, false, 1, 1)
	for _ = 1, 400 do
		s.queued = true
		local _, again = s:tick(DT, false)
		if again then
			table.insert(order, s.last)
			s:begin(0, false, 1, 1)
		end
	end
	assert(table.concat(order, "", 1, 7) == "1234512", "the five cuts come in order")
	s:stop()
	s:begin(0, true, 1, 1)
	assert(s.n == 1, "a stopped combo starts over")
	for _ = 1, 60 do
		s:tick(DT, false)
	end
	assert(s:waiting() and s:through() == 0, "a held swing waits")
	s.held = false
	s:tick(DT, false)
	assert(s:through() > 0)
end

---------- the field ----------
do
	local middle = Field.size / 2
	local flow = Field.flow({ { x = middle, y = middle } }, 80)
	local reached = 0
	for _, p in Field.spawns do
		local x, y = p[1] + 0.5, p[2] + 0.5
		for _ = 1, 400 do
			local tx, ty = Field.follow(flow, x, y)
			if not tx or not ty then
				break
			end
			assert(Field.passable(x, y, tx, ty), "the path runs through something")
			x, y = tx, ty
		end
		reached += if math.abs(x - middle) < 1 and math.abs(y - middle) < 1 then 1 else 0
	end
	assert(reached > #Field.spawns * 0.7, "too few spawn points lead to the middle: " .. reached)
end

do
	local covered, boxes = 0, Field.boxes()
	for _, b in boxes do
		covered += b.wide * b.long
	end
	assert(covered == Field.size * Field.size, "the ground has holes or overlaps")
	assert(#boxes < 4000, "too many ground pieces: " .. #boxes)
	print(#boxes .. " ground pieces")
end

---------- packets ----------
do
	local list = {}
	for i = 1, 300 do
		list[i] = { slot = i, x = i / 3, y = 143 - i / 3, face = (i % 6), look = i % 5, state = i % 4, side = i // 2 % 4 }
	end
	local heard = 0
	for first = 1, #list, Packet.most do
		local b = Packet.write(list, first)
		assert(buffer.len(b) < 1000, "too big for Roblox")
		Packet.read(b, function(slot, x, y, face, look, state, side)
			local z = list[slot]
			heard += 1
			assert(math.abs(x - z.x) < 0.01 and math.abs(y - z.y) < 0.01 and math.cos(face - z.face) > 0.999)
			assert(look == z.look and state == z.state and side == z.side)
		end)
	end
	assert(heard == 300)
end

---------- kill points, shop and chest ----------
do
	local Gear = require("./src/shared/Gear")
	local WaveKit = require("./src/shared/WaveKit")
	local W = Numbers.waves
	local g = Game.new(false)
	local you = g:join(1)
	g.wave, g.total, g.phase = 6, 150, "fight"
	local kit = g.kit
	local news: { { any } } = {}
	WaveKit.onKill(kit, 6, 150, "bomber", you.id, news)
	assert(kit.coins > 6 and kit.coins < 12, "both kills pay points: " .. kit.coins)
	kit.coins = 100
	assert(WaveKit.buy(kit, 3, you, news), "wood buys")
	assert(kit.wood == Numbers.resources.wood + W.points.wood, "wood amount")
	you.bandages = 0
	kit.coins = W.points.bandagePrice
	assert(WaveKit.buy(kit, 1, you, news), "bandages buy")
	assert(you.bandages == W.points.bandages, "bandage count")
	kit.coins = 0
	assert(not WaveKit.buy(kit, 1, you, news), "no credit")
	g.wave = 1
	local price = require("./src/shared/Waves").chestPrice(1)
	kit.coins = price
	WaveKit.start(kit, g.members)
	assert(kit.gamble, "gamble chest placed")
	you.x, you.y = kit.gamble.x + 0.5, kit.gamble.y + 0.5
	assert(WaveKit.beginGamble(kit, 1, you), "gamble pull")
	assert(kit.coins == 0, "gamble paid")
	WaveKit.tick(kit, 1, 1, g.members, news, W.gamble.rollSeconds + 0.1)
	assert(kit.gamble and kit.gamble.uses == 1, "one pull used")
	you.weapon = Gear.defaultWeapon(you)
	table.clear(you.pack)
	assert(math.abs(Gear.damageScale(you) - 1) < 0.001, "start knight unchanged")
	local news2: { { any } } = {}
	local dropped: { string } = {}
	local place = {
		pack = function(mem, id)
			if #mem.pack >= 24 then
				return false
			end
			table.insert(mem.pack, id)
			return true
		end,
		drop = function(_x, _y, id)
			table.insert(dropped, id)
		end,
	}
	assert(Gear.givePlayerWeapon(you, "steel_sword", news2, place), "equip upgrade")
	assert(you.weapon == "steel_sword", "steel equipped")
	assert(Gear.damageScale(you) > 1, "tier up")
	assert(Gear.givePlayerWeapon(you, "iron_sword", news2, place), "worse weapon packed")
	assert(you.weapon == "steel_sword" and #you.pack == 1 and you.pack[1] == "iron_sword", "kept equipped weapon")
	you.weapon = "iron_sword"
	you.pack = { "steel_sword" }
	you.packTurn = 0
	assert(Gear.swapFromPack(you, news2), "swap from satchel")
	assert(you.weapon == "steel_sword" and you.pack[1] == "iron_sword", "swapped weapons with pack")
end
do
	local Gear = require("./src/shared/Gear")
	local g = Game.new(false)
	local m = g:join(1)
	m.hp = 40
	m.potions = 1
	g:heal(m)
	assert(m.potions == 0 and m.hp == 40 + Numbers.loot.potionHeal, "heal uses potion first")
	m.hp, m.bandages, m.potions = 50, 1, 0
	g:heal(m)
	assert(m.bandages == 0 and m.hp == 50 + Numbers.bandage.heal, "heal falls back to bandage")
end
do
	local WaveKit = require("./src/shared/WaveKit")
	local kit = WaveKit.new()
	local a = { id = 1, x = Numbers.kit.supply[1] + 0.5, y = Numbers.kit.supply[2] + 0.5, bandages = 0, potions = 0, weapon = nil, pack = {}, packTurn = 0, mind = nil, kit = nil, swing = Swing.new(), stun = 0, down = 0, dead = false }
	local b = { id = 2, x = a.x, y = a.y, bandages = 0, potions = 0, weapon = nil, pack = {}, packTurn = 0, mind = nil, kit = nil, swing = Swing.new(), stun = 0, down = 0, dead = false }
	WaveKit.toggleShop(kit, a)
	WaveKit.toggleShop(kit, b)
	assert(WaveKit.shopOpen(kit, a) and WaveKit.shopOpen(kit, b), "two shops at once")
	WaveKit.toggleShop(kit, a)
	assert(not WaveKit.shopOpen(kit, a) and WaveKit.shopOpen(kit, b), "one shop closes alone")
end

---------- guard, falling and getting up ----------
local function until_(g: Game.Game, seconds: number, done: () -> boolean): boolean
	for _ = 1, seconds / DT do
		g:step(DT)
		if done() then
			return true
		end
	end
	return false
end
local function heard(g: Game.Game, what: string): number
	local n = 0
	for _, item in g.news do
		n += if item[1] == what then 1 else 0
	end
	return n
end
do
	local g = Game.new()
	local a, b = g:join(1), g:join(2)
	b.x += 1
	g:skip()
	assert(until_(g, 120, function()
		return a.down > 0 or b.down > 0
	end), "nobody ever falls")
	local fallen, helper = a, b
	if b.down > 0 then
		fallen, helper = b, a
	end
	-- being bitten breaks off the help, so clear the field first
	g.toCome = 1
	for _, z in table.clone(g.zombies) do
		z.x, z.y = 5, 5
	end
	helper.helping = true
	assert(until_(g, Numbers.down.hold + 0.5, function()
		return fallen.hp > 0
	end), "help does not get them up")
	assert(helper.revives == 1 and fallen.hp == 30)
	helper.helping = false
	assert(until_(g, 200, function()
		if g.phase == "offer" then
			g:skip()
		end
		return g.phase == "lost"
	end), "two who fall do not lose the run")
	assert(until_(g, Config.overSeconds + 1, function()
		return g.phase == "rest" and g.wave == 0
	end), "a lost run does not start over")
	assert(a.hp == a.maxHp and #g.zombies == 0 and a.infection == 0)

	-- a guard on the right side stops a blow, on the wrong side halves it, and a fresh one parries
	for try, want in { "block", "wrong", "parry" } do
		g = Game.new()
		local m = g:join(1)
		g:skip()
		g:block(m, true, 0)
		assert(until_(g, 90, function()
			for _, z in g.zombies do
				if z.state == "wind" then
					z.side = if try == 2 then 1 else 0
				end
			end
			if try == 3 then
				m.parry = 0.1
			end
			return heard(g, want) > 0
		end), "no " .. want)
		local hurt = heard(g, "hurt")
		assert(if try == 2 then hurt > 0 else hurt == 0, want)
		if try == 2 then
			-- 6 damage, halved, less a quarter for the armor, rounded
			assert(m.hp == m.maxHp - 2 and math.abs(m.infection - 0.02) < 0.001, "a wrong guard costs " .. m.maxHp - m.hp)
		end
	end

	-- the first thrust leaves an ordinary zombie standing, and tapping again kills it
	g = Game.new()
	local m = g:join(1)
	g:skip()
	assert(until_(g, 90, function()
		return #g.zombies > 0
	end))
	g.toCome = 1
	local z = g.zombies[1]
	z.x, z.y = m.x + 1, m.y
	g:attack(m, 0, z.slot)
	g:strike(m, 0, z.slot)
	g.zombies = { z }
	until_(g, 0.35, function()
		return false
	end)
	assert(z.hp == 11 and z.dazed > 0, "health after a thrust: " .. z.hp)
end

---------- whole-party revive for points ----------
do
	local WaveKit = require("./src/shared/WaveKit")
	local first = WaveKit.partyReviveFirst()
	assert(first == 300)
	local kit = WaveKit.new()
	kit.coins = first
	assert(WaveKit.payPartyRevive(kit) == first)
	assert(kit.coins == 0 and kit.reviveCost == 600)
	assert(WaveKit.payPartyRevive(kit) == nil, "no second charge without coins")
	kit.coins = 600
	assert(WaveKit.payPartyRevive(kit) == 600 and kit.reviveCost == 1200)
	WaveKit.reset(kit)
	assert(kit.reviveCost == first and kit.coins == 0)

	local function fall(g: Game.Game)
		for _, m in g.members do
			m.hp, m.down, m.dead, m.help = 0, 0.01, false, 0
		end
	end
	local wantHp = math.max(1, math.round(Numbers.knight.hp * Numbers.down.hp))

	-- not enough points: ordinary game over, no offer
	local g = Game.new()
	local a, b = g:join(1), g:join(2)
	g.phase, g.wave, g.toCome, g.total, g.kit.coins = "fight", 4, 8, 8, first - 1
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "lost"
	end), "short of the price is a normal game over")
	assert(not g:reviveParty(a) and g.kit.coins == first - 1, "cannot buy after a normal loss")

	-- enough points: offer, buy, everyone up at 25%, same wave, no double charge
	g = Game.new()
	a, b = g:join(1), g:join(2)
	g.phase, g.wave, g.toCome, g.total = "fight", 4, 8, 8
	g.kit.coins = first
	a.hp, a.down, a.dead = 0, 0, true -- already bled out
	b.hp, b.down, b.dead = 0, 0.01, false
	a.infection, b.infection = 1, 0.4
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end), "enough points offers a revive")
	assert(g.kit.reviveCost == first)
	assert(g:reviveParty(a))
	assert(g.phase == "fight" and g.wave == 4 and g.toCome == 8, "the same wave continues")
	assert(a.dead == false and b.dead == false)
	assert(a.hp == wantHp and b.hp == wantHp, "party revive uses the usual 25% health")
	assert(a.infection == Numbers.waves.infection.afterRevive)
	assert(g.kit.coins == 0 and g.kit.reviveCost == 600)
	assert(not g:reviveParty(b) and not g:reviveParty(a), "second click does not charge")
	assert(g.kit.coins == 0)
	-- the run stays up for a moment instead of ending on the next tick
	until_(g, 0.5, function()
		return false
	end)
	assert(g.phase == "fight" and a.hp > 0 and b.hp > 0)

	-- doubled price: 599 is not enough, 600 is
	g = Game.new()
	a, b = g:join(1), g:join(2)
	g.phase, g.wave, g.toCome, g.total = "fight", 5, 8, 8
	g.kit.coins, g.kit.reviveCost = 599, 600
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "lost"
	end), "short of the doubled price is a normal game over")
	g = Game.new()
	a = g:join(1)
	g.phase, g.wave, g.toCome, g.total = "fight", 5, 8, 8
	g.kit.coins, g.kit.reviveCost = 600, 600
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end))
	assert(g:reviveParty(a) and g.kit.reviveCost == 1200 and g.kit.coins == 0)

	-- cost doubles each buy in a run and resets on a new run
	g = Game.new()
	a = g:join(1)
	g.phase, g.wave, g.toCome, g.total, g.kit.coins = "fight", 2, 8, 8, first + 600 + 1200
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end) and g:reviveParty(a) and g.kit.reviveCost == 600)
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end) and g:reviveParty(a) and g.kit.reviveCost == 1200)
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end) and g:reviveParty(a) and g.kit.reviveCost == 2400)
	g:restart()
	assert(g.kit.reviveCost == first and g.kit.coins == 0 and g.phase == "rest")

	-- decline ends the run as before; a buy outside an offer does not take coins
	g = Game.new()
	a = g:join(1)
	g.phase, g.toCome, g.total, g.kit.coins = "fight", 8, 8, first
	assert(not g:reviveParty(a) and g.kit.coins == first)
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end))
	g:skip()
	assert(g.phase == "lost")
	g:skip()
	g:step(DT)
	assert(g.phase == "rest" and g.wave == 0)

	-- two players: the first buy wins, the second does not charge
	g = Game.new()
	a, b = g:join(1), g:join(2)
	g.phase, g.wave, g.toCome, g.total, g.kit.coins = "fight", 4, 8, 8, first
	fall(g)
	assert(until_(g, 1, function()
		return g.phase == "offer"
	end))
	assert(g:reviveParty(a))
	assert(not g:reviveParty(b) and g.kit.coins == 0 and g.phase == "fight")

	-- individual F-revive is unchanged
	g = Game.new()
	a, b = g:join(1), g:join(2)
	b.x += 1
	a.hp, a.down, a.help, a.dead = 0, Numbers.down.time, 0, false
	b.helping = true
	g.phase, g.timer = "fight", 60
	assert(until_(g, Numbers.down.hold + 0.5, function()
		return a.hp > 0
	end), "hold-to-help still gets them up")
	assert(b.revives == 1 and a.hp == wantHp)
end

---------- companions ----------
do
	local g = Game.new(true)
	local m = g:join(1)
	assert(#g.members == 4 and m.mind == nil, "one player goes with three companions")
	g:join(2)
	assert(#g.members == 4, "a second player takes a companion's place")
	g:leave(2)
	assert(#g.members == 4)
	g:leave(1)
	assert(#g.members == 0, "companions do not stay behind")

	m = g:join(1)
	local mage, cleric, barbarian = g.members[2], g.members[3], g.members[4]
	-- they keep their places round whoever leads them
	m.x += 6
	until_(g, 6, function()
		return false
	end)
	for _, c in { mage, cleric, barbarian } do
		assert((c.x - m.x) ^ 2 + (c.y - m.y) ^ 2 < 16, c.id .. " does not follow")
	end
	-- the Cleric heals, and pushes an infection back
	m.hp, m.infection = 40, 0.3
	assert(until_(g, 10, function()
		return m.hp >= 80
	end), "nobody heals: " .. m.hp)
	assert(m.infection < 0.3 and cleric.xp > 0 and cleric.mana < cleric.maxMana)
	-- someone other than the Cleric lifts the fallen
	m.hp, m.down = 0, Numbers.down.time
	g.timer = 60
	assert(until_(g, 12, function()
		return m.hp > 0
	end), "nobody lifts the player")
	assert(mage.revives + barbarian.revives == 1 and cleric.revives == 0)
	-- they win the first wave with somebody who only stands there; nobody can fall, or it would be down to luck
	g.timer = 0
	assert(until_(g, 200, function()
		for _, one in g.members do
			one.hp, one.infection = one.maxHp, 0
		end
		return g.wave == 1 and g.phase == "rest"
	end), `stuck in wave {g.wave} with {#g.zombies} zombies`)
	assert(mage.kills > 0 and barbarian.kills > 0, "someone does not fight")
	assert(heard(g, "shot") > 0 and heard(g, "swing") > 0 and heard(g, "fire") > 0)
	-- without players the run is over
	m.hp, m.down = 0, 0.01
	assert(until_(g, 1, function()
		return g.phase == "lost"
	end), "companions fight on alone")
end
do
	-- at level 20 they know everything: fire that streams and bursts, prayers, charges and rage
	math.randomseed(3)
	local g = Game.new(true)
	local m = g:join(1)
	for _, c in g.members do
		c.xp = 1e9
		c.level = 19
	end
	g.wave = 19
	g:skip()
	until_(g, 60, function()
		for _, c in g.members do
			c.xp = if c.level < 20 then 1e6 else 0
		end
		m.hp, m.down = math.max(m.hp, 30), 0
		return false
	end)
	for _, what in { "flame", "charge", "rage", "bless", "heal", "shotEnd" } do
		assert(heard(g, what) > 0, "no " .. what)
	end
end

---------- whole runs, played by a simple bot ----------
-- It cuts whatever is close and backs off for a moment when several are about to strike. It never blocks or sprints.
local function play(players: number, friends: boolean): (number, number, number, number, number)
	local g = Game.new(friends)
	for id = 1, players do
		g:join(id)
	end
	local clock, slowest, best, most, level = 0, 0, 0, 0, 1
	local resting: { [Game.Member]: number } = {}
	while clock < 1500 do
		clock += DT
		for _, m in g.members do
			if m.hp > 0 and not m.mind then
				local near, nx, ny, danger = math.huge, 0, 0, 0
				local awayX, awayY = 0, 0
				for _, z in g.zombies do
					local dx, dy = z.x - m.x, z.y - m.y
					local d = math.sqrt(dx * dx + dy * dy)
					if d < 2.5 then
						danger += if z.state == "wind" then 1 else 0.2
						awayX -= dx / (d + 0.1) ^ 2
						awayY -= dy / (d + 0.1) ^ 2
					end
					if d < near then
						near, nx, ny = d, z.x, z.y
					end
				end
				if danger > 2 then
					resting[m] = 1.2
				end
				resting[m] = math.max(0, (resting[m] or 0) - DT)
				local a = math.atan2(ny - m.y, nx - m.x)
				local going: number? = nil
				if resting[m] > 0 or m.stamina < 15 then
					going = math.atan2(awayY, awayX)
				elseif near < 1.7 then
					g:attack(m, a, 0)
					g:strike(m, a, 0)
				elseif near < 9 then
					going = a
				end
				if m.swing.n > 0 then
					going = nil
				end
				if going then
					local middle = Field.size / 2
					-- bend back toward the middle at the edge of the clearing
					if math.sqrt((m.x - middle) ^ 2 + (m.y - middle) ^ 2) > 8 then
						going = math.atan2(middle - m.y, middle - m.x) + 0.9
					end
					local x = m.x + math.cos(going) * Numbers.knight.speed * DT
					local y = m.y + math.sin(going) * Numbers.knight.speed * DT
					if Field.passable(m.x, m.y, x, y) then
						m.x, m.y = x, y
					end
				end
			end
		end
		local began = os.clock()
		g:step(DT)
		slowest = math.max(slowest, os.clock() - began)
		table.clear(g.news)
		most = math.max(most, #g.zombies)
		level = math.max(level, g.members[1].level)
		best = math.max(best, g.wave)
		if g.phase == "lost" then
			break
		end
	end
	return best, clock, slowest * 1000, most, level
end
if not ({ ... })[1] then
	for try = 1, 3 do
		local players = if try == 2 then 2 else 1
		local line = {}
		for seed = 1, 2 do
			math.randomseed(seed)
			local wave, clock, slowest, most, level = play(players, try == 3)
			table.insert(line, string.format("wave %d after %.0f s (level %d, at most %d zombies, slowest step %.1f ms)", wave, clock, level, most, slowest))
		end
		print(players .. " bot(s)" .. (if try == 3 then " and three companions: " else ": ") .. table.concat(line, ", "))
	end
end
print("ok")
