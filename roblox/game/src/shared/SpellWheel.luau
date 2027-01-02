--!strict
-- Eight-slot spell wheel (js/09-spellwheel.js). Shared so tests can cover layout, hover, the list, and place/take-off.
local Numbers = require("./data/Numbers")

local N = (Numbers :: any).spellSlots or 8
-- Web desktop WHEEL_RX/RY = 158. Tiles are 108×46; neighbours do not overlap at that radius.
local WHEEL_RX, WHEEL_RY = 158, 158
local TOUCH_RX, TOUCH_RY = 196, 112
local TILE_W, TILE_H = 108, 46
local HUB_DEAD = 46
local LIST_W, LIST_H, LIST_X = 112, 38, 408

local Spells = (Numbers.companions :: any).spells or {}
local Book = (Numbers :: any).book or {}

-- Web data/defaults.json names. Roblox Numbers.spells has stats only.
local TITLE: { [string]: string } = {
	fire_bolt = "Firebolt",
	fireball = "Fireball",
	firebolt = "Flamethrower",
	firewall = "Firewall",
	water = "Water Whip",
	stream = "Stream",
	freeze = "Freeze",
	air = "Wind Current",
	lightning = "Lightning",
	earth = "Rubble Revolver",
	heal = "Heal",
	melee_divinity = "Melee Divinity",
	divine_barrier = "Divine Barrier",
	divine_smite = "Divine Smite",
	angel_summon = "Angel Summon",
	void_circle = "Void Circle",
}

local ELCOL: { [string]: string } = {
	fire = "#ff8a3d",
	water = "#4ba8e1",
	air = "#cfd6de",
	earth = "#a0723c",
	clerical = "#7ee07e",
	ice = "#bfe9ff",
	lightning = "#7fe3ff",
}

-- Same headings as js/01-config.js MAGIC_CATEGORIES, plus element extras (stream, freeze, lightning).
local CATEGORIES: {
	{
		id: string,
		name: string,
		color: string,
		clericOnly: boolean,
		spells: { string },
	}
} = {
	{ id = "fire", name = "Fire", color = "#ff8a3d", clericOnly = false, spells = { "fire_bolt", "firebolt", "fireball", "firewall" } },
	{ id = "water", name = "Water", color = "#4ba8e1", clericOnly = false, spells = { "water", "stream", "freeze" } },
	{ id = "air", name = "Air", color = "#cfd6de", clericOnly = false, spells = { "air", "lightning" } },
	{ id = "earth", name = "Earth", color = "#a0723c", clericOnly = false, spells = { "earth" } },
	{ id = "clerical", name = "Clerical", color = "#7ee07e", clericOnly = true, spells = { "heal", "melee_divinity", "divine_barrier", "divine_smite", "angel_summon", "void_circle" } },
}

local ELEMENT: { [string]: string } = {}
for _, cat in CATEGORIES do
	for _, id in cat.spells do
		ELEMENT[id] = cat.id
	end
end

local HELD: { [string]: boolean } = {
	firebolt = true,
	stream = true,
	water = true,
	air = true,
	earth = true,
}

local SpellWheel = {}

local Divine = (Numbers :: any).divine.spells
local function spec(id: string): any
	return Divine[id] or Spells[id] or Book[id]
end

function SpellWheel.slotCount(): number
	return N
end

function SpellWheel.tileSize(scale: number?): (number, number)
	local s = scale or 1
	return TILE_W * s, TILE_H * s
end

function SpellWheel.radius(scale: number?, touch: boolean?): (number, number)
	local s = scale or 1
	if touch then
		return TOUCH_RX * s, TOUCH_RY * s
	end
	return WHEEL_RX * s, WHEEL_RY * s
end

-- Hud uses the same 1400×800 fit so the wheel is legible on a phone and not tiny on a large screen.
function SpellWheel.uiScale(vw: number, vh: number): number
	return math.clamp(math.min(vw / 1400, vh / 800), 0.65, 1.35)
end

function SpellWheel.parse(csv: string?): { string? }
	if type(csv) ~= "string" or csv == "" then
		local out = table.create(N)
		for i = 1, N do
			out[i] = nil
		end
		return out
	end
	local parts = string.split(csv, ",")
	local n = math.max(N, #parts)
	local out = table.create(n)
	for i = 1, n do
		local s = parts[i]
		out[i] = if s and s ~= "" then s else nil
	end
	return out
end

function SpellWheel.encode(slots: { string? }): string
	local n = math.max(N, #slots)
	local parts: { string } = {}
	for i = 1, n do
		local id = slots[i]
		table.insert(parts, if id and id ~= "" then id else "")
	end
	while #parts > N and parts[#parts] == "" do
		table.remove(parts)
	end
	return table.concat(parts, ",")
end

function SpellWheel.angle(i: number, count: number): number
	return -math.pi / 2 + ((i - 1) / count) * math.pi * 2
end

function SpellWheel.hover(mx: number, my: number, cx: number, cy: number, count: number, scale: number?, touch: boolean?): number
	if count < 1 then
		return -1
	end
	local s = scale or 1
	local rx, ry = SpellWheel.radius(s, touch)
	local k = if count > 8 then count / 8 else 1
	rx, ry = rx * k, ry * k
	local dx = (mx - cx) / (rx / ry)
	local dy = my - cy
	if math.sqrt(dx * dx + dy * dy) < HUB_DEAD * s then
		return -1
	end
	local a = math.atan2(dy, dx)
	local t = ((a + math.pi / 2) / (math.pi * 2)) * count
	return ((math.round(t) % count) + count) % count
end

function SpellWheel.cycle(slots: { string? }, from: number): (string?, number)
	local n = math.max(SpellWheel.slotCount(), #slots)
	local start = if from >= 1 then from else 0
	for i = 1, n do
		local idx = (start + i - 1) % n + 1
		local id = slots[idx]
		if id and id ~= "" then
			return id, idx
		end
	end
	return nil, start
end

function SpellWheel.layout(cx: number, cy: number, count: number, scale: number?, touch: boolean?): { { x: number, y: number } }
	local s = scale or 1
	local rx, ry = SpellWheel.radius(s, touch)
	local k = if count > 8 then count / 8 else 1
	rx, ry = rx * k, ry * k
	local out = table.create(count)
	for i = 1, count do
		local a = SpellWheel.angle(i, count)
		out[i] = { x = cx + math.cos(a) * rx, y = cy + math.sin(a) * ry }
	end
	return out
end

function SpellWheel.title(id: string): string
	if TITLE[id] then
		return TITLE[id]
	end
	return (id:gsub("_", " "):gsub("(%a)([%w_']*)", function(a, b)
		return string.upper(a) .. b
	end))
end

function SpellWheel.elementOf(id: string): string?
	return ELEMENT[id]
end

function SpellWheel.colorOf(id: string): string
	local el = ELEMENT[id]
	return (el and ELCOL[el]) or "#b8b6b0"
end

function SpellWheel.categories(): typeof(CATEGORIES)
	return CATEGORIES
end

function SpellWheel.spec(id: string): any
	return spec(id)
end

function SpellWheel.sub(id: string): string
	local sp = spec(id)
	if not sp then
		return ""
	end
	if id == "heal" or id == "melee_divinity" then
		return `{sp.manaPerSecond} MP/S`
	end
	if id == "divine_barrier" then
		return `{sp.mana} MP/PIECE`
	end
	if HELD[id] then
		if sp.manaPerSecond then
			return `{sp.manaPerSecond} MP/S`
		end
		if id == "water" then
			return `{sp.mana or 0} MP / LASH`
		end
		if id == "earth" then
			return `{sp.mana or 0} MP / STONE`
		end
		return `{sp.mana or 0} MP`
	end
	if sp.manaPerTile then
		return `{sp.manaPerTile} MP/TILE`
	end
	if sp.mana and sp.mana > 0 then
		local cd = if sp.cooldown then ` / {sp.cooldown}S` else ""
		return `{sp.mana} MP{cd}`
	end
	return ""
end

function SpellWheel.catOpen(id: string, className: string, allowAny: boolean?): boolean
	if allowAny then
		return true
	end
	local el = ELEMENT[id]
	if not el then
		return false
	end
	if el == "clerical" then
		return className == "cleric"
	end
	return className == "mage"
end

function SpellWheel.filledCount(slots: { string? }): number
	local n = 0
	local cap = math.max(N, #slots)
	for i = 1, cap do
		local id = slots[i]
		if id and id ~= "" then
			n += 1
		end
	end
	return n
end

-- Put `id` on 1-based place `i`. A spell already on the wheel swaps with what was there.
function SpellWheel.place(slots: { string? }, id: string, i: number): boolean
	if id == "" or i < 1 then
		return false
	end
	local cap = math.max(N, #slots, i)
	local from: number? = nil
	for k = 1, cap do
		if slots[k] == id then
			from = k
			break
		end
	end
	local old = slots[i]
	if from then
		slots[from] = old
	end
	slots[i] = id
	return true
end

-- Take a spell off. The last one stays, so there is always something to cast.
function SpellWheel.takeOff(slots: { string? }, i: number): boolean
	local old = slots[i]
	if not old or old == "" then
		return false
	end
	if SpellWheel.filledCount(slots) < 2 then
		return false
	end
	slots[i] = nil
	return true
end

export type ListItem = { id: string, name: string, color: string, unlocked: boolean, sub: string }
export type ListRow = { id: string, name: string, color: string, open: boolean, ord: number, items: { ListItem } }
export type ListCell = { slot: number, id: string, x: number, y: number, w: number, h: number, item: ListItem? }
export type ListHead = { name: string, open: boolean, color: string, x: number, y: number }
export type ListLayout = {
	x: number,
	y: number,
	w: number,
	h: number,
	cols: number,
	cells: { ListCell },
	heads: { ListHead },
	hubX: number,
	hubY: number,
}

function SpellWheel.listRows(className: string, known: { [string]: boolean }, allowAny: boolean?): { ListRow }
	local rows: { ListRow } = {}
	for _, cat in CATEGORIES do
		local open = allowAny == true or (if cat.clericOnly then className == "cleric" else className == "mage")
		local items: { ListItem } = {}
		for _, id in cat.spells do
			if spec(id) then
				local unlocked = open and known[id] == true
				table.insert(items, {
					id = id,
					name = SpellWheel.title(id),
					color = cat.color,
					unlocked = unlocked,
					sub = if unlocked then SpellWheel.sub(id) else (if open then "NOT LEARNED" else (if cat.clericOnly then "CLERIC ONLY" else "LOCKED")),
				})
			end
		end
		table.insert(rows, { id = cat.id, name = cat.name, color = cat.color, open = open, ord = #rows + 1, items = items })
	end
	table.sort(rows, function(a, b)
		if a.open ~= b.open then
			return a.open
		end
		return a.ord < b.ord
	end)
	return rows
end

function SpellWheel.listLayout(vw: number, vh: number, slots: { string? }, rows: { ListRow }): ListLayout
	local function tall(cols: number): number
		local h = 0
		for _, r in rows do
			h += 28 + math.ceil(math.max(1, #r.items) / cols) * (LIST_H + 6)
		end
		return h
	end
	local fit = math.max(1, math.floor((vw - 8 - LIST_X - 14) / (LIST_W + 6)))
	local cols = math.min(4, fit)
	while cols < fit and 100 + tall(cols) > vh - 8 do
		cols += 1
	end
	local w = LIST_X + cols * (LIST_W + 6) + 14
	local h = math.max(430, 100 + tall(cols))
	local x = math.round(math.max(4, (vw - w) / 2))
	local y = math.round(math.max(4, (vh - h) / 2))
	local cells: { ListCell } = {}
	local heads: { ListHead } = {}
	local n = math.max(N, #slots)
	for i = 1, n do
		local a = SpellWheel.angle(i, n)
		local cx = x + 200 + math.cos(a) * 132
		local cy = y + h / 2 + 8 + math.sin(a) * 146
		table.insert(cells, {
			slot = i,
			id = slots[i] or "",
			x = cx - 54,
			y = cy - 21,
			w = 108,
			h = 42,
			item = nil,
		})
	end
	local ry = y + 58
	for _, r in rows do
		table.insert(heads, { name = r.name, open = r.open, color = r.color, x = x + LIST_X, y = ry })
		for k, item in r.items do
			table.insert(cells, {
				slot = -1,
				id = item.id,
				x = x + LIST_X + ((k - 1) % cols) * (LIST_W + 6),
				y = ry + 22 + math.floor((k - 1) / cols) * (LIST_H + 6),
				w = LIST_W,
				h = LIST_H,
				item = item,
			})
		end
		ry += 28 + math.ceil(math.max(1, #r.items) / cols) * (LIST_H + 6)
	end
	return {
		x = x,
		y = y,
		w = w,
		h = h,
		cols = cols,
		cells = cells,
		heads = heads,
		hubX = x + 200,
		hubY = y + h / 2 + 8,
	}
end

function SpellWheel.overCell(mx: number, my: number, c: ListCell): boolean
	return mx >= c.x and mx < c.x + c.w and my >= c.y and my < c.y + c.h
end

-- Clamp the wheel so tiles stay on screen (web openRadial).
function SpellWheel.clampCentre(mx: number, my: number, vw: number, vh: number, scale: number?): (number, number)
	local s = scale or 1
	local padX, padTop, padBot = 224 * s, 195 * s, 235 * s
	return math.clamp(mx, padX, math.max(padX, vw - padX)), math.clamp(my, padTop, math.max(padTop, vh - padBot))
end

return SpellWheel
