--!strict
-- Written by tools/roblox-game.js from the web game. Don't edit by hand.
return {
	knight = {
		className = "Galvanian Knight",
		tree = {
			nodes = {
				{
					id = 1,
					x = 50,
					y = 52,
					name = "Knightly Oath",
					level = 1,
					entry = "Choose a path below.",
				},
				{
					id = 10,
					x = 50,
					y = 28,
					name = "Cover",
					level = 3,
					key = "warden.cover",
					entry = "Passive: Cover — While you block, allies behind you take less damage from attacks in front of you.",
				},
				{
					id = 11,
					x = 50,
					y = 12,
					name = "Arrow Parry",
					level = 10,
					key = "warden.arrowParry",
					entry = "Passive: Arrow Parry — A timed block sends enemy arrows and bolts back at the shooter.",
				},
				{
					id = 12,
					x = 50,
					y = 4,
					name = "Last Stand",
					level = 18,
					key = "warden.lastStand",
					entry = "Passive: Last Stand — Survive one killing blow automatically. Recharges each wave, each dungeon floor, or after 3 minutes.",
				},
				{
					id = 20,
					x = 12,
					y = 40,
					name = "Sweeping ender",
					level = 3,
					key = "vanguard.sweepingEnder",
					entry = "Passive: Sweeping ender — Your combo finisher sweeps in a circle around you.",
				},
				{
					id = 21,
					x = 12,
					y = 56,
					name = "Parry shock",
					level = 10,
					key = "vanguard.parryShock",
					entry = "Passive: Parry shock — A parry also staggers nearby enemies.",
				},
				{
					id = 22,
					x = 12,
					y = 72,
					name = "Wheel strike",
					level = 18,
					key = "vanguard.wheelStrike",
					entry = "Ability [V]: Wheel strike — Spin with your sword, striking all around you while stamina lasts.",
				},
				{
					id = 30,
					x = 88,
					y = 40,
					name = "Riposte",
					level = 3,
					key = "duelist.riposte",
					entry = "Passive: Riposte — After a block stagger, counter with a two-handed thrust at 1.5× damage.",
				},
				{
					id = 31,
					x = 88,
					y = 52,
					name = "Execution",
					level = 10,
					key = "duelist.execution",
					entry = "Ability: Execution — Finish stunned foes below 30% health. Restores stamina on kill.",
				},
				{
					id = 32,
					x = 88,
					y = 64,
					name = "Sword Flurry",
					level = 18,
					key = "duelist.swordFlurry",
					entry = "Ability [V]: Sword Flurry — A 2s burst of fast sword thrusts at reduced damage; parries extend the burst.",
				},
				{
					id = 33,
					x = 88,
					y = 86,
					name = "Dual Wield",
					level = 8,
					key = "duelist.dualWield",
					entry = "Ability [V]: Dual Wield — +35% attack speed while toggled; each hand swings for 75% damage.",
				},
			},
			links = {
				{
					from = 1,
					to = 10,
				},
				{
					from = 1,
					to = 20,
				},
				{
					from = 1,
					to = 30,
				},
				{
					from = 10,
					to = 11,
				},
				{
					from = 11,
					to = 12,
				},
				{
					from = 20,
					to = 21,
				},
				{
					from = 21,
					to = 22,
				},
				{
					from = 30,
					to = 31,
				},
				{
					from = 31,
					to = 32,
				},
				{
					from = 30,
					to = 33,
				},
			},
			nextId = 40,
		},
		skills = {
			nodes = {  },
			links = {  },
		},
		notes = {
			levels = {
			},
			floors = {
			},
		},
	},
}
