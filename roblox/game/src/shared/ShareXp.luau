-- Equal-share XP in Zombie Waves (data `waves.shareXp`, js/54-wavetiers.js). Last hits do not decide who levels: whoever
-- took part in the round gets the same XP, paid as the party removes zombies, and late qualifiers catch up.
local Numbers = require("./data/Numbers")
local Waves = require("./Waves")

local W = Numbers.waves
local X = (W :: any).shareXp

local ShareXp = {}
-- Set by Game: gives a member XP, also while they are down or dead.
ShareXp.grant = function(_run: any, _m: any, _n: number) end

local function fighting(run: any): boolean
	return run.mode == "waves" and run.phase == "fight"
end

-- What makes zombies of `wave` tougher for the party that started the round (web wavePartyHp).
function ShareXp.partyHp(run: any, wave: number): number
	return if Waves.warmup(wave) then 1 else 1 + (W :: any).partyHp * math.max(0, (run.lockN or 1) - 1)
end

function ShareXp.typicalHp(run: any, wave: number): number
	return Waves.health(math.max(1, wave)) * ShareXp.partyHp(run, wave)
end

function ShareXp.reset(m: any)
	m.waveDmg, m.waveDmgPlaced, m.waveHeal, m.waveBlock, m.waveBuffT, m.waveRevive = 0, 0, 0, 0, 0, 0
	m.waveXpGot, m.waveHereAt, m.seen = 0, 0, 0
end

-- A new round. The party size is locked here (`run.lockN`, set before the round's size is worked out).
function ShareXp.begin(run: any)
	run.fought, run.sharePaid = 0, 0
	local carry = 0
	for _, z in run.zombies do
		if z.carry and z.hp > 0 then
			carry += z.hp
		end
	end
	for _, b in run.carryBatches do
		carry += ShareXp.typicalHp(run, b.w) * math.max(0, b.n)
	end
	run.shareHp = run.total * ShareXp.typicalHp(run, run.wave) + carry
	for _, m in run.members do
		ShareXp.reset(m)
	end
end

-- Someone bought back mid-round needs half of the time since they returned.
function ShareXp.rejoin(run: any, m: any)
	m.seen, m.waveHereAt = 0, run.fought
end

local function damageNeed(run: any): number
	return (run.shareHp or 0) / math.max(1, run.lockN or 1) * X.damageShare
end

function ShareXp.why(run: any, m: any): string?
	local need = damageNeed(run)
	if need > 0 and (m.waveDmg or 0) + math.min(m.waveDmgPlaced or 0, need * X.placedCap) >= need then
		return "damage"
	elseif (m.waveHeal or 0) >= X.healShare then
		return "heal"
	elseif m.maxHp > 0 and (m.waveBlock or 0) >= m.maxHp * X.blockShare then
		return "block"
	elseif (m.waveBuffT or 0) >= X.buffSeconds then
		return "buff"
	elseif (m.waveRevive or 0) > 0 then
		return "revive"
	end
	return nil
end

function ShareXp.ready(run: any, m: any): boolean
	local elapsed = run.fought - (m.waveHereAt or 0)
	return elapsed > 0 and m.seen >= elapsed * W.xpFloor.present and ShareXp.why(run, m) ~= nil
end

local function grant(run: any, m: any, n: number)
	if n > 0 then
		m.waveXpGot = (m.waveXpGot or 0) + n
		ShareXp.grant(run, m, n)
	end
end

local function catchUp(run: any, m: any)
	if fighting(run) and ShareXp.ready(run, m) then
		grant(run, m, (run.sharePaid or 0) - (m.waveXpGot or 0))
	end
end

-- The party took `taken` health off zombie z: every qualifier is paid that much of it.
local function removed(run: any, z: any, taken: number)
	local sizes = X.perSize
	local tune = sizes[math.clamp(run.lockN or 1, 1, #sizes)] or 1
	local one = Waves.xp(math.max(1, run.wave)) * tune / math.max(1, run.total)
	local n = one * taken / math.max(1, z.maxHp or taken)
	if not (n > 0) then
		return
	end
	run.sharePaid = (run.sharePaid or 0) + n
	for _, m in run.members do
		if ShareXp.ready(run, m) then
			grant(run, m, n)
		end
	end
end

-- `placed`: a turret, trap, spike or fire did it, which counts only up to `placedCap` of the damage threshold.
function ShareXp.damage(run: any, m: any, taken: number, z: any, placed: boolean?)
	if not fighting(run) or not m or not (taken > 0) then
		return
	end
	if placed then
		m.waveDmgPlaced = (m.waveDmgPlaced or 0) + taken
	else
		m.waveDmg = (m.waveDmg or 0) + taken
	end
	removed(run, z, taken)
	catchUp(run, m)
end

-- `share` is the patient's missing health actually restored, as a share of their max.
function ShareXp.heal(run: any, m: any, share: number)
	if fighting(run) and share > 0 then
		m.waveHeal = (m.waveHeal or 0) + share
		catchUp(run, m)
	end
end

function ShareXp.block(run: any, m: any, amount: number)
	if fighting(run) and amount > 0 then
		m.waveBlock = (m.waveBlock or 0) + amount
		catchUp(run, m)
	end
end

function ShareXp.revive(run: any, m: any)
	if fighting(run) then
		m.waveRevive = (m.waveRevive or 0) + 1
		catchUp(run, m)
	end
end

function ShareXp.buff(run: any, m: any, dt: number)
	if fighting(run) then
		m.waveBuffT = (m.waveBuffT or 0) + dt
		catchUp(run, m)
	end
end

return ShareXp
