--!strict
-- What belongs to the Roblox version alone. The balance does not: it comes from data/, out of the web game.
return {
	title = "Spirit Tunnels",
	tile = 4, -- studs
	step = 1.633, -- studs a half step of height rises, so slopes look as steep as in the web game
	maxPlayers = 4, -- Roblox server seats (co-op humans). Party size in a run is MenuParty.MAX (web PARTY_MAX).
	overSeconds = 15, -- how long the end of a run stays up
	simRate = 30,
	sendRate = 18, -- web MP snaps (js/61-mp-netcode.js)
	near = 20, -- tiles; zombies farther from a player are off their screen and not sent to them
	zombieLodNear = 36,
	zombieLodFar = 60,
}
