--!strict
-- A combo as a clock (js/07-combat.js and js/07-melee.js in the web game): the Knight's five cuts, unless told otherwise.
-- The server runs one for everyone in the party to land hits, and each client runs one to draw its own swings without
-- waiting for the server.
local Numbers = require("./data/Numbers")

local Swing = {}
Swing.__index = Swing

export type Combo = typeof(Numbers.combo)
export type Step = typeof(Numbers.combo.steps[1])

-- `patience` is how long the next step may still follow the last.
function Swing.new(combo: Combo?, patience: number?)
	local mine: Combo = combo or Numbers.combo
	return setmetatable({
		combo = mine,
		patience = patience or mine.reset,
		n = 0, -- the step being swung, 0 between swings
		t = 0,
		face = 0,
		vigor = 1, -- how fast and hard it lands, less when tired
		quick = 1, -- what is left of the wind-up after a parry or a follow-through
		wind = 0,
		strike = 0,
		recover = 0,
		held = false, -- the button is still down: the wind-up waits
		freeze = 0, -- the blade drags through what it hits
		queued = false,
		last = 0,
		window = 0, -- what is left of the patience
	}, Swing)
end
export type Swing = typeof(Swing.new())

function Swing.step(self: Swing): Step?
	return self.combo.steps[self.n]
end

-- How much of a blow this much of your stamina gives.
function Swing.vigorAt(share: number): number
	return Numbers.minVelocity + (1 - Numbers.minVelocity) * math.clamp(share, 0, 1)
end

-- Whether this is the combo's last and heaviest step.
function Swing.finisher(self: Swing): boolean
	return self.n == #self.combo.steps
end

-- `quick` is what a parry or follow-through leaves of the wind-up and `light` what skill does; `haste` speeds all of it up.
function Swing.begin(self: Swing, face: number, held: boolean, stamina: number, quick: number, haste: number?, light: number?)
	self.n = if self.window > 0 then self.last % #self.combo.steps + 1 else 1
	local step = self.combo.steps[self.n]
	self.vigor, self.quick = Swing.vigorAt(stamina), quick
	local pace = (0.6 + 0.4 * self.vigor) * (haste or 1)
	self.wind = step.wind / pace * quick * (light or 1)
	self.strike = step.strike / math.sqrt(pace)
	self.recover = step.recover / pace
	self.last, self.t, self.face, self.queued, self.held, self.freeze = self.n, 0, face, false, held, 0
end

function Swing.stop(self: Swing)
	self.n, self.queued, self.window, self.held = 0, false, 0, false
end

-- Whether the wind-up is over and waits for the button.
function Swing.waiting(self: Swing): boolean
	return self.n > 0 and self.held and self.t >= self.wind
end

-- Whether the step moves the body by itself, so that walking does nothing.
function Swing.rooted(self: Swing): boolean
	return self.n > 0 and not self:waiting() and self.t < self.wind + self.strike
end

function Swing.hit(self: Swing)
	local step = self:step()
	if step then
		self.freeze = if self.quick == Numbers.intensity.riposteWindup then Numbers.intensity.riposteHitStop else step.hitStop
	end
end

-- Moves the clock. Returns whether a swing just ended, and whether the next one was asked for: the caller pays for that
-- one and calls begin, or not. `guard` is the block button, which cuts the recovery short like the next swing does.
function Swing.tick(self: Swing, dt: number, guard: boolean): (boolean, boolean)
	if self.n == 0 then
		self.window = math.max(0, self.window - dt)
		return false, false
	end
	if self.freeze > 0 then
		self.freeze -= dt
		self.t += dt * 0.2
	else
		self.t += dt
	end
	if self.held and self.t >= self.wind then
		self.t = self.wind
		return false, false
	end
	local struck = self.wind + self.strike
	if self.t > struck + self.recover or ((self.queued or guard) and self.t > struck + self.recover * self.combo.link) then
		local again = self.queued and not guard
		self.n, self.queued, self.window = 0, false, self.patience
		return true, again
	end
	return false, false
end

-- How far through the cut the blade is, below 0 before it and above 1 after it.
function Swing.through(self: Swing): number
	return if self.n > 0 then (self.t - self.wind) / self.strike else -1
end

-- How much of the step's ground is covered, 0 to 1.
function Swing.glide(self: Swing): number
	local step = self:step()
	if not step then
		return 0
	end
	local u = math.clamp((self.t - self.wind) / (self.strike * math.min(1, step.land + 0.5)), 0, 1)
	return u ^ 1.4 * (2.4 - 1.4 * u)
end

-- Which of the five pictures of this step to show.
function Swing.picture(self: Swing): number
	local u = self:through()
	return if u < 0 or self:waiting() then 0 elseif u < 0.45 then 1 elseif u < 0.78 then 2 elseif u < 1 then 3 else 4
end

return Swing
