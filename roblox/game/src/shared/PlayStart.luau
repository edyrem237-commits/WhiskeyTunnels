--!strict
-- One click path for the boot menu and the rest-phase map bar. Client, server, and tests
-- call the same functions so a button cannot "work" in isolation and fail in the place.
-- Host checks use the Knight's user id, never the body currently piloted with ~.

local Game = require("./Game")

local PlayStart = {}

PlayStart.MENU = { "waves", "islands", "delve" }
PlayStart.MAP_BAR = { "field", "islands", "delve" }

function PlayStart.packFor(id: string): string
	if id == "delve" then
		return "delve"
	end
	return "waves"
end

function PlayStart.needsShips(id: string): boolean
	return id == "islands"
end

function PlayStart.label(id: string): string
	if id == "delve" then
		return "Dungeons"
	end
	if id == "islands" then
		return "The Islands"
	end
	if id == "field" then
		return "Zombie Field"
	end
	return "Zombie Waves"
end

-- The player who joined first (the Knight), not whoever ~ is holding.
function PlayStart.hostAllows(g: Game.Game, userId: number): boolean
	return g:hostIdOf() == userId
end

-- Boot menu: Waves, The Islands, or Dungeons. Waits until this call before the rest timer starts.
function PlayStart.begin(g: Game.Game, userId: number, id: string): boolean
	if not PlayStart.hostAllows(g, userId) then
		return false
	end
	return g:beginPlay(id)
end

-- In-game rest picker. Same host rule as begin, so ~ does not silently eat the click.
function PlayStart.pickMap(g: Game.Game, userId: number, id: string): boolean
	if not PlayStart.hostAllows(g, userId) then
		return false
	end
	if id == "delve" then
		return g:startDelve()
	end
	return g:setMap(id)
end

-- The widget the HUD fires: menu / mapBar / revive. Tests press the same names the buttons use.
function PlayStart.click(g: Game.Game, userId: number, where: string, id: string?): boolean
	if where == "menu" then
		return PlayStart.begin(g, userId, id or "waves")
	end
	if where == "mapBar" then
		return PlayStart.pickMap(g, userId, id or "field")
	end
	if where == "revive" then
		local m = g:memberFor(userId)
		if not m then
			return false
		end
		return g:reviveParty(m)
	end
	return false
end

return PlayStart
