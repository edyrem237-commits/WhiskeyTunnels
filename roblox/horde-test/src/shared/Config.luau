--!strict
return {
	-- the field, in tiles, and how long a tile is in studs
	size = 80,
	tile = 4,
	-- how many zombies the buttons step through; the last one is also the server's limit
	counts = { 100, 250, 500, 750, 1000 },
	speed = 1.25,
	-- zombies stop this close to a player, and keep this far apart
	reach = 0.85,
	spacing = 0.54,
	-- new zombies appear this far from the first player
	spawnNear = 6,
	spawnFar = 16,
	simRate = 30,
	sendRate = 12,
	-- the automatic test: seconds to settle, then seconds measured
	settle = 3,
	measure = 6,
	testCounts = { 100, 250, 500 },
}
