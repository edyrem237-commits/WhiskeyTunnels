--!strict
-- Simulated Wandering Mage contact sheet (not Studio). tools/roblox-mage-contact.js → PNG.
-- Default Female mage (f_long on class film) idle in 8 directions. Layer blit uses Doll.plan.
local Atlas = require("./src/shared/data/Atlas")
local Doll = require("./src/shared/Doll")
local DollPose = require("./src/shared/DollPose")
local Looks = require("./src/shared/Looks")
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
local look = Looks.blank("Female", 1)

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

local function planOf(face: number): Doll.Plan
	return Doll.plan({
		face = face,
		stride = 0,
		clock = 1.6,
		still = true,
		partyIndex = 1,
		hp = 1,
		weaponId = "none",
	}, DollPose.newState(), {
		className = "mage",
		feminine = true,
		tier = 1,
		customHair = not Looks.hairOnFilm(look, "mage"),
		hair = look.hair,
		hairColor = Looks.hairColorOf(look, 1),
		eyes = look.eyes,
		mouth = look.mouth,
	})
end

local function drawCell(face: number): buffer
	local cell = buffer.create(CW * CH * 4)
	for i = 0, CW * CH - 1 do
		buffer.writeu8(cell, i * 4, BG[1])
		buffer.writeu8(cell, i * 4 + 1, BG[2])
		buffer.writeu8(cell, i * 4 + 2, BG[3])
		buffer.writeu8(cell, i * 4 + 3, 255)
	end
	local plan = planOf(face)
	for _, L in plan.layers do
		if L.kind == "smear" then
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
local ROWS = 1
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
	stamp(drawCell(row[2] :: number), i - 1, 0)
end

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
print(`IMAGE mage-contact {sheetW} {sheetH}`)
print(toHex(table.concat(parts)))
print("ok")
