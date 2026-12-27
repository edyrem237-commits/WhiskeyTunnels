--!strict
--!native
--!optimize 2
-- Tile vision as in js/05-physics.js visionRange / computeVis and js/12-render.js fogA / fadeFog.
-- Lighting.Fog* is only distant haze (Look.haze). This module is gameplay FoW: vis / seen / fade.
local Field = require("./Field")
local Numbers = require("./data/Numbers")

local SIZE = Field.size
local V = (Numbers :: any).vision
local FOG_IN = 0.35
local FOG_OUT = 0.6
-- data/defaults.json items.torch.light
local TORCH = 3

local vis = table.create(SIZE * SIZE, false)
local seen = table.create(SIZE * SIZE, false)
local fade = table.create(SIZE * SIZE, 0)

local Vision = {}
Vision.TORCH = TORCH
Vision.FOG_IN = FOG_IN
Vision.FOG_OUT = FOG_OUT
Vision.size = SIZE

export type Eye = {
	x: number,
	y: number,
	face: number,
	ctrl: boolean,
	hp: number,
	light: number?,
	mz: number?,
	far: number?,
	aimTime: number?,
	aimView: number?,
}

export type Range = {
	near: number,
	ahead: number,
	sense: number,
	cosHalf: number,
}

local function index(x: number, y: number): number
	return math.clamp(y // 1, 0, SIZE - 1) * SIZE + math.clamp(x // 1, 0, SIZE - 1) + 1
end

function Vision.reset()
	for i = 1, SIZE * SIZE do
		vis[i] = false
		seen[i] = false
		fade[i] = 0
	end
end

local function clamp01(n: number): number
	return math.clamp(n, 0, 1)
end

-- Same formula as js/05-physics.js visionRange.
function Vision.range(eye: Eye, nightF: number): Range
	local lt = eye.light or 0
	local mz = eye.mz or 0
	local far = eye.far or 0
	local dusk = clamp01(nightF)
	local near = V.near + (V.nightNear - V.near) * dusk + lt + math.floor(mz) + far
	local scope = 1
	if eye.aimTime ~= nil and (eye.aimView or 0) > 0 then
		scope = 1 + (eye.aimView or 0) / V.ahead
	end
	local ahead = 0
	if eye.ctrl then
		ahead = (V.ahead + (V.nightAhead - V.ahead + (if lt > 0 then V.torchAhead else 0)) * dusk + math.floor(mz * 2.5) + far)
			* scope
	end
	local sense = math.max(2, math.round(V.sense * (1 - (if lt > 0 then 0.35 else 0.68) * dusk) + lt * (1 + 0.7 * dusk)))
		+ math.floor(mz * (if dusk > 0.05 and lt <= 0 then 1.2 else 2.5))
	return {
		near = near,
		ahead = ahead,
		sense = sense,
		cosHalf = math.cos((V.coneDegrees / 2) * math.pi / 180),
	}
end

function Vision.fogDim(nightF: number, torch: boolean): number
	local lit = if torch then V.fogTorch else V.fogNight
	return V.fogDay + (lit - V.fogDay) * clamp01(nightF)
end

function Vision.fogA(v: number, dim: number): number
	return dim + (1 - dim) * math.clamp(v, 0, 1)
end

-- Overlay Transparency: 0 = opaque dark, 1 = clear. Unseen is black.
-- Night wash matches js/12-render.js rgba(4,6,16, 0.2|0.34 * nf) on the canvas, not Lighting fog.
function Vision.overlayT(isSeen: boolean, fadeV: number, dim: number, nightTint: number): number
	if not isSeen then
		return 0
	end
	return Vision.fogA(fadeV, dim) * (1 - clamp01(nightTint))
end

function Vision.nightTint(nightF: number, torch: boolean): number
	return (if torch then 0.2 else 0.34) * clamp01(nightF)
end

-- A wall is visible on the side that faces the eye (web losZ facing offset).
local function los(ex: number, ey: number, tx: number, ty: number): boolean
	local cx, cy = tx + 0.5, ty + 0.5
	if Field.solid(cx, cy) then
		cx += math.sign(ex - cx) * 0.45
		cy += math.sign(ey - cy) * 0.45
	end
	return Field.clear(ex, ey, cx, cy)
end

function Vision.compute(party: { Eye }, nightF: number)
	for i = 1, SIZE * SIZE do
		vis[i] = false
	end
	for _, m in party do
		if m.hp <= 0 then
			continue
		end
		local r = Vision.range(m, nightF)
		local R = math.ceil(math.max(r.near, r.ahead))
		local fx, fy = math.cos(m.face), math.sin(m.face)
		local px, py = math.floor(m.x), math.floor(m.y)
		for ty = math.max(0, py - R), math.min(SIZE - 1, py + R) do
			for tx = math.max(0, px - R), math.min(SIZE - 1, px + R) do
				local dx, dy = tx + 0.5 - m.x, ty + 0.5 - m.y
				local d2 = dx * dx + dy * dy
				if d2 > r.near * r.near then
					if not m.ctrl or r.ahead <= 0 then
						continue
					end
					if d2 > r.ahead * r.ahead then
						continue
					end
					local d = math.sqrt(d2)
					if d > 1e-6 and dx * fx + dy * fy <= d * r.cosHalf then
						continue
					end
				end
				if los(m.x, m.y, tx, ty) then
					local i = ty * SIZE + tx + 1
					vis[i] = true
					seen[i] = true
				end
			end
		end
	end
end

function Vision.fadeAround(cx: number, cy: number, radius: number, dt: number)
	local R = math.ceil(radius)
	local px, py = math.floor(cx), math.floor(cy)
	for ty = math.max(0, py - R), math.min(SIZE - 1, py + R) do
		for tx = math.max(0, px - R), math.min(SIZE - 1, px + R) do
			local i = ty * SIZE + tx + 1
			local goal = if vis[i] then 1 else 0
			local t = if goal > fade[i] then FOG_IN else FOG_OUT
			fade[i] += (goal - fade[i]) * math.min(1, dt / t)
		end
	end
end

function Vision.lit(x: number, y: number): boolean
	return vis[index(x, y)] == true
end

function Vision.explored(x: number, y: number): boolean
	return seen[index(x, y)] == true
end

function Vision.fadeAt(x: number, y: number): number
	return fade[index(x, y)] or 0
end

return Vision
