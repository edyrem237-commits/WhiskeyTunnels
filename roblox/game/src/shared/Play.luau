--!strict
-- Local play without Roblox: switching, WASD, tileHere, poses, and the party news path. The client and test.luau
-- both run this so a shared swing clock or a stuck companion fails the test instead of only the live game.
local Companion = require("./Companion")
local Field = require("./Field")
local Move = require("./Move")
local Pose = require("./Pose")
local Swing = require("./Swing")
local Numbers = require("./data/Numbers")
local Classes = require("./data/Classes")
local SpellWheel = require("./SpellWheel")
local Stance = require("./Stance")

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

export type FigureView = {
	swing: Swing.Swing,
	face: number,
}

export type PoseBits = {
	swingN: number,
	swingCell: number,
	face: number,
	blocking: boolean,
	localCombo: boolean,
}

export type State = {
	selfId: number,
	pilotId: number,
	bodies: { Body },
	x: number,
	y: number,
	face: number,
	swingN: number,
	heldSwing: Swing.Swing, -- the combo of the body you hold; never assigned onto another figure
	figures: { [number]: FigureView }, -- each party member's own combo clock
	rooted: boolean,
	blocking: boolean,
	sprinting: boolean,
	crouching: boolean,
	sliding: boolean,
	stance: Stance.Body,
	held: { crouch: boolean, sprint: boolean },
	pace: number,
	stamina: number,
	grounded: boolean,
	inWater: boolean,
	slideDir: Move.Dir?,
	buildOn: boolean,
	pendingGo: boolean,
	spellHand: boolean,
	spellReady: string?,
	spellPick: number,
	helpVisible: boolean,
	nearInteract: boolean,
	devCasting: boolean?,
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
	if st.sliding and st.pace > 0 then
		return st.pace
	end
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
		sliding = st.sliding,
		slow = false,
		fury = false,
		water = water == true,
	})
end

local function comboOf(className: string): (Swing.Combo?, number?)
	if className == "" or className == "knight" then
		return nil, nil
	end
	local kit = (Numbers.companions.kits :: any)[className] or ((Classes :: any).kits and (Classes :: any).kits[className])
	if not kit or not kit.combo then
		return nil, nil
	end
	return kit.combo, kit.combo.reset * 2
end

function Play.figure(st: State, id: number): FigureView
	local f = st.figures[id]
	if f then
		return f
	end
	local b = bodyOf(st, id)
	local className = if b then b.class else "knight"
	local combo, patience = comboOf(className)
	f = { swing = Swing.new(combo, patience), face = st.face }
	st.figures[id] = f
	return f
end

-- Only the member you hold uses the local combo clock. The Knight must not keep it after `~`.
function Play.usesLocalCombo(bodyId: number, heldId: number): boolean
	return bodyId == heldId
end

-- News `swing` for someone else: start THAT body's clock. Never the one you hold (that one is local).
function Play.noteSwing(st: State, id: number, n: number, toward: number)
	if Play.usesLocalCombo(id, st.pilotId) then
		return
	end
	local f = Play.figure(st, id)
	local s = f.swing
	s.last, s.window = n - 1, 1
	s:begin(toward, false, 1, 1)
	f.face = toward
end

-- Server refused this swing (winded / stun / guard): drop the local combo film.
function Play.noteWinded(st: State, id: number)
	if not Play.usesLocalCombo(id, st.pilotId) then
		return
	end
	st.heldSwing:stop()
	st.swingN = 0
end

function Play.applyNews(st: State, news: { { any } })
	for _, n in news do
		if n[1] == "swing" then
			Play.noteSwing(st, n[2], n[3], n[4])
		elseif n[1] == "winded" then
			Play.noteWinded(st, n[2])
		elseif n[1] == "pilot" and n[2] == st.selfId then
			Play.snapTo(st, n[3])
		end
	end
end

-- What to draw on a body this frame. Only the member you hold uses the local combo.
function Play.poseOf(st: State, id: number): PoseBits
	if Play.usesLocalCombo(id, st.pilotId) then
		local s = st.heldSwing
		return {
			swingN = st.swingN,
			swingCell = if s.n > 0 then s:picture() else 0,
			face = st.face,
			blocking = st.blocking,
			localCombo = true,
		}
	end
	local f = Play.figure(st, id)
	return {
		swingN = f.swing.n,
		swingCell = if f.swing.n > 0 then f.swing:picture() else 0,
		face = f.face,
		blocking = false,
		localCombo = false,
	}
end

function Play.snapTo(st: State, id: number)
	local b = bodyOf(st, id)
	if not b then
		return
	end
	st.pilotId = id
	st.x, st.y = b.x, b.y
	st.heldSwing:stop()
	st.swingN, st.rooted = 0, false
	st.stride = 0
	st.snaps += 1
	st.physicsReset += 1
	if b.class ~= "mage" and b.class ~= "cleric" then
		st.spellHand = false
		st.spellReady = nil
	end
	Stance.resetMotion(st.stance)
	st.sliding = false
	st.crouching = st.held.crouch
	st.sprinting = false
	st.slideDir = nil
end

function Play.switchable(st: State): { Body }
	local list: { Body } = {}
	for _, b in st.bodies do
		if b.hp > 0 and not b.dead then
			table.insert(list, b)
		end
	end
	-- Same as web ~ and Game.switchable: party order, not id sort.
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

-- Same order as the client hold("help") on F: revive, then world interact. E is the spell wheel (Play.ability).
function Play.help(st: State): string
	if st.helpVisible then
		return "revive"
	end
	if st.nearInteract then
		return "interact"
	end
	return "none"
end

function Play.ability(st: State): string
	local cls = Play.pilotClass(st)
	-- F4 All spells: E is the wheel. Off: class E (mark/turret/tune/charge) stays, even with a book.
	if st.devCasting then
		return "wheel"
	end
	if cls == "mage" or cls == "cleric" then
		return "wheel"
	elseif cls == "ranger" then
		return "mark"
	elseif cls == "engineer" then
		return "turret"
	elseif cls == "bard" then
		return "tune"
	elseif cls == "barbarian" then
		return "charge"
	end
	return "none"
end

function Play.pickSpell(st: State, id: string, index: number)
	st.spellReady = id
	st.spellPick = index
	st.spellHand = true
end

-- Q: Mage glyphs (cycle then click a tile). Cleric Turn Undead. Others: next wheel slot.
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
	st.heldSwing:begin(st.face, false, 1, 1)
	st.swingN = st.heldSwing.n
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
	st.x, st.y = Move.advance(st.x, st.y, dir, pace * dt, Field.passableParty)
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
		crouching = st.crouching,
		sliding = st.sliding,
		moving = moving == true,
		stride = st.stride,
		clock = st.clock,
		playerCut = b ~= nil and b.class == "knight",
	})
end

-- Same names the client maps from Enum.KeyCode / touch / gamepad.
Play.KEYS = {
	C = "crouch",
	LeftShift = "sprint",
	Space = "jump",
	ButtonB = "crouch",
	ButtonL3 = "sprint",
}

function Play.hold(st: State, what: string, on: boolean)
	if what == "crouch" then
		st.held.crouch = on
	elseif what == "sprint" then
		st.held.sprint = on
	elseif what == "jump" and on then
		Play.tryJump(st)
	end
end

-- Actual key press: "C", "LeftShift", "Space", "ButtonB".
function Play.key(st: State, key: string, on: boolean)
	local what = Play.KEYS[key]
	if what then
		Play.hold(st, what, on)
	end
end

function Play.tryJump(st: State)
	if not st.grounded then
		return
	end
	local walkSp = Move.classSpeed(Play.pilotClass(st), 1)
	local out = Stance.jump(st.stance, {
		grounded = true,
		speed = st.pace,
		walkSp = walkSp,
		stamina = st.stamina,
	})
	if not out.ok then
		return
	end
	st.stamina -= out.cost
	st.crouching = false
	st.sliding = false
	st.sprinting = false
	st.grounded = false
	if out.fromSlide then
		st.pace = out.launch
	end
end

-- One frame from held keys through stance to walking and the picture shown.
function Play.tick(st: State, dt: number, ux: number?, uy: number?): number
	st.clock += dt
	local walkSp = Move.classSpeed(Play.pilotClass(st), 1)
	local movingKeys = (ux or 0) ~= 0 or (uy or 0) ~= 0
	local canSprint = st.held.sprint and movingKeys and st.stamina > 0 and not st.blocking and st.swingN == 0
	local out = Stance.tick(st.stance, {
		dt = dt,
		walkSp = walkSp,
		wantCrouch = st.held.crouch,
		canSprint = canSprint,
		speed = if st.pace > 0 then st.pace else walkSp,
		grounded = st.grounded,
		inWater = st.inWater,
		blocking = st.blocking,
		stamina = st.stamina,
	})
	if out.startedSlide then
		st.stamina = math.max(0, st.stamina - Stance.slideCost())
	elseif st.stance.sliding then
		st.stamina = math.max(0, st.stamina - Stance.slideCostPerSec() * dt)
	end
	st.crouching = st.stance.crouch
	st.sliding = st.stance.sliding
	st.sprinting = st.stance.sprinting
	st.pace = out.pace
	if not st.grounded then
		st.pace = Stance.airLimit(st.stance, st.pace, walkSp, dt, movingKeys)
		st.grounded = true -- local play has no gravity; a jump lasts one step then lands
	end
	local gone = 0
	if movingKeys or out.keepSlideDir then
		local mx, my = ux or 0, uy or 0
		if not movingKeys and st.slideDir then
			local d = st.slideDir
			local nextX, nextY = Move.advance(st.x, st.y, d, st.pace * dt, Field.passableParty)
			gone = math.sqrt((nextX - st.x) ^ 2 + (nextY - st.y) ^ 2)
			st.x, st.y = nextX, nextY
			st.face = math.atan2(d.y, d.x)
		else
			gone = Play.wasd(st, mx, my, dt)
			st.slideDir = Move.isoDir(mx, my)
		end
		st.pace = if dt > 0 then gone / dt else st.pace
	end
	return gone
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
		heldSwing = Swing.new(),
		figures = {},
		rooted = false,
		blocking = false,
		sprinting = false,
		crouching = false,
		sliding = false,
		stance = Stance.new(),
		held = { crouch = false, sprint = false },
		pace = 0,
		stamina = Numbers.knight.stamina,
		grounded = true,
		inWater = false,
		slideDir = nil,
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
		{ id = Companion.idFor(1), class = "mage", name = "Mage", x = mid + 1, y = mid },
		{ id = Companion.idFor(2), class = "cleric", name = "Cleric", x = mid, y = mid + 1 },
		{ id = Companion.idFor(3), class = "barbarian", name = "Barbarian", x = mid - 1, y = mid },
	})
end

function Play.fromGame(g: any, userId: number): State
	local companions: { { id: number, class: string, name: string, x: number, y: number } } = {}
	local kx, ky = Field.size / 2 + 0.5, Field.size / 2 + 0.5
	for _, m in g.members do
		if m.id == userId then
			kx, ky = m.x, m.y
		elseif m.mind then
			table.insert(companions, {
				id = m.id,
				class = m.mind.class,
				name = if m.kit then m.kit.name else m.mind.class,
				x = m.x,
				y = m.y,
			})
		end
	end
	local st = Play.new(userId, companions)
	st.x, st.y = kx, ky
	local knight = st.bodies[1]
	knight.x, knight.y = kx, ky
	st.pilotId = g:pilotId(userId)
	local held = bodyOf(st, st.pilotId)
	if held then
		st.x, st.y = held.x, held.y
	end
	return st
end

function Play.syncBodies(st: State, g: any)
	for _, m in g.members do
		local b = bodyOf(st, m.id)
		if b then
			b.x, b.y, b.hp, b.dead, b.stunned = m.x, m.y, m.hp, m.dead, m.stun > 0
		end
	end
end

return Play
