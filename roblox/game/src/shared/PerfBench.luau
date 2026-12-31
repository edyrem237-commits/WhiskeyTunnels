--!strict
-- Late-wave horde timings that match F3 sections (sim dye party vis zom fx flush hud).
-- Luau CLI: no Instances. "before" is the old per-item / per-frame work; "after"
-- is the Load-warmed, write-if-changed, batched path. Prints ms/frame.
local Atlas = require("./data/Atlas")
local Doll = require("./Doll")
local DollPose = require("./DollPose")
local FoePose = require("./FoePose")
local HudView = require("./HudView")
local Interp = require("./Interp")
local Pose = require("./Pose")
local SheetSize = require("./SheetSize")
local Stance = require("./Stance")
local Vision = require("./Vision")
local WarmPool = require("./WarmPool")
local Waves = require("./Waves")

local PerfBench = {}

PerfBench.SECTIONS = { "sim", "dye", "party", "vis", "zom", "fx", "flush", "hud" }

export type Row = { name: string, before: number, after: number }
export type Report = { rows: { Row }, wave: number, zombies: number, party: number, panels: number }

local function timeMs(n: number, fn: () -> ())
	fn()
	local t0 = os.clock()
	for _ = 1, n do
		fn()
	end
	return (os.clock() - t0) * 1000 / n
end

local function row(name: string, before: number, after: number): Row
	return { name = name, before = before, after = after }
end

local function dummySheetSize(n: number): (number, number)
	-- Unique per sheet, stable. Not Studio WaitForChild; counts lookups only.
	return 1024 + (n % 7), 1024 + (n % 5)
end

function PerfBench.sheetLookups(): (number, number)
	local pics = Atlas.pics
	local naive = 0
	for _ in pics do
		naive += 1
	end
	local after = #SheetSize.uniqueSheets(pics)
	return naive, after
end

-- One F3-style late-wave frame: 250 zombies, 4 dolls, vision, interp, flush.
function PerfBench.run(): Report
	local wave = 20
	local zN = WarmPool.zombies()
	local partyN = 4
	local now = 1.6
	local delay = 1 / 12

	local foes = table.create(zN)
	for i = 1, zN do
		local x, y = 70 + (i % 22) * 0.7, 70 + (i // 22) * 0.7
		foes[i] = {
			look = (i - 1) % 5,
			face = (i % 8) * 0.4,
			state = if i % 17 == 0 then 1 else 0,
			n = i % 4,
			side = i % 4,
			walked = i * 0.07,
			falling = false,
			still = if i % 3 == 0 then 9 else 0,
			clock = now,
			fromX = x,
			fromY = y,
			fromT = now - delay,
			toX = x + 0.08,
			toY = y + 0.04,
			toT = now,
		}
	end

	local classes = { "knight", "mage", "cleric", "barbarian" }
	local dollState = {}
	for p = 1, partyN do
		dollState[p] = DollPose.newState()
	end

	local driveIn: Stance.DriveIn = {
		dt = 1 / 60,
		dir = { x = 1, y = 0 },
		pace = 4.2,
		walkSp = 4.2,
		grounded = true,
		sliding = false,
		hopSp = 0,
		vx = 1.2,
		vy = 0.3,
		heading = 0,
	}
	local eyes: { Vision.Eye } = {
		{ x = 72.5, y = 72.5, face = math.pi / 4, ctrl = true, hp = 1, light = Vision.TORCH, mz = 0 },
		{ x = 73.2, y = 72.1, face = math.pi / 4, ctrl = false, hp = 1, light = 0, mz = 0 },
		{ x = 71.8, y = 73.0, face = 0.2, ctrl = false, hp = 1, light = 0, mz = 0 },
		{ x = 72.0, y = 71.6, face = 1.1, ctrl = false, hp = 1, light = 0, mz = 0 },
	}

	-- sim: own prediction + 250 interp samples (old chase vs lerp-behind).
	local simBefore = timeMs(40, function()
		for i = 1, zN do
			local z = foes[i]
			Interp.chase(z.fromX, z.toX, 1 / 60, 14)
			Interp.chase(z.fromY, z.toY, 1 / 60, 14)
		end
		Stance.drive(driveIn)
	end)
	local simAfter = timeMs(40, function()
		for i = 1, zN do
			local z = foes[i]
			Interp.at(z.fromX, z.toX, z.fromT, z.toT, now, delay)
			Interp.at(z.fromY, z.toY, z.fromT, z.toT, now, delay)
		end
		Stance.drive(driveIn)
	end)

	-- dye: one sheet per frame (old) vs finish the queue up front (Load).
	local sheetsLeft = 12
	local dyeBefore = timeMs(12, function()
		sheetsLeft = math.max(0, sheetsLeft - 1)
		local acc = 0
		for i = 1, 400 do
			acc += i
		end
		local _ = acc + sheetsLeft
	end)
	local dyeAfter = timeMs(40, function()
		-- Load already finished the job; play is a busy() check.
		local _ = sheetsLeft == 0
	end)

	local partyBefore = timeMs(20, function()
		for p = 1, partyN do
			Doll.plan({
				face = math.pi * 0.5,
				stride = 0.4,
				clock = now,
				still = false,
				bobWalk = true,
				cid = classes[p],
				hp = 100,
				partyIndex = p - 1,
				weaponId = "iron_sword",
			}, DollPose.newState(), { className = classes[p], feminine = false, tier = 1 })
		end
	end)
	local partyAfter = timeMs(20, function()
		for p = 1, partyN do
			Doll.plan({
				face = math.pi * 0.5,
				stride = 0.4,
				clock = now,
				still = false,
				bobWalk = true,
				cid = classes[p],
				hp = 100,
				partyIndex = p - 1,
				weaponId = "iron_sword",
			}, dollState[p], { className = classes[p], feminine = false, tier = 1 })
		end
	end)

	Vision.reset()
	local visBefore = timeMs(8, function()
		local fresh: { Vision.Eye } = {}
		for i, e in eyes do
			fresh[i] = { x = e.x, y = e.y, face = e.face, ctrl = e.ctrl, hp = e.hp, light = e.light, mz = e.mz }
		end
		Vision.compute(fresh, 0)
		Vision.fadeAround(72.5, 72.5, 28, 1 / 12)
		Vision.strips(72.5, 72.5, 0.2, 0)
	end)
	local visAfter = timeMs(8, function()
		Vision.compute(eyes, 0)
		Vision.fadeAround(72.5, 72.5, 28, 1 / 12)
		Vision.strips(72.5, 72.5, 0.2, 0)
	end)

	-- zom: old walk-cell name + a per-foe table, plus the real pic pick; after is pic only.
	local zomBefore = timeMs(20, function()
		for i = 1, zN do
			local z = foes[i]
			local _ = FoePose.pic(z)
			local n = math.floor(z.walked * 8) % 8
			local _unused = { name = `foe{z.look}_00_w{n}`, x = z.fromX, y = z.fromY }
			Pose.zombieWalk(z.walked, 0.02)
		end
	end)
	local zomAfter = timeMs(20, function()
		for i = 1, zN do
			local z = foes[i]
			FoePose.pic(z)
			Pose.zombieWalk(z.walked, 0.02)
		end
	end)

	-- fx: a tiny table per speck vs two reused lists (BulkMoveTo payload).
	local specks = 40
	local fxBefore = timeMs(40, function()
		for i = 1, specks do
			local speck = { x = i * 0.01, y = 0.2, z = i * 0.02 }
			local _ = speck.x + speck.y + speck.z
		end
	end)
	local fxMoved = table.create(specks)
	local fxFrames = table.create(specks)
	local fxAfter = timeMs(40, function()
		table.clear(fxMoved)
		table.clear(fxFrames)
		for i = 1, specks do
			fxMoved[i] = i
			fxFrames[i] = i * 0.01
		end
		local _ = fxMoved[specks] + fxFrames[specks]
	end)

	local live = zN + WarmPool.dolls(partyN)
	local flushBefore = timeMs(30, function()
		local moved = {}
		local frames = {}
		for i = 1, live do
			table.insert(moved, i)
			table.insert(frames, i)
		end
		local _ = moved[live] + frames[live]
	end)
	local inWorld = table.create(live)
	local inWorldCf = table.create(live)
	local flushAfter = timeMs(30, function()
		table.clear(inWorld)
		table.clear(inWorldCf)
		for i = 1, live do
			inWorld[i] = i
			inWorldCf[i] = i
		end
	end)

	local hudBefore = timeMs(40, function()
		for i = 1, 4 do
			HudView.reviveHint(i % 2 == 0, i * 0.2, 0, true, "F")
			HudView.knightRiposteOpen("knight", 0.4, 1, 1)
			HudView.executionPrompt(";", false)
		end
		local _ = string.format("PERF  %.0f fps  %.1f ms", 53, 18.8)
	end)
	local hudAfter = timeMs(40, function()
		for i = 1, 4 do
			HudView.reviveHint(i % 2 == 0, i * 0.2, 0, true, "F")
			HudView.knightRiposteOpen("knight", 0.4, 1, 1)
			HudView.executionPrompt(";", false)
		end
	end)

	-- Pool growth hitch: mint 250 mid-fight vs fill during Load.
	local grew = WarmPool.growThenFight(zN, 1, zN)
	local warmed = WarmPool.warmThenFight(WarmPool.playPanels(partyN), 1, zN)
	assert(grew.made == zN, "old path mints the horde on first sight")
	assert(warmed.made == WarmPool.playPanels(partyN), "Load mints the budget once")
	assert(warmed.made >= zN)

	SheetSize.reset()
	SheetSize.bind(dummySheetSize)
	local naiveN, uniqueN = PerfBench.sheetLookups()
	local tNaive = timeMs(1, function()
		for _, p in Atlas.pics do
			SheetSize.get(p[1])
		end
	end)
	SheetSize.reset()
	SheetSize.bind(dummySheetSize)
	local tUnique = timeMs(1, function()
		for _, n in SheetSize.uniqueSheets(Atlas.pics) do
			SheetSize.get(n)
		end
	end)
	assert(uniqueN < naiveN / 8, "unique sheets are a slice of picture lookups")
	assert(tUnique <= tNaive * 1.5 + 2, "cached unique-sheet pass is not slower")

	local rows = {
		row("sim", simBefore, simAfter),
		row("dye", dyeBefore, dyeAfter),
		row("party", partyBefore, partyAfter),
		row("vis", visBefore, visAfter),
		row("zom", zomBefore, zomAfter),
		row("fx", fxBefore, fxAfter),
		row("flush", flushBefore, flushAfter),
		row("hud", hudBefore, hudAfter),
	}
	return {
		rows = rows,
		wave = wave,
		zombies = zN,
		party = partyN,
		panels = WarmPool.playPanels(partyN),
	}
end

function PerfBench.print(r: Report)
	print(string.format(
		"perfbench wave %d  %d zombies  %d party  Load panels %d  (Luau CLI, not Studio F3)",
		r.wave,
		r.zombies,
		r.party,
		r.panels
	))
	print(string.format("%-8s %10s %10s", "section", "before ms", "after ms"))
	local bSum, aSum = 0, 0
	for _, row in r.rows do
		print(string.format("%-8s %10.4f %10.4f", row.name, row.before, row.after))
		bSum += row.before
		aSum += row.after
	end
	print(string.format("%-8s %10.4f %10.4f", "total", bSum, aSum))
	print(string.format("Waves.alive(%d) = %d  maxAlive = %d", r.wave, Waves.alive(r.wave), WarmPool.zombies()))
end

return PerfBench
