--!strict
-- After ~ the parked Knight is `m.ai` on web and runs the same updateMember path as a companion
-- (js/11-update.js + js/53-companionai.js): block telegraphed bites, fall back when low, use items,
-- keepFoe, close-band melee, formation on `ctrl`. Scratch mind/kit only for that tick — the Knight
-- is still the player object (`not m.mind`) so leaderOf and portraits keep working.
local Common = require("./Common")
local Companion = require("./Companion")
local Gear = require("./Gear")
local Numbers = require("./data/Numbers")

type Member = Common.Member
type Run = Common.Run
type Rules = Common.Rules
type Kit = Common.Kit

local KnightAuto = {}

local function autoKit(m: Member): Kit
	local K = Numbers.knight
	local w = Gear.item(Gear.weaponOf(m))
	local reach = 1.62
	if w and type((w :: any).reach) == "number" then
		reach = (w :: any).reach
	end
	return {
		name = "Knight",
		size = K.size,
		distance = "close",
		melee = true,
		blockCost = K.blockCost,
		swingCost = K.swingCost,
		reach = reach,
		charge = 0,
		hpPerLevel = K.hpPerLevel,
		staminaPerLevel = K.staminaPerLevel,
		manaPerLevel = 0,
		bandages = 3,
		potions = 0,
		levels = {},
		combo = m.swing.combo,
	}
end

function KnightAuto.act(run: Run, rules: Rules, m: Member, leader: Member, dt: number)
	if not m.auto or m.kit or not Common.standing(m) or m.down > 0 or m.stun > 0 then
		return
	end
	local any = m :: any
	if type(any._autoMind) ~= "table" then
		any._autoMind = Companion.mind("knight")
	end
	local oldMind, oldKit = m.mind, m.kit
	any.mind = any._autoMind
	any.kit = autoKit(m)
	local ok, err = pcall(function()
		Companion.tick(run, rules, m, dt, false)
		Companion.act(run, rules, m, dt, leader)
	end)
	any.mind = oldMind
	any.kit = oldKit
	if not ok then
		error(err)
	end
end

return KnightAuto
