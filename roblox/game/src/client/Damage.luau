--!strict
-- Damage numbers as in the web game: each count of digits has its own look, and a number slams in, shrinks and rises.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)

local LOOKS = Atlas.numbers
type Float = { box: Frame, scale: UIScale, digits: { ImageLabel }, at: Vector3, age: number, life: number, look: number, small: boolean }
local floats: { Float } = {}
local nextFloat = 1

local Damage = {}

function Damage.start(parent: Instance)
	for i = 1, 60 do
		local box = Instance.new("Frame")
		box.BackgroundTransparency = 1
		box.Visible = false
		box.Parent = parent
		local scale = Instance.new("UIScale")
		scale.Parent = box
		floats[i] = { box = box, scale = scale, digits = {}, at = Vector3.zero, age = 9, life = 0, look = 1, small = false }
	end
end

-- `kind` is hit, fire, hurt or plate; `small` for what others deal.
function Damage.show(amount: number, at: Vector3, kind: string, small: boolean)
	local f = floats[nextFloat]
	nextFloat = nextFloat % #floats + 1
	amount = math.max(1, amount // 1)
	local plain = tostring(amount)
	local look = math.min(#plain, #LOOKS)
	local text = plain
	for i = #plain - 3, 1, -3 do
		text = string.sub(text, 1, i) .. "," .. string.sub(text, i + 1)
	end
	if kind == "hurt" then
		text = "-" .. text
	end
	f.at, f.age, f.look, f.small, f.life = at, 0, look, small, 0.62 + 0.04 * (look - 1)
	local L = LOOKS[look]
	local wide = 0
	for i = 1, #text do
		wide += L.advance[string.sub(text, i, i)]
	end
	local pen = -wide / 2
	for i = 1, #text do
		local ch = string.sub(text, i, i)
		local name = `number_{kind}{look}_{string.byte(ch)}`
		local p = Atlas.pics[name]
		local label = f.digits[i]
		if not label then
			label = Instance.new("ImageLabel")
			label.BackgroundTransparency = 1
			label.Parent = f.box
			f.digits[i] = label
		end
		if p then
			Panels.picture(label, name)
			label.Size = UDim2.fromOffset(p[4], p[5])
			label.Position = UDim2.fromOffset(pen - p[6], -p[7])
		end
		label.Visible = p ~= nil
		pen += L.advance[ch]
	end
	for i = #text + 1, #f.digits do
		f.digits[i].Visible = false
	end
end

function Damage.frame(dt: number)
	local camera = workspace.CurrentCamera :: Camera
	for _, f in floats do
		if f.age < f.life then
			f.age += dt
			local spot, seen = camera:WorldToViewportPoint(f.at)
			seen = seen and f.age < f.life
			f.box.Visible = seen
			if seen then
				local coming, rest = 1 - math.min(1, f.age / 0.12), math.clamp((f.age - 0.2) / 0.16, 0, 1)
				local size = (1 + (0.4 + 0.06 * (f.look - 1)) * coming ^ 2) * (1 - 0.45 * rest)
				f.scale.Scale = size * (if f.small then 0.72 else 1) / LOOKS[f.look].scale
				f.box.Position = UDim2.fromOffset(spot.X, spot.Y - f.age * 24)
				local solid = math.min(1, (f.life - f.age) / 0.16) * (if f.small then 0.5 else 1 - 0.35 * rest)
				for _, label in f.digits do
					label.ImageTransparency = 1 - solid
				end
			end
		end
	end
end

return Damage
