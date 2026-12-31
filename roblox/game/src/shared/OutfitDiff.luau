--!strict
-- T1 body film + packed T2–T5 difference layers (tools/roblox-outfit-diff.js).
-- Hair, face, eyes and weapons stay the T1 pixels; clothing is palette+RLE.
-- Job: one T1 sheet per frame, shared by wearers, freed when the last leaves.
local Pixels = require("./Pixels")
local Atlas = require("./data/Atlas")
local Pose = require("./Pose")
local Clothes = require("./Clothes")

local OutfitDiff = {}

local POSES = { "idle", "walk", "run", "crouch", "slide", "cut", "cast", "block", "down", "getup", "hurt" }

export type Art = { w: number, h: number, ox: number, oy: number }
export type ImageApi = {
	create: (w: number, h: number, rgba: buffer) -> any,
	-- Returns the picture handle and whether `img` must stay alive until release.
	promote: ((img: any) -> (any, boolean))?,
	destroy: (img: any) -> (),
}
export type Job = {
	n: number,
	film: string,
	wears: string,
	tier: number,
	feminine: boolean,
	prefix: string,
	modName: string,
	pics: { [string]: any },
	art: { [string]: Art },
	held: { any },
	queue: { number },
	ready: boolean,
	built: number,
	ms: number,
	bytes: number,
	wide: boolean,
	pal: buffer?,
	blobs: { buffer }?,
	cells: { [string]: { number } }?,
}

local jobs: { [string]: Job } = {}
local requireData: ((string) -> any)? = nil
local unpackSheet: ((number) -> (buffer, number, number))? = nil
local imageApi: ImageApi? = nil

function OutfitDiff.bind(opts: {
	requireData: (string) -> any,
	unpackSheet: (number) -> (buffer, number, number),
	image: ImageApi,
})
	requireData = opts.requireData
	unpackSheet = opts.unpackSheet
	imageApi = opts.image
end

function OutfitDiff.poseStarts(rest: string): boolean
	for _, pose in POSES do
		local n = #pose
		if string.sub(rest, 1, n) == pose then
			return true
		end
	end
	return false
end

function OutfitDiff.isFilmPic(name: string, prefix: string): boolean
	if prefix == "" then
		return OutfitDiff.poseStarts(name)
	end
	if string.sub(name, 1, #prefix) ~= prefix then
		return false
	end
	return OutfitDiff.poseStarts(string.sub(name, #prefix + 1))
end

function OutfitDiff.bodyPrefix(film: string, feminine: boolean): string
	local p = Pose.prefix(film)
	if feminine then
		local f = "f" .. p
		if Pose.has(f .. "idle_0") or Pose.has(f .. "idle_2") then
			return f
		end
	end
	return p
end

function OutfitDiff.modName(wears: string, tier: number, sex: string): string
	return `Diff_{wears}_{tier}_{sex}`
end

local function picsOnSheet(prefix: string, sheetN: number): { { any } }
	local out = {}
	for name, p in Atlas.pics do
		if p[1] == sheetN and OutfitDiff.isFilmPic(name, prefix) then
			table.insert(out, { name, p })
		end
	end
	return out
end

local function sheetsFor(prefix: string): { number }
	local used: { [number]: boolean } = {}
	for name, p in Atlas.pics do
		if OutfitDiff.isFilmPic(name, prefix) then
			used[p[1]] = true
		end
	end
	local list = {}
	for n in used do
		table.insert(list, n)
	end
	table.sort(list)
	return list
end

local function concatParts(prefix: string, parts: number): string
	local load = requireData
	assert(load, "OutfitDiff.bind required")
	local chunks = table.create(parts)
	for k = 1, parts do
		chunks[k] = load(`{prefix}Part{k}`)
	end
	return table.concat(chunks)
end

local function splitBlobs(raw: buffer): { buffer }
	local out = {}
	local i = 0
	local n = buffer.len(raw)
	while i + 4 <= n do
		local size = buffer.readu32(raw, i)
		i += 4
		if i + size > n then
			break
		end
		local b = buffer.create(size)
		buffer.copy(b, 0, raw, i, size)
		table.insert(out, b)
		i += size
	end
	return out
end

local function loadMod(name: string): (buffer, { buffer }, { [string]: { number } }, boolean)
	local load = requireData
	assert(load, "OutfitDiff.bind required")
	local meta = load(name)
	local palZ = Pixels.decode64(concatParts(name .. "Pal", meta.palParts))
	local blobZ = Pixels.decode64(concatParts(name .. "Blob", meta.blobParts))
	local pal = Pixels.inflate(palZ, meta.palRaw)
	local store = Pixels.inflate(blobZ, meta.blobRaw)
	return pal, splitBlobs(store), meta.cells, meta.wide == true
end

local function paintIndex(dest: buffer, pal: buffer, idx: number, di: number)
	if idx <= 0 then
		return
	end
	local o = (idx - 1) * 4
	buffer.writeu8(dest, di, buffer.readu8(pal, o))
	buffer.writeu8(dest, di + 1, buffer.readu8(pal, o + 1))
	buffer.writeu8(dest, di + 2, buffer.readu8(pal, o + 2))
	buffer.writeu8(dest, di + 3, buffer.readu8(pal, o + 3))
end

function OutfitDiff.applyRuns(dest: buffer, pal: buffer, store: buffer, w: number, h: number, scale: number, wide: boolean)
	local s = if scale > 0 then scale else 1
	local sw = math.ceil(w / s)
	local sh = math.ceil(h / s)
	local n = sw * sh
	local i = 0
	local pix = 0
	local storeN = buffer.len(store)
	while pix < n and i < storeN do
		local count = buffer.readu16(store, i)
		local idx: number
		if wide then
			idx = buffer.readu16(store, i + 2)
			i += 4
		else
			idx = buffer.readu8(store, i + 2)
			i += 3
		end
		if idx == 0 then
			pix += count
		else
			for _ = 1, count do
				if pix >= n then
					break
				end
				local sx = pix % sw
				local sy = pix // sw
				if s <= 1 then
					paintIndex(dest, pal, idx, pix * 4)
				else
					local x0 = sx * s
					local y0 = sy * s
					for dy = 0, s - 1 do
						local y = y0 + dy
						if y < h then
							for dx = 0, s - 1 do
								local x = x0 + dx
								if x < w then
									paintIndex(dest, pal, idx, (y * w + x) * 4)
								end
							end
						end
					end
				end
				pix += 1
			end
		end
	end
end

function OutfitDiff.compose(
	t1: buffer,
	sheetW: number,
	p: { number },
	pal: buffer,
	fill: buffer,
	cell: { number },
	wide: boolean,
	outline: buffer?
): (buffer, Art)
	local padL, padT, w, h, ox, oy = cell[1], cell[2], cell[3], cell[4], cell[5], cell[6]
	local scale = cell[9] or 1
	local dest = buffer.create(w * h * 4)
	local cw, ch = p[4], p[5]
	local x0, y0 = p[2], p[3]
	for row = 0, ch - 1 do
		for col = 0, cw - 1 do
			local si = ((y0 + row) * sheetW + (x0 + col)) * 4
			local di = ((padT + row) * w + (padL + col)) * 4
			buffer.writeu8(dest, di, buffer.readu8(t1, si))
			buffer.writeu8(dest, di + 1, buffer.readu8(t1, si + 1))
			buffer.writeu8(dest, di + 2, buffer.readu8(t1, si + 2))
			buffer.writeu8(dest, di + 3, buffer.readu8(t1, si + 3))
		end
	end
	OutfitDiff.applyRuns(dest, pal, fill, w, h, scale, wide)
	if outline and buffer.len(outline) > 0 then
		OutfitDiff.applyRuns(dest, pal, outline, w, h, 1, wide)
	end
	return dest, { w = w, h = h, ox = ox, oy = oy }
end

function OutfitDiff.hold(key: string): Job?
	local job = jobs[key]
	if job then
		job.n += 1
		return job
	end
	local film, wears, tier, sex = string.match(key, "^([^|]+)|([^|]+)|(%d+)|([mf])$")
	if not film then
		return nil
	end
	local t = tonumber(tier) or 1
	local feminine = sex == "f"
	local name = OutfitDiff.modName(wears, t, sex)
	local load = requireData
	if not load then
		return nil
	end
	local ok, meta = pcall(load, name)
	if not ok or type(meta) ~= "table" or type(meta.cells) ~= "table" then
		return nil
	end
	local prefix = OutfitDiff.bodyPrefix(film, feminine)
	job = {
		n = 1,
		film = film,
		wears = wears,
		tier = t,
		feminine = feminine,
		prefix = prefix,
		modName = name,
		pics = {},
		art = {},
		held = {},
		queue = sheetsFor(prefix),
		ready = false,
		built = 0,
		ms = 0,
		bytes = 0,
		wide = meta.wide == true,
		pal = nil,
		blobs = nil,
		cells = meta.cells,
	}
	jobs[key] = job
	return job
end

function OutfitDiff.release(key: string)
	local job = jobs[key]
	if not job then
		return
	end
	job.n -= 1
	if job.n > 0 then
		return
	end
	local api = imageApi
	if api then
		for _, img in job.held do
			api.destroy(img)
		end
	end
	table.clear(job.held)
	table.clear(job.pics)
	table.clear(job.art)
	jobs[key] = nil
end

function OutfitDiff.ready(key: string?): boolean
	if type(key) ~= "string" then
		return false
	end
	local job = jobs[key]
	return job ~= nil and job.ready
end

function OutfitDiff.pic(key: string?, name: string): any?
	if type(key) ~= "string" then
		return nil
	end
	local job = jobs[key]
	if not job or not job.ready then
		return nil
	end
	return job.pics[name]
end

function OutfitDiff.art(key: string?, name: string): Art?
	if type(key) ~= "string" then
		return nil
	end
	local job = jobs[key]
	if not job or not job.ready then
		return nil
	end
	return job.art[name]
end

function OutfitDiff.job(key: string): Job?
	return jobs[key]
end

function OutfitDiff.jobs(): { [string]: Job }
	return jobs
end

function OutfitDiff.busy(): boolean
	for _, job in jobs do
		if not job.ready then
			return true
		end
	end
	return false
end

local function ensurePacked(job: Job)
	if job.pal and job.blobs then
		return
	end
	local pal, blobs = loadMod(job.modName)
	job.pal = pal
	job.blobs = blobs
end

local function buildSheet(job: Job, n: number)
	local unpack = unpackSheet
	local api = imageApi
	if not unpack or not api or not job.cells then
		return
	end
	ensurePacked(job)
	local pal = job.pal
	local blobs = job.blobs
	if not pal or not blobs then
		return
	end
	local rgba, sheetW = unpack(n)
	local cells = picsOnSheet(job.prefix, n)
	for _, row in cells do
		local name = row[1] :: string
		local p = row[2] :: { number }
		local cell = job.cells[name]
		if cell then
			local fillI = cell[7]
			local outI = cell[8] or 0
			local fill = blobs[fillI]
			if fill then
				local outline = if outI > 0 then blobs[outI] else nil
				local dest, art = OutfitDiff.compose(rgba, sheetW, p, pal, fill, cell, job.wide, outline)
				local img = api.create(art.w, art.h, dest)
				if img ~= nil then
					local promoted = img
					local keep = true
					if api.promote then
						local ok, result, stay = pcall(api.promote, img)
						if ok and result ~= nil then
							promoted = result
							keep = stay == true
						end
					end
					if keep then
						table.insert(job.held, img)
					end
					job.pics[name] = promoted
					job.art[name] = art
					job.built += 1
					job.bytes += art.w * art.h * 4
				end
			end
		end
	end
end

function OutfitDiff.step()
	for _, job in jobs do
		if not job.ready and #job.queue > 0 then
			local n = table.remove(job.queue, 1) :: number
			local t0 = os.clock()
			pcall(buildSheet, job, n)
			job.ms += (os.clock() - t0) * 1000
			if #job.queue == 0 then
				job.ready = true
			end
			return
		end
	end
end

-- Sheets still queued. Play must be 0 after Load; a leftover is a mid-fight hitch.
function OutfitDiff.pending(): number
	local n = 0
	for _, job in jobs do
		if not job.ready then
			n += #job.queue
		end
	end
	return n
end

-- Finish every held job. `pause` (task.wait) keeps Studio alive during Load.
function OutfitDiff.finish(pause: (() -> ())?)
	local guard = 0
	while OutfitDiff.busy() and guard < 400 do
		OutfitDiff.step()
		guard += 1
		if pause then
			pause()
		end
	end
end

function OutfitDiff.clothesKey(className: string?, body: string?, feminine: boolean): string?
	local base = Clothes.dyeKey(className, body)
	if not base then
		return nil
	end
	return base .. (if feminine then "|f" else "|m")
end

function OutfitDiff.complete(job: Job): boolean
	if not job.cells then
		return false
	end
	local n = 0
	for _ in job.cells do
		n += 1
	end
	return n > 0
end

return OutfitDiff
