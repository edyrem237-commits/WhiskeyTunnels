--!strict
-- Party fall drawing numbers from js/59-falls.js. Rules stay in Game / js/43-downed.js.
local DollPose = require("./DollPose")

local FallPose = {}

export type Pose = {
	roll: number,
	lie: number,
	crouch: number,
	hop: number,
	lean: number,
	head: number,
	step: number,
	a: { number },
	b: { number },
	mood: string?,
}

local STAND: Pose = { roll = 0, lie = 0, crouch = 0, hop = 0, lean = 0, head = 0, step = 0, a = { 30, -62 }, b = { -30, -62 } }
local REEL: Pose = { roll = 0.2, lie = 0, crouch = 0.1, hop = 5, lean = 0.24, head = -0.34, step = 0.7, a = { 52, -112 }, b = { -46, -104 } }
local KNEEL: Pose = { roll = 0.05, lie = 0, crouch = 1.7, hop = 0, lean = 0.12, head = 0.26, step = 0.2, a = { 22, -46 }, b = { -24, -38 } }
local LIE: Pose = { roll = 1.5, lie = 1, crouch = 0.5, hop = 0, lean = 0.08, head = 0.1, step = 0.45, a = { 30, -100 }, b = { 4, -64 } }
local SIT: Pose = { roll = 0.42, lie = 0.35, crouch = 1.7, hop = 0, lean = -0.1, head = -0.12, step = 0.3, a = { 34, -52 }, b = { 4, -64 } }
local GASP: Pose = { roll = 1.24, lie = 0.9, crouch = 0.7, hop = 1, lean = -0.22, head = -0.4, step = 0.6, a = { -86, -118 }, b = { 6, -70 } }
local DEAD: Pose = { roll = 1.62, lie = 1, crouch = 0.15, hop = 0, lean = 0.04, head = 0.3, step = 0.25, a = { 44, -128 }, b = { 34, -58 } }

local function clamp(x: number, a: number, b: number): number
	return DollPose.clamp(x, a, b)
end

local function ease(k: number): number
	return k * k * (3 - 2 * k)
end

local function inn(k: number): number
	return k * k
end

local function mix(p: Pose, q: Pose, k: number): Pose
	local function at(u: number, v: number): number
		return u + (v - u) * k
	end
	return {
		roll = at(p.roll, q.roll),
		lie = at(p.lie, q.lie),
		crouch = at(p.crouch, q.crouch),
		hop = at(p.hop, q.hop),
		lean = at(p.lean, q.lean),
		head = at(p.head, q.head),
		step = at(p.step, q.step),
		a = { at(p.a[1], q.a[1]), at(p.a[2], q.a[2]) },
		b = { at(p.b[1], q.b[1]), at(p.b[2], q.b[2]) },
		mood = p.mood,
	}
end

local function seg(t: number, a: number, b: number): number
	return clamp((t - a) / (b - a), 0, 1)
end

type Key = { number | Pose | ((number) -> number) }

local function along(keys: { { any } }, t: number): Pose
	local i = 1
	while i < #keys - 1 and t >= keys[i + 1][1] do
		i += 1
	end
	local t0, p = keys[i][1], keys[i][2]
	local t1, q, how = keys[i + 1][1], keys[i + 1][2], keys[i + 1][3]
	local k = seg(t, t0, t1)
	if type(how) == "function" then
		k = (how :: (number) -> number)(k)
	else
		k = ease(k)
	end
	return mix(p, q, k)
end

local function bounce(p: Pose, t: number, at: number): Pose
	local k = seg(t, at, at + 0.26)
	if k > 0 and k < 1 then
		p.hop += math.sin(math.pi * k) * 6
		p.roll -= math.sin(math.pi * k) * 0.12
	end
	return p
end

function FallPose.knocked(t: number): Pose
	local p = along({
		{ 0, STAND },
		{ 0.16, REEL },
		{ 0.5, KNEEL },
		{ 0.64, KNEEL },
		{ 0.92, LIE, inn },
		{ 9, LIE },
	}, t)
	p.mood = "hurt"
	return bounce(p, t, 0.92)
end

function FallPose.dying(t: number, left: number): Pose
	local p = mix(LIE, LIE, 0)
	local breath = math.sin(t * (2 + left * 3.2))
	local turn = (t % 5) / 5
	local push = math.sin(math.pi * seg(turn, 0.1, 0.48)) * (0.15 + left * 0.85)
	local cough = if turn > 0.66 and turn < 0.84 then math.sin(t * 34) * (0.3 + left * 0.7) else 0
	local shake = math.sin(t * 41) * push
	p.lean += breath * 0.035 + cough * 0.05 - push * 0.16
	p.head += breath * 0.03 + cough * 0.09 - push * 0.3 + (1 - left) * 0.14
	p.roll -= push * 0.3 - shake * 0.012
	p.crouch += push * 0.5 + cough * 0.06
	p.step += math.sin(t * 1.3) * 0.12 * left + push * 0.3
	p.a = { p.a[1] - push * 14 + shake * 1.5, p.a[2] - push * 72 + breath }
	p.b = { p.b[1] + breath * 1.5 + cough * 3, p.b[2] + breath }
	p.mood = if cough ~= 0 or push > 0.35 or (left < 0.2 and turn > 0.5) then "hurt" else "low health"
	return p
end

function FallPose.lifted(p: Pose, k: number): Pose
	local q = mix(p, SIT, ease(k))
	q.mood = if k > 0.45 then "low health" else p.mood
	return q
end

function FallPose.lastBreath(t: number): Pose
	local p = along({
		{ 0, LIE },
		{ 0.6, GASP },
		{ 1.05, GASP },
		{ 1.38, DEAD, inn },
		{ 9, DEAD },
	}, t)
	if t < 1.05 then
		p.a[1] += math.sin(t * 38) * 2.5 * seg(t, 0.2, 0.7)
	end
	p.mood = if t < 0.3 then "hurt" elseif t < 1.1 then "low health" else "death"
	return bounce(p, t, 1.38)
end

function FallPose.lastStand(t: number): Pose
	local p = along({
		{ 0, STAND },
		{ 0.18, REEL },
		{ 0.55, KNEEL },
		{ 1.35, KNEEL },
		{ 1.72, DEAD, inn },
		{ 9, DEAD },
	}, t)
	if t > 0.55 and t < 1.35 then
		local k = math.sin(math.pi * seg(t, 0.55, 1.35))
		p.roll -= k * 0.12
		p.head -= k * 0.5
	end
	p.mood = if t < 0.6 then "hurt" elseif t < 1.4 then "low health" else "death"
	return bounce(p, t, 1.72)
end

FallPose.STAND = STAND
FallPose.LIE = LIE
FallPose.SIT = SIT

return FallPose
