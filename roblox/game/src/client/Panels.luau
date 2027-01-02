--!strict
--!native
--!optimize 2
-- The game's pictures: unpacks the sheets, and shows any picture on a flat panel that stands in the world facing the camera.
local AssetService = game:GetService("AssetService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Data = Shared:WaitForChild("data")
local Atlas = require(Data.Atlas)
local Pixels = require(Shared.Pixels)
local Ships = require(Shared.Ships)
local ArtScale = require(Shared.ArtScale)
local SheetLoad = require(Shared.SheetLoad)
local SheetSize = require(Shared.SheetSize)
local SpriteKind = require(Shared.SpriteKind)

local Panels = {}

-- The web game draws a tile 88 pixels wide, corner to corner.
local STUDS_PER_PIXEL = Config.tile * math.sqrt(2) / 88
local AWAY = CFrame.new(0, -1000, 0)
local NUDGE = 1.5 -- studs toward the camera, so the ground can't cut into a picture

---------- unpacking ----------
local function unpackSheet(n: number, sheet: Pixels.Sheet): buffer
	return Pixels.unpack(sheet, function(k: number)
		local text = (require :: any)(Data:WaitForChild(`Sheet{n}Part{k}`))
		task.wait()
		return text
	end)
end

local function loadSheet(n: number): Content
	local sheet: Pixels.Sheet = (require :: any)(Data:WaitForChild(`Sheet{n}`))
	local size = Vector2.new(sheet.width, sheet.height)
	local image = AssetService:CreateEditableImage({ Size = size })
	assert(image, "no memory left for the picture")
	image:WritePixelsBuffer(Vector2.zero, size, unpackSheet(n, sheet))
	local content = Content.fromObject(image)
	-- a finished picture is much cheaper to keep once it can no longer be edited
	local ok, result, fixed = pcall(function()
		return AssetService:CreateDataModelContentAsync(content)
	end)
	if ok and result == Enum.CreateContentResult.Success then
		image:Destroy()
		return fixed
	end
	return content
end

-- Boot loads HUD / idle / grounds only. Play loads waves or delve. Looks, ships, and
-- carpenter unpack during those screens. Roblox caps concurrent EditableImages at 64;
-- each sheet is converted to Content and the EditableImage is destroyed, so stored
-- sheets can exceed 64. coreSheets is the packer's wave-zombie cut, not the boot list.
SheetLoad.bind({
	load = loadSheet,
	wait = task.wait,
	valid = function(n: number): boolean
		return n >= 1 and n <= Atlas.sheets
	end,
})
SheetSize.bind(function(n: number): (number, number)
	local sheet: Pixels.Sheet = (require :: any)(Data:WaitForChild(`Sheet{n}`))
	return sheet.width, sheet.height
end)

local function bindTexture(face: Decal | Texture, n: number)
	local content = SheetLoad.ensure(n)
	if content then
		face.TextureContent = content
	end
end

function Panels.coreUntil(): number
	local n = (Atlas :: any).coreSheets
	if type(n) == "number" and n > 0 then
		return math.min(n, Atlas.sheets)
	end
	return Atlas.sheets
end

function Panels.ensure(n: number): Content?
	return SheetLoad.ensure(n)
end

function Panels.ready(n: number): boolean
	return SheetLoad.ready(n)
end

-- Atlas cells one Play party needs. Not the full looks catalog.
function Panels.sheetsForPics(names: { string }?): { number }
	return SheetLoad.sheetsForPics(names, Atlas.pics)
end

function Panels.loadSheets(list: { number }?, progress: ((number) -> ())?)
	SheetLoad.loadList(list, progress)
end

-- Decode a range in the background (dungeon pack when a run starts).
function Panels.preload(from: number, to: number, progress: ((number) -> ())?)
	local a = math.max(1, from)
	local b = math.min(Atlas.sheets, to)
	if b < a then
		return
	end
	local list = {}
	for n = a, b do
		table.insert(list, n)
	end
	SheetLoad.loadList(list, progress)
end

function Panels.sheetsMatching(want: (string) -> boolean): { number }
	local used: { [number]: boolean } = {}
	for name, p in Atlas.pics do
		if want(name) then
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

-- Boot: HUD, party portraits, letters. Waves: zombies 0–4 and forts. Dungeons: looks 10–22 and furniture.
function Panels.modeNeed(mode: string): { number }
	if mode == "boot" then
		local list = Panels.sheetsMatching(function(name)
			if string.find(name, "t[2-5]_") then
				return false
			end
			return string.find(name, "^idle") ~= nil
				or string.find(name, "^emblem_") ~= nil
				or string.find(name, "^number_") ~= nil
				or string.find(name, "_idle_") ~= nil
				or string.find(name, "^slot_") ~= nil
				or string.find(name, "^fidle") ~= nil
				or string.find(name, "^f[a-z]+_idle") ~= nil
		end)
		for n = 1, math.min(12, Atlas.sheets) do
			if not table.find(list, n) then
				table.insert(list, n)
			end
		end
		local g = (Atlas :: any).grounds
		if type(g) == "table" then
			for _, n in g do
				if type(n) == "number" and not table.find(list, n) then
					table.insert(list, n)
				end
			end
			table.sort(list)
		end
		return list
	elseif mode == "waves" then
		return Panels.sheetsMatching(function(name)
			return string.find(name, "^foe[0-4]_") ~= nil
				or string.find(name, "^fort_") ~= nil
				or string.find(name, "^doll_") ~= nil
		end)
	elseif mode == "delve" or mode == "dungeon" then
		return Panels.sheetsMatching(function(name)
			return string.find(name, "^foe1") ~= nil
				or string.find(name, "^foe2") ~= nil
				or string.find(name, "^dprop") ~= nil
				or string.find(name, "^doll_") ~= nil
		end)
	elseif mode == "looks" then
		return Panels.sheetsMatching(function(name)
			return string.find(name, "^hair_") ~= nil
				or string.find(name, "^doll_look_") ~= nil
				or string.find(name, "^beard_") ~= nil
				or string.find(name, "^eyes_") ~= nil
				or string.find(name, "^mouth_") ~= nil
				or string.find(name, "^armor_") ~= nil
				or string.find(name, "^fidle") ~= nil
				or string.find(name, "^f[a-z]+_") ~= nil
		end)
	elseif mode == "ships" then
		return Panels.sheetsMatching(function(name)
			return string.find(name, "^ship_") ~= nil
		end)
	elseif mode == "carpenter" then
		return Panels.sheetsMatching(function(name)
			return string.find(name, "^carpenter_") ~= nil
		end)
	elseif mode == "clothes" then
		-- T2–T5 difference layers load on demand in DyeRun, not as atlas sheets.
		return {}
	end
	return {}
end

function Panels.loadMode(mode: string, progress: ((number) -> ())?)
	SheetLoad.loadList(Panels.modeNeed(mode), progress)
	if mode == "waves" then
		local g = Atlas.grounds
		if g then
			for _, n in g :: { [string]: number } do
				Panels.ensure(n)
			end
		end
	end
end

-- Kept so PlayStart/tests still compile. T2–T5 difference layers load in DyeRun.
function Panels.loadClothes(_art: string, progress: ((number) -> ())?)
	if progress then
		progress(1)
	end
end

-- Menu only: portraits and HUD. Other packs load on Play / map change.
function Panels.load(progress: (number) -> ())
	Panels.loadMode("boot", progress)
end

local groundOk: { [number]: boolean } = {}
local function groundSheetOk(n: number): boolean
	if groundOk[n] ~= nil then
		return groundOk[n]
	end
	local okSheet, sheet = pcall(function()
		return (require :: any)(Data:WaitForChild(`Sheet{n}`)) :: Pixels.Sheet
	end)
	local ok = okSheet
		and ArtScale.groundSheetOk(sheet.width, sheet.height, ArtScale.sheetHasPics(n))
	groundOk[n] = ok == true
	return groundOk[n]
end

-- Lays the painted ground over the boxes the server built.
-- Only 256×256 sheets with no sprite cells: a Texture repeats the whole image,
-- so an outfit atlas on grass tiles the party across the field and trees.
function Panels.paintGround(ground: Instance)
	local Field = require(Shared.Field)
	local IslandFloor = require(script.Parent:WaitForChild("IslandFloor"))
	local function atlasPaint(part: Instance)
		local n = (Atlas.grounds :: { [string]: number })[part.Name]
		if part.Name == "sand" then
			n = (Atlas.grounds :: { [string]: number }).road or n
		end
		if n and part:IsA("BasePart") and groundSheetOk(n) then
			local texture = Instance.new("Texture")
			texture.Face = Enum.NormalId.Top
			bindTexture(texture, n)
			local tile = 8 * Config.tile
			texture.StudsPerTileU = tile
			texture.StudsPerTileV = tile
			texture.Parent = part
		end
	end
	local function hook(folder: Instance)
		if Field.id == "islands" then
			IslandFloor.paint(folder)
			return
		end
		folder.ChildAdded:Connect(atlasPaint)
		for i, part in folder:GetChildren() do
			atlasPaint(part)
			if i % 100 == 0 then
				task.wait()
			end
		end
	end
	hook(ground)
	workspace.ChildAdded:Connect(function(ch)
		if ch.Name == "Ground" then
			hook(ch)
		end
	end)
end

-- What asked for its picture before the sheets were ready.
local early: { [ImageLabel | ImageButton]: number } = {}
function Panels.dress()
	for label, n in early do
		local content = SheetLoad.get(n)
		if content then
			label.ImageContent = content
		end
	end
	table.clear(early)
end
-- Puts a picture on something flat on the screen.
function Panels.picture(label: ImageLabel | ImageButton, name: string)
	local p = Atlas.pics[name]
	if not p then
		return
	end
	local content = Panels.ensure(p[1])
	if content then
		label.ImageContent = content
		early[label] = nil -- or dress() would put an older picture's sheet back
	else
		early[label] = p[1]
	end
	label.ImageRectOffset = Vector2.new(p[2], p[3])
	label.ImageRectSize = Vector2.new(p[4], p[5])
end

---------- panels ----------
type Picture = { sheet: number, size: Vector3, shift: Vector3, offset: Vector2, scale: Vector2, wide: number, tall: number }
local pictures: { [string]: Picture } = {}
local turn = CFrame.new()

-- `camera` is the fixed direction the game is looked at from.
function Panels.aim(camera: CFrame)
	-- a part's front looks along -Z, so the panel faces back at the camera and its own right is the picture's left
	turn = CFrame.lookAt(Vector3.zero, -camera.LookVector, camera.UpVector)
	-- how far toward the camera a stud under the feet has to come to clear the ground
	local slope = math.abs(camera.UpVector.Y / camera.LookVector.Y)
	for _, n in SheetSize.uniqueSheets(Atlas.pics) do
		SheetSize.get(n)
	end
	for name, p in Atlas.pics do
		local sheetW, sheetH = SheetSize.get(p[1])
		local w, h = p[4], p[5]
		local scale = STUDS_PER_PIXEL / (p[8] or 1) -- large ones are kept small
		local near = NUDGE
		if Atlas.films[(string.gsub(name, "_%d+$", ""))] then
			near = math.max(NUDGE, (h - p[7]) * scale * slope + 0.3)
		end
		pictures[name] = {
			sheet = p[1],
			size = Vector3.new(w * scale, h * scale, 0.05),
			shift = Vector3.new(-(w / 2 - p[6]) * scale, (p[7] - h / 2) * scale, -near),
			offset = Vector2.new(p[2] / sheetW, p[3] / sheetH),
			scale = Vector2.new(w / sheetW, h / sheetH),
			wide = w * scale,
			tall = h * scale,
		}
	end
	-- Airships were packed with the animation strip still under the hull. Crop with p[8]
	-- (packer scale): hull packed px = art * p[8], not art vs packed[4] (that keeps the strip
	-- when the cell is already smaller than the source drawing). Size is 1 web pixel = SPP.
	for name, pic in pictures do
		local kind, dirs = string.match(name, "^ship_(%w+)_(%d+)$")
		if kind and dirs then
			local art = Ships.art(kind, tonumber(dirs) :: number)
			local packed = Atlas.pics[name]
			if art and packed then
				local spp = STUDS_PER_PIXEL
				pic.size = Vector3.new(art.w * spp, art.h * spp, 0.05)
				pic.shift = Vector3.new(-(art.w / 2 - art.ox) * spp, (art.oy - art.h / 2) * spp, -NUDGE)
				pic.wide = art.w * spp
				pic.tall = art.h * spp
				local sheetW, sheetH = SheetSize.get(packed[1])
				local hullW, hullH = Ships.hullPacked(art, packed)
				pic.offset = Vector2.new(packed[2] / sheetW, packed[3] / sheetH)
				pic.scale = Vector2.new(hullW / sheetW, hullH / sheetH)
			end
		end
	end
end

-- UV of one propeller/wheel frame inside the packed ship cell (source px * p[8]).
function Panels.shipPart(kind: string, dir: number, part: Ships.Part, frame: number): { offset: Vector2, scale: Vector2, size: Vector3, shift: Vector3 }?
	local name = `ship_{kind}_{dir}`
	local packed = Atlas.pics[name]
	local art = Ships.art(kind, dir)
	if not packed or not art then
		return nil
	end
	local sheetW, sheetH = SheetSize.get(packed[1])
	local k = packed[8] or 1
	local fi = math.clamp(frame, 1, 4)
	local fx, fy = part.fx[fi] * k, part.fy[fi] * k
	local fw, fh = part.w * k, part.h * k
	local spp = STUDS_PER_PIXEL
	-- Dest x,y in airshipart is from the ship's middle; panel feet sit at the ship tile.
	local dx = (part.x + part.w / 2) * spp
	local dy = (-part.y - part.h / 2) * spp
	return {
		offset = Vector2.new((packed[2] + fx) / sheetW, (packed[3] + fy) / sheetH),
		scale = Vector2.new(fw / sheetW, fh / sheetH),
		size = Vector3.new(part.w * spp, part.h * spp, 0.05),
		shift = Vector3.new(dx, dy, -NUDGE - 0.04),
	}
end

export type Panel = {
	part: Part,
	decals: { [number]: Decal }, -- one a sheet, since a new sheet on a decal can flicker
	name: string,
	sheet: number,
	clear: number,
	flash: number,
	frame: CFrame,
	dye: Content?,
	dyeDecal: Decal?,
	smear: boolean?,
	dollW: number?,
	dollH: number?,
	dollAlpha: number?,
	dollTint: { number }?,
	owner: string,
	ownerId: string,
}

local folder = Instance.new("Folder")
folder.Name = "Pictures"
folder.Parent = workspace

-- Everything that moved this frame, moved together by Panels.flush.
local moved: { BasePart }, frames: { CFrame } = {}, {}
local inWorld: { BasePart }, inWorldCf: { CFrame } = {}, {}
local spare: { Panel } = {}
local made = 0

function Panels.take(owner: string?, ownerId: string?): Panel
	local used = table.remove(spare)
	if used then
		if used.part.Parent == nil then
			used.part.Parent = folder
		end
		used.owner = owner or ""
		used.ownerId = ownerId or ""
		return used
	end
	made += 1
	local part = Instance.new("Part")
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Transparency = 1
	part.CFrame = AWAY
	part.Parent = folder
	return {
		part = part,
		decals = {},
		name = "",
		sheet = 0,
		clear = 0,
		flash = 0,
		frame = AWAY,
		dye = nil,
		dyeDecal = nil,
		smear = false,
		dollW = nil,
		dollH = nil,
		dollAlpha = nil,
		dollTint = nil,
		owner = owner or "",
		ownerId = ownerId or "",
	}
end

-- Park first: leftover name/UV on a recycled zombie is how trees drew foe cells.
function Panels.give(panel: Panel)
	Panels.park(panel)
	panel.owner = ""
	panel.ownerId = ""
	table.insert(spare, panel)
end

function Panels.fill(n: number)
	local got = table.create(n)
	for i = 1, n do
		got[i] = Panels.take()
	end
	for i = n, 1, -1 do
		Panels.give(got[i])
	end
end

function Panels.madeCount(): number
	return made
end

function Panels.spareCount(): number
	return #spare
end

-- Hide a doll/overlay panel without swapping it to idle_0 (that sized leftover
-- eye decals to the knight body and left giant cartoon eyes on N/NW/NE turns).
function Panels.park(panel: Panel)
	if panel.smear then
		panel.smear = false
		panel.part.Transparency = 1
		panel.part.Color = Color3.new(1, 1, 1)
	end
	if panel.frame ~= AWAY then
		panel.frame = AWAY
		table.insert(moved, panel.part)
		table.insert(frames, AWAY)
	end
	for _, d in panel.decals do
		d.Transparency = 1
	end
	if panel.dyeDecal then
		panel.dyeDecal.Transparency = 1
	end
	panel.sheet = 0
	panel.name = ""
	panel.clear = 1
end

local function rejectSwap(panel: Panel, name: string): boolean
	if panel.owner == "" or name == "" then
		return false
	end
	if SpriteKind.allows(panel.owner, name) then
		return false
	end
	Panels.park(panel)
	return true
end

-- Later siblings draw on top when billboard depths are close. Kind-keyed
-- pooling creates `tail` only after a back→front turn, so a late tail part
-- covered the face (Wandering Mage rear hair on S). Restack in painter order.
function Panels.paintOrder(panel: Panel)
	local part = panel.part
	local parent = part.Parent
	if parent then
		part.Parent = nil
		part.Parent = parent
	end
end

function Panels.size(name: string): (number, number)
	local p = pictures[name]
	if not p then
		return 0, 0
	end
	return p.wide, p.tall
end

-- Stands the named picture with its feet at a spot. `clear` is 0 for solid to 1 for unseen; `roll` tips it over its feet.
-- `flash` 0..1 is web flashing(): lighter 0.55 (add the body to itself). Decal Color3 is multiply; values
-- above 1 are the closest HDR stand-in for that add. `squash` scales height (ship-drop FALLS).
-- `tint` is an optional death/armor colour on the decal.
function Panels.show(panel: Panel, name: string, feet: Vector3, clear: number, roll: number?, flash: number?, squash: number?, tint: Color3?, dye: Content?, dyeArt: { w: number, h: number, ox: number, oy: number }?)
	if rejectSwap(panel, name) then
		return
	end
	local p = pictures[name]
	if not p then
		-- Never idle_0: that stamped a knight film (outfits) onto trees, forts,
		-- and any missing world pic. Park so a recycled zombie cell cannot stay.
		Panels.park(panel)
		return
	end
	local tall = p.size * Vector3.new(1, squash or 1, 1)
	local shift = p.shift
	if dye ~= nil and dyeArt then
		local atlas = Atlas.pics[name]
		local k = STUDS_PER_PIXEL / ((atlas and atlas[8]) or 1)
		tall = Vector3.new(dyeArt.w * k, dyeArt.h * k * (squash or 1), 0.05)
		shift = Vector3.new(-(dyeArt.w / 2 - dyeArt.ox) * k, (dyeArt.oy - dyeArt.h / 2) * k, p.shift.Z)
	end
	local useDye = dye ~= nil
	if panel.name ~= name or panel.dye ~= dye then
		panel.name = name
		panel.dye = dye
		panel.part.Size = tall
		if useDye then
			local old = panel.decals[panel.sheet]
			if old then
				old.Transparency = 1
			end
			panel.sheet, panel.clear = -1, -1
			local dyeDecal = panel.dyeDecal
			if not dyeDecal then
				dyeDecal = Instance.new("Decal")
				dyeDecal.Face = Enum.NormalId.Front
				dyeDecal.Parent = panel.part
				panel.dyeDecal = dyeDecal
			end
			dyeDecal.TextureContent = dye :: Content
			dyeDecal.UVOffset = Vector2.zero
			dyeDecal.UVScale = Vector2.one
			dyeDecal.Transparency = clear
		else
			if panel.dyeDecal then
				panel.dyeDecal.Transparency = 1
			end
			if panel.sheet ~= p.sheet then
				local old = panel.decals[panel.sheet]
				if old then
					old.Transparency = 1
				end
				panel.sheet, panel.clear = p.sheet, -1
			end
			local decal = panel.decals[p.sheet]
			if not decal then
				decal = Instance.new("Decal")
				decal.Face = Enum.NormalId.Front
				bindTexture(decal, p.sheet)
				decal.Parent = panel.part
				panel.decals[p.sheet] = decal
			end
			decal.UVOffset = p.offset
			decal.UVScale = p.scale
		end
	end
	local face = if useDye then panel.dyeDecal else panel.decals[panel.sheet]
	if face and panel.clear ~= clear then
		panel.clear = clear
		face.Transparency = clear
	end
	local hurt = flash or 0
	if face then
		if tint then
			panel.flash = -1
			face.Color3 = tint
		elseif panel.flash ~= hurt then
			panel.flash = hurt
			-- web flashing() lighter 0.55 → src * (1 + 0.55). Multiply Color3 > 1 is the decal equivalent of that add.
			local b = 1 + hurt * 0.55
			face.Color3 = Color3.new(b, b, b)
		end
	end
	if squash and squash ~= 1 then
		panel.part.Size = tall
	end
	local stand = if roll and roll ~= 0 then turn * CFrame.Angles(0, 0, roll) else turn
	local frame = (stand + feet) * CFrame.new(shift)
	if frame ~= panel.frame then
		panel.frame = frame
		table.insert(moved, panel.part)
		table.insert(frames, frame)
	end
end

-- One propeller/gear frame. `key` changes every frame so UV updates.
function Panels.showUv(
	panel: Panel,
	key: string,
	sheetN: number,
	offset: Vector2,
	scale: Vector2,
	size: Vector3,
	shift: Vector3,
	feet: Vector3
)
	if panel.name ~= key then
		panel.name = key
		panel.part.Size = size
		if panel.sheet ~= sheetN then
			local old = panel.decals[panel.sheet]
			if old then
				old.Transparency = 1
			end
			panel.sheet, panel.clear = sheetN, -1
		end
		local decal = panel.decals[sheetN]
		if not decal then
			decal = Instance.new("Decal")
			decal.Face = Enum.NormalId.Front
			bindTexture(decal, sheetN)
			decal.Parent = panel.part
			panel.decals[sheetN] = decal
		end
		decal.UVOffset = offset
		decal.UVScale = scale
		decal.Transparency = 0
		panel.clear = 0
	end
	local frame = (turn + feet) * CFrame.new(shift)
	if frame ~= panel.frame then
		panel.frame = frame
		table.insert(moved, panel.part)
		table.insert(frames, frame)
	end
end

-- One doll layer. `charFeet` is the character's soles; `px,py` is the web rotateFrom pivot
-- in 128x192 art space (feet at 64,192). Packed origin is that pivot. `angle` is billboard-plane rotation.
function Panels.showDoll(
	panel: Panel,
	name: string,
	charFeet: Vector3,
	px: number,
	py: number,
	angle: number,
	wide: number,
	tall: number,
	flash: number?,
	zNudge: number?,
	originX: number?,
	originY: number?,
	alpha: number?,
	tint: { number }?
)
	if panel.smear then
		panel.smear = false
		panel.part.Transparency = 1
		panel.part.Color = Color3.new(1, 1, 1)
	end
	if rejectSwap(panel, name) then
		return
	end
	local p = pictures[name]
	if not p then
		-- Missing / not-yet-loaded cell: park this layer. Leaving the last picture
		-- at the last CFrame is how custom hair floated at the held Humanoid after ~.
		Panels.park(panel)
		return
	end
	local world = ArtScale.dollWorld()
	local wx = wide * world
	local hy = tall * world
	local size = Vector3.new(p.size.X * wx, p.size.Y * hy, 0.05)
	local shift = Vector3.new(p.shift.X * wx, p.shift.Y * hy, p.shift.Z - (zNudge or 0))
	if originX ~= nil and originY ~= nil then
		local packed = Atlas.pics[name]
		if packed then
			local w, h = packed[4], packed[5]
			local scale = STUDS_PER_PIXEL / (packed[8] or 1) * world
			shift = Vector3.new(-(w / 2 - originX) * scale * wide, (originY - h / 2) * scale * tall, p.shift.Z - (zNudge or 0))
		end
	end
	-- Same cell on the same sheet: skip Size/UV/decal hide. Kind-keyed pooling
	-- (not index) is what stopped hair-as-sword; skipping equal writes is safe.
	local sameCell = panel.name == name and panel.sheet == p.sheet and panel.dollW == size.X and panel.dollH == size.Y
	if not sameCell then
		panel.name = name
		panel.part.Size = size
		panel.dollW, panel.dollH = size.X, size.Y
		if panel.dyeDecal then
			panel.dyeDecal.Transparency = 1
		end
		for sid, d in panel.decals do
			if sid ~= p.sheet then
				d.Transparency = 1
			end
		end
		if panel.sheet ~= p.sheet then
			panel.sheet, panel.clear = p.sheet, -1
		end
		local decal = panel.decals[p.sheet]
		if not decal then
			decal = Instance.new("Decal")
			decal.Face = Enum.NormalId.Front
			bindTexture(decal, p.sheet)
			decal.Parent = panel.part
			panel.decals[p.sheet] = decal
		end
		decal.UVOffset = p.offset
		decal.UVScale = p.scale
		decal.Transparency = 0
		panel.clear = 0
	end
	local face = panel.decals[panel.sheet]
	local hurt = flash or 0
	local see = if alpha ~= nil then math.clamp(alpha, 0, 1) else 1
	if face then
		local tintSame = tint == nil and panel.dollTint == nil
			or (
				tint ~= nil
				and panel.dollTint ~= nil
				and tint[1] == panel.dollTint[1]
				and tint[2] == panel.dollTint[2]
				and tint[3] == panel.dollTint[3]
			)
		if panel.flash ~= hurt or panel.dollAlpha ~= see or not tintSame then
			panel.flash = hurt
			panel.dollAlpha = see
			panel.dollTint = tint
			-- web flashing() lighter 0.55 → src * (1 + 0.55)
			local b = 1 + hurt * 0.55
			if tint then
				face.Color3 = Color3.new(tint[1] * b, tint[2] * b, tint[3] * b)
			else
				face.Color3 = Color3.new(b, b, b)
			end
			face.Transparency = 1 - see
		end
	end
	local ox = -(px - 64) * STUDS_PER_PIXEL * world
	local oy = (192 - py) * STUDS_PER_PIXEL * world
	local pivot = (turn + charFeet) * Vector3.new(ox, oy, 0)
	local stand = if angle ~= 0 then turn * CFrame.Angles(0, 0, angle) else turn
	local frame = (stand + pivot) * CFrame.new(shift)
	if frame ~= panel.frame then
		panel.frame = frame
		table.insert(moved, panel.part)
		table.insert(frames, frame)
	end
end

-- Flat gray blade-trail strip (web #d9dde0). No picture: never the handle.
function Panels.showSmear(
	panel: Panel,
	charFeet: Vector3,
	px: number,
	py: number,
	angle: number,
	wide: number,
	tall: number,
	alpha: number?,
	zNudge: number?,
	tint: { number }?
)
	for _, decal in panel.decals do
		decal.Transparency = 1
	end
	if panel.dyeDecal then
		panel.dyeDecal.Transparency = 1
	end
	panel.smear = true
	panel.owner = "smear"
	panel.name = ""
	panel.sheet = 0
	local see = math.clamp(alpha or 1, 0, 1)
	panel.part.Color = if tint and #tint >= 3
		then Color3.new(tint[1], tint[2], tint[3])
		else Color3.fromRGB(217, 221, 224)
	panel.part.Material = Enum.Material.SmoothPlastic
	panel.part.Transparency = 1 - see
	local spp = STUDS_PER_PIXEL * ArtScale.dollWorld()
	panel.part.Size = Vector3.new(math.max(0.02, wide * spp), math.max(0.02, tall * spp), 0.05)
	local ox = -(px - 64) * spp
	local oy = (192 - py) * spp
	local pivot = (turn + charFeet) * Vector3.new(ox, oy, 0)
	local stand = if angle ~= 0 then turn * CFrame.Angles(0, 0, angle) else turn
	local frame = (stand + pivot) * CFrame.new(0, 0, -(zNudge or 0))
	if frame ~= panel.frame then
		panel.frame = frame
		table.insert(moved, panel.part)
		table.insert(frames, frame)
	end
end

function Panels.home(): Folder
	return folder
end

function Panels.flush()
	if #moved == 0 then
		return
	end
	-- BulkMoveTo only moves parts in Workspace. ViewportFrame WorldModel
	-- dolls must set CFrame directly or they stay at AWAY.
	table.clear(inWorld)
	table.clear(inWorldCf)
	for i, p in moved do
		if p:IsDescendantOf(workspace) then
			table.insert(inWorld, p)
			table.insert(inWorldCf, frames[i])
		else
			p.CFrame = frames[i]
		end
	end
	if #inWorld > 0 then
		workspace:BulkMoveTo(inWorld, inWorldCf, Enum.BulkMoveMode.FireCFrameChanged)
	end
	table.clear(moved)
	table.clear(frames)
end

return Panels
