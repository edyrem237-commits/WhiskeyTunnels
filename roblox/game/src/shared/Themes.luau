--!strict
-- Web js/09-themes.js + css/themes.css. Colours only; never changes the run.
local Themes = {}

export type Palette = {
	id: string,
	name: string,
	paper: Color3,
	text: Color3,
	on: Color3,
	ink: Color3,
	face: Color3,
	slate: Color3,
	raised: Color3,
	lift: Color3,
	frame: Color3,
	line: Color3,
	edge: Color3,
	bright: Color3,
	accent: Color3,
	hp: Color3,
	sta: Color3,
	mana: Color3,
	backdrop: Color3,
}

local function rgb(h: string): Color3
	local n = tonumber(string.sub(h, 2), 16) or 0
	local r, g, b = n // 65536, n // 256 % 256, n % 256
	if Color3 then
		return Color3.fromRGB(r, g, b)
	end
	return { r = r, g = g, b = b } :: any
end

local function pal(id: string, name: string, row: { string }): Palette
	return {
		id = id,
		name = name,
		paper = rgb(row[1]),
		text = rgb(row[2]),
		on = rgb(row[3]),
		ink = rgb(row[4]),
		face = rgb(row[5]),
		slate = rgb(row[6]),
		raised = rgb(row[7]),
		lift = rgb(row[8]),
		frame = rgb(row[9]),
		line = rgb(row[10]),
		edge = rgb(row[11]),
		bright = rgb(row[12]),
		accent = rgb(row[13]),
		hp = rgb(row[14]),
		sta = rgb(row[15]),
		mana = rgb(row[16]),
		backdrop = rgb(row[17]),
	}
end

-- paper text on ink face slate raised lift frame line edge bright accent hp sta mana backdrop
local LIST: { Palette } = {
	pal("classic", "Mahogany", { "#f0ede4", "#dedbd3", "#f0ede4", "#19191a", "#1e1e20", "#252527", "#303033", "#3a3a3d", "#343437", "#49494b", "#565658", "#aaa9a4", "#f0ede4", "#ac5854", "#8e9f76", "#375e82", "#391a16" }),
	pal("gothic", "Gothic", { "#efe6da", "#dccfc4", "#e8dcc6", "#1d0b10", "#150f15", "#1e161e", "#2c202a", "#432834", "#3a2f3b", "#57404d", "#75596a", "#d8b7a4", "#c4283e", "#b3182f", "#a88d52", "#5a3b8c", "#130c12" }),
	pal("brass", "Brass and steam", { "#f5e8cd", "#e0d0b0", "#e3b765", "#20140a", "#14201f", "#1b2a29", "#263937", "#35504c", "#7a5427", "#5d5636", "#9a7238", "#ecc67c", "#dba24a", "#bb4a2c", "#c79a3f", "#2f8784", "#152220" }),
	pal("runes", "Runestone", { "#e8f0f2", "#ccd9de", "#cfe3ea", "#0f1c26", "#14202b", "#1c2a36", "#273846", "#34505f", "#4b5c68", "#40596a", "#64808f", "#b5d6e2", "#74d3ea", "#a9484c", "#7d9c86", "#2f78a8", "#17232e" }),
	pal("embers", "Embers", { "#f6e7d6", "#dfccb9", "#f2b877", "#241009", "#15100e", "#1f1815", "#2e221d", "#4a3024", "#382a23", "#573b2c", "#7c553d", "#f0b27a", "#ff7a2e", "#c8431f", "#b98f45", "#4f6f8a", "#140d0a" }),
	pal("plain", "Barebones", { "#f2f2f2", "#dadada", "#e8e8e8", "#141414", "#181818", "#202020", "#2a2a2a", "#383838", "#202020", "#3a3a3a", "#505050", "#a8a8a8", "#e8e8e8", "#c0504a", "#86a063", "#3f6f9f", "#121212" }),
}

Themes.id = "classic"

function Themes.list(): { Palette }
	return LIST
end

function Themes.of(id: string?): Palette
	for _, p in LIST do
		if p.id == id then
			return p
		end
	end
	return LIST[1]
end

function Themes.apply(id: string): Palette
	local p = Themes.of(id)
	Themes.id = p.id
	return p
end

function Themes.next(id: string?): Palette
	local cur = id or Themes.id
	for i, p in LIST do
		if p.id == cur then
			return LIST[i % #LIST + 1]
		end
	end
	return LIST[1]
end

return Themes
