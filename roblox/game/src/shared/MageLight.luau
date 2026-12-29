--!strict
-- One ball of light per party figure. Testable without Roblox instances.
-- The 5f21e2a client looked up MageOrb on the sprite part but parented the
-- new ball to workspace, so every frame created another neon part.
local Orb = require("./Orb")

local MageLight = {}

export type Ball = {
	id: number,
	kind: string,
	x: number,
	y: number,
	on: boolean,
	t: number,
}

export type State = {
	orbs: { [number]: Ball },
	created: number,
	destroyed: number,
}

function MageLight.fresh(): State
	return { orbs = {}, created = 0, destroyed = 0 }
end

-- How many live balls (on or hidden-off, still owned).
function MageLight.live(st: State): number
	local n = 0
	for _ in st.orbs do
		n += 1
	end
	return n
end

function MageLight.step(st: State, id: number, kind: string?, face: number, x: number, y: number, time: number, dt: number): Ball?
	local o = st.orbs[id]
	if not kind then
		if o then
			o.on = false
		end
		return o
	end
	if not o then
		local tx, ty = Orb.target(face, x, y)
		o = { id = id, kind = kind, x = tx, y = ty, on = true, t = time }
		st.orbs[id] = o
		st.created += 1
	end
	o.on = true
	o.kind = kind
	local tx, ty = Orb.target(face, x, y)
	local dist = math.sqrt((o.x - tx) ^ 2 + (o.y - ty) ^ 2)
	if dist > 4 then
		o.x, o.y = tx, ty
	else
		local k = 1 - math.exp(-math.clamp(dt, 0, 0.1) / 0.18)
		o.x += (tx - o.x) * k
		o.y += (ty - o.y) * k
	end
	o.t = time
	return o
end

function MageLight.forget(st: State, id: number)
	if st.orbs[id] then
		st.orbs[id] = nil
		st.destroyed += 1
	end
end

function MageLight.clear(st: State)
	for id in st.orbs do
		MageLight.forget(st, id)
	end
end

-- The 5f21e2a lookup: find on the sprite, parent the new part to workspace.
-- Returns how many balls that would create over `frames` with the light on.
function MageLight.leakyCreated(frames: number): number
	local foundOnSprite = false
	local created = 0
	for _ = 1, frames do
		local glow = foundOnSprite
		if not glow then
			created += 1
			-- parent = workspace, so the next FindFirstChild on the sprite still misses.
		end
	end
	return created
end

return MageLight
