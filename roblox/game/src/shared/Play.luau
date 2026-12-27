--!strict
-- Local play without Roblox: switching, WASD, tileHere, poses. The client and test.luau both run this so a broken
-- input path fails the test instead of only the live game.
local Field = require("./Field")
local Move = require("./Move")
local Pose = require("./Pose")
local Numbers = require("./data/Numbers")
local SpellWheel = require("./SpellWheel")

local Play = {}

export type Body = {
	id: number,
	class: string,
	name: string,
	x: number,
	y: number,
	hp: number,
	dead: boolean,
	stunned: boolean,
	art: string,
}

export type State = {
	selfId: number,
	pilotId: number,
	bodies: { Body },
	x: number,
	y: number,
	face: number,
	swingN: number,
	rooted: boolean,
	blocking: boolean,
	sprinting: boolean,
	crouching: boolean,
	buildOn: boolean,
	pendingGo: boolean,
	spellHand: boolean,
	spellReady: string?,
	spellPick: number,
	helpVisible: boolean,
	nearInteract: boolean,
	stride: number,
	clock: number,
	lastTile: { x: number, y: number }?,
	snaps: number,
	physicsReset: number,
}

local function bodyOf(st: State, id: number): Body?
	for _, b in st.bodies do
		if b.id == id then
			return b
		end
	end
	return nil
end

function Play.tileHere(st: State): { x: number, y: number }
	return { x = st.x, y = st.y }
end

function Play.pilotClass(st: State): string
	local b = bodyOf(st, st.pilotId)
	return if b then b.class else "knight"
end

function Play.pace(st: State, water: boolean?): number
	local cls = Play.pilotClass(st)
	local b = bodyOf(st, st.pilotId)
	local up = b ~= nil and b.hp > 0 and not b.dead
	return Move.tilesPerSecond({
		speed = Move.classSpeed(cls, 1),
		up = up,
		stunned = b ~= nil and b.stunned,
		rooted = st.rooted,
		swinging = st.swingN > 0,
		blocking = st.blocking,
		sprinting = st.sprinting,
		crouching = st.crouching,
		sliding = false,
		slow = false,
		fury = false,
		water = water == true,
	})
end

function Play.snapTo(st: State, id: number)
	local b = bodyOf(st, id)
	if not b then
		return
	end
	st.pilotId = id
	st.x, st.y = b.x, b.y
	st.swingN, st.rooted = 0, false
	st.stride = 0
	st.snaps += 1
	st.physicsReset += 1
	if b.class ~= "mage" and b.class ~= "cleric" then
		st.spellHand = false
		st.spellReady = nil
	end
end

function Play.switchable(st: State): { Body }
	local list: { Body } = {}
	for _, b in st.bodies do
		if b.hp > 0 and not b.dead then
			table.insert(list, b)
		end
	end
	table.sort(list, function(a, c)
		return a.id < c.id
	end)
	return list
end

function Play.switch(st: State)
	local order = Play.switchable(st)
	if #order < 2 then
		return
	end
	local at = 1
	for i, b in order do
		if b.id == st.pilotId then
			at = i
			break
		end
	end
	Play.snapTo(st, order[at % #order + 1].id)
end

-- Same order as the client hold("help"): revive, world interact, then the spell wheel.
function Play.help(st: State): string
	if st.helpVisible then
		return "revive"
	end
	if st.nearInteract then
		return "interact"
	end
	local cls = Play.pilotClass(st)
	if cls == "mage" or cls == "cleric" then
		return "wheel"
	end
	return "none"
end

function Play.pickSpell(st: State, id: string, index: number)
	st.spellReady = id
	st.spellPick = index
	st.spellHand = true
end

-- Q: next filled wheel slot, spell hand stays on (web Q is glyphs; Roblox cycles the wheel).
function Play.cycleSpell(st: State, slots: { string? }): (string?, number)
	local id, index = SpellWheel.cycle(slots, st.spellPick)
	if id then
		Play.pickSpell(st, id, index)
	end
	return id, index
end

function Play.releaseAttack(st: State): string
	if st.spellHand then
		return "cast"
	end
	st.swingN = 0
	return "strike"
end

function Play.pressAttack(st: State): string
	-- Must call tileHere from here the way the client does (build and go-orders), so a forward-ref cannot hide.
	local t = Play.tileHere(st)
	st.lastTile = t
	if st.spellHand then
		return "cast"
	end
	if st.buildOn then
		return "build"
	end
	if st.pendingGo then
		st.pendingGo = false
		return "go"
	end
	if st.blocking then
		return "blocked"
	end
	local b = bodyOf(st, st.pilotId)
	if not b or b.hp <= 0 or b.dead or b.stunned then
		return "no"
	end
	st.swingN = 1
	return "swing"
end

-- ux right, uy down (web inputDir). Returns tiles actually walked this step.
function Play.wasd(st: State, ux: number, uy: number, dt: number): number
	local dir = Move.isoDir(ux, uy)
	if not dir then
		return 0
	end
	local pace = Play.pace(st)
	if pace <= 0 then
		return 0
	end
	local before = { x = st.x, y = st.y }
	st.x, st.y = Move.advance(st.x, st.y, dir, pace * dt, Field.passable)
	st.face = math.atan2(dir.y, dir.x)
	local gone = math.sqrt((st.x - before.x) ^ 2 + (st.y - before.y) ^ 2)
	st.stride += gone
	local b = bodyOf(st, st.pilotId)
	if b then
		b.x, b.y = st.x, st.y
	end
	return gone
end

function Play.pose(st: State, moving: boolean?): string
	local b = bodyOf(st, st.pilotId)
	return Pose.party({
		art = if b then b.art else "",
		face = st.face,
		down = b ~= nil and b.hp <= 0,
		dead = b ~= nil and b.dead,
		hurt = false,
		swingN = st.swingN,
		swingCell = 0,
		blocking = st.blocking,
		casting = st.spellHand,
		sprinting = st.sprinting,
		moving = moving == true,
		stride = st.stride,
		clock = st.clock,
		playerCut = b ~= nil and b.class == "knight",
	})
end

function Play.new(selfId: number, companions: { { id: number, class: string, name: string, x: number, y: number } }): State
	local bodies: { Body } = {
		{
			id = selfId,
			class = "knight",
			name = "Knight",
			x = Field.size / 2 + 0.5,
			y = Field.size / 2 + 0.5,
			hp = Numbers.knight.hp,
			dead = false,
			stunned = false,
			art = "",
		},
	}
	for _, c in companions do
		table.insert(bodies, {
			id = c.id,
			class = c.class,
			name = c.name,
			x = c.x,
			y = c.y,
			hp = 80,
			dead = false,
			stunned = false,
			art = Pose.prefix(c.class),
		})
	end
	local knight = bodies[1]
	return {
		selfId = selfId,
		pilotId = selfId,
		bodies = bodies,
		x = knight.x,
		y = knight.y,
		face = math.pi / 4,
		swingN = 0,
		rooted = false,
		blocking = false,
		sprinting = false,
		crouching = false,
		buildOn = false,
		pendingGo = false,
		spellHand = false,
		spellReady = nil,
		spellPick = 1,
		helpVisible = false,
		nearInteract = false,
		stride = 0,
		clock = 0,
		lastTile = nil,
		snaps = 0,
		physicsReset = 0,
	}
end

function Play.startup(selfId: number): State
	-- Same party the Roblox game fills: Mage, Cleric, Barbarian beside the Knight.
	local mid = Field.size / 2 + 0.5
	return Play.new(selfId, {
		{ id = -1, class = "mage", name = "Mage", x = mid + 1, y = mid },
		{ id = -2, class = "cleric", name = "Cleric", x = mid, y = mid + 1 },
		{ id = -3, class = "barbarian", name = "Barbarian", x = mid - 1, y = mid },
	})
end

return Play
