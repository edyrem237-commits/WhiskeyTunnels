-- Bomber powder trails (data `waves.bomber.trail*`, js/54-powdertrail.js): a bomber leaks powder as it walks, any fire
-- lights it, the flame races to the bomber and sets the keg off, and water washes it away.
local Numbers = require("./data/Numbers")

local B = (Numbers.waves :: any).bomber

local Powder = {}

function Powder.new()
	return { pieces = {}, waves = {}, id = 0, tick = 0 }
end

local function gone(run: any, p: any)
	table.insert(run.news, { "powderOff", p.id })
end

function Powder.clear(run: any)
	for _, p in run.powder.pieces do
		gone(run, p)
	end
	table.clear(run.powder.pieces)
	table.clear(run.powder.waves)
end

local function dist(a: any, b: any): number
	return math.sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end

local function chain(run: any, bid: number): { any }
	local out = {}
	for _, p in run.powder.pieces do
		if p.bid == bid then
			table.insert(out, p)
		end
	end
	return out -- pieces are kept in the order they were dropped
end

local function catch(run: any, p: any, by: any)
	if p.burn <= 0 then
		p.burn = B.trailBurnSeconds
		p.by = by or p.by
		table.insert(run.news, { "powderLit", p.id, p.x, p.y, p.burn })
	end
end

-- Starts fire running along a trail from its piece `at` toward the bomber.
local function race(run: any, bid: number, at: any, by: any)
	local c = chain(run, bid)
	local i = table.find(c, at)
	if not i then
		return
	end
	catch(run, at, by)
	for _, w in run.powder.waves do
		if w.bid == bid then
			return
		end
	end
	table.insert(run.powder.waves, { bid = bid, last = at.seq, by = by or at.by, rem = if c[i + 1] then dist(at, c[i + 1]) else 0.2 })
end

-- A bomber drops another pinch once it has walked far enough.
function Powder.drop(run: any, z: any)
	if z.name ~= "bomber" or z.hp <= 0 or z.kegBlown then
		return
	end
	local P = run.powder
	if not z.powderBid then
		P.id += 1
		z.powderBid, z.powderSeq, z.powderLast = P.id, 0, { x = z.x, y = z.y }
		return
	end
	if dist(z, z.powderLast) < B.trailDropSpacing then
		return
	end
	z.powderLast = { x = z.x, y = z.y }
	z.powderSeq += 1
	P.id += 1
	local p = { id = P.id, x = z.x, y = z.y, age = 0, burn = 0, bid = z.powderBid, seq = z.powderSeq, by = nil }
	table.insert(P.pieces, p)
	table.insert(run.news, { "powder", p.id, p.x, p.y })
	while #P.pieces > B.trailMaxPieces do
		gone(run, table.remove(P.pieces, 1))
	end
end

-- Anything hot at (x, y): the nearest unlit powder within `radius` catches.
function Powder.ignite(run: any, x: number, y: number, by: any, radius: number?): boolean
	local best, bd = nil, radius or B.trailIgniteRadius
	local at = { x = x, y = y }
	for _, p in run.powder.pieces do
		local d = dist(p, at)
		if d < bd then
			best, bd = p, d
		end
	end
	if not best or best.burn > 0 then
		return false
	end
	race(run, best.bid, best, by)
	return true
end

-- A dying bomber's trail burns back along its whole length.
function Powder.raceBack(run: any, z: any, by: any)
	local c = z.powderBid and chain(run, z.powderBid)
	if c and c[1] then
		race(run, z.powderBid, c[1], by)
	end
end

function Powder.douse(run: any, x: number, y: number, radius: number)
	local P = run.powder
	local at = { x = x, y = y }
	for i = #P.pieces, 1, -1 do
		if dist(P.pieces[i], at) <= radius + 0.2 then
			gone(run, table.remove(P.pieces, i))
		end
	end
end

-- `rules.fireAt(x, y)` says who lit the fire on that spot, `rules.detonate(z, by)` sets a living bomber's keg off,
-- `rules.burnZombie(z, damage, by)` and `rules.burnMember(m, damage)` are the burns.
function Powder.step(run: any, rules: any, dt: number)
	local P = run.powder
	for _, z in run.zombies do
		Powder.drop(run, z)
	end
	for i = #P.pieces, 1, -1 do
		local p = P.pieces[i]
		p.age += dt
		if p.burn > 0 then
			p.burn -= dt
			if p.burn <= 0 then
				gone(run, table.remove(P.pieces, i))
			end
		elseif p.age >= B.trailPowderFade then
			gone(run, table.remove(P.pieces, i))
		end
	end
	for _, p in table.clone(P.pieces) do
		if p.burn <= 0 then
			local lit, by = rules.fireAt(p.x, p.y)
			if lit then
				race(run, p.bid, p, by)
			end
		end
	end
	for i = #P.waves, 1, -1 do
		local w = P.waves[i]
		local c = chain(run, w.bid)
		if #c == 0 then
			table.remove(P.waves, i)
			continue
		end
		w.rem -= B.trailFireSpeed * dt
		local at = 1
		while at < #c and c[at].seq <= w.last do
			at += 1
		end
		while w.rem <= 0 and c[at].seq > w.last do
			local p = c[at]
			catch(run, p, w.by)
			w.last = p.seq
			if at < #c then
				w.rem += dist(p, c[at + 1])
				at += 1
			else
				w.rem = 0.35
			end
		end
		local tail = c[#c]
		if w.last >= tail.seq and w.rem <= 0 then
			table.remove(P.waves, i)
			for _, z in run.zombies do
				-- the flame has caught up with the keg
				if z.powderBid == w.bid and z.hp > 0 and not z.kegBlown and dist(tail, z) <= B.trailTouchRadius + z.kind.size + 0.5 then
					rules.detonate(z, w.by)
					break
				end
			end
		end
	end
	P.tick -= dt
	if P.tick > 0 then
		return
	end
	P.tick = 0.25
	local burnt = {}
	for _, p in table.clone(P.pieces) do
		if p.burn <= 0 then
			continue
		end
		for _, z in table.clone(run.zombies) do
			if z.hp > 0 and not burnt[z] and dist(z, p) - z.kind.size <= B.trailTouchRadius then
				burnt[z] = true
				rules.burnZombie(z, B.trailZombieShare * 0.25, p.by)
			end
		end
		for _, m in run.members do
			if m.hp > 0 and not burnt[m] and dist(m, p) - m.size <= B.trailTouchRadius then
				burnt[m] = true
				rules.burnMember(m, B.trailPartyDps * 0.25)
			end
		end
	end
end

-- How dangerous a spot is from burning powder, 0 to 1 (companions keep off it).
function Powder.danger(run: any, x: number, y: number, size: number): number
	local worst, reach = 0, B.trailTouchRadius + 0.35
	for _, p in if run.powder then run.powder.pieces else {} do
		if p.burn > 0 then
			local d = math.sqrt((p.x - x) ^ 2 + (p.y - y) ^ 2) - size
			if d < reach then
				worst = math.max(worst, (1 - d / reach) * (0.55 + p.burn / B.trailBurnSeconds * 0.45))
			end
		end
	end
	return worst
end

return Powder
