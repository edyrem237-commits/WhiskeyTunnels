--!strict
-- Simulated paper-doll contact sheet (not Studio). tools/roblox-doll-contact.js → PNG.
-- Knight idle in 8 directions + a south sword swing. Layer blit uses Doll.plan.
local Atlas = require("./src/shared/data/Atlas")
local Doll = require("./src/shared/Doll")
local DollPose = require("./src/shared/DollPose")
local Pixels = require("./src/shared/Pixels")
local WeaponPose = require("./src/shared/WeaponPose")

local sheets: { [number]: Pixels.Sheet } = {}
local pixels: { [number]: buffer } = {}
local function sheetOf(n: number): (Pixels.Sheet, buffer)
	if not sheets[n] then
		local sheet: Pixels.Sheet = (require :: any)("./src/shared/data/Sheet" .. n)
		local px = Pixels.unpack(sheet, function(part: number)
			return (require :: any)("./src/shared/data/Sheet" .. n .. "Part" .. part)
		end)
		sheets[n] = sheet
		pixels[n] = px
	end
	return sheets[n], pixels[n]
end

local CW, CH = 128, 192
local PAD = 10
local BG = { 32, 34, 40 }

local DIRS: { { string | number } } = {
	{ "S", math.pi * 0.5 },
	{ "SW", math.pi * 0.75 },
	{ "W", math.pi },
	{ "NW", -math.pi * 0.75 },
	{ "N", -math.pi * 0.5 },
	{ "NE", -math.pi * 0.25 },
	{ "E", 0 },
	{ "SE", math.pi * 0.25 },
}

local function planOf(face: number, stride: number, still: boolean, atk: any?, crouch: number?): Doll.Plan
	return Doll.plan({
		face = face,
		stride = stride,
		clock = if still then 1.6 else 0.35,
		still = still,
		partyIndex = 0,
		hp = 1,
		weaponId = "iron_sword",
		atk = atk,
		crouch = crouch,
	}, DollPose.newState(), { className = "knight", feminine = false, tier = 1 })
end

-- Per-cell composite, then stamp onto the sheet.
local function drawCell(face: number, stride: number, still: boolean, atk: any?, crouch: number?): buffer
	local cell = buffer.create(CW * CH * 4)
	for i = 0, CW * CH - 1 do
		buffer.writeu8(cell, i * 4, BG[1])
		buffer.writeu8(cell, i * 4 + 1, BG[2])
		buffer.writeu8(cell, i * 4 + 2, BG[3])
		buffer.writeu8(cell, i * 4 + 3, 255)
	end
	local plan = planOf(face, stride, still, atk, crouch)
	for _, L in plan.layers do
		if L.kind == "smear" then
			local c, s = math.cos(L.angle), math.sin(L.angle)
			local half = L.sx * 0.5
			local thick = math.max(0.8, math.abs(L.sy) * 0.5)
			local see = math.clamp(L.alpha or 0.55, 0, 1)
			for t = -half, half, 0.7 do
				for u = -thick, thick, 0.7 do
					local x = math.floor(L.px + t * c - u * s + 0.5)
					local y = math.floor(L.py + t * s + u * c + 0.5)
					if x >= 0 and x < CW and y >= 0 and y < CH then
						local i = (y * CW + x) * 4
						local r = buffer.readu8(cell, i)
						local g = buffer.readu8(cell, i + 1)
						local b = buffer.readu8(cell, i + 2)
						buffer.writeu8(cell, i, math.floor(r * (1 - see) + 217 * see))
						buffer.writeu8(cell, i + 1, math.floor(g * (1 - see) + 221 * see))
						buffer.writeu8(cell, i + 2, math.floor(b * (1 - see) + 224 * see))
					end
				end
			end
			continue
		end
		if string.find(L.kind, "weapon", 1, true) and not WeaponPose.picOk(L.pic) then
			continue
		end
		local rec = Atlas.pics[L.pic]
		if not rec then
			continue
		end
		local sheet, px = sheetOf(rec[1])
		local x0, y0, w, h = rec[2], rec[3], rec[4], rec[5]
		local originX = L.ox or rec[6]
		local originY = L.oy or rec[7]
		local ca, sa = math.cos(L.angle), math.sin(L.angle)
		for cy = 0, h - 1 do
			for cx = 0, w - 1 do
				local src = ((y0 + cy) * sheet.width + (x0 + cx)) * 4
				local a = buffer.readu8(px, src + 3)
				if a < 40 then
					continue
				end
				local dx = (cx - originX) * L.sx
				local dy = (cy - originY) * L.sy
				local x = math.floor(L.px + dx * ca - dy * sa + 0.5)
				local y = math.floor(L.py + dx * sa + dy * ca + 0.5)
				if x < 0 or x >= CW or y < 0 or y >= CH then
					continue
				end
				local k = a / 255
				local i = (y * CW + x) * 4
				local r = buffer.readu8(px, src)
				local g = buffer.readu8(px, src + 1)
				local b = buffer.readu8(px, src + 2)
				buffer.writeu8(cell, i, math.floor(buffer.readu8(cell, i) * (1 - k) + r * k))
				buffer.writeu8(cell, i + 1, math.floor(buffer.readu8(cell, i + 1) * (1 - k) + g * k))
				buffer.writeu8(cell, i + 2, math.floor(buffer.readu8(cell, i + 2) * (1 - k) + b * k))
			end
		end
	end
	return cell
end

local COLS = 8
local ROWS = 3 -- idle, walk, swing
local SWING_N = 5
local sheetW = COLS * CW + (COLS + 1) * PAD
local sheetH = ROWS * CH + (ROWS + 1) * PAD + 28
local rgb = buffer.create(sheetW * sheetH * 3)
for i = 0, sheetW * sheetH - 1 do
	buffer.writeu8(rgb, i * 3, 22)
	buffer.writeu8(rgb, i * 3 + 1, 24)
	buffer.writeu8(rgb, i * 3 + 2, 30)
end

local function stamp(cell: buffer, col: number, row: number)
	local ox = PAD + col * (CW + PAD)
	local oy = 28 + PAD + row * (CH + PAD)
	for y = 0, CH - 1 do
		for x = 0, CW - 1 do
			local s = (y * CW + x) * 4
			local d = ((oy + y) * sheetW + (ox + x)) * 3
			buffer.writeu8(rgb, d, buffer.readu8(cell, s))
			buffer.writeu8(rgb, d + 1, buffer.readu8(cell, s + 1))
			buffer.writeu8(rgb, d + 2, buffer.readu8(cell, s + 2))
		end
	end
end

for i, row in DIRS do
	local face = row[2] :: number
	stamp(drawCell(face, 0, true), i - 1, 0)
	stamp(drawCell(face, 1, false), i - 1, 1)
end
-- South swing across the bottom row (first 5 cells) and north swing in the last 3.
local south = math.pi * 0.5
local north = -math.pi * 0.5
local clocks = { 0.02, 0.10, 0.18, 0.26, 0.38 }
for i, t in clocks do
	stamp(drawCell(south, 0, false, { t = t, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 }), i - 1, 2)
end
stamp(drawCell(north, 0, false, { t = 0.10, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 }), 5, 2)
stamp(drawCell(north, 0, false, { t = 0.22, wind = 0.07, strike = 0.22, rec = 0.12, fig = true, n = 1 }), 6, 2)
stamp(drawCell(north, 0, true, nil, 1), 7, 2)

local HEX = { "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f" }
local function toHex(raw: string): string
	local out = table.create(#raw)
	for i = 1, #raw do
		local b = string.byte(raw, i)
		out[i] = HEX[b // 16 + 1] .. HEX[b % 16 + 1]
	end
	return table.concat(out)
end

local parts = table.create(sheetW * sheetH)
local i = 1
for n = 0, sheetW * sheetH - 1 do
	parts[i] = string.char(buffer.readu8(rgb, n * 3), buffer.readu8(rgb, n * 3 + 1), buffer.readu8(rgb, n * 3 + 2))
	i += 1
end
print(`IMAGE doll-contact {sheetW} {sheetH}`)
print(toHex(table.concat(parts)))
print("ok")
