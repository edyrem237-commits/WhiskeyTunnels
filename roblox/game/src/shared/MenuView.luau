--!strict
-- Web main menu layout (css/game.css, js/17-menu.js) as numbers. No Roblox objects.
-- Campaign, editor, invite codes, and public lobbies are left out; Roblox servers handle joining.
local MenuCopy = require("./MenuCopy")
local Themes = require("./Themes")
local Keys = require("./Keys")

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

MenuView.FONTS = {
	classic = "Fondamento",
	gothic = "Antique",
	brass = "Garamond",
	runes = "Antique",
	embers = "Fondamento",
	plain = "SourceSans",
	body = "SourceSans",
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
}

export type State = {
	screen: string,
	mode: string,
	mapId: string,
	theme: string,
	partyTab: string,
	edit: number,
	overlay: string?,
	settingsTab: string,
	party: { { class: string, subclass: string? } },
	gender: string,
}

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

function MenuView.chatRect(_vw: number, vh: number): Rect
	return MenuView.rect(0, vh - MenuView.CHAT_H, MenuView.CHAT_W, MenuView.CHAT_H)
end

function MenuView.blank(): State
	return {
		screen = "home",
		mode = "waves",
		mapId = "field",
		theme = "classic",
		partyTab = "class",
		edit = 0,
		overlay = nil,
		settingsTab = "theme",
		party = {
			{ class = "knight" },
			{ class = "mage" },
			{ class = "cleric" },
			{ class = "barbarian" },
		},
		gender = "Male",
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

local function homeColumn(vw: number, vh: number, screen: string): { Node }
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
	local archH = navW * (if phone then 0.28 else 0.44)
	local padSide = math.min(0.035 * vw, 52 * ui)
	local padBot = if phone then 6 elseif short then 10 else 30
	local gap = MenuView.clamp(0.011 * vh, if phone then 3 else 5, 15)
	local btnH = MenuView.clamp(0.052 * vh, if phone then 26 else 34, 59)
	local btnFont = MenuView.clamp(0.031 * vh, if phone then 16 else 20, 30)
	local labelH = if short then 0 else 22
	local homeBtns = if screen == "home"
		then { "play", "settings", "creator", "news", "credits" }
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
		navH = math.max(innerH, vh - 4 - y - titleH - archH)
		if y + titleH + archH + navH > vh - 4 then
			y = MenuView.INSET + 4
			navH = math.max(innerH, vh - 4 - y - titleH - archH)
		end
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
				text = if screen == "home" then MenuCopy.screenHome else MenuCopy.screenModes,
				size = 12,
				role = "muted",
			})
		)
		by += labelH
	end
	local texts: { [string]: string } = {
		play = MenuCopy.play,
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
		settings = "overlay:settings",
		creator = "creator",
		news = "overlay:news",
		credits = "overlay:credits",
		dungeon = "party:delve",
		waves = "party:waves",
		back = "home",
	}
	for i, id in homeBtns do
		local h = btnH
		if (id == "news" or id == "credits") and short then
			h = math.max(22, btnH * 0.7)
		end
		local role = if id == "play" or (screen == "modes" and (id == "dungeon" or id == "waves"))
			then "primary"
			elseif id == "news" or id == "credits" then "link"
			else "secondary"
		local size = if role == "link" then (if short then 11 else 12) else btnFont
		table.insert(
			nodes,
			node(id, "button", MenuView.rect(x + padSide, by, navW - padSide * 2, h), {
				text = texts[id],
				dest = dests[id],
				on = id == "play" and screen == "home",
				font = if role == "link" then "body" else "display",
				size = size,
				role = role,
			})
		)
		by += h + gap
		if i == nBtn - 1 and (id == "creator" or id == "back") then
			by += math.max(2, gap * 0.4)
		end
	end
	return nodes
end

local function partyLayout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local pad = if MenuView.narrow(vw) then vw * 0.04 else vw * 0.04
	local x = pad
	local y = MenuView.INSET + 8
	local barH = 36
	table.insert(
		nodes,
		node("partyBrand", "label", MenuView.rect(x, y, 240, barH), {
			text = MenuView.TITLE,
			font = "display",
			size = if MenuView.narrow(vw) then 15 else 21,
			role = "brand",
		})
	)
	table.insert(
		nodes,
		node("settings", "button", MenuView.rect(vw - pad - 200, y, 90, 32), {
			text = MenuCopy.settings,
			dest = "overlay:settings",
			size = 17,
			role = "secondary",
		})
	)
	table.insert(
		nodes,
		node("back", "button", MenuView.rect(vw - pad - 100, y, 90, 32), {
			text = MenuCopy.back,
			dest = "modes",
			size = 17,
			role = "secondary",
		})
	)
	y += barH + 8
	local title = if state.mode == "waves" then MenuCopy.waves else MenuCopy.dungeons
	table.insert(
		nodes,
		node("setupTitle", "label", MenuView.rect(x, y, vw - pad * 2, 24), {
			text = title,
			font = "display",
			size = 17,
			role = "center",
		})
	)
	y += 28
	local rosterY = y
	local slotW = math.min(220, (vw - pad * 2 - 24) / 4)
	for i, member in state.party do
		local rx = x + (i - 1) * (slotW + 8)
		local name = if i == 1 then MenuCopy.you else "Ally " .. (i - 1)
		local cls = MenuCopy.classes[member.subclass or member.class]
		local cname = if cls then cls.name else member.class
		if member.subclass == "bowman" then
			cname = "Bowman"
		elseif member.subclass == "nun" then
			cname = "Nun"
		elseif member.subclass == "carpenter" then
			cname = "Carpenter"
		elseif member.subclass == "musketeer" then
			cname = "Musketeer"
		end
		table.insert(
			nodes,
			node("roster" .. i, "button", MenuView.rect(rx, rosterY, slotW, 50), {
				text = name .. "\n" .. cname,
				dest = "edit:" .. i,
				on = state.edit == i - 1,
				size = 14,
				role = "roster",
			})
		)
	end
	y = rosterY + 58
	local phone = vh <= 500
	local chat = MenuView.chatRect(vw, vh)
	if phone then
		local classX = math.max(x, chat.x + chat.w + 8)
		local classW = vw - pad - classX
		local colW = (classW - 8) / 2
		local cy = y
		for i, cid in MenuCopy.openClasses do
			local col = (i - 1) % 2
			local row = math.floor((i - 1) / 2)
			table.insert(
				nodes,
				node("class_" .. cid, "button", MenuView.rect(classX + col * (colW + 8), cy + row * 30, colW, 28), {
					text = if cid == "knight" then "Knight" else cid:sub(1, 1):upper() .. cid:sub(2),
					dest = "class:" .. cid,
					on = state.party[state.edit + 1] and state.party[state.edit + 1].class == cid,
					size = 14,
					role = "class",
				})
			)
		end
		table.insert(
			nodes,
			node("gender", "button", MenuView.rect(classX, cy + 120, colW, 26), {
				text = MenuCopy.gender .. ": " .. state.gender,
				dest = "cycle:gender",
				size = 13,
			})
		)
		table.insert(
			nodes,
			node("randomize", "button", MenuView.rect(classX + colW + 8, cy + 120, colW, 26), {
				text = MenuCopy.randomize,
				dest = "look:randomize",
				size = 13,
			})
		)
		if state.mode == "waves" then
			table.insert(
				nodes,
				node("mapPick", "button", MenuView.rect(classX, vh - 44, math.min(180, colW), 32), {
					text = if state.mapId == "islands" then "The Islands" else "Procedural",
					dest = "overlay:maps",
					size = 13,
					role = "secondary",
				})
			)
		end
		table.insert(
			nodes,
			node("start", "button", MenuView.rect(vw - pad - 200, vh - 44, 200, 32), {
				text = MenuView.goLabel(state),
				dest = "start",
				on = true,
				size = 16,
				role = "primary",
			})
		)
		return nodes
	end
	local classW = math.min(210, math.max(150, vw * 0.16))
	local listH = math.min(vh - y - 80, 400)
	if MenuView.narrow(vw) then
		classW = vw - pad * 2
		listH = 160
	end
	table.insert(nodes, node("classPane", "panel", MenuView.rect(x, y, classW, listH), { role = "pane" }))
	local cy = y + 4
	for _, cid in MenuCopy.openClasses do
		local c = MenuCopy.classes[cid]
		table.insert(
			nodes,
			node("class_" .. cid, "button", MenuView.rect(x + 4, cy, classW - 8, 40), {
				text = if cid == "knight" then "Knight" else cid:sub(1, 1):upper() .. cid:sub(2),
				dest = "class:" .. cid,
				on = state.party[state.edit + 1] and state.party[state.edit + 1].class == cid,
				size = 20,
				role = "class",
			})
		)
		cy += 42
	end
	local portraitX = x + classW + 16
	local portraitW = math.min(330, 0.46 * vh)
	if MenuView.narrow(vw) then
		portraitX = x
		portraitW = vw - pad * 2
		y = y + listH + 12
	end
	local portraitH = math.min(listH, portraitW * 1.2)
	table.insert(
		nodes,
		node("portrait", "panel", MenuView.rect(portraitX, y, portraitW, portraitH), {
			role = "arch",
			themeArt = "arch",
		})
	)
	table.insert(
		nodes,
		node("portraitArt", "image", MenuView.rect(portraitX + 14, y + 8, portraitW - 28, portraitH - 50), {
			role = "character",
		})
	)
	local aboutX = portraitX + portraitW + 16
	local aboutW = vw - pad - aboutX
	if MenuView.narrow(vw) then
		aboutX = x
		aboutW = vw - pad * 2
		y = y + portraitH + 12
	end
	local aboutH = if MenuView.narrow(vw) then 220 else listH
	local aboutY = if MenuView.narrow(vw) then y else y
	table.insert(
		nodes,
		node("tabClass", "button", MenuView.rect(aboutX, aboutY, aboutW / 2, 32), {
			text = MenuCopy.classTab,
			dest = "tab:class",
			on = state.partyTab == "class",
			size = 16,
		})
	)
	table.insert(
		nodes,
		node("tabLooks", "button", MenuView.rect(aboutX + aboutW / 2, aboutY, aboutW / 2, 32), {
			text = MenuCopy.appearanceTab,
			dest = "tab:looks",
			on = state.partyTab == "looks",
			size = 16,
		})
	)
	table.insert(nodes, node("about", "panel", MenuView.rect(aboutX, aboutY + 36, aboutW, aboutH - 36), { role = "pane" }))
	if state.partyTab == "class" then
		local slot = state.party[state.edit + 1]
		local cid = if slot then slot.class else "knight"
		local c = MenuCopy.classes[cid]
		if c then
			table.insert(
				nodes,
				node("blurb", "label", MenuView.rect(aboutX + 12, aboutY + 48, aboutW - 24, 72), {
					text = c.blurb,
					size = 14,
					role = "body",
				})
			)
			table.insert(
				nodes,
				node("kitHead", "label", MenuView.rect(aboutX + 12, aboutY + 128, aboutW - 24, 22), {
					text = MenuCopy.startingKit,
					font = "display",
					size = 20,
				})
			)
			table.insert(
				nodes,
				node("kit", "label", MenuView.rect(aboutX + 12, aboutY + 154, aboutW - 24, 80), {
					text = c.items,
					size = 14,
					role = "body",
				})
			)
		end
	else
		local looksY = aboutY + 48
		for i, tab in MenuCopy.lookTabs do
			local lw = (aboutW - 24) / 2
			local lx = aboutX + 12 + ((i - 1) % 2) * (lw + 4)
			local ly = looksY + math.floor((i - 1) / 2) * 36
			table.insert(
				nodes,
				node("look_" .. tab, "button", MenuView.rect(lx, ly, lw - 4, 32), {
					text = tab,
					dest = "look:" .. tab,
					size = 14,
					role = "secondary",
				})
			)
		end
		table.insert(
			nodes,
			node("gender", "button", MenuView.rect(aboutX + 12, looksY + 150, aboutW - 24, 32), {
				text = MenuCopy.gender .. ": " .. state.gender,
				dest = "cycle:gender",
				size = 14,
			})
		)
		table.insert(
			nodes,
			node("randomize", "button", MenuView.rect(aboutX + 12, looksY + 188, aboutW - 24, 32), {
				text = MenuCopy.randomize,
				dest = "look:randomize",
				size = 14,
			})
		)
		table.insert(
			nodes,
			node("clothing", "button", MenuView.rect(aboutX + 12, looksY + 226, aboutW - 24, 32), {
				text = MenuCopy.clothing,
				dest = "look:clothing",
				size = 14,
			})
		)
	end
	local barY = vh - 64
	if barY < aboutY + aboutH + 8 then
		barY = aboutY + aboutH + 8
	end
	local mapW = math.min(280, vw * 0.4)
	local mapRect = MenuView.rect(x, barY, mapW, 48)
	if MenuView.overlap(mapRect, chat) then
		barY = chat.y - 56
		if barY < aboutY + aboutH + 8 then
			barY = math.max(chat.y - 56, MenuView.INSET + 8)
		end
	end
	if state.mode == "waves" then
		table.insert(
			nodes,
			node("mapPick", "button", MenuView.rect(x, barY, mapW, 48), {
				text = (if state.mapId == "islands" then "The Islands" else "Procedural"),
				dest = "overlay:maps",
				size = 15,
				role = "secondary",
			})
		)
	end
	table.insert(
		nodes,
		node("start", "button", MenuView.rect(vw - pad - 260, barY, 260, 48), {
			text = MenuView.goLabel(state),
			dest = "start",
			on = true,
			size = 24,
			role = "primary",
		})
	)
	return nodes
end

local function creatorLayout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	local phone = vh <= 500
	local chat = MenuView.chatRect(vw, vh)
	local pad = if phone then chat.x + chat.w + 8 else 24
	local y = MenuView.INSET + 12
	table.insert(
		nodes,
		node("back", "button", MenuView.rect(pad, y, 90, 32), {
			text = MenuCopy.back,
			dest = "home",
			size = 17,
		})
	)
	table.insert(
		nodes,
		node("creatorTitle", "label", MenuView.rect(pad + 110, y, math.min(400, vw - pad - 134), 32), {
			text = MenuCopy.creator,
			font = "display",
			size = 24,
		})
	)
	y += 48
	local paneW = math.min(360, vw * 0.36, vw - pad - 24)
	table.insert(nodes, node("creatorPane", "panel", MenuView.rect(pad, y, paneW, math.min(vh - y - 24, if phone then vh - y - 8 else vh)), { role = "arch", themeArt = "arch" }))
	local gy = y + (if phone then 8 else paneW * 0.44 + 8)
	table.insert(
		nodes,
		node("gender", "button", MenuView.rect(pad + 16, gy, paneW - 32, 36), {
			text = MenuCopy.gender .. ": " .. state.gender,
			dest = "cycle:gender",
			size = 16,
		})
	)
	gy += 44
	for _, tab in { "Hair", "Eyes", "Mouth", "Beard", "Clothing" } do
		table.insert(
			nodes,
			node("look_" .. tab, "button", MenuView.rect(pad + 16, gy, paneW - 32, 36), {
				text = tab,
				dest = "look:" .. tab,
				size = 16,
				role = "secondary",
			})
		)
		gy += 42
	end
	table.insert(
		nodes,
		node("randomize", "button", MenuView.rect(pad + 16, gy, paneW - 32, 36), {
			text = MenuCopy.randomize,
			dest = "look:randomize",
			size = 16,
		})
	)
	local portX = pad + paneW + 24
	local portW = math.min(420, vw - portX - 24)
	if portW >= 120 then
		table.insert(
			nodes,
			node("creatorPortrait", "panel", MenuView.rect(portX, y, portW, math.min(vh - y - 24, portW * 1.35)), {
				role = "arch",
				themeArt = "arch",
			})
		)
		table.insert(
			nodes,
			node("creatorArt", "image", MenuView.rect(portX + 20, y + 40, portW - 40, math.min(vh - y - 80, portW)), {
				role = "character",
			})
		)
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
	if navW > 0 then
		local archTop = 110
		table.insert(
			nodes,
			node("setNav", "panel", MenuView.rect(x, y + archTop, navW, math.min(vh - y - archTop - 18, 0.85 * vh)), {
				role = "arch",
				themeArt = "arch",
			})
		)
		table.insert(
			nodes,
			node("setNavTitle", "label", MenuView.rect(x + 24, y + archTop + 8, navW - 48, 36), {
				text = MenuCopy.settingsTitle,
				font = "display",
				size = MenuView.clamp(0.023 * vw, 21, 32),
				role = "center",
			})
		)
		local tabs = { "theme", "sound", "keys", "touch" }
		local labels = {
			theme = MenuCopy.themeHead,
			sound = MenuCopy.soundHead,
			keys = "Keyboard",
			touch = MenuCopy.touchHead,
		}
		local ty = y + archTop + 56
		for _, tab in tabs do
			table.insert(
				nodes,
				node("setTab_" .. tab, "button", MenuView.rect(x + 24, ty, navW - 48, 36), {
					text = labels[tab],
					dest = "settings:" .. tab,
					on = state.settingsTab == tab,
					size = 17,
				})
			)
			ty += 48
		end
	end
	local cardX = x + (if navW > 0 then navW + 24 else 0)
	local cardW = math.min(680, vw - cardX - 18)
	local cardH = math.min(0.85 * vh, vh - y - 18)
	table.insert(nodes, node("setCard", "panel", MenuView.rect(cardX, y, cardW, cardH), { role = "card" }))
	if MenuView.narrow(vw) or phone then
		table.insert(
			nodes,
			node("setTitle", "label", MenuView.rect(cardX + 16, y + 8, cardW - 32, 24), {
				text = MenuCopy.settingsTitle,
				font = "display",
				size = if phone then 16 else 24,
			})
		)
		local tabs = { "theme", "sound", "keys", "touch" }
		local labels = {
			theme = MenuCopy.themeHead,
			sound = MenuCopy.soundHead,
			keys = "Keyboard",
			touch = MenuCopy.touchHead,
		}
		local tw = (cardW - 28) / 4
		for i, tab in tabs do
			table.insert(
				nodes,
				node("setTab_" .. tab, "button", MenuView.rect(cardX + 12 + (i - 1) * tw, y + 34, tw - 4, 24), {
					text = labels[tab],
					dest = "settings:" .. tab,
					on = state.settingsTab == tab,
					size = 12,
				})
			)
		end
	end
	local innerY = y + (if MenuView.narrow(vw) or phone then 62 else 16)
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
				node("themeBlurb", "label", MenuView.rect(cardX + 20, innerY + 32, cardW - 40, 40), {
					text = MenuCopy.themeBlurb,
					size = 14,
					role = "body",
				})
			)
		end
		local ty = innerY + (if phone then 22 else 80)
		local themes = Themes.list()
		local colW = if phone then (cardW - 48) / 2 else cardW - 40
		for i, p in themes do
			local col = if phone then (i - 1) % 2 else 0
			local row = if phone then math.floor((i - 1) / 2) else i - 1
			local bh = if phone then 26 else 40
			local gap = if phone then 28 else 48
			table.insert(
				nodes,
				node("theme_" .. p.id, "button", MenuView.rect(cardX + 20 + col * (colW + 8), ty + row * gap, colW, bh), {
					text = p.name,
					dest = "theme:" .. p.id,
					on = state.theme == p.id,
					size = if phone then 13 else 17,
				})
			)
		end
		if not phone then
			table.insert(
				nodes,
				node("fightLabel", "label", MenuView.rect(cardX + 20, ty + #themes * 48 + 8, cardW - 40, 20), {
					text = MenuCopy.fightLabel,
					size = 14,
					role = "body",
				})
			)
		end
	elseif state.settingsTab == "keys" then
		table.insert(
			nodes,
			node("keysHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 40), {
				text = MenuCopy.keysHead,
				font = "display",
				size = 18,
			})
		)
		local ky = innerY + 48
		for _, b in Keys.list() do
			if ky + 22 > y + cardH - 100 then
				break
			end
			table.insert(
				nodes,
				node("key_" .. b.action, "button", MenuView.rect(cardX + 20, ky, cardW - 40, 22), {
					text = b.key .. "   " .. b.label,
					dest = "bind:" .. b.action,
					size = 14,
					role = "roster",
					font = "body",
				})
			)
			ky += 24
		end
	elseif state.settingsTab == "sound" then
		table.insert(
			nodes,
			node("soundHead", "label", MenuView.rect(cardX + 20, innerY, cardW - 40, 28), {
				text = MenuCopy.soundHead,
				font = "display",
				size = 22,
			})
		)
		table.insert(
			nodes,
			node("volDown", "button", MenuView.rect(cardX + 20, innerY + 48, 40, 32), { text = "–", dest = "vol:-", size = 18 })
		)
		table.insert(
			nodes,
			node("volUp", "button", MenuView.rect(cardX + 68, innerY + 48, 40, 32), { text = "+", dest = "vol:+", size = 18 })
		)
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
		local fy = y + cardH - 32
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
			node("exitMenu", "button", MenuView.rect(cardX + 20, y + cardH - 88, 180, 32), {
				text = MenuCopy.exitMenu,
				dest = "home",
				size = 16,
				role = "warn",
			})
		)
		table.insert(
			nodes,
			node("reset", "button", MenuView.rect(cardX + 20, y + cardH - 48, 220, 32), {
				text = MenuCopy.reset,
				dest = "settings:reset",
				size = 16,
			})
		)
		table.insert(
			nodes,
			node("closeSet", "button", MenuView.rect(cardX + cardW - 160, y + cardH - 48, 140, 32), {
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
		local listW = 200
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
				node("map_" .. m.id, "button", MenuView.rect(x + 24, my, listW, 64), {
					text = m.label,
					dest = "map:" .. m.id,
					on = state.mapId == m.id,
					size = 14,
					role = "secondary",
				})
			)
			my += 74
		end
		table.insert(
			nodes,
			node("mapBlurb", "label", MenuView.rect(x + 24 + (if MenuView.narrow(vw) then 0 else 220), y + 64, wide - 48 - (if MenuView.narrow(vw) then 0 else 220), 80), {
				text = chosen.blurb,
				size = 14,
				role = "body",
			})
		)
	end
	return nodes
end

function MenuView.layout(vw: number, vh: number, state: State): { Node }
	local nodes: { Node } = {}
	table.insert(
		nodes,
		node("backdrop", "image", MenuView.rect(0, 0, vw, vh), {
			themeArt = if state.theme == "plain" then "" else "back",
			role = "backdrop",
		})
	)
	local screen = state.screen
	if screen == "home" or screen == "modes" then
		for _, n in homeColumn(vw, vh, screen) do
			table.insert(nodes, n)
		end
		local win = MenuView.windowRect(vw, vh)
		if win then
			table.insert(nodes, node("window", "image", win, { themeArt = "window", role = "window" }))
			table.insert(nodes, node("frame", "image", win, { themeArt = "frame", role = "frame" }))
			table.insert(
				nodes,
				node("sill", "panel", MenuView.rect(win.x + win.w * 0.1275, win.y + win.h - 7, win.w * 0.745, 14), {
					role = "sill",
				})
			)
			table.insert(
				nodes,
				node("preview", "image", MenuView.rect(win.x + win.w * 0.28, win.y + win.h * 0.42, win.w * 0.44, win.h * 0.42), {
					role = "character",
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

function MenuView.apply(state: State, dest: string): (State, string?)
	local nexts = table.clone(state)
	nexts.party = {}
	for i, m in state.party do
		nexts.party[i] = { class = m.class, subclass = m.subclass }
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
	local classId = string.match(dest, "^class:(.+)$")
	if classId then
		local slot = nexts.party[nexts.edit + 1]
		if slot and nexts.edit ~= 0 then
			slot.class = classId
			slot.subclass = nil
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
		return nexts, nil
	end
	if
		string.sub(dest, 1, 5) == "look:"
		or string.sub(dest, 1, 4) == "vol:"
		or string.sub(dest, 1, 6) == "touch:"
		or string.sub(dest, 1, 5) == "bind:"
	then
		return nexts, nil
	end
	return nexts, nil
end

function MenuView.forbiddenTexts(): { string }
	return {
		"Campaign is not in this build",
		"Open editor",
		"Multiplayer",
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
	return n.x + n.w < 0 or n.y + n.h < 0 or n.x > vw or n.y > vh
end

function MenuView.hitsTopBar(n: Node): boolean
	if n.kind ~= "button" then
		return false
	end
	return n.y < MenuView.INSET
end

function MenuView.hitsChat(n: Node, vw: number, vh: number): boolean
	if n.kind ~= "button" then
		return false
	end
	return MenuView.overlap(n, MenuView.chatRect(vw, vh))
end

function MenuView.buttonOverlap(nodes: { Node }): (Node?, Node?)
	local btns = MenuView.buttons(nodes)
	for i = 1, #btns do
		for j = i + 1, #btns do
			local li = btns[i].layer or "chrome"
			local lj = btns[j].layer or "chrome"
			if li == lj and MenuView.overlap(btns[i], btns[j]) then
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
				if action then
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
	local modes = MenuView.apply(home, "modes")
	local partyW, _ = MenuView.apply(modes, "party:waves")
	local partyD = MenuView.apply(modes, "party:delve")
	local maps = MenuView.apply(partyW, "overlay:maps")
	local creator = MenuView.apply(home, "creator")
	local setTheme = MenuView.apply(home, "overlay:settings")
	local setKeys = MenuView.apply(setTheme, "settings:keys")
	local setSound = MenuView.apply(setTheme, "settings:sound")
	local setTouch = MenuView.apply(setTheme, "settings:touch")
	local news = MenuView.apply(home, "overlay:news")
	local credits = MenuView.apply(home, "overlay:credits")
	return {
		{ name = "home", state = home },
		{ name = "modes", state = modes },
		{ name = "party-waves", state = partyW },
		{ name = "party-dungeons", state = partyD },
		{ name = "maps", state = maps },
		{ name = "creator", state = creator },
		{ name = "settings-theme", state = setTheme },
		{ name = "settings-keys", state = setKeys },
		{ name = "settings-sound", state = setSound },
		{ name = "settings-touch", state = setTouch },
		{ name = "news", state = news },
		{ name = "credits", state = credits },
	}
end

return MenuView
