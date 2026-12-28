--!strict
-- Review proofs: Islands isometric from IslandPaint+prefabs, atlas cells (body film only), cropped airships.
-- Not Studio. tools/roblox-review-previews.js turns stdout into labeled PNGs.
local Atlas = require("./src/shared/data/Atlas")
local Pixels = require("./src/shared/Pixels")
local Field = require("./src/shared/Field")
local Maps = require("./src/shared/Maps")
local IslandPaint = require("./src/shared/IslandPaint")
local IslandLook = require("./src/shared/IslandLook")
local IslandPrefabs = require("./src/shared/IslandPrefabs")
local Ships = require("./src/shared/Ships")
local Config = require("./src/shared/Config")

Field.load(Maps.get("islands"))
IslandPaint.rebuild()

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

local function crop(name: string, cw: number?, ch: number?): (number, number, string)
	local p = Atlas.pics[name]
	assert(p, name)
	local sheet, px = sheetOf(p[1])
	local x0, y0 = p[2], p[3]
	local w = if cw then math.min(cw, p[4]) else p[4]
	local h = if ch then math.min(ch, p[5]) else p[5]
	local parts = table.create(w * h)
	local i = 1
	for y = y0, y0 + h - 1 do
		for x = x0, x0 + w - 1 do
			local src = (y * sheet.width + x) * 4
			local r, g, b, a = buffer.readu8(px, src), buffer.readu8(px, src + 1), buffer.readu8(px, src + 2), buffer.readu8(px, src + 3)
			if a < 40 then
				r, g, b = 28, 30, 36
			end
			parts[i] = string.char(r, g, b)
			i += 1
		end
	end
	return w, h, table.concat(parts)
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

local HW, HH, ZPX = 44, 22, 44
local STEP = Config.step

local function emitRgb(name: string, w: number, h: number, rgb: buffer)
	local parts = table.create(w * h)
	local i = 1
	for n = 0, w * h - 1 do
		parts[i] = string.char(buffer.readu8(rgb, n * 3), buffer.readu8(rgb, n * 3 + 1), buffer.readu8(rgb, n * 3 + 2))
		i += 1
	end
	print(`IMAGE {name} {w} {h}`)
	print(toHex(table.concat(parts)))
end

local function plot(buf: buffer, w: number, h: number, x: number, y: number, r: number, g: number, b: number)
	if x < 0 or y < 0 or x >= w or y >= h then
		return
	end
	local i = (y * w + x) * 3
	buffer.writeu8(buf, i, math.clamp(r, 0, 255) // 1)
	buffer.writeu8(buf, i + 1, math.clamp(g, 0, 255) // 1)
	buffer.writeu8(buf, i + 2, math.clamp(b, 0, 255) // 1)
end

local function fillTri(
	buf: buffer,
	W: number,
	H: number,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	x3: number,
	y3: number,
	r: number,
	g: number,
	b: number
)
	local minx = math.max(0, math.floor(math.min(x1, x2, x3)))
	local maxx = math.min(W - 1, math.ceil(math.max(x1, x2, x3)))
	local miny = math.max(0, math.floor(math.min(y1, y2, y3)))
	local maxy = math.min(H - 1, math.ceil(math.max(y1, y2, y3)))
	local den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3)
	if math.abs(den) < 1e-4 then
		return
	end
	for py = miny, maxy do
		for px = minx, maxx do
			local w1 = ((y2 - y3) * (px + 0.5 - x3) + (x3 - x2) * (py + 0.5 - y3)) / den
			local w2 = ((y3 - y1) * (px + 0.5 - x3) + (x1 - x3) * (py + 0.5 - y3)) / den
			local w3 = 1 - w1 - w2
			if w1 >= -0.01 and w2 >= -0.01 and w3 >= -0.01 then
				local grain = 0.86 + ((px * 19 + py * 47) % 17) / 50
				plot(buf, W, H, px, py, r * grain, g * grain, b * grain)
			end
		end
	end
end

local function fillQuad(
	buf: buffer,
	W: number,
	H: number,
	ax: number,
	ay: number,
	bx: number,
	by: number,
	cx: number,
	cy: number,
	dx: number,
	dy: number,
	r: number,
	g: number,
	b: number
)
	fillTri(buf, W, H, ax, ay, bx, by, cx, cy, r, g, b)
	fillTri(buf, W, H, ax, ay, cx, cy, dx, dy, r, g, b)
end

local function iso(x: number, y: number, z: number): (number, number)
	return (x - y) * HW, (x + y) * HH - z * ZPX
end

local function renderCam(name: string, camX: number, camY: number, W: number, H: number)
	local buf = buffer.create(W * H * 3)
	for i = 0, W * H * 3 - 1, 3 do
		buffer.writeu8(buf, i, 18)
		buffer.writeu8(buf, i + 1, 28)
		buffer.writeu8(buf, i + 2, 40)
	end
	local originX, originY = iso(camX, camY, Field.height(camX, camY))
	local ox, oy = W * 0.5 - originX, H * 0.55 - originY
	-- Ground: each screen pixel -> world XY (flat iso, then lift by tile height).
	for py = 0, H - 1 do
		for px = 0, W - 1 do
			local sx, sy = px - ox, py - oy
			local x = (sx / HW + sy / HH) * 0.5
			local y = (sy / HH - sx / HW) * 0.5
			if x >= 0 and y >= 0 and x < Field.size and y < Field.size then
				local hz = Field.height(x, y)
				local sy2 = sy + hz * ZPX
				local x2 = (sx / HW + sy2 / HH) * 0.5
				local y2 = (sy2 / HH - sx / HW) * 0.5
				if x2 >= 0 and y2 >= 0 and x2 < Field.size and y2 < Field.size then
					local r, g, b = IslandPaint.rgbAt(x2, y2)
					plot(buf, W, H, px, py, r // 1, g // 1, b // 1)
				end
			end
		end
	end
	-- Prefab boxes as filled isometric prisms (the Roblox World parts, original prefabs.json colours).
	type Drawn = { x0: number, y0: number, w: number, d: number, z0: number, z1: number, r: number, g: number, b: number }
	local drawn: { Drawn } = {}
	for _, p in IslandLook.pieces() do
		local boxes = IslandPrefabs.boxes(p.id)
		local high = Field.height(p.x, p.y)
		local rot = p.rot or 0
		for _, b in boxes do
			local x, y, w, d = b.x, b.y, b.w, b.d
			if rot % 2 == 1 then
				x, y, w, d = b.y, b.x, b.d, b.w
			end
			table.insert(drawn, {
				x0 = p.x + x,
				y0 = p.y + y,
				w = w,
				d = d,
				z0 = high + b.z,
				z1 = high + b.z + math.max(0.04, b.h),
				r = b.r,
				g = b.g,
				b = b.b,
			})
		end
	end
	table.sort(drawn, function(a, b)
		return (a.x0 + a.y0 + a.z0) < (b.x0 + b.y0 + b.z0)
	end)
	for _, b in drawn do
		local x0, y0, w, d = b.x0, b.y0, b.w, b.d
		local z0, z1 = b.z0, b.z1
		local function P(x: number, y: number, z: number): (number, number)
			local sx, sy = iso(x, y, z)
			return sx + ox, sy + oy
		end
		local t1x, t1y = P(x0, y0, z1)
		local t2x, t2y = P(x0 + w, y0, z1)
		local t3x, t3y = P(x0 + w, y0 + d, z1)
		local t4x, t4y = P(x0, y0 + d, z1)
		fillQuad(buf, W, H, t1x, t1y, t2x, t2y, t3x, t3y, t4x, t4y, b.r + 18, b.g + 14, b.b + 8)
		local y1x, y1y = P(x0, y0 + d, z0)
		local y2x, y2y = P(x0 + w, y0 + d, z0)
		local y3x, y3y = P(x0 + w, y0 + d, z1)
		local y4x, y4y = P(x0, y0 + d, z1)
		fillQuad(buf, W, H, y1x, y1y, y2x, y2y, y3x, y3y, y4x, y4y, b.r * 0.72, b.g * 0.72, b.b * 0.72)
		local x1x, x1y = P(x0 + w, y0, z0)
		local x2x, x2y = P(x0 + w, y0 + d, z0)
		local x3x, x3y = P(x0 + w, y0 + d, z1)
		local x4x, x4y = P(x0 + w, y0, z1)
		fillQuad(buf, W, H, x1x, x1y, x2x, x2y, x3x, x3y, x4x, x4y, b.r * 0.55, b.g * 0.55, b.b * 0.55)
	end
	emitRgb(name, W, H, buf)
end

renderCam("roblox-islands-dock-gameplay", 118, 38, 640, 400)
renderCam("roblox-islands-home-gameplay", 86.5, 39.5, 640, 400)

local function emit(name: string, pic: string, cw: number?, ch: number?)
	if not Atlas.pics[pic] then
		return
	end
	local w, h, raw = crop(pic, cw, ch)
	print(`FRAME {name} {pic} {w} {h}`)
	print(toHex(raw))
end

-- Body films only (default hair is already painted on). Dir 2 = toward camera-right.
for _, pic in {
	"idle_0",
	"idle_2",
	"idle_4",
	"idle_6",
	"crouch_2",
	"slide_2",
	"mage_idle_2",
	"mage_idle_6",
	"mage_crouch_2",
	"cleric_idle_2",
	"cleric_crouch_2",
	"barbarian_idle_2",
	"barbarian_crouch_2",
	"ranger_idle_2",
	"ranger_crouch_2",
	"engineer_idle_2",
	"bard_idle_2",
	"fidle_2",
	"fcrouch_2",
	"fslide_2",
} do
	emit("hair-body", pic)
end
emit("hair-custom", "hair_m_long_2")
emit("hair-default", "hair_m_spiky_2")

for _, kind in { "small", "pirate", "afloat", "large" } do
	for _, dir in { 0, 4, 8, 12 } do
		local name = `ship_{kind}_{dir}`
		local pic = Atlas.pics[name]
		local art = Ships.art(kind, dir)
		if pic and art then
			local hullW, hullH = Ships.hullPacked(art, pic)
			emit(`ship-hull-{kind}-{dir}`, name, math.floor(hullW + 0.5), math.floor(hullH + 0.5))
		end
	end
end
emit("ship-full-large-0", "ship_large_0")
emit("char-idle", "idle_2")
print("ok")
