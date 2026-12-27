--!strict
-- Buildings are not in the Roblox version yet. Repairs at the supply post use this when they exist.
local Fort = {}

function Fort.missingHp(): number
	return 0
end

-- Mends up to `amount` health worth of damage across pieces; returns health restored.
function Fort.repair(_amount: number): number
	return 0
end

return Fort