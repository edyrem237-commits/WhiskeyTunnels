--!strict
-- Plays the rules without Roblox: luau --codegen test.luau (in this folder; `-a quick` skips the full runs)
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Numbers = require("./src/shared/data/Numbers")
local Packet = require("./src/shared/Packet")
local Swing = require("./src/shared/Swing")

local DT = 1 / Config.simRate

---------- the combo ----------
do
	local s = Swing.new()
	assert(s:press(0) and s.n == 1)
	local order = { 1 }
	for _ = 1, 400 do
		s:press(0)
		if s:tick(DT) then
			s:begin(0)
			table.insert(order, s.n)
		end
	end
	assert(table.concat(order, "", 1, 7) == "1234512", "the five cuts come in order")
	s:stop()
	assert(s:press(0) and s.n == 1, "a stopped combo starts over")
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
		list[i] = { slot = i, x = i / 3, y = 143 - i / 3, face = (i % 6), look = i % 3, state = i % 4 }
	end
	local heard = 0
	for first = 1, #list, Packet.most do
		local b = Packet.write(list, first)
		assert(buffer.len(b) < 1000, "too big for Roblox")
		Packet.read(b, function(slot, x, y, face, look, state)
			local z = list[slot]
			heard += 1
			assert(math.abs(x - z.x) < 0.01 and math.abs(y - z.y) < 0.01 and math.cos(face - z.face) > 0.999)
			assert(look == z.look and state == z.state)
		end)
	end
	assert(heard == 300)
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
do
	local g = Game.new()
	local a, b = g:join(1), g:join(2)
	b.x += 1
	g:skip()
	assert(until_(g, 60, function()
		return a.down > 0 or b.down > 0
	end), "nobody ever falls")
	local fallen, helper = a, b
	if b.down > 0 then
		fallen, helper = b, a
	end
	helper.helping, helper.hp = true, 1e6
	assert(until_(g, Numbers.down.hold + 0.2, function()
		return fallen.hp > 0
	end), "help does not get them up")
	assert(helper.revives == 1)
	helper.hp, helper.helping = 1, false
	assert(until_(g, 90, function()
		return g.phase == "lost"
	end), "two who fall do not lose the run")
	assert(until_(g, Config.overSeconds + 1, function()
		return g.phase == "rest" and g.wave == 0
	end), "a lost run does not start over")
	assert(a.hp == a.maxHp and #g.zombies == 0)

	g = Game.new()
	local m = g:join(1)
	g:skip()
	local parried, blocked = 0, 0
	until_(g, 40, function()
		for _, z in g.zombies do
			if z.state == "wind" and math.sqrt((z.x - m.x) ^ 2 + (z.y - m.y) ^ 2) < 2 then
				-- a fresh guard now and then, a held one otherwise
				g:block(m, true, math.atan2(z.y - m.y, z.x - m.x))
			end
		end
		for _, n in g.news do
			parried += if n[1] == "parry" then 1 else 0
			blocked += if n[1] == "block" then 1 else 0
		end
		table.clear(g.news)
		return m.hp <= 0
	end)
	assert(blocked > 0, "the guard blocks nothing")
end

---------- whole runs, played by a simple bot ----------
-- It cuts whatever is close and backs off for a moment when several are about to strike. It never blocks or sprints.
local function play(players: number): (number, number, number, number)
	local g = Game.new()
	for id = 1, players do
		g:join(id)
	end
	local clock, slowest, best, most = 0, 0, 0, 0
	local resting: { [Game.Member]: number } = {}
	while clock < 3600 do
		clock += DT
		for _, m in g.members do
			if m.hp > 0 then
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
					g:attack(m, a)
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
		best = math.max(best, g.wave)
		if g.phase == "lost" or g.phase == "won" then
			break
		end
	end
	return if g.phase == "won" then 11 else best, clock, slowest * 1000, most
end
if not ({ ... })[1] then
	for players = 1, 2 do
		local line = {}
		for seed = 1, 4 do
			math.randomseed(seed)
			local wave, clock, slowest, most = play(players)
			table.insert(line, string.format("wave %d after %.0f s (at most %d zombies, slowest step %.1f ms)", wave, clock, most, slowest))
		end
		print(players .. " bot(s): " .. table.concat(line, ", "))
	end
end
print("ok")
