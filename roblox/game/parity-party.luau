--!strict
-- 60s party traces for tools/roblox-parity.js. Same seed, start, and enemy rail as the web side.
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Fort = require("./src/shared/Fort")
local Game = require("./src/shared/Game")
local Orders = require("./src/shared/Orders")
local OrdersMenu = require("./src/shared/OrdersMenu")
local Numbers = require("./src/shared/data/Numbers")
local Waves = require("./src/shared/Waves")

local DT = 1 / Config.simRate
math.randomseed(1)

local function memberOf(g: Game.Game, class: string): Game.Member?
	for _, m in g.members do
		if m.mind and (m.subclass or m.mind.class) == class then
			return m
		end
	end
	for _, m in g.members do
		if m.mind and m.mind.class == class then
			return m
		end
	end
	return nil
end

local function pin(m: Game.Member, x: number, y: number)
	m.x, m.y, m.lastX, m.lastY = x, y, x, y
	m.pushX, m.pushY = 0, 0
	if m.mind then
		m.mind.pushX, m.mind.pushY = 0, 0
	end
end

local function zed(x: number, y: number, hp: number): Game.Zombie
	return {
		slot = 1,
		name = "zombie",
		kind = Numbers.zombie,
		look = 0,
		x = x,
		y = y,
		face = 0,
		hp = hp,
		maxHp = hp,
		level = 1,
		bite = Waves.bite(1),
		state = "chase",
		side = 0,
		t = 0,
		stun = 0,
		dazed = 0,
		slow = 0,
		hurt = 0,
		pushX = 0,
		pushY = 0,
		target = nil,
		lastBy = nil,
		burn = 0,
		burnTick = 0,
		stillX = x,
		stillY = y,
		still = 0,
		lonely = 0,
	} :: any
end

-- Web AI_CLASS_DEFAULTS dist (and fire/post which the web leaves as follow/free).
for _, class in { "barbarian", "knight", "engineer", "glyph_engineer", "cleric", "mage", "ranger", "bowman", "musketeer", "mage_musketeer", "bard", "carpenter", "nun", "darkpriest" } do
	local g = Game.new(true)
	local k = g:join(1)
	local who: Game.Member? = nil
	for _, m in g.members do
		if m.mind then
			who = m
			break
		end
	end
	assert(who)
	who.subclass = class
	if class == "nun" or class == "darkpriest" then
		who.mind = (who :: any).mind
		who.mind.class = "cleric"
	elseif class == "bowman" or class == "musketeer" or class == "mage_musketeer" then
		who.mind.class = "ranger"
	elseif class == "glyph_engineer" or class == "carpenter" then
		who.mind.class = "engineer"
	elseif class ~= "knight" then
		who.mind.class = if class == "darkpriest" then "cleric" else class
	end
	who.rts = nil
	Orders.ensure(who :: Game.Member)
	local rts = who.rts :: any
	print(string.format("DEF %s %s %s %s melee=%s ranged=%s magic=%s clerical=%s", class, rts.post, rts.fire, rts.dist, tostring(Orders.allowsMelee(who)), tostring(Orders.allowsRanged(who)), tostring(Orders.allowsMagic(who)), tostring(Orders.allows(who, "clerical"))))
end

do
	local g = Game.new(true)
	local k = g:join(1)
	local mage = memberOf(g, "mage")
	assert(mage)
	local rows = Orders.rows(mage :: Game.Member, k, g :: any)
	for _, r in rows do
		print(string.format("ROW %s %s %s", r.group, r.id, r.label))
	end
	local L = OrdersMenu.layout(rows, 400, 120, 1280, 720)
	print(string.format("LAY %.0f %.0f %.0f %.0f", L.x, L.y, L.w, L.h))
	print(string.format("ORD %.2f %.0f %.0f %.0f %.0f", Orders.TAP, Orders.ROW, Orders.HEAD, Orders.TITLE, Orders.COL))
end

-- 60s: knight at 72,72 face east. One companion of each default class, others stunned far away.
-- Enemy rail: a zombie walks from (80,72) toward (72,72) then stands on the knight.
local CLASSES = { "mage", "cleric", "barbarian" }
for _, class in CLASSES do
	math.randomseed(1)
	Field.setFortBlock(Fort.blocks)
	table.clear(Fort.pieces)
	local g = Game.new(true)
	local knight = g:join(1)
	g.phase = "fight"
	local who = memberOf(g, class)
	assert(who, class)
	pin(knight, 72, 72)
	knight.face = 0
	pin(who :: Game.Member, 73, 73)
	for _, m in g.members do
		if m ~= knight and m ~= who then
			pin(m, 4, 4)
			m.stun = 1e9
			m.hp = m.maxHp
		end
	end
	g.zombies = {}
	for _ = 1, math.floor(4 / DT) do
		g:step(DT)
		pin(knight, 72, 72)
		knight.face = 0
	end
	print(string.format("IDLE %s %.3f %.3f %s", class, who.x, who.y, (who.rts and who.rts.dist) or "?"))
	local z = zed(80, 72, 200)
	g.zombies = { z }
	local takenK, takenC = 0, 0
	local hpK0, hpC0 = knight.hp, who.hp
	local swings, casts = 0, 0
	local steps = math.floor(60 / DT)
	for i = 1, steps do
		local t = i * DT
		-- scripted enemy: close in over 40s, then stand on the knight
		local u = math.min(1, t / 40)
		z.x = 80 - u * 8
		z.y = 72
		z.hp = math.max(1, z.hp)
		z.state = if t > 40 and math.sqrt((z.x - knight.x) ^ 2 + (z.y - knight.y) ^ 2) < 1.2 then "wind" else "chase"
		if z.state == "wind" then
			z.t = 0
		end
		local kHp, cHp = knight.hp, who.hp
		local kDmg, cDmg = knight.damage, who.damage
		g:step(DT)
		pin(knight, 72, 72)
		knight.face = 0
		if knight.hp < kHp then
			takenK += kHp - knight.hp
			knight.hp = math.max(1, knight.hp)
		end
		if who.hp < cHp then
			takenC += cHp - who.hp
			who.hp = math.max(1, who.hp)
		end
		if who.damage > cDmg then
			swings += 1
		end
		for _, n in g.news do
			if n[1] == "bolt" and n[2] == who.id then
				casts += 1
			end
		end
		table.clear(g.news)
		if i % math.floor(1 / DT) == 0 then
			local tgt = if z.target then z.target.id else 0
			print(
				string.format(
					"SEC %s %.0f %.3f %.3f %.3f %.3f %d %d %.1f %.1f %s %s %d",
					class,
					t,
					who.x,
					who.y,
					z.x,
					z.y,
					who.hp,
					knight.hp,
					who.damage,
					knight.damage,
					(who.rts and who.rts.dist) or "?",
					(who.rts and who.rts.fire) or "?",
					tgt
				)
			)
		end
	end
	Orders.ensure(who :: Game.Member)
	print(
		string.format(
			"SUM %s %.3f %.3f %.1f %.1f %.1f %.1f %d %d %s %s",
			class,
			who.x,
			who.y,
			takenC,
			takenK,
			who.damage,
			knight.damage,
			swings,
			casts,
			who.rts.dist,
			who.rts.fire
		)
	)
	-- Hold here vs Fight: Nobody, then a scripted bite on the companion.
	assert(Orders.apply(g :: any, who :: Game.Member, knight, "hold"))
	print(string.format("HOLD %s %.3f %.3f %s", class, who.holdAt and who.holdAt.x or -1, who.holdAt and who.holdAt.y or -1, who.rts.fire))
	assert(Orders.apply(g :: any, who :: Game.Member, knight, "fire", "hold"))
	print(string.format("NOFIRE %s %s %s", class, who.rts.fire, tostring(Orders.mayFight(who :: Game.Member, z, knight))))
end

print("ok party")
