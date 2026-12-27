--!strict
-- What belongs to the Roblox version alone. Everything else comes from data/, converted from the web game.
return {
	tile = 4, -- studs
	step = 1.633, -- studs a half step of height rises, so slopes look as steep as in the web game
	maxPlayers = 4,
	-- there are no buildings, companions or better swords yet, so a round brings this share of the web game's zombies
	crowd = 0.35,
	firstRest = 8, -- seconds before the first wave
	rest = 15, -- and between the others
	overSeconds = 10, -- how long the end of a run stays up
	simRate = 30,
	sendRate = 12,
	near = 20, -- tiles; zombies farther from a player are off their screen and not sent to them
}
