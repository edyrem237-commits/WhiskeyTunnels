--!strict
-- Crop of The Islands around home for the menu attract. Touches Field only
-- inside withIslands, then restores the packed boot map so a run is unchanged.
local Field = require("./Field")
local FieldData = require("./data/Field")
local Islands = require("./data/Islands")
local IslandLook = require("./IslandLook")
local IslandPaint = require("./IslandPaint")
local IslandPrefabs = require("./IslandPrefabs")

local IslandDock = {}

IslandDock.CLIENT_SAFE = true
-- Web ATTRACT_ZOOM 16/22 is a wider view than play; 16 tiles each side of home.
IslandDock.RADIUS = 16
IslandDock.ZOOM = 16 / 22
-- Web HW=44 at renderScale 16/22 → ~12.5 iso-widths in the home window.
IslandDock.SPAN = 12.5

function IslandDock.home(): (number, number)
	local h = Islands.home
	return h[1], h[2]
end

function IslandDock.withIslands(fn: () -> ())
	local before = Field.id
	Field.load(Islands :: any)
	IslandPaint.rebuild()
	local ok, err = pcall(fn)
	Field.load(FieldData :: any)
	IslandPaint.rebuild()
	if not ok then
		error(err)
	end
	if before ~= "islands" and Field.id == "islands" then
		error("IslandDock.withIslands left Field as islands")
	end
end

export type Tile = { x: number, y: number, wide: number, long: number, ground: string, height: number, band: string }

function IslandDock.tiles(): { Tile }
	local hx, hy = IslandDock.home()
	local r = IslandDock.RADIUS
	local x0 = math.max(0, hx - r)
	local y0 = math.max(0, hy - r)
	local x1 = math.min(Field.size - 1, hx + r)
	local y1 = math.min(Field.size - 1, hy + r)
	local out: { Tile } = {}
	for y = y0, y1 do
		for x = x0, x1 do
			table.insert(out, {
				x = x,
				y = y,
				wide = 1,
				long = 1,
				ground = Field.ground(x, y),
				height = Field.height(x, y),
				band = IslandLook.band(x, y),
			})
		end
	end
	return out
end

function IslandDock.pieces(): { IslandLook.Piece }
	local hx, hy = IslandDock.home()
	local r = IslandDock.RADIUS + 2
	local out: { IslandLook.Piece } = {}
	for _, p in IslandLook.pieces() do
		if math.abs(p.x - hx) <= r and math.abs(p.y - hy) <= r then
			table.insert(out, p)
		end
	end
	return out
end

export type Pixel = { x: number, y: number, r: number, g: number, b: number }

-- 2D dock at web attract zoom, IslandPaint colours + prefab boxes.
-- Camera sits on home (not a fit-to-bbox of 18 tiles). Proof and live fallback.
function IslandDock.preview(outW: number, outH: number): { Pixel }
	outW = math.max(8, math.floor(outW))
	outH = math.max(8, math.floor(outH))
	local deep = IslandLook.isle().deep
	local br, bg, bb = deep[1] / 255, deep[2] / 255, deep[3] / 255
	local packed: { { number } } = {}
	local function put(x: number, y: number, r: number, g: number, b: number)
		if x < 1 or y < 1 or x > outW or y > outH then
			return
		end
		local row = packed[y]
		if not row then
			row = {}
			packed[y] = row
		end
		local i = (x - 1) * 3
		row[i + 1], row[i + 2], row[i + 3] = r, g, b
		if x < outW then
			row[i + 4], row[i + 5], row[i + 6] = r, g, b
		end
	end
	IslandDock.withIslands(function()
		local hx, hy = IslandDock.home()
		local tw = outW / IslandDock.SPAN
		local th = tw / 2
		local tz = th
		local function iso(x: number, y: number, z: number): (number, number)
			return (x - y) * tw, (x + y) * th - z * tz
		end
		local blob = math.max(1, math.floor(tw * 0.42))
		local hz = Field.height(hx, hy)
		local cx, cy = iso(hx + 0.5, hy + 0.5, hz)
		local ox, oy = outW * 0.5 - cx, outH * 0.58 - cy
		local r = 10
		local x0 = math.max(0, math.floor(hx - r))
		local y0 = math.max(0, math.floor(hy - r))
		local x1 = math.min(Field.size - 1, math.ceil(hx + r))
		local y1 = math.min(Field.size - 1, math.ceil(hy + r))
		for ty = y0, y1 do
			for tx = x0, x1 do
				local z = Field.height(tx, ty)
				local step = 0.22
				local u = 0.08
				while u < 0.95 do
					local v = 0.08
					while v < 0.95 do
						local cr, cg, cb = IslandPaint.rgbAt(tx + u, ty + v)
						local px, py = iso(tx + u, ty + v, z)
						local ix, iy = math.floor(px + ox + 0.5), math.floor(py + oy + 0.5)
						for dy = 0, blob do
							for dx = 0, blob do
								put(ix + dx, iy + dy, cr / 255, cg / 255, cb / 255)
							end
						end
						v += step
					end
					u += step
				end
			end
		end
		for _, p in IslandDock.pieces() do
			local high = Field.height(p.x, p.y)
			local rot = p.rot or 0
			local boxes = IslandPrefabs.boxes(p.id)
			if #boxes == 0 then
				local sz = IslandLook.propSize(p.id)
				local cr, cg, cb = IslandLook.colorOf("plank")
				local px, py = iso(p.x + 0.5, p.y + 0.5, high + (sz[3] or 0.5))
				put(math.floor(px + ox), math.floor(py + oy), cr[1] / 255, cr[2] / 255, cr[3] / 255)
				continue
			end
			for _, b in boxes do
				local bx, by, bw, bd = b.x, b.y, b.w, b.d
				if rot % 2 == 1 then
					bx, by, bw, bd = b.y, b.x, b.d, b.w
				end
				local px, py = iso(p.x + bx + bw * 0.5, p.y + by + bd * 0.5, high + b.z + b.h * 0.4)
				put(math.floor(px + ox), math.floor(py + oy), b.r / 255, b.g / 255, b.b / 255)
				put(math.floor(px + ox) + 1, math.floor(py + oy), b.r / 255, b.g / 255, b.b / 255)
				put(math.floor(px + ox), math.floor(py + oy) - 1, b.r / 255, b.g / 255, b.b / 255)
			end
		end
	end)
	local out: { Pixel } = {}
	for y = 1, outH do
		local row = packed[y]
		for x = 1, outW do
			local r, g, b = br, bg, bb
			if row then
				local i = (x - 1) * 3
				if row[i + 1] ~= nil then
					r, g, b = row[i + 1], row[i + 2], row[i + 3]
				end
			end
			table.insert(out, { x = x, y = y, r = r, g = g, b = b })
		end
	end
	return out
end

return IslandDock
