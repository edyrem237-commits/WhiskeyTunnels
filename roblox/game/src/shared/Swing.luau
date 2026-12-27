--!strict
-- The Knight's five-cut combo as a clock. The server runs one per player to land hits, and each client runs one to draw
-- its own swings without waiting for the server.
local Numbers = require("./data/Numbers")
local Combo = Numbers.combo

local Swing = {}
Swing.__index = Swing

export type Step = typeof(Combo.steps[1])

function Swing.new()
	return setmetatable({
		n = 0, -- the step being swung, 0 between swings
		t = 0,
		face = 0,
		queued = false,
		queuedFace = 0,
		last = 0,
		window = 0, -- how long the next step may still follow the last
	}, Swing)
end
export type Swing = typeof(Swing.new())

function Swing.step(self: Swing): Step?
	return Combo.steps[self.n]
end

function Swing.begin(self: Swing, face: number)
	self.n = if self.window > 0 then self.last % #Combo.steps + 1 else 1
	self.last, self.t, self.face, self.queued = self.n, 0, face, false
end

-- A press. True when a swing starts now; during a swing it is remembered for the next step.
function Swing.press(self: Swing, face: number): boolean
	if self.n > 0 then
		self.queued, self.queuedFace = true, face
		return false
	end
	self:begin(face)
	return true
end

function Swing.stop(self: Swing)
	self.n, self.queued, self.window = 0, false, 0
end

-- Moves the clock. True when the queued next step is due: the caller pays for it and calls begin(queuedFace), or not.
function Swing.tick(self: Swing, dt: number): boolean
	local step = self:step()
	if not step then
		self.window = math.max(0, self.window - dt)
		return false
	end
	self.t += dt
	local struck = step.wind + step.strike
	if self.queued and self.t > struck + step.recover * Combo.link then
		self.n, self.queued, self.window = 0, false, Combo.reset
		return true
	end
	if self.t > struck + step.recover then
		self.n, self.window = 0, Combo.reset
	end
	return false
end

-- How far through the cut the blade is, below 0 before it and above 1 after it.
function Swing.through(self: Swing): number
	local step = self:step()
	return if step then (self.t - step.wind) / step.strike else -1
end

-- How much of the step's ground is covered, 0 to 1 (stepGlide in js/07-melee.js).
function Swing.glide(self: Swing): number
	local step = self:step()
	if not step then
		return 0
	end
	local u = math.clamp((self.t - step.wind) / (step.strike * math.min(1, step.land + 0.5)), 0, 1)
	return u ^ 1.4 * (2.4 - 1.4 * u)
end

-- Which of the five pictures of this step to show.
function Swing.picture(self: Swing): number
	local u = self:through()
	return if u < 0 then 0 elseif u < 0.45 then 1 elseif u < 0.78 then 2 elseif u < 1 then 3 else 4
end

return Swing
