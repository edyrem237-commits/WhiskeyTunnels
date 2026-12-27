--!strict
-- Dump one canned movement scenario as CSV for tools/roblox-parity.js (web JS vs Game.step).
local Config = require("./src/shared/Config")
local Field = require("./src/shared/Field")
local Game = require("./src/shared/Game")
local Numbers = require("./src/shared/data/Numbers")
local Stance = require("./src/shared/Stance")

local DT = 1 / Config.simRate
local g = Game.new()
local m = g:join(1)
m.x, m.y = Field.size / 2, Field.size / 2
m.lastX, m.lastY = m.x, m.y
m.vx, m.vy, m.lastSp = 0, 0, 0
m.stamina = m.maxStamina
m.sprintHeld, m.sprinting = true, true
m.steerX, m.steerY = 1, 0

print("frame,t,x,y,sliding,speed,airT,hopSp,coyoteT,jumpBufT")
local function row(i: number)
	print(
		string.format(
			"%d,%.4f,%.5f,%.5f,%d,%.5f,%.5f,%.5f,%.5f,%.5f",
			i,
			i * DT,
			m.x,
			m.y,
			if m.sliding then 1 else 0,
			m.lastSp or 0,
			m.airT or 0,
			m.hopSp,
			m.coyoteT or 0,
			m.jumpBufT or 0
		)
	)
end

row(0)
-- 10 frames of sprint +x
for i = 1, 10 do
	g:step(DT)
	row(i)
end
-- slide
g:crouch(m, true, true)
for i = 11, 15 do
	g:step(DT)
	row(i)
end
-- slide jump via the web jump buffer (Space before landing / on crouch release)
m.jumpBufT = Stance.MOVE.jumpBuf
g:crouch(m, false, true)
for i = 16, 28 do
	g:step(DT)
	row(i)
end
print("walkSp", Numbers.knight.speed)
print("sprint", Numbers.knight.sprint)
local Pose = require("./src/shared/Pose")
print("zombieWalk", Pose.zombieWalk(0, 0.1))
print("zombieWalkCell", Pose.zombieWalkCell(0.25))
print("ok")
