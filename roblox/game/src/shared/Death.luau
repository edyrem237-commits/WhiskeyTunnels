--!strict
-- Web js/59-deaths.js + js/59-foeart.js fall(). Zombie deaths use the hurt pose and tip over.
-- Ship-drop FALLS (js/68-shipdrop.js) are not used here.
local Death = {}

export type Pose = {
	roll: number,
	squash: number,
	fade: number,
	slide: number,
	tint: string?,
	k: number,
}

local TINTS: { [string]: string } = {
	tick = "char",
	burn = "char",
	blast = "char",
	fire = "char",
	ice = "ice",
	holy = "gold",
}

-- FoeArt.fall: 0.6s, hurt frame, rotate (flip)*1.5*min(1,u*1.8)^2, fade min(1,(1-u)*2.5).
local FALL_DUR = 0.6
-- Named deaths from deathlist last ~1.2–1.7s; keep one duration for the client body.
local NAMED_DUR = 1.35

function Death.kind(how: string?): string
	if how == "burn" or how == "tick" or how == "blast" then
		return "fire"
	elseif how == "blow" then
		return "fists"
	elseif how == "swing" then
		return "sword"
	elseif how == "ice" then
		return "ice"
	end
	return how or ""
end

function Death.duration(how: string?): number
	local k = Death.kind(how)
	if k == "" then
		return FALL_DUR
	end
	return NAMED_DUR
end

-- Crowd fallback and unknown kinds: FoeArt.drawFall.
function Death.fall(u: number, side: number): Pose
	u = math.clamp(u, 0, 1)
	local roll = side * 1.5 * math.min(1, u * 1.8) ^ 2
	local fade = 1 - math.min(1, (1 - u) * 2.5)
	return { roll = roll, squash = 1, fade = fade, slide = 0, tint = nil, k = 0 }
end

-- DeathArt body(): fallen / heaped / topple. Uses the hurt pose, never ship-drop squash kinds.
function Death.named(kind: string, t: number, seed: number): Pose
	local dur = NAMED_DUR
	local u = math.clamp(t / dur, 0, 1)
	local n = math.floor(math.abs(seed)) % 5
	local tint = TINTS[kind]
	if kind == "fire" then
		tint = "char"
	elseif kind == "ice" then
		tint = "ice"
	elseif kind == "holy" then
		tint = "gold"
	end
	-- topple(a,b,r): r * k^3 until b, then a small bounce.
	local function topple(a: number, b: number, r: number): number
		local k = math.clamp((t - a) / math.max(0.0001, b - a), 0, 1)
		if k < 1 then
			return r * k * k * k
		end
		local bounce = math.clamp((t - b) / 0.16, 0, 1)
		return r * (1 - 0.07 * math.sin(bounce * math.pi))
	end
	local fade = if t > dur * 0.72 then math.clamp((t - dur * 0.72) / (dur * 0.28), 0, 1) else 0
	local kTint = math.clamp(t / 0.45, 0, 1)
	if n == 0 then
		-- folds where it stands (slump)
		local over = math.max(0, u * 1.6 - 0.6) ^ 2
		return {
			roll = 1.5 * over,
			squash = 1 - 0.38 * math.sin(math.min(1, u * 1.15) * math.pi),
			fade = fade,
			slide = 0,
			tint = tint,
			k = kTint,
		}
	elseif n == 1 then
		-- heap
		local heap = math.clamp((t - 0.15) / 0.7, 0, 1)
		return {
			roll = 0.16 * math.min(1, t / 0.4),
			squash = 1 - 0.72 * heap,
			fade = fade,
			slide = 0,
			tint = tint,
			k = kTint,
		}
	elseif n == 2 then
		-- topple and lie
		return {
			roll = topple(0.08, 0.7, 1.5),
			squash = 1,
			fade = fade,
			slide = 0.55 * (1 - (1 - u) ^ 3),
			tint = tint,
			k = kTint,
		}
	elseif n == 3 then
		-- thrown along the blow, then heap
		local heap = math.clamp((t - 0.55) / 0.5, 0, 1)
		return {
			roll = topple(0.05, 0.55, 1.35),
			squash = 1 - 0.5 * heap,
			fade = fade,
			slide = 0.9 * (1 - (1 - u) ^ 3),
			tint = tint,
			k = kTint,
		}
	end
	-- stagger then drop
	if t < 0.45 then
		return {
			roll = math.sin(t * 13) * 0.16,
			squash = 1,
			fade = 0,
			slide = 0.2 * (t / 0.45),
			tint = tint,
			k = kTint,
		}
	end
	return {
		roll = topple(0.45, 0.95, 1.5),
		squash = 1,
		fade = fade,
		slide = 0.6 * math.clamp((t - 0.45) / 0.9, 0, 1),
		tint = tint,
		k = kTint,
	}
end

function Death.pose(how: string?, t: number, side: number, seed: number, crowd: boolean?): Pose
	local kind = Death.kind(how)
	local dur = Death.duration(how)
	local u = math.clamp(t / dur, 0, 1)
	if crowd or kind == "" then
		local p = Death.fall(u, side)
		p.slide = 0
		return p
	end
	local p = Death.named(kind, t, seed)
	p.roll *= side
	return p
end

function Death.tintColor(name: string?, k: number): Color3?
	if not name or k <= 0 then
		return nil
	end
	k = math.clamp(k, 0, 1)
	if name == "char" then
		return Color3.new(1 - 0.72 * k, 1 - 0.78 * k, 1 - 0.82 * k)
	elseif name == "ice" then
		return Color3.new(1 - 0.22 * k, 1 - 0.08 * k, 1)
	elseif name == "gold" then
		return Color3.new(1, 1 - 0.12 * k, 1 - 0.35 * k)
	end
	return nil
end

return Death
