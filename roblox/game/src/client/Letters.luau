--!strict
-- Words in the web game's own lettering, which Roblox does not have: every letter is a picture, tinted as needed.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.data.Atlas)
local Panels = require(script.Parent.Panels)

local SIZE = Atlas.letters.size
local ADVANCE = Atlas.letters.advance :: { [string]: number }

export type Words = {
	frame: Frame, tall: number, side: number, color: Color3, text: string, clear: number, letters: { ImageLabel }, used: number,
	set: (self: Words, text: string) -> (), tint: (self: Words, color: Color3) -> (), fade: (self: Words, clear: number) -> (),
}
local Letters = {}

local function set(self: Words, text: string)
	if self.text == text then
		return
	end
	self.text = text
	local scale = self.tall / SIZE
	local wide = 0
	for _, code in utf8.codes(text) do
		wide += (ADVANCE[utf8.char(code)] or 0) * scale
	end
	local pen, n = -wide * self.side, 0
	for _, code in utf8.codes(text) do
		local name = `letter_{code}`
		local at = Atlas.pics[name]
		if at then
			n += 1
			local label = self.letters[n]
			if not label then
				label = Instance.new("ImageLabel")
				label.BackgroundTransparency = 1
				label.ImageColor3 = self.color
				label.ImageTransparency = self.clear
				label.Parent = self.frame
				self.letters[n] = label
			end
			Panels.picture(label, name)
			label.Size = UDim2.fromOffset(at[4] * scale, at[5] * scale)
			-- the line the letters stand on is a third of their size under the middle
			label.Position = UDim2.new(self.side, pen - at[6] * scale, 0.5, self.tall * 0.31 - at[7] * scale)
			label.Visible = true
		end
		pen += (ADVANCE[utf8.char(code)] or 0) * scale
	end
	for i = n + 1, self.used do
		self.letters[i].Visible = false
	end
	self.used = n
end
local function tint(self: Words, color: Color3)
	self.color = color
	for _, label in self.letters do
		label.ImageColor3 = color
	end
end
local function fade(self: Words, clear: number)
	if clear ~= self.clear then
		self.clear = clear
		for _, label in self.letters do
			label.ImageTransparency = clear
		end
	end
end

-- `side` is 0 to start at the left, 0.5 for the middle and 1 to end at the right.
function Letters.new(parent: Instance, at: UDim2, size: UDim2, tall: number, side: number): Words
	local frame = Instance.new("Frame")
	frame.BackgroundTransparency = 1
	frame.Position = at
	frame.Size = size
	frame.Parent = parent
	return {
		frame = frame, tall = tall, side = side, color = Color3.fromRGB(240, 237, 228), text = "", clear = 0, letters = {}, used = 0,
		set = set, tint = tint, fade = fade,
	}
end

return Letters
