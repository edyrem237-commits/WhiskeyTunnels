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
local Orb = require("./src/shared/Orb")
local Crossbow = require("./src/shared/Crossbow")
local FireFx = require("./src/shared/FireFx")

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
	-- Tall grass: plant1 films at furnishIslands tiles (same camera as the web grass).
	local SCALE = 0.42
	for _, t in IslandPaint.grassTiles() do
		local gx, gy = t[1] + 0.5, t[2] + 0.5
		if math.abs(gx - camX) < 18 and math.abs(gy - camY) < 18 then
			local pic = if ((t[1] * 73856093) + (t[2] * 19349663)) % 2 == 0 then "plant1_0" else "plant1_1"
			local p = Atlas.pics[pic]
			if p then
				local sheet, px = sheetOf(p[1])
				local pw, ph = p[4], p[5]
				local oxp, oyp = p[6] or pw / 2, p[7] or ph
				local dw = math.max(1, math.floor(pw * SCALE))
				local dh = math.max(1, math.floor(ph * SCALE))
				local sx, sy = iso(gx, gy, Field.height(gx, gy))
				local dx0 = math.floor(sx + ox - oxp * SCALE)
				local dy0 = math.floor(sy + oy - oyp * SCALE)
				for dy = 0, dh - 1 do
					for dx = 0, dw - 1 do
						local sx0 = p[2] + math.clamp(math.floor(dx / SCALE), 0, pw - 1)
						local sy0 = p[3] + math.clamp(math.floor(dy / SCALE), 0, ph - 1)
						local src = (sy0 * sheet.width + sx0) * 4
						local a = buffer.readu8(px, src + 3)
						if a > 50 then
							plot(buf, W, H, dx0 + dx, dy0 + dy, buffer.readu8(px, src), buffer.readu8(px, src + 1), buffer.readu8(px, src + 2))
						end
					end
				end
			end
		end
	end
	emitRgb(name, W, H, buf)
end

renderCam("roblox-islands-dock-gameplay", 118, 38, 800, 500)
renderCam("roblox-islands-home-gameplay", 86.5, 39.5, 640, 400)
renderCam("roblox-islands-tower-gameplay", 103, 111, 640, 400)
local grassAt = IslandLook.grass()[1]
if grassAt then
	renderCam("roblox-islands-grass-gameplay", grassAt[1] + 0.5, grassAt[2] + 0.5, 640, 400)
end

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
emit("mage-idle", "mage_idle_2")
emit("mage-idle-back", "mage_idle_6")
emit("armor-overlay", "armor_2")
emit("armor-front", "armor_0")
emit("plant-0", "plant1_0")
emit("plant-1", "plant1_1")
for _, pic in { "fire_bolt1_2", "fire_bolt_hit1", "hit", "cast_fire" } do
	emit("burst-film", pic)
end

local function picRgba(name: string): { w: number, h: number, rgb: buffer, a: buffer }?
	local p = Atlas.pics[name]
	if not p then
		return nil
	end
	local sheet, px = sheetOf(p[1])
	local w, h = p[4], p[5]
	local rgb = buffer.create(w * h * 3)
	local a = buffer.create(w * h)
	local i = 0
	for y = p[3], p[3] + h - 1 do
		for x = p[2], p[2] + w - 1 do
			local src = (y * sheet.width + x) * 4
			buffer.writeu8(rgb, i * 3, buffer.readu8(px, src))
			buffer.writeu8(rgb, i * 3 + 1, buffer.readu8(px, src + 1))
			buffer.writeu8(rgb, i * 3 + 2, buffer.readu8(px, src + 2))
			buffer.writeu8(a, i, buffer.readu8(px, src + 3))
			i += 1
		end
	end
	return { w = w, h = h, rgb = rgb, a = a }
end

local function disk(buf: buffer, w: number, h: number, cx: number, cy: number, r: number, cr: number, cg: number, cb: number)
	local r2 = r * r
	for y = math.floor(cy - r), math.ceil(cy + r) do
		for x = math.floor(cx - r), math.ceil(cx + r) do
			local dx, dy = x + 0.5 - cx, y + 0.5 - cy
			if dx * dx + dy * dy <= r2 then
				plot(buf, w, h, x, y, cr, cg, cb)
			end
		end
	end
end

-- Mage / knight films with the actual light (trail + bob, fire vs white). Simulation.
do
	local mage = picRgba("mage_idle_2")
	if mage then
		local w, h, rgb = mage.w, mage.h, mage.rgb
		local bob = select(1, Orb.bob(1.2, 10, true))
		local rgbF = Orb.rgb("fire")
		local rgbW = Orb.rgb("white")
		local fire = buffer.create(w * h * 3)
		local white = buffer.create(w * h * 3)
		buffer.copy(fire, 0, rgb)
		buffer.copy(white, 0, rgb)
		-- Trail sits behind the shoulder, not glued on the crown.
		disk(fire, w, h, w * 0.22, h * 0.28 + bob, 7, rgbF[1], rgbF[2], rgbF[3])
		disk(white, w, h, w * 0.22, h * 0.28 + bob, 6, rgbW[1], rgbW[2], rgbW[3])
		emitRgb("mage-orb-fire", w, h, fire)
		emitRgb("mage-orb-white", w, h, white)
	end
	local knight = picRgba("idle_2")
	if knight then
		local w, h, rgb = knight.w, knight.h, knight.rgb
		local torch = buffer.create(w * h * 3)
		buffer.copy(torch, 0, rgb)
		disk(torch, w, h, w * 0.78, h * 0.42, 5, 255, 168, 72)
		emitRgb("knight-torch", w, h, torch)
	end
end

-- Compose T1 + difference layer. Real OutfitDiff pipeline. Simulation, not Studio.
do
	local OutfitDiff = require("./src/shared/OutfitDiff")
	local packed: { [string]: { pal: buffer, blobs: { buffer }, cells: { [string]: { number } }, wide: boolean } } = {}
	local function loadDiff(wears: string, tier: number, sex: string)
		local key = `{wears}|{tier}|{sex}`
		if packed[key] then
			return packed[key]
		end
		local name = OutfitDiff.modName(wears, tier, sex)
		local ok, meta = pcall(function()
			return (require :: any)("./src/shared/data/" .. name)
		end)
		if not ok or type(meta) ~= "table" then
			return nil
		end
		local function concat(prefix: string, parts: number): string
			local chunks = table.create(parts)
			for k = 1, parts do
				chunks[k] = (require :: any)("./src/shared/data/" .. prefix .. "Part" .. k)
			end
			return table.concat(chunks)
		end
		local pal = Pixels.inflate(Pixels.decode64(concat(name .. "Pal", meta.palParts)), meta.palRaw)
		local store = Pixels.inflate(Pixels.decode64(concat(name .. "Blob", meta.blobParts)), meta.blobRaw)
		local blobs = {}
		local i = 0
		while i + 4 <= buffer.len(store) do
			local size = buffer.readu32(store, i)
			i += 4
			local b = buffer.create(size)
			buffer.copy(b, 0, store, i, size)
			table.insert(blobs, b)
			i += size
		end
		packed[key] = { pal = pal, blobs = blobs, cells = meta.cells, wide = meta.wide == true }
		return packed[key]
	end
	local function emitDyed(label: string, picName: string, film: string, wears: string, tier: number)
		local p = Atlas.pics[picName]
		if not p then
			return
		end
		local sheet, px = sheetOf(p[1])
		local dest: buffer
		local w, h = p[4], p[5]
		if tier <= 1 then
			dest = buffer.create(w * h * 4)
			for row = 0, h - 1 do
				for col = 0, w - 1 do
					local si = ((p[3] + row) * sheet.width + (p[2] + col)) * 4
					local di = (row * w + col) * 4
					buffer.writeu8(dest, di, buffer.readu8(px, si))
					buffer.writeu8(dest, di + 1, buffer.readu8(px, si + 1))
					buffer.writeu8(dest, di + 2, buffer.readu8(px, si + 2))
					buffer.writeu8(dest, di + 3, buffer.readu8(px, si + 3))
				end
			end
		else
			local sex = if string.sub(picName, 1, 1) == "f" and not string.find(picName, "^f[a-z]+_") then "f" else "m"
			if string.sub(picName, 1, 1) == "f" and string.find(picName, "^f[a-z]+_") then
				sex = "f"
			end
			local pack = loadDiff(wears, tier, sex)
			if not pack or not pack.cells[picName] then
				return
			end
			local cell = pack.cells[picName]
			local fill = pack.blobs[cell[7]]
			if not fill then
				return
			end
			local outline = if (cell[8] or 0) > 0 then pack.blobs[cell[8]] else nil
			local composed, art = OutfitDiff.compose(px, sheet.width, p, pack.pal, fill, cell, pack.wide, outline)
			dest = composed
			w, h = art.w, art.h
		end
		local rgb = buffer.create(w * h * 3)
		for i = 0, w * h - 1 do
			local a = buffer.readu8(dest, i * 4 + 3)
			if a < 40 then
				buffer.writeu8(rgb, i * 3, 28)
				buffer.writeu8(rgb, i * 3 + 1, 30)
				buffer.writeu8(rgb, i * 3 + 2, 36)
			else
				buffer.writeu8(rgb, i * 3, buffer.readu8(dest, i * 4))
				buffer.writeu8(rgb, i * 3 + 1, buffer.readu8(dest, i * 4 + 1))
				buffer.writeu8(rgb, i * 3 + 2, buffer.readu8(dest, i * 4 + 2))
			end
		end
		emitRgb(label, w, h, rgb)
	end
	local rows = {
		{ "knight", "", "cut00_2", "knight" },
		{ "mage", "mage_", "cast0_2", "mage" },
		{ "cleric", "cleric_", "cut00_2", "cleric" },
		{ "ranger", "ranger_", "cast0_2", "ranger" },
	}
	for _, row in rows do
		local cls, prefix, atk, film = row[1], row[2], row[3], row[4]
		for t = 1, 5 do
			emitDyed(`film-{cls}-t{t}-idle`, `{prefix}idle_2`, film, cls, t)
			emitDyed(`film-{cls}-t{t}-walk`, `{prefix}walk2_2`, film, cls, t)
			emitDyed(`film-{cls}-t{t}-run`, `{prefix}run2_2`, film, cls, t)
			emitDyed(`film-{cls}-t{t}-atk`, `{prefix}{atk}`, film, cls, t)
		end
	end
	-- GIF frames: T5 mage + knight stand/walk/run/attack, real OutfitDiff pipeline.
	for i = 0, 3 do
		emitDyed(`gif-mage-idle-{i}`, `mage_idle{i}_2`, "mage", "mage", 5)
		emitDyed(`gif-knight-idle-{i}`, `idle{i}_2`, "knight", "knight", 5)
	end
	for i = 0, 5 do
		emitDyed(`gif-mage-walk-{i}`, `mage_walk{i}_2`, "mage", "mage", 5)
		emitDyed(`gif-knight-walk-{i}`, `walk{i}_2`, "knight", "knight", 5)
		emitDyed(`gif-mage-run-{i}`, `mage_run{i}_2`, "mage", "mage", 5)
		emitDyed(`gif-knight-run-{i}`, `run{i}_2`, "knight", "knight", 5)
	end
	emitDyed("gif-mage-atk-0", "mage_cast0_2", "mage", "mage", 5)
	emitDyed("gif-mage-atk-1", "mage_cast1_2", "mage", "mage", 5)
	for i = 0, 4 do
		emitDyed(`gif-knight-atk-{i}`, `cut0{i}_2`, "knight", "knight", 5)
	end
	do
		local p = Atlas.pics["mage_idle_2"]
		local pack = loadDiff("mage", 5, "m")
		if p and pack and pack.cells["mage_idle_2"] then
			local sheet, px = sheetOf(p[1])
			local cell = pack.cells["mage_idle_2"]
			local fill = pack.blobs[cell[7]]
			if fill then
				local t0 = os.clock()
				local dest, art = OutfitDiff.compose(px, sheet.width, p, pack.pal, fill, cell, pack.wide, nil)
				print(string.format("diff real mage_idle_2 %.2f ms / %d bytes", (os.clock() - t0) * 1000, art.w * art.h * 4))
				local _ = dest
			end
		end
	end
end

-- Firebolt burst on real Islands ground (dock camera crop + FireFx colours). Simulation.
do
	local W, H = 220, 140
	local buf = buffer.create(W * H * 3)
	local camX, camY = 118, 38
	local originX, originY = iso(camX, camY, Field.height(camX, camY))
	local ox, oy = W * 0.5 - originX, H * 0.55 - originY
	for py = 0, H - 1 do
		for px = 0, W - 1 do
			local sx, sy = px - ox, py - oy
			local x = (sx / HW + sy / HH) * 0.5
			local y = (sy / HH - sx / HW) * 0.5
			if x >= 0 and y >= 0 and x < Field.size and y < Field.size then
				local r, g, b = IslandPaint.rgbAt(x, y)
				plot(buf, W, H, px, py, r // 1, g // 1, b // 1)
			end
		end
	end
	local cx, cy = W * 0.5, H * 0.55
	disk(buf, W, H, cx, cy, FireFx.scorchR * 22, 36, 28, 24)
	local bolt = picRgba("fire_bolt1_2")
	if bolt then
		local ox = math.floor(cx - bolt.w / 2)
		local oy = math.floor(cy - bolt.h / 2)
		for y = 0, bolt.h - 1 do
			for x = 0, bolt.w - 1 do
				if buffer.readu8(bolt.a, y * bolt.w + x) > 40 then
					local si = (y * bolt.w + x) * 3
					plot(
						buf,
						W,
						H,
						ox + x,
						oy + y,
						buffer.readu8(bolt.rgb, si),
						buffer.readu8(bolt.rgb, si + 1),
						buffer.readu8(bolt.rgb, si + 2)
					)
				end
			end
		end
	end
	for i = 0, FireFx.shards - 1 do
		local a = (i / FireFx.shards) * math.pi * 2
		local rgb = FireFx.flame[(i % #FireFx.flame) + 1]
		disk(buf, W, H, cx + math.cos(a) * (12 + i), cy + math.sin(a) * (8 + i % 4), 3, rgb[1], rgb[2], rgb[3])
	end
	for i = 0, FireFx.sparks - 1 do
		local a = (i / FireFx.sparks) * math.pi * 2 + 0.2
		local rgb = FireFx.flame[(i % #FireFx.flame) + 1]
		disk(buf, W, H, cx + math.cos(a) * (6 + i % 5), cy - 8 + math.sin(a) * 4, 2, rgb[1], rgb[2], rgb[3])
	end
	disk(buf, W, H, cx + 4, cy - 6, 5, FireFx.smokeRgb[1], FireFx.smokeRgb[2], FireFx.smokeRgb[3])
	emitRgb("burst-on-ground", W, H, buf)
end

-- Crossbow widget: same 220×200 layout as Hud.crossbow / Crossbow.widget. Simulation.
do
	local L = Crossbow.widget(1280, 800)
	local W, H = L.pw, L.ph
	local buf = buffer.create(W * H * 3)
	for i = 0, W * H * 3 - 1, 3 do
		buffer.writeu8(buf, i, 30)
		buffer.writeu8(buf, i + 1, 30)
		buffer.writeu8(buf, i + 2, 32)
	end
	local function rect(x: number, y: number, rw: number, rh: number, r: number, g: number, b: number)
		for py = 0, rh - 1 do
			for px = 0, rw - 1 do
				plot(buf, W, H, math.floor(x) + px, math.floor(y) + py, r, g, b)
			end
		end
	end
	local cx, cy = L.cx - L.x0, L.cy - L.y0
	rect(cx - 11, cy - 14, 22, 62, 58, 52, 48)
	rect(cx - 10, cy - 2, 20, 58, 30, 28, 26)
	rect(22, 66, 8, 68, 109, 90, 66)
	rect(190, 66, 8, 68, 109, 90, 66)
	rect(cx - 14, L.latchY - L.y0, 28, 7, 232, 224, 208)
	rect(16, 178, 188, 7, 20, 19, 17)
	rect(16, 178, 90, 7, 232, 224, 208)
	emitRgb("crossbow-widget", W, H, buf)
end
print("ok")
