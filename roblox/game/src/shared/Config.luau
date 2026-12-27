--!strict
-- What belongs to the Roblox version alone. The balance does not: it comes from data/, out of the web game.
return {
	tile = 4, -- studs
	step = 1.633, -- studs a half step of height rises, so slopes look as steep as in the web game
	maxPlayers = 4,
	overSeconds = 15, -- how long the end of a run stays up
	simRate = 30,
	sendRate = 12,
	near = 20, -- tiles; zombies farther from a player are off their screen and not sent to them
	zombieLodNear = 36, -- same as web ZOMBIE_LOD_NEAR: full crowd separation inside
	zombieLodFar = 60, -- beyond: thinner crowd separation (web ZOMBIE_LOD_FAR)
}
