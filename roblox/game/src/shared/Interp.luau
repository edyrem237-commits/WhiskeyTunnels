--!strict
-- Motion between snapshots. Chasing an 18 Hz target with an exponential ease never arrives
-- before the next packet, so the body hitch-steps. Draw one send-interval behind and lerp
-- between the last two snapshots instead (constant speed when packets are on time).
local Interp = {}

function Interp.chase(from: number, to: number, dt: number, rate: number): number
	return from + (to - from) * (1 - math.exp(-rate * dt))
end

function Interp.span(from: number, to: number, age: number, interval: number): number
	if interval <= 0 then
		return to
	end
	return from + (to - from) * math.clamp(age / interval, 0, 1)
end

-- Pose at `now`, drawn `delay` seconds behind, between snapshots stamped `fromT` and `toT`.
function Interp.at(from: number, to: number, fromT: number, toT: number, now: number, delay: number): number
	local span = toT - fromT
	if span <= 1e-4 then
		return to
	end
	return from + (to - from) * math.clamp((now - delay - fromT) / span, 0, 1)
end

-- Std-dev of per-frame speed for a body walking at `speed` tiles/s, snapped `hz` times a
-- second, drawn at `fps`. Lower is smoother. Snapshots are the true pose at exact send times.
function Interp.walkJitter(kind: string, speed: number, hz: number, fps: number, seconds: number): number
	local interval = 1 / hz
	local dt = 1 / fps
	local x, from, to, age = 0.0, 0.0, 0.0, 0.0
	local fromT, toT = -interval, 0.0
	local nextSnap = 0.0
	local n, sum, sum2 = 0, 0.0, 0.0
	local last = 0.0
	local clock = 0.0
	local warmup = 0.3
	while clock < seconds do
		if clock + 1e-9 >= nextSnap then
			if kind == "at" then
				from, fromT = to, toT
				to, toT = speed * nextSnap, nextSnap
			else
				from = x
				to = speed * nextSnap
				age = 0
			end
			nextSnap += interval
		end
		if kind == "chase" then
			x = Interp.chase(x, to, dt, hz)
		elseif kind == "span" then
			age += dt
			x = Interp.span(from, to, age, interval)
		else
			x = Interp.at(from, to, fromT, toT, clock, interval)
		end
		if clock >= warmup then
			local v = (x - last) / dt
			n += 1
			sum += v
			sum2 += v * v
		end
		last = x
		clock += dt
	end
	if n < 2 then
		return 0
	end
	local mean = sum / n
	return math.sqrt(math.max(0, sum2 / n - mean * mean))
end

return Interp
