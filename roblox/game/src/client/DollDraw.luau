--!strict
--!native
-- Pooled panels for a paper doll. Nothing is created after the first plan for that figure.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Clothes = require(Shared.Clothes)
local Doll = require(Shared.Doll)
local DollPose = require(Shared.DollPose)
local Looks = require(Shared.Looks)

local Panels = require(script.Parent.Panels)

local DollDraw = {}

local AWAY = Vector3.new(0, -1000, 0)

export type Figure = {
	dolls: { Panels.Panel }?,
	dollState: DollPose.ViewState?,
	dollCreated: number?,
	class: string?,
}

local created = 0

function DollDraw.created(): number
	return created
end

function DollDraw.ready(className: string?, feminine: boolean, bodyId: string?, subclass: string?): boolean
	return Doll.ready(className, feminine, bodyId, subclass)
end

function DollDraw.resetCount()
	created = 0
end

local function hide(p: Panels.Panel)
	Panels.show(p, "idle_0", AWAY, 1)
end

function DollDraw.body(
	f: Figure,
	o: DollPose.PoseIn,
	feet: Vector3,
	flash: number,
	look: Looks.Look,
	bodyId: string,
	subclass: string?
)
	if f.dollState == nil then
		f.dollState = DollPose.newState()
	end
	local feminine = Looks.feminine(look)
	local tier = Clothes.visualTier(bodyId)
	local plan = Doll.plan(o, f.dollState :: DollPose.ViewState, {
		className = f.class,
		subclass = subclass,
		feminine = feminine,
		tier = tier,
		customHair = not Looks.hairOnFilm(look),
		eyes = look.eyes,
		mouth = look.mouth,
		beard = look.beard,
		hair = look.hair,
	})
	if f.dolls == nil then
		f.dolls = {}
	end
	local dolls = f.dolls :: { Panels.Panel }
	for i, layer in plan.layers do
		local p = dolls[i]
		if not p then
			p = Panels.take()
			dolls[i] = p
			created += 1
			f.dollCreated = (f.dollCreated or 0) + 1
		end
		Panels.showDoll(
			p,
			layer.pic,
			feet,
			layer.px,
			layer.py,
			layer.angle,
			layer.sx,
			layer.sy,
			flash,
			layer.z,
			layer.ox,
			layer.oy
		)
	end
	for i = #plan.layers + 1, #dolls do
		hide(dolls[i])
	end
	return plan
end

function DollDraw.hide(f: Figure)
	if f.dolls then
		for _, p in f.dolls do
			hide(p)
		end
	end
end

function DollDraw.release(f: Figure)
	if f.dolls then
		for _, p in f.dolls do
			Panels.give(p)
		end
		f.dolls = nil
	end
end

return DollDraw
