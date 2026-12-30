--!strict
-- Kill points, the supply post and the gamble chest (js/54-wavekit.js). The server runs purchases and payouts.
local Field = require("./Field")
local Fort = require("./Fort")
local Clothes = require("./Clothes")
local Gear = require("./Gear")
local Loot = require("./Loot")
local Numbers = require("./data/Numbers")
local Waves = require("./Waves")
local Inv = require("./Inv")

local W = Numbers.waves
local P = W.points
local G = W.gamble
local Res = Numbers.resources
local function supplyAt(): { number }
	return Field.supply or Numbers.kit.supply
end

local function hypot(dx: number, dy: number): number
	return math.sqrt(dx * dx + dy * dy)
end

export type Gamble = {
	x: number,
	y: number,
	uses: number,
	roll: number,
	by: number?,
}

-- First whole-party revive in a run costs this many points, then the price doubles (300, 600, 1200, …).
-- Same numbers as the web game. They belong in Numbers.waves.points once the export has them; do not edit data/ by hand.
local PARTY_REVIVE_FIRST = 300

export type State = {
	coins: number,
	earned: number,
	wood: number,
	iron: number,
	shops: { [number]: boolean }, -- who has the supply post open
	gamble: Gamble?,
	reviveCost: number,
}

local function SIZE(): number
	return Field.size
end
local function MIDDLE(): number
	return Field.size / 2
end

local WaveKit = {}

function WaveKit.new(): State
	return {
		coins = 0,
		earned = 0,
		wood = Res.wood,
		iron = Res.iron,
		shops = {},
		gamble = nil,
		reviveCost = PARTY_REVIVE_FIRST,
	}
end

function WaveKit.reset(state: State)
	state.coins, state.earned = 0, 0
	state.wood, state.iron = Res.wood, Res.iron
	table.clear(state.shops)
	state.gamble = nil
	state.reviveCost = PARTY_REVIVE_FIRST
end

function WaveKit.partyReviveFirst(): number
	return PARTY_REVIVE_FIRST
end

function WaveKit.canPartyRevive(state: State): boolean
	return state.coins >= state.reviveCost
end

local function flowOk(x: number, y: number, nx: number, ny: number): boolean
	return Field.passable(x + 0.5, y + 0.5, nx + 0.5, ny + 0.5)
end

local function walkableFrom(x: number, y: number, far: number): { number }
	local found: { [number]: boolean } = {}
	local n = SIZE()
	local todo: { number } = { y * n + x }
	found[y * n + x] = true
	local out: { number } = {}
	local k = 1
	while k <= #todo do
		local at = todo[k]
		k += 1
		table.insert(out, at)
		local cx, cy = at % n, at // n
		if hypot(cx - x, cy - y) >= far then
			continue
		end
		for _, d in { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } } do
			local nx, ny = cx + d[1], cy + d[2]
			if nx < 0 or ny < 0 or nx >= SIZE() or ny >= SIZE() then
				continue
			end
			local i = ny * SIZE() + nx
			if found[i] or not flowOk(cx, cy, nx, ny) then
				continue
			end
			found[i] = true
			table.insert(todo, i)
		end
	end
	return out
end

local function nearSpawn(x: number, y: number): boolean
	for _, s in Field.spawns do
		if math.abs(s[1] - x) + math.abs(s[2] - y) < 4 then
			return true
		end
	end
	return false
end

local function openSpot(x: number, y: number, old: Gamble?, members: { { x: number, y: number } }): boolean
	local cx, cy = MIDDLE(), MIDDLE()
	if hypot(x - cx, y - cy) < G.minTiles then
		return false
	end
	if old and hypot(x - old.x, y - old.y) < G.minTiles then
		return false
	end
	for _, m in members do
		if hypot(m.x - x - 0.5, m.y - y - 0.5) < 2 then
			return false
		end
	end
	for yy = y - 1, y + 1 do
		for xx = x - 1, x + 1 do
			if Field.solid(xx, yy) or Field.ground(xx, yy) == "~" then
				return false
			end
			if math.abs(Field.height(xx, yy) - Field.height(x, y)) > 0.05 then
				return false
			end
		end
	end
	if nearSpawn(x, y) or Field.ground(x, y) == "w" then
		return false
	end
	return true
end

function WaveKit.placeGamble(state: State, members: { { x: number, y: number } })
	local old = state.gamble
	local n = SIZE()
	if Field.chestAt and #Field.chestAt > 0 then
		local picks: { { number } } = {}
		for _, p in Field.chestAt do
			if not old or hypot(p[1] - old.x, p[2] - old.y) >= G.minTiles then
				table.insert(picks, p)
			end
		end
		if #picks == 0 then
			picks = Field.chestAt
		end
		local p = picks[math.random(#picks)]
		state.gamble = { x = p[1], y = p[2], uses = 0, roll = 0 }
		return
	end
	local spots = {}
	for _, i in walkableFrom(math.floor(MIDDLE()), math.floor(MIDDLE()), G.maxTiles) do
		local x, y = i % n, i // n
		if openSpot(x, y, old, members) then
			table.insert(spots, i)
		end
	end
	if #spots == 0 then
		return
	end
	local pick = spots[math.random(#spots)]
	state.gamble = {
		x = pick % n,
		y = pick // n,
		uses = 0,
		roll = 0,
	}
end

function WaveKit.start(state: State, members: { { x: number, y: number } })
	WaveKit.placeGamble(state, members)
end

local KIND_POINTS = { runner = W.runner.points, bomber = W.bomber.points, armored = W.armored.points }

function WaveKit.onKill(
	state: State,
	wave: number,
	total: number,
	kind: string,
	memberId: number,
	news: { { any } }
)
	local extra = KIND_POINTS[kind] or 0
	local scale = if Waves.warmup(wave) then W.prelim.pointsScale else 1
	local n = (Waves.ramp(math.max(1, wave), P.perWave) / math.max(100, total) + extra) * scale
	state.coins += n
	state.earned += n
	if extra > 0 then
		table.insert(news, { "points", memberId, extra, P.name })
	end
	table.insert(news, { "coin", memberId, math.floor(n) })
end

local function pay(state: State, price: number): boolean
	if state.coins < price then
		return false
	end
	state.coins -= price
	return true
end

-- Charges the current wipe-revive price and doubles it for the next one in this run. Nil if they cannot pay.
function WaveKit.payPartyRevive(state: State): number?
	local cost = state.reviveCost
	if not pay(state, cost) then
		return nil
	end
	state.reviveCost *= 2
	return cost
end

local function repairPrice(): number
	return math.ceil(Fort.missingHp() / 100 * P.repairPer100Hp - 1e-6)
end

function WaveKit.shelf(state: State): { { name: string, note: string, price: number } }
	local all = repairPrice()
	local payFor = if state.coins >= 1 then math.min(all, math.floor(state.coins)) else all
	local repairNote = if all == 0
		then "Nothing is damaged"
		elseif payFor < all then "Worst pieces first"
		else "Every piece"
	local rows = {
		{ name = "Repairs", note = repairNote, price = payFor },
		{ name = "Bandages", note = "x" .. P.bandages, price = P.bandagePrice },
		{ name = "Health Potion", note = "x1", price = P.potionPrice },
		{ name = "Wood", note = "+" .. P.wood, price = P.woodPrice },
		{ name = "Iron", note = "+" .. P.iron, price = P.ironPrice },
	}
	-- origin/main da3d7bc: points revive the first dead mid-run at the post (not only a wiped party).
	local deadName = (state :: any).deadName
	if type(deadName) == "string" and deadName ~= "" then
		table.insert(rows, { name = "Revive", note = deadName, price = state.reviveCost })
	end
	return rows
end

type Member = {
	id: number,
	x: number,
	y: number,
	hp: number,
	bandages: number,
	potions: number,
	weapon: string?,
	mind: any?,
	kit: any?,
	swing: { n: number },
	stun: number,
	down: number,
	dead: boolean,
}

function WaveKit.buy(state: State, index: number, buyer: Member, news: { { any } }): boolean
	local row = WaveKit.shelf(state)[index + 1]
	if not row then
		return false
	end
	if index == 0 then
		if row.price <= 0 then
			return false
		end
		local left = if row.price >= repairPrice() then math.huge else row.price / P.repairPer100Hp * 100
		if not pay(state, row.price) then
			return false
		end
		Fort.repair(left)
		table.insert(news, { "shop", buyer.id, row.name, row.note })
		return true
	end
	if not pay(state, row.price) then
		return false
	end
	if index == 3 then
		state.wood += P.wood
	elseif index == 4 then
		state.iron += P.iron
	elseif index == 1 then
		buyer.bandages += P.bandages
		for _ = 1, P.bandages do
			Inv.autoPlace(buyer :: any, "bandage")
		end
	elseif index == 2 then
		buyer.potions += 1
		if buyer.mind then
			buyer.mind.potions = (buyer.mind.potions or 0) + 1
		end
		Inv.autoPlace(buyer :: any, "health_potion")
	end
	table.insert(news, { "shop", buyer.id, row.name, row.note })
	return true
end

local PROP_REACH = 1.6

export type NearMember = { x: number, y: number }

local function nearTile(m: NearMember, tx: number, ty: number): boolean
	return hypot(tx + 0.5 - m.x, ty + 0.5 - m.y) <= PROP_REACH
end

function WaveKit.nearSupply(m: NearMember): boolean
	local s = supplyAt()
	return nearTile(m, s[1], s[2])
end

function WaveKit.nearGambleTile(tx: number, ty: number, m: NearMember): boolean
	return nearTile(m, tx, ty)
end

function WaveKit.nearGamble(state: State, m: NearMember): boolean
	local g = state.gamble
	return g ~= nil and nearTile(m, g.x, g.y)
end

function WaveKit.toggleShop(state: State, m: Member): boolean
	if not WaveKit.nearSupply(m) then
		return false
	end
	if state.shops[m.id] then
		state.shops[m.id] = nil
	else
		state.shops[m.id] = true
	end
	return true
end

function WaveKit.shopOpen(state: State, m: Member): boolean
	return state.shops[m.id] == true
end

function WaveKit.beginGamble(state: State, wave: number, m: Member): boolean
	local g = state.gamble
	if not g or g.roll > 0 or not nearTile(m, g.x, g.y) then
		return false
	end
	local price = Waves.chestPrice(wave)
	if not pay(state, price) then
		return false
	end
	g.roll = G.rollSeconds
	g.uses += 1
	g.by = m.id
	return true
end

local function giveItem(m: Member, id: string)
	if id == "bandage" then
		m.bandages += 1
		Inv.autoPlace(m :: any, "bandage")
	elseif id == "health_potion" then
		m.potions += 1
		if m.mind then
			m.mind.potions = (m.mind.potions or 0) + 1
		end
		Inv.autoPlace(m :: any, "health_potion")
	end
end

function WaveKit.payoutGamble(
	state: State,
	wave: number,
	lead: number,
	buyer: Member,
	members: { Member },
	news: { { any } },
	place: Gear.Place?
)
	local g = state.gamble
	if not g then
		return
	end
	local r = math.random()
	local gx, gy = g.x + 0.5, g.y + 0.5
	if r < G.dudChance then
		table.insert(news, { "gambleSay", gx, gy, "Only bandages", false })
		giveItem(buyer, "bandage")
		return
	end
	local jackpot = r > 1 - G.jackpotChance
	local tier = Waves.chestTier(wave, lead, if jackpot then G.jackpotTiers else math.random(0, 2) - 1)
	local wantArmor = math.random() < (G.armorChance or 0.25)
	local mates = {}
	for _, m in members do
		if m.mind and m.hp > 0 then
			local kit = Clothes.outfitOf(m.mind.class, if m.eq then m.eq.body else nil)
			if wantArmor and Loot.armorsByClass()[kit] then
				table.insert(mates, m)
			elseif not wantArmor and Loot.weapons[m.mind.class] then
				table.insert(mates, m)
			end
		end
	end
	local mate = if #mates > 0 and math.random() < G.companionChance then mates[math.random(#mates)] else nil
	local who = mate or buyer
	local class = Gear.classOf(who)
	local held = Gear.shape(who)
	local armorKit = Clothes.outfitOf(class, if who.eq then who.eq.body else nil)
	local id = if wantArmor then Loot.pickArmor(armorKit, tier, math.random()) else Loot.pick(class, tier, held, math.random())
	if not id then
		giveItem(buyer, "health_potion")
		return
	end
	local name = Gear.displayName(id)
	local label = if jackpot then "RARE REWARD: " .. name else name
	table.insert(news, { "gambleSay", gx, gy, label, jackpot })
	Gear.chestPayout(buyer, mate, id, news, place)
end

function WaveKit.tick(state: State, wave: number, lead: number, members: { Member }, news: { { any } }, dt: number, place: Gear.Place?)
	for _, m in members do
		if state.shops[m.id] and not WaveKit.nearSupply(m) then
			state.shops[m.id] = nil
		end
	end
	local g = state.gamble
	if g and g.roll > 0 then
		g.roll -= dt
		if g.roll <= 0 then
			g.roll = 0
			local buyer = members[1]
			for _, m in members do
				if m.id == g.by then
					buyer = m
					break
				end
			end
			g.by = nil
			WaveKit.payoutGamble(state, wave, lead, buyer, members, news, place)
			if g.uses >= G.uses then
				WaveKit.placeGamble(state, members)
			end
		end
	end
end

return WaveKit