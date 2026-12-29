--!strict
-- Pixel layout of the RimWorld two-column companion order list (js/54-orders.js orderLayout).
-- Hud.luau must keep these numbers so PC and touch hit the same rows as the web game.
local Orders = require("./Orders")

export type Placed = {
	head: string?,
	row: any?,
	col: number,
	x: number,
	y: number,
	w: number,
	h: number,
}

export type Layout = {
	x: number,
	y: number,
	w: number,
	h: number,
	out: { Placed },
}

local OrdersMenu = {}

OrdersMenu.TAP = Orders.TAP
OrdersMenu.ROW = Orders.ROW
OrdersMenu.HEAD = Orders.HEAD
OrdersMenu.TITLE = Orders.TITLE
OrdersMenu.COL = Orders.COL

local HEADS = { where = "WHERE", now = "DO NOW", fight = "FIGHTING", own = "ON THEIR OWN" }

function OrdersMenu.layout(rows: { any }, mx: number, my: number, vw: number, vh: number): Layout
	local col, rowH, headH, title = Orders.COL, Orders.ROW, Orders.HEAD, Orders.TITLE
	local colH = { title, title }
	local out: { Placed } = {}
	local groups: { { string | number } } = {
		{ "where", 0 },
		{ "now", 0 },
		{ "fight", 1 },
		{ "own", 1 },
	}
	for _, g in groups do
		local group = g[1] :: string
		local c = g[2] :: number
		table.insert(out, { head = HEADS[group], col = c, x = 0, y = colH[c + 1], w = col, h = headH })
		colH[c + 1] += headH
		for _, r in rows do
			if r.group == group then
				table.insert(out, { row = r, col = c, x = 0, y = colH[c + 1], w = col, h = rowH })
				colH[c + 1] += rowH
			end
		end
	end
	local w = col * 2 + 24
	local h = math.max(colH[1], colH[2]) + 10
	local x = math.clamp(mx + 12, 8, math.max(8, vw - w - 8))
	local y = math.clamp(my - 20, 8, math.max(8, vh - h - 8))
	for _, o in out do
		o.x = x + 8 + o.col * (col + 8)
		o.y = y + o.y
	end
	return { x = x, y = y, w = w, h = h, out = out }
end

function OrdersMenu.rowAt(L: Layout, sx: number, sy: number): any?
	for _, o in L.out do
		if o.row and sx >= o.x and sx < o.x + Orders.COL and sy >= o.y and sy < o.y + Orders.ROW then
			return o.row
		end
	end
	return nil
end

function OrdersMenu.titleHit(L: Layout, sx: number, sy: number): boolean
	return sx >= L.x and sx < L.x + L.w and sy >= L.y and sy < L.y + Orders.TITLE
end

function OrdersMenu.shortTap(downAt: number, upAt: number, dx: number, dy: number): boolean
	return (upAt - downAt) <= Orders.TAP and math.sqrt(dx * dx + dy * dy) < 12
end

return OrdersMenu
