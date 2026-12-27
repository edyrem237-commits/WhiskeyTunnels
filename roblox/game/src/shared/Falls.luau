--!strict
-- Web js/68-shipdrop.js FALLS: eight ways a zombie leaves an airship. Client squash/turn only.
local Falls = {}

export type Kind = "flail" | "dive" | "tumble" | "flop" | "ball" | "plank" | "back" | "wheel"

local NAMES: { Kind } = { "flail", "dive", "tumble", "flop", "ball", "plank", "back", "wheel" }

function Falls.names(): { Kind }
	return NAMES
end

function Falls.pick(seed: number): Kind
	return NAMES[(math.floor(math.abs(seed)) % #NAMES) + 1]
end

-- Returns yaw extra (radians) and squash (1 = standing) for age seconds while falling.
function Falls.pose(kind: Kind, u: number, t: number): (number, number)
	u = math.clamp(u, 0, 1)
	if kind == "flail" then
		return math.sin(t * 11) * 0.16, 1
	elseif kind == "dive" then
		return math.min(1, u * 1.7) * 2.9, 1
	elseif kind == "tumble" then
		return u * 6.28, 1
	elseif kind == "flop" then
		return math.min(1, u * 1.5) * 1.57, 1
	elseif kind == "ball" then
		return 0, if u < 0.14 then 0.5 + u / 0.14 * 0.65 elseif u < 0.26 then 1.15 - (u - 0.14) / 0.12 * 0.3 else 1
	elseif kind == "plank" then
		return math.sin(t * 26) * 0.04, 1
	elseif kind == "back" then
		return -math.min(1, u * 1.4) * 1.57, 1
	elseif kind == "wheel" then
		return u * 14.14, 1
	end
	return 0, 1
end

-- Land keyframes: { t, turn, squash, crouch }. Last one ends the drop.
function Falls.land(kind: Kind, age: number): (number, number, boolean, boolean)
	local keys: { { number } }
	if kind == "flail" then
		keys = { { 0, 0, 0.8, 1 }, { 0.12, 0, 1, 1 }, { 0.4, 0, 1, 1 } }
	elseif kind == "dive" then
		keys = { { 0, 2.9, 0.75, 0 }, { 0.12, 3.14, 1, 0 }, { 0.4, 3.3, 1, 0 }, { 0.62, 4.71, 1, 0 }, { 0.9, 4.71, 1, 0 }, { 1.2, 6.28, 1, 1 }, { 1.35, 6.28, 1, 1 } }
	elseif kind == "tumble" then
		keys = { { 0, 6.28, 0.8, 0 }, { 0.55, 12.57, 0.9, 0 }, { 0.56, 12.57, 0.9, 1 }, { 0.8, 12.57, 1, 1 } }
	elseif kind == "flop" then
		keys = { { 0, 1.57, 1.25, 0 }, { 0.12, 1.57, 1, 0 }, { 0.75, 1.57, 1, 0 }, { 1.05, 0, 1, 1 }, { 1.2, 0, 1, 1 } }
	elseif kind == "ball" then
		keys = { { 0, 0, 0.5, 1 }, { 0.14, 0, 1.15, 1 }, { 0.26, 0, 0.85, 1 }, { 0.38, 0, 1, 1 }, { 0.5, 0, 1, 1 } }
	elseif kind == "plank" then
		keys = { { 0, 0, 0.9, 0 }, { 0.1, 0, 1, 0 }, { 0.4, 0.1, 1, 0 }, { 0.62, 1.57, 1, 0 }, { 0.95, 1.57, 1, 0 }, { 1.25, 0, 1, 1 }, { 1.4, 0, 1, 1 } }
	elseif kind == "back" then
		keys = { { 0, -1.57, 1.25, 0 }, { 0.12, -1.57, 1, 0 }, { 0.7, -1.57, 1, 0 }, { 1, 0, 1, 1 }, { 1.15, 0, 1, 1 } }
	else
		keys = { { 0, 14.14, 1.2, 0 }, { 0.4, 14.14, 1, 0 }, { 0.7, 14.14, 1, 0 }, { 1, 12.57, 1, 1 }, { 1.15, 12.57, 1, 1 } }
	end
	local last = keys[#keys]
	if age >= last[1] then
		return last[2], last[3], last[4] == 1, true
	end
	local prev = keys[1]
	for i = 2, #keys do
		local k = keys[i]
		if age <= k[1] then
			local u = (age - prev[1]) / math.max(0.0001, k[1] - prev[1])
			local turn = prev[2] + (k[2] - prev[2]) * u
			local squash = prev[3] + (k[3] - prev[3]) * u
			return turn, squash, k[4] == 1, false
		end
		prev = k
	end
	return last[2], last[3], last[4] == 1, true
end

return Falls
