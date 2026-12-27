--!strict
-- Class outfit palettes from js/24-clothes.js. Filmed sprites already wear these colours;
-- this table is the Waves clothing data (shop 70-outfit ladders stay later: sheet budget).
local Classes = require("./data/Classes")

local Clothes = {}

function Clothes.of(className: string): any
	local all = (Classes :: any).clothes
	if all and all[className] then
		return all[className]
	end
	return nil
end

-- 14 class/subclass outfit keys the web painter knows. Tiers 2–5 of shop clothing are not filmed.
function Clothes.keys(): { string }
	return { "knight", "mage", "cleric", "barbarian", "ranger", "engineer", "bard", "carpenter" }
end

-- Shop ladders (14 × 5) stay unfilmed: Atlas.sheets is already 62 of 64 EditableImages.
function Clothes.ladders(): { string }
	return Clothes.keys()
end

return Clothes
