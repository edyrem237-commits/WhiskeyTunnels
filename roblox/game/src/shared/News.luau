--!strict
-- Party news rows are `{ kind, ... }`. The live client used to call handlers with only
-- n[2]..n[7], which dropped the caster id on `shot` (n[8]). Tests and the client share
-- this unpack so a missing `by` fails here instead of only in Studio.
local News = {}

function News.call(handlers: { [string]: (...any) -> () }, n: { any })
	local fn = handlers[n[1]]
	if fn then
		fn(n[2], n[3], n[4], n[5], n[6], n[7], n[8])
	end
end

-- Where a `shot` row should appear on the client. Held body: predicted feet (the
-- Humanoid you walk). Anyone else: the server pose in the news row.
function News.shotFeet(
	x: number,
	y: number,
	by: number?,
	pilotId: number,
	predX: number,
	predY: number
): (number, number)
	if type(by) == "number" and by == pilotId then
		return predX, predY
	end
	return x, y
end

return News
