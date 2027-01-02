--!strict
-- How strong things are and how the waves grow, by the same sums as the web game (js/54-scale.js, js/54-wavetiers.js and
-- the wave part of js/11-update.js). test.luau compares the results with what the web game says.
local Numbers = require("./data/Numbers")
local W, T, L = Numbers.waves, Numbers.waves.tiers, Numbers.levels
local Prelim, Endless = W.prelim, T.endless

local Waves = {}

local function lerp(pair: { number }, u: number): number
	return pair[1] + (pair[2] - pair[1]) * u
end

---------- levels ----------
-- What a level multiplies the numbers by.
function Waves.power(level: number): number
	local c = Numbers.tiers.curve
	local top, most = c[#c][1], c[#c][2]
	if level > top then
		return most * Endless.perLevel ^ (level - top)
	end
	local i = 2
	while i < #c and level > c[i][1] do
		i += 1
	end
	local l0, p0, l1, p1 = c[i - 1][1], c[i - 1][2], c[i][1], c[i][2]
	return p0 * (p1 / p0) ^ ((level - l0) / (l1 - l0))
end

function Waves.tier(level: number): number
	local n = 0
	for _, from in Numbers.tiers.from do
		n += if level >= from then 1 else 0
	end
	return math.max(1, n)
end

local function tierEnd(tier: number): number
	local after = Numbers.tiers.from[tier + 1]
	return if after then after - 1 else L.max
end

function Waves.xpNeed(level: number): number
	return math.round(L.first * L.growth ^ (level - 1))
end

---------- waves ----------
function Waves.warmup(wave: number): boolean
	return wave <= Prelim.waves
end
-- The round on the main curve: the warmup counts as the first.
function Waves.scale(wave: number): number
	return math.max(1, wave - Prelim.waves)
end

local function stretch(s: number): (number, number)
	local at = math.max(0, s - 1)
	return at // T.rounds, at % T.rounds / (T.rounds - 1)
end

function Waves.size(wave: number, players: number): number
	local crowd = 1 + W.partyStep * math.max(0, players - 1)
	if Waves.warmup(wave) then
		-- the first round is the same small crowd for everyone, to learn on
		return math.round(Prelim.counts[wave] * (if wave == 1 then 1 else crowd))
	end
	local k, u = stretch(Waves.scale(wave))
	return math.min(W.maxPerWave, math.round(lerp(T.counts[k + 1] or Endless.counts, u) * crowd))
end

function Waves.alive(wave: number): number
	return if Waves.warmup(wave) then Prelim.maxAlive else W.maxAlive
end

-- The health of an ordinary zombie of this wave.
function Waves.health(wave: number): number
	if Waves.warmup(wave) then
		return Prelim.hitsToKill * W.hitDamage
	end
	local k, u = stretch(Waves.scale(wave))
	local pair = T.hits[k + 1]
	local hits = if pair then pair[1] * (pair[2] / pair[1]) ^ u else Endless.hits * Endless.hitsGrowth ^ (k - #T.hits)
	return hits * W.hitDamage
end

function Waves.bite(wave: number): number
	if Waves.warmup(wave) then
		return 1
	end
	local k = stretch(Waves.scale(wave))
	return T.bite[k + 1] or Endless.bite * Endless.biteGrowth ^ (k - #T.bite)
end

function Waves.tougher(wave: number): boolean
	local _, u = stretch(Waves.scale(wave))
	return not Waves.warmup(wave) and Waves.scale(wave) > 1 and u == 0
end

-- The level its zombies fight at: the round's, never of a power tier nobody in the party has reached.
function Waves.level(wave: number, lead: number): number
	if Waves.warmup(wave) then
		return 1
	end
	return math.clamp(Waves.scale(wave), 1, math.min(L.max, tierEnd(Waves.tier(lead))))
end

-- What clearing the wave is worth to one player. Web `b2fc09d`: `waves.tiers.levelsPerRound` (2)
-- so a round is about two levels, and every kill is twice the XP. Numbers.luau is not hand-edited;
-- the export will carry `levelsPerRound` when it next runs.
function Waves.xp(wave: number): number
	local per = (T :: any).levelsPerRound or 2
	if Waves.warmup(wave) then
		return Waves.xpNeed(1) * Prelim.xpScale * per
	end
	local s = Waves.scale(wave)
	local past = s - L.max
	local one = if past < 0 then Waves.xpNeed(s) else Waves.xpNeed(L.max) * Endless.xp * Endless.xpGrowth ^ past
	return one * per
end

-- Web `586d55d` / js/54-wavetiers.js waveClearXp: from wave 4, clearing pays `tiers.clearLevels` of one level of that round.
function Waves.clearXp(wave: number): number
	local floors = if W.xpFloor and W.xpFloor.levels then #W.xpFloor.levels else 0
	if wave <= floors then
		return 0
	end
	local per = (T :: any).levelsPerRound or 2
	local share = (T :: any).clearLevels or 0.25
	return math.round((Waves.xp(wave) / per) * share)
end

-- A number that grows from the first round to the twentieth.
function Waves.ramp(wave: number, pair: { number }): number
	return lerp(pair, math.clamp((Waves.scale(wave) - 1) / math.max(1, W.rounds - 1), 0, 1))
end
local function rampWarmup(wave: number, pair: { number }): number
	return lerp(pair, math.clamp((wave - 1) / math.max(1, Prelim.waves - 1), 0, 1))
end

-- Over how many seconds the zombies arrive.
function Waves.seconds(wave: number): number
	return if Waves.warmup(wave)
		then rampWarmup(wave, Prelim.roundSeconds) * Prelim.spawnPortion
		else Waves.ramp(wave, W.roundSeconds) * W.spawnPortion
end

---------- special zombies ----------
local KINDS = { { "bomber", W.bomber }, { "armored", W.armored }, { "runner", W.runner } } :: { { any } }

-- The special a wave brings more of, once two kinds are about.
function Waves.feature(wave: number): string?
	if Waves.warmup(wave) then
		return nil
	end
	local open = {}
	for _, k in KINDS do
		if Waves.scale(wave) >= k[2].from then
			table.insert(open, k[1])
		end
	end
	return if #open > 1 then open[math.random(#open)] else nil
end

-- The power tier wave weapons and gamble prices follow.
function Waves.waveTier(wave: number): number
	local k = stretch(Waves.scale(wave))
	return math.min(#T.counts, k + 1)
end

local function clampTier(t: number): number
	return math.clamp(math.floor(t + 0.5), 1, 10)
end

function Waves.chestTier(wave: number, _lead: number, bonus: number): number
	local lootPerLevel = Numbers.scaling.lootPerLevel
	local function best(tier: number): number
		return clampTier(1 + (tierEnd(tier) - 1) * lootPerLevel)
	end
	local s = math.min(L.max, Waves.scale(wave))
	return math.min(best(Waves.waveTier(wave)), clampTier(1 + (s - 1) * lootPerLevel + bonus))
end

function Waves.chestPrice(wave: number): number
	return Numbers.waves.gamble.price[Waves.waveTier(wave)]
end

-- Runners still owed: each arrival adds the runner share, and one comes when a whole one is due, so they arrive evenly
-- spaced (the web game's runnerTurn).
local runnerDue = 0.5
local function runnerTurn(share: number): boolean
	runnerDue += share
	if runnerDue < 1 then
		return false
	end
	runnerDue -= 1
	return true
end
function Waves.reset()
	runnerDue = 0.5
end

function Waves.kind(wave: number, feature: string?, surge: boolean): string
	if Waves.warmup(wave) and not surge then
		return if wave >= Prelim.runnerFrom and runnerTurn(rampWarmup(wave, Prelim.runnerShare)) then "runner" else "zombie"
	end
	local function share(k: { any }): number
		local lean = if surge
			then W.surge.specialBias
			elseif not feature then 1
			elseif feature == k[1] then W.featuredShare
			else W.otherShare
		return Waves.ramp(wave, k[2].share) * lean
	end
	local runners = 0
	if Waves.scale(wave) >= W.runner.from then
		-- a surge brings more bombers and armor, but no more runners
		runners = if surge then Waves.ramp(wave, W.runner.share) else share({ "runner", W.runner })
	end
	if runners > 0 and runnerTurn(runners) then
		return "runner"
	end
	-- the others roll among the arrivals the runners leave; a surge rolls the whole range, as in the web game
	local r = math.random() * (if surge then 1 else 1 - runners)
	for _, k in KINDS do
		if k[1] ~= "runner" and Waves.scale(wave) >= k[2].from then
			r -= share(k)
			if r < 0 then
				return k[1]
			end
		end
	end
	return "zombie"
end

-- js/54-wavetiers.js wavePierce: extra zombies a musket ball or crossbow bolt goes through by this wave.
function Waves.latePierce(mode: string?, wave: number?): number
	if mode ~= "waves" or not wave then
		return 0
	end
	local n = 0
	for _, row in (Numbers :: any).waves.late.pierce do
		if wave >= row[1] then
			n = row[2]
		end
	end
	return n
end

return Waves
