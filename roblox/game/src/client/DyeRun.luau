--!strict
-- Builds recolored T1 body films for a worn outfit, one atlas sheet per frame.
-- Shared by everyone in that outfit; freed when the last wearer leaves.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Data = Shared:WaitForChild("data")
local Atlas = require(Data.Atlas)
local Pixels = require(Shared.Pixels)
local Dye = require(Shared.Dye)
local Clothes = require(Shared.Clothes)
local Pose = require(Shared.Pose)

local DyeRun = {}

export type Job = {
	n: number,
	film: string,
	wears: string,
	tier: number,
	feminine: boolean,
	prefix: string,
	lut: { number },
	pics: { [string]: Content },
	queue: { number },
	ready: boolean,
	built: number,
	ms: number,
	bytes: number,
}

local jobs: { [string]: Job } = {}
local masks: { [number]: buffer } = {}
local maskMeta: { [number]: Pixels.Sheet } = {}
local haveMaskIndex = false
local maskSheets: { [number]: boolean } = {}

local function loadMaskIndex()
	if haveMaskIndex then
		return
	end
	haveMaskIndex = true
	local ok, idx = pcall(function()
		return (require :: any)(Data:WaitForChild("ClothesMask"))
	end)
	if ok and type(idx) == "table" and type(idx.sheets) == "table" then
		for _, n in idx.sheets do
			if type(n) == "number" then
				maskSheets[n] = true
			end
		end
	end
end

local function unpackNamed(prefix: string, n: number, sheet: Pixels.Sheet): buffer
	return Pixels.unpack(sheet, function(k: number)
		local text = (require :: any)(Data:WaitForChild(`{prefix}{n}Part{k}`))
		task.wait()
		return text
	end)
end

local function maskOf(n: number): (buffer, number, number)?
	loadMaskIndex()
	if not maskSheets[n] then
		return nil
	end
	if masks[n] then
		local s = maskMeta[n]
		return masks[n], s.width, s.height
	end
	local ok, sheet = pcall(function()
		return (require :: any)(Data:WaitForChild(`Mask{n}`)) :: Pixels.Sheet
	end)
	if not ok or type(sheet) ~= "table" then
		return nil
	end
	local rgba = unpackNamed("Mask", n, sheet)
	local w, h = sheet.width, sheet.height
	local bytes = buffer.create(w * h)
	for i = 0, w * h - 1 do
		buffer.writeu8(bytes, i, if buffer.readu8(rgba, i * 4) > 128 then 1 else 0)
	end
	masks[n] = bytes
	maskMeta[n] = sheet
	return bytes, w, h
end

local function bodyPrefix(film: string, feminine: boolean): string
	local p = Pose.prefix(film)
	if feminine then
		local f = "f" .. p
		if Pose.has(f .. "idle_0") or Pose.has(f .. "idle_2") then
			return f
		end
	end
	return p
end

local BODY = "idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt"

local function isFilmPic(name: string, prefix: string): boolean
	if prefix == "" then
		return string.find(name, "^(" .. BODY .. ")") ~= nil
	end
	if prefix == "f" then
		return string.find(name, "^f(" .. BODY .. ")") ~= nil
	end
	return string.sub(name, 1, #prefix) == prefix
end

local function picsOnSheet(prefix: string, sheetN: number): { (string, { number }) }
	local out = {}
	for name, p in Atlas.pics do
		if p[1] == sheetN and isFilmPic(name, prefix) then
			table.insert(out, { name, p } :: any)
		end
	end
	return out
end

local function sheetsFor(prefix: string): { number }
	local used: { [number]: boolean } = {}
	for name, p in Atlas.pics do
		if isFilmPic(name, prefix) then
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

function DyeRun.hold(key: string)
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
	local src = Dye.of(film, 1)
	local dst = Dye.of(wears, t)
	if src == nil or dst == nil then
		return nil
	end
	local prefix = bodyPrefix(film, feminine)
	job = {
		n = 1,
		film = film,
		wears = wears,
		tier = t,
		feminine = feminine,
		prefix = prefix,
		lut = Dye.buildLut(src, dst),
		pics = {},
		queue = sheetsFor(prefix),
		ready = false,
		built = 0,
		ms = 0,
		bytes = 0,
	}
	jobs[key] = job
	return job
end

function DyeRun.release(key: string)
	local job = jobs[key]
	if not job then
		return
	end
	job.n -= 1
	if job.n > 0 then
		return
	end
	for _, c in job.pics do
		-- Content is released with the table; EditableImages were already destroyed.
		local _ = c
	end
	jobs[key] = nil
end

function DyeRun.ready(key: string?): boolean
	if type(key) ~= "string" then
		return false
	end
	local job = jobs[key]
	return job ~= nil and job.ready
end

function DyeRun.pic(key: string?, name: string): Content?
	if type(key) ~= "string" then
		return nil
	end
	local job = jobs[key]
	if not job or not job.ready then
		return nil
	end
	return job.pics[name]
end

function DyeRun.job(key: string): Job?
	return jobs[key]
end

local function buildSheet(job: Job, n: number)
	local mask, mw, mh = maskOf(n)
	if not mask then
		return
	end
	local sheet: Pixels.Sheet = (require :: any)(Data:WaitForChild(`Sheet{n}`))
	local rgba = unpackNamed("Sheet", n, sheet)
	local cells = picsOnSheet(job.prefix, n)
	for _, row in cells do
		local name = row[1] :: string
		local p = row[2] :: { number }
		local cw, ch = p[4], p[5]
		local dest = buffer.create(cw * ch * 4)
		Dye.recolorCell(rgba, mask, sheet.width, p[2], p[3], cw, ch, job.lut, dest)
		local image = AssetService:CreateEditableImage({ Size = Vector2.new(cw, ch) })
		if image then
			image:WritePixelsBuffer(Vector2.zero, Vector2.new(cw, ch), dest)
			local content = Content.fromObject(image)
			local ok, result, fixed = pcall(function()
				return AssetService:CreateDataModelContentAsync(content)
			end)
			if ok and result == Enum.CreateContentResult.Success then
				image:Destroy()
				job.pics[name] = fixed
			else
				job.pics[name] = content
			end
			job.built += 1
			job.bytes += cw * ch * 4
		end
	end
end

function DyeRun.step()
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

function DyeRun.clothesKey(className: string?, body: string?, feminine: boolean): string?
	local base = Clothes.dyeKey(className, body)
	if not base then
		return nil
	end
	return base .. (if feminine then "|f" else "|m")
end

return DyeRun
