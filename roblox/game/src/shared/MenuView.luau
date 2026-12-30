--!strict
-- Web main menu layout (css/game.css, js/17-menu.js) as numbers. No Roblox objects.
-- Campaign, editor, invite codes, and public lobbies are left out; Roblox servers handle joining.
local MenuCopy = require("./MenuCopy")
local MenuStats = require("./MenuStats")
local Themes = require("./Themes")
local Keys = require("./Keys")
local Looks = require("./Looks")
local MenuParty = require("./MenuParty")
local Numbers = require("./data/Numbers")

local MenuView = {}

MenuView.INSET = 58
MenuView.CHAT_W = 380
MenuView.CHAT_H = 132
MenuView.SHELL_MAX = 1600
MenuView.TITLE = "SPIRIT TUNNELS"
MenuView.TITLE_LINE1 = "SPIRIT"
MenuView.TITLE_LINE2 = "TUNNELS"

MenuView.SIZES = {
	{ w = 1366, h = 768, name = "laptop" },
	{ w = 1920, h = 1080, name = "desktop" },
	{ w = 2560, h = 1080, name = "wide" },
	{ w = 844, h = 390, name = "phone" },
}

-- Web UI.display is Cormorant/Georgia serif; closest built-in is Garamond.
-- Web uiText is system-ui (600 on buttons/roster); closest built-in is Gotham / GothamBold.
MenuView.FONTS = {
	classic = "Garamond",
	gothic = "Garamond",
	brass = "Garamond",
	runes = "Garamond",
	embers = "Garamond",
	plain = "Gotham",
	body = "Gotham",
}

export type Rect = { x: number, y: number, w: number, h: number }
export type Node = {
	id: string,
	kind: string,
	x: number,
	y: number,
	w: number,
	h: number,
	text: string?,
	dest: string?,
	on: boolean?,
	font: string?,
	size: number?,
	role: string?,
	themeArt: string?,
	layer: string?,
	align: string?,
	who: string?,
	looks: string?,
	fill: number?,
	pic: string?,
	seed: number?,
}

export type Slot = { class: string, subclass: string?, looks: string?, weapon: string? }

export type State = {
	screen: string,
	mode: string,
	mapId: string,
	theme: string,
	partyTab: string,
	lookTab: string?,
	edit: number,
	overlay: string?,
	settingsTab: string,
	party: { Slot },
	gender: string,
	guest: boolean?,
	fight: string?,
	faceDir: number?,
	seed: number?,
	facing: string?,
	charName: string?,
	lookSearch: string?,
	hairColor: string?,
	clothColor: string?,
	clothClass: string?,
	vol: { master: number, sfx: number, ui: number, ambience: number, music: number }?,
}

MenuView.PACKED_LOOKS = { "Hair", "Eyes", "Mouth", "Beard" }
MenuView.MISSING_LOOKS = { "Brows", "Mustache", "Marks", "Extras" }

function MenuView.letterSpace(s: string): string
	local out = {}
	for _, code in utf8.codes(s) do
		local c = utf8.char(code)
		if c == " " then
			table.insert(out, "  ")
		else
			table.insert(out, c)
			table.insert(out, " ")
		end
	end
	return (table.concat(out):gsub(" $", ""))
end

function MenuView.partyEncode(state: State): string
	return MenuParty.encode(MenuParty.fromMenu(MenuView.playMode(state), state.mapId, state.party, state.seed or 7))
end

function MenuView.uiScale(vw: number, vh: number): number
	return math.max(1, math.min(vw / 1920, vh / 945))
end

function MenuView.narrow(vw: number): boolean
	return vw <= 880
end

function MenuView.clamp(n: number, a: number, b: number): number
	return math.max(a, math.min(b, n))
end

function MenuView.rect(x: number, y: number, w: number, h: number): Rect
	return { x = x, y = y, w = w, h = h }
end

function MenuView.overlap(a: Rect, b: Rect): boolean
	return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end

function MenuView.topBar(vw: number, _vh: number): Rect
	return MenuView.rect(0, 0, vw, MenuView.INSET)
end

-- Chat is hidden while the menu is open, so layout does not dodge the Roblox chat box.
function MenuView.chatRect(_vw: number, vh: number): Rect
	return MenuView.rect(0, vh + 8, 1, 1)
end

function MenuView.blank(): State
	return {
		screen = "home",
		mode = "waves",
		mapId = "field",
		theme = "classic",
		partyTab = "class",
		lookTab = "Hair",
		edit = 0,
		overlay = nil,
		settingsTab = "theme",
		party = {
			{ class = "knight", looks = Looks.encode(Looks.blank("Male", 0)) },
			{ class = "mage", looks = Looks.encode(Looks.blank("Female", 1)) },
			{ class = "cleric", looks = Looks.encode(Looks.blank("Male", 2)) },
			{ class = "barbarian", looks = Looks.encode(Looks.blank("Male", 3)) },
		},
		gender = "Male",
		guest = false,
		fight = "window",
		faceDir = 2,
		seed = 7,
		charName = "",
		lookSearch = "",
		hairColor = "dark_brown",
		clothColor = "default",
		clothClass = "villager",
		facing = "hold",
		vol = { master = 1, sfx = 1, ui = 1, ambience = 1, music = 1 },
	}
end

function MenuView.playMode(state: State): string
	if state.mode == "delve" then
		return "delve"
	end
	if state.mapId == "islands" then
		return "islands"
	end
	return "waves"
end

function MenuView.goLabel(state: State): string
	if state.mode == "waves" then
		return MenuCopy.startWaves
	end
	return MenuCopy.startDungeon
end

function MenuView.displayFont(theme: string): string
	return MenuView.FONTS[theme] or MenuView.FONTS.classic
end

function MenuView.artKey(theme: string, piece: string): string
	if theme == "plain" then
		return ""
	end
	if theme == "classic" then
		if piece == "back" then
			return "wood"
		end
		return piece
	end
	return theme .. "_" .. piece
end

local function node(id: string, kind: string, r: Rect, extra: { [string]: any }?): Node
	local n: Node = { id = id, kind = kind, x = r.x, y = r.y, w = r.w, h = r.h }
	if extra then
		for k, v in extra do
			(n :: any)[k] = v
		end
	end
	return n
end

local function shellBox(vw: number): (number, number)
	local shellW = math.min(vw, MenuView.SHELL_MAX)
	local shellX = (vw - shellW) / 2
	return shellX, shellW
end

function MenuView.navWidth(vw: number, vh: number): number
	local ui = MenuView.uiScale(vw, vh)
	if MenuView.narrow(vw) then
		return math.min(420, 0.80 * vw, math.max(0.46 * vh, 270))
	end
	return math.min(0.36 * vw, 510 * ui, math.max(0.46 * vh, 270 * ui))
end

function MenuView.windowRect(vw: number, vh: number): Rect?
	if MenuView.narrow(vw) then
		return nil
	end
	local ui = MenuView.uiScale(vw, vh)
	local shellX, shellW = shellBox(vw)
	local boxLeft = shellX + shellW * 0.50
	local boxRight = shellX + shellW * 0.95
	local boxW = boxRight - boxLeft
	local winH = math.min(0.88 * vh, 0.62 * vw, 990 * ui)
	local winW = winH * (608 / 843)
	local winX = boxLeft + (boxW - winW) / 2
	local winY = (vh - winH) / 2
	if winY < MenuView.INSET then
		winY = MenuView.INSET
	end
	if winY + winH > vh then
		winH = vh - winY
		winW = winH * (608 / 843)
	end
	return MenuView.rect(winX, winY, winW, winH)
end

local function homeColumn(vw: number, vh: number, screen: string, guest: boolean?): { Node }
	local ui = MenuView.uiScale(vw, vh)
	local short = vh <= 740
	local tiny = vh <= 640
	local phone = vh <= 500
	local navW = MenuView.navWidth(vw, vh)
	local shellX, shellW = shellBox(vw)
	local pad = shellW * 0.07
	local x = shellX + pad
	if MenuView.narrow(vw) then
		x = (vw - navW) / 2
	end
	local titleSize = navW * (if phone then 0.12 elseif short then 0.15 else 0.17)
	local titleH = titleSize * 0.92 * 2 + (if phone then 8 else 12)
	-- CSS: an arch keeps its 490/197 art; leave that much room above the panel so it never covers the title.
	local archH = navW * (197 / 490)
	local padSide = math.min(0.035 * vw, 52 * ui)
	local padBot = if phone then 6 elseif short then 10 else 30
	local gap = MenuView.clamp(0.011 * vh, if phone then 3 else 5, 15)
	local btnH = MenuView.clamp(0.052 * vh, if phone then 26 else 34, 59)
	local btnFont = MenuView.clamp(0.031 * vh, if phone then 16 else 20, 30)
	local labelH = if short then 0 else 22
	-- Web: Play, Multiplayer, Settings, Character creator, Version history, Credits.
	-- Open editor stays out (no in-run editor on Roblox).
	local homeBtns = if guest
		then { "looks", "settings", "news", "credits" }
		elseif screen == "home"
		then { "play", "multiplayer", "settings", "creator", "news", "credits" }
		else { "dungeon", "waves", "settings", "creator", "back" }
	local nBtn = #homeBtns
	local innerH = labelH + nBtn * btnH + (nBtn - 1) * gap + padBot + 8
	local navMin = 0.49 * vh
	local navH = math.max(innerH, if tiny then innerH else navMin)
	local colH = titleH + archH + navH
	local y = (vh - colH) / 2
	if y < MenuView.INSET + 8 then
		y = MenuView.INSET + 8
	end
	local chat = MenuView.chatRect(vw, vh)
	if y + colH > chat.y and x < chat.x + chat.w then
		local right = chat.x + chat.w + 8
		if right + navW <= vw - 8 then
			x = right
			y = math.max(MenuView.INSET + 8, (vh - colH) / 2)
		else
			local fit = chat.y - 8 - (titleH + archH)
			if fit > innerH then
				navH = fit
				colH = titleH + archH + navH
			else
				y = MenuView.INSET + 4
				navH = math.max(innerH, chat.y - 8 - y - titleH - archH)
				colH = titleH + archH + navH
			end
		end
	end
	if y + colH > vh - 4 then
		navH = math.max(72, vh - 4 - y - titleH - archH)
		if y + titleH + archH + navH > vh - 4 then
			y = MenuView.INSET + 4
			navH = math.max(72, vh - 4 - y - titleH - archH)
		end
		colH = titleH + archH + navH
	end
	-- After the panel is clamped to the viewport, shrink Play…Credits so every web row still fits.
	local nLink = 0
	for _, id in homeBtns do
		if id == "news" or id == "credits" then
			nLink += 1
		end
	end
	local nMain = nBtn - nLink
	local linkH = if phone then 16 elseif short then 22 else 28
	local lineGap = if phone then 0 else math.max(2, MenuView.clamp(0.017 * vh, 2, 20))
	local avail = navH - 10 - labelH - (nBtn - 1) * gap - nLink * lineGap - 6
	if nMain > 0 then
		btnH = math.clamp((avail - nLink * linkH) / math.max(1, nMain), if phone then 15 else 22, btnH)
	end
	local nodes: { Node } = {}
	table.insert(
		nodes,
		node("title", "title", MenuView.rect(x, y, navW, titleH), {
			text = MenuView.TITLE,
			font = "display",
			size = titleSize,
		})
	)
	local navY = y + titleH + archH
	table.insert(
		nodes,
		node("archCap", "image", MenuView.rect(x - navW * 0.04, navY - navW * (197 / 490), navW * 1.08, navW * (197 / 490)), {
			themeArt = "arch",
		})
	)
	table.insert(
		nodes,
		node("nav", "panel", MenuView.rect(x, navY, navW, navH), { role = "arch" })
	)
	local by = navY + 8
	if labelH > 0 then
		table.insert(
			nodes,
			node("label", "label", MenuView.rect(x + padSide, by, navW - padSide * 2, 16), {
				text = MenuView.letterSpace(string.upper(if screen == "home" then MenuCopy.screenHome else MenuCopy.screenModes)),
				size = 12,
				role = "center",
				align = "center",
			})
		)
		by += labelH
	end
	local texts: { [string]: string } = {
		play = MenuCopy.play,
		multiplayer = "Multiplayer",
		looks = "Your character",
		settings = MenuCopy.settings,
		creator = MenuCopy.creator,
		news = MenuCopy.versionButton,
		credits = MenuCopy.creditsButton,
		dungeon = MenuCopy.dungeons,
		waves = MenuCopy.waves,
		back = MenuCopy.back,
	}
	local dests: { [string]: string } = {
		play = "modes",
		multiplayer = "friends",
		looks = "party:waves",
		settings = "overlay:settings",
		creator = "creator",
		news = "overlay:news",
		credits = "overlay:credits",
		dungeon = "party:delve",
		waves = "party:waves",
		back = "home",
	}
	if guest then
		table.insert(
			nodes,
			node("waiting", "label", MenuView.rect(x + padSide, by, navW - padSide * 2, btnH + 8), {
				text = "Joined — waiting for the host to start.",
				font = "display",
				size = math.max(14, btnFont - 4),
				role = "center",
				align = "center",
			})
		)
		by += btnH + gap + 8
	end
	for i, id in homeBtns do
		local h = btnH
		local role = if id == "play" and screen == "home"
			then "primary"
			elseif id == "news" or id == "credits" then "link"
			else "secondary"
		if role == "link" then
			h = if phone then 18 elseif short then 22 else 28
		end
		local size = if role == "link" then (if phone then 11 elseif short then 12 else 13) else btnFont
		local label = texts[id]
		-- Phone and short screens: web drops letter-spacing to 0.02em so the words stay inside the panel.
		if role == "link" and not phone and not short then
			label = MenuView.letterSpace(string.upper(label))
		elseif role == "link" then
			label = if id == "news" then MenuCopy.versionTitle else MenuCopy.creditsButton
		end
		if id == "news" or id == "credits" then
			table.insert(
				nodes,
				node(id .. "Line", "panel", MenuView.rect(x + padSide, by + 2, navW - padSide * 2, 1), {
					role = "line",
				})
			)
			if not phone then
				by += math.max(2, MenuView.clamp(0.017 * vh, 2, 20))
			end
		end
		if by + h > navY + navH - 2 then
			h = navY + navH - 2 - by
		end
		if h < 14 then
			break
		end
		table.insert(
			nodes,
			node(id, "button", MenuView.rect(x + padSide, by, navW - padSide * 2, h), {
				text = label,
				dest = dests[id],
				on = id == "play" and screen == "home",
				font = if role == "link" then "body" else "display",
				size = size,
				role = role,
				align = "center",
			})
		)
		by += h + gap
		if not phone and i == nBtn - 1 and (id == "creator" or id == "back") then
			by += math.max(2, gap * 0.4)
		end
	end
	return nodes
end

local function itemName(id: string): string
	local items = (Numbers :: any).loot and (Numbers :: any).loot.items
	local it = if items then items[id] else nil
	if it and type(it.name) == "string" and it.name ~= "" then
		return it.name
	end
	local pretty = string.gsub(id, "_", " ")
	return (string.gsub(pretty, "^%l", string.upper))
end

function MenuView.prettyLook(id: string): string
	return Looks.hairLabel(id)
end

function MenuView.bodyPic(who: string?, looks: string?): string
	local look = Looks.decode(looks)
	local className = MenuParty.parentOf(who or "knight")
	local prefix = Looks.bodyPrefix(className, Looks.feminine(look))
	return Looks.idlePic(if prefix ~= "" then prefix else "", 0)
end

function MenuView.kitLines(raw: string, classId: string?): string
	if classId then
		local kit = (MenuStats :: any).kits and (MenuStats :: any).kits[classId]
		if kit and kit.items then
			local lines = {}
			for _, name in kit.items do
				table.insert(lines, "•  " .. name)
			end
			if #lines > 0 then
				return table.concat(lines, "\n")
			end
		end
	end
	local lines = {}
	for part in string.gmatch(raw, "[^,]+") do
		local trimmed = string.gsub(part, "^%s+", "")
		trimmed = string.gsub(trimmed, "%s+$", "")
		local id, n = string.match(trimmed, "^(.-)%s+[x×](%d+)$")
		if not id then
			id = trimmed
		end
		id = string.gsub(id, "^%s+", "")
		id = string.gsub(id, "%s+$", "")
		local name = itemName(id)
		if n then
			name = name .. "  ×  " .. n
		end
		table.insert(lines, "•  " .. name)
	end
	return table.concat(lines, "\n")
end

local function classTitle(member: Slot): string
	local id = member.subclass or member.class
	if id == "bowman" then
		return "Bowman"
	elseif id == "nun" then
		return "Nun"
	elseif id == "carpenter" then
		return "Carpenter"
	elseif id == "musketeer" then
		return "Musketeer"
	elseif id == "mage_musketeer" then
		return "Mage musketeer"
	elseif id == "glyph_engineer" then
		return "Glyph engineer"
	end
	local cls = MenuCopy.classes[member.class]
	return if cls then cls.name else member.class
end

local function addStatBars(nodes: { Node }, x: number, y: number, w: number, c: any): number
	-- Web showClass: Health = round(c.hp * SC.base), bar.max = max(150*SC.base, n).
	local shown = (MenuStats :: any).shown[c.id]
	local health = if shown then shown.health else math.round((c.hp or 0) * ((MenuStats :: any).base or 0.25))
	local stamina = if shown then shown.stamina else math.round(c.stamina or 0)
	local mana = if shown then shown.mana else math.round(c.mana or 0)
	local ink = if shown then shown.ink else math.round(c.ink or 0)
	local healthBar = if shown then shown.healthBar else math.max(150 * ((MenuStats :: any).base or 0.25), health)
	local stats = {
		{ "Health", health, healthBar },
		{ "Stamina", stamina, if shown then shown.staminaBar else 150 },
	}
	if mana > 0 then
		table.insert(stats, { "Mana", mana, 150 })
	end
	if ink > 0 then
		table.insert(stats, { "Ink", ink, 80 })
	end
	local colW = (w - 20) / 2
	for i, s in stats do
		local col = (i - 1) % 2
		local row = math.floor((i - 1) / 2)
		local sx = x + col * (colW + 20)
		local sy = y + row * 38
		table.insert(
			nodes,
			node("statL_" .. s[1], "label", MenuView.rect(sx, sy, colW - 44, 16), {
				text = s[1],
				size = 13,
				role = "body",
			})
		)
		table.insert(
			nodes,
			node("statV_" .. s[1], "label", MenuView.rect(sx + colW - 40, sy, 40, 16), {
				text = tostring(s[2]),
				size = 13,
				role = "body",
				align = "right",
			})
		)
		table.insert(
			nodes,
			node("statB_" .. s[1], "panel", MenuView.rect(sx, sy + 18, colW, 6), {
				role = "bar",
				fill = math.min(1, s[2] / s[3]),
			})
		)
	end
	return y + math.ceil(#stats / 2) * 38
end

local LOOK_KIND: { [string]: string } = {
	Hair = "hair",
	Eyes = "eyes",
	Brows = "brows",
	Mouth = "mouth",
	Beard = "beard",
	Mustache = "mustache",
	Marks = "blemish",
	Extras = "acc",
}

local function lookListFor(tab: string, gender: string?): { string }
	if tab == "Hair" then
		return Looks.hairs(gender)
	elseif tab == "Eyes" then
		return Looks.eyes()
	elseif tab == "Mouth" then
		return Looks.mouths()
	elseif tab == "Beard" then
		return Looks.beards()
	elseif tab == "Brows" then
		return Looks.brows()
	elseif tab == "Mustache" then
		return Looks.mustaches()
	elseif tab == "Marks" then
		return Looks.marks()
	elseif tab == "Extras" then
		return Looks.extras()
	end
	return {}
end

local function addLookPicker(
	nodes: { Node },
	x: number,
	y: number,
	w: number,
	bottom: number,
	state: State,
	slot: Slot?,
	cols: number,
	chat: Rect?
): number
	local look = Looks.decode(if slot then slot.looks else nil)
	look.gender = state.gender
	local tabs = MenuCopy.lookTabs
	local tab = state.lookTab or "Hair"
	if not table.find(tabs, tab) then
		tab = "Hair"
	end
	local gy = y
	local rows = if w < 420 then 2 else 1
	local per = math.ceil(#tabs / rows)
	local tw = (w - (per - 1) * 4) / per
	for i, name in tabs do
		local col = (i - 1) % per
		local row = math.floor((i - 1) / per)
		table.insert(
			nodes,
			node("lookTab_" .. name, "button", MenuView.rect(x + col * (tw + 4), gy + row * 28, tw, 26), {
				text = name,
				dest = "looktab:" .. name,
				on = tab == name,
				size = 13,
				align = "center",
			})
		)
	end
	gy += rows * 28 + 6
	table.insert(
		nodes,
		node("lookSearch", "input", MenuView.rect(x, gy, math.min(220, w * 0.45), 26), {
			text = if (state.lookSearch or "") ~= "" then state.lookSearch else "Search",
			dest = "looksearch",
			size = 14,
			role = "body",
			align = "left",
		})
	)
	if state.screen ~= "creator" then
		table.insert(
			nodes,
			node("turnLeft", "button", MenuView.rect(x + w - 248, gy, 36, 26), {
				text = "<",
				dest = "face:-1",
				size = 16,
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("turnLab", "label", MenuView.rect(x + w - 208, gy, 44, 26), {
				text = "Turn",
				size = 13,
				role = "body",
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("turnRight", "button", MenuView.rect(x + w - 160, gy, 36, 26), {
				text = ">",
				dest = "face:1",
				size = 16,
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("randomize", "button", MenuView.rect(x + w - 118, gy, 118, 26), {
				text = MenuCopy.randomize,
				dest = "look:randomize",
				size = 13,
				align = "center",
			})
		)
	end
	gy += 30
	if tab == "Hair" then
		local colorIds = Looks.hairColorIds()
		local sw = 18
		local gap = 3
		local colsC = math.max(1, math.floor((w + gap) / (sw + gap)))
		local curColor = look.hairColor or Looks.defaultHairColor(if slot then 0 else 0)
		if slot then
			local idx = if state.screen == "creator" then 0 else state.edit
			curColor = Looks.hairColorOf(look, idx)
		end
		for i, id in colorIds do
			local col = (i - 1) % colsC
			local row = math.floor((i - 1) / colsC)
			table.insert(
				nodes,
				node("hairCol_" .. id, "button", MenuView.rect(x + col * (sw + gap), gy + row * (sw + gap), sw, sw), {
					text = "",
					dest = "lookcolor:" .. id,
					on = curColor == id,
					role = "swatch",
					who = id,
					pic = Looks.hairHex(id),
					size = 10,
					align = "center",
				})
			)
		end
		gy += math.ceil(#colorIds / colsC) * (sw + gap) + 6
	end
	local dir = state.faceDir or 2
	local ids = lookListFor(tab, state.gender)
	local q = string.lower(state.lookSearch or "")
	local cell = math.max(36, math.min(56, (w - (cols - 1) * 4) / cols))
	if chat and gy + cell > chat.y and x < chat.x + chat.w then
		local right = chat.x + chat.w + 8
		w = math.max(cell, x + w - right)
		x = right
		cols = math.max(1, math.floor((w + 4) / (cell + 4)))
		cell = math.max(28, math.min(56, (w - (cols - 1) * 4) / cols))
	end
	local kind = LOOK_KIND[tab] or string.lower(tab)
	local shownN = 0
	local cur: { [string]: string } = {
		Hair = look.hair,
		Eyes = look.eyes or "",
		Mouth = look.mouth or "",
		Beard = look.beard or "none",
		Mustache = look.mustache or "none",
		Brows = look.brows or "default",
		Marks = look.blemish or "none",
		Extras = look.faceAcc or "none",
	}
	-- Web .look-grid: auto-fill minmax(72px). Only stamp rows that fit; ScrollingFrame holds the rest.
	cols = math.max(1, math.floor((w + 5) / 77))
	cell = math.max(56, math.min(88, (w - (cols - 1) * 5) / cols))
	-- Web .look-tile font-size 11px wraps to two lines inside the tile width.
	local rowH = cell + 32
	local visRows = math.max(1, math.floor((bottom - gy) / rowH))
	local filtered = {}
	for _, id in ids do
		local label = if tab == "Hair" then Looks.hairLabel(id) else Looks.lookLabel(id)
		if q == "" or string.find(string.lower(id), q, 1, true) or string.find(string.lower(label), q, 1, true) then
			table.insert(filtered, id)
		end
	end
	table.insert(
		nodes,
		node("lookPane", "panel", MenuView.rect(x, gy, w, math.max(40, bottom - gy)), { role = "lookPane" })
	)
	for _, id in filtered do
		local col = shownN % cols
		local row = math.floor(shownN / cols)
		shownN += 1
		local sy = gy + row * rowH
		local tileLook = table.clone(look)
		if tab == "Hair" then
			tileLook.hair = id
		elseif tab == "Eyes" then
			tileLook.eyes = id
		elseif tab == "Mouth" then
			tileLook.mouth = id
		elseif tab == "Beard" then
			tileLook.beard = id
		end
		table.insert(
			nodes,
			node("swatch_" .. tab .. "_" .. id, "button", MenuView.rect(x + col * (cell + 5), sy, cell, cell), {
				text = "",
				dest = "lookset:" .. kind .. ":" .. id,
				on = cur[tab] == id,
				size = 11,
				role = "lookHead",
				align = "center",
				who = if slot then (slot.subclass or slot.class) else "knight",
				looks = Looks.encode(tileLook),
			})
		)
		table.insert(
			nodes,
			node("swatchLab_" .. tab .. "_" .. id, "label", MenuView.rect(x + col * (cell + 5), sy + cell + 1, cell, 30), {
				text = if tab == "Hair" then Looks.hairLabel(id) else Looks.lookLabel(id),
				size = 11,
				role = "body",
				align = "center",
			})
		)
	end
	return gy + math.max(visRows, math.ceil(math.max(1, shownN) / cols)) * rowH
end

local function partyLayout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local shellX, shellW = shellBox(vw)
	local pad = shellW * 0.04
	local x = shellX + pad
	local phone = vh <= 500
	local low = vh <= 640
	local y = if phone then MenuView.INSET + 4 else MenuView.INSET + 8
	local chat = MenuView.chatRect(vw, vh)
	-- Phone 390px: web still shows the brand, but Roblox chrome (58+132) eats the
	-- row. Skip it so the roster can sit up like web and +Add can wrap.
	if not phone then
		table.insert(
			nodes,
			node("partyBrand", "label", MenuView.rect(x, y, math.min(260, shellW * 0.22), 32), {
				text = MenuView.TITLE,
				font = "display",
				size = 21,
				role = "brand",
			})
		)
	end
	if not low then
		local title = if state.mode == "waves" then MenuCopy.waves else MenuCopy.dungeons
		table.insert(
			nodes,
			node("setupTitle", "label", MenuView.rect(x + math.min(260, shellW * 0.22), y, shellW - pad * 2 - 460, 32), {
				text = MenuView.letterSpace(string.upper(title)),
				font = "display",
				size = 17,
				role = "center",
				align = "center",
			})
		)
	end
	-- Phone: Settings/Back get a row of their own (web .menu-nav), never the roster y.
	if phone then
		table.insert(
			nodes,
			node("partyNav", "panel", MenuView.rect(x, y, shellW - pad * 2, 34), { role = "pane" })
		)
		table.insert(
			nodes,
			node("settings", "button", MenuView.rect(shellX + shellW - pad - 188, y + 1, 88, 32), {
				text = MenuCopy.settings,
				dest = "overlay:settings",
				size = 15,
				role = "secondary",
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("back", "button", MenuView.rect(shellX + shellW - pad - 92, y + 1, 88, 32), {
				text = MenuCopy.back,
				dest = if state.guest then "home" else "modes",
				size = 15,
				role = "secondary",
				align = "center",
			})
		)
		y += 40
	else
		table.insert(
			nodes,
			node("settings", "button", MenuView.rect(shellX + shellW - pad - 200, y, 90, 32), {
				text = MenuCopy.settings,
				dest = "overlay:settings",
				size = 17,
				role = "secondary",
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("back", "button", MenuView.rect(shellX + shellW - pad - 100, y, 90, 32), {
				text = MenuCopy.back,
				dest = if state.guest then "home" else "modes",
				size = 17,
				role = "secondary",
				align = "center",
			})
		)
		y += 40
	end
	local slot = state.party[state.edit + 1] or state.party[1]
	local nSlots = #state.party + (if #state.party < MenuParty.MAX then 1 else 0)
	-- Web @container max-width 880px: roster wraps at flex-basis 150px, so +Add
	-- sits on its own row and the four portraits stay wide.
	local rosterGap = 8
	local rosterGapY = if phone then 4 else 6
	local minSlot = if phone or MenuView.narrow(vw) then 150 else 80
	local availW = shellW - pad * 2
	local perRow = math.max(1, math.floor((availW + rosterGap) / (minSlot + rosterGap)))
	local rowCount = math.ceil(nSlots / perRow)
	local slotW = math.min(220, (availW - (math.min(perRow, nSlots) - 1) * rosterGap) / math.min(perRow, nSlots))
	local rosterH = if phone then 44 else 50
	local bust = math.min(48, rosterH - 2)
	for i, member in state.party do
		local col = (i - 1) % perRow
		local row = math.floor((i - 1) / perRow)
		local rx = x + col * (slotW + rosterGap)
		local ry = y + row * (rosterH + rosterGapY)
		local drop = if i > 1 then 28 else 0
		local bw = slotW - drop
		local hostSlot = state.guest and i == 1
		table.insert(
			nodes,
			node("roster" .. i, if hostSlot then "label" else "button", MenuView.rect(rx, ry, bw, rosterH), {
				text = (if i == 1 then MenuCopy.you else "Ally " .. (i - 1)) .. "\n" .. classTitle(member),
				dest = if hostSlot then nil else "edit:" .. i,
				on = state.edit == i - 1,
				size = 14,
				role = "roster",
			})
		)
		table.insert(
			nodes,
			node("rosterArt" .. i, "image", MenuView.rect(rx + 1, ry + 1, bust, bust), {
				role = "bust",
				who = member.subclass or member.class,
				looks = member.looks,
				pic = MenuView.bodyPic(member.subclass or member.class, member.looks),
			})
		)
		if drop > 0 and not state.guest then
			table.insert(
				nodes,
				node("drop" .. i, "button", MenuView.rect(rx + bw, ry, drop, rosterH), {
					text = "×",
					dest = "party:drop:" .. i,
					size = 18,
					role = "secondary",
					align = "center",
				})
			)
		end
	end
	if #state.party < MenuParty.MAX and not state.guest then
		local addI = #state.party
		local col = addI % perRow
		local row = math.floor(addI / perRow)
		local addX = x + col * (slotW + rosterGap)
		local addY = y + row * (rosterH + rosterGapY)
		table.insert(
			nodes,
			node("partyAdd", "button", MenuView.rect(addX, addY, math.min(slotW, 220), rosterH), {
				text = MenuCopy.add,
				dest = "party:add",
				size = 16,
				role = "secondary",
				align = "center",
			})
		)
	end
	y += rowCount * (rosterH + rosterGapY) + 4
	local barH2 = if phone then 36 else 52
	local barY = vh - barH2 - (if phone then 8 else 12)
	local who = if slot then (slot.subclass or slot.class) else "knight"
	local looks = if slot then slot.looks else nil
	local pic = MenuView.bodyPic(who, looks)
	local function classDest(cid: string): string?
		if not state.guest then
			return "class:" .. cid
		end
		for i, m in state.party do
			if i > 1 and (m.class == cid or m.subclass == cid) then
				return "edit:" .. i
			end
		end
		return nil
	end

	if phone or MenuView.narrow(vw) then
		-- Web: classes first, then portrait, then stats/kit. Map and Start sit on a
		-- reserved bar; partyBody ends above it so nothing paints under them.
		local innerRight = shellX + shellW - pad
		local classW = innerRight - x
		local classCols = math.max(1, math.floor((classW + 6) / 150))
		local classRows = math.ceil(#MenuCopy.openClasses / classCols)
		local rowH = if phone then 32 else 34
		local classH = math.max(52, classRows * rowH + 8)
		local classBottom = barY - 8
		local portW = math.min(220, classW)
		local portX = x + math.max(0, (classW - portW) / 2)
		-- Cap sits inside the portrait panel (top), so it cannot cover classes or
		-- spill into the Start bar. Body clips at the bar.
		local portH = if phone then 160 else 200
		local bodyH = classBottom - y
		table.insert(nodes, node("partyBody", "panel", MenuView.rect(x, y, classW, math.max(80, bodyH)), { role = "lookPane" }))
		local classY = y
		if classW > 8 then
			table.insert(nodes, node("classPane", "panel", MenuView.rect(x, classY, classW, classH), { role = "pane" }))
		end
		local colW = (classW - 8 - (classCols - 1) * 6) / classCols
		for i, cid in MenuCopy.openClasses do
			local col = (i - 1) % classCols
			local row = math.floor((i - 1) / classCols)
			local cy = classY + 4 + row * rowH
			local d = classDest(cid)
			table.insert(
				nodes,
				node("class_" .. cid, if d then "button" else "label", MenuView.rect(x + 4 + col * (colW + 6), cy, colW, rowH - 4), {
					text = if cid == "knight" then "Knight" else cid:sub(1, 1):upper() .. cid:sub(2),
					dest = d,
					on = slot and slot.class == cid,
					size = if phone then 14 else 18,
					role = "class",
					align = "left",
				})
			)
		end
		local portY = classY + classH + 8
		table.insert(nodes, node("portrait", "panel", MenuView.rect(portX, portY, portW, portH), { role = "arch", themeArt = "arch" }))
		table.insert(
			nodes,
			node("portraitArt", "image", MenuView.rect(portX + 10, portY + 8, portW - 20, portH - 16), {
				role = "character",
				who = who,
				looks = looks,
				pic = pic,
			})
		)
		local cPhone = MenuCopy.classes[if slot then slot.class else "knight"]
		if cPhone then
			local statsY = portY + portH + 8
			local after = addStatBars(nodes, x + 8, statsY, classW - 16, cPhone)
			local kitText = MenuView.kitLines(cPhone.items, cPhone.id)
			local kitN = 1
			for _ in string.gmatch(kitText, "\n") do
				kitN += 1
			end
			table.insert(
				nodes,
				node("kitHead", "label", MenuView.rect(x + 8, after + 8, classW - 16, 20), {
					text = MenuCopy.startingKit,
					font = "display",
					size = 16,
				})
			)
			table.insert(
				nodes,
				node("kit", "label", MenuView.rect(x + 8, after + 30, classW - 16, kitN * 24 + 8), {
					text = kitText,
					size = 13,
					role = "body",
				})
			)
		end
		local startW = math.min(220, shellW * 0.36)
		local startX = shellX + shellW - pad - startW
		if state.mode == "waves" then
			local mapX = x
			if mapX < chat.x + chat.w and barY + barH2 > chat.y then
				mapX = math.min(chat.x + chat.w + 8, startX - 140)
			end
			-- Web #wavesMapOpen canvas is landscape 192×102. Keep a wide thumb and a gap before the label.
			local thumbW = math.max(64, math.min(96, math.floor((barH2 - 4) * 192 / 102)))
			table.insert(
				nodes,
				node("mapArt", "image", MenuView.rect(mapX, barY, thumbW, barH2 - 4), {
					role = "mapPreview",
					who = state.mapId,
					seed = state.seed,
				})
			)
			local mapW = math.min(220, math.max(100, startX - mapX - thumbW - 16))
			local mapKind: "button" | "label" = if state.guest then "label" else "button"
			table.insert(
				nodes,
				node("mapPick", mapKind, MenuView.rect(mapX + thumbW + 12, barY, mapW, barH2 - 4), {
					text = (if state.mapId == "islands" then "The Islands" else "Procedural")
						.. "\nSeed "
						.. tostring(state.seed or 7),
					dest = if state.guest then nil else "overlay:maps",
					size = 12,
					role = if state.guest then "body" else "secondary",
					align = "left",
				})
			)
		end
		if state.guest then
			table.insert(
				nodes,
				node("waitingBar", "label", MenuView.rect(startX, barY, startW, barH2 - 4), {
					text = "Waiting for the host",
					size = 13,
					role = "center",
					align = "center",
				})
			)
		else
			table.insert(
				nodes,
				node("start", "button", MenuView.rect(startX, barY, startW, barH2 - 4), {
					text = MenuView.goLabel(state),
					dest = "start",
					on = true,
					size = 15,
					role = "primary",
					align = "center",
				})
			)
		end
		return nodes
	end

	local classW = math.min(210, math.max(150, shellW * 0.16))
	local listH = math.max(280, vh - y - barH2 - 24)
	if listH > 680 then
		listH = 680
	end
	if x < chat.x + chat.w then
		listH = math.min(listH, math.max(200, chat.y - y - 8))
	end
	table.insert(nodes, node("classPane", "panel", MenuView.rect(x, y, classW, listH), { role = "pane" }))
	local rowH = math.min(72, math.max(40, (listH - 8) / #MenuCopy.openClasses))
	local cy = y + 4
	for _, cid in MenuCopy.openClasses do
		local d = classDest(cid)
		table.insert(
			nodes,
			node("class_" .. cid, if d then "button" else "label", MenuView.rect(x + 4, cy, classW - 8, rowH - 2), {
				text = if cid == "knight" then "Knight" else cid:sub(1, 1):upper() .. cid:sub(2),
				dest = d,
				on = slot and slot.class == cid,
				size = MenuView.clamp(0.017 * vw, 18, 23),
				role = "class",
				align = "left",
			})
		)
		cy += rowH
	end
	local portraitX = x + classW + 16
	-- Web party canvas is 440×440; keep the column that wide so the doll is web-sized.
	local portraitW = math.min(440, math.max(260, 0.28 * vw))
	local portraitH = listH
	-- Web's arch fills the column from the Class/Appearance tabs down; the
	-- pointed cap sits inside the top of that rectangle (not in a gap below).
	local archY = y
	local archH = portraitH
	table.insert(
		nodes,
		node("portrait", "panel", MenuView.rect(portraitX, archY, portraitW, archH), {
			role = "arch",
			themeArt = "arch",
		})
	)
	local c = MenuCopy.classes[if slot then slot.class else "knight"]
	local hasSub = c ~= nil and c.alternate ~= nil and not state.guest
	local hasWeapon = state.mode == "waves" and not state.guest
	local artW = portraitW - 28
	-- Web party canvas is 440×440 (square), CSS width 100% / height auto.
	-- .portrait margin-top 44% of column width, canvas margin-top -23% (also of
	-- width) so the picture starts ~21% down. Name and subclass/weapon sit in
	-- that column under the canvas (flex gap 8), not on the arch floor.
	local artH = math.max(80, artW)
	local artY = archY + math.max(4, math.floor(portraitW * 0.21))
	local nameH = 28
	local subH = if hasSub then 32 else 0
	local wpnH = if hasWeapon then 34 else 0
	local nameY = artY + artH + 8
	local stackBottom = nameY + nameH + subH + wpnH
	if stackBottom > archY + archH - 4 then
		artH = math.max(80, artH - (stackBottom - (archY + archH - 4)))
		nameY = artY + artH + 8
	end
	table.insert(
		nodes,
		node("portraitArt", "image", MenuView.rect(portraitX + 14, artY, artW, artH), {
			role = "character",
			who = who,
			looks = looks,
			pic = pic,
		})
	)
	table.insert(
		nodes,
		node("whoName", "label", MenuView.rect(portraitX + 8, nameY, portraitW - 16, 28), {
			text = classTitle(slot or { class = "knight" }),
			font = "display",
			size = 22,
			role = "center",
			align = "center",
		})
	)
	local footY = nameY + 30
	if hasSub then
		local subOn = slot and slot.subclass == c.alternate
		table.insert(
			nodes,
			node("subMain", "button", MenuView.rect(portraitX + 8, footY, (portraitW - 20) / 2, 28), {
				text = c.name,
				dest = "class:" .. c.id,
				on = not subOn,
				size = 14,
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("subAlt", "button", MenuView.rect(portraitX + 12 + (portraitW - 20) / 2, footY, (portraitW - 20) / 2, 28), {
				text = c.alternateName,
				dest = "sub:" .. c.alternate,
				on = subOn,
				size = 14,
				align = "center",
			})
		)
		footY += 32
	end
	if hasWeapon then
		local wpn = (slot and slot.weapon) or ""
		table.insert(
			nodes,
			node("weaponLab", "label", MenuView.rect(portraitX + 8, footY, 70, 28), {
				text = "Weapon",
				size = 14,
				role = "body",
			})
		)
		table.insert(
			nodes,
			node("weapon", "button", MenuView.rect(portraitX + 78, footY, portraitW - 86, 28), {
				text = if wpn ~= "" then itemName(wpn) else "Usual",
				dest = "weapon:cycle",
				size = 15,
				align = "center",
			})
		)
	end
	local aboutX = portraitX + portraitW + 16
	local aboutW = shellX + shellW - pad - aboutX
	local aboutY = y
	local aboutH = listH
	table.insert(
		nodes,
		node("tabClass", "button", MenuView.rect(aboutX, aboutY, aboutW / 2, 36), {
			text = MenuCopy.classTab,
			dest = "tab:class",
			on = state.partyTab == "class",
			size = 18,
			align = "center",
		})
	)
	table.insert(
		nodes,
		node("tabLooks", "button", MenuView.rect(aboutX + aboutW / 2, aboutY, aboutW / 2, 36), {
			text = MenuCopy.appearanceTab,
			dest = "tab:looks",
			on = state.partyTab == "looks",
			size = 18,
			align = "center",
		})
	)
	table.insert(nodes, node("about", "panel", MenuView.rect(aboutX, aboutY + 40, aboutW, aboutH - 40), { role = "pane" }))
	if state.partyTab == "class" then
		if c then
			table.insert(
				nodes,
				node("blurb", "label", MenuView.rect(aboutX + 16, aboutY + 52, aboutW - 32, 110), {
					text = c.blurb,
					size = 16,
					role = "body",
				})
			)
			local after = addStatBars(nodes, aboutX + 16, aboutY + 168, aboutW - 32, c)
			local kitText = MenuView.kitLines(c.items, c.id)
			local kitLinesN = 1
			for _ in string.gmatch(kitText, "\n") do
				kitLinesN += 1
			end
			table.insert(
				nodes,
				node("kitHead", "label", MenuView.rect(aboutX + 16, after + 10, aboutW - 32, 22), {
					text = MenuCopy.startingKit,
					font = "display",
					size = 18,
				})
			)
			table.insert(
				nodes,
				node("kit", "label", MenuView.rect(aboutX + 16, after + 34, aboutW - 32, kitLinesN * 28 + 12), {
					text = kitText,
					size = 15,
					role = "body",
				})
			)
		end
	else
		table.insert(
			nodes,
			node("gender", "button", MenuView.rect(aboutX + 16, aboutY + 52, aboutW - 32, 36), {
				text = MenuCopy.gender .. ": " .. state.gender,
				dest = "cycle:gender",
				size = 16,
				align = "center",
			})
		)
		addLookPicker(nodes, aboutX + 16, aboutY + 96, aboutW - 32, aboutY + aboutH - 8, state, slot, 4)
	end
	if state.mode == "waves" then
		local mapX = x
		if mapX < chat.x + chat.w and barY + barH2 > chat.y then
			mapX = chat.x + chat.w + 8
		end
		-- Web #wavesMapOpen: landscape canvas (192×102 shown ~96×51) plus a roomy label.
		local thumbW = math.max(120, math.min(168, math.floor(barH2 * 192 / 102)))
		local startX = shellX + shellW - pad - 280
		local gap = 16
		local pickW = math.max(200, math.min(280, startX - mapX - thumbW - gap * 2))
		table.insert(
			nodes,
			node("mapArt", "image", MenuView.rect(mapX, barY, thumbW, barH2), {
				role = "mapPreview",
				who = state.mapId,
				seed = state.seed,
			})
		)
		local mapKind: "button" | "label" = if state.guest then "label" else "button"
		table.insert(
			nodes,
			node("mapPick", mapKind, MenuView.rect(mapX + thumbW + gap, barY, pickW, barH2), {
				text = (if state.mapId == "islands" then "The Islands" else "Procedural")
					.. "\nSeed "
					.. tostring(state.seed or 7)
					.. (if state.guest then "" else " · Change map"),
				dest = if state.guest then nil else "overlay:maps",
				size = 15,
				role = if state.guest then "body" else "secondary",
				align = "left",
			})
		)
	end
	if state.guest then
		table.insert(
			nodes,
			node("waitingBar", "label", MenuView.rect(shellX + shellW - pad - 280, barY, 280, barH2), {
				text = "Waiting for the host to start.",
				size = 18,
				role = "center",
				align = "center",
			})
		)
	else
		table.insert(
			nodes,
			node("start", "button", MenuView.rect(shellX + shellW - pad - 280, barY, 280, barH2), {
				text = MenuView.goLabel(state),
				dest = "start",
				on = true,
				size = 24,
				role = "primary",
				align = "center",
			})
		)
	end
	return nodes
end

local function creatorLayout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local phone = vh <= 500
	local chat = MenuView.chatRect(vw, vh)
	local pad = 24
	local y = MenuView.INSET + 12
	table.insert(
		nodes,
		node("back", "button", MenuView.rect(pad, y, 90, 32), {
			text = MenuCopy.back,
			dest = "home",
			size = 17,
			align = "center",
		})
	)
	table.insert(
		nodes,
		node("creatorTitle", "label", MenuView.rect(pad + 110, y, math.min(520, vw - pad - 134), 32), {
			text = MenuCopy.creator,
			font = "display",
			size = if phone then 18 else 26,
		})
	)
	y += 44
	local slot = state.party[1]
	local clothesId = state.clothClass or "villager"
	local who = if clothesId == "villager" then "villager" else clothesId
	local looks = if slot then slot.looks else nil
	-- Villager coat is not packed (would add more than 1 MB). The option still
	-- wears knight T1, so the label must not say "Plain clothes".
	local clothesLabel = if clothesId == "villager" then "Class clothes" else classTitle(slot or { class = clothesId })
	local paneH = vh - y - (if phone then 8 else 24)
	-- Web creator: left name/gender/clothes/turn/randomize, centre arch, right grid.
	local leftW = if phone then math.min(160, vw * 0.34) else 260
	local portW = math.min(if phone then 140 else 340, vw * 0.28)
	local gridX = pad + leftW + 16 + portW + 16
	local gridW = vw - pad - gridX
	if gridW < 180 then
		gridX = pad
		gridW = vw - pad * 2
		leftW = math.min(leftW, vw * 0.42)
		portW = math.min(portW, vw * 0.36)
	end
	local portH = math.min(paneH, if phone then 160 else portW * 1.55)
	local ctrlH = if phone then 24 else 30
	local ly = y
	table.insert(
		nodes,
		node("charName", "input", MenuView.rect(pad, ly, leftW, ctrlH), {
			text = if (state.charName or "") ~= "" then state.charName else "Name",
			dest = "charname",
			size = 15,
			role = "body",
			align = "left",
		})
	)
	ly += ctrlH + 8
	table.insert(
		nodes,
		node("gender", "button", MenuView.rect(pad, ly, leftW, ctrlH), {
			text = MenuCopy.gender .. ": " .. state.gender,
			dest = "cycle:gender",
			size = 15,
			align = "center",
		})
	)
	ly += ctrlH + 8
	table.insert(
		nodes,
		node("clothes", "button", MenuView.rect(pad, ly, leftW, ctrlH), {
			text = MenuCopy.clothing .. ": " .. clothesLabel,
			dest = "cycle:clothes",
			size = 15,
			align = "center",
		})
	)
	ly += ctrlH + 8
	table.insert(
		nodes,
		node("clothColor", "button", MenuView.rect(pad, ly, leftW, ctrlH), {
			text = "Color: " .. (state.clothColor or "default"),
			dest = "clothcolor:cycle",
			size = 15,
			align = "center",
		})
	)
	ly += ctrlH + 8
	table.insert(
		nodes,
		node("turnLeft", "button", MenuView.rect(pad, ly, 40, ctrlH), {
			text = "<",
			dest = "face:-1",
			size = 16,
			align = "center",
		})
	)
	table.insert(
		nodes,
		node("turnLab", "label", MenuView.rect(pad + 44, ly, leftW - 88, ctrlH), {
			text = "Turn",
			size = 14,
			role = "body",
			align = "center",
		})
	)
	table.insert(
		nodes,
		node("turnRight", "button", MenuView.rect(pad + leftW - 40, ly, 40, ctrlH), {
			text = ">",
			dest = "face:1",
			size = 16,
			align = "center",
		})
	)
	ly += ctrlH + 8
	table.insert(
		nodes,
		node("randomize", "button", MenuView.rect(pad, ly, leftW, ctrlH), {
			text = MenuCopy.randomize,
			dest = "look:randomize",
			size = 15,
			align = "center",
		})
	)
	local portX = pad + leftW + 16
	-- Same arch geometry as the party portrait: the pointed cap sits on the box,
	-- and the doll stands inside it (not a floating arch above an empty panel).
	local archY = y + math.min(portW * 0.18, portH * 0.16)
	local archH = math.max(120, y + portH - archY)
	table.insert(
		nodes,
		node("creatorPortrait", "panel", MenuView.rect(portX, archY, portW, archH), {
			role = "arch",
			themeArt = "arch",
		})
	)
	local artW = portW - 28
	-- Same square canvas as web creator (drawPortrait zoom 1/73, feet 0.91).
	local artH = math.max(80, artW)
	local artY = archY + math.max(8, math.floor(portW * 0.21))
	if artY + artH > archY + archH - 8 then
		artH = math.max(80, archY + archH - 8 - artY)
	end
	table.insert(
		nodes,
		node("creatorArt", "image", MenuView.rect(portX + 14, artY, artW, artH), {
			role = "character",
			who = who,
			looks = looks,
			pic = MenuView.bodyPic(who, looks),
		})
	)
	if gridW >= 160 then
		addLookPicker(nodes, gridX, y, gridW, y + paneH, state, slot, if phone then 4 else 6, nil)
	else
		addLookPicker(nodes, pad, y + portH + 8, vw - pad * 2, vh - 8, state, slot, 4, nil)
	end
	return nodes
end


local function settingsLayout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local ui = MenuView.uiScale(vw, vh)
	local phone = vh <= 500
	local navW = if MenuView.narrow(vw) or phone then 0 else 264
	local x = math.max(18, (vw - math.min(vw, 980)) / 2)
	local y = MenuView.INSET + 12
	local chat = MenuView.chatRect(vw, vh)
	if phone and x < chat.x + chat.w then
		x = math.max(x, chat.x + chat.w + 8)
	end
	local archTop = if navW > 0 then 48 else 0
	local panelY = y + archTop
	local panelH = math.min(0.85 * vh, vh - panelY - 18)
	if navW > 0 then
		table.insert(
			nodes,
			node("setNav", "panel", MenuView.rect(x, panelY, navW, panelH), {
				role = "arch",
				themeArt = "arch",
			})
		)
		table.insert(
			nodes,
			node("setNavTitle", "label", MenuView.rect(x + 24, panelY + 28, navW - 48, 36), {
				text = MenuCopy.settingsTitle,
				font = "display",
				size = MenuView.clamp(0.023 * vw, 21, 32),
				role = "center",
				align = "center",
			})
		)
		local tabs = { "theme", "facing", "sound", "keys", "touch", "guide" }
		local labels = {
			theme = MenuCopy.themeHead,
			facing = "Facing",
			sound = MenuCopy.soundHead,
			keys = "Keyboard",
			touch = MenuCopy.touchHead,
			guide = "Controls guide",
		}
		local ty = panelY + 76
		for _, tab in tabs do
			table.insert(
				nodes,
				node("setTab_" .. tab, "button", MenuView.rect(x + 24, ty, navW - 48, 40), {
					text = labels[tab],
					dest = "settings:" .. tab,
					on = state.settingsTab == tab,
					size = 17,
					align = "center",
				})
			)
			ty += 48
		end
	end
	local cardX = x + (if navW > 0 then navW + 24 else 0)
	local cardW = math.min(680, vw - cardX - 18)
	local cardH = panelH
	local cardY = if navW > 0 then panelY else y
	table.insert(nodes, node("setCard", "panel", MenuView.rect(cardX, cardY, cardW, cardH), { role = "card" }))
	if MenuView.narrow(vw) or phone then
		table.insert(
			nodes,
			node("setTitle", "label", MenuView.rect(cardX + 16, y + 8, cardW - 32, 24), {
				text = MenuCopy.settingsTitle,
				font = "display",
				size = if phone then 16 else 24,
			})
		)
		local tabs = { "theme", "facing", "sound", "keys", "touch", "guide" }
		local labels = {
			theme = MenuCopy.themeHead,
			facing = "Facing",
			sound = MenuCopy.soundHead,
			keys = "Keyboard",
			touch = MenuCopy.touchHead,
			guide = "Guide",
		}
		local tw = (cardW - 28) / 6
		for i, tab in tabs do
			table.insert(
				nodes,
				node("setTab_" .. tab, "button", MenuView.rect(cardX + 12 + (i - 1) * tw, y + 34, tw - 4, 24), {
					text = labels[tab],
					dest = "settings:" .. tab,
					on = state.settingsTab == tab,
					size = 11,
				})
			)
		end
	end
	local innerY = cardY + (if MenuView.narrow(vw) or phone then 62 else 16)
	if state.settingsTab == "theme" then
		table.insert(
			nodes,
			node("themeHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, if phone then 18 else 28), {
				text = MenuCopy.themeHead,
				font = "display",
				size = if phone then 16 else 22,
			})
		)
		if not phone then
			table.insert(
				nodes,
				node("themeBlurb", "label", MenuView.rect(cardX + 20, innerY + 28, cardW - 40, 36), {
					text = MenuCopy.themeBlurb,
					size = 14,
					role = "body",
				})
			)
		end
		local ty = innerY + (if phone then 22 else 68)
		local themes = Themes.list()
		local cols = 3
		local gap = if phone then 6 else 10
		local tw = (cardW - 40 - (cols - 1) * gap) / cols
		local th = if phone then 32 else math.min(110, tw * 0.72)
		for i, p in themes do
			local col = (i - 1) % cols
			local row = math.floor((i - 1) / cols)
			local tx = cardX + 20 + col * (tw + gap)
			local rowY = ty + row * (th + 28)
			if rowY + th + 22 < cardY + cardH - (if phone then 40 else 100) then
				local art = MenuView.artKey(p.id, "window")
				table.insert(
					nodes,
					node("themePic_" .. p.id, "image", MenuView.rect(tx, rowY, tw, th), {
						themeArt = if art ~= "" then "window" else "",
						role = "themeThumb",
						who = p.id,
					})
				)
				table.insert(
					nodes,
					node("theme_" .. p.id, "button", MenuView.rect(tx, rowY + th + 2, tw, 22), {
						text = p.name,
						dest = "theme:" .. p.id,
						on = state.theme == p.id,
						size = if phone then 11 else 14,
						align = "center",
					})
				)
			end
		end
		local fightY = ty + math.ceil(#themes / cols) * (th + 28) + 8
		if not phone and fightY + 36 < cardY + cardH - 100 then
			table.insert(
				nodes,
				node("fightLabel", "label", MenuView.rect(cardX + 20, fightY, cardW - 40, 18), {
					text = MenuCopy.fightLabel,
					size = 14,
					role = "body",
				})
			)
			local opts = {
				{ id = "window", text = MenuCopy.fightWindow },
				{ id = "behind", text = MenuCopy.fightBehind },
				{ id = "off", text = MenuCopy.fightOff },
			}
			local ow = (cardW - 48) / 3
			for i, o in opts do
				table.insert(
					nodes,
					node("fight_" .. o.id, "button", MenuView.rect(cardX + 20 + (i - 1) * (ow + 4), fightY + 22, ow, 28), {
						text = o.text,
						dest = "fight:" .. o.id,
						on = (state.fight or "window") == o.id,
						size = 12,
						align = "center",
					})
				)
			end
		end
	elseif state.settingsTab == "facing" then
		table.insert(
			nodes,
			node("facingHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 32), {
				text = "Facing",
				font = "display",
				size = if phone then 16 else 22,
			})
		)
		table.insert(
			nodes,
			node("facingBlurb", "label", MenuView.rect(cardX + 20, innerY + 36, cardW - 40, 64), {
				text = "You face the cursor. Hold or toggle the facing key to turn with the scroll wheel instead (scroll up = clockwise).",
				size = 16,
				role = "body",
			})
		)
		table.insert(
			nodes,
			node("facingHold", "button", MenuView.rect(cardX + 20, innerY + 108, (cardW - 48) / 2, 36), {
				text = "Hold to use wheel rotation",
				dest = "facing:hold",
				on = (state.facing or "hold") == "hold",
				size = 15,
				align = "center",
			})
		)
		table.insert(
			nodes,
			node("facingToggle", "button", MenuView.rect(cardX + 28 + (cardW - 48) / 2, innerY + 108, (cardW - 48) / 2, 36), {
				text = "Press to switch between cursor and wheel",
				dest = "facing:toggle",
				on = (state.facing or "hold") == "toggle",
				size = 15,
				align = "center",
			})
		)
	elseif state.settingsTab == "guide" then
		table.insert(
			nodes,
			node("guideHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 32), {
				text = "Controls guide",
				font = "display",
				size = if phone then 16 else 22,
			})
		)
		local gy = innerY + 40
		local binds = Keys.list()
		local gFooter = if phone then 48 else 120
		local gPaneH = math.max(48, cardY + cardH - gFooter - gy)
		table.insert(nodes, node("guidePane", "panel", MenuView.rect(cardX + 12, gy, cardW - 24, gPaneH), { role = "lookPane" }))
		for _, b in binds do
			table.insert(
				nodes,
				node("guideK_" .. b.action, "label", MenuView.rect(cardX + 20, gy, 140, 24), {
					text = b.key,
					size = 16,
					role = "body",
				})
			)
			table.insert(
				nodes,
				node("guideD_" .. b.action, "label", MenuView.rect(cardX + 168, gy, cardW - 196, 24), {
					text = b.label,
					size = 16,
					role = "body",
				})
			)
			gy += 26
		end
	elseif state.settingsTab == "keys" then
		table.insert(
			nodes,
			node("keysHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, if phone then 28 else 44), {
				text = MenuCopy.keysHead,
				font = "display",
				size = if phone then 14 else 18,
			})
		)
		local binds = Keys.list()
		local ky = innerY + (if phone then 32 else 52)
		local footer = if phone then 48 else 120
		local rowH = if phone then 26 else 38
		local colW = cardW - 40
		local paneH = math.max(48, cardY + cardH - footer - ky)
		table.insert(nodes, node("keysPane", "panel", MenuView.rect(cardX + 12, ky, cardW - 24, paneH), { role = "lookPane" }))
		for i, b in binds do
			local yy = ky + (i - 1) * rowH
			table.insert(
				nodes,
				node("keyLab_" .. b.action, "label", MenuView.rect(cardX + 20, yy, colW - 140, rowH - 6), {
					text = b.label,
					size = if phone then 14 else 16,
					role = "body",
					align = "left",
					font = "body",
				})
			)
			table.insert(
				nodes,
				node("key_" .. b.action, "button", MenuView.rect(cardX + cardW - 148, yy, 120, rowH - 6), {
					text = b.key,
					dest = "bind:" .. b.action,
					size = if phone then 14 else 16,
					role = "keycap",
					font = "body",
					align = "center",
				})
			)
		end
	elseif state.settingsTab == "sound" then
		table.insert(
			nodes,
			node("soundHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 28), {
				text = MenuCopy.soundHead,
				font = "display",
				size = if phone then 16 else 22,
			})
		)
		local volRows = {
			{ id = "master", text = "Master volume" },
			{ id = "sfx", text = "Effects" },
			{ id = "ui", text = "Interface" },
			{ id = "ambience", text = "Ambience and horde" },
			{ id = "music", text = "Music" },
		}
		local vols = state.vol or { master = 1, sfx = 1, ui = 1, ambience = 1, music = 1 }
		local vy = innerY + (if phone then 28 else 44)
		local bh = if phone then 22 else 40
		local rowH = if phone then 28 else bh + 10
		for _, row in volRows do
			if vy + bh > cardY + cardH - (if phone then 32 else 96) then
				break
			end
			local level = (vols :: any)[row.id]
			if type(level) ~= "number" then
				level = 1
			end
			table.insert(
				nodes,
				node("volLabel_" .. row.id, "label", MenuView.rect(cardX + 20, vy, cardW - 180, 18), {
					text = row.text,
					size = if phone then 13 else 16,
					role = "body",
				})
			)
			table.insert(
				nodes,
				node("volPct_" .. row.id, "label", MenuView.rect(cardX + cardW - 156, vy, 48, 18), {
					text = `{math.floor(level * 100 + 0.5)}%`,
					size = if phone then 13 else 16,
					role = "body",
					align = "right",
				})
			)
			table.insert(
				nodes,
				node("volDown_" .. row.id, "button", MenuView.rect(cardX + cardW - 100, vy, 28, 20), {
					text = "–",
					dest = "vol:" .. row.id .. ":-",
					size = 14,
					align = "center",
				})
			)
			table.insert(
				nodes,
				node("volUp_" .. row.id, "button", MenuView.rect(cardX + cardW - 68, vy, 28, 20), {
					text = "+",
					dest = "vol:" .. row.id .. ":+",
					size = 14,
					align = "center",
				})
			)
			table.insert(
				nodes,
				node("volTrack_" .. row.id, "panel", MenuView.rect(cardX + 20, vy + 24, cardW - 40, 8), {
					role = "slider",
					fill = level,
				})
			)
			vy += rowH
		end
	else
		table.insert(
			nodes,
			node("touchHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 28), {
				text = MenuCopy.touchHead,
				font = "display",
				size = 22,
			})
		)
		table.insert(
			nodes,
			node("touchAuto", "button", MenuView.rect(cardX + 20, innerY + 48, cardW - 40, 32), {
				text = MenuCopy.touchAuto,
				dest = "touch:auto",
				size = 15,
			})
		)
		table.insert(
			nodes,
			node("touchOn", "button", MenuView.rect(cardX + 20, innerY + 88, cardW - 40, 32), {
				text = MenuCopy.touchOn,
				dest = "touch:on",
				size = 15,
			})
		)
		table.insert(
			nodes,
			node("touchOff", "button", MenuView.rect(cardX + 20, innerY + 128, cardW - 40, 32), {
				text = MenuCopy.touchOff,
				dest = "touch:off",
				size = 15,
			})
		)
	end
	if phone then
		local fy = cardY + cardH - 32
		local fw = (cardW - 32) / 3
		table.insert(
			nodes,
			node("exitMenu", "button", MenuView.rect(cardX + 8, fy, fw - 4, 26), {
				text = MenuCopy.exitMenu,
				dest = "home",
				size = 11,
				role = "warn",
			})
		)
		table.insert(
			nodes,
			node("reset", "button", MenuView.rect(cardX + 8 + fw, fy, fw - 4, 26), {
				text = MenuCopy.reset,
				dest = "settings:reset",
				size = 11,
			})
		)
		table.insert(
			nodes,
			node("closeSet", "button", MenuView.rect(cardX + 8 + fw * 2, fy, fw - 4, 26), {
				text = MenuCopy.closeEsc,
				dest = "overlay:close",
				on = true,
				size = 11,
			})
		)
	else
		table.insert(
			nodes,
			node("exitMenu", "button", MenuView.rect(cardX + 20, cardY + cardH - 88, 180, 32), {
				text = MenuCopy.exitMenu,
				dest = "home",
				size = 16,
				role = "warn",
			})
		)
		table.insert(
			nodes,
			node("reset", "button", MenuView.rect(cardX + 20, cardY + cardH - 48, 220, 32), {
				text = MenuCopy.reset,
				dest = "settings:reset",
				size = 16,
			})
		)
		table.insert(
			nodes,
			node("closeSet", "button", MenuView.rect(cardX + cardW - 160, cardY + cardH - 48, 140, 32), {
				text = MenuCopy.closeEsc,
				dest = "overlay:close",
				on = true,
				size = 16,
			})
		)
	end
	return nodes
end

local function dialogLayout(vw: number, vh: number, kind: string, state: State): { Node }
	local nodes: { Node } = {}
	local wide = if kind == "maps" then math.min(960, vw * 0.94) else math.min(590, vw * 0.94)
	local tall = math.min(vh * 0.82, if kind == "news" then 620 else 540)
	local x = (vw - wide) / 2
	local y = math.max(MenuView.INSET + 8, (vh - tall) / 2)
	local chat = MenuView.chatRect(vw, vh)
	if x < chat.x + chat.w and y + tall > chat.y then
		local right = chat.x + chat.w + 8
		if right + 240 <= vw - 8 then
			x = right
			wide = math.min(wide, vw - x - 8)
		else
			tall = math.min(tall, chat.y - y - 8)
		end
	end
	table.insert(nodes, node("dialog", "panel", MenuView.rect(x, y, wide, tall), { role = "dialog" }))
	local title = if kind == "news"
		then MenuCopy.versionTitle
		elseif kind == "credits" then MenuCopy.creditsTitle
		else MenuCopy.chooseMap
	table.insert(
		nodes,
		node("dialogTitle", "label", MenuView.rect(x + 24, y + 16, wide - 120, 36), {
			text = title,
			font = "display",
			size = MenuView.clamp(0.04 * vw, 22, 32),
		})
	)
	table.insert(
		nodes,
		node("dialogClose", "button", MenuView.rect(x + wide - 96, y + 18, 72, 32), {
			text = if kind == "maps" then MenuCopy.mapDone else MenuCopy.close,
			dest = "overlay:close",
			size = 16,
		})
	)
	if kind == "news" then
		table.insert(
			nodes,
			node("phrase", "label", MenuView.rect(x + 24, y + 56, wide - 48, 18), {
				text = MenuCopy.phraseLabel,
				size = 13,
				role = "body",
			})
		)
		local listY = y + 88
		local rowH = if vh <= 500 then 48 else 72
		local n = math.min(6, MenuCopy.versionCount)
		n = math.min(n, math.max(1, math.floor((y + tall - 24 - listY) / rowH)))
		for i = 1, n do
			local note = MenuCopy.notes[MenuCopy.versionCount - i + 1]
			if note then
				table.insert(
					nodes,
					node("note" .. i, "label", MenuView.rect(x + 24, listY, wide - 48, rowH - 8), {
						text = "Beta " .. (MenuCopy.versionCount - i + 1) .. "  " .. note.heading .. "\n" .. note.general,
						size = 14,
						role = "body",
					})
				)
				listY += rowH
			end
		end
	elseif kind == "credits" then
		table.insert(
			nodes,
			node("creditsIntro", "label", MenuView.rect(x + 24, y + 56, wide - 48, 40), {
				text = MenuCopy.creditsIntro,
				size = 14,
				role = "body",
			})
		)
		local cy = y + 104
		local cap = math.max(1, math.floor((y + tall - 16 - cy) / 56))
		for i, c in MenuCopy.credits do
			if i > math.min(6, cap) then
				break
			end
			table.insert(
				nodes,
				node("credit" .. i, "label", MenuView.rect(x + 24, cy, wide - 48, 52), {
					text = c.title .. "\n" .. c.by,
					size = 14,
					role = "body",
				})
			)
			cy += 56
		end
	else
		local listW = 220
		if MenuView.narrow(vw) then
			listW = wide - 48
		end
		local my = y + 64
		local chosen = MenuCopy.maps[1]
		for _, m in MenuCopy.maps do
			if m.id == state.mapId then
				chosen = m
			end
			table.insert(
				nodes,
				node("mapThumb_" .. m.id, "image", MenuView.rect(x + 24, my, 72, 56), {
					role = "mapPreview",
					who = m.id,
					seed = state.seed,
				})
			)
			table.insert(
				nodes,
				node("map_" .. m.id, "button", MenuView.rect(x + 104, my, listW - 80, 56), {
					text = m.label,
					dest = "map:" .. m.id,
					on = state.mapId == m.id,
					size = 16,
					role = "secondary",
				})
			)
			my += 66
		end
		local previewX = x + 24 + (if MenuView.narrow(vw) then 0 else 236)
		local previewW = wide - 48 - (if MenuView.narrow(vw) then 0 else 236)
		local previewY = if MenuView.narrow(vw) then my + 8 else y + 64
		local previewH = math.min(360, y + tall - previewY - 140)
		if previewW > 40 and previewH > 60 then
			table.insert(
				nodes,
				node("mapBig", "image", MenuView.rect(previewX, previewY, previewW, previewH), {
					role = "mapPreview",
					who = state.mapId,
					seed = state.seed,
				})
			)
		end
		table.insert(
			nodes,
			node("mapBlurb", "label", MenuView.rect(previewX, previewY + previewH + 6, previewW, 48), {
				text = chosen.blurb,
				size = 16,
				role = "body",
			})
		)
		local seedY = previewY + previewH + 56
		if seedY + 32 < y + tall - 16 then
			local field = (state.mapId or "field") ~= "islands"
			if field then
				table.insert(
					nodes,
					node("mapSeedLab", "label", MenuView.rect(previewX, seedY, 48, 28), {
						text = MenuCopy.seed,
						size = 15,
						role = "body",
					})
				)
				table.insert(
					nodes,
					node("mapSeed", "input", MenuView.rect(previewX + 52, seedY, previewW * 0.32, 28), {
						text = tostring(state.seed or 7),
						dest = "mapseed",
						size = 15,
						role = "body",
						align = "left",
					})
				)
			end
			table.insert(
				nodes,
				node("mapKeyP", "label", MenuView.rect(if field then previewX + previewW * 0.48 else previewX, seedY, previewW * 0.32, 24), {
					text = MenuCopy.mapKeyParty,
					size = 13,
					role = "body",
				})
			)
			if not field then
				table.insert(
					nodes,
					node("mapKeyZ", "label", MenuView.rect(previewX + previewW * 0.36, seedY, previewW * 0.32, 24), {
						text = MenuCopy.mapKeyZombies,
						size = 13,
						role = "body",
					})
				)
			end
			if field then
				table.insert(
					nodes,
					node("mapSeedDown", "button", MenuView.rect(previewX, seedY + 32, 36, 28), {
						text = "−",
						dest = "mapseed:-",
						size = 18,
						align = "center",
					})
				)
				table.insert(
					nodes,
					node("mapSeedUp", "button", MenuView.rect(previewX + 40, seedY + 32, 36, 28), {
						text = "+",
						dest = "mapseed:+",
						size = 18,
						align = "center",
					})
				)
				table.insert(
					nodes,
					node("mapRoll", "button", MenuView.rect(previewX + 84, seedY + 32, math.min(220, previewW - 84), 28), {
						text = MenuCopy.mapRoll,
						dest = "maproll",
						size = 15,
						align = "center",
					})
				)
			end
		end
	end
	return nodes
end

function MenuView.layout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local screen = state.screen
	if state.guest and screen ~= "party" then
		screen = "home"
	end
	if screen == "load" then
		table.insert(
			nodes,
			node("backdrop", "image", MenuView.rect(0, 0, vw, vh), {
				role = "backdrop",
			})
		)
		local bw, bh = 220, 56
		table.insert(
			nodes,
			node("loadButton", "button", MenuView.rect((vw - bw) / 2, (vh - bh) / 2, bw, bh), {
				text = "Load",
				dest = "load:open",
				role = "primary",
				font = "classic",
				size = 24,
			})
		)
		return nodes
	end
	local fight = state.fight or "window"
	local behind = screen == "home" and fight == "behind"
	-- Web fight-behind: the attract is the page; wood/window chrome is hidden.
	table.insert(
		nodes,
		node("backdrop", "image", MenuView.rect(0, 0, vw, vh), {
			themeArt = if behind or state.theme == "plain" then "" else "back",
			role = "backdrop",
			fill = if behind then 0 else nil,
		})
	)
	if screen == "home" or screen == "modes" then
		-- Web `behind`: the fight is the whole page background; the window frame is hidden.
		if screen == "home" and fight == "behind" then
			table.insert(
				nodes,
				node("attract", "image", MenuView.rect(0, 0, vw, vh), {
					role = "attract",
					who = "party",
					pic = "idle_0",
				})
			)
			-- Web `#menu.fight-behind[data-screen=home]`: left side fades to the
			-- backdrop colour (85% at 0, transparent at 62%) over the live fight.
			table.insert(
				nodes,
				node("fightFade", "image", MenuView.rect(0, 0, vw, vh), {
					role = "fade",
				})
			)
		end
		for _, n in homeColumn(vw, vh, screen, state.guest) do
			table.insert(nodes, n)
		end
		local win = MenuView.windowRect(vw, vh)
		if win and fight ~= "behind" then
			if screen == "home" and fight ~= "off" then
				-- Fill the window; window-frame.webp (transparent glass) sits on top.
				table.insert(
					nodes,
					node("attract", "image", win, {
						role = "attract",
						who = "party",
						pic = "idle_0",
					})
				)
			else
				table.insert(nodes, node("window", "image", win, { themeArt = "window", role = "window" }))
			end
			table.insert(nodes, node("frame", "image", win, { themeArt = "frame", role = "frame" }))
			local sillW = win.h * 0.745
			table.insert(
				nodes,
				node("sill", "panel", MenuView.rect(win.x + (win.w - sillW) / 2, win.y + win.h - 14, sillW, 14), {
					role = "sill",
				})
			)
		end
	elseif screen == "party" then
		for _, n in partyLayout(vw, vh, state) do
			table.insert(nodes, n)
		end
	elseif screen == "creator" then
		for _, n in creatorLayout(vw, vh, state) do
			table.insert(nodes, n)
		end
	end
	if state.overlay then
		table.insert(
			nodes,
			node("dim", "panel", MenuView.rect(0, 0, vw, vh), { role = "dim", layer = "overlay" })
		)
	end
	if state.overlay == "settings" then
		for _, n in settingsLayout(vw, vh, state) do
			n.layer = "overlay"
			table.insert(nodes, n)
		end
	elseif state.overlay == "news" or state.overlay == "credits" or state.overlay == "maps" then
		for _, n in dialogLayout(vw, vh, state.overlay, state) do
			n.layer = "overlay"
			table.insert(nodes, n)
		end
	end
	return nodes
end

function MenuView.buttons(nodes: { Node }): { Node }
	local out = {}
	for _, n in nodes do
		if n.kind == "button" then
			table.insert(out, n)
		end
	end
	return out
end

function MenuView.applyHostParty(state: State, coded: string): State
	local spec = MenuParty.decode(coded)
	if not spec then
		return state
	end
	local nexts = table.clone(state)
	nexts.party = {}
	local keepLooks: string? = nil
	local keepAt = math.max(2, (state.edit or 0) + 1)
	if state.party[keepAt] then
		keepLooks = state.party[keepAt].looks
	end
	for i, m in spec.members do
		nexts.party[i] = { class = m.class, subclass = m.subclass, looks = m.looks }
	end
	nexts.mode = if spec.mode == "delve" then "delve" elseif spec.mode == "islands" then "waves" else spec.mode
	nexts.mapId = spec.map
	nexts.seed = spec.seed or 7
	if keepLooks and nexts.party[keepAt] then
		nexts.party[keepAt].looks = keepLooks
	end
	nexts.edit = math.clamp(math.max(1, state.edit or 1), 1, math.max(1, #nexts.party - 1))
	return nexts
end

function MenuView.apply(state: State, dest: string): (State, string?)
	local nexts = table.clone(state)
	nexts.party = {}
	for i, m in state.party do
		nexts.party[i] = { class = m.class, subclass = m.subclass, looks = m.looks, weapon = m.weapon }
	end
	if state.guest then
		if dest == "start" or dest == "party:add" or dest == "weapon:cycle" or dest == "cycle:clothes" then
			return nexts, nil
		end
		if string.sub(dest, 1, 6) == "class:" or string.sub(dest, 1, 4) == "sub:" or string.sub(dest, 1, 11) == "party:drop:" then
			return nexts, nil
		end
		if string.sub(dest, 1, 4) == "map:" or dest == "maproll" or string.sub(dest, 1, 8) == "mapseed:" then
			return nexts, nil
		end
		if dest == "edit:1" then
			return nexts, nil
		end
		if nexts.edit < 1 then
			nexts.edit = 1
		end
	end
	if dest == "load:open" then
		nexts.screen = "home"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "home" then
		nexts.screen = "home"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "modes" then
		nexts.screen = "modes"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "creator" then
		nexts.screen = "creator"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "party:waves" then
		nexts.screen = "party"
		nexts.mode = "waves"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "party:delve" then
		nexts.screen = "party"
		nexts.mode = "delve"
		nexts.overlay = nil
		return nexts, nil
	end
	if dest == "start" then
		return nexts, MenuView.playMode(state)
	end
	if dest == "overlay:close" then
		nexts.overlay = nil
		return nexts, nil
	end
	local overlay = string.match(dest, "^overlay:(.+)$")
	if overlay then
		nexts.overlay = overlay
		return nexts, nil
	end
	local theme = string.match(dest, "^theme:(.+)$")
	if theme then
		nexts.theme = theme
		return nexts, nil
	end
	local tab = string.match(dest, "^tab:(.+)$")
	if tab then
		nexts.partyTab = tab
		return nexts, nil
	end
	local setTab = string.match(dest, "^settings:(.+)$")
	if setTab then
		if setTab ~= "reset" then
			nexts.settingsTab = setTab
		end
		return nexts, nil
	end
	local mapId = string.match(dest, "^map:(.+)$")
	if mapId then
		nexts.mapId = mapId
		return nexts, nil
	end
	if dest == "maproll" then
		nexts.seed = 1 + math.floor(math.random() * 999999)
		return nexts, nil
	end
	if dest == "mapseed:+" then
		nexts.seed = math.min(999999, (nexts.seed or 7) + 1)
		return nexts, nil
	end
	if dest == "mapseed:-" then
		nexts.seed = math.max(1, (nexts.seed or 7) - 1)
		return nexts, nil
	end
	local seedSet = string.match(dest, "^mapseed:(%d+)$")
	if seedSet then
		nexts.seed = math.clamp(tonumber(seedSet) or 7, 1, 2147483646)
		return nexts, nil
	end
	if dest == "friends" then
		return nexts, "friends"
	end
	local hairColor = string.match(dest, "^lookcolor:(.+)$")
	if hairColor then
		nexts.hairColor = hairColor
		local slot = nexts.party[if nexts.screen == "creator" then 1 else nexts.edit + 1]
		if slot then
			local look = Looks.decode(slot.looks)
			look.gender = nexts.gender
			look.hairColor = hairColor
			slot.looks = Looks.encode(look)
		end
		return nexts, nil
	end
	if dest == "clothcolor:cycle" then
		local opts = Looks.clothColors
		local at = 1
		for i, id in opts do
			if id == (state.clothColor or "default") then
				at = i
				break
			end
		end
		nexts.clothColor = opts[at % #opts + 1]
		local slot = nexts.party[if nexts.screen == "creator" then 1 else nexts.edit + 1]
		if slot then
			local look = Looks.decode(slot.looks)
			look.gender = nexts.gender
			look.clothColor = nexts.clothColor
			slot.looks = Looks.encode(look)
		end
		return nexts, nil
	end
	local volBus, volDir = string.match(dest, "^vol:(%w+):([+-])$")
	if volBus and volDir then
		local vol = table.clone(state.vol or { master = 1, sfx = 1, ui = 1, ambience = 1, music = 1 })
		local cur = (vol :: any)[volBus]
		if type(cur) ~= "number" then
			cur = 1
		end
		local step = 0.05
		;(vol :: any)[volBus] = math.clamp(cur + if volDir == "+" then step else -step, 0, 1)
		nexts.vol = vol
		return nexts, nil
	end
	local search = string.match(dest, "^looksearch:(.*)$")
	if search then
		nexts.lookSearch = search
		return nexts, nil
	end
	local named = string.match(dest, "^charname:(.*)$")
	if named then
		nexts.charName = named
		return nexts, nil
	end
	local lookTab = string.match(dest, "^looktab:(.+)$")
	if lookTab then
		nexts.lookTab = lookTab
		return nexts, nil
	end
	local faceStep = string.match(dest, "^face:(-?%d+)$")
	if faceStep then
		local dir = (nexts.faceDir or 2) + (tonumber(faceStep) or 0) * 2
		nexts.faceDir = (dir % 8 + 8) % 8
		return nexts, nil
	end
	local facing = string.match(dest, "^facing:(.+)$")
	if facing then
		nexts.facing = facing
		return nexts, nil
	end
	if dest == "weapon:cycle" then
		local slot = nexts.party[nexts.edit + 1]
		if slot then
			local c = MenuCopy.classes[slot.class]
			local first = if c then (string.match(c.items, "^([^,]+)") or "") else ""
			first = string.gsub(first, "%s+$", "")
			if (slot.weapon or "") == "" then
				slot.weapon = first
			else
				slot.weapon = ""
			end
		end
		return nexts, nil
	end
	if dest == "cycle:clothes" then
		if nexts.screen == "creator" then
			local opts = { "villager" }
			for _, cid in MenuCopy.openClasses do
				table.insert(opts, cid)
			end
			local cur = nexts.clothClass or "villager"
			local at = 1
			for i, cid in opts do
				if cid == cur then
					at = i
					break
				end
			end
			nexts.clothClass = opts[at % #opts + 1]
			return nexts, nil
		end
		local slot = nexts.party[nexts.edit + 1]
		if slot then
			local at = 1
			for i, cid in MenuCopy.openClasses do
				if cid == slot.class then
					at = i
					break
				end
			end
			local nextClass = MenuCopy.openClasses[at % #MenuCopy.openClasses + 1]
			slot.class = nextClass
			slot.subclass = nextClass
		end
		return nexts, nil
	end
	local classId = string.match(dest, "^class:(.+)$")
	if classId then
		local slot = nexts.party[nexts.edit + 1]
		if slot then
			slot.class = MenuParty.parentOf(classId)
			slot.subclass = classId
		end
		return nexts, nil
	end
	local subId = string.match(dest, "^sub:(.+)$")
	if subId then
		local slot = nexts.party[nexts.edit + 1]
		if slot and MenuParty.allowed(subId) then
			slot.class = MenuParty.parentOf(subId)
			slot.subclass = subId
		end
		return nexts, nil
	end
	if dest == "party:add" then
		if #nexts.party < MenuParty.MAX then
			local extra = { "mage", "cleric", "barbarian", "ranger" }
			local pick = extra[(#nexts.party % #extra) + 1]
			table.insert(nexts.party, { class = pick, looks = Looks.encode(Looks.blank("Male", #nexts.party)) })
			nexts.edit = #nexts.party - 1
		end
		return nexts, nil
	end
	local dropAt = string.match(dest, "^party:drop:(%d+)$")
	if dropAt then
		local i = tonumber(dropAt) or 0
		if i > 1 and i <= #nexts.party and #nexts.party > 1 then
			table.remove(nexts.party, i)
			if nexts.edit >= i - 1 then
				nexts.edit = math.max(0, nexts.edit - 1)
			end
			nexts.edit = math.min(nexts.edit, #nexts.party - 1)
		end
		return nexts, nil
	end
	local fight = string.match(dest, "^fight:(.+)$")
	if fight then
		nexts.fight = fight
		return nexts, nil
	end
	local lookSetKind, lookSetId = string.match(dest, "^lookset:(%w+):(.+)$")
	if lookSetKind and lookSetId then
		local slot = nexts.party[if nexts.screen == "creator" then 1 else nexts.edit + 1]
		if slot then
			local look = Looks.decode(slot.looks)
			look.gender = nexts.gender
			if lookSetKind == "hair" then
				look.hair = lookSetId
			elseif lookSetKind == "eyes" then
				look.eyes = lookSetId
			elseif lookSetKind == "mouth" then
				look.mouth = lookSetId
			elseif lookSetKind == "beard" then
				look.beard = lookSetId
			elseif lookSetKind == "mustache" then
				look.mustache = lookSetId
			elseif lookSetKind == "brows" then
				look.brows = lookSetId
			elseif lookSetKind == "blemish" then
				look.blemish = lookSetId
			elseif lookSetKind == "acc" then
				look.faceAcc = lookSetId
			end
			slot.looks = Looks.encode(look)
		end
		return nexts, nil
	end
	local edit = string.match(dest, "^edit:(.+)$")
	if edit then
		nexts.edit = (tonumber(edit) or 1) - 1
		return nexts, nil
	end
	if dest == "cycle:gender" then
		local g = MenuCopy.genders
		local at = 1
		for i, name in g do
			if name == state.gender then
				at = i
				break
			end
		end
		nexts.gender = g[at % #g + 1]
		local slot = nexts.party[if nexts.screen == "creator" then 1 else nexts.edit + 1]
		if slot then
			local look = Looks.blank(nexts.gender, if nexts.screen == "creator" then 0 else nexts.edit)
			slot.looks = Looks.encode(look)
		end
		return nexts, nil
	end
	if string.sub(dest, 1, 5) == "look:" then
		local tab = string.sub(dest, 6)
		local slot = nexts.party[if nexts.screen == "creator" then 1 else nexts.edit + 1]
		if slot then
			local look = Looks.decode(slot.looks)
			look.gender = nexts.gender
			if tab == "Hair" then
				look.hair = Looks.cycle(Looks.hairs(), look.hair, 1)
			elseif tab == "Eyes" then
				look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1)
			elseif tab == "Mouth" then
				look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1)
			elseif tab == "Beard" then
				look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
			elseif tab == "randomize" then
				look.hair = Looks.cycle(Looks.hairs(), look.hair, 1 + math.random(3))
				look.eyes = Looks.cycle(Looks.eyes(), look.eyes, 1 + math.random(2))
				look.mouth = Looks.cycle(Looks.mouths(), look.mouth, 1 + math.random(2))
				look.brows = Looks.cycle(Looks.brows(), look.brows or "default", 1 + math.random(2))
				look.mustache = if Looks.feminine(look) then "none" else Looks.cycle(Looks.mustaches(), look.mustache or "none", 1)
				look.blemish = Looks.cycle(Looks.marks(), look.blemish or "none", 1)
				look.faceAcc = Looks.cycle(Looks.extras(), look.faceAcc or "none", 1)
				if Looks.feminine(look) then
					look.beard = "none"
				else
					look.beard = Looks.cycle(Looks.beards(), look.beard, 1)
				end
			end
			slot.looks = Looks.encode(look)
		end
		return nexts, nil
	end
	if string.sub(dest, 1, 4) == "vol:" or string.sub(dest, 1, 6) == "touch:" or string.sub(dest, 1, 5) == "bind:" then
		return nexts, nil
	end
	return nexts, nil
end

function MenuView.forbiddenTexts(): { string }
	return {
		"Campaign is not in this build",
		"Open editor",
		"Dev Test",
		"Campaign",
	}
end

function MenuView.hasForbidden(nodes: { Node }): string?
	local bad = MenuView.forbiddenTexts()
	for _, n in nodes do
		local t = n.text or ""
		for _, word in bad do
			if t == word or string.find(t, word, 1, true) then
				if word == "Campaign" and t ~= "Campaign" then
					continue
				end
				if t == word then
					return t
				end
			end
		end
	end
	return nil
end

function MenuView.offscreen(n: Node, vw: number, vh: number): boolean
	if n.kind == "image" and n.role == "backdrop" then
		return false
	end
	-- ScrollingFrame children (look grid, phone party body) use canvas Y.
	if n.role == "lookHead" or n.role == "lookPane" or n.role == "class" or n.role == "bar" or n.role == "body" then
		return n.x + n.w < 0 or n.x > vw
	end
	if string.sub(n.id, 1, 9) == "swatchLab" or string.sub(n.id, 1, 3) == "kit" or string.sub(n.id, 1, 4) == "stat" or string.sub(n.id, 1, 6) == "class_" or string.sub(n.id, 1, 4) == "key_" or string.sub(n.id, 1, 7) == "keyLab_" or string.sub(n.id, 1, 7) == "guideK_" or string.sub(n.id, 1, 7) == "guideD_" or n.role == "keycap" then
		return n.x + n.w < 0 or n.x > vw
	end
	return n.x + n.w < 0 or n.y + n.h < 0 or n.x > vw or n.y > vh
end

function MenuView.find(nodes: { Node }, id: string): Node?
	for _, n in nodes do
		if n.id == id then
			return n
		end
	end
	return nil
end

function MenuView.namedOverlap(nodes: { Node }, a: string, b: string): boolean
	local na, nb = MenuView.find(nodes, a), MenuView.find(nodes, b)
	if not na or not nb then
		return false
	end
	return MenuView.overlap(na, nb)
end

function MenuView.inside(inner: Node, outer: Node, pad: number?): boolean
	local p = pad or 0
	return inner.x >= outer.x - p
		and inner.y >= outer.y - p
		and inner.x + inner.w <= outer.x + outer.w + p
		and inner.y + inner.h <= outer.y + outer.h + p
end

function MenuView.hitsTopBar(n: Node): boolean
	if n.kind ~= "button" then
		return false
	end
	return n.y < MenuView.INSET
end

function MenuView.missingSettings(): { { id: string, why: string } }
	return {
		{ id = "Edit mode", why = "The in-run editor is not in this port, so the F2 freeze-and-edit toggle has nothing to open." },
		{ id = "Graphics / render scale", why = "Roblox draws the 3D world; there is no canvas scale slider. Studio graphics quality is the engine's own control." },
		{ id = "Soft lighting", why = "Lighting is Roblox's, not the web canvas shader." },
		{ id = "AI detection", why = "Web stamps which pictures were made by AI. The packed Roblox art has no such captions." },
		{ id = "Captions", why = "Sound captions sit on the web canvas; this client has no caption overlay yet." },
		{ id = "Export save", why = "Saves are Roblox DataStores, not a downloadable file." },
		{ id = "Keyboard map", why = "The full keyboard-layout editor (js/23-keymap.js) is not ported; rebinding the listed keys is." },
		{ id = "Touch button size / swap sides", why = "Touch uses Roblox's jump/move controls, not the web on-screen button overlay." },
		{ id = "Ignore Ctrl+W", why = "A browser tab-close guard. Roblox has no Ctrl+W tab." },
		{ id = "Wheel step / smoothing", why = "Roblox camera look is mouse-delta, not a scroll-wheel facing step. Facing hold vs toggle is the portable half." },
		{ id = "Settings search", why = "The web card is one scrolling page; this port uses tabs, so a search box has no groups to filter." },
	}
end

function MenuView.hitsChat(n: Node, vw: number, vh: number): boolean
	if n.kind ~= "button" then
		return false
	end
	return MenuView.overlap(n, MenuView.chatRect(vw, vh))
end

function MenuView.buttonOverlap(nodes: { Node }): (Node?, Node?)
	local pane: Node? = nil
	for _, n in nodes do
		if n.role == "lookPane" then
			pane = n
			break
		end
	end
	local function sticky(id: string): boolean
		return id == "mapPick"
			or id == "start"
			or id == "back"
			or id == "settings"
			or id == "exitMenu"
			or id == "reset"
			or id == "closeSet"
	end
	local btns = MenuView.buttons(nodes)
	for i = 1, #btns do
		for j = i + 1, #btns do
			local li = btns[i].layer or "chrome"
			local lj = btns[j].layer or "chrome"
			if li == lj and MenuView.overlap(btns[i], btns[j]) then
				if pane then
					local a, b = btns[i], btns[j]
					local aIn = a.y >= pane.y - 1
					local bIn = b.y >= pane.y - 1
					if (aIn and sticky(b.id)) or (bIn and sticky(a.id)) then
						continue
					end
				end
				return btns[i], btns[j]
			end
		end
	end
	return nil, nil
end

function MenuView.reachable(): { string }
	return { "home", "modes", "party", "creator", "settings", "news", "credits", "maps", "start" }
end

function MenuView.explore(): { [string]: boolean }
	local seen: { [string]: boolean } = {}
	local function key(s: State): string
		return `{s.screen}|{s.overlay or ""}|{s.mode}|{s.settingsTab}|{s.partyTab}`
	end
	local function walk(s: State)
		local k = key(s)
		if seen[k] then
			return
		end
		seen[k] = true
		seen[s.screen] = true
		if s.overlay then
			seen[s.overlay] = true
		end
		local nodes = MenuView.layout(1366, 768, s)
		for _, b in MenuView.buttons(nodes) do
			if b.dest then
				local nxt, action = MenuView.apply(s, b.dest)
				if action and action ~= "friends" then
					seen["start"] = true
				end
				walk(nxt)
			end
		end
	end
	walk(MenuView.blank())
	return seen
end

function MenuView.focusOrder(nodes: { Node }): { string }
	local btns = MenuView.buttons(nodes)
	table.sort(btns, function(a, b)
		if math.abs(a.y - b.y) > 8 then
			return a.y < b.y
		end
		return a.x < b.x
	end)
	local ids = {}
	for _, b in btns do
		table.insert(ids, b.id)
	end
	return ids
end

function MenuView.nextFocus(nodes: { Node }, current: string, dir: number): string
	local ids = MenuView.focusOrder(nodes)
	if #ids == 0 then
		return current
	end
	local at = 1
	for i, id in ids do
		if id == current then
			at = i
			break
		end
	end
	return ids[(at - 1 + dir) % #ids + 1]
end

function MenuView.proofStates(): { { name: string, state: State } }
	local home = MenuView.blank()
	local behind = MenuView.apply(home, "fight:behind")
	local modes = MenuView.apply(home, "modes")
	local partyW, _ = MenuView.apply(modes, "party:waves")
	local looks = MenuView.apply(partyW, "tab:looks")
	local partyD = MenuView.apply(modes, "party:delve")
	local maps = MenuView.apply(partyW, "overlay:maps")
	local creator = MenuView.apply(home, "creator")
	local setTheme = MenuView.apply(home, "overlay:settings")
	local setKeys = MenuView.apply(setTheme, "settings:keys")
	local setSound = MenuView.apply(setTheme, "settings:sound")
	local setTouch = MenuView.apply(setTheme, "settings:touch")
	local setFacing = MenuView.apply(setTheme, "settings:facing")
	local setGuide = MenuView.apply(setTheme, "settings:guide")
	local news = MenuView.apply(home, "overlay:news")
	local credits = MenuView.apply(home, "overlay:credits")
	local guestP = MenuView.blank()
	guestP.guest = true
	guestP.screen = "party"
	guestP.edit = 1
	guestP.mode = "waves"
	return {
		{ name = "home", state = home },
		{ name = "home-behind", state = behind },
		{ name = "modes", state = modes },
		{ name = "party-waves", state = partyW },
		{ name = "party-looks", state = looks },
		{ name = "party-dungeons", state = partyD },
		{ name = "maps", state = maps },
		{ name = "creator", state = creator },
		{ name = "settings-theme", state = setTheme },
		{ name = "settings-keys", state = setKeys },
		{ name = "settings-sound", state = setSound },
		{ name = "settings-touch", state = setTouch },
		{ name = "settings-facing", state = setFacing },
		{ name = "settings-guide", state = setGuide },
		{ name = "news", state = news },
		{ name = "credits", state = credits },
		{ name = "guest-party", state = guestP },
	}
end

return MenuView
