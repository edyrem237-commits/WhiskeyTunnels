--!strict
-- Islands airships and the plank drop (js/66-airships.js, js/68-shipdrop.js). FALLS only apply here.
local Falls = require("./Falls")
local Field = require("./Field")
local Maps = require("./Maps")

export type Ship = {
	kind: string,
	x: number,
	y: number,
	z: number,
	face: number,
	drop: boolean,
	turn: number,
	fell: number,
}

export type Drop = {
	ship: number,
	exit: number,
	fall: Falls.Kind,
	t: number,
	x: number,
	y: number,
}

local HEIGHT: { [string]: number } = { small = 2.5, pirate = 2.5, afloat = 0, large = 5 }
local DROP = { climb = 0.45, walk = 0.7, plank = 1.2, sunk = 1, reach = 3 }
local GRAVITY = 24 -- MOVE.gravity
local SHIP_UP = 44 * math.sqrt(2) * math.cos(math.pi / 6)
local Z_PX = 44 -- js/01-config.js Z_PX-ish; shipExit z uses SHIP_UP / Z_PX

local function shipExits(along: { number }, off: { number }, up: number): { { a: number, b: number, z: number } }
	local z = (up * SHIP_UP) / Z_PX
	local order = { 0, 4, 2, 3, 1, 5 }
	local out = {}
	for _, k in order do
		local i = (k % 3) + 1
		table.insert(out, { a = along[i], b = if k < 3 then off[i] else -off[i], z = z })
	end
	return out
end

local EXITS = {
	small = shipExits({ -1.7, 0, 1.7 }, { 0.95, 1, 0.9 }, 1.35),
	large = shipExits({ -5.2, -0.3, 4.9 }, { 1.8, 2.05, 1.45 }, 2.65),
}

local Ships = { list = {} :: { Ship } }

function Ships.reset(list: { Ship }?)
	Ships.list = list or {}
	for _, s in Ships.list do
		s.turn = s.turn or -1
		s.fell = s.fell or 0
		if s.z == nil then
			s.z = HEIGHT[s.kind] or 2.5
		end
	end
end

function Ships.forMap(id: string?): { Ship }
	return Maps.ships(id)
end

local function shipGround(s: Ship): number
	return Field.height(s.x, s.y)
end

local function shipExit(s: Ship, k: number): { x: number, y: number, z: number, ux: number, uy: number }
	local kind = if s.kind == "large" then "large" else "small"
	local e = EXITS[kind][(k % 6) + 1]
	local c, n = math.cos(s.face), math.sin(s.face)
	local out = math.sign(e.b)
	if out == 0 then
		out = 1
	end
	return {
		x = s.x + e.a * c - e.b * n,
		y = s.y + e.a * n + e.b * c,
		z = shipGround(s) + s.z + e.z,
		ux = -n * out,
		uy = c * out,
	}
end

export type Place = { act: string, x: number, y: number, z: number, k: number, s: number }

function Ships.place(d: Drop): Place
	local s = Ships.list[d.ship]
	if not s then
		return { act = "done", x = d.x, y = d.y, z = 0, k = 1, s = 0 }
	end
	local q = shipExit(s, d.exit)
	local floor = Field.height(d.x, d.y)
	local fallT = math.sqrt(math.max(0, 2 * (q.z - floor) / GRAVITY))
	local function on(r: number, z: number): { x: number, y: number, z: number }
		return { x = q.x + q.ux * r, y = q.y + q.uy * r, z = z }
	end
	local t = d.t
	if t < DROP.climb then
		local p = on(-0.2, q.z - DROP.sunk * (1 - t / DROP.climb) ^ 1.5)
		return { act = "climb", x = p.x, y = p.y, z = p.z, k = 0, s = t }
	end
	t -= DROP.climb
	if t < DROP.walk then
		local p = on(-0.2 + ((DROP.plank + 0.2) * t) / DROP.walk, q.z)
		return { act = "walk", x = p.x, y = p.y, z = p.z, k = 0, s = t }
	end
	t -= DROP.walk
	local ending = on(DROP.plank, 0)
	local k = if fallT > 0 then math.min(1, t / fallT) else 1
	local Fslide = if d.fall == "tumble" then 1.3 elseif d.fall == "wheel" then 0.9 else 0
	local gap = math.sqrt((d.x - ending.x) ^ 2 + (d.y - ending.y) ^ 2)
	if gap < 1e-4 then
		gap = 1
	end
	local left = math.min(Fslide, gap * 0.6) / gap
	local hitX = d.x - (d.x - ending.x) * left
	local hitY = d.y - (d.y - ending.y) * left
	if k < 1 then
		return {
			act = "fall",
			k = k,
			s = t,
			x = ending.x + (hitX - ending.x) * k,
			y = ending.y + (hitY - ending.y) * k,
			z = q.z - (GRAVITY * t * t) / 2,
		}
	end
	local sLand = t - fallT
	local slid = 1 - (1 - math.min(1, sLand / 0.55)) ^ 2
	local _, _, _, done = Falls.land(d.fall, sLand)
	local lies = if d.fall == "flail" then 0.4 elseif d.fall == "ball" then 0.5 elseif d.fall == "tumble" then 0.8 else 1.15
	return {
		act = if sLand < lies then "land" else "done",
		s = sLand,
		x = hitX + (d.x - hitX) * slid,
		y = hitY + (d.y - hitY) * slid,
		z = floor,
		k = 1,
	}
end

function Ships.board(e: { x: number, y: number, r: number?, drop: Drop? }, x: number, y: number, spots: { { number } }): boolean
	local best: Ship? = nil
	local bd = math.huge
	local bestI = 0
	for i, s in Ships.list do
		if s.drop then
			local d = (s.x - x) ^ 2 + (s.y - y) ^ 2
			if d < bd then
				best, bd, bestI = s, d, i
			end
		end
	end
	if not best then
		return false
	end
	best.turn = ((best.turn or -1) + 1) % 6
	local q = shipExit(best, best.turn)
	local ex = q.x + q.ux * (DROP.plank + 0.4)
	local ey = q.y + q.uy * (DROP.plank + 0.4)
	local function far(p: { number }): number
		return (p[1] + 0.5 - ex) ^ 2 + (p[2] + 0.5 - ey) ^ 2
	end
	local under: { { number } } = {}
	local nearest = spots[1]
	local nd = math.huge
	for _, p in spots do
		local d = far(p)
		if d < DROP.reach * DROP.reach then
			table.insert(under, p)
		end
		if d < nd then
			nearest, nd = p, d
		end
	end
	local to = if #under > 0 then under[1 + math.floor(math.random() * #under)] else nearest
	if not to then
		return false
	end
	local names = Falls.names()
	best.fell = ((best.fell or 0) + 1 + math.floor(math.random() * (#names - 1))) % #names
	local slack = math.max(0, 0.48 - (e.r or 0.45)) * 2
	e.drop = {
		ship = bestI,
		exit = best.turn,
		fall = names[best.fell + 1],
		t = 0,
		x = to[1] + 0.5 + (math.random() - 0.5) * slack,
		y = to[2] + 0.5 + (math.random() - 0.5) * slack,
	}
	local p = Ships.place(e.drop)
	e.x, e.y = p.x, p.y
	return true
end

-- True while the zombie is still leaving the ship (not yet walking on its own).
function Ships.step(e: { x: number, y: number, z: number?, drop: Drop?, face: number }, dt: number): boolean
	local d = e.drop
	if not d then
		return false
	end
	d.t += dt
	local p = Ships.place(d)
	e.x, e.y, e.z = p.x, p.y, p.z
	local s = Ships.list[d.ship]
	if s then
		local q = shipExit(s, d.exit)
		e.face = math.atan2(q.uy, q.ux)
	end
	if p.act == "done" then
		e.drop = nil
		e.z = 0
		return false
	end
	return true
end

function Ships.pic(kind: string, face: number): string
	local dir = (math.round((face / (math.pi * 2)) * 16) % 16 + 16) % 16
	local names = { `ship_{kind}_{dir}`, `ship_{kind}_4`, `ship_{kind}_0` }
	-- Pose.pick is in Pose; keep this string-only so tests do not need Atlas.
	return names[1]
end

-- Web js/66-airshipart.js `at` for the four filmed headings: ox, oy, w, h of the ship drawing,
-- not the animation strip packed under it. Panels uses this so the sprite is not megazoomed.
export type Art = { ox: number, oy: number, w: number, h: number }
local ART: { [string]: { [number]: Art } } = {
	small = {
		[0] = { ox = 272, oy = 490, w = 491, h = 527 },
		[4] = { ox = 219, oy = 490, w = 491, h = 527 },
		[8] = { ox = 219, oy = 424, w = 491, h = 538 },
		[12] = { ox = 272, oy = 424, w = 491, h = 538 },
	},
	pirate = {
		[0] = { ox = 510, oy = 718, w = 967, h = 788 },
		[4] = { ox = 457, oy = 718, w = 967, h = 788 },
		[8] = { ox = 457, oy = 593, w = 967, h = 746 },
		[12] = { ox = 510, oy = 593, w = 967, h = 746 },
	},
	afloat = {
		[0] = { ox = 510, oy = 718, w = 967, h = 788 },
		[4] = { ox = 457, oy = 718, w = 967, h = 788 },
		[8] = { ox = 457, oy = 593, w = 967, h = 746 },
		[12] = { ox = 510, oy = 593, w = 967, h = 746 },
	},
	large = {
		[0] = { ox = 736, oy = 1011, w = 1303, h = 1107 },
		[4] = { ox = 567, oy = 1011, w = 1303, h = 1107 },
		[8] = { ox = 567, oy = 827, w = 1303, h = 991 },
		[12] = { ox = 736, oy = 827, w = 1303, h = 991 },
	},
}

function Ships.heading(face: number): number
	return (math.round((face / (math.pi * 2)) * 16) % 16 + 16) % 16
end

function Ships.art(kind: string, dir: number): Art?
	local set = ART[kind]
	if not set then
		return nil
	end
	local d = (dir // 1) % 16
	return set[d] or set[d - d % 4] or set[0] or set[4]
end

-- Packed pixels of the hull (not the propeller strip). p[8] is how the packer scaled the webp.
function Ships.hullPacked(art: Art, packed: { number }): (number, number)
	local k = packed[8] or 1
	local w = math.min(packed[4], art.w * k)
	local h = math.min(packed[5], art.h * k)
	return w, h
end

-- Packed atlas cells include the propeller strip under the ship, so they are ~2× too tall.
function Ships.packedTooTall(kind: string, dir: number, packedH: number): boolean
	local a = Ships.art(kind, dir)
	return a ~= nil and packedH > a.h * 1.15
end

-- js/66-airshipart.js D.parts for the four filmed headings: dest x,y,w,h then four frame x,y in the source webp.
export type Part = { x: number, y: number, w: number, h: number, fx: { number }, fy: { number } }
local PARTS: { [string]: { [number]: { Part } } } = {
	small = {
		[0] = { { x = -212, y = -182, w = 228, h = 178, fx = { 0, 228, 0, 228 }, fy = { 527, 527, 705, 705 } }, { x = 101, y = -127, w = 38, h = 43, fx = { 0, 38, 76, 114 }, fy = { 883, 883, 883, 883 } } },
		[4] = { { x = -19, y = -183, w = 231, h = 178, fx = { 0, 231, 0, 231 }, fy = { 527, 527, 705, 705 } }, { x = -139, y = -125, w = 38, h = 41, fx = { 0, 38, 76, 114 }, fy = { 883, 883, 883, 883 } } },
		[8] = { { x = -27, y = -93, w = 239, h = 190, fx = { 0, 239, 0, 239 }, fy = { 538, 538, 728, 728 } }, { x = -139, y = -95, w = 39, h = 50, fx = { 0, 39, 78, 117 }, fy = { 918, 918, 918, 918 } }, { x = 20, y = -149, w = 35, h = 25, fx = { 156, 191, 226, 261 }, fy = { 918, 918, 918, 918 } } },
		[12] = { { x = -212, y = -88, w = 238, h = 185, fx = { 0, 238, 0, 238 }, fy = { 538, 538, 723, 723 } }, { x = -56, y = -149, w = 36, h = 25, fx = { 0, 36, 72, 108 }, fy = { 908, 908, 908, 908 } }, { x = 100, y = -95, w = 39, h = 50, fx = { 144, 183, 222, 261 }, fy = { 908, 908, 908, 908 } } },
	},
	pirate = {
		[0] = { { x = -375, y = -244, w = 322, h = 285, fx = { 0, 322, 644, 0 }, fy = { 788, 788, 788, 1073 } } },
		[4] = { { x = 53, y = -244, w = 322, h = 285, fx = { 0, 322, 644, 0 }, fy = { 788, 788, 788, 1073 } } },
		[8] = { { x = -162, y = -156, w = 537, h = 300, fx = { 0, 0, 0, 0 }, fy = { 746, 1046, 1346, 1646 } } },
		[12] = { { x = -375, y = -156, w = 537, h = 300, fx = { 0, 0, 0, 0 }, fy = { 746, 1046, 1346, 1646 } } },
	},
	afloat = {
		[0] = { { x = -375, y = -244, w = 322, h = 274, fx = { 0, 322, 644, 0 }, fy = { 788, 788, 788, 1062 } } },
		[4] = { { x = 53, y = -244, w = 322, h = 274, fx = { 0, 322, 644, 0 }, fy = { 788, 788, 788, 1062 } } },
		[8] = { { x = -162, y = -156, w = 537, h = 296, fx = { 0, 0, 0, 0 }, fy = { 746, 1042, 1338, 1634 } } },
		[12] = { { x = -375, y = -156, w = 537, h = 295, fx = { 0, 0, 0, 0 }, fy = { 746, 1041, 1336, 1631 } } },
	},
	large = {
		[0] = { { x = -483, y = -468, w = 410, h = 475, fx = { 0, 410, 820, 0 }, fy = { 1107, 1107, 1107, 1582 } } },
		[4] = { { x = 73, y = -468, w = 410, h = 475, fx = { 0, 410, 820, 0 }, fy = { 1107, 1107, 1107, 1582 } } },
		[8] = { { x = -34, y = -55, w = 113, h = 148, fx = { 0, 113, 226, 339 }, fy = { 1001, 1001, 1001, 1001 } }, { x = -311, y = -194, w = 113, h = 148, fx = { 452, 565, 678, 791 }, fy = { 1001, 1001, 1001, 1001 } }, { x = -234, y = -491, w = 158, h = 189, fx = { 904, 1062, 0, 158 }, fy = { 1001, 1001, 1190, 1190 } }, { x = 374, y = -182, w = 104, h = 56, fx = { 316, 420, 524, 628 }, fy = { 1190, 1190, 1190, 1190 } }, { x = 302, y = -4, w = 130, h = 170, fx = { 732, 862, 992, 1122 }, fy = { 1190, 1190, 1190, 1190 } } },
		[12] = { { x = -472, y = -177, w = 99, h = 52, fx = { 0, 99, 198, 297 }, fy = { 991, 991, 991, 991 } }, { x = -79, y = -55, w = 113, h = 148, fx = { 396, 509, 622, 735 }, fy = { 991, 991, 991, 991 } }, { x = 198, y = -194, w = 114, h = 148, fx = { 848, 962, 1076, 0 }, fy = { 991, 991, 991, 1139 } }, { x = 76, y = -491, w = 158, h = 189, fx = { 114, 272, 430, 588 }, fy = { 1139, 1139, 1139, 1139 } }, { x = -432, y = -4, w = 130, h = 168, fx = { 746, 876, 1006, 1136 }, fy = { 1139, 1139, 1139, 1139 } } },
	},
}

function Ships.parts(kind: string, dir: number): { Part }
	local set = PARTS[kind]
	if not set then
		return {}
	end
	local d = (dir // 1) % 16
	return set[d] or set[d - d % 4] or {}
end

function Ships.partFrame(p: Part, clock: number): number
	return (clock * 8) // 1 % 4 + 1
end

function Ships.dropPose(d: Drop): (string, number, number, number)
	local p = Ships.place(d)
	local extra, squash = Falls.pose(d.fall, if p.act == "fall" then p.k else 1, d.t)
	if p.act == "fall" then
		return "fall", extra, 1, p.z
	end
	if p.act == "climb" or p.act == "walk" then
		return p.act, 0, 1, p.z
	end
	local turn, sq, crouch = Falls.land(d.fall, p.s)
	return if crouch then "land" else "fall", turn, sq, p.z
end

return Ships
